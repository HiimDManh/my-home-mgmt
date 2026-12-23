-- Giai đoạn 3: soạn và xếp hàng thông báo. Gửi đi do Edge Function `push` (migration 8 gọi mỗi phút).
-- payload = {title, body, url}. send_after null = chỉ hiện trong app, không đẩy.

alter table public.notifications
  add column send_after timestamptz,
  add column attempts smallint not null default 0,
  add column dedupe_key text;
create unique index notifications_dedupe on public.notifications (member_id, dedupe_key);
create index notifications_queue on public.notifications (send_after) where send_after is not null;

-- Loại thông báo mỗi người đã tắt đẩy (theo người, dùng chung mọi thiết bị).
create table public.notification_settings (
  member_id uuid primary key,
  household_id uuid not null references public.households on delete cascade,
  muted_types text[] not null default '{}'
    check (muted_types <@ array['digest', 'chore_reminder', 'bill', 'swap', 'assignment', 'expense']),
  foreign key (household_id, member_id) references public.members (household_id, id) on delete cascade
);
revoke all on public.notification_settings from anon, authenticated;
alter table public.notification_settings enable row level security;
grant select, insert, update on public.notification_settings to authenticated;
grant all on public.notification_settings to service_role;
create policy "own" on public.notification_settings for all to authenticated
  using (household_id = (select private.my_household_id()) and member_id = (select private.my_member_id()));

-- Đăng ký thiết bị chỉ qua RPC vì cùng một máy có thể đổi tài khoản.
revoke insert, update on public.push_subscriptions from authenticated;
alter table public.push_subscriptions add check (endpoint ~ '^https://' and length(endpoint) < 2000);

create function public.save_push_subscription(endpoint text, p256dh text, auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_member_id() is null then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  delete from public.push_subscriptions s where s.endpoint = $1;
  insert into public.push_subscriptions (household_id, member_id, endpoint, keys)
    values (private.my_household_id(), private.my_member_id(), $1, jsonb_build_object('p256dh', $2, 'auth', $3));
end $$;

-- Tiện ích ------------------------------------------------------------------

create function private.config(hid uuid, key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.value from public.household_config c where c.household_id = $1 and c.key = $2), '{}')
$$;

create function private.member_name(mid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select display_name from public.members where id = $1
$$;

create function private.vnd(amount bigint) returns text
language sql immutable set search_path = '' as $$
  select replace(to_char($1, 'FM999,999,999,999,999'), ',', '.') || ' ₫'
$$;

-- Trong giờ yên lặng thì trả về lúc hết giờ, ngoài ra giữ nguyên.
create function private.after_quiet(hid uuid, ts timestamptz) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare
  tz text := (select timezone from public.households where id = $1);
  c jsonb := private.config($1, 'quiet_hours');
  f time := (c ->> 'from')::time;
  t time := (c ->> 'to')::time;
  l timestamp := $2 at time zone tz;
  finish timestamp;
begin
  if f is null or t is null or f = t
    or not (case when f < t then l::time >= f and l::time < t else l::time >= f or l::time < t end) then
    return $2;
  end if;
  finish := l::date + t;
  if finish <= l then finish := finish + interval '1 day'; end if;
  return finish at time zone tz;
end $$;

-- Nơi duy nhất tạo thông báo. dedupe trùng thì bỏ qua.
create function private.notify(
  member uuid, type text, title text, body text, url text,
  dedupe text default null, ts timestamptz default now()) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (household_id, member_id, type, payload, dedupe_key, created_at, send_after)
  select m.household_id, m.id, $2, jsonb_build_object('title', $3, 'body', $4, 'url', $5), $6, $7,
    case when exists (select 1 from public.notification_settings s where s.member_id = m.id and $2 = any (s.muted_types))
      then null else private.after_quiet(m.household_id, $7) end
  from public.members m where m.id = $1 and m.active
  on conflict (member_id, dedupe_key) do nothing
$$;

-- Thông báo theo sự kiện. Bỏ qua thay đổi không do người dùng gây ra (seed, cron). ------------

create function private.on_swap() returns trigger
language plpgsql security definer set search_path = '' as $$
declare task text := (select i.title from public.chore_instances i where i.id = new.instance_id);
begin
  if private.my_member_id() is null then return null; end if;
  if tg_op = 'INSERT' then
    perform private.notify(new.to_member, 'swap', private.member_name(new.from_member) || ' nhờ bạn làm hộ',
      task || '. Mở app để nhận hoặc từ chối.', '/');
  elsif old.status = 'pending' and new.status in ('accepted', 'declined') then
    perform private.notify(new.from_member, 'swap',
      private.member_name(new.to_member) || case new.status when 'accepted' then ' đã nhận làm hộ' else ' không nhận làm hộ được' end,
      task || case new.status when 'accepted' then '' else '. Việc vẫn là của bạn.' end, '/');
  end if;
  return null;
end $$;
create trigger swap_requests_notify after insert or update on public.swap_requests
  for each row execute function private.on_swap();

-- Gộp theo câu lệnh: gán lại nhiều lần việc cùng lúc chỉ báo một lần.
create function private.on_assignment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_member_id();
  r record;
begin
  if me is null then return null; end if;
  if tg_op = 'INSERT' then
    for r in select assignee_id as who, count(*) as n, min(title) as task from new_rows
      where chore_id is null and assignee_id <> me group by assignee_id loop
      perform private.notify(r.who, 'assignment', private.member_name(me) || ' giao việc cho bạn',
        case when r.n = 1 then r.task else r.n || ' việc' end, '/viec-nha');
    end loop;
    return null;
  end if;
  for r in select n.assignee_id as who, count(*) as n, min(n.title) as task
    from new_rows n join old_rows o on o.id = n.id
    where n.assignee_id is distinct from o.assignee_id and n.assignee_id <> me group by n.assignee_id loop
    perform private.notify(r.who, 'assignment', private.member_name(me) || ' giao việc cho bạn',
      case when r.n = 1 then r.task else r.n || ' việc' end, '/viec-nha');
  end loop;
  -- Người vừa được làm hộ đã có thông báo riêng ở on_swap.
  for r in select o.assignee_id as who, count(*) as n, min(o.title) as task
    from new_rows n join old_rows o on o.id = n.id
    where n.assignee_id is distinct from o.assignee_id and o.assignee_id <> me
      and not exists (select 1 from public.swap_requests s
        where s.instance_id = n.id and s.status = 'accepted' and s.to_member = n.assignee_id and s.responded_at = now())
    group by o.assignee_id loop
    perform private.notify(r.who, 'assignment', 'Bạn không phải làm việc này nữa',
      private.member_name(me) || ' đã giao lại: ' || case when r.n = 1 then r.task else r.n || ' việc' end, '/viec-nha');
  end loop;
  return null;
end $$;
create trigger chore_instances_notify_insert after insert on public.chore_instances
  referencing new table as new_rows for each statement execute function private.on_assignment();
create trigger chore_instances_notify_update after update on public.chore_instances
  referencing old table as old_rows new table as new_rows for each statement execute function private.on_assignment();

-- Mỗi khoản chi báo mỗi người một lần, sửa lại không báo nữa.
create function private.on_expense_split() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_member_id();
  e public.expenses;
begin
  if me is null or new.member_id = me or new.share_vnd = 0 then return null; end if;
  select * into e from public.expenses where id = new.expense_id;
  perform private.notify(new.member_id, 'expense', 'Khoản chi mới: ' || coalesce(e.note, e.category),
    case when e.payer_id is null then 'Quỹ chung trả ' when e.payer_id = new.member_id then 'Bạn trả '
      else private.member_name(e.payer_id) || ' trả ' end
    || private.vnd(e.amount_vnd) || ', phần bạn ' || private.vnd(new.share_vnd) || '.',
    '/chi-tieu', 'expense:' || e.id);
  return null;
end $$;
create trigger expense_splits_notify after insert on public.expense_splits
  for each row execute function private.on_expense_split();

create function private.on_settlement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.my_member_id();
begin
  if me is null then return null; end if;
  if tg_op = 'INSERT' and new.to_member <> me then
    perform private.notify(new.to_member, 'expense', private.member_name(new.from_member) || ' đã chuyển tiền cho bạn',
      private.vnd(new.amount_vnd) || '. Kiểm tra tài khoản rồi xác nhận.', '/chi-tieu/so-no');
  elsif tg_op = 'UPDATE' and old.confirmed_at is null and new.confirmed_at is not null and new.from_member <> me then
    perform private.notify(new.from_member, 'expense', private.member_name(new.to_member) || ' đã nhận tiền',
      private.vnd(new.amount_vnd) || ' đã trừ vào sổ nợ.', '/chi-tieu/so-no');
  elsif tg_op = 'DELETE' and old.confirmed_at is null and old.from_member <> me then
    perform private.notify(old.from_member, 'expense', private.member_name(old.to_member) || ' báo chưa nhận được tiền',
      private.vnd(old.amount_vnd) || ' chưa trừ vào sổ nợ.', '/chi-tieu/so-no');
  end if;
  return null;
end $$;
create trigger settlements_notify after insert or update or delete on public.settlements
  for each row execute function private.on_settlement();

-- Việc quá hạn: cron ghi status = 'overdue'; vẫn nhờ làm hộ được. ------------------------------

drop trigger chore_instances_cancel_swaps on public.chore_instances;
create trigger chore_instances_cancel_swaps after update on public.chore_instances
  for each row when (old.assignee_id is distinct from new.assignee_id
    or (old.status <> new.status and new.status in ('done', 'skipped')))
  execute function private.cancel_stale_swaps();

drop policy "own request" on public.swap_requests;
create policy "own request" on public.swap_requests for insert to authenticated
  with check (household_id = (select private.my_household_id())
    and from_member = (select private.my_member_id())
    and status = 'pending' and responded_at is null
    and exists (select 1 from public.chore_instances i
      where i.id = instance_id and i.assignee_id = from_member and i.status in ('pending', 'overdue')));

-- Hoá đơn: tách phần tạo kỳ để cron chạy được cho từng nhà.
create function private.ensure_bills(hid uuid, today date) returns void
language sql security definer set search_path = '' as $$
  insert into public.bill_cycles (household_id, bill_id, period, due_date, assignee_id)
  select b.household_id, b.id, p.period::date, private.bill_due(p.period::date, b.due_day),
    private.bill_assignee(b.id, p.period::date)
  from public.bills b
  cross join lateral generate_series(
    greatest(b.rotation_start::timestamp, date_trunc('month', $2::timestamp) - interval '3 months'),
    date_trunc('month', $2::timestamp) + interval '1 month', interval '1 month') as p (period)
  where b.household_id = $1 and b.active
  on conflict (bill_id, period) do nothing
$$;
create or replace function public.ensure_bill_cycles() returns void
language sql security definer set search_path = '' as $$
  select private.ensure_bills(private.my_household_id(), private.today())
$$;

-- Nhắc theo lịch --------------------------------------------------------------

-- "Rửa bát, Đổ rác và 2 việc nữa"
create function private.task_list(titles text[]) returns text
language sql immutable set search_path = '' as $$
  select array_to_string($1[1:4], ', ')
    || case when cardinality($1) > 4 then ' và ' || cardinality($1) - 4 || ' việc nữa' else '' end
$$;

-- Chạy mỗi phút cho từng nhà. Cấu hình đọc lại mỗi lần nên đổi giờ có hiệu lực ngay.
-- Mỗi mốc có 3 giờ để chạy bù nếu cron gián đoạn; dedupe bảo đảm chỉ gửi một lần.
create function private.run_household(hid uuid, ts timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l timestamp := $2 at time zone (select timezone from public.households where id = $1);
  today date := l::date;
  schedule jsonb := private.config($1, 'schedule');
  morning timestamp := today + coalesce(schedule ->> 'morning_digest_at', '07:00')::time;
  evening timestamp := today + coalesce(schedule ->> 'chore_reminder_at', '20:00')::time;
  digest boolean := coalesce((private.config($1, 'features') ->> 'morning_digest')::boolean, true);
  days_before jsonb := coalesce(schedule -> 'bill_reminder_days', '[3, 1]');
  r record;
begin
  update public.chore_instances set status = 'overdue'
    where household_id = $1 and status = 'pending' and due_date < today;

  if l >= morning and l < morning + interval '3 hours' then
    if digest then
      for r in
        select assignee_id as who,
          coalesce(array_agg(title order by effort desc, title) filter (where due_date = today), '{}') as now_,
          coalesce(array_agg(title order by effort desc, title) filter (where due_date < today), '{}') as late
        from public.chore_instances
        where household_id = $1 and assignee_id is not null and status in ('pending', 'overdue')
          and due_date between today - 1 and today
        group by assignee_id
      loop
        perform private.notify(r.who, 'digest',
          case when cardinality(r.now_) > 0 then 'Hôm nay bạn có ' || cardinality(r.now_) || ' việc'
            else 'Bạn còn ' || cardinality(r.late) || ' việc quá hạn' end,
          concat_ws('. ', nullif(private.task_list(r.now_), ''),
            case when cardinality(r.late) > 0 then 'Quá hạn hôm qua: ' || private.task_list(r.late) end),
          '/', 'digest:' || today, $2);
      end loop;
    end if;

    perform private.ensure_bills($1, today);
    for r in
      select c.id, c.due_date, c.assignee_id, b.title, b.est_amount, c.due_date - today as days
      from public.bill_cycles c join public.bills b on b.id = c.bill_id
      where c.household_id = $1 and c.paid_at is null
        and (c.due_date < today or days_before @> to_jsonb(c.due_date - today))
    loop
      -- Trước hạn: nhắc người phụ trách. Quá hạn hoặc chưa có người phụ trách: nhắc cả nhà.
      perform private.notify(m.id, 'bill',
        case when r.days < 0 then r.title || ' quá hạn ' || -r.days || ' ngày'
          when r.days = 0 then r.title || ' đến hạn hôm nay'
          else r.title || ' còn ' || r.days || ' ngày tới hạn' end,
        coalesce(private.member_name(r.assignee_id) || ' phụ trách. ', '') || 'Hạn ' || to_char(r.due_date, 'FMDD/FMMM')
          || coalesce(', khoảng ' || private.vnd(r.est_amount), '') || '.',
        '/chi-tieu/hoa-don', 'bill:' || r.id || ':' || today, $2)
      from public.members m
      where m.household_id = $1 and m.active
        and (r.days < 0 or r.assignee_id is null or m.id = r.assignee_id);
    end loop;
  end if;

  if l >= evening and l < evening + interval '3 hours' then
    for r in
      select assignee_id as who, array_agg(title order by effort desc, title) as titles
      from public.chore_instances
      where household_id = $1 and assignee_id is not null and status = 'pending' and due_date = today
      group by assignee_id
    loop
      perform private.notify(r.who, 'chore_reminder', 'Còn ' || cardinality(r.titles) || ' việc chưa xong hôm nay',
        private.task_list(r.titles), '/', 'reminder:' || today, $2);
    end loop;
  end if;
end $$;

-- Hàng đợi cho Edge Function ----------------------------------------------------

-- Nhận một lô để gửi. Giữ chỗ 5 phút: function chết giữa chừng thì lần sau gửi lại, tối đa 5 lần.
create function public.claim_notifications(batch integer)
returns table (id uuid, type text, payload jsonb, subscriptions jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  -- Không còn thiết bị, thử quá nhiều lần, hoặc đã quá cũ thì chỉ để trong app.
  update public.notifications n set send_after = null
    where n.send_after <= now()
      and (n.attempts >= 5 or n.send_after < now() - interval '6 hours'
        or not exists (select 1 from public.push_subscriptions s where s.member_id = n.member_id));
  return query
    with due as (
      select n.id from public.notifications n where n.send_after <= now()
      order by n.send_after limit $1 for update skip locked),
    taken as (
      update public.notifications n set attempts = n.attempts + 1, send_after = now() + interval '5 minutes'
      from due where n.id = due.id returning n.id, n.type, n.payload, n.member_id)
    select t.id, t.type, t.payload,
      (select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'keys', s.keys))
        from public.push_subscriptions s where s.member_id = t.member_id)
    from taken t;
end $$;

create function public.complete_notifications(sent uuid[], dead_subscriptions uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set sent_at = now(), send_after = null where id = any ($1);
  delete from public.push_subscriptions where id = any ($2);
$$;

-- Nút "Gửi thử" trong cài đặt: gửi ngay cả trong giờ yên lặng.
create function public.send_test_notification() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.my_member_id();
begin
  if me is null then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.notifications n
    where n.member_id = me and n.type = 'test' and n.created_at > now() - interval '1 minute') then
    raise exception 'TOO_SOON' using errcode = 'check_violation';
  end if;
  insert into public.notifications (household_id, member_id, type, payload, send_after)
  values (private.my_household_id(), me, 'test',
    '{"title":"Thông báo đã hoạt động","body":"Máy này sẽ nhận nhắc việc và hoá đơn.","url":"/nha/thong-bao"}', now());
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function public.save_push_subscription(text, text, text), public.send_test_notification(),
  public.claim_notifications(integer), public.complete_notifications(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.save_push_subscription(text, text, text), public.send_test_notification() to authenticated;
grant execute on function public.claim_notifications(integer), public.complete_notifications(uuid[], uuid[]) to service_role;

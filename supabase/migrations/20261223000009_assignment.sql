-- Giai đoạn 4: gợi ý phân công, trả việc khi vắng nhà, mua sắm.
-- Thuật toán ở src/lib/domain/assignment.ts; đây chỉ cấp dữ liệu, giữ bản nháp, chốt và báo.

create table public.assignment_plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  start_date date not null,
  end_date date not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'discarded')),
  approve_by timestamptz, -- có giá trị = bản của chu kỳ, tự chốt khi quá giờ; null = tạo tay
  created_by uuid,        -- null = app tự tạo
  created_at timestamptz not null default now(),
  decided_by uuid,        -- null và approved = tự chốt
  decided_at timestamptz,
  check (end_date >= start_date),
  unique (household_id, id),
  foreign key (household_id, created_by) references public.members (household_id, id),
  foreign key (household_id, decided_by) references public.members (household_id, id)
);
create unique index assignment_plans_one_draft on public.assignment_plans (household_id, end_date) where status = 'draft';
create index on public.assignment_plans (household_id, end_date);

create table public.assignment_items (
  plan_id uuid not null,
  household_id uuid not null references public.households on delete cascade,
  instance_id uuid not null,
  member_id uuid, -- null = không ai rảnh
  reason text not null,
  primary key (plan_id, instance_id),
  foreign key (household_id, plan_id) references public.assignment_plans (household_id, id) on delete cascade,
  foreign key (household_id, instance_id) references public.chore_instances (household_id, id) on delete cascade,
  foreign key (household_id, member_id) references public.members (household_id, id)
);

revoke all on public.assignment_plans, public.assignment_items from anon, authenticated;
alter table public.assignment_plans enable row level security;
alter table public.assignment_items enable row level security;
grant select on public.assignment_plans, public.assignment_items to authenticated;
grant all on public.assignment_plans, public.assignment_items to service_role;
-- Bản nháp chỉ người duyệt xem; ghi qua RPC.
create policy "planner read" on public.assignment_plans for select to authenticated
  using (household_id = (select private.my_household_id()) and (select private.can('schedule.manage')));
create policy "planner read" on public.assignment_items for select to authenticated
  using (household_id = (select private.my_household_id()) and (select private.can('schedule.manage')));

-- Lần gần nhất cron nhờ Edge Function lập bản nháp, để không gọi dồn mỗi phút.
create table private.assignment_requests (
  household_id uuid primary key references public.households on delete cascade,
  requested_at timestamptz not null
);

alter table public.notification_settings drop constraint notification_settings_muted_types_check;
alter table public.notification_settings add constraint notification_settings_muted_types_check
  check (muted_types <@ array['digest', 'chore_reminder', 'bill', 'swap', 'assignment', 'expense', 'weekly']);

-- Tiện ích ------------------------------------------------------------------

-- Edge Function (service_role) hoặc người có schedule.manage của chính nhà đó.
create function private.check_planner(hid uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if current_setting('role', true) is distinct from 'service_role'
    and ($1 is distinct from private.my_household_id() or not private.can('schedule.manage')) then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
end $$;

create function private.house_today(hid uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone timezone)::date from public.households where id = $1
$$;

-- Chu kỳ phân công chứa ngày đã cho. Ngày cuối chu kỳ rơi vào schedule.run_dow (1 = Thứ Hai … 7 = Chủ nhật).
create function private.cycle(hid uuid, day date, out start_date date, out end_date date)
language plpgsql stable security definer set search_path = '' as $$
declare
  c jsonb := private.config($1, 'schedule');
  len integer := 7 * least(greatest(coalesce((c ->> 'cycle_weeks')::integer, 1), 1), 4);
  anchor date := date '2024-01-01' + coalesce((c ->> 'run_dow')::integer, 7) % 7; -- 2024-01-01 là Thứ Hai
begin
  start_date := $2 - ((($2 - anchor) % len) + len) % len;
  end_date := start_date + len - 1;
end $$;

create function private.is_busy(mid uuid, day date) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.availability a where a.member_id = $1 and $2 between a.start_date and a.end_date)
$$;

-- Xong muộn hơn 24 giờ sau hạn (hết ngày đến hạn) thì không tính điểm.
create function private.earned(i public.chore_instances) returns integer
language sql stable security definer set search_path = '' as $$
  select case when $1.status = 'done' and $1.completed_at < (($1.due_date + 2)::timestamp at time zone h.timezone)
    then $1.effort else 0 end
  from public.households h where h.id = $1.household_id
$$;

create function private.date_range(a date, b date) returns text
language sql immutable set search_path = '' as $$
  select to_char($1, 'FMDD/FMMM') || '–' || to_char($2, 'FMDD/FMMM')
$$;

create function private.notify_planners(hid uuid, title text, body text, url text) returns void
language sql security definer set search_path = '' as $$
  select private.notify(m.id, 'assignment', $2, $3, $4) from public.members m
  where m.household_id = $1 and m.active and m.id is distinct from private.my_member_id()
    and public.has_permission(m.id, 'schedule.manage')
$$;

-- Đổi người thì lý do cũ không còn đúng.
create function private.clear_reason() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.reason := null;
  return new;
end $$;
create trigger chore_instances_clear_reason before update on public.chore_instances
  for each row when (old.assignee_id is distinct from new.assignee_id and old.reason is not distinct from new.reason)
  execute function private.clear_reason();

-- Sinh lần việc: người cố định đang vắng thì để trống.
create function private.fill_instances(hid uuid, chore_ids uuid[], due_dates date[], horizon integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
  today date := private.house_today($1);
begin
  insert into public.chore_instances (household_id, chore_id, title, effort, due_date, assignee_id)
  select c.household_id, c.id, c.title, c.effort, x.due,
    case when not private.is_busy(c.fixed_assignee_id, x.due) then private.active_member(c.fixed_assignee_id) end
  from unnest($2, $3) as x (chore_id, due)
  join public.chores c on c.id = x.chore_id
  where c.household_id = $1 and c.active and x.due between greatest(c.start_date, today) and today + $4
  on conflict (chore_id, due_date) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
create or replace function public.ensure_chore_instances(chore_ids uuid[], due_dates date[]) returns integer
language sql security definer set search_path = '' as $$
  select private.fill_instances(private.my_household_id(), $1, $2, 13)
$$;
create function public.fill_cycle(household_id uuid, chore_ids uuid[], due_dates date[]) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_planner($1);
  return private.fill_instances($1, $2, $3, 60);
end $$;

-- Lập bản nháp ----------------------------------------------------------------

-- Mọi thứ thuật toán cần cho chu kỳ chứa ngày `day`.
create function public.get_assignment_input(household_id uuid, day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c record;
  hid uuid := $1;
begin
  perform private.check_planner(hid);
  select * into c from private.cycle(hid, $2);
  return jsonb_build_object(
    'cycle_start', c.start_date,
    'cycle_end', c.end_date,
    'from', greatest(c.start_date, private.house_today(hid)),
    'weights', private.config(hid, 'algorithm'),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name,
        'since', (m.created_at at time zone h.timezone)::date) order by m.created_at, m.id), '[]')
      from public.members m join public.households h on h.id = m.household_id where m.household_id = hid and m.active),
    'chores', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'rrule', x.rrule, 'start_date', x.start_date)), '[]')
      from public.chores x where x.household_id = hid and x.active),
    'tasks', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'chore_id', i.chore_id, 'title', i.title,
        'effort', i.effort, 'due_date', i.due_date, 'assignee_id', i.assignee_id,
        'open', i.assignee_id is null and i.status = 'pending' and not i.locked, 'skipped', i.status = 'skipped')), '[]')
      from public.chore_instances i where i.household_id = hid and i.due_date between c.start_date and c.end_date),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('member_id', i.completed_by, 'chore_id', i.chore_id,
        'due_date', i.due_date, 'points', private.earned(i))), '[]')
      from public.chore_instances i where i.household_id = hid and i.status = 'done'
        and i.due_date between c.start_date - 28 and c.start_date - 1),
    'busy', (select coalesce(jsonb_agg(jsonb_build_object('member_id', a.member_id, 'start_date', a.start_date, 'end_date', a.end_date)), '[]')
      from public.availability a where a.household_id = hid and a.end_date >= c.start_date - 28 and a.start_date <= c.end_date),
    'pauses', (select coalesce(jsonb_agg(jsonb_build_object('start_date', p.start_date, 'end_date', p.end_date)), '[]')
      from public.schedule_pauses p where p.household_id = hid and p.end_date >= c.start_date and p.start_date <= c.end_date),
    'preferences', (select coalesce(jsonb_agg(jsonb_build_object('member_id', p.member_id, 'chore_id', p.chore_id, 'value', p.value)), '[]')
      from public.chore_preferences p where p.household_id = hid));
end $$;

-- Hạn duyệt của chu kỳ bắt đầu ngày `start_date`: cùng tối chạy, hoặc hôm sau nếu giờ duyệt sớm hơn giờ chạy.
create function private.approve_deadline(hid uuid, start_date date) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select greatest(now() + interval '30 minutes',
    ($2 - 1 + case when t.approve <= t.run then 1 else 0 end + t.approve) at time zone h.timezone)
  from public.households h, lateral (select
    coalesce(private.config($1, 'schedule') ->> 'approve_by', '21:30')::time as approve,
    coalesce(private.config($1, 'schedule') ->> 'run_at', '20:00')::time as run) t
  where h.id = $1
$$;

create function private.announce_draft(plan public.assignment_plans) returns void
language sql security definer set search_path = '' as $$
  select private.notify_planners($1.household_id, 'Có bản nháp phân công ' || private.date_range($1.start_date, $1.end_date),
    'Duyệt trước ' || to_char($1.approve_by at time zone h.timezone, 'HH24:MI') || ', sau đó app tự chốt.', '/viec-nha/phan-cong')
  from public.households h where h.id = $1.household_id
$$;

-- Chốt: chỉ gán việc vẫn còn trống. Tự chốt (actor null) thì bỏ qua người vừa báo vắng.
create function private.finalize_plan(pid uuid, actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.assignment_plans;
  prev record;
  total integer;
  done integer;
begin
  select * into p from public.assignment_plans where id = $1 for update;
  if p.status is distinct from 'draft' then
    raise exception 'PLAN_CLOSED' using errcode = 'check_violation';
  end if;

  -- Người nhận được báo một lần ở dưới, không báo từng thay đổi.
  perform set_config('app.skip_assignment_notice', 'on', true);
  update public.chore_instances i set assignee_id = x.member_id, reason = x.reason
    from public.assignment_items x join public.members m on m.id = x.member_id and m.active
    where x.plan_id = p.id and i.id = x.instance_id
      and i.assignee_id is null and i.status = 'pending' and not i.locked
      and ($2 is not null or not private.is_busy(x.member_id, i.due_date));
  perform set_config('app.skip_assignment_notice', '', true);
  update public.assignment_plans set status = 'approved', decided_by = $2, decided_at = now() where id = p.id;

  if p.approve_by is null then
    perform private.notify(x.member_id, 'assignment', private.member_name($2) || ' giao việc cho bạn',
      count(*) || ' việc, từ ' || to_char(min(i.due_date), 'FMDD/FMMM') || ' đến ' || to_char(max(i.due_date), 'FMDD/FMMM') || '.', '/viec-nha')
    from public.assignment_items x join public.chore_instances i on i.id = x.instance_id and i.assignee_id = x.member_id
    where x.plan_id = p.id and x.member_id is distinct from $2 group by x.member_id;
    return;
  end if;

  select * into prev from private.cycle(p.household_id, p.start_date - 1);
  select count(*), count(*) filter (where i.status = 'done') into total, done from public.chore_instances i
    where i.household_id = p.household_id and i.status <> 'skipped' and i.due_date between prev.start_date and prev.end_date;
  perform private.notify(s.id, 'weekly',
    'Lịch ' || private.date_range(p.start_date, p.end_date) || ': bạn ' || case when s.n = 0 then 'không có việc nào' else 'có ' || s.n || ' việc' end,
    case when total = 0 then 'Mở app để xem lịch cả nhà.' else 'Tuần vừa rồi bạn được ' || s.points || ' điểm, cả nhà xong '
      || round(100.0 * done / total) || '% việc.' end,
    '/viec-nha', 'weekly:' || p.id)
  from (select m.id,
      (select count(*) from public.chore_instances i where i.assignee_id = m.id and i.status <> 'skipped'
        and i.due_date between p.start_date and p.end_date) as n,
      (select coalesce(sum(private.earned(i)), 0) from public.chore_instances i where i.completed_by = m.id
        and i.due_date between prev.start_date and prev.end_date) as points
    from public.members m where m.household_id = p.household_id and m.active) s
  where total > 0 or s.n > 0;
end $$;

-- items: [{instance_id, member_id, reason}]. weekly = bản của chu kỳ, chỉ Edge Function tạo được.
-- Trả về null khi tạo tay mà không còn việc trống.
create function public.save_assignment_plan(household_id uuid, start_date date, end_date date, weekly boolean, items jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  hid uuid := $1;
  p public.assignment_plans;
begin
  perform private.check_planner(hid);
  if $4 and current_setting('role', true) is distinct from 'service_role' then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  perform 1 from public.households h where h.id = hid for no key update; -- xếp hàng các lần tạo

  if $4 then -- gọi lặp thì giữ bản đã có
    select * into p from public.assignment_plans a
      where a.household_id = hid and a.end_date = $3 and a.approve_by is not null limit 1;
    if p.id is not null then return p.id; end if;
  end if;

  select * into p from public.assignment_plans a where a.household_id = hid and a.end_date = $3 and a.status = 'draft';
  if p.id is null then
    insert into public.assignment_plans (household_id, start_date, end_date, approve_by, created_by)
      values (hid, $2, $3, case when $4 then private.approve_deadline(hid, $2) end, private.my_member_id()) returning * into p;
  else
    update public.assignment_plans a set start_date = $2, created_at = now(),
      approve_by = coalesce(a.approve_by, case when $4 then private.approve_deadline(hid, $2) end)
      where a.id = p.id returning * into p;
    delete from public.assignment_items x where x.plan_id = p.id;
  end if;

  insert into public.assignment_items (plan_id, household_id, instance_id, member_id, reason)
  select p.id, hid, i.id, m.id, x.reason
  from jsonb_to_recordset($5) as x (instance_id uuid, member_id uuid, reason text)
  join public.chore_instances i on i.id = x.instance_id and i.household_id = hid
    and i.due_date between $2 and $3 and i.assignee_id is null and i.status = 'pending' and not i.locked
  left join public.members m on m.id = x.member_id and m.household_id = hid and m.active;

  if found then
    if $4 then perform private.announce_draft(p); end if;
    return p.id;
  end if;
  if p.approve_by is null then
    delete from public.assignment_plans a where a.id = p.id;
    return null;
  end if;
  if $4 then perform private.finalize_plan(p.id, null); end if; -- không có gì để duyệt
  return p.id;
end $$;

-- Duyệt ------------------------------------------------------------------------

create function private.lock_draft(pid uuid) returns public.assignment_plans
language plpgsql security definer set search_path = '' as $$
declare p public.assignment_plans;
begin
  if not private.can('schedule.manage') then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  select * into p from public.assignment_plans where id = $1 and household_id = private.my_household_id() for update;
  if p.id is null then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  if p.status <> 'draft' then
    raise exception 'PLAN_CLOSED' using errcode = 'check_violation';
  end if;
  return p;
end $$;

create function public.set_plan_member(plan_id uuid, instance_id uuid, member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.assignment_plans := private.lock_draft($1);
begin
  if $3 is not null and not exists (
    select 1 from public.members m where m.id = $3 and m.household_id = p.household_id and m.active) then
    raise exception 'MEMBER_INACTIVE' using errcode = 'check_violation';
  end if;
  update public.assignment_items x set member_id = $3,
      reason = private.member_name(private.my_member_id()) || case when $3 is null then ' để trống khi duyệt.' else ' chọn khi duyệt.' end
    where x.plan_id = p.id and x.instance_id = $2;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
end $$;

create function public.approve_plan(plan_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.assignment_plans := private.lock_draft($1);
begin
  perform private.finalize_plan(p.id, private.my_member_id());
end $$;

create function public.discard_plan(plan_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.assignment_plans := private.lock_draft($1);
begin
  update public.assignment_plans set status = 'discarded', decided_by = private.my_member_id(), decided_at = now() where id = p.id;
end $$;

-- Cron ---------------------------------------------------------------------------

-- Tới giờ chạy của ngày cuối chu kỳ thì nhờ Edge Function `assign` lập bản nháp; thử lại mỗi 5 phút trong 6 giờ.
create function private.run_assignment(hid uuid, ts timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  tz text := (select timezone from public.households where id = $1);
  since_run timestamp := ($2 at time zone tz) - coalesce(private.config($1, 'schedule') ->> 'run_at', '20:00')::time;
  day date := since_run::date;
  upcoming record;
  p public.assignment_plans;
  url text := regexp_replace(private.secret('push_url'), '/push$', '/assign');
begin
  update public.assignment_plans set status = 'discarded', decided_at = now()
    where household_id = $1 and status = 'draft' and approve_by is null and end_date < ($2 at time zone tz)::date;
  for p in select * from public.assignment_plans where household_id = $1 and status = 'draft' and approve_by <= $2 loop
    perform private.finalize_plan(p.id, null);
  end loop;

  if (select c.end_date from private.cycle($1, day) c) <> day or since_run::time >= '06:00' then return; end if;
  select * into upcoming from private.cycle($1, day + 1);
  if exists (select 1 from public.assignment_plans a
    where a.household_id = $1 and a.end_date = upcoming.end_date and a.approve_by is not null) then return; end if;

  -- Người duyệt đã tự tạo bản nháp thì giữ bản đó, chỉ thêm hạn duyệt.
  update public.assignment_plans a set approve_by = private.approve_deadline($1, upcoming.start_date)
    where a.household_id = $1 and a.end_date = upcoming.end_date and a.status = 'draft' returning * into p;
  if p.id is not null then
    perform private.announce_draft(p);
    return;
  end if;

  if url is null then return; end if;
  insert into private.assignment_requests as r values ($1, $2)
    on conflict (household_id) do update set requested_at = excluded.requested_at
    where r.requested_at <= excluded.requested_at - interval '5 minutes';
  if found then
    perform net.http_post(url := url,
      headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', private.secret('push_secret')),
      body := jsonb_build_object('household_id', $1, 'day', upcoming.start_date),
      timeout_milliseconds := 20000);
  end if;
end $$;

create or replace function private.tick() returns void
language plpgsql security definer set search_path = '' as $$
declare hid uuid;
begin
  for hid in select id from public.households loop
    begin
      perform private.run_household(hid, now());
    exception when others then -- cấu hình sai ở một nhà không được chặn nhà khác
      raise warning 'run_household %: %', hid, sqlerrm;
    end;
    begin
      perform private.run_assignment(hid, now());
    exception when others then
      raise warning 'run_assignment %: %', hid, sqlerrm;
    end;
  end loop;
  perform private.dispatch_push();
end $$;

-- Báo vắng: trả lại việc trùng ngày bận --------------------------------------------

create function public.release_chores(instance_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_member_id();
  r record;
  n integer := 0;
begin
  for r in
    with released as (
      update public.chore_instances i set assignee_id = null
      from public.chore_instances old
      where old.id = i.id and i.id = any ($1) and i.household_id = private.my_household_id()
        and i.status = 'pending' and i.due_date >= private.today()
        and (i.assignee_id = me or private.can('schedule.manage')) and private.is_busy(i.assignee_id, i.due_date)
      returning old.assignee_id as who, i.title)
    select who, count(*)::integer as n, array_agg(title order by title) as titles from released group by who
  loop
    perform private.notify_planners(private.my_household_id(), private.member_name(r.who) || ' vắng nhà, trả lại ' || r.n || ' việc',
      private.task_list(r.titles) || '. Cần người nhận.', '/viec-nha');
    n := n + r.n;
  end loop;
  return n;
end $$;

-- Mua sắm ------------------------------------------------------------------------

-- Đánh dấu đã mua chỉ qua RPC để không gắn nhầm người mua hay khoản chi.
revoke update on public.shopping_items from authenticated;
grant update (title, qty) on public.shopping_items to authenticated;

create function private.buy_items(item_ids uuid[], eid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.shopping_items s set bought_by = private.my_member_id(), bought_at = now(), expense_id = $2
    where s.id = any ($1) and s.household_id = private.my_household_id() and s.bought_at is null;
  if not found or (select count(*) from public.shopping_items s where s.id = any ($1) and s.bought_at = now())
    <> (select count(distinct x) from unnest($1) x) then
    raise exception 'ALREADY_BOUGHT' using errcode = 'check_violation';
  end if;
end $$;

create function public.mark_items_bought(item_ids uuid[]) returns void
language sql security definer set search_path = '' as $$ select private.buy_items($1, null) $$;

create function public.unmark_item_bought(item_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.shopping_items s set bought_by = null, bought_at = null
    where s.id = $1 and s.household_id = private.my_household_id() and s.expense_id is null;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
end $$;

-- Ghi một khoản chi cho các món đã mua; quyền và phần chia kiểm tra trong save_expense.
create function public.save_shopping_expense(
  item_ids uuid[], payer_id uuid, amount_vnd bigint, category text, note text, spent_at date,
  split_type text, member_ids uuid[], shares bigint[], weights integer[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare eid uuid;
begin
  eid := public.save_expense(null, $2, $3, $4, $5, $6, $7, $8, $9, $10);
  update public.expenses e set source = 'shopping' where e.id = eid and e.payer_id is not null;
  perform private.buy_items($1, eid);
  return eid;
end $$;

-- Như migration 7, thêm điều kiện bỏ qua khi đang chốt bản nháp.
create or replace function private.on_assignment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_member_id();
  r record;
begin
  if me is null or current_setting('app.skip_assignment_notice', true) = 'on' then return null; end if;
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

revoke execute on all functions in schema private from public;
revoke execute on function public.fill_cycle(uuid, uuid[], date[]), public.get_assignment_input(uuid, date),
  public.save_assignment_plan(uuid, date, date, boolean, jsonb), public.set_plan_member(uuid, uuid, uuid),
  public.approve_plan(uuid), public.discard_plan(uuid), public.release_chores(uuid[]),
  public.mark_items_bought(uuid[]), public.unmark_item_bought(uuid),
  public.save_shopping_expense(uuid[], uuid, bigint, text, text, date, text, uuid[], bigint[], integer[])
  from public, anon;
grant execute on function public.fill_cycle(uuid, uuid[], date[]), public.get_assignment_input(uuid, date),
  public.save_assignment_plan(uuid, date, date, boolean, jsonb) to authenticated, service_role;
grant execute on function public.set_plan_member(uuid, uuid, uuid),
  public.approve_plan(uuid), public.discard_plan(uuid), public.release_chores(uuid[]),
  public.mark_items_bought(uuid[]), public.unmark_item_bought(uuid),
  public.save_shopping_expense(uuid[], uuid, bigint, text, text, date, text, uuid[], bigint[], integer[])
  to authenticated;

-- Giai đoạn 4b: quản trị. Nhật ký + hoàn tác, kiểm tra cấu hình, tạm dừng lịch, duyệt đổi việc, vô hiệu hoá, nhắn cả nhà.

-- Tiện ích ------------------------------------------------------------------

create function private.feature(hid uuid, name text, fallback boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((private.config($1, 'features') ->> $2)::boolean, $3)
$$;

create function private.is_paused(hid uuid, day date) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.schedule_pauses p where p.household_id = $1 and $2 between p.start_date and p.end_date)
$$;

alter table public.notification_settings drop constraint notification_settings_muted_types_check;
alter table public.notification_settings add constraint notification_settings_muted_types_check check (muted_types <@
  array['digest', 'chore_reminder', 'bill', 'swap', 'assignment', 'expense', 'weekly', 'household']);

-- Báo mọi người đang ở trong nhà, trừ người thao tác.
create function private.notify_house(hid uuid, title text, body text, url text) returns void
language sql security definer set search_path = '' as $$
  select private.notify(m.id, 'household', $2, $3, $4) from public.members m
  where m.household_id = $1 and m.active and m.id is distinct from private.my_member_id()
$$;

-- Cấu hình ------------------------------------------------------------------

-- Cron đọc trực tiếp các giá trị này nên giá trị sai phải bị chặn ngay khi lưu.
create function private.config_ok(key text, v jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  clock constant text := '^([01][0-9]|2[0-3]):[0-5][0-9]$';
begin
  return coalesce(case $1
    when 'features' then not exists (select 1 from jsonb_each(v) e where jsonb_typeof(e.value) <> 'boolean')
    when 'schedule' then (v ->> 'cycle_weeks') ~ '^[12]$' and (v ->> 'run_dow') ~ '^[1-7]$'
      and (v ->> 'run_at') ~ clock and (v ->> 'approve_by') ~ clock and (v ->> 'morning_digest_at') ~ clock
      and coalesce(v ->> 'chore_reminder_at', '20:00') ~ clock
      and jsonb_typeof(v -> 'bill_reminder_days') = 'array' and jsonb_array_length(v -> 'bill_reminder_days') <= 5
      and not exists (select 1 from jsonb_array_elements_text(v -> 'bill_reminder_days') d where d !~ '^([0-9]|[12][0-9]|30)$')
    when 'quiet_hours' then (v ->> 'from') ~ clock and (v ->> 'to') ~ clock
    when 'algorithm' then (v ->> 'balance')::numeric between 0 and 5 and (v ->> 'repeat')::numeric between 0 and 10
      and (v ->> 'like')::numeric between -10 and 0 and (v ->> 'dislike')::numeric between 0 and 10
    when 'expense_rules' then (v ->> 'default_split') in ('equal', 'ratio', 'exact')
      and (v ->> 'fund_monthly_vnd') ~ '^[0-9]{1,12}$'
      and jsonb_typeof(v -> 'categories') = 'array' and jsonb_array_length(v -> 'categories') between 1 and 20
      and not exists (select 1 from jsonb_array_elements(v -> 'categories') c
        where jsonb_typeof(c) <> 'string' or char_length(btrim(c #>> '{}')) not between 1 and 40)
    else false end, false);
exception when others then
  return false;
end $$;
create function private.check_config() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and not private.config_ok(new.key, new.value) then
    raise exception 'CONFIG_INVALID' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger household_config_check before update on public.household_config
  for each row execute function private.check_config();
-- Khoá do hệ thống tạo sẵn; người dùng chỉ đổi giá trị.
revoke insert, update, delete on public.household_config from authenticated;
grant update (value) on public.household_config to authenticated;

-- Tạm dừng lịch ----------------------------------------------------------------

-- paused = bị bỏ qua vì tạm dừng, khác với việc quản lý bỏ qua từng lần. Người được giao vẫn giữ để khôi phục.
alter table public.chore_instances add column paused boolean not null default false,
  add check (not paused or status = 'skipped');

create function private.on_pause() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.schedule_pauses := case when tg_op = 'DELETE' then old else new end;
begin
  if tg_op = 'INSERT' then
    update public.chore_instances set status = 'skipped', paused = true
      where household_id = p.household_id and chore_id is not null and status in ('pending', 'overdue')
        and due_date between p.start_date and p.end_date;
  else
    update public.chore_instances i set status = 'pending', paused = false
      where i.household_id = p.household_id and i.paused and i.due_date between p.start_date and p.end_date
        and i.due_date >= private.house_today(p.household_id) and not private.is_paused(p.household_id, i.due_date);
  end if;
  if private.my_member_id() is not null then
    perform private.notify_house(p.household_id,
      case tg_op when 'INSERT' then 'Tạm dừng việc nhà ' else 'Việc nhà chạy lại bình thường ' end || private.date_range(p.start_date, p.end_date),
      case tg_op when 'INSERT' then coalesce(nullif(p.reason, '') || '. ', '') || 'Việc lặp lại trong những ngày này được bỏ qua.'
        else 'Mở app để xem việc của bạn.' end, '/viec-nha');
  end if;
  return null;
end $$;
create trigger schedule_pauses_apply after insert or delete on public.schedule_pauses
  for each row execute function private.on_pause();
revoke update on public.schedule_pauses from authenticated;

create or replace function private.fill_instances(hid uuid, chore_ids uuid[], due_dates date[], horizon integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
  today date := private.house_today($1);
begin
  insert into public.chore_instances (household_id, chore_id, title, effort, due_date, assignee_id, status, paused)
  select c.household_id, c.id, c.title, c.effort, x.due,
    case when not private.is_busy(c.fixed_assignee_id, x.due) then private.active_member(c.fixed_assignee_id) end,
    case when private.is_paused(c.household_id, x.due) then 'skipped' else 'pending' end, private.is_paused(c.household_id, x.due)
  from unnest($2, $3) as x (chore_id, due)
  join public.chores c on c.id = x.chore_id
  where c.household_id = $1 and c.active and x.due between greatest(c.start_date, today) and today + $4
  on conflict (chore_id, due_date) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.save_chore(
  chore_id uuid, title text, effort integer, rrule text, start_date date,
  fixed_assignee_id uuid, due_dates date[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  hid uuid := private.my_household_id();
  cid uuid;
  old_fixed uuid;
begin
  if not private.can('chores.manage') then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  if $6 is not null and private.active_member($6) is null then
    raise exception 'MEMBER_INACTIVE' using errcode = 'check_violation';
  end if;

  if $1 is null then
    insert into public.chores (household_id, title, effort, rrule, start_date, fixed_assignee_id)
      values (hid, btrim($2), $3, $4, $5, $6) returning id into cid;
  else
    select c.id, c.fixed_assignee_id into cid, old_fixed from public.chores c
      where c.id = $1 and c.household_id = hid and c.active for update;
    if cid is null then
      raise exception 'NOT_FOUND' using errcode = 'no_data_found';
    end if;
    update public.chores c
      set title = btrim($2), effort = $3, rrule = $4, start_date = $5, fixed_assignee_id = $6
      where c.id = cid;
    delete from public.chore_instances i
      where i.chore_id = cid and (i.status = 'pending' or i.paused) and i.due_date >= private.today()
        and i.due_date <> all ($7);
    -- Nhật ký chỉ cần một dòng của việc, không ghi từng ngày.
    perform set_config('app.skip_audit', 'on', true);
    update public.chore_instances i
      set title = btrim($2), effort = $3,
        assignee_id = case when $6 is not null and $6 is distinct from old_fixed then $6 else i.assignee_id end
      where i.chore_id = cid and (i.status = 'pending' or i.paused) and i.due_date >= private.today();
    perform set_config('app.skip_audit', '', true);
  end if;

  perform public.ensure_chore_instances(array_fill(cid, array[cardinality($7)]), $7);
  return cid;
end $$;

create or replace function public.archive_chore(chore_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can('chores.manage') then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  update public.chores c set active = false
    where c.id = $1 and c.household_id = private.my_household_id();
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  delete from public.chore_instances i
    where i.chore_id = $1 and (i.status = 'pending' or i.paused) and i.due_date >= private.today();
end $$;

-- Tắt chấm điểm thì mỗi việc tính như nhau.
create or replace function private.earned(i public.chore_instances) returns integer
language sql stable security definer set search_path = '' as $$
  select case when $1.status = 'done' and $1.completed_at < (($1.due_date + 2)::timestamp at time zone h.timezone)
    then case when private.feature($1.household_id, 'effort_points', true) then $1.effort else 1 end else 0 end
  from public.households h where h.id = $1.household_id
$$;

create or replace function public.get_assignment_input(household_id uuid, day date) returns jsonb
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
        'effort', case when private.feature(hid, 'effort_points', true) then i.effort else 1 end, 'due_date', i.due_date, 'assignee_id', i.assignee_id,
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

create or replace function private.finalize_plan(pid uuid, actor uuid) returns void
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
    case when total = 0 then 'Mở app để xem lịch cả nhà.' else 'Tuần vừa rồi bạn ' || case when private.feature(p.household_id, 'effort_points', true) then 'được ' else 'xong ' end || s.points || case when private.feature(p.household_id, 'effort_points', true) then ' điểm' else ' việc đúng hạn' end || ', cả nhà xong '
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


-- Đổi việc cần duyệt (features.swap_approval) -----------------------------------------

alter table public.swap_requests drop constraint swap_requests_status_check;
alter table public.swap_requests add constraint swap_requests_status_check
  check (status in ('pending', 'awaiting', 'accepted', 'declined', 'cancelled')); -- awaiting = đã nhận, chờ duyệt
drop index public.swap_requests_one_pending;
create unique index swap_requests_one_open on public.swap_requests (instance_id) where status in ('pending', 'awaiting');

create or replace function private.cancel_stale_swaps() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.swap_requests set status = 'cancelled', responded_at = now()
    where instance_id = new.id and status in ('pending', 'awaiting');
  return null;
end $$;

create or replace function public.respond_swap(swap_id uuid, response text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.swap_requests;
  i public.chore_instances;
  me uuid := private.my_member_id();
begin
  select * into s from public.swap_requests
    where id = $1 and household_id = private.my_household_id();
  if s.id is null then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  -- Luôn khoá lần việc trước, giống các hàm khác, để không khoá chéo nhau.
  i := private.lock_instance(s.instance_id);
  select * into s from public.swap_requests where id = $1 for update;

  if response is null or response not in ('accepted', 'declined', 'cancelled')
     or me <> (case when response = 'cancelled' then s.from_member else s.to_member end) then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  if s.status <> 'pending' and not (s.status = 'awaiting' and response = 'cancelled') then
    raise exception 'SWAP_CLOSED' using errcode = 'check_violation';
  end if;
  if response = 'accepted' and private.feature(s.household_id, 'swap_approval', false) and not private.can('schedule.manage') then
    update public.swap_requests set status = 'awaiting' where id = s.id;
    return;
  end if;
  update public.swap_requests set status = response, responded_at = now() where id = s.id;
  if response = 'accepted' then
    update public.chore_instances set assignee_id = s.to_member where id = i.id;
  end if;
end $$;

create function public.decide_swap(swap_id uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.swap_requests;
begin
  if not private.can('schedule.manage') then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  select * into s from public.swap_requests where id = $1 and household_id = private.my_household_id();
  if s.id is null then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  perform private.lock_instance(s.instance_id);
  select * into s from public.swap_requests where id = $1 for update;
  if s.status <> 'awaiting' then
    raise exception 'SWAP_CLOSED' using errcode = 'check_violation';
  end if;
  update public.swap_requests set status = case when $2 then 'accepted' else 'declined' end, responded_at = now() where id = s.id;
  if $2 then update public.chore_instances set assignee_id = s.to_member where id = s.instance_id; end if;
end $$;

create or replace function private.on_swap() returns trigger
language plpgsql security definer set search_path = '' as $$
declare task text := (select i.title from public.chore_instances i where i.id = new.instance_id);
begin
  if private.my_member_id() is null then return null; end if;
  if tg_op = 'INSERT' then
    perform private.notify(new.to_member, 'swap', private.member_name(new.from_member) || ' nhờ bạn làm hộ',
      task || '. Mở app để nhận hoặc từ chối.', '/');
  elsif old.status = 'pending' and new.status = 'awaiting' then
    perform private.notify(new.from_member, 'swap', private.member_name(new.to_member) || ' đồng ý làm hộ', task || '. Đang chờ người quản lý lịch duyệt.', '/');
    perform private.notify_planners(new.household_id, 'Đổi việc cần duyệt',
      task || ': ' || private.member_name(new.from_member) || ' → ' || private.member_name(new.to_member), '/');
  elsif old.status = 'awaiting' and new.status in ('accepted', 'declined') then
    -- Khi được duyệt, người nhận đã có thông báo giao việc ở on_assignment.
    perform private.notify(m.id, 'swap', case new.status when 'accepted' then 'Đã duyệt đổi việc' else 'Đổi việc không được duyệt' end,
      task || case new.status when 'accepted' then ': ' || private.member_name(new.to_member) || ' sẽ làm.' else '. Người được giao không đổi.' end, '/')
    from public.members m where m.id <> private.my_member_id()
      and (m.id = new.from_member or (m.id = new.to_member and new.status = 'declined'));
  elsif old.status = 'pending' and new.status in ('accepted', 'declined') then
    perform private.notify(new.from_member, 'swap',
      private.member_name(new.to_member) || case new.status when 'accepted' then ' đã nhận làm hộ' else ' không nhận làm hộ được' end,
      task || case new.status when 'accepted' then '' else '. Việc vẫn là của bạn.' end, '/');
  end if;
  return null;
end $$;

-- Thêm: việc của ai bị người khác bỏ qua thì báo người đó.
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
  for r in select n.assignee_id as who, count(*) as n, min(n.title) as task
    from new_rows n join old_rows o on o.id = n.id
    where n.status = 'skipped' and o.status <> 'skipped' and not n.paused and n.assignee_id <> me group by n.assignee_id loop
    perform private.notify(r.who, 'assignment', 'Bạn được bỏ qua ' || case when r.n = 1 then r.task else r.n || ' việc' end,
      private.member_name(me) || ' đã bỏ việc này khỏi lịch.', '/viec-nha');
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


-- Nhật ký -----------------------------------------------------------------------

alter table public.audit_logs
  add column subjects uuid[] not null default '{}', -- người bị ảnh hưởng, được xem dòng này
  add column label text,                            -- tên việc, tên người… lúc thay đổi
  add column undone_at timestamptz,
  add column undone_by uuid;
alter table public.audit_logs add foreign key (household_id, undone_by) references public.members (household_id, id);

-- Quyền quản lý mảng tương ứng; null = chỉ Admin.
create function private.audit_permission(entity text) returns text
language sql immutable set search_path = '' as $$
  select case $1 when 'household_config' then 'settings.manage' when 'schedule_pauses' then 'schedule.manage'
    when 'chores' then 'chores.manage' when 'chore_instances' then 'schedule.manage' when 'assignment_plans' then 'schedule.manage'
    when 'expenses' then 'expenses.manage' when 'fund_entries' then 'fund.manage' when 'bills' then 'bills.manage' end
$$;
drop policy "audit read" on public.audit_logs;
create policy "audit read" on public.audit_logs for select to authenticated
  using (household_id = (select private.my_household_id())
    and (actor_id = (select private.my_member_id()) or (select private.my_member_id()) = any (subjects)
      or (select private.can('audit.view')) or private.can(private.audit_permission(entity))));

-- Tham số trigger: các cột cần theo dõi. Bản sửa chỉ lưu cột đã đổi. Việc cron làm không ghi, trừ tự chốt phân công.
create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_member_id();
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
begin
  if (me is null and tg_table_name <> 'assignment_plans')
    or (tg_table_name = 'chore_instances' and current_setting('app.skip_assignment_notice', true) = 'on')
    or current_setting('app.skip_audit', true) = 'on' then return null; end if;
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, o -> k), jsonb_object_agg(k, n -> k) into o, n
      from unnest(tg_argv) k where o -> k is distinct from n -> k;
    if n is null then return null; end if;
  end if;
  insert into public.audit_logs (household_id, actor_id, action, entity, entity_id, before, after, label, subjects)
  values ((r ->> 'household_id')::uuid, me, lower(tg_op), tg_table_name,
    coalesce(r ->> 'id', r ->> 'key', (r ->> 'member_id') || ':' || (r ->> 'permission_key')), o, n,
    case tg_table_name
      when 'chore_instances' then (r ->> 'title') || ' ' || to_char((r ->> 'due_date')::date, 'FMDD/FMMM')
      when 'schedule_pauses' then private.date_range((r ->> 'start_date')::date, (r ->> 'end_date')::date)
      when 'assignment_plans' then private.date_range((r ->> 'start_date')::date, (r ->> 'end_date')::date)
      when 'expenses' then coalesce(r ->> 'note', r ->> 'category')
      when 'fund_entries' then private.member_name((r ->> 'member_id')::uuid)
      when 'member_permissions' then private.member_name((r ->> 'member_id')::uuid)
      else coalesce(r ->> 'title', r ->> 'display_name') end,
    array_remove(array[case when tg_table_name = 'members' then (r ->> 'id')::uuid end, (r ->> 'member_id')::uuid,
      (o ->> 'assignee_id')::uuid, (r ->> 'assignee_id')::uuid, (r ->> 'payer_id')::uuid], null));
  return null;
end $$;

create trigger audit after update on public.household_config for each row execute function private.audit('value');
create trigger audit after update on public.members for each row execute function private.audit('role', 'active');
create trigger audit after insert or update or delete on public.member_permissions for each row execute function private.audit('granted');
create trigger audit after insert or delete on public.schedule_pauses for each row execute function private.audit();
create trigger audit after insert or update on public.chores for each row
  execute function private.audit('title', 'effort', 'rrule', 'start_date', 'fixed_assignee_id', 'active');
create trigger audit after update on public.chore_instances for each row
  when (old.paused = new.paused and (old.assignee_id is distinct from new.assignee_id or (old.status = 'skipped') <> (new.status = 'skipped')))
  execute function private.audit('assignee_id', 'status');
create trigger audit after update on public.assignment_plans for each row
  when (old.status = 'draft' and new.status = 'approved') execute function private.audit('status');
create trigger audit after update or delete on public.expenses for each row
  execute function private.audit('payer_id', 'amount_vnd', 'category', 'note', 'spent_at');
create trigger audit after insert or delete on public.fund_entries for each row execute function private.audit();
create trigger audit after insert or update on public.bills for each row
  execute function private.audit('title', 'category', 'est_amount', 'due_day', 'split_rule', 'rotation', 'active');

-- Hoàn tác một dòng nhật ký, chỉ khi giá trị chưa bị ai đổi tiếp. Bản thân việc hoàn tác cũng được ghi.
-- Trả về id việc lặp lại cần khớp lại lịch (ngày lặp tính bằng TypeScript), hoặc null.
create function public.undo_change(log_id bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  hid uuid := private.my_household_id();
  l public.audit_logs;
  cur jsonb;
  cond text;
  cols text;
begin
  select * into l from public.audit_logs where id = $1 and household_id = hid for update;
  if l.id is null then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  if l.entity not in ('household_config', 'members', 'member_permissions', 'schedule_pauses', 'chores', 'chore_instances', 'assignment_plans')
    or not (private.is_admin() or coalesce(private.can(private.audit_permission(l.entity)), false)) then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  if l.undone_at is not null then
    raise exception 'CHANGED_SINCE' using errcode = 'check_violation';
  end if;

  cond := 't.household_id = $2 and ' || case l.entity when 'household_config' then 't.key'
    when 'member_permissions' then 't.member_id || '':'' || t.permission_key' else 't.id::text' end || ' = $1';
  execute format('select to_jsonb(t) from public.%I t where %s for update', l.entity, cond) into cur using l.entity_id, hid;
  if (l.action = 'delete') <> (cur is null)
    or exists (select 1 from jsonb_each(l.after) e where l.action <> 'delete' and cur -> e.key is distinct from e.value
      and not (l.entity = 'chores' and l.action = 'insert'))
    or (l.entity = 'chore_instances' and cur ->> 'status' = 'done') then
    raise exception 'CHANGED_SINCE' using errcode = 'check_violation';
  end if;

  if l.entity = 'assignment_plans' then
    perform set_config('app.skip_audit', 'on', true);
    update public.chore_instances i set assignee_id = null from public.assignment_items x
      where x.plan_id = l.entity_id::uuid and i.id = x.instance_id and i.assignee_id = x.member_id
        and i.status = 'pending' and i.due_date >= private.today();
    update public.assignment_plans set status = 'discarded' where id = l.entity_id::uuid;
    perform set_config('app.skip_audit', '', true);
  elsif l.entity = 'chores' and l.action = 'insert' then
    perform public.archive_chore(l.entity_id::uuid);
  elsif l.action = 'insert' then
    execute format('delete from public.%I t where %s', l.entity, cond) using l.entity_id, hid;
  elsif l.action = 'delete' then
    execute format('insert into public.%1$I select * from jsonb_populate_record(null::public.%1$I, $1)', l.entity) using l.before;
  else
    select string_agg(quote_ident(k), ', ') into cols from jsonb_object_keys(l.before) k;
    execute format('update public.%1$I t set (%2$s) = (select %2$s from jsonb_populate_record(null::public.%1$I, $3)) where %3$s',
      l.entity, cols, cond) using l.entity_id, hid, l.before;
    if l.entity = 'chores' and l.before ? 'fixed_assignee_id' then
      perform set_config('app.skip_audit', 'on', true);
      update public.chore_instances i set assignee_id = private.active_member((l.before ->> 'fixed_assignee_id')::uuid)
        where i.chore_id = l.entity_id::uuid and (i.status = 'pending' or i.paused) and i.due_date >= private.today()
          and i.assignee_id is not distinct from (l.after ->> 'fixed_assignee_id')::uuid;
      perform set_config('app.skip_audit', '', true);
    end if;
    if l.entity = 'chores' and l.before ->> 'active' = 'false' then perform public.archive_chore(l.entity_id::uuid); end if;
  end if;
  update public.audit_logs set undone_at = now(), undone_by = private.my_member_id() where id = l.id;
  return case when l.entity = 'chores' and l.action = 'update' then l.entity_id::uuid end;
end $$;

-- Thành viên ----------------------------------------------------------------------

-- Rời nhà: việc sắp tới để trống, lời nhờ đang mở bị huỷ. Lịch sử và sổ nợ giữ nguyên.
create function private.on_member_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if old.active and not new.active then
    perform set_config('app.skip_audit', 'on', true);
    update public.chore_instances set assignee_id = null
      where assignee_id = new.id and due_date >= private.house_today(new.household_id)
        and (status = 'pending' or paused);
    get diagnostics n = row_count;
    perform set_config('app.skip_audit', '', true);
    update public.swap_requests set status = 'cancelled', responded_at = now()
      where to_member = new.id and status in ('pending', 'awaiting');
    if n > 0 then
      perform private.notify_planners(new.household_id, new.display_name || ' đã rời nhà', n || ' việc sắp tới đang trống, cần người nhận.', '/viec-nha');
    end if;
  end if;
  if new.role <> old.role and private.my_member_id() is not null and new.id <> private.my_member_id() then
    perform private.notify(new.id, 'household', 'Vai trò của bạn đã đổi',
      'Bạn là ' || case new.role when 'admin' then 'Admin' when 'manager' then 'Quản lý' else 'Thành viên' end || '.', '/nha');
  end if;
  return null;
end $$;
create trigger members_change after update of active, role on public.members
  for each row execute function private.on_member_change();

-- Cấp nhiều quyền liền nhau thì chỉ báo một lần trong 10 phút.
create function private.on_permission_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.member_permissions := case when tg_op = 'DELETE' then old else new end;
begin
  if private.my_member_id() is not null and p.member_id <> private.my_member_id() then
    perform private.notify(p.member_id, 'household', 'Quyền của bạn đã đổi', 'Mở app để xem bạn đang quản lý được những mảng nào.',
      '/nha/quan-tri', 'permission:' || floor(extract(epoch from now()) / 600));
  end if;
  return null;
end $$;
create trigger permission_change after insert or update or delete on public.member_permissions
  for each row execute function private.on_permission_change();

create function public.send_broadcast(message text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_member_id();
  content text := btrim($1);
begin
  if not private.can('notify.broadcast') then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  if content is null or char_length(content) not between 1 and 200 then
    raise exception 'MESSAGE_INVALID' using errcode = 'check_violation';
  end if;
  perform 1 from public.members where id = me for update;
  if exists (select 1 from public.audit_logs a where a.actor_id = me and a.entity = 'broadcast' and a.created_at > now() - interval '1 minute') then
    raise exception 'TOO_SOON' using errcode = 'check_violation';
  end if;
  insert into public.audit_logs (household_id, actor_id, action, entity, label)
    values (private.my_household_id(), me, 'insert', 'broadcast', content);
  perform private.notify_house(private.my_household_id(), private.member_name(me) || ' nhắn cả nhà', content, '/nha/thong-bao');
end $$;

-- Điểm và số việc đã xong của mình trong khoảng ngày (theo ngày đến hạn).
create function public.my_points(start_date date, end_date date) returns table (points bigint, done bigint)
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(private.earned(i)), 0), count(*) from public.chore_instances i
  where i.completed_by = private.my_member_id() and i.status = 'done' and i.due_date between $1 and $2
$$;

create or replace function private.cleanup() returns void
language sql security definer set search_path = '' as $$
  delete from public.notifications where created_at < now() - interval '90 days';
  delete from public.audit_logs where created_at < now() - interval '1 year';
  delete from cron.job_run_details where end_time < now() - interval '7 days';
$$;

revoke execute on all functions in schema private from public;
grant execute on function private.audit_permission(text), private.config_ok(text, jsonb) to authenticated;
revoke execute on function public.decide_swap(uuid, boolean), public.undo_change(bigint), public.send_broadcast(text),
  public.my_points(date, date) from public, anon;
grant execute on function public.decide_swap(uuid, boolean), public.undo_change(bigint), public.send_broadcast(text),
  public.my_points(date, date) to authenticated;

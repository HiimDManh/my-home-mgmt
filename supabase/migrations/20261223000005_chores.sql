-- Giai đoạn 1: việc nhà. Ngày lặp tính ở src/lib/domain/recurrence.ts rồi truyền vào đây.

alter table public.chore_instances add column created_by uuid; -- người tạo việc một lần
alter table public.chore_instances add foreign key (household_id, created_by)
  references public.members (household_id, id);

create function private.today() returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone timezone)::date from public.households where id = private.my_household_id()
$$;

-- Người phụ trách cố định, bỏ qua nếu đã bị vô hiệu hoá.
create function private.active_member(mid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.members where id = $1 and active
$$;

-- Thành viên tạo việc một lần: cho mình hoặc để trống. Giao cho người khác cần schedule.manage.
create policy "one-off insert" on public.chore_instances for insert to authenticated
  with check (household_id = (select private.my_household_id())
    and chore_id is null and created_by = (select private.my_member_id())
    and status = 'pending' and not locked and reason is null
    and (assignee_id is null or assignee_id = (select private.my_member_id())));
create policy "one-off delete" on public.chore_instances for delete to authenticated
  using (household_id = (select private.my_household_id())
    and chore_id is null and created_by = (select private.my_member_id()) and status <> 'done');

-- Đổi người hoặc xong việc thì lời nhờ đang chờ không còn ý nghĩa.
create function private.cancel_stale_swaps() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.swap_requests set status = 'cancelled', responded_at = now()
    where instance_id = new.id and status = 'pending';
  return null;
end $$;
create trigger chore_instances_cancel_swaps after update on public.chore_instances
  for each row when (old.assignee_id is distinct from new.assignee_id or old.status <> new.status)
  execute function private.cancel_stale_swaps();

-- Bù các lần việc còn thiếu trong 14 ngày. Ai trong nhà cũng gọi được: nội dung lấy từ chores.
create function public.ensure_chore_instances(chore_ids uuid[], due_dates date[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.chore_instances (household_id, chore_id, title, effort, due_date, assignee_id)
  select c.household_id, c.id, c.title, c.effort, x.due, private.active_member(c.fixed_assignee_id)
  from unnest($1, $2) as x (chore_id, due)
  join public.chores c on c.id = x.chore_id
  where c.household_id = private.my_household_id() and c.active
    and x.due between greatest(c.start_date, private.today()) and private.today() + 13
  on conflict (chore_id, due_date) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Tạo (chore_id null) hoặc sửa việc lặp lại, đồng thời khớp lại các lần việc chưa làm từ hôm nay.
create function public.save_chore(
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
      where i.chore_id = cid and i.status = 'pending' and i.due_date >= private.today()
        and i.due_date <> all ($7);
    update public.chore_instances i
      set title = btrim($2), effort = $3,
        assignee_id = case when $6 is not null and $6 is distinct from old_fixed then $6 else i.assignee_id end
      where i.chore_id = cid and i.status = 'pending' and i.due_date >= private.today();
  end if;

  perform public.ensure_chore_instances(array_fill(cid, array[cardinality($7)]), $7);
  return cid;
end $$;

-- Ngừng việc: giữ lịch sử, bỏ các lần chưa làm từ hôm nay.
create function public.archive_chore(chore_id uuid) returns void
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
    where i.chore_id = $1 and i.status = 'pending' and i.due_date >= private.today();
end $$;

create function private.lock_instance(iid uuid) returns public.chore_instances
language plpgsql security definer set search_path = '' as $$
declare i public.chore_instances;
begin
  select * into i from public.chore_instances
    where id = $1 and household_id = private.my_household_id() for update;
  if i.id is null then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  return i;
end $$;

create function public.claim_chore(instance_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.chore_instances := private.lock_instance($1);
begin
  if i.assignee_id is not null or i.status not in ('pending', 'overdue') then
    raise exception 'ALREADY_TAKEN' using errcode = 'check_violation';
  end if;
  update public.chore_instances set assignee_id = private.my_member_id() where id = i.id;
end $$;

-- Đánh dấu xong / hoàn tác. Người quản lý lịch bấm hộ thì điểm vẫn tính cho người được giao.
create function public.set_chore_done(instance_id uuid, done boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.chore_instances := private.lock_instance($1);
  me uuid := private.my_member_id();
  manager boolean := private.can('schedule.manage');
begin
  if i.assignee_id is distinct from me and not manager then
    raise exception 'NOT_YOUR_CHORE' using errcode = 'insufficient_privilege';
  end if;
  if done then
    if i.assignee_id is null then
      raise exception 'NO_ASSIGNEE' using errcode = 'check_violation';
    end if;
    if i.status = 'skipped' then
      raise exception 'NOT_FOUND' using errcode = 'no_data_found';
    end if;
    update public.chore_instances set status = 'done', completed_by = i.assignee_id, completed_at = now()
      where id = i.id and status <> 'done';
  elsif i.status = 'done' then
    if not manager and i.completed_at < now() - interval '24 hours' then
      raise exception 'TOO_LATE' using errcode = 'check_violation';
    end if;
    update public.chore_instances set status = 'pending', completed_by = null, completed_at = null
      where id = i.id;
  end if;
end $$;

-- Người được nhờ: accepted / declined. Người nhờ: cancelled.
create function public.respond_swap(swap_id uuid, response text) returns void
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
  if s.status <> 'pending' then
    raise exception 'SWAP_CLOSED' using errcode = 'check_violation';
  end if;
  update public.swap_requests set status = response, responded_at = now() where id = s.id;
  if response = 'accepted' then
    update public.chore_instances set assignee_id = s.to_member where id = i.id;
  end if;
end $$;

revoke execute on function private.today(), private.active_member(uuid), private.cancel_stale_swaps(),
  private.lock_instance(uuid) from public;
revoke execute on function public.ensure_chore_instances(uuid[], date[]),
  public.save_chore(uuid, text, integer, text, date, uuid, date[]), public.archive_chore(uuid),
  public.claim_chore(uuid), public.set_chore_done(uuid, boolean), public.respond_swap(uuid, text)
  from public, anon;
grant execute on function public.ensure_chore_instances(uuid[], date[]),
  public.save_chore(uuid, text, integer, text, date, uuid, date[]), public.archive_chore(uuid),
  public.claim_chore(uuid), public.set_chore_done(uuid, boolean), public.respond_swap(uuid, text)
  to authenticated;

alter publication supabase_realtime add table public.chore_instances, public.swap_requests;

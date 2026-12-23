-- Quyền hiệu lực = quyền mặc định của role + member_permissions; admin luôn có mọi quyền.
-- manager không có quyền mặc định: chỉ thao tác được mảng admin cấp.

create schema if not exists private; -- không expose qua PostgREST
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

insert into public.role_permissions (role, permission_key)
select 'admin', unnest(array[
  'chores.manage', 'schedule.manage', 'expenses.manage', 'fund.manage', 'bills.manage',
  'members.manage', 'settings.manage', 'notify.broadcast', 'audit.view']);

create function private.my_member_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.members where user_id = (select auth.uid()) and active
$$;

create function private.my_household_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.members where user_id = (select auth.uid()) and active
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where user_id = (select auth.uid()) and active and role = 'admin')
$$;

-- Người dùng chỉ hỏi được quyền trong nhà mình; service_role/cron (auth.uid() null) hỏi được tất cả.
create function public.has_permission(member_id uuid, key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select m.role = 'admin' or coalesce(
      (select mp.granted from public.member_permissions mp
        where mp.member_id = m.id and mp.permission_key = $2),
      exists (select 1 from public.role_permissions rp
        where rp.role = m.role and rp.permission_key = $2))
    from public.members m
    where m.id = $1 and m.active
      and ((select auth.uid()) is null or m.household_id = private.my_household_id())
  ), false)
$$;

-- Dạng rút gọn cho policy: "người đang đăng nhập có quyền này không".
create function private.can(key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_permission(private.my_member_id(), $1)
$$;

revoke execute on all functions in schema private from public;
grant execute on all functions in schema private to authenticated, service_role;
revoke execute on function public.has_permission(uuid, text) from public, anon;
grant execute on function public.has_permission(uuid, text) to authenticated, service_role;

-- Nhà luôn có ít nhất 1 admin đang hoạt động (áp dụng cho cả service_role).
create function private.guard_last_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.active
     and (tg_op = 'DELETE' or new.role <> 'admin' or not new.active) then
    -- Khoá dòng nhà để hai admin không cùng lúc tự hạ quyền. Không thấy = đang xoá cả nhà.
    perform 1 from public.households where id = old.household_id for update;
    if found and not exists (
      select 1 from public.members
      where household_id = old.household_id and id <> old.id and role = 'admin' and active) then
      raise exception 'LAST_ADMIN' using errcode = 'check_violation';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger members_last_admin before update or delete on public.members
  for each row execute function private.guard_last_admin();

-- Security invoker có chủ đích: current_user là 'authenticated' khi gọi thẳng qua API,
-- còn trong RPC security definer là owner nên được bỏ qua.
create function private.guard_member_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and not private.is_admin() then
    if new.role <> old.role then
      raise exception 'ADMIN_ONLY' using errcode = 'insufficient_privilege';
    end if;
    if new.active <> old.active and (old.role = 'admin' or not private.can('members.manage')) then
      raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end $$;
create trigger members_guard_update before update on public.members
  for each row execute function private.guard_member_update();

create function private.stamp_config() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then new.version := old.version + 1; end if;
  if current_user = 'authenticated' then new.updated_by := private.my_member_id(); end if;
  return new;
end $$;
create trigger household_config_stamp before insert or update on public.household_config
  for each row execute function private.stamp_config();

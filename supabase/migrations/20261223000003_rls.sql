-- Mặc định chặn hết: thu hồi quyền sẵn có rồi cấp lại đúng phần cần.
-- Thao tác của thành viên phải giới hạn theo CỘT (đánh dấu xong, nhận đổi việc, đóng hoá đơn,
-- xác nhận nhận tiền) cố ý không có policy: giai đoạn tương ứng thêm RPC security definer.

revoke all on all tables in schema public from anon, authenticated;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;

  -- Cả nhà cùng xem được
  foreach t in array array['members', 'household_config', 'schedule_pauses', 'chores',
    'chore_instances', 'swap_requests', 'availability', 'chore_preferences', 'expenses',
    'expense_splits', 'fund_entries', 'bills', 'bill_cycles', 'settlements', 'shopping_items'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "household read" on public.%I for select to authenticated
      using (household_id = (select private.my_household_id()))', t);
  end loop;
end $$;

-- Bảng chỉ người có quyền quản lý mới ghi
do $$
declare r record;
begin
  for r in select * from (values
    ('chores', 'chores.manage'),
    ('chore_instances', 'schedule.manage'),
    ('schedule_pauses', 'schedule.manage'),
    ('fund_entries', 'fund.manage'),
    ('bills', 'bills.manage'),
    ('bill_cycles', 'bills.manage'),
    ('household_config', 'settings.manage')
  ) as v(tbl, perm) loop
    execute format('grant insert, update, delete on public.%I to authenticated', r.tbl);
    execute format('create policy "manage insert" on public.%I for insert to authenticated
      with check (household_id = (select private.my_household_id()) and (select private.can(%L)))', r.tbl, r.perm);
    execute format('create policy "manage update" on public.%I for update to authenticated
      using (household_id = (select private.my_household_id()) and (select private.can(%L)))', r.tbl, r.perm);
    execute format('create policy "manage delete" on public.%I for delete to authenticated
      using (household_id = (select private.my_household_id()) and (select private.can(%L)))', r.tbl, r.perm);
  end loop;
end $$;

-- households
grant select, update (name) on public.households to authenticated;
create policy "household read" on public.households for select to authenticated
  using (id = (select private.my_household_id()));
create policy "manage update" on public.households for update to authenticated
  using (id = (select private.my_household_id()) and (select private.can('settings.manage')));

-- members: thêm người chỉ qua create_household / accept_invite; role & active do trigger canh
grant update (display_name, avatar_url, role, active) on public.members to authenticated;
create policy "self or manage update" on public.members for update to authenticated
  using (household_id = (select private.my_household_id())
    and (id = (select private.my_member_id()) or (select private.can('members.manage'))));

-- member_private
grant select, insert, update on public.member_private to authenticated;
create policy "self or admin" on public.member_private for all to authenticated
  using (household_id = (select private.my_household_id())
    and (member_id = (select private.my_member_id()) or (select private.is_admin())));

-- household_invites: tạo qua RPC; không trả token_hash ra ngoài
grant select (id, household_id, role, created_by, created_at, expires_at, accepted_by, accepted_at),
  delete on public.household_invites to authenticated;
create policy "manage read" on public.household_invites for select to authenticated
  using (household_id = (select private.my_household_id()) and (select private.can('members.manage')));
create policy "manage revoke" on public.household_invites for delete to authenticated
  using (household_id = (select private.my_household_id()) and (select private.can('members.manage'))
    and accepted_at is null);

-- role_permissions, member_permissions: chỉ admin cấp quyền, tránh tự nâng quyền
grant select on public.role_permissions to authenticated;
create policy "read" on public.role_permissions for select to authenticated using (true);

grant select, insert, update, delete on public.member_permissions to authenticated;
create policy "self read" on public.member_permissions for select to authenticated
  using (member_id = (select private.my_member_id()));
create policy "admin all" on public.member_permissions for all to authenticated
  using (household_id = (select private.my_household_id()) and (select private.is_admin()));

-- audit_logs: chỉ đọc; ghi bằng trigger/RPC security definer
grant select on public.audit_logs to authenticated;
create policy "audit read" on public.audit_logs for select to authenticated
  using (household_id = (select private.my_household_id())
    and (actor_id = (select private.my_member_id()) or (select private.can('audit.view'))));

-- swap_requests: chỉ nhờ được việc đang giao cho mình
grant insert on public.swap_requests to authenticated;
create policy "own request" on public.swap_requests for insert to authenticated
  with check (household_id = (select private.my_household_id())
    and from_member = (select private.my_member_id())
    and status = 'pending' and responded_at is null
    and exists (select 1 from public.chore_instances i
      where i.id = instance_id and i.assignee_id = from_member and i.status = 'pending'));

-- availability, chore_preferences: của mình, hoặc người quản lý lịch
grant insert, update, delete on public.availability, public.chore_preferences to authenticated;
create policy "self or manage" on public.availability for all to authenticated
  using (household_id = (select private.my_household_id())
    and (member_id = (select private.my_member_id()) or (select private.can('schedule.manage'))));
create policy "self or manage" on public.chore_preferences for all to authenticated
  using (household_id = (select private.my_household_id())
    and (member_id = (select private.my_member_id()) or (select private.can('schedule.manage'))));

-- expenses: ghi khoản mình trả; sửa/xoá khoản mình tạo trong 24 giờ
grant insert, delete, update (payer_id, amount_vnd, category, note, spent_at, source, split_type)
  on public.expenses to authenticated;
create policy "own or manage insert" on public.expenses for insert to authenticated
  with check (household_id = (select private.my_household_id())
    and created_by = (select private.my_member_id())
    and created_at = now()
    and ((payer_id = created_by and source <> 'fund') or (select private.can('expenses.manage'))));
create policy "own 24h or manage update" on public.expenses for update to authenticated
  using (household_id = (select private.my_household_id())
    and ((select private.can('expenses.manage'))
      or (created_by = (select private.my_member_id()) and created_at > now() - interval '24 hours')))
  with check (household_id = (select private.my_household_id())
    and ((select private.can('expenses.manage'))
      or (created_by = (select private.my_member_id()) and payer_id = created_by)));
create policy "own 24h or manage delete" on public.expenses for delete to authenticated
  using (household_id = (select private.my_household_id())
    and ((select private.can('expenses.manage'))
      or (created_by = (select private.my_member_id()) and created_at > now() - interval '24 hours')));

grant insert, update, delete on public.expense_splits to authenticated;
create policy "editable expense" on public.expense_splits for all to authenticated
  using (household_id = (select private.my_household_id())
    and ((select private.can('expenses.manage'))
      or exists (select 1 from public.expenses e
        where e.id = expense_id and e.created_by = (select private.my_member_id())
          and e.created_at > now() - interval '24 hours')));

-- settlements: người chuyển ghi nhận, rút lại được khi bên kia chưa xác nhận
grant insert (household_id, from_member, to_member, amount_vnd), delete on public.settlements to authenticated;
create policy "payer insert" on public.settlements for insert to authenticated
  with check (household_id = (select private.my_household_id())
    and (from_member = (select private.my_member_id()) or (select private.can('expenses.manage'))));
create policy "payer cancel" on public.settlements for delete to authenticated
  using (household_id = (select private.my_household_id()) and confirmed_at is null
    and (from_member = (select private.my_member_id()) or (select private.can('expenses.manage'))));

-- shopping_items: ai cũng thêm và đánh dấu đã mua
grant insert, delete, update (title, qty, bought_by, bought_at, expense_id) on public.shopping_items to authenticated;
create policy "add" on public.shopping_items for insert to authenticated
  with check (household_id = (select private.my_household_id()) and added_by = (select private.my_member_id()));
create policy "edit" on public.shopping_items for update to authenticated
  using (household_id = (select private.my_household_id()));
create policy "remove" on public.shopping_items for delete to authenticated
  using (household_id = (select private.my_household_id())
    and (added_by = (select private.my_member_id()) or (select private.can('expenses.manage'))));

-- push_subscriptions, notifications: chỉ của mình
grant select, insert, update, delete on public.push_subscriptions to authenticated;
create policy "own" on public.push_subscriptions for all to authenticated
  using (household_id = (select private.my_household_id()) and member_id = (select private.my_member_id()));
grant select, update (read_at) on public.notifications to authenticated;
create policy "own read" on public.notifications for select to authenticated
  using (household_id = (select private.my_household_id()) and member_id = (select private.my_member_id()));
create policy "own mark read" on public.notifications for update to authenticated
  using (household_id = (select private.my_household_id()) and member_id = (select private.my_member_id()));

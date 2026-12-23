-- Dữ liệu mẫu cho môi trường DEV. Không chạy trên database cả nhà đang dùng.
-- 1 nhà, 4 thành viên (1 admin, 1 manager, 2 member), 10 việc, 5 hoá đơn, 20 khoản chi.
do $$
declare
  hid constant uuid := '00000000-0000-4000-8000-000000000001';
  m uuid[] := array[
    '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000202',
    '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000204'];
  u uuid[] := array[
    '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000102',
    '00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000104'];
  names text[] := array['Daniel', 'Minh', 'Huy', 'Nam'];
  roles text[] := array['admin', 'manager', 'member', 'member'];
  cats text[] := array['Ăn uống', 'Đồ dùng', 'Ăn uống', 'Khác'];
  notes text[] := array['Đi chợ', 'Nước rửa chén, giấy', 'Ăn tối cuối tuần', 'Gửi xe'];
  amt bigint;
  payer uuid;
  eid uuid;
  base bigint;
begin
  insert into public.households (id, name) values (hid, 'Nhà Mình');
  perform private.seed_config(hid);

  for i in 1..4 loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', u[i], 'authenticated', 'authenticated',
      lower(names[i]) || '@example.com', '', now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
    insert into public.members (id, household_id, user_id, display_name, role)
    values (m[i], hid, u[i], names[i], roles[i]);
  end loop;

  -- Minh lo mảng chi tiêu và hoá đơn
  insert into public.member_permissions (household_id, member_id, permission_key, granted) values
    (hid, m[2], 'expenses.manage', true),
    (hid, m[2], 'bills.manage', true),
    (hid, m[2], 'fund.manage', true);

  insert into public.chores (household_id, title, effort, rrule) values
    (hid, 'Rửa bát', 2, 'FREQ=DAILY'),
    (hid, 'Đổ rác', 1, 'FREQ=DAILY'),
    (hid, 'Nấu cơm tối', 3, 'FREQ=DAILY'),
    (hid, 'Quét nhà', 2, 'FREQ=WEEKLY;BYDAY=MO,WE,FR'),
    (hid, 'Lau nhà', 3, 'FREQ=WEEKLY;BYDAY=SA'),
    (hid, 'Giặt và phơi đồ', 2, 'FREQ=DAILY;INTERVAL=3'),
    (hid, 'Dọn nhà vệ sinh', 4, 'FREQ=WEEKLY;BYDAY=SU'),
    (hid, 'Đi chợ', 3, 'FREQ=WEEKLY;BYDAY=TU,SA'),
    (hid, 'Dọn tủ lạnh', 3, 'FREQ=DAILY;INTERVAL=14'),
    (hid, 'Tổng vệ sinh bếp', 5, 'FREQ=MONTHLY;BYMONTHDAY=1');

  insert into public.bills (household_id, title, category, est_amount, due_day, rotation) values
    (hid, 'Tiền điện', 'Điện nước', 900000, 15, m),
    (hid, 'Tiền nước', 'Điện nước', 200000, 18, m),
    (hid, 'Internet', 'Internet', 250000, 5, m),
    (hid, 'Phí quản lý', 'Khác', 600000, 10, m),
    (hid, 'Gas', 'Điện nước', 450000, 25, m);

  -- 20 khoản chi chia đều, trải trong 40 ngày; phần lẻ dồn cho người trả
  for i in 1..20 loop
    payer := m[(i - 1) % 4 + 1];
    amt := 50000 + i * 13001;
    base := amt / 4;
    insert into public.expenses (household_id, payer_id, amount_vnd, category, note, spent_at, created_by, created_at)
    values (hid, payer, amt, cats[(i - 1) % 4 + 1], notes[(i - 1) % 4 + 1],
      current_date - i * 2, payer, now() - make_interval(days => i * 2))
    returning id into eid;
    insert into public.expense_splits (household_id, expense_id, member_id, share_vnd)
    select hid, eid, x, base + case when x = payer then amt - base * 4 else 0 end from unnest(m) x;
  end loop;
end $$;

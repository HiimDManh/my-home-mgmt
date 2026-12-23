-- Toàn bộ bảng. Quy ước:
--  * mọi bảng có household_id trực tiếp; khoá ngoại kép (household_id, x_id) chặn tham chiếu chéo nhà
--  * tiền là bigint VNĐ
--  * thành viên không bao giờ bị xoá, chỉ active = false để giữ lịch sử

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  timezone text not null default 'Asia/Ho_Chi_Minh',
  created_at timestamptz not null default now()
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  user_id uuid references auth.users on delete set null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  role text not null default 'member' check (role in ('admin', 'manager', 'member')),
  avatar_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (household_id, id),
  unique (household_id, user_id)
);
-- Mỗi tài khoản chỉ thuộc một nhà đang hoạt động.
create unique index members_one_active_household on public.members (user_id) where active;

-- Tách khỏi members vì RLS chặn theo dòng, không theo cột: chỉ admin và chính chủ đọc được.
create table public.member_private (
  member_id uuid primary key,
  household_id uuid not null references public.households on delete cascade,
  phone text,
  bank_bin text check (bank_bin ~ '^[0-9]{6}$'),
  bank_account text check (bank_account ~ '^[0-9A-Za-z]{4,24}$'),
  bank_account_name text,
  foreign key (household_id, member_id) references public.members (household_id, id) on delete cascade
);

-- Chỉ lưu hash của token; link mời dùng một lần.
create table public.household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  token_hash text not null unique,
  role text not null default 'member' check (role in ('admin', 'manager', 'member')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid,
  accepted_at timestamptz,
  foreign key (household_id, created_by) references public.members (household_id, id),
  foreign key (household_id, accepted_by) references public.members (household_id, id)
);
create index on public.household_invites (household_id);

-- Phân quyền & cấu hình ------------------------------------------------------

create table public.role_permissions (
  role text not null check (role in ('admin', 'manager', 'member')),
  permission_key text not null check (permission_key ~ '^[a-z]+\.[a-z]+$'),
  primary key (role, permission_key)
);

create table public.member_permissions (
  member_id uuid not null,
  household_id uuid not null references public.households on delete cascade,
  permission_key text not null check (permission_key in (
    'chores.manage', 'schedule.manage', 'expenses.manage', 'fund.manage', 'bills.manage',
    'members.manage', 'settings.manage', 'notify.broadcast', 'audit.view')),
  granted boolean not null,
  primary key (member_id, permission_key),
  foreign key (household_id, member_id) references public.members (household_id, id) on delete cascade
);

create table public.household_config (
  household_id uuid not null references public.households on delete cascade,
  key text not null,
  value jsonb not null,
  version integer not null default 1,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (household_id, key),
  foreign key (household_id, updated_by) references public.members (household_id, id)
);

create table public.schedule_pauses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  start_date date not null,
  end_date date not null,
  reason text,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index on public.schedule_pauses (household_id, start_date);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households on delete cascade,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now(),
  foreign key (household_id, actor_id) references public.members (household_id, id)
);
create index on public.audit_logs (household_id, created_at desc);

-- Việc nhà -------------------------------------------------------------------

create table public.chores (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  effort smallint not null check (effort between 1 and 5),
  rrule text not null,
  start_date date not null default current_date, -- mốc DTSTART cho "mỗi N ngày"
  fixed_assignee_id uuid,                        -- khoá việc cố định cho một người
  active boolean not null default true,
  checklist jsonb not null default '[]' check (jsonb_typeof(checklist) = 'array'),
  created_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, fixed_assignee_id) references public.members (household_id, id)
);

-- chore_id null = việc phát sinh một lần. title/effort chụp lại để sửa việc không đổi lịch sử.
create table public.chore_instances (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  chore_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  effort smallint not null check (effort between 1 and 5),
  due_date date not null,
  assignee_id uuid,
  status text not null default 'pending' check (status in ('pending', 'done', 'skipped', 'overdue')),
  completed_by uuid,
  completed_at timestamptz,
  reason text,
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (household_id, id),
  unique (chore_id, due_date),
  check ((status = 'done') = (completed_by is not null and completed_at is not null)),
  foreign key (household_id, chore_id) references public.chores (household_id, id),
  foreign key (household_id, assignee_id) references public.members (household_id, id),
  foreign key (household_id, completed_by) references public.members (household_id, id)
);
create index on public.chore_instances (household_id, due_date);
create index on public.chore_instances (assignee_id, due_date);

create table public.swap_requests (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  instance_id uuid not null,
  from_member uuid not null,
  to_member uuid not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (from_member <> to_member),
  foreign key (household_id, instance_id) references public.chore_instances (household_id, id) on delete cascade,
  foreign key (household_id, from_member) references public.members (household_id, id),
  foreign key (household_id, to_member) references public.members (household_id, id)
);
create index on public.swap_requests (household_id, status);
create unique index swap_requests_one_pending on public.swap_requests (instance_id) where status = 'pending';

create table public.availability (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  member_id uuid not null,
  start_date date not null,
  end_date date not null,
  type text not null default 'away' check (type in ('away', 'exam', 'hometown', 'busy')),
  note text,
  check (end_date >= start_date),
  foreign key (household_id, member_id) references public.members (household_id, id)
);
create index on public.availability (household_id, start_date);

create table public.chore_preferences (
  household_id uuid not null references public.households on delete cascade,
  member_id uuid not null,
  chore_id uuid not null,
  value smallint not null check (value in (-1, 2)), -- -1 thích, +2 không thích
  primary key (member_id, chore_id),
  foreign key (household_id, member_id) references public.members (household_id, id),
  foreign key (household_id, chore_id) references public.chores (household_id, id) on delete cascade
);

-- Chi tiêu -------------------------------------------------------------------

-- source = 'fund': trả từ quỹ chung nên không có người trả và không có phần chia.
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  payer_id uuid,
  amount_vnd bigint not null check (amount_vnd > 0),
  category text not null,
  note text,
  spent_at date not null default current_date,
  source text not null default 'manual' check (source in ('manual', 'bill', 'shopping', 'fund')),
  split_type text not null default 'equal' check (split_type in ('equal', 'ratio', 'exact')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (household_id, id),
  check ((source = 'fund') = (payer_id is null)),
  foreign key (household_id, payer_id) references public.members (household_id, id),
  foreign key (household_id, created_by) references public.members (household_id, id)
);
create index on public.expenses (household_id, spent_at desc);

create table public.expense_splits (
  household_id uuid not null references public.households on delete cascade,
  expense_id uuid not null,
  member_id uuid not null,
  share_vnd bigint not null check (share_vnd >= 0),
  primary key (expense_id, member_id),
  foreign key (household_id, expense_id) references public.expenses (household_id, id) on delete cascade,
  foreign key (household_id, member_id) references public.members (household_id, id)
);
create index on public.expense_splits (member_id);

create table public.fund_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  member_id uuid not null,
  amount_vnd bigint not null check (amount_vnd > 0),
  type text not null check (type in ('contribution', 'withdrawal')),
  expense_id uuid,
  note text,
  created_at timestamptz not null default now(),
  foreign key (household_id, member_id) references public.members (household_id, id),
  foreign key (household_id, expense_id) references public.expenses (household_id, id) on delete cascade
);
create index on public.fund_entries (household_id, created_at desc);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  category text not null default 'Điện nước',
  est_amount bigint check (est_amount > 0),
  due_day smallint not null check (due_day between 1 and 31), -- tháng ngắn: lấy ngày cuối tháng
  split_rule jsonb not null default '{"type":"equal"}',
  rotation uuid[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (household_id, id)
);

create table public.bill_cycles (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  bill_id uuid not null,
  period date not null check (extract(day from period) = 1), -- ngày đầu tháng
  due_date date not null,
  amount_vnd bigint check (amount_vnd > 0),
  assignee_id uuid,
  paid_at timestamptz,
  expense_id uuid,
  unique (bill_id, period),
  foreign key (household_id, bill_id) references public.bills (household_id, id) on delete cascade,
  foreign key (household_id, assignee_id) references public.members (household_id, id),
  foreign key (household_id, expense_id) references public.expenses (household_id, id)
);
create index on public.bill_cycles (household_id, due_date);

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  from_member uuid not null,
  to_member uuid not null,
  amount_vnd bigint not null check (amount_vnd > 0),
  settled_at timestamptz not null default now(),
  confirmed_at timestamptz, -- người nhận xác nhận đã nhận tiền
  check (from_member <> to_member),
  foreign key (household_id, from_member) references public.members (household_id, id),
  foreign key (household_id, to_member) references public.members (household_id, id)
);
create index on public.settlements (household_id, settled_at desc);

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  qty text,
  added_by uuid not null,
  bought_by uuid,
  bought_at timestamptz,
  expense_id uuid,
  created_at timestamptz not null default now(),
  foreign key (household_id, added_by) references public.members (household_id, id),
  foreign key (household_id, bought_by) references public.members (household_id, id),
  foreign key (household_id, expense_id) references public.expenses (household_id, id) on delete set null (expense_id)
);
create index on public.shopping_items (household_id, created_at desc);

-- Thông báo ------------------------------------------------------------------

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  member_id uuid not null,
  endpoint text not null unique,
  keys jsonb not null,
  prefs jsonb not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (household_id, member_id) references public.members (household_id, id)
);
create index on public.push_subscriptions (member_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  member_id uuid not null,
  type text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  read_at timestamptz,
  foreign key (household_id, member_id) references public.members (household_id, id)
);
create index on public.notifications (member_id, created_at desc);

-- Tổng phần chia phải bằng số tiền. Kiểm tra lúc commit, nên khoản chi và phần chia
-- phải ghi trong cùng một transaction (dùng RPC, không gọi hai request PostgREST).
create function public.check_expense_splits() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
  bad uuid;
begin
  if tg_table_name = 'expenses' then
    ids := array[new.id];
  elsif tg_op = 'DELETE' then
    ids := array[old.expense_id];
  elsif tg_op = 'UPDATE' then
    ids := array[old.expense_id, new.expense_id];
  else
    ids := array[new.expense_id];
  end if;

  select e.id into bad
  from public.expenses e
  where e.id = any (ids)
    and (case when e.source = 'fund' then 0 else e.amount_vnd end)
      <> (select coalesce(sum(s.share_vnd), 0) from public.expense_splits s where s.expense_id = e.id)
  limit 1;

  if bad is not null then
    raise exception 'EXPENSE_SPLIT_MISMATCH' using errcode = 'check_violation';
  end if;
  return null;
end $$;
revoke execute on function public.check_expense_splits() from public;

create constraint trigger expenses_split_sum after insert or update on public.expenses
  deferrable initially deferred for each row execute function public.check_expense_splits();
create constraint trigger expense_splits_sum after insert or update or delete on public.expense_splits
  deferrable initially deferred for each row execute function public.check_expense_splits();

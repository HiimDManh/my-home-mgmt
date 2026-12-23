-- Giai đoạn 2: chi tiêu. Phần chia tính ở src/lib/domain/split.ts; DB kiểm tra tổng và quyền.

-- Khoản chi chỉ ghi qua RPC (khoản chi + phần chia trong một transaction).
drop policy "own or manage insert" on public.expenses;
drop policy "own 24h or manage update" on public.expenses;
drop policy "own 24h or manage delete" on public.expenses;
drop policy "editable expense" on public.expense_splits;
revoke insert, update, delete on public.expenses, public.expense_splits from authenticated;

alter table public.expense_splits add column weight integer check (weight > 0); -- tỷ lệ đã nhập, để sửa lại được

-- Khoản trả từ quỹ nay cũng có phần chia như mọi khoản khác.
create or replace function public.check_expense_splits() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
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
  if exists (
    select 1 from public.expenses e where e.id = any (ids)
      and e.amount_vnd <> (select coalesce(sum(s.share_vnd), 0) from public.expense_splits s where s.expense_id = e.id)
  ) then
    raise exception 'EXPENSE_SPLIT_MISMATCH' using errcode = 'check_violation';
  end if;
  return null;
end $$;

-- Quỹ chung -----------------------------------------------------------------

-- Quỹ không âm và không ai rút quá số mình đã góp.
create function private.check_fund() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hid uuid := case when tg_op = 'DELETE' then old.household_id else new.household_id end;
begin
  -- Xếp hàng các thay đổi quỹ của cùng một nhà. Không thấy = đang xoá cả nhà.
  perform 1 from public.households where id = hid for no key update;
  if not found then return null; end if;
  if exists (
      select 1 from public.fund_entries where household_id = hid group by member_id
      having sum(case type when 'contribution' then amount_vnd else -amount_vnd end) < 0)
    or (select coalesce(sum(case type when 'contribution' then amount_vnd else -amount_vnd end), 0)
          from public.fund_entries where household_id = hid)
      < (select coalesce(sum(amount_vnd), 0) from public.expenses where household_id = hid and source = 'fund')
  then
    raise exception 'FUND_OVERDRAWN' using errcode = 'check_violation';
  end if;
  return null;
end $$;
create trigger fund_entries_check after insert or update or delete on public.fund_entries
  for each row execute function private.check_fund();
create trigger expenses_fund_check after insert or update on public.expenses
  for each row when (new.source = 'fund') execute function private.check_fund();

-- Khoản chi -----------------------------------------------------------------

-- Trả từ quỹ (payer null): fund.manage. Ghi hộ người khác trả: expenses.manage.
create function private.check_payer(payer uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if ($1 is null and not private.can('fund.manage'))
    or ($1 is not null and $1 <> private.my_member_id() and not private.can('expenses.manage')) then
    raise exception 'PAYER_FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
end $$;

create function private.write_splits(hid uuid, eid uuid, member_ids uuid[], shares bigint[], weights integer[])
returns void language sql security definer set search_path = '' as $$
  delete from public.expense_splits where expense_id = $2;
  insert into public.expense_splits (household_id, expense_id, member_id, share_vnd, weight)
  select $1, $2, x.m, x.s, x.w from unnest($3, $4, $5) as x (m, s, w);
$$;

-- Khoá khoản chi nếu người gọi được sửa: expenses.manage, hoặc người tạo trong 24 giờ.
create function private.lock_expense(eid uuid) returns public.expenses
language plpgsql security definer set search_path = '' as $$
declare e public.expenses;
begin
  select * into e from public.expenses
    where id = $1 and household_id = private.my_household_id() for update;
  if e.id is null then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  if not private.can('expenses.manage') then
    if e.created_by <> private.my_member_id() then
      raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
    end if;
    if e.created_at <= now() - interval '24 hours' then
      raise exception 'EXPENSE_LOCKED' using errcode = 'insufficient_privilege';
    end if;
  end if;
  return e;
end $$;

-- expense_id null = khoản mới; payer_id null = trả từ quỹ.
create function public.save_expense(
  expense_id uuid, payer_id uuid, amount_vnd bigint, category text, note text, spent_at date,
  split_type text, member_ids uuid[], shares bigint[], weights integer[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  hid uuid := private.my_household_id();
  e public.expenses;
begin
  if hid is null then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  perform private.check_payer($2);
  if $1 is null then
    insert into public.expenses
      (household_id, payer_id, amount_vnd, category, note, spent_at, source, split_type, created_by)
    values (hid, $2, $3, $4, $5, $6, case when $2 is null then 'fund' else 'manual' end, $7, private.my_member_id())
    returning * into e;
  else
    e := private.lock_expense($1);
    -- Khoản đang trả từ quỹ thì sửa cũng cần quyền quỹ.
    if e.payer_id is null then perform private.check_payer(null); end if;
    update public.expenses x
      set payer_id = $2, amount_vnd = $3, category = $4, note = $5, spent_at = $6, split_type = $7,
        source = case when $2 is null then 'fund'
          when exists (select 1 from public.bill_cycles c where c.expense_id = e.id) then 'bill'
          when e.source = 'fund' then 'manual' else e.source end
      where x.id = e.id;
    update public.bill_cycles c set amount_vnd = $3 where c.expense_id = e.id;
  end if;
  perform private.write_splits(hid, e.id, $8, $9, $10);
  return e.id;
end $$;

-- Xoá khoản chi của hoá đơn thì hoá đơn trở lại chưa đóng.
create function public.delete_expense(expense_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.expenses := private.lock_expense($1);
begin
  if e.payer_id is null then perform private.check_payer(null); end if;
  update public.bill_cycles c set paid_at = null, amount_vnd = null, expense_id = null where c.expense_id = e.id;
  delete from public.expenses x where x.id = e.id;
end $$;

-- Hoá đơn định kỳ -------------------------------------------------------------

-- Kỳ đầu tiên của vòng xoay: người đứng đầu danh sách đóng kỳ này.
alter table public.bills add column rotation_start date not null
  default date_trunc('month', current_date)::date check (extract(day from rotation_start) = 1);

create function private.this_month() returns date
language sql stable security definer set search_path = '' as $$
  select date_trunc('month', private.today())::date
$$;

create function private.next_month(period date) returns date
language sql immutable set search_path = '' as $$ select (period + interval '1 month')::date $$;

create function private.bill_due(period date, due_day integer) returns date
language sql immutable set search_path = '' as $$
  select least(period + due_day - 1, private.next_month(period) - 1)
$$;

-- Người tới lượt, bỏ qua người đã rời nhà.
create function private.bill_assignee(bill_id uuid, period date) returns uuid
language sql stable security definer set search_path = '' as $$
  with b as (select * from public.bills where id = $1),
  people as (
    select array_agg(m.id order by r.ord) as ids
    from b cross join unnest(b.rotation) with ordinality as r (id, ord)
    join public.members m on m.id = r.id and m.household_id = b.household_id and m.active),
  step as (
    select (extract(year from $2) * 12 + extract(month from $2)
      - extract(year from b.rotation_start) * 12 - extract(month from b.rotation_start))::int as n from b)
  select ids[1 + ((n % cardinality(ids)) + cardinality(ids)) % cardinality(ids)]
  from people, step where cardinality(ids) > 0
$$;

-- Bù các kỳ còn thiếu: từ 3 tháng trước tới tháng sau. Ai trong nhà cũng gọi được, cron dùng lại được.
create function public.ensure_bill_cycles() returns void
language sql security definer set search_path = '' as $$
  insert into public.bill_cycles (household_id, bill_id, period, due_date, assignee_id)
  select b.household_id, b.id, p.period::date, private.bill_due(p.period::date, b.due_day),
    private.bill_assignee(b.id, p.period::date)
  from public.bills b
  cross join lateral generate_series(
    greatest(b.rotation_start, (private.this_month() - interval '3 months')::date)::timestamp,
    private.next_month(private.this_month())::timestamp, interval '1 month') as p (period)
  where b.household_id = private.my_household_id() and b.active
  on conflict (bill_id, period) do nothing
$$;

create function public.save_bill(
  bill_id uuid, title text, category text, est_amount bigint, due_day integer,
  split_rule jsonb, rotation uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  hid uuid := private.my_household_id();
  this date := private.this_month();
  b public.bills;
  start date;
begin
  if not private.can('bills.manage') then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from unnest($7) r where not exists (
      select 1 from public.members m where m.id = r and m.household_id = hid and m.active)) then
    raise exception 'MEMBER_INACTIVE' using errcode = 'check_violation';
  end if;

  if $1 is null then
    -- Tháng này đã qua hạn thì bắt đầu từ tháng sau.
    start := case when private.bill_due(this, $5) < private.today() then private.next_month(this) else this end;
    insert into public.bills (household_id, title, category, est_amount, due_day, split_rule, rotation, rotation_start)
      values (hid, btrim($2), $3, $4, $5, $6, $7, start) returning * into b;
  else
    select * into b from public.bills x where x.id = $1 and x.household_id = hid and x.active for update;
    if b.id is null then
      raise exception 'NOT_FOUND' using errcode = 'no_data_found';
    end if;
    start := b.rotation_start;
    if b.rotation <> $7 and start <= this then
      -- Thứ tự mới bắt đầu từ kỳ chưa đóng gần nhất.
      start := case when exists (select 1 from public.bill_cycles c
        where c.bill_id = b.id and c.period = this and c.paid_at is not null)
        then private.next_month(this) else this end;
    end if;
    update public.bills x set title = btrim($2), category = $3, est_amount = $4, due_day = $5,
      split_rule = $6, rotation = $7, rotation_start = start where x.id = b.id;
    update public.bill_cycles c
      set due_date = private.bill_due(c.period, $5), assignee_id = private.bill_assignee(b.id, c.period)
      where c.bill_id = b.id and c.paid_at is null and c.period >= this;
  end if;
  perform public.ensure_bill_cycles();
  return b.id;
end $$;

create function public.archive_bill(bill_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can('bills.manage') then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  update public.bills b set active = false where b.id = $1 and b.household_id = private.my_household_id();
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  delete from public.bill_cycles c where c.bill_id = $1 and c.paid_at is null;
end $$;

-- Người phụ trách (hoặc bills.manage bấm hộ) đánh dấu đã đóng; tự tạo khoản chi.
create function public.pay_bill(
  cycle_id uuid, from_fund boolean, amount_vnd bigint, spent_at date,
  split_type text, member_ids uuid[], shares bigint[], weights integer[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  hid uuid := private.my_household_id();
  me uuid := private.my_member_id();
  c public.bill_cycles;
  b public.bills;
  eid uuid;
begin
  select * into c from public.bill_cycles x where x.id = $1 and x.household_id = hid for update;
  if c.id is null then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  if c.assignee_id is distinct from me and not private.can('bills.manage') then
    raise exception 'NOT_YOUR_BILL' using errcode = 'insufficient_privilege';
  end if;
  if c.paid_at is not null then
    raise exception 'ALREADY_PAID' using errcode = 'check_violation';
  end if;
  if $2 then perform private.check_payer(null); end if;
  select * into b from public.bills x where x.id = c.bill_id;
  insert into public.expenses
    (household_id, payer_id, amount_vnd, category, note, spent_at, source, split_type, created_by)
  values (hid, case when $2 then null else coalesce(c.assignee_id, me) end, $3, b.category, b.title, $4,
    case when $2 then 'fund' else 'bill' end, $5, me)
  returning id into eid;
  perform private.write_splits(hid, eid, $6, $7, $8);
  update public.bill_cycles x set paid_at = now(), amount_vnd = $3, expense_id = eid where x.id = c.id;
  return eid;
end $$;

-- Sổ nợ ---------------------------------------------------------------------

-- Tổng cả lịch sử theo người. Cộng ở DB vì API chỉ trả tối đa 1000 dòng mỗi lần.
create function private.ledger(hid uuid)
returns table (member_id uuid, paid bigint, owed bigint, contributed bigint, sent bigint, received bigint, fund_spent bigint)
language sql stable security definer set search_path = '' as $$
  select m.id,
    (select coalesce(sum(e.amount_vnd), 0) from public.expenses e where e.payer_id = m.id)::bigint,
    (select coalesce(sum(s.share_vnd), 0) from public.expense_splits s where s.member_id = m.id)::bigint,
    (select coalesce(sum(case f.type when 'contribution' then f.amount_vnd else -f.amount_vnd end), 0)
      from public.fund_entries f where f.member_id = m.id)::bigint,
    (select coalesce(sum(t.amount_vnd), 0) from public.settlements t
      where t.from_member = m.id and t.confirmed_at is not null)::bigint,
    (select coalesce(sum(t.amount_vnd), 0) from public.settlements t
      where t.to_member = m.id and t.confirmed_at is not null)::bigint,
    (select coalesce(sum(e.amount_vnd), 0) from public.expenses e
      where e.household_id = $1 and e.source = 'fund')::bigint
  from public.members m where m.household_id = $1
$$;

create function public.get_ledger()
returns table (member_id uuid, paid bigint, owed bigint, contributed bigint, sent bigint, received bigint, fund_spent bigint)
language sql stable security definer set search_path = '' as $$
  select * from private.ledger(private.my_household_id())
$$;

-- Người nhận xác nhận đã nhận tiền, hoặc báo chưa nhận (xoá ghi nhận).
create function public.respond_settlement(settlement_id uuid, received boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.settlements;
begin
  select * into s from public.settlements
    where id = $1 and household_id = private.my_household_id() for update;
  if s.id is null then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  if $2 is null or (s.to_member <> private.my_member_id() and not private.can('expenses.manage')) then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  if s.confirmed_at is not null then
    raise exception 'SETTLEMENT_CONFIRMED' using errcode = 'check_violation';
  end if;
  if $2 then
    update public.settlements set confirmed_at = now() where id = s.id;
  else
    delete from public.settlements where id = s.id;
  end if;
end $$;

-- Tài khoản nhận tiền để tạo VietQR: chỉ khi người gọi đang nợ và người kia đang được nhận.
create function public.get_payment_info(to_member uuid)
returns table (bank_bin text, bank_account text, bank_account_name text)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := private.my_member_id();
  allowed boolean;
begin
  with l as (select * from private.ledger(private.my_household_id())),
  net as (
    select l.member_id, l.paid - l.owed + l.sent - l.received
      + coalesce(l.fund_spent::numeric * l.contributed / nullif((select sum(contributed) from l), 0), 0) as v
    from l)
  select coalesce((select v from net where member_id = me) < 0, false)
    and coalesce((select v from net where member_id = $1) > 0, false) into allowed;
  if not allowed then
    raise exception 'NOT_IN_DEBT' using errcode = 'insufficient_privilege';
  end if;
  return query select p.bank_bin, p.bank_account, p.bank_account_name from public.member_private p
    where p.member_id = $1 and p.bank_bin is not null and p.bank_account is not null;
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function
  public.save_expense(uuid, uuid, bigint, text, text, date, text, uuid[], bigint[], integer[]),
  public.delete_expense(uuid), public.ensure_bill_cycles(),
  public.save_bill(uuid, text, text, bigint, integer, jsonb, uuid[]), public.archive_bill(uuid),
  public.pay_bill(uuid, boolean, bigint, date, text, uuid[], bigint[], integer[]),
  public.get_ledger(), public.respond_settlement(uuid, boolean), public.get_payment_info(uuid)
  from public, anon;
grant execute on function
  public.save_expense(uuid, uuid, bigint, text, text, date, text, uuid[], bigint[], integer[]),
  public.delete_expense(uuid), public.ensure_bill_cycles(),
  public.save_bill(uuid, text, text, bigint, integer, jsonb, uuid[]), public.archive_bill(uuid),
  public.pay_bill(uuid, boolean, bigint, date, text, uuid[], bigint[], integer[]),
  public.get_ledger(), public.respond_settlement(uuid, boolean), public.get_payment_info(uuid)
  to authenticated;

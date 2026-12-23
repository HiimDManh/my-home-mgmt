import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { as, createDb } from "./db";

const id = (n: number) => `00000000-0000-4000-8000-000000000${n}`;
const HOUSE = id(100).replace(/100$/, "001");
const [mMinh, mHuy, mNam] = [202, 203, 204].map(id);
const VN_TODAY = "(now() at time zone 'Asia/Ho_Chi_Minh')::date";

let db: PGlite;
type Query = ReturnType<typeof as>;
let daniel: Query, minh: Query, huy: Query, nam: Query, stranger: Query; // Minh có expenses/bills/fund.manage

type Expense = { payer: string | null; amount?: number; members?: string[]; shares?: number[]; id?: string | null };
const save = (q: Query, { payer, amount = 100, members = [mHuy, mNam], shares = [50, 50], id = null }: Expense) =>
  q<{ id: string }>("select save_expense($1, $2, $3, 'Khác', null, current_date, 'equal', $4, $5, $6) id",
    [id, payer, amount, members, shares, members.map(() => null)]).then((r) => r.rows[0].id);
const contribute = (q: Query, member: string, amount: number, type = "contribution") =>
  q("insert into fund_entries (household_id, member_id, amount_vnd, type) values ($1, $2, $3, $4)", [HOUSE, member, amount, type]);
const row = async (sql: string, params: unknown[] = []) => (await db.query<Record<string, unknown>>(sql, params)).rows[0];

beforeAll(async () => {
  db = await createDb({ seed: true });
  await db.query("insert into auth.users (id, email) values ($1, 's@example.com')", [id(901)]);
  [daniel, minh, huy, nam, stranger] = [101, 102, 103, 104, 901].map((n) => as(db, id(n)));
  await stranger("select create_household('Nhà khác', 'Lạ')");
}, 60_000);

beforeEach(async () => {
  await db.exec("delete from bill_cycles; delete from bills; delete from settlements; delete from expenses; delete from fund_entries; delete from member_private");
});

describe("khoản chi", () => {
  it("tổng phần chia phải bằng số tiền", async () => {
    await expect(save(huy, { payer: mHuy, shares: [50, 49] })).rejects.toThrow(/EXPENSE_SPLIT_MISMATCH/);
    await save(huy, { payer: mHuy });
  });

  it("không ghi thẳng vào bảng được", async () => {
    await expect(huy("insert into expenses (household_id, payer_id, amount_vnd, category, created_by) values ($1, $2, 1, 'x', $2)", [HOUSE, mHuy]))
      .rejects.toThrow(/permission denied/);
    await expect(minh("update expense_splits set share_vnd = 0")).rejects.toThrow(/permission denied/);
  });

  it("member chỉ ghi khoản mình trả; người có quyền ghi hộ được", async () => {
    await expect(save(huy, { payer: mNam })).rejects.toThrow(/PAYER_FORBIDDEN/);
    await save(minh, { payer: mNam });
  });

  it("member sửa, xoá khoản mình tạo trong 24 giờ", async () => {
    const eid = await save(huy, { payer: mHuy });
    await save(huy, { id: eid, payer: mHuy, amount: 30, members: [mHuy], shares: [30] });
    expect(await row("select amount_vnd::int a, (select count(*)::int from expense_splits) n from expenses")).toEqual({ a: 30, n: 1 });
    await expect(save(nam, { id: eid, payer: mNam })).rejects.toThrow(/FORBIDDEN/);
    await expect(nam("select delete_expense($1)", [eid])).rejects.toThrow(/FORBIDDEN/);
    await expect(stranger("select delete_expense($1)", [eid])).rejects.toThrow(/NOT_FOUND/);
    await db.exec("update expenses set created_at = now() - interval '25 hours'");
    await expect(huy("select delete_expense($1)", [eid])).rejects.toThrow(/EXPENSE_LOCKED/);
    await minh("select delete_expense($1)", [eid]);
  });

  it("không chia cho người nhà khác", async () => {
    const other = (await row("select id from members where household_id <> $1", [HOUSE])).id as string;
    await expect(save(huy, { payer: mHuy, members: [other], shares: [100] })).rejects.toThrow(/foreign key/);
  });
});

describe("quỹ chung", () => {
  it("chỉ fund.manage ghi góp quỹ và chi từ quỹ", async () => {
    await expect(contribute(huy, mHuy, 100)).rejects.toThrow(/row-level security/);
    await contribute(minh, mHuy, 100);
    await expect(save(huy, { payer: null })).rejects.toThrow(/PAYER_FORBIDDEN/);
    await save(minh, { payer: null });
  });

  it("quỹ không âm: chi quá, rút quá phần góp, xoá khoản góp đã tiêu đều bị chặn", async () => {
    await contribute(minh, mHuy, 100);
    await contribute(minh, mNam, 50);
    await expect(save(minh, { payer: null, amount: 151, shares: [100, 51] })).rejects.toThrow(/FUND_OVERDRAWN/);
    await expect(contribute(minh, mNam, 51, "withdrawal")).rejects.toThrow(/FUND_OVERDRAWN/);
    const eid = await save(minh, { payer: null });
    await expect(minh("delete from fund_entries where member_id = $1", [mHuy])).rejects.toThrow(/FUND_OVERDRAWN/);
    await expect(save(minh, { id: eid, payer: null, amount: 200, shares: [100, 100] })).rejects.toThrow(/FUND_OVERDRAWN/);
    await save(minh, { id: eid, payer: mMinh, amount: 200, shares: [100, 100] });
    expect((await row("select source from expenses")).source).toBe("manual");
  });
});

describe("hoá đơn", () => {
  const rotation = [mHuy, mNam, mMinh];
  const saveBill = (q: Query, bid: string | null, dueDay: number, people = rotation) =>
    q<{ id: string }>("select save_bill($1, 'Tiền điện', 'Điện nước', 900000, $2, '{\"type\":\"equal\"}', $3) id", [bid, dueDay, people])
      .then((r) => r.rows[0].id);
  const cycles = async () =>
    (await db.query<{ id: string; assignee_id: string; due: string; last: string; paid: boolean }>(
      `select id, assignee_id, due_date::text due, (period + interval '1 month' - interval '1 day')::date::text as last,
       paid_at is not null paid from bill_cycles order by period`)).rows;
  const pay = (q: Query, cycle: string, fromFund = false) =>
    q<{ id: string }>("select pay_bill($1, $2, 100, current_date, 'equal', $3, $4, $5) id",
      [cycle, fromFund, [mHuy, mNam], [50, 50], [null, null]]).then((r) => r.rows[0].id);

  it("tạo kỳ này và kỳ sau, xoay người đóng, ngày 31 lùi về cuối tháng", async () => {
    await saveBill(minh, null, 31);
    const list = await cycles();
    expect(list.map((c) => c.assignee_id)).toEqual([mHuy, mNam]);
    for (const cycle of list) expect(cycle.due).toBe(cycle.last);
    await huy("select ensure_bill_cycles()");
    expect(await cycles()).toEqual(list);
  });

  it("xoay đủ vòng và bỏ qua người đã rời nhà", async () => {
    const bid = await saveBill(minh, null, 31);
    const turns = async () => (await db.query<{ a: string }>(
      `select private.bill_assignee(id, (rotation_start + make_interval(months => n))::date) a
       from bills, generate_series(0, 3) n where id = $1 order by n`, [bid])).rows.map((r) => r.a);
    expect(await turns()).toEqual([mHuy, mNam, mMinh, mHuy]);
    await db.query("update members set active = false where id = $1", [mNam]);
    expect(await turns()).toEqual([mHuy, mMinh, mHuy, mMinh]);
    await db.query("update members set active = true where id = $1", [mNam]);
  });

  it("đóng hoá đơn tạo khoản chi; xoá khoản chi thì hoá đơn chưa đóng", async () => {
    await saveBill(minh, null, 31);
    const [now, next] = await cycles();
    await expect(pay(nam, now.id)).rejects.toThrow(/NOT_YOUR_BILL/);
    await expect(pay(huy, now.id, true)).rejects.toThrow(/PAYER_FORBIDDEN/);
    const eid = await pay(huy, now.id);
    expect(await row("select payer_id, source, note, category from expenses")).toEqual({ payer_id: mHuy, source: "bill", note: "Tiền điện", category: "Điện nước" });
    await expect(pay(huy, now.id)).rejects.toThrow(/ALREADY_PAID/);
    await pay(minh, next.id); // bấm hộ: người trả vẫn là người phụ trách
    expect((await row("select payer_id from expenses where id <> $1", [eid])).payer_id).toBe(mNam);
    await huy("select delete_expense($1)", [eid]);
    expect((await cycles()).map((c) => c.paid)).toEqual([false, true]);
  });

  it("đóng từ quỹ", async () => {
    await saveBill(minh, null, 31);
    await contribute(minh, mHuy, 100);
    await pay(minh, (await cycles())[0].id, true);
    expect(await row("select payer_id, source from expenses")).toEqual({ payer_id: null, source: "fund" });
  });

  it("đổi vòng xoay chỉ ảnh hưởng kỳ chưa đóng", async () => {
    const bid = await saveBill(minh, null, 31);
    await pay(huy, (await cycles())[0].id);
    await saveBill(minh, bid, 31, [mMinh, mHuy]);
    expect((await cycles()).map((c) => c.assignee_id)).toEqual([mHuy, mMinh]);
    await minh("select archive_bill($1)", [bid]);
    expect((await cycles()).map((c) => c.paid)).toEqual([true]);
  });

  it("hạn tháng này đã qua thì bắt đầu từ tháng sau", async () => {
    await saveBill(minh, null, 1);
    const day = (await row(`select extract(day from ${VN_TODAY})::int d`)).d as number;
    expect(await cycles()).toHaveLength(day === 1 ? 2 : 1);
  });

  it("cần bills.manage", async () => {
    await expect(saveBill(huy, null, 5)).rejects.toThrow(/FORBIDDEN/);
    const bid = await saveBill(daniel, null, 5);
    await expect(huy("select archive_bill($1)", [bid])).rejects.toThrow(/FORBIDDEN/);
  });
});

describe("sổ nợ và quyết toán", () => {
  const ledger = async (q: Query, member: string) =>
    (await q<Record<string, unknown>>("select paid::int, owed::int, contributed::int, sent::int, received::int, fund_spent::int from get_ledger() where member_id = $1", [member])).rows[0];
  const transfer = (q: Query, from: string, to: string) =>
    q<{ id: string }>("insert into settlements (household_id, from_member, to_member, amount_vnd) values ($1, $2, $3, 50) returning id", [HOUSE, from, to])
      .then((r) => r.rows[0].id);

  it("chỉ tính vào sổ khi người nhận xác nhận", async () => {
    await save(huy, { payer: mHuy });
    const sid = await transfer(nam, mNam, mHuy);
    expect(await ledger(nam, mNam)).toEqual({ paid: 0, owed: 50, contributed: 0, sent: 0, received: 0, fund_spent: 0 });
    await expect(nam("select respond_settlement($1, true)", [sid])).rejects.toThrow(/FORBIDDEN/);
    await huy("select respond_settlement($1, true)", [sid]);
    expect(await ledger(nam, mNam)).toMatchObject({ sent: 50 });
    await expect(huy("select respond_settlement($1, false)", [sid])).rejects.toThrow(/SETTLEMENT_CONFIRMED/);
    expect((await nam("delete from settlements")).affectedRows).toBe(0);
  });

  it("báo chưa nhận thì ghi nhận bị xoá; không ghi hộ người khác", async () => {
    const sid = await transfer(nam, mNam, mHuy);
    await huy("select respond_settlement($1, false)", [sid]);
    expect((await row("select count(*)::int n from settlements")).n).toBe(0);
    await expect(transfer(nam, mHuy, mNam)).rejects.toThrow(/row-level security/);
  });

  it("người nhà khác không thấy gì", async () => {
    await save(huy, { payer: mHuy });
    expect(await ledger(stranger, mHuy)).toBeUndefined();
  });

  it("thông tin VietQR chỉ mở cho người đang nợ", async () => {
    await huy("insert into member_private (member_id, household_id, bank_bin, bank_account) values ($1, $2, '970436', '123456789')", [mHuy, HOUSE]);
    const info = (q: Query, to = mHuy) => q("select * from get_payment_info($1)", [to]);
    await expect(info(nam)).rejects.toThrow(/NOT_IN_DEBT/);
    await save(huy, { payer: mHuy });
    expect((await info(nam)).rows).toEqual([{ bank_bin: "970436", bank_account: "123456789", bank_account_name: null }]);
    await expect(info(minh)).rejects.toThrow(/NOT_IN_DEBT/);
    await expect(info(huy, mNam)).rejects.toThrow(/NOT_IN_DEBT/);
    await expect(info(stranger)).rejects.toThrow(/NOT_IN_DEBT/);
  });

  it("tiêu quỹ khi góp không đều cũng tạo nợ", async () => {
    await contribute(minh, mHuy, 100);
    await save(minh, { payer: null });
    await huy("insert into member_private (member_id, household_id, bank_bin, bank_account) values ($1, $2, '970436', '123456789')", [mHuy, HOUSE]);
    expect((await nam("select * from get_payment_info($1)", [mHuy])).rows).toHaveLength(1);
  });
});

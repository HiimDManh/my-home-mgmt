import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { as, createDb } from "./db";

const id = (n: number) => `00000000-0000-4000-8000-000000000${n}`;
const HOUSE = "00000000-0000-4000-8000-000000000001";
const [mDaniel, mMinh, mHuy, mNam] = [201, 202, 203, 204].map(id);

let db: PGlite;
type Query = ReturnType<typeof as>;
let daniel: Query, minh: Query, huy: Query, nam: Query, stranger: Query;
let today: string;

const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
const all = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const plus = (days: number) => new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);
const lastLog = () => one<{ id: number; entity: string; action: string; before: unknown; after: unknown; label: string }>("select * from audit_logs order by id desc limit 1");
const undo = async (query: Query = daniel) => query("select undo_change($1) id", [(await lastLog()).id]);
const chore = async (title: string) => (await one<{ id: string }>("select id from chores where title = $1", [title])).id;
const addTask = async (title: string, due: string, assignee: string | null, choreId: string | null = null) =>
  (await one<{ id: string }>(
    "insert into chore_instances (household_id, chore_id, title, effort, due_date, assignee_id) values ($1, $2, $3, 2, $4, $5) returning id",
    [HOUSE, choreId, title, due, assignee])).id;
const task = (iid: string) => one("select assignee_id, status, paused from chore_instances where id = $1", [iid]);
const grant = (member: string, key: string, granted = true) =>
  daniel("insert into member_permissions (household_id, member_id, permission_key, granted) values ($1, $2, $3, $4)", [HOUSE, member, key, granted]);
const setConfig = (key: string, value: object, query: Query = daniel) => query("update household_config set value = $1 where key = $2", [value, key]);
const feature = (name: string, on: boolean) =>
  db.query("update household_config set value = value || $1 where household_id = $2 and key = 'features'", [{ [name]: on }, HOUSE]);

beforeAll(async () => {
  db = await createDb({ seed: true });
  await db.query("insert into auth.users (id, email) values ($1, 's@example.com')", [id(901)]);
  [daniel, minh, huy, nam, stranger] = [101, 102, 103, 104, 901].map((n) => as(db, id(n)));
  await stranger("select create_household('Nhà khác', 'Lạ')");
  today = (await one<{ t: string }>("select private.house_today($1)::text t", [HOUSE])).t;
}, 60_000);

beforeEach(async () => {
  await db.exec(`delete from schedule_pauses; delete from assignment_plans; delete from chore_instances; delete from audit_logs;
    delete from notifications; delete from member_permissions where member_id <> '${mMinh}'; delete from expenses`);
});

describe("cấu hình", () => {
  const algorithm = { balance: 0.5, repeat: 2, like: -1, dislike: 2 };
  it("chỉ người có settings.manage đổi được; ghi nhật ký và hoàn tác", async () => {
    expect((await huy("update household_config set value = '{}'")).affectedRows).toBe(0);
    await setConfig("algorithm", { ...algorithm, repeat: 5 });
    expect(await lastLog()).toMatchObject({ entity: "household_config", action: "update", before: { value: algorithm }, after: { value: { ...algorithm, repeat: 5 } } });
    await undo();
    expect((await one("select value from household_config where key = 'algorithm' and household_id = $1", [HOUSE])).value).toEqual(algorithm);
    expect(await all("select 1 from audit_logs")).toHaveLength(2); // hoàn tác cũng được ghi
  });

  it.each([
    ["schedule", { cycle_weeks: 1, run_dow: 7, run_at: "25:00", approve_by: "21:30", morning_digest_at: "07:00", bill_reminder_days: [3] }],
    ["schedule", { cycle_weeks: 3, run_dow: 7, run_at: "20:00", approve_by: "21:30", morning_digest_at: "07:00", bill_reminder_days: [3] }],
    ["schedule", { cycle_weeks: 1, run_dow: 7, run_at: "20:00", approve_by: "21:30", morning_digest_at: "07:00", bill_reminder_days: [99] }],
    ["quiet_hours", { from: "23:00" }],
    ["algorithm", { ...algorithm, balance: "x" }],
    ["features", { fund: "có" }],
    ["expense_rules", { default_split: "equal", fund_monthly_vnd: 0, categories: [] }],
  ])("chặn %s sai", async (key, value) => {
    await expect(setConfig(key, value)).rejects.toThrow(/CONFIG_INVALID/);
  });

  it("không thêm, xoá, đổi khoá được", async () => {
    await expect(daniel("delete from household_config")).rejects.toThrow(/permission denied/);
    await expect(daniel("update household_config set key = 'x'")).rejects.toThrow(/permission denied/);
  });
});

describe("quyền", () => {
  it("cấp cho Quản lý từng mảng: chỉ thao tác được mảng đó", async () => {
    // Minh có expenses, bills, fund; không có lịch và việc
    const free = await addTask("A", today, mHuy);
    expect((await minh("update chore_instances set assignee_id = $1 where id = $2", [mNam, free])).affectedRows).toBe(0);
    await expect(minh("select archive_chore($1)", [await chore("Rửa bát")])).rejects.toThrow(/FORBIDDEN/);
    await expect(minh("insert into schedule_pauses (household_id, start_date, end_date) values ($1, $2, $2)", [HOUSE, today])).rejects.toThrow(/row-level security/);
    await expect(minh("select send_broadcast('x')")).rejects.toThrow(/FORBIDDEN/);
    await grant(mMinh, "schedule.manage");
    expect((await minh("update chore_instances set assignee_id = $1 where id = $2", [mNam, free])).affectedRows).toBe(1);
    await undo(); // hoàn tác bởi admin
    await daniel("delete from member_permissions where member_id = $1 and permission_key = 'schedule.manage'", [mMinh]);
    expect((await minh("update chore_instances set assignee_id = $1 where id = $2", [mNam, free])).affectedRows).toBe(0);
  });

  it("không ai ngoài Admin cấp quyền hay hoàn tác quyền", async () => {
    await grant(mHuy, "members.manage");
    await expect(huy("insert into member_permissions values ($1, $2, 'settings.manage', true)", [mHuy, HOUSE])).rejects.toThrow(/row-level security/);
    await expect(undo(huy)).rejects.toThrow(/FORBIDDEN/);
    await undo();
    expect(await all("select 1 from member_permissions where member_id = $1", [mHuy])).toEqual([]);
    await undo(); // làm lại: dòng "xoá" vừa ghi cũng hoàn tác được
    expect(await all("select 1 from member_permissions where member_id = $1", [mHuy])).toHaveLength(1);
  });

  it("đổi vai trò: báo người đó, hoàn tác được; giữ ít nhất một Admin", async () => {
    await daniel("update members set role = 'manager' where id = $1", [mNam]);
    expect(await all("select member_id, payload ->> 'body' b from notifications")).toEqual([{ member_id: mNam, b: "Bạn là Quản lý." }]);
    await undo();
    expect((await one("select role from members where id = $1", [mNam])).role).toBe("member");
    await expect(daniel("update members set role = 'member' where id = $1", [mDaniel])).rejects.toThrow(/LAST_ADMIN/);
  });

  it("vô hiệu hoá: việc sắp tới để trống, lịch sử giữ nguyên", async () => {
    const [next, past] = [await addTask("Sắp tới", plus(1), mNam), await addTask("Đã qua", plus(-1), mNam)];
    await daniel("update members set active = false where id = $1", [mNam]);
    expect((await task(next)).assignee_id).toBeNull();
    expect((await task(past)).assignee_id).toBe(mNam);
    expect(await all("select entity from audit_logs")).toEqual([{ entity: "members" }]);
    expect((await nam("select 1 from chore_instances")).rows).toEqual([]);
    await undo();
    expect((await one("select active from members where id = $1", [mNam])).active).toBe(true);
  });
});

describe("nhật ký", () => {
  it("xem: người liên quan, người quản lý mảng, người có audit.view; nhà khác không thấy", async () => {
    const free = await addTask("A", today, mHuy);
    await daniel("update chore_instances set assignee_id = $1 where id = $2", [mNam, free]);
    const count = async (query: Query) => (await query("select 1 from audit_logs")).rows.length;
    expect([await count(daniel), await count(huy), await count(nam), await count(minh), await count(stranger)]).toEqual([1, 1, 1, 0, 0]);
    await db.query("insert into member_permissions values ($1, $2, 'audit.view', true)", [mMinh, HOUSE]);
    expect(await count(minh)).toBe(1);
    await expect(undo(minh)).rejects.toThrow(/FORBIDDEN/); // xem được không có nghĩa là sửa được
    await expect(undo(stranger)).rejects.toThrow(/NOT_FOUND/);
    await expect(daniel("delete from audit_logs")).rejects.toThrow(/permission denied/);
    await db.exec("delete from member_permissions where permission_key = 'audit.view'");
  });

  it("đã đổi tiếp hoặc đã hoàn tác thì không hoàn tác được", async () => {
    const free = await addTask("A", today, mHuy);
    await daniel("update chore_instances set assignee_id = $1 where id = $2", [mNam, free]);
    const first = (await lastLog()).id;
    await daniel("update chore_instances set assignee_id = $1 where id = $2", [mMinh, free]);
    await expect(daniel("select undo_change($1)", [first])).rejects.toThrow(/CHANGED_SINCE/);
    const second = (await lastLog()).id;
    await daniel("select undo_change($1)", [second]);
    expect((await task(free)).assignee_id).toBe(mNam);
    await expect(daniel("select undo_change($1)", [second])).rejects.toThrow(/CHANGED_SINCE/);
    await nam("select set_chore_done($1, true)", [free]);
    await expect(daniel("select undo_change($1)", [first])).rejects.toThrow(/CHANGED_SINCE/); // đã làm xong
  });

  it("việc lặp lại: sửa, ngừng, tạo đều hoàn tác được", async () => {
    const cid = await chore("Đổ rác");
    const save = (title: string) => daniel("select save_chore($1, $2, 1, 'FREQ=DAILY', $3, null, $4) id", [title === "mới" ? null : cid, title, today, [today]]);
    await save("Đổ rác tối");
    expect((await undo()).rows).toEqual([{ id: cid }]);
    expect((await one("select title from chores where id = $1", [cid])).title).toBe("Đổ rác");
    await daniel("select archive_chore($1)", [cid]);
    await undo();
    expect((await one("select active from chores where id = $1", [cid])).active).toBe(true);
    await save("mới");
    await undo();
    expect((await one("select active from chores where title = 'mới'")).active).toBe(false);
    await db.exec("update chores set start_date = current_date - 30; delete from chores c where title = 'mới'");
  });

  it("đổi người phụ trách: một dòng nhật ký, hoàn tác thì việc sắp tới về người cũ", async () => {
    const cid = await chore("Đổ rác");
    const old = await one<{ title: string; effort: number; rrule: string; start_date: string; fixed_assignee_id: string | null }>(
      "select title, effort, rrule, start_date::text, fixed_assignee_id from chores where id = $1", [cid]);
    const save = (who: string | null) => daniel("select save_chore($1, $2, $3, $4, $5, $6, $7)",
      [cid, old.title, old.effort, old.rrule, old.start_date, who, [today, plus(1)]]);
    await save(mNam);
    await db.exec("delete from audit_logs");
    await save(mHuy);
    expect(await all("select entity from audit_logs")).toEqual([{ entity: "chores" }]);
    await undo();
    expect(await all("select distinct assignee_id from chore_instances where chore_id = $1", [cid])).toEqual([{ assignee_id: mNam }]);
    await save(old.fixed_assignee_id);
  });

  it("đổi quyền thì báo người đó, nhiều lần liền nhau chỉ báo một lần", async () => {
    await db.exec("delete from notifications; delete from member_permissions where member_id = '" + mHuy + "'");
    await grant(mHuy, "fund.manage");
    await grant(mHuy, "bills.manage");
    expect(await all("select member_id from notifications where type = 'household'")).toEqual([{ member_id: mHuy }]);
    await db.exec("delete from member_permissions where member_id = '" + mHuy + "'");
  });

  it("chốt phân công: một dòng nhật ký, hoàn tác thì trả các việc chưa làm về trống", async () => {
    const [a, b] = [await addTask("A", today, null), await addTask("B", today, null)];
    const items = JSON.stringify([a, b].map((instance_id) => ({ instance_id, member_id: mHuy, reason: "x" })));
    const plan = (await daniel<{ p: string }>("select save_assignment_plan($1, $2, $3, false, $4) p", [HOUSE, today, plus(6), items])).rows[0].p;
    await daniel("select approve_plan($1)", [plan]);
    expect(await all("select entity from audit_logs")).toEqual([{ entity: "assignment_plans" }]);
    await huy("select set_chore_done($1, true)", [a]);
    await undo();
    expect((await task(a)).assignee_id).toBe(mHuy);
    expect((await task(b)).assignee_id).toBeNull();
  });

  it("chi tiêu có ghi nhưng không hoàn tác ở đây", async () => {
    const save = (eid: string | null, amount: number) => huy<{ id: string }>(
      "select save_expense($1, $2, $3, 'Ăn uống', 'Chợ', current_date, 'equal', $4, $5, '{null}') id", [eid, mHuy, amount, [mHuy], [amount]]);
    const eid = (await save(null, 1000)).rows[0].id;
    expect(await all("select 1 from audit_logs")).toEqual([]);
    await save(eid, 2000);
    expect(await lastLog()).toMatchObject({ entity: "expenses", before: { amount_vnd: 1000 }, after: { amount_vnd: 2000 }, label: "Chợ" });
    await expect(undo()).rejects.toThrow(/FORBIDDEN/);
  });
});

describe("tạm dừng lịch", () => {
  it("bỏ qua việc lặp lại, giữ việc một lần; bỏ tạm dừng thì có lại đúng người", async () => {
    const cid = await chore("Rửa bát");
    const [repeat, oneOff, outside] = [await addTask("Rửa bát", plus(2), mHuy, cid), await addTask("Riêng", plus(2), mHuy), await addTask("Rửa bát", plus(5), mHuy, cid)];
    await daniel("insert into schedule_pauses (household_id, start_date, end_date, reason) values ($1, $2, $3, 'Tết')", [HOUSE, plus(1), plus(3)]);
    expect(await task(repeat)).toEqual({ assignee_id: mHuy, status: "skipped", paused: true });
    expect([(await task(oneOff)).status, (await task(outside)).status]).toEqual(["pending", "pending"]);
    // Lịch sinh thêm trong lúc tạm dừng cũng bị bỏ qua
    await huy("select ensure_chore_instances($1, $2)", [[cid], [plus(3)]]);
    expect((await one("select status from chore_instances where due_date = $1", [plus(3)])).status).toBe("skipped");
    expect(await all("select member_id from notifications where type = 'household'")).toHaveLength(3);
    expect(await all("select entity from audit_logs")).toEqual([{ entity: "schedule_pauses" }]);
    await undo();
    expect(await task(repeat)).toEqual({ assignee_id: mHuy, status: "pending", paused: false });
    expect(await all("select 1 from chore_instances where paused")).toEqual([]);
  });

  it("hai đợt chồng nhau: bỏ một đợt vẫn dừng; việc quản lý bỏ qua không tự có lại", async () => {
    const cid = await chore("Rửa bát");
    const [both, manual] = [await addTask("Rửa bát", plus(2), null, cid), await addTask("Rửa bát", plus(3), mHuy, cid)];
    await daniel("update chore_instances set status = 'skipped' where id = $1", [manual]);
    expect(await all("select payload ->> 'title' t from notifications")).toEqual([{ t: "Bạn được bỏ qua Rửa bát" }]);
    const pause = (from: number, to: number) => daniel("insert into schedule_pauses (household_id, start_date, end_date) values ($1, $2, $3)", [HOUSE, plus(from), plus(to)]);
    await pause(1, 2);
    await pause(2, 4);
    await daniel("delete from schedule_pauses where start_date = $1", [plus(1)]);
    expect((await task(both)).status).toBe("skipped");
    await daniel("delete from schedule_pauses");
    expect((await task(both)).status).toBe("pending");
    expect((await task(manual)).status).toBe("skipped");
  });
});

describe("duyệt đổi việc", () => {
  const ask = async () => {
    const iid = await addTask("Rửa bát", plus(1), mHuy);
    const { rows } = await huy<{ id: string }>("insert into swap_requests (household_id, instance_id, from_member, to_member) values ($1, $2, $3, $4) returning id", [HOUSE, iid, mHuy, mNam]);
    return { iid, swap: rows[0].id };
  };
  it("bật duyệt: người nhận đồng ý rồi vẫn chờ quản lý", async () => {
    await feature("swap_approval", true);
    const { iid, swap } = await ask();
    await nam("select respond_swap($1, 'accepted')", [swap]);
    expect((await task(iid)).assignee_id).toBe(mHuy);
    expect((await all<{ t: string }>("select payload ->> 'title' t from notifications where member_id = $1", [mDaniel])).map((row) => row.t)).toEqual(["Đổi việc cần duyệt"]);
    await expect(nam("select decide_swap($1, true)", [swap])).rejects.toThrow(/FORBIDDEN/);
    await expect(nam("select respond_swap($1, 'accepted')", [swap])).rejects.toThrow(/SWAP_CLOSED/);
    await daniel("select decide_swap($1, true)", [swap]);
    expect((await task(iid)).assignee_id).toBe(mNam);

    const second = await ask();
    await nam("select respond_swap($1, 'accepted')", [second.swap]);
    await db.exec("delete from notifications");
    await daniel("select decide_swap($1, false)", [second.swap]);
    expect((await task(second.iid)).assignee_id).toBe(mHuy);
    expect(await all("select 1 from notifications")).toHaveLength(2);
    const third = await ask();
    await nam("select respond_swap($1, 'accepted')", [third.swap]);
    await huy("select respond_swap($1, 'cancelled')", [third.swap]); // người nhờ rút lại lúc chờ duyệt
    await feature("swap_approval", false);
  });
});

it("tắt chấm điểm: mỗi việc tính như nhau", async () => {
  const iid = await addTask("A", today, mHuy);
  await huy("select set_chore_done($1, true)", [iid]);
  const points = async () => (await huy("select points::int p, done::int d from my_points($1, $1)", [today])).rows[0];
  expect(await points()).toEqual({ p: 2, d: 1 });
  await feature("effort_points", false);
  expect(await points()).toEqual({ p: 1, d: 1 });
  await feature("effort_points", true);
});

it("nhắn cả nhà: cần quyền, không dồn dập, đúng độ dài", async () => {
  await daniel("select send_broadcast('Mai cắt nước')");
  expect(await all("select member_id from notifications where payload ->> 'body' = 'Mai cắt nước'")).toHaveLength(3);
  await expect(daniel("select send_broadcast('Lần nữa')")).rejects.toThrow(/TOO_SOON/);
  await expect(huy("select send_broadcast('x')")).rejects.toThrow(/FORBIDDEN/);
  await expect(daniel("select send_broadcast(repeat('a', 201))")).rejects.toThrow(/MESSAGE_INVALID/);
});

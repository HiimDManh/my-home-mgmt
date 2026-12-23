import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { as, createDb } from "./db";

const id = (n: number) => `00000000-0000-4000-8000-000000000${n}`;
const HOUSE = id(100).replace(/100$/, "001");
const [mDaniel, , mHuy, mNam] = [201, 202, 203, 204].map(id);

let db: PGlite;
type Query = ReturnType<typeof as>;
let daniel: Query, minh: Query, huy: Query, nam: Query, stranger: Query;
let task: string; // việc hôm nay đang giao cho Huy

const VN_TODAY = "(now() at time zone 'Asia/Ho_Chi_Minh')::date";
const days = async (...offsets: number[]) =>
  (await db.query<{ d: string }>(
    `select (${VN_TODAY} + o)::text d from unnest($1::int[]) o`, [offsets])).rows.map((r) => r.d);
const instance = async (iid = task) =>
  (await db.query<Record<string, unknown>>("select * from chore_instances where id = $1", [iid])).rows[0];
const ask = (from: Query, fromId: string, to: string) =>
  from<{ id: string }>(
    "insert into swap_requests (household_id, instance_id, from_member, to_member) values ($1, $2, $3, $4) returning id",
    [HOUSE, task, fromId, to]).then((r) => r.rows[0].id);

beforeAll(async () => {
  db = await createDb({ seed: true });
  await db.query("insert into auth.users (id, email) values ($1, 's@example.com')", [id(901)]);
  [daniel, minh, huy, nam, stranger] = [101, 102, 103, 104, 901].map((n) => as(db, id(n)));
  await stranger("select create_household('Nhà khác', 'Lạ')");
}, 60_000);

beforeEach(async () => {
  await db.exec("delete from chore_instances");
  task = (await db.query<{ id: string }>(
    `insert into chore_instances (household_id, title, effort, due_date, assignee_id)
     values ($1, 'Rửa bát', 2, ${VN_TODAY}, $2) returning id`, [HOUSE, mHuy])).rows[0].id;
});

describe("đánh dấu xong", () => {
  it("người được giao đánh dấu và hoàn tác được", async () => {
    await huy("select set_chore_done($1, true)", [task]);
    expect(await instance()).toMatchObject({ status: "done", completed_by: mHuy });
    await huy("select set_chore_done($1, false)", [task]);
    expect(await instance()).toMatchObject({ status: "pending", completed_by: null, completed_at: null });
  });

  it("member khác, người nhà khác không đánh dấu được", async () => {
    await expect(nam("select set_chore_done($1, true)", [task])).rejects.toThrow(/NOT_YOUR_CHORE/);
    await expect(stranger("select set_chore_done($1, true)", [task])).rejects.toThrow(/NOT_FOUND/);
    expect((await huy("update chore_instances set status = 'skipped'")).affectedRows).toBe(0);
  });

  it("admin bấm hộ thì điểm tính cho người được giao", async () => {
    await daniel("select set_chore_done($1, true)", [task]);
    expect(await instance()).toMatchObject({ completed_by: mHuy });
  });

  it("member không hoàn tác được sau 24 giờ, admin thì được", async () => {
    await huy("select set_chore_done($1, true)", [task]);
    await db.query("update chore_instances set completed_at = now() - interval '25 hours'");
    await expect(huy("select set_chore_done($1, false)", [task])).rejects.toThrow(/TOO_LATE/);
    await daniel("select set_chore_done($1, false)", [task]);
    expect(await instance()).toMatchObject({ status: "pending" });
  });
});

describe("nhận việc", () => {
  it("chỉ nhận được việc còn trống", async () => {
    await expect(nam("select claim_chore($1)", [task])).rejects.toThrow(/ALREADY_TAKEN/);
    await db.query("update chore_instances set assignee_id = null");
    await expect(daniel("select set_chore_done($1, true)", [task])).rejects.toThrow(/NO_ASSIGNEE/);
    await nam("select claim_chore($1)", [task]);
    expect(await instance()).toMatchObject({ assignee_id: mNam });
  });
});

describe("nhờ làm hộ", () => {
  it("đồng ý thì việc và điểm chuyển sang người nhận", async () => {
    const swap = await ask(huy, mHuy, mNam);
    await nam("select respond_swap($1, 'accepted')", [swap]);
    expect(await instance()).toMatchObject({ assignee_id: mNam });
    expect((await db.query("select status from swap_requests where id = $1", [swap])).rows).toEqual([{ status: "accepted" }]);
    await nam("select set_chore_done($1, true)", [task]);
    expect(await instance()).toMatchObject({ completed_by: mNam });
  });

  it("từ chối thì giữ nguyên; trả lời lần hai bị chặn", async () => {
    const swap = await ask(huy, mHuy, mNam);
    await nam("select respond_swap($1, 'declined')", [swap]);
    expect(await instance()).toMatchObject({ assignee_id: mHuy });
    await expect(nam("select respond_swap($1, 'accepted')", [swap])).rejects.toThrow(/SWAP_CLOSED/);
  });

  it("đúng vai mới trả lời hoặc huỷ được", async () => {
    const swap = await ask(huy, mHuy, mNam);
    await expect(huy("select respond_swap($1, 'accepted')", [swap])).rejects.toThrow(/FORBIDDEN/);
    await expect(minh("select respond_swap($1, 'accepted')", [swap])).rejects.toThrow(/FORBIDDEN/);
    await expect(nam("select respond_swap($1, 'cancelled')", [swap])).rejects.toThrow(/FORBIDDEN/);
    await huy("select respond_swap($1, 'cancelled')", [swap]);
  });

  it("không nhờ được việc của người khác, không nhờ hai người cùng lúc", async () => {
    await expect(ask(nam, mNam, mDaniel)).rejects.toThrow(/row-level security/);
    await ask(huy, mHuy, mNam);
    await expect(ask(huy, mHuy, mDaniel)).rejects.toThrow(/swap_requests_one_pending/);
  });

  it("làm xong hoặc bị gán lại thì lời nhờ tự huỷ", async () => {
    const swap = await ask(huy, mHuy, mNam);
    await daniel("update chore_instances set assignee_id = $1 where id = $2", [mDaniel, task]);
    await expect(nam("select respond_swap($1, 'accepted')", [swap])).rejects.toThrow(/SWAP_CLOSED/);
    expect(await instance()).toMatchObject({ assignee_id: mDaniel });
  });
});

describe("việc một lần", () => {
  const add = (q: Query, by: string, assignee: string | null) =>
    q("insert into chore_instances (household_id, title, effort, due_date, assignee_id, created_by) values ($1, 'Sửa vòi', 2, current_date, $2, $3)",
      [HOUSE, assignee, by]);

  it("member tạo cho mình hoặc để trống, không giao cho người khác", async () => {
    await add(huy, mHuy, mHuy);
    await add(huy, mHuy, null);
    await expect(add(huy, mHuy, mNam)).rejects.toThrow(/row-level security/);
    await expect(add(huy, mNam, null)).rejects.toThrow(/row-level security/);
    await add(daniel, mDaniel, mNam);
  });

  it("chỉ người tạo hoặc admin xoá được", async () => {
    await add(huy, mHuy, null);
    expect((await nam("delete from chore_instances")).affectedRows).toBe(0);
    expect((await huy("delete from chore_instances")).affectedRows).toBe(1); // không xoá được `task`
  });
});

describe("việc lặp lại", () => {
  const save = (q: Query, cid: string | null, title: string, dates: string[], fixed: string | null = null) =>
    q<{ id: string }>("select save_chore($1, $2, 2, 'FREQ=DAILY', $3, $4, $5) id",
      [cid, title, "2026-01-01", fixed, dates]).then((r) => r.rows[0].id);
  const list = async (cid: string) =>
    (await db.query<{ d: string; title: string; assignee_id: string | null; status: string }>(
      "select due_date::text d, title, assignee_id, status from chore_instances where chore_id = $1 order by 1", [cid])).rows;

  it("sửa luật: bỏ ngày thừa, thêm ngày mới, giữ người nhận và lần đã xong", async () => {
    const [d0, d1, d2, d3] = await days(0, 1, 2, 3);
    const cid = await save(daniel, null, "Quét nhà", [d0, d1, d2]);
    await db.query("update chore_instances set assignee_id = $1 where chore_id = $2 and due_date <= $3", [mHuy, cid, d1]);
    await db.query("update chore_instances set status = 'done', completed_by = $1, completed_at = now() where chore_id = $2 and due_date = $3", [mHuy, cid, d0]);
    await save(daniel, cid, "Quét sân", [d1, d3]);
    expect(await list(cid)).toEqual([
      { d: d0, title: "Quét nhà", assignee_id: mHuy, status: "done" },
      { d: d1, title: "Quét sân", assignee_id: mHuy, status: "pending" },
      { d: d3, title: "Quét sân", assignee_id: null, status: "pending" },
    ]);
  });

  it("người cố định được giao sẵn; ngừng việc thì bỏ lần chưa làm", async () => {
    const cid = await save(daniel, null, "Tưới cây", await days(0, 1), mNam);
    expect((await list(cid)).map((i) => i.assignee_id)).toEqual([mNam, mNam]);
    await daniel("select archive_chore($1)", [cid]);
    expect(await list(cid)).toEqual([]);
  });

  it("cần chores.manage và đúng nhà", async () => {
    const cid = await save(daniel, null, "A", []);
    await expect(save(huy, cid, "B", [])).rejects.toThrow(/FORBIDDEN/);
    await expect(save(stranger, cid, "B", [])).rejects.toThrow(/NOT_FOUND/);
    await expect(huy("select archive_chore($1)", [cid])).rejects.toThrow(/FORBIDDEN/);
    await expect(save(stranger, null, "B", [], mHuy)).rejects.toThrow(/foreign key/);
  });

  it("bù lịch: member gọi được, không trùng, chỉ trong 14 ngày, không sang nhà khác", async () => {
    const cid = await save(daniel, null, "A", []);
    const dates = await days(-1, 0, 13, 14);
    const ensure = (q: Query) => q<{ n: number }>("select ensure_chore_instances($1, $2) n", [dates.map(() => cid), dates]);
    expect((await ensure(stranger)).rows[0].n).toBe(0);
    expect((await ensure(huy)).rows[0].n).toBe(2);
    expect((await ensure(huy)).rows[0].n).toBe(0);
  });
});

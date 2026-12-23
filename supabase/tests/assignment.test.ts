import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDraft, nextCycleDay } from "../../src/lib/data/planner";
import { as, createDb } from "./db";

const id = (n: number) => `00000000-0000-4000-8000-000000000${n}`;
const HOUSE = "00000000-0000-4000-8000-000000000001";
const [mDaniel, mMinh, mHuy, mNam] = [201, 202, 203, 204].map(id);

let db: PGlite;
type Query = ReturnType<typeof as>;
let daniel: Query, huy: Query, nam: Query, stranger: Query;
let today: string, start: string, end: string; // chu kỳ kế tiếp

const service: Query = (sql, params = []) =>
  db.transaction(async (tx) => {
    await tx.exec("set local role service_role");
    return tx.query(sql, params);
  });

/** supabase.rpc() tối thiểu trên PGlite, để chạy đúng mã dùng ở app và Edge Function. */
const client = (query: Query) =>
  ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      const keys = Object.keys(args);
      const values = keys.map((key) => (key === "items" ? JSON.stringify(args[key]) : args[key]));
      try {
        const { rows } = await query<{ r: unknown }>(`select ${name}(${keys.map((key, i) => `${key} => $${i + 1}`).join(", ")}) r`, values);
        return { data: rows[0].r, error: null };
      } catch (error) {
        return { data: null, error };
      }
    },
  }) as unknown as Pick<SupabaseClient, "rpc">;

const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
const all = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const addTask = async (title: string, due: string, assignee: string | null = null, effort = 2) =>
  (await one<{ id: string }>(
    "insert into chore_instances (household_id, title, effort, due_date, assignee_id) values ($1, $2, $3, $4, $5) returning id",
    [HOUSE, title, effort, due, assignee])).id;
const plus = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
const weekly = () => createDraft(client(service), HOUSE, start, true);

beforeAll(async () => {
  db = await createDb({ seed: true });
  await db.query("insert into auth.users (id, email) values ($1, 's@example.com')", [id(901)]);
  [daniel, huy, nam, stranger] = [101, 103, 104, 901].map((n) => as(db, id(n)));
  await stranger("select create_household('Nhà khác', 'Lạ')");
  await db.exec("update members set created_at = now() - interval '1 year'");
  ({ today, start, end } = await one<{ today: string; start: string; end: string }>(
    `select t::text today, (c.end_date + 1)::text start, (c.end_date + 7)::text as "end"
     from private.house_today($1) t, private.cycle($1, t) c`, [HOUSE]));
}, 60_000);

beforeEach(async () => {
  await db.exec(`delete from assignment_plans; delete from chore_instances; delete from availability; delete from notifications;
    delete from shopping_items; delete from expenses; delete from private.assignment_requests; delete from net.calls;
    delete from vault.decrypted_secrets; insert into vault.decrypted_secrets values ('push_url', 'https://x/functions/v1/push'), ('push_secret', 's')`);
});

describe("chu kỳ", () => {
  it.each([
    ["2026-12-23", 1, 7, "2026-12-21", "2026-12-27"],
    ["2026-12-27", 1, 7, "2026-12-21", "2026-12-27"],
    ["2026-12-28", 1, 7, "2026-12-28", "2027-01-03"],
    ["2026-12-23", 1, 3, "2026-12-17", "2026-12-23"],
    ["2026-12-23", 2, 7, "2026-12-14", "2026-12-27"],
  ])("%s, %i tuần, chạy thứ %i: %s đến %s", async (day, weeks, dow, from, to) => {
    await db.query("update household_config set value = value || $1 where household_id = $2 and key = 'schedule'", [{ cycle_weeks: weeks, run_dow: dow }, HOUSE]);
    const row = await one("select start_date::text a, end_date::text b from private.cycle($1, $2)", [HOUSE, day]);
    await db.query("update household_config set value = value || '{\"cycle_weeks\":1,\"run_dow\":7}' where household_id = $1 and key = 'schedule'", [HOUSE]);
    expect(row).toEqual({ a: from, b: to });
  });
});

describe("bản nháp của chu kỳ", () => {
  it("sinh lịch, chia hết việc trống, báo người duyệt; chưa đổi lịch thật", async () => {
    const plan = await weekly();
    const items = await all<{ member_id: string }>("select member_id from assignment_items where plan_id = $1", [plan]);
    expect(items.length).toBeGreaterThan(20);
    expect(new Set(items.map((item) => item.member_id)).size).toBe(4);
    expect(await all("select 1 from chore_instances where assignee_id is not null")).toEqual([]);
    expect(await all("select member_id, payload ->> 'url' url from notifications")).toEqual([{ member_id: mDaniel, url: "/viec-nha/phan-cong" }]);
    expect(await weekly()).toBe(plan); // gọi lặp không tạo thêm
    expect(await all("select 1 from notifications")).toHaveLength(1);
  });

  it("chỉ người duyệt xem được; thành viên không duyệt được", async () => {
    const plan = await weekly();
    expect((await daniel("select 1 from assignment_plans")).rows).toHaveLength(1);
    expect((await huy("select 1 from assignment_plans")).rows).toEqual([]);
    expect((await huy("select 1 from assignment_items")).rows).toEqual([]);
    await expect(huy("select approve_plan($1)", [plan])).rejects.toThrow(/FORBIDDEN/);
    await expect(stranger("select approve_plan($1)", [plan])).rejects.toThrow(/NOT_FOUND/);
    await expect(stranger("select get_assignment_input($1, $2)", [HOUSE, start])).rejects.toThrow(/FORBIDDEN/);
    await expect(huy("select get_assignment_input($1, $2)", [HOUSE, start])).rejects.toThrow(/FORBIDDEN/);
    await expect(daniel("select save_assignment_plan($1, $2, $3, true, '[]')", [HOUSE, start, end])).rejects.toThrow(/FORBIDDEN/);
    await expect(huy("delete from assignment_items")).rejects.toThrow(/permission denied/);
  });

  it("sửa, duyệt: giữ việc đã có người tự nhận, mỗi người một thông báo kèm tổng kết", async () => {
    const last = plus(start, -1);
    const done = await addTask("Tuần này", last, mHuy, 3);
    await db.query("update chore_instances set status = 'done', completed_by = $2, completed_at = now() where id = $1", [done, mHuy]);
    await addTask("Bỏ lỡ", last, mNam);
    await db.exec("delete from notifications");

    const plan = await weekly();
    const [a, b] = await all<{ instance_id: string }>("select instance_id from assignment_items where plan_id = $1 order by instance_id limit 2", [plan]);
    await daniel("select set_plan_member($1, $2, $3)", [plan, a.instance_id, mNam]);
    await huy("select claim_chore($1)", [b.instance_id]);
    await db.exec("delete from notifications");
    await daniel("select approve_plan($1)", [plan]);

    expect(await one("select assignee_id, reason from chore_instances where id = $1", [a.instance_id])).toEqual({ assignee_id: mNam, reason: "Daniel chọn khi duyệt." });
    expect(await one("select assignee_id, reason from chore_instances where id = $1", [b.instance_id])).toEqual({ assignee_id: mHuy, reason: null });
    const notices = await all<{ member_id: string; type: string; title: string; body: string }>(
      "select member_id, type, payload ->> 'title' title, payload ->> 'body' body from notifications");
    expect(notices).toHaveLength(4);
    expect(notices.every((row) => row.type === "weekly" && /bạn có \d+ việc$/.test(row.title))).toBe(true);
    expect(notices.find((row) => row.member_id === mHuy)?.body).toMatch(/bạn được 3 điểm, cả nhà xong \d+% việc/);
    await expect(daniel("select approve_plan($1)", [plan])).rejects.toThrow(/PLAN_CLOSED/);

    // Đổi người sau khi chốt thì lý do cũ bị xoá
    await daniel("update chore_instances set assignee_id = $2 where id = $1", [a.instance_id, mMinh]);
    expect((await one("select reason from chore_instances where id = $1", [a.instance_id])).reason).toBeNull();
  });
});

describe("cron", () => {
  const run = (date: string, time: string) => db.query("select private.run_assignment($1, $2)", [HOUSE, `${date}T${time}:00+07:00`]);
  const calls = () => all<{ url: string }>("select url from net.calls");

  it("gọi function đúng giờ, thử lại sau 5 phút, dừng khi đã có bản nháp", async () => {
    const last = plus(start, -1);
    await run(last, "19:59");
    await run(plus(last, -1), "20:00");
    expect(await calls()).toEqual([]);
    await run(last, "20:00");
    await run(last, "20:01");
    expect(await calls()).toEqual([{ url: "https://x/functions/v1/assign" }]);
    await run(last, "20:05");
    await run(start, "01:59"); // qua nửa đêm vẫn thử lại
    await run(start, "02:01"); // quá 6 giờ thì thôi
    expect(await calls()).toHaveLength(3);
    await weekly();
    await run(last, "21:00");
    expect(await calls()).toHaveLength(3);
  });

  it("quá hạn duyệt thì tự chốt, bỏ qua người vừa báo vắng", async () => {
    const plan = await weekly();
    const deadline = await one<{ ok: boolean }>("select approve_by >= (($2::date - 1 + time '21:30') at time zone 'Asia/Ho_Chi_Minh') ok from assignment_plans where id = $1", [plan, start]);
    expect(deadline.ok).toBe(true);
    await db.query("insert into availability (household_id, member_id, start_date, end_date) values ($1, $2, $3, $4)", [HOUSE, mHuy, start, end]);
    await db.query("update assignment_plans set approve_by = now() - interval '1 minute'");
    await db.query("select private.run_assignment($1, now())", [HOUSE]);
    expect(await one("select status, decided_by from assignment_plans where id = $1", [plan])).toEqual({ status: "approved", decided_by: null });
    const owners = (await all<{ assignee_id: string | null }>("select distinct assignee_id from chore_instances where due_date >= $1", [start])).map((row) => row.assignee_id);
    expect(owners).not.toContain(mHuy);
    expect(owners).toContain(null);
    expect(owners).toContain(mNam);
  });

  it("bản nháp tạo tay trước giờ chạy được giữ và thêm hạn duyệt", async () => {
    const plan = await createDraft(client(daniel), HOUSE, start, false);
    await db.exec("delete from notifications");
    await run(plus(start, -1), "20:00");
    expect(await calls()).toEqual([]);
    expect((await one("select approve_by is not null due from assignment_plans where id = $1", [plan])).due).toBe(true);
    expect(await all("select 1 from notifications")).toHaveLength(1);
  });

  it("nhà chưa có việc: không gửi gì, không gọi lại", async () => {
    const { hid } = await one<{ hid: string }>("select id hid from households where id <> $1", [HOUSE]);
    await createDraft(client(service), hid, start, true);
    expect(await one("select status from assignment_plans where household_id = $1", [hid])).toEqual({ status: "approved" });
    expect(await all("select 1 from notifications")).toEqual([]);
  });
});

describe("tạo tay", () => {
  it("chia phần còn lại của tuần này, báo từng người nhận", async () => {
    expect(await nextCycleDay(client(daniel), HOUSE, today)).toBe(start);
    const plan = await createDraft(client(daniel), HOUSE, today, false);
    expect(await one("select start_date::text s, approve_by from assignment_plans where id = $1", [plan])).toEqual({ s: today, approve_by: null });
    await daniel("select approve_plan($1)", [plan]);
    const rows = await all<{ member_id: string; type: string }>("select member_id, type from notifications");
    expect(new Set(rows.map((row) => row.member_id)).size).toBe(rows.length);
    expect(rows.every((row) => row.type === "assignment" && row.member_id !== mDaniel)).toBe(true);
    expect(await createDraft(client(daniel), HOUSE, today, false)).toBeNull(); // hết việc trống
    expect(await all("select 1 from assignment_plans where status = 'draft'")).toEqual([]);
  });

  it("thành viên thường không tạo được", async () => {
    await expect(createDraft(client(huy), HOUSE, today, false)).rejects.toThrow(/FORBIDDEN/);
  });
});

it("xong muộn quá 24 giờ sau hạn thì không tính điểm", async () => {
  const points = async (hours: number) => {
    const task = await addTask(`muộn ${hours}`, "2026-12-01", mHuy, 3);
    await db.query("update chore_instances set status = 'done', completed_by = $2, completed_at = timestamptz '2026-12-02T00:00+07:00' + make_interval(hours => $3) where id = $1", [task, mHuy, hours]);
    return (await one("select private.earned(i) p from chore_instances i where id = $1", [task])).p;
  };
  expect([await points(-3), await points(23), await points(24)]).toEqual([3, 3, 0]);
});

describe("báo vắng", () => {
  it("chỉ trả được việc của mình vào ngày bận; người quản lý lịch được báo", async () => {
    const [away, other, others] = [await addTask("Rửa bát", start, mHuy), await addTask("Lau nhà", end, mHuy), await addTask("Của Nam", start, mNam)];
    await huy("insert into availability (household_id, member_id, start_date, end_date, type) values ($1, $2, $3, $3, 'hometown')", [HOUSE, mHuy, start]);
    await db.query("insert into availability (household_id, member_id, start_date, end_date) values ($1, $2, $3, $3)", [HOUSE, mNam, start]);
    expect((await huy("select release_chores($1) n", [[away, other, others]])).rows).toEqual([{ n: 1 }]);
    expect((await one("select assignee_id from chore_instances where id = $1", [away])).assignee_id).toBeNull();
    expect((await one("select assignee_id from chore_instances where id = $1", [others])).assignee_id).toBe(mNam);
    expect(await all("select member_id, payload ->> 'title' title from notifications")).toEqual([{ member_id: mDaniel, title: "Huy vắng nhà, trả lại 1 việc" }]);
    await expect(huy("insert into availability (household_id, member_id, start_date, end_date) values ($1, $2, $3, $3)", [HOUSE, mNam, start])).rejects.toThrow(/row-level security/);
  });

  it("việc cố định không giao vào ngày người đó vắng", async () => {
    await db.query("insert into availability (household_id, member_id, start_date, end_date) values ($1, $2, $3, $3)", [HOUSE, mHuy, today]);
    const chore = await one<{ id: string }>("update chores set fixed_assignee_id = $1 where title = 'Rửa bát' returning id", [mHuy]);
    await daniel("select ensure_chore_instances($1, $2)", [[chore.id, chore.id], [today, plus(today, 1)]]);
    await db.exec("update chores set fixed_assignee_id = null");
    expect((await all<{ assignee_id: string }>("select assignee_id from chore_instances order by due_date")).map((row) => row.assignee_id)).toEqual([null, mHuy]);
  });
});

describe("mua sắm", () => {
  const add = async (title: string) => (await nam<{ id: string }>(
    "insert into shopping_items (household_id, title, added_by) values ($1, $2, $3) returning id", [HOUSE, title, mNam])).rows[0].id;
  const spend = (items: string[], payer: string | null = mHuy) => huy<{ id: string }>(
    "select save_shopping_expense($1, $2, 100000, 'Ăn uống', 'Sữa', current_date, 'equal', $3, '{50000,50000}', '{null,null}') id", [items, payer, [mHuy, mNam]]);

  it("thành khoản chi, không mua hai lần, xoá khoản chi thì món vẫn là đã mua", async () => {
    const [milk, eggs] = [await add("Sữa"), await add("Trứng")];
    const eid = (await spend([milk])).rows[0].id;
    expect(await one("select source, payer_id from expenses")).toEqual({ source: "shopping", payer_id: mHuy });
    await expect(spend([milk, eggs])).rejects.toThrow(/ALREADY_BOUGHT/);
    expect(await all("select 1 from expenses")).toHaveLength(1); // lỗi thì không ghi khoản chi
    await expect(nam("select unmark_item_bought($1)", [milk])).rejects.toThrow(/NOT_FOUND/);
    await huy("select delete_expense($1)", [eid]);
    expect(await one("select bought_by, expense_id from shopping_items where id = $1", [milk])).toEqual({ bought_by: mHuy, expense_id: null });
  });

  it("đánh dấu đã mua không ghi chi, hoàn tác được, không ghi thẳng cột", async () => {
    const milk = await add("Sữa");
    await huy("select mark_items_bought($1)", [[milk]]);
    await nam("select unmark_item_bought($1)", [milk]);
    expect((await one("select bought_at from shopping_items where id = $1", [milk])).bought_at).toBeNull();
    await expect(huy("update shopping_items set bought_by = $1", [mNam])).rejects.toThrow(/permission denied/);
    await expect(stranger("select mark_items_bought($1)", [[milk]])).rejects.toThrow(/ALREADY_BOUGHT/);
    await expect(spend([milk], mNam)).rejects.toThrow(/PAYER_FORBIDDEN/);
  });
});

import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { as, createDb } from "./db";

const id = (n: number) => `00000000-0000-4000-8000-000000000${n}`;
const HOUSE = id(100).replace(/100$/, "001");
const [mDaniel, mMinh, mHuy, mNam] = [201, 202, 203, 204].map(id);
const NAMES: Record<string, string> = { [mDaniel]: "Daniel", [mMinh]: "Minh", [mHuy]: "Huy", [mNam]: "Nam" };

let db: PGlite;
type Query = ReturnType<typeof as>;
let daniel: Query, huy: Query, nam: Query, stranger: Query;

const vn = (time: string) => `2027-01-10T${time}:00+07:00`;
const TODAY = "2027-01-10";
const run = (time: string) => db.query("select private.run_household($1, $2)", [HOUSE, vn(time)]);
const inbox = async () =>
  (await db.query<{ member_id: string; type: string; title: string; body: string }>(
    "select member_id, type, payload ->> 'title' title, payload ->> 'body' body from notifications order by type, member_id")).rows
    .map((row) => `${NAMES[row.member_id]} | ${row.title} | ${row.body}`);
const addTask = async (title: string, due: string, assignee: string | null, effort = 1) =>
  (await db.query<{ id: string }>(
    "insert into chore_instances (household_id, title, effort, due_date, assignee_id) values ($1, $2, $3, $4, $5) returning id",
    [HOUSE, title, effort, due, assignee])).rows[0].id;
const config = (key: string, value: object) =>
  db.query("update household_config set value = value || $1 where household_id = $2 and key = $3", [value, HOUSE, key]);

beforeAll(async () => {
  db = await createDb({ seed: true });
  await db.query("insert into auth.users (id, email) values ($1, 's@example.com')", [id(901)]);
  [daniel, huy, nam, stranger] = [101, 103, 104, 901].map((n) => as(db, id(n)));
  await stranger("select create_household('Nhà khác', 'Lạ')");
}, 60_000);

beforeEach(async () => {
  await db.exec(`delete from bill_cycles; delete from bills; delete from settlements; delete from expenses;
    delete from chore_instances; delete from notifications; delete from push_subscriptions; delete from notification_settings;
    delete from net.calls; delete from vault.decrypted_secrets`);
});

it("seed không tạo thông báo", async () => {
  const fresh = await createDb({ seed: true });
  expect((await fresh.query("select 1 from notifications")).rows).toEqual([]);
}, 60_000);

describe("nhắc việc", () => {
  it("7:00: việc hôm nay và quá hạn hôm qua, mỗi người một thông báo", async () => {
    await addTask("Rửa bát", TODAY, mHuy, 2);
    await addTask("Đổ rác", TODAY, mHuy);
    await addTask("Lau nhà", "2027-01-09", mHuy);
    await addTask("Quét nhà", "2027-01-09", mNam);
    await addTask("Cũ", "2027-01-08", mMinh); // đã nhắc sáng hôm trước
    await addTask("Trống", TODAY, null);
    await run("06:59");
    expect(await inbox()).toEqual([]);
    await run("07:00");
    await run("07:01");
    expect(await inbox()).toEqual([
      "Huy | Hôm nay bạn có 2 việc | Rửa bát, Đổ rác. Quá hạn hôm qua: Lau nhà",
      "Nam | Bạn còn 1 việc quá hạn | Quá hạn hôm qua: Quét nhà",
    ]);
  });

  it("20:00: chỉ nhắc người còn việc chưa xong", async () => {
    const done = await addTask("Rửa bát", TODAY, mHuy);
    await addTask("Đổ rác", TODAY, mNam);
    await huy("select set_chore_done($1, true)", [done]);
    await run("20:00");
    await run("20:30");
    expect(await inbox()).toEqual(["Nam | Còn 1 việc chưa xong hôm nay | Đổ rác"]);
  });

  it("đổi giờ hoặc tắt tóm tắt trong cấu hình có hiệu lực ngay", async () => {
    await addTask("Rửa bát", TODAY, mHuy);
    await config("schedule", { morning_digest_at: "08:30" });
    await run("08:00");
    expect(await inbox()).toEqual([]);
    await config("features", { morning_digest: false });
    await run("08:30");
    expect(await inbox()).toEqual([]);
    await config("features", { morning_digest: true });
    await run("08:31");
    expect(await inbox()).toHaveLength(1);
    await config("schedule", { morning_digest_at: "07:00" });
  });

  it("đánh dấu quá hạn mà vẫn giữ lời nhờ, vẫn làm xong được", async () => {
    const task = await addTask("Lau nhà", "2027-01-09", mHuy);
    const ask = "insert into swap_requests (household_id, instance_id, from_member, to_member) values ($1, $2, $3, $4)";
    await huy(ask, [HOUSE, task, mHuy, mNam]);
    await run("00:01");
    const { rows } = await db.query("select i.status, s.status swap from chore_instances i join swap_requests s on s.instance_id = i.id");
    expect(rows).toEqual([{ status: "overdue", swap: "pending" }]);
    await huy("select set_chore_done($1, true)", [task]);
    expect((await db.query("select status from swap_requests")).rows).toEqual([{ status: "cancelled" }]);
  });
});

describe("nhắc hoá đơn", () => {
  const addBill = async (due: string, assignee: string | null) => {
    const bill = (await db.query<{ id: string }>(
      "insert into bills (household_id, title, est_amount, due_day, rotation_start) values ($1, 'Tiền điện', 900000, 1, '2027-06-01') returning id", [HOUSE])).rows[0].id;
    await db.query("insert into bill_cycles (household_id, bill_id, period, due_date, assignee_id) values ($1, $2, '2027-01-01', $3, $4)", [HOUSE, bill, due, assignee]);
  };

  it.each([["2027-01-13", 3], ["2027-01-11", 1]])("hạn %s: nhắc người phụ trách", async (due, days) => {
    await addBill(due, mHuy);
    await run("07:00");
    expect(await inbox()).toEqual([`Huy | Tiền điện còn ${days} ngày tới hạn | Huy phụ trách. Hạn ${Number(due.slice(8))}/1, khoảng 900.000 ₫.`]);
  });

  it("ngày khác không nhắc; quá hạn nhắc cả nhà mỗi ngày một lần", async () => {
    await addBill("2027-01-12", mHuy);
    await run("07:00");
    expect(await inbox()).toEqual([]);
    for (const day of ["13", "13", "14"]) {
      await db.query("select private.run_household($1, $2)", [HOUSE, `2027-01-${day}T07:05:00+07:00`]);
    }
    const list = await inbox();
    expect(list).toHaveLength(8);
    expect(list.filter((line) => line.includes("quá hạn 1 ngày"))).toHaveLength(4);
  });
});

describe("thông báo theo sự kiện", () => {
  it("nhờ làm hộ: báo người được nhờ, rồi báo lại người nhờ, không báo thừa", async () => {
    const task = await addTask("Rửa bát", TODAY, mHuy);
    const swap = (await huy<{ id: string }>(
      "insert into swap_requests (household_id, instance_id, from_member, to_member) values ($1, $2, $3, $4) returning id",
      [HOUSE, task, mHuy, mNam])).rows[0].id;
    expect(await inbox()).toEqual(["Nam | Huy nhờ bạn làm hộ | Rửa bát. Mở app để nhận hoặc từ chối."]);
    await nam("select respond_swap($1, 'accepted')", [swap]);
    expect(await inbox()).toHaveLength(2);
    expect(await inbox()).toContain("Huy | Nam đã nhận làm hộ | Rửa bát");
  });

  it("admin gán lại nhiều việc một lượt: mỗi người một thông báo; tự nhận việc thì không báo", async () => {
    await addTask("A", TODAY, mHuy);
    await addTask("B", TODAY, mHuy);
    const free = await addTask("C", TODAY, null);
    await daniel("update chore_instances set assignee_id = $1 where assignee_id is not null", [mNam]);
    expect(await inbox()).toEqual([
      "Huy | Bạn không phải làm việc này nữa | Daniel đã giao lại: 2 việc",
      "Nam | Daniel giao việc cho bạn | 2 việc",
    ]);
    await nam("select claim_chore($1)", [free]);
    expect(await inbox()).toHaveLength(2);
  });

  it("khoản chi: báo người phải chịu, không báo người ghi, sửa lại không báo nữa", async () => {
    const save = (eid: string | null, amount: number) =>
      huy<{ id: string }>("select save_expense($1, $2, $3, 'Ăn uống', 'Đi chợ', current_date, 'equal', $4, $5, '{null,null}') id",
        [eid, mHuy, amount, [mHuy, mNam], [amount / 2, amount / 2]]).then((r) => r.rows[0].id);
    const eid = await save(null, 100_000);
    await save(eid, 120_000);
    expect(await inbox()).toEqual(["Nam | Khoản chi mới: Đi chợ | Huy trả 100.000 ₫, phần bạn 50.000 ₫."]);
  });

  it("chuyển tiền: báo người nhận, xác nhận thì báo lại, tự huỷ thì không báo", async () => {
    const transfer = async () => (await nam<{ id: string }>(
      "insert into settlements (household_id, from_member, to_member, amount_vnd) values ($1, $2, $3, 50000) returning id", [HOUSE, mNam, mHuy])).rows[0].id;
    await nam("delete from settlements where id = $1", [await transfer()]);
    expect(await inbox()).toEqual(["Huy | Nam đã chuyển tiền cho bạn | 50.000 ₫. Kiểm tra tài khoản rồi xác nhận."]);
    await huy("select respond_settlement($1, true)", [await transfer()]);
    await huy("select respond_settlement($1, false)", [await transfer()]);
    const list = await inbox();
    expect(list).toContain("Nam | Huy đã nhận tiền | 50.000 ₫ đã trừ vào sổ nợ.");
    expect(list).toContain("Nam | Huy báo chưa nhận được tiền | 50.000 ₫ chưa trừ vào sổ nợ.");
  });
});

describe("giờ yên lặng và cài đặt", () => {
  it.each([["22:59", "22:59"], ["23:00", "06:30+1"], ["02:00", "06:30"], ["06:29", "06:30"], ["06:30", "06:30"]])(
    "%s thì gửi lúc %s", async (at, expected) => {
      const { rows } = await db.query<{ t: string }>(
        "select to_char(private.after_quiet($1, $2) at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') t", [HOUSE, vn(at)]);
      const [time, next] = expected.split("+");
      expect(rows[0].t).toBe(`${next ? "2027-01-11" : TODAY} ${time}`);
    });

  it("loại đã tắt vẫn lưu trong app nhưng không đẩy", async () => {
    await huy("insert into notification_settings (member_id, household_id, muted_types) values ($1, $2, '{digest}')", [mHuy, HOUSE]);
    await addTask("Rửa bát", TODAY, mHuy);
    await addTask("Đổ rác", TODAY, mNam);
    await run("07:00");
    const { rows } = await db.query("select member_id, send_after is not null push from notifications order by member_id");
    expect(rows).toEqual([{ member_id: mHuy, push: false }, { member_id: mNam, push: true }]);
  });

  it("chỉ thấy và sửa cài đặt, thông báo của mình", async () => {
    await expect(huy("insert into notification_settings (member_id, household_id) values ($1, $2)", [mNam, HOUSE])).rejects.toThrow(/row-level security/);
    await addTask("Đổ rác", TODAY, mNam);
    await run("07:00");
    expect((await daniel("select 1 from notifications")).rows).toEqual([]);
    expect((await nam("update notifications set read_at = now()")).affectedRows).toBe(1);
    await expect(nam("update notifications set send_after = now()")).rejects.toThrow(/permission denied/);
  });
});

describe("hàng đợi gửi", () => {
  type Claimed = { id: string; payload: { title: string }; subscriptions: { id: string; endpoint: string }[] };
  const claim = async () => (await db.query<Claimed>("select * from claim_notifications(10)")).rows;
  const subscribe = (q: Query, endpoint = "https://push.example/1") => q("select save_push_subscription($1, 'p', 'a')", [endpoint]);

  it("gửi thử: nhận lô, giữ chỗ, hoàn tất, xoá thiết bị đã chết", async () => {
    await subscribe(huy);
    await huy("select send_test_notification()");
    await expect(huy("select send_test_notification()")).rejects.toThrow(/TOO_SOON/);
    const [item] = await claim();
    expect(item.subscriptions).toMatchObject([{ endpoint: "https://push.example/1" }]);
    expect(await claim()).toEqual([]);
    await db.query("select complete_notifications($1, $2)", [[item.id], [item.subscriptions[0].id]]);
    expect((await db.query("select sent_at is not null sent, send_after from notifications")).rows).toEqual([{ sent: true, send_after: null }]);
    expect((await db.query("select 1 from push_subscriptions")).rows).toEqual([]);
  });

  it("lỗi thì gửi lại sau 5 phút, quá 5 lần thì thôi; không có thiết bị thì không gửi", async () => {
    await subscribe(huy);
    await huy("select send_test_notification()");
    for (let attempt = 1; attempt <= 6; attempt++) {
      expect(await claim()).toHaveLength(attempt <= 5 ? 1 : 0);
      await db.exec("update notifications set send_after = now() - interval '1 second' where send_after is not null");
    }
    await nam("select send_test_notification()");
    expect(await claim()).toEqual([]);
    await subscribe(nam, "https://push.example/2"); // đăng ký sau không bị dội thông báo cũ
    expect(await claim()).toEqual([]);
  });

  it("máy đổi tài khoản thì chỉ người mới nhận", async () => {
    await subscribe(huy);
    await subscribe(nam);
    expect((await db.query("select member_id from push_subscriptions")).rows).toEqual([{ member_id: mNam }]);
    await expect(subscribe(huy, "http://10.0.0.1/")).rejects.toThrow(/check constraint/);
  });

  it("người dùng không gọi được hàm của Edge Function", async () => {
    await expect(daniel("select * from claim_notifications(10)")).rejects.toThrow(/permission denied/);
    await expect(daniel("select complete_notifications('{}', '{}')")).rejects.toThrow(/permission denied/);
    await expect(daniel("select private.tick()")).rejects.toThrow(/permission denied/);
    await expect(daniel("select private.secret('push_secret')")).rejects.toThrow(/permission denied/);
  });
});

describe("cron", () => {
  it("chỉ gọi Edge Function khi đã cài đặt và có thông báo cần gửi", async () => {
    const calls = async () => (await db.query("select * from net.calls")).rows;
    await huy("select send_test_notification()");
    await db.query("select private.tick()");
    expect(await calls()).toEqual([]);
    await db.exec("insert into vault.decrypted_secrets values ('push_url', 'https://x/push'), ('push_secret', 's'), ('vapid_public_key', 'k')");
    await db.query("select private.tick()");
    expect(await calls()).toMatchObject([{ url: "https://x/push", headers: { "x-push-secret": "s" } }]);
    await db.exec("update notifications set send_after = null");
    await db.query("select private.tick()");
    expect(await calls()).toHaveLength(1);
    expect((await huy("select get_vapid_public_key() k")).rows).toEqual([{ k: "k" }]);
  });

  it("cấu hình sai ở một nhà không chặn nhà khác", async () => {
    await db.exec("update household_config set value = '{\"morning_digest_at\":\"sai\"}' where key = 'schedule' and household_id <> '" + HOUSE + "'");
    const old = await addTask("Cũ", "2026-01-01", mHuy);
    await db.query("select private.tick()");
    expect((await db.query("select status from chore_instances where id = $1", [old])).rows).toEqual([{ status: "overdue" }]);
    await db.query("select private.cleanup()");
  });
});

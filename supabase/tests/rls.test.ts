import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb } from "./db";

const id = (n: number) => `00000000-0000-4000-8000-000000000${n}`;
const HOUSE = id(100).replace(/100$/, "001");
const [DANIEL, MINH, HUY, NAM] = [101, 102, 103, 104].map(id); // tài khoản: admin, manager, member, member
const [mDaniel, mHuy, mNam] = [201, 203, 204].map(id); // thành viên tương ứng
const STRANGER = id(901);
const GUEST = id(902);

let db: PGlite;
let otherHouse: string;
type Query = ReturnType<typeof as>;
let daniel: Query, minh: Query, huy: Query, nam: Query, stranger: Query, guest: Query, anon: Query;

const count = async (q: Query, table: string) =>
  (await q<{ n: number }>(`select count(*)::int n from public.${table}`)).rows[0].n;

beforeAll(async () => {
  db = await createDb({ seed: true });
  await db.query("insert into auth.users (id, email) values ($1, 's@example.com'), ($2, 'g@example.com')", [STRANGER, GUEST]);
  [daniel, minh, huy, nam, stranger, guest] = [DANIEL, MINH, HUY, NAM, STRANGER, GUEST].map((u) => as(db, u));
  anon = as(db, null);
  otherHouse = (await stranger<{ id: string }>("select create_household('Nhà khác', 'Lạ') id")).rows[0].id;
}, 60_000);

describe("seed", () => {
  it("đúng số lượng", async () => {
    expect(await count(huy, "members")).toBe(4);
    expect(await count(huy, "chores")).toBe(10);
    expect(await count(huy, "bills")).toBe(5);
    expect(await count(huy, "expenses")).toBe(20);
  });
});

describe("mọi bảng", () => {
  it("bật RLS và có policy", async () => {
    const { rows } = await db.query<{ t: string }>(`
      select c.relname t from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and (not c.relrowsecurity or not exists (select 1 from pg_policy p where p.polrelid = c.oid))`);
    expect(rows).toEqual([]);
  });

  it("người nhà khác không đọc được dòng nào của nhà mình, anon không đọc được gì", async () => {
    const { rows } = await db.query<{ t: string }>(
      "select table_name t from information_schema.columns where table_schema = 'public' and column_name = 'household_id'");
    expect(rows.length).toBeGreaterThan(15);
    for (const { t } of rows) {
      const leaked = await stranger<{ n: number }>(
        `select count(*)::int n from public.${t} where household_id = $1`, [HOUSE]);
      expect(leaked.rows[0].n, t).toBe(0);
      await expect(anon(`select 1 from public.${t}`), t).rejects.toThrow(/permission denied/);
    }
  });
});

describe("chặn ghi chéo nhà", () => {
  it("không ghi được vào nhà khác dù là admin nhà mình", async () => {
    await expect(stranger("insert into chores (household_id, title, effort, rrule) values ($1, 'x', 1, 'FREQ=DAILY')", [HOUSE]))
      .rejects.toThrow(/row-level security/);
    expect((await stranger("update chores set title = 'x'")).affectedRows).toBe(0);
    expect((await stranger("delete from expenses")).affectedRows).toBe(0);
  });

  it("không chuyển được dữ liệu của mình sang nhà khác", async () => {
    await expect(daniel("update chores set household_id = $1", [otherHouse])).rejects.toThrow(/row-level security/);
  });

  it("khoá ngoại kép chặn gán việc cho người nhà khác", async () => {
    await expect(stranger(
      "insert into chore_instances (household_id, title, effort, due_date, assignee_id) values ($1, 'x', 1, current_date, $2)",
      [otherHouse, mHuy])).rejects.toThrow(/foreign key/);
  });

  it("không dò được quyền của người nhà khác", async () => {
    const { rows } = await stranger<{ ok: boolean }>("select has_permission($1, 'chores.manage') ok", [mDaniel]);
    expect(rows[0].ok).toBe(false);
  });
});

describe("phân quyền theo vai trò", () => {
  it("admin luôn có quyền kể cả khi bị ghi granted = false", async () => {
    await db.query("insert into member_permissions values ($1, $2, 'chores.manage', false)", [mDaniel, HOUSE]);
    const { rows } = await daniel<{ ok: boolean }>("select has_permission($1, 'chores.manage') ok", [mDaniel]);
    expect(rows[0].ok).toBe(true);
  });

  it("manager chỉ thao tác được mảng được cấp", async () => {
    expect((await minh("update bills set est_amount = 1000 where title = 'Gas'")).affectedRows).toBe(1);
    expect((await minh("update chores set effort = 1")).affectedRows).toBe(0);
    expect((await minh("update household_config set value = '{}'")).affectedRows).toBe(0);
  });

  it("member không sửa được dữ liệu quản lý", async () => {
    expect((await huy("update chores set effort = 1")).affectedRows).toBe(0);
    expect((await huy("update bills set est_amount = 1")).affectedRows).toBe(0);
    await expect(huy("insert into fund_entries (household_id, member_id, amount_vnd, type) values ($1, $2, 1, 'contribution')", [HOUSE, mHuy]))
      .rejects.toThrow(/row-level security/);
  });

  it("không tự nâng quyền được", async () => {
    await expect(huy("update members set role = 'admin' where id = $1", [mHuy])).rejects.toThrow(/ADMIN_ONLY/);
    await expect(huy("insert into member_permissions values ($1, $2, 'chores.manage', true)", [mHuy, HOUSE]))
      .rejects.toThrow(/row-level security/);
    await expect(huy("insert into role_permissions values ('member', 'chores.manage')")).rejects.toThrow(/permission denied/);
  });

  it("có members.manage vẫn không đụng được admin hay vai trò", async () => {
    await db.query("insert into member_permissions values ($1, $2, 'members.manage', true)", [mNam, HOUSE]);
    await expect(nam("update members set active = false where id = $1", [mDaniel])).rejects.toThrow(/FORBIDDEN/);
    await expect(nam("update members set role = 'admin' where id = $1", [mNam])).rejects.toThrow(/ADMIN_ONLY/);
    await expect(nam("select create_invite('admin')")).rejects.toThrow(/ADMIN_ONLY/);
    await db.query("delete from member_permissions where member_id = $1", [mNam]);
  });

  it("nhà luôn còn ít nhất 1 admin", async () => {
    await expect(daniel("update members set role = 'member' where id = $1", [mDaniel])).rejects.toThrow(/LAST_ADMIN/);
    await expect(daniel("update members set active = false where id = $1", [mDaniel])).rejects.toThrow(/LAST_ADMIN/);
  });

  it("đổi cấu hình tự tăng version và ghi người sửa", async () => {
    const { rows } = await daniel(
      "update household_config set value = '{}' where key = 'quiet_hours' returning version, updated_by");
    expect(rows).toEqual([{ version: 2, updated_by: mDaniel }]);
  });
});

describe("dữ liệu cá nhân", () => {
  it("chỉ admin và chính chủ đọc được số điện thoại, tài khoản", async () => {
    await huy("insert into member_private values ($1, $2, '0900000000', '970436', '123456789', 'HUY')", [mHuy, HOUSE]);
    expect(await count(huy, "member_private")).toBe(1);
    expect(await count(daniel, "member_private")).toBe(1);
    expect(await count(minh, "member_private")).toBe(0);
    await expect(minh("insert into member_private (member_id, household_id) values ($1, $2)", [mNam, HOUSE]))
      .rejects.toThrow(/row-level security/);
  });

  it("tự sửa tên mình, không sửa được tên người khác", async () => {
    expect((await huy("update members set display_name = 'Huy Lê' where id = $1", [mHuy])).affectedRows).toBe(1);
    expect((await huy("update members set display_name = 'x' where id = $1", [mNam])).affectedRows).toBe(0);
  });
});

describe("khoản chi", () => {
  const insert = (payer: string, creator: string, share = 100) => [
    `with e as (insert into expenses (household_id, payer_id, amount_vnd, category, created_by)
       values ($1, $2, 100, 'Khác', $3) returning id, household_id)
     select id from e`, [HOUSE, payer, creator], share] as const;

  /** Ghi khoản chi và phần chia trong một transaction, như RPC sẽ làm. */
  const addExpense = (user: string, payer: string, share: number) =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user]);
      await tx.exec("set local role authenticated");
      const [sql, params] = insert(payer, mHuy);
      const { rows } = await tx.query<{ id: string }>(sql, [...params]);
      await tx.query("insert into expense_splits values ($1, $2, $3, $4)", [HOUSE, rows[0].id, payer, share]);
      return rows[0].id;
    });

  it("tổng phần chia phải bằng số tiền", async () => {
    await expect(addExpense(HUY, mHuy, 99)).rejects.toThrow(/EXPENSE_SPLIT_MISMATCH/);
    await expect(addExpense(HUY, mHuy, 100)).resolves.toBeTruthy();
  });

  it("member chỉ ghi được khoản mình trả", async () => {
    await expect(addExpense(HUY, mNam, 100)).rejects.toThrow(/row-level security/);
  });

  it("member chỉ xoá được khoản mình tạo trong 24 giờ", async () => {
    const fresh = await addExpense(HUY, mHuy, 100);
    expect((await nam("delete from expenses where id = $1", [fresh])).affectedRows).toBe(0);
    expect((await huy("delete from expenses where id = $1", [fresh])).affectedRows).toBe(1);
    expect((await huy("delete from expenses where created_at < now() - interval '1 day'")).affectedRows).toBe(0);
    await expect(huy("update expenses set created_at = now()")).rejects.toThrow(/permission denied/);
  });
});

describe("tạo nhà và lời mời", () => {
  const invite = async () => (await daniel<{ t: string }>("select create_invite() t")).rows[0].t;

  it("người tạo nhà là admin, có cấu hình mặc định, không tạo được nhà thứ hai", async () => {
    expect((await stranger("select role from members")).rows).toEqual([{ role: "admin" }]);
    expect(await count(stranger, "household_config")).toBe(5);
    await expect(stranger("select create_household('B', 'B')")).rejects.toThrow(/ALREADY_IN_HOUSEHOLD/);
    await expect(anon("select create_household('B', 'B')")).rejects.toThrow(/permission denied/);
  });

  it("member không tạo được link mời; token gốc không lưu trong DB", async () => {
    await expect(huy("select create_invite()")).rejects.toThrow(/FORBIDDEN/);
    const token = await invite();
    const { rows } = await db.query("select 1 from household_invites where token_hash = $1", [token]);
    expect(rows).toEqual([]);
  });

  it("link dùng một lần: xem khi chưa đăng nhập, nhận, rồi hết hiệu lực", async () => {
    const token = await invite();
    const peek = async () => (await anon("select * from get_invite($1)", [token])).rows;
    expect(await peek()).toEqual([{ household_name: "Nhà Mình", role: "member", status: "valid" }]);
    await guest("select accept_invite($1, 'Khách')", [token]);
    expect(await count(guest, "members")).toBe(5);
    expect(await peek()).toMatchObject([{ status: "used" }]);
    await expect(guest("select accept_invite($1, 'x')", [token])).rejects.toThrow(/ALREADY_IN_HOUSEHOLD/);
  });

  it("vô hiệu hoá thì mất quyền truy cập ngay; mời lại dùng lại dòng cũ", async () => {
    const before = (await db.query("select id from members where user_id = $1", [GUEST])).rows;
    await daniel("update members set active = false where user_id = $1", [GUEST]);
    expect(await count(guest, "members")).toBe(0);
    const token = await invite();
    await guest("select accept_invite($1, 'Khách')", [token]);
    expect((await db.query("select id from members where user_id = $1", [GUEST])).rows).toEqual(before);
  });

  it("từ chối link hết hạn và link sai", async () => {
    await daniel("update members set active = false where user_id = $1", [GUEST]);
    const token = await invite();
    await db.query("update household_invites set expires_at = now() - interval '1 minute' where accepted_at is null");
    await expect(guest("select accept_invite($1, 'x')", [token])).rejects.toThrow(/INVITE_INVALID/);
    await expect(guest("select accept_invite('sai', 'x')")).rejects.toThrow(/INVITE_INVALID/);
  });
});

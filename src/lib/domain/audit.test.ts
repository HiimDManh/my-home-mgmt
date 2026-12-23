import { describe, expect, it } from "vitest";
import { canUndo, describeLog, type AuditLog } from "./audit";

const names: Record<string, string> = { d: "Daniel", h: "Huy", n: "Nam" };
const nameOf = (id: string | null) => (id ? names[id] : "trống");
const log = (change: Partial<AuditLog>): AuditLog => ({
  id: 1, actor_id: "d", action: "update", entity: "chores", entity_id: "x", label: null,
  before: null, after: null, created_at: "2026-12-23T03:00:00Z", undone_at: null, undone_by: null, ...change,
});
const say = (change: Partial<AuditLog>) => describeLog(log(change), nameOf);

describe("describeLog", () => {
  it("cấu hình: chỉ liệt kê ô đã đổi, bằng lời", () => {
    expect(say({ entity: "household_config", entity_id: "features", before: { value: { fund: true, shopping: true } }, after: { value: { fund: false, shopping: true } } }))
      .toEqual({ title: "đổi cài đặt nhà", details: ["Quỹ chung: bật → tắt"] });
    expect(say({ entity: "household_config", entity_id: "schedule", before: { value: { bill_reminder_days: [3, 1] } }, after: { value: { bill_reminder_days: [] } } }).details)
      .toEqual(["Nhắc hoá đơn trước (ngày): 3, 1 → trống"]);
  });
  it("vai trò, quyền, rời nhà", () => {
    expect(say({ entity: "members", label: "Huy", before: { role: "member" }, after: { role: "manager" } }).details).toEqual(["Vai trò: Thành viên → Quản lý"]);
    expect(say({ entity: "members", label: "Huy", before: { active: true }, after: { active: false } }).title).toBe("cho Huy rời nhà");
    expect(say({ entity: "member_permissions", entity_id: "h:fund.manage", label: "Huy", action: "insert", after: { granted: true } }).title).toBe("cấp quyền Quỹ chung cho Huy");
    expect(say({ entity: "member_permissions", entity_id: "h:fund.manage", label: "Huy", action: "delete", before: { granted: true } }).title).toBe("rút quyền Quỹ chung của Huy");
  });
  it("lần việc: giao, nhận, để trống, bỏ qua", () => {
    const task = (before: AuditLog["before"], after: AuditLog["after"]) => say({ entity: "chore_instances", label: "Rửa bát 23/12", before, after });
    expect(task({ assignee_id: "n" }, { assignee_id: "h" })).toEqual({ title: "giao Rửa bát 23/12 cho Huy", details: ["Trước đó: Nam"] });
    expect(task({ assignee_id: null }, { assignee_id: "d" })).toEqual({ title: "nhận Rửa bát 23/12", details: [] });
    expect(task({ assignee_id: "n" }, { assignee_id: null }).title).toBe("để trống Rửa bát 23/12");
    expect(task({ status: "pending" }, { status: "skipped" }).title).toBe("bỏ qua Rửa bát 23/12");
    expect(task({ status: "skipped" }, { status: "pending" }).title).toBe("đưa Rửa bát 23/12 trở lại lịch");
  });
  it("việc lặp lại và khoản chi", () => {
    expect(say({ label: "Đổ rác", before: { rrule: "FREQ=DAILY", fixed_assignee_id: null }, after: { rrule: "FREQ=WEEKLY;BYDAY=MO", fixed_assignee_id: "h" } }).details)
      .toEqual(["Người phụ trách: trống → Huy", "Lịch lặp: Hằng ngày → T2 hằng tuần"]);
    expect(say({ label: "Đổ rác", before: { rrule: "FREQ=DAILY;INTERVAL=2" }, after: { rrule: "FREQ=DAILY;INTERVAL=3" } }).details).toEqual(["Lịch lặp: Mỗi 2 ngày → Mỗi 3 ngày"]);
    expect(say({ entity: "expenses", label: "Chợ", before: { payer_id: "h" }, after: { payer_id: null } }).details).toEqual(["Người trả: Huy → quỹ chung"]);
  });
});

describe("canUndo", () => {
  it("theo mảng được cấp; chi tiêu và mục đã hoàn tác thì không", () => {
    const mine = new Set(["schedule.manage"] as const);
    expect(canUndo(log({ entity: "chore_instances" }), false, mine)).toBe(true);
    expect(canUndo(log({ entity: "chores" }), false, mine)).toBe(false);
    expect(canUndo(log({ entity: "members" }), false, mine)).toBe(false);
    expect(canUndo(log({ entity: "members" }), true, mine)).toBe(true);
    expect(canUndo(log({ entity: "expenses" }), true, mine)).toBe(false);
    expect(canUndo(log({ entity: "chores", undone_at: "2026-12-23T03:00:00Z" }), true, mine)).toBe(false);
  });
});

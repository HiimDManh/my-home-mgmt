import { shortDate } from "./dates";
import { formatVnd } from "./money";
import { PERMISSIONS, ROLE_LABEL, type PermissionKey, type Role } from "./permissions";
import { describeRecurrence } from "./recurrence";

type Json = Record<string, unknown>;
export type AuditLog = {
  id: number;
  actor_id: string | null;
  action: "insert" | "update" | "delete";
  entity: string;
  entity_id: string | null;
  label: string | null;
  before: Json | null;
  after: Json | null;
  created_at: string;
  undone_at: string | null;
  undone_by: string | null;
};

/** Khớp với private.audit_permission(); null = chỉ Admin. Mục không có ở đây thì không hoàn tác được từ nhật ký. */
const UNDO_PERMISSION: Record<string, PermissionKey | null> = {
  household_config: "settings.manage",
  members: null,
  member_permissions: null,
  schedule_pauses: "schedule.manage",
  chores: "chores.manage",
  chore_instances: "schedule.manage",
  assignment_plans: "schedule.manage",
};

export function canUndo(log: AuditLog, isAdmin: boolean, permissions: ReadonlySet<PermissionKey>): boolean {
  if (log.undone_at || !(log.entity in UNDO_PERMISSION)) return false;
  const key = UNDO_PERMISSION[log.entity];
  return isAdmin || (key !== null && permissions.has(key));
}

const onOff = (value: unknown) => (value ? "bật" : "tắt");
const text = (value: unknown) => (value === null || value === undefined || value === "" ? "trống" : String(value));
const money = (value: unknown) => (typeof value === "number" ? formatVnd(value) : "trống");
const list = (value: unknown) => (Array.isArray(value) && value.length ? value.join(", ") : "trống");
const SPLIT: Record<string, string> = { equal: "chia đều", ratio: "theo tỷ lệ", exact: "theo số tiền" };
const DAYS = ["", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"];

/** Tên từng ô cấu hình và cách đọc giá trị. */
const CONFIG: Record<string, [string, (value: unknown) => string]> = {
  "features.fund": ["Quỹ chung", onOff],
  "features.effort_points": ["Chấm điểm công sức", onOff],
  "features.swap_approval": ["Duyệt đổi việc", onOff],
  "features.shopping": ["Danh sách mua sắm", onOff],
  "features.morning_digest": ["Tóm tắt buổi sáng", onOff],
  "features.photo_proof": ["Ảnh xác nhận", onOff],
  "schedule.cycle_weeks": ["Chu kỳ phân công", (value) => `${value} tuần`],
  "schedule.run_dow": ["Ngày tự phân công", (value) => DAYS[Number(value)] ?? text(value)],
  "schedule.run_at": ["Giờ tự phân công", text],
  "schedule.approve_by": ["Hạn duyệt", text],
  "schedule.morning_digest_at": ["Giờ tóm tắt sáng", text],
  "schedule.chore_reminder_at": ["Giờ nhắc buổi tối", text],
  "schedule.bill_reminder_days": ["Nhắc hoá đơn trước (ngày)", list],
  "quiet_hours.from": ["Giờ yên lặng từ", text],
  "quiet_hours.to": ["Giờ yên lặng đến", text],
  "algorithm.balance": ["Bù chênh lệch điểm", text],
  "algorithm.repeat": ["Tránh lặp việc", text],
  "algorithm.like": ["Ưu tiên việc thích", (value) => text(Math.abs(Number(value)))],
  "algorithm.dislike": ["Tránh việc không thích", text],
  "expense_rules.default_split": ["Cách chia mặc định", (value) => SPLIT[String(value)] ?? text(value)],
  "expense_rules.fund_monthly_vnd": ["Mức góp quỹ", money],
  "expense_rules.categories": ["Danh mục chi", list],
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const changed = (before: Json, after: Json) => [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => !same(before[key], after[key]));
const arrow = (name: string, from: string, to: string) => `${name}: ${from} → ${to}`;

/** Một dòng nhật ký thành câu tiếng Việt, đọc tiếp sau tên người làm. `nameOf(null)` là "trống". */
export function describeLog(log: AuditLog, nameOf: (id: string | null) => string): { title: string; details: string[] } {
  const before = log.before ?? {};
  const after = log.after ?? {};
  const label = log.label ?? "";
  const who = (value: unknown) => nameOf(typeof value === "string" ? value : null);
  const say = (title: string, details: string[] = []) => ({ title, details });
  /** Các cột đã đổi mà người dùng hiểu được. */
  const diff = (fields: Record<string, [string, (value: unknown) => string]>) =>
    Object.entries(fields)
      .filter(([key]) => !same(before[key], after[key]))
      .map(([key, [name, format]]) => arrow(name, format(before[key]), format(after[key])));

  switch (log.entity) {
    case "household_config": {
      const [from, to] = [(before.value ?? {}) as Json, (after.value ?? {}) as Json];
      return say(
        "đổi cài đặt nhà",
        changed(from, to).map((key) => {
          const [name, format] = CONFIG[`${log.entity_id}.${key}`] ?? [key, text];
          return arrow(name, format(from[key]), format(to[key]));
        }),
      );
    }
    case "members":
      if ("active" in after) return say(after.active ? `đưa ${label} trở lại nhà` : `cho ${label} rời nhà`);
      return say(`đổi vai trò của ${label}`, [arrow("Vai trò", ROLE_LABEL[before.role as Role], ROLE_LABEL[after.role as Role])]);
    case "member_permissions": {
      const permission = PERMISSIONS[(log.entity_id ?? "").split(":")[1] as PermissionKey]?.label ?? "";
      return say(log.action !== "delete" && after.granted ? `cấp quyền ${permission} cho ${label}` : `rút quyền ${permission} của ${label}`);
    }
    case "schedule_pauses":
      return say(`${log.action === "insert" ? "tạm dừng việc nhà" : "bỏ tạm dừng"} ${label}`, before.reason || after.reason ? [text(before.reason ?? after.reason)] : []);
    case "chores": {
      if (log.action === "insert") return say(`thêm việc lặp lại ${label}`);
      if ("active" in after) return say(`${after.active ? "mở lại" : "ngừng"} việc ${label}`);
      // Ngày bắt đầu không đổi thì không có trong nhật ký, nên bỏ phần "từ ngày".
      const rule = (row: Json) => {
        const sentence = describeRecurrence(String(row.rrule), String(row.start_date ?? "2000-01-01"));
        return row.start_date ? sentence : sentence.replace(/, từ .*/, "");
      };
      const details = diff({ title: ["Tên", text], effort: ["Công sức", (value) => `${value} điểm`], fixed_assignee_id: ["Người phụ trách", who] });
      if ("rrule" in after) details.push(arrow("Lịch lặp", rule(before), rule(after)));
      return say(`sửa việc ${label}`, details);
    }
    case "chore_instances":
      if (after.status === "skipped") return say(`bỏ qua ${label}`);
      if (before.status === "skipped") return say(`đưa ${label} trở lại lịch`);
      if (after.assignee_id === log.actor_id && log.actor_id) return say(`nhận ${label}`, before.assignee_id ? [`Trước đó: ${who(before.assignee_id)}`] : []);
      if (!after.assignee_id) return say(`để trống ${label}`, [`Trước đó: ${who(before.assignee_id)}`]);
      return say(`giao ${label} cho ${who(after.assignee_id)}`, before.assignee_id ? [`Trước đó: ${who(before.assignee_id)}`] : []);
    case "assignment_plans":
      return say(`chốt phân công ${label}`);
    case "expenses":
      if (log.action === "delete") return say(`xoá khoản chi ${label}`, [`${money(before.amount_vnd)}, ${before.payer_id ? who(before.payer_id) : "quỹ chung"} trả`]);
      return say(
        `sửa khoản chi ${label}`,
        diff({
          amount_vnd: ["Số tiền", money],
          payer_id: ["Người trả", (value) => (value ? who(value) : "quỹ chung")],
          category: ["Danh mục", text],
          note: ["Ghi chú", text],
          spent_at: ["Ngày chi", (value) => shortDate(String(value))],
        }),
      );
    case "fund_entries": {
      const row = log.before ?? after;
      const kind = row.type === "withdrawal" ? "rút quỹ" : "góp quỹ";
      return say(`${log.action === "delete" ? "xoá" : "ghi"} khoản ${kind} của ${label}`, [money(row.amount_vnd)]);
    }
    case "bills":
      if (log.action === "insert") return say(`thêm hoá đơn ${label}`);
      if ("active" in after) return say(`${after.active ? "mở lại" : "ngừng"} hoá đơn ${label}`);
      return say(`sửa hoá đơn ${label}`, [
        ...diff({ title: ["Tên", text], category: ["Danh mục", text], est_amount: ["Số tiền dự kiến", money], due_day: ["Ngày đến hạn", text] }),
        ...("split_rule" in after ? ["Đổi cách chia"] : []),
        ...("rotation" in after ? ["Đổi người đóng"] : []),
      ]);
    case "broadcast":
      return say("nhắn cả nhà", [label]);
    default:
      return say(`thay đổi ${label}`);
  }
}

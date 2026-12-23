export const ROLES = ["admin", "manager", "member"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  manager: "Quản lý",
  member: "Thành viên",
};

/** Khớp với check constraint của bảng member_permissions. */
export type PermissionKey =
  | "chores.manage"
  | "schedule.manage"
  | "expenses.manage"
  | "fund.manage"
  | "bills.manage"
  | "members.manage"
  | "settings.manage"
  | "notify.broadcast"
  | "audit.view";

export const PERMISSIONS: Record<PermissionKey, { label: string; note: string }> = {
  "schedule.manage": { label: "Lịch và phân công", note: "Giao việc, duyệt phân công, tạm dừng lịch" },
  "chores.manage": { label: "Việc lặp lại", note: "Thêm, sửa, ngừng việc lặp lại" },
  "expenses.manage": { label: "Khoản chi", note: "Ghi và sửa khoản chi của mọi người, xác nhận chuyển tiền" },
  "fund.manage": { label: "Quỹ chung", note: "Ghi góp, rút và chi từ quỹ" },
  "bills.manage": { label: "Hoá đơn", note: "Thêm, sửa hoá đơn, đóng thay người khác" },
  "members.manage": { label: "Thành viên", note: "Mời người mới, cho rời nhà" },
  "settings.manage": { label: "Cài đặt nhà", note: "Tính năng, giờ giấc, quy tắc chia tiền" },
  "notify.broadcast": { label: "Nhắn cả nhà", note: "Gửi thông báo tới mọi người" },
  "audit.view": { label: "Toàn bộ nhật ký", note: "Xem mọi thay đổi trong nhà" },
};
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

/** Bản sao cho giao diện của has_permission() trong DB. */
export function effectivePermissions(
  role: Role,
  roleDefaults: { role: string; permission_key: string }[],
  own: { permission_key: string; granted: boolean }[],
): PermissionKey[] {
  if (role === "admin") return PERMISSION_KEYS;
  return PERMISSION_KEYS.filter(
    (key) =>
      own.find((item) => item.permission_key === key)?.granted ??
      roleDefaults.some((item) => item.role === role && item.permission_key === key),
  );
}

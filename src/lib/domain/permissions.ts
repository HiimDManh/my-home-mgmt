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

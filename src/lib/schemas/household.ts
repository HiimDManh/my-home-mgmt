import { z } from "zod";
import { ROLES } from "@/lib/domain/permissions";

const displayName = z.string().trim().min(1, "Nhập tên của bạn").max(40, "Tối đa 40 ký tự");

export const loginSchema = z.object({ email: z.email("Email chưa đúng") });
export const createHouseholdSchema = z.object({
  householdName: z.string().trim().min(1, "Nhập tên nhà").max(60, "Tối đa 60 ký tự"),
  displayName,
});
export const acceptInviteSchema = z.object({ displayName });
export const inviteRoleSchema = z.enum(ROLES);

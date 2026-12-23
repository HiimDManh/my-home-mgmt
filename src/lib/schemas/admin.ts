import { z } from "zod";
import { PERMISSION_KEYS, ROLES } from "@/lib/domain/permissions";

export const roleSchema = z.enum(ROLES);
export const permissionKeySchema = z.enum(PERMISSION_KEYS);

export const pauseSchema = z
  .object({
    startDate: z.iso.date("Chọn ngày"),
    endDate: z.iso.date("Chọn ngày"),
    reason: z.string().trim().max(100, "Tối đa 100 ký tự"),
  })
  .refine((value) => value.endDate >= value.startDate, { path: ["endDate"], message: "Ngày cuối phải từ ngày đầu trở đi" });

export const broadcastSchema = z.object({ message: z.string().trim().min(1, "Nhập lời nhắn").max(200, "Tối đa 200 ký tự") });

export const profileSchema = z.object({
  displayName: z.string().trim().min(1, "Nhập tên của bạn").max(40, "Tối đa 40 ký tự"),
  phone: z
    .string()
    .transform((value) => value.replace(/[\s.-]/g, ""))
    .refine((value) => value === "" || /^(0|\+84)\d{9}$/.test(value), "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0"),
});

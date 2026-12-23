import { z } from "zod";
import { AVAILABILITY_TYPES } from "@/lib/domain/availability";

export const availabilitySchema = z
  .object({
    memberId: z.uuid(),
    type: z.enum(AVAILABILITY_TYPES),
    startDate: z.iso.date("Chọn ngày"),
    endDate: z.iso.date("Chọn ngày"),
    note: z.string().trim().max(100, "Tối đa 100 ký tự"),
  })
  .refine((value) => value.endDate >= value.startDate, { path: ["endDate"], message: "Ngày về phải sau ngày đi" });
export type AvailabilityInput = z.infer<typeof availabilitySchema>;

export const shoppingItemSchema = z.object({
  title: z.string().trim().min(1, "Nhập tên món").max(80, "Tối đa 80 ký tự"),
  qty: z.string().trim().max(30, "Tối đa 30 ký tự"),
});

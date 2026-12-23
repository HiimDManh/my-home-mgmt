import { z } from "zod";
import type { Recurrence } from "@/lib/domain/recurrence";

const title = z.string().trim().min(1, "Nhập tên việc").max(80, "Tối đa 80 ký tự");
const effort = z.number().int().min(1).max(5);
const date = z.iso.date("Chọn ngày");
const memberId = z.uuid().nullable();

export const RECURRENCE_KINDS = ["daily", "weekly", "interval", "monthly"] as const;

export const choreSchema = z
  .object({
    title,
    effort,
    kind: z.enum(RECURRENCE_KINDS),
    days: z.array(z.number().int().min(0).max(6)),
    every: z.number("Nhập số ngày").int().min(2, "Từ 2 ngày").max(90, "Tối đa 90 ngày"),
    day: z.number("Nhập ngày").int().min(1, "Từ 1 đến 31").max(31, "Từ 1 đến 31"),
    startDate: date,
    fixedAssigneeId: memberId,
  })
  .refine((value) => value.kind !== "weekly" || value.days.length > 0, {
    path: ["days"],
    message: "Chọn ít nhất một thứ",
  });
export type ChoreInput = z.infer<typeof choreSchema>;

export function recurrenceOf({ kind, days, every, day }: ChoreInput): Recurrence {
  if (kind === "weekly") return { kind, days };
  if (kind === "interval") return { kind, every };
  if (kind === "monthly") return { kind, day };
  return { kind };
}

export const oneOffSchema = z.object({ title, effort, dueDate: date, assigneeId: memberId });
export type OneOffInput = z.infer<typeof oneOffSchema>;

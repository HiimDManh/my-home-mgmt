import { z } from "zod";
import { BANKS } from "@/lib/domain/banks";
import { MAX_AMOUNT } from "@/lib/domain/money";
import { computeSplit, SPLIT_TYPES } from "@/lib/domain/split";

const amount = z.number().int().min(1, "Nhập số tiền").max(MAX_AMOUNT);
const date = z.iso.date("Chọn ngày");
const category = z.string().trim().min(1, "Chọn danh mục").max(40);

export const expenseSchema = z
  .object({
    amount,
    category,
    note: z.string().trim().max(200, "Tối đa 200 ký tự"),
    payerId: z.uuid().nullable(), // null = quỹ chung
    spentAt: date,
    splitType: z.enum(SPLIT_TYPES),
    parts: z.array(
      z.object({
        memberId: z.uuid(),
        included: z.boolean(),
        weight: z.number("Nhập tỷ lệ").int().min(0).max(1000),
        amount: z.number().int().min(0).max(MAX_AMOUNT),
      }),
    ),
  })
  .superRefine((value, ctx) => {
    if (value.amount < 1) return;
    const result = computeSplit({ type: value.splitType, amount: value.amount, payerId: value.payerId, parts: value.parts });
    if (!result.ok) ctx.addIssue({ code: "custom", path: ["splitType"], message: result.error });
  });
export type ExpenseInput = z.infer<typeof expenseSchema>;

export const splitRuleSchema = z.union([
  z.object({ type: z.literal("ratio"), weights: z.record(z.uuid(), z.number().int().min(0).max(1000)) }),
  z.object({ type: z.literal("equal") }),
]);

export const billSchema = z
  .object({
    title: z.string().trim().min(1, "Nhập tên hoá đơn").max(80, "Tối đa 80 ký tự"),
    category,
    estAmount: z.number().int().min(0).max(MAX_AMOUNT), // 0 = chưa biết
    dueDay: z.number("Nhập ngày").int().min(1, "Từ 1 đến 31").max(31, "Từ 1 đến 31"),
    rotation: z.array(z.uuid()).min(1, "Chọn ít nhất một người đóng"),
    splitRule: splitRuleSchema,
  })
  .refine((value) => value.splitRule.type === "equal" || Object.values(value.splitRule.weights).some((weight) => weight > 0), {
    path: ["splitRule"],
    message: "Nhập tỷ lệ cho ít nhất một người",
  });
export type BillInput = z.infer<typeof billSchema>;

export const payBillSchema = z.object({ amount, spentAt: date, fromFund: z.boolean() });

export const fundEntrySchema = z.object({
  type: z.enum(["contribution", "withdrawal"]),
  memberIds: z.array(z.uuid()).min(1),
  amount,
});

export const bankSchema = z.object({
  bin: z.string().refine((value) => BANKS.some(([bin]) => bin === value), "Chọn ngân hàng"),
  account: z.string().trim().regex(/^[0-9A-Za-z]{4,24}$/, "Số tài khoản gồm 4–24 chữ số hoặc chữ cái"),
  accountName: z.string().trim().max(60, "Tối đa 60 ký tự"),
});

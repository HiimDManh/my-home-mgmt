"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { bankName, vietQrUrl } from "@/lib/domain/banks";
import { todayInVietnam } from "@/lib/domain/dates";
import { computeSplit, partsFromRule, type Share } from "@/lib/domain/split";
import { fail, type ActionResult } from "@/lib/errors";
import {
  bankSchema, billSchema, expenseSchema, fundEntrySchema, payBillSchema, splitRuleSchema, type ExpenseInput,
} from "@/lib/schemas/expense";
import { createClient } from "@/lib/supabase/server";

const DONE = { ok: true, data: undefined } as const;
const INVALID = { ok: false, error: "Thông tin chưa hợp lệ." } as const;
const FUTURE = { ok: false, error: "Ngày chi không được ở tương lai." } as const;
const id = z.uuid();

async function rpc(name: string, args: Record<string, unknown>): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(name, args);
  if (error) return fail(error);
  revalidatePath("/chi-tieu", "layout");
  return DONE;
}

const splitArgs = (shares: Share[]) => ({
  member_ids: shares.map((item) => item.memberId),
  shares: shares.map((item) => item.share),
  weights: shares.map((item) => item.weight),
});

/** Kiểm tra ngày, tính phần chia rồi gọi RPC ghi khoản chi. */
async function writeExpense(name: string, target: Record<string, unknown>, value: ExpenseInput): Promise<ActionResult> {
  if (value.spentAt > todayInVietnam()) return FUTURE;
  const split = computeSplit({ type: value.splitType, amount: value.amount, payerId: value.payerId, parts: value.parts });
  if (!split.ok) return split;
  return rpc(name, {
    ...target,
    payer_id: value.payerId,
    amount_vnd: value.amount,
    category: value.category,
    note: value.note || null,
    spent_at: value.spentAt,
    split_type: value.splitType,
    ...splitArgs(split.shares),
  });
}

export async function saveExpense(expenseId: string | null, input: unknown): Promise<ActionResult> {
  const parsed = expenseSchema.safeParse(input);
  const parsedId = id.nullable().safeParse(expenseId);
  if (!parsed.success || !parsedId.success) return INVALID;
  return writeExpense("save_expense", { expense_id: parsedId.data }, parsed.data);
}

/** Ghi khoản chi cho các món trong danh sách mua sắm và đánh dấu đã mua, cùng một lần. */
export async function saveShoppingExpense(itemIds: string[], input: unknown): Promise<ActionResult> {
  const parsed = expenseSchema.safeParse(input);
  const parsedIds = z.array(id).min(1).safeParse(itemIds);
  if (!parsed.success || !parsedIds.success) return INVALID;
  return writeExpense("save_shopping_expense", { item_ids: parsedIds.data }, parsed.data);
}

export async function deleteExpense(expenseId: string): Promise<ActionResult> {
  const parsed = id.safeParse(expenseId);
  return parsed.success ? rpc("delete_expense", { expense_id: parsed.data }) : INVALID;
}

export async function saveBill(billId: string | null, input: unknown): Promise<ActionResult> {
  const parsed = billSchema.safeParse(input);
  const parsedId = id.nullable().safeParse(billId);
  if (!parsed.success || !parsedId.success) return INVALID;
  const value = parsed.data;
  return rpc("save_bill", {
    bill_id: parsedId.data,
    title: value.title,
    category: value.category,
    est_amount: value.estAmount || null,
    due_day: value.dueDay,
    split_rule: value.splitRule,
    rotation: value.rotation,
  });
}

export async function archiveBill(billId: string): Promise<ActionResult> {
  const parsed = id.safeParse(billId);
  return parsed.success ? rpc("archive_bill", { bill_id: parsed.data }) : INVALID;
}

/** Phần chia tính theo cấu hình của hoá đơn, không lấy từ trình duyệt. */
export async function payBill(cycleId: string, input: unknown): Promise<ActionResult> {
  const parsed = payBillSchema.safeParse(input);
  const parsedId = id.safeParse(cycleId);
  if (!parsed.success || !parsedId.success) return INVALID;
  if (parsed.data.spentAt > todayInVietnam()) return FUTURE;

  const me = await requireMember();
  const supabase = await createClient();
  const [cycle, members] = await Promise.all([
    supabase.from("bill_cycles").select("assignee_id, bills(split_rule)").eq("id", parsedId.data).maybeSingle(),
    supabase.from("members").select("id").eq("active", true).order("created_at"),
  ]);
  const error = cycle.error ?? members.error;
  if (error) return fail(error);
  if (!cycle.data) return fail({ message: "NOT_FOUND" });
  const row = z.object({ assignee_id: id.nullable(), bills: z.object({ split_rule: splitRuleSchema }) }).parse(cycle.data);
  const ids = z.array(z.object({ id })).parse(members.data).map((member) => member.id);

  const { type, parts } = partsFromRule(row.bills.split_rule, ids);
  const payerId = parsed.data.fromFund ? null : (row.assignee_id ?? me.id);
  const split = computeSplit({ type, amount: parsed.data.amount, payerId, parts });
  if (!split.ok) return split;
  return rpc("pay_bill", {
    cycle_id: parsedId.data,
    from_fund: parsed.data.fromFund,
    amount_vnd: parsed.data.amount,
    spent_at: parsed.data.spentAt,
    split_type: type,
    ...splitArgs(split.shares),
  });
}

export async function addFundEntries(input: unknown): Promise<ActionResult> {
  const parsed = fundEntrySchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("fund_entries").insert(
    parsed.data.memberIds.map((memberId) => ({
      household_id: me.households.id,
      member_id: memberId,
      amount_vnd: parsed.data.amount,
      type: parsed.data.type,
    })),
  );
  if (error) return fail(error.code === "42501" ? { message: "FORBIDDEN" } : error);
  revalidatePath("/chi-tieu", "layout");
  return DONE;
}

export async function deleteFundEntry(entryId: string): Promise<ActionResult> {
  const parsed = id.safeParse(entryId);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { data, error } = await supabase.from("fund_entries").delete().eq("id", parsed.data).select("id");
  if (error) return fail(error);
  if (data.length === 0) return fail({ message: "FORBIDDEN" });
  revalidatePath("/chi-tieu", "layout");
  return DONE;
}

export async function recordTransfer(toMember: string, amount: number): Promise<ActionResult> {
  const args = z.object({ to: id, amount: z.number().int().positive() }).safeParse({ to: toMember, amount });
  if (!args.success) return INVALID;
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("settlements").insert({
    household_id: me.households.id,
    from_member: me.id,
    to_member: args.data.to,
    amount_vnd: args.data.amount,
  });
  if (error) return fail(error);
  revalidatePath("/chi-tieu", "layout");
  return DONE;
}

export async function cancelTransfer(settlementId: string): Promise<ActionResult> {
  const parsed = id.safeParse(settlementId);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { data, error } = await supabase.from("settlements").delete().eq("id", parsed.data).select("id");
  if (error) return fail(error);
  revalidatePath("/chi-tieu", "layout");
  return data.length ? DONE : fail({ message: "SETTLEMENT_CONFIRMED" });
}

export async function respondTransfer(settlementId: string, received: boolean): Promise<ActionResult> {
  const args = z.object({ settlement_id: id, received: z.boolean() }).safeParse({ settlement_id: settlementId, received });
  return args.success ? rpc("respond_settlement", args.data) : INVALID;
}

export type PaymentQr = { url: string; bank: string; accountName: string | null } | null;

/** Mã VietQR của người nhận; null nếu họ chưa khai tài khoản. Không trả số tài khoản thành chữ. */
export async function getPaymentQr(toMember: string, amount: number): Promise<ActionResult<PaymentQr>> {
  const args = z.object({ to: id, amount: z.number().int().positive() }).safeParse({ to: toMember, amount });
  if (!args.success) return INVALID;
  const me = await requireMember();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_payment_info", { to_member: args.data.to }).maybeSingle();
  if (error) return fail(error);
  if (!data) return { ok: true, data: null };
  const info = z.object({ bank_bin: z.string(), bank_account: z.string(), bank_account_name: z.string().nullable() }).parse(data);
  const url = vietQrUrl({ bin: info.bank_bin, account: info.bank_account, amount: args.data.amount, note: `${me.display_name} tra tien nha` });
  return { ok: true, data: { url, bank: bankName(info.bank_bin), accountName: info.bank_account_name } };
}

export async function saveBankInfo(input: unknown): Promise<ActionResult> {
  const parsed = bankSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("member_private").upsert({
    member_id: me.id,
    household_id: me.households.id,
    bank_bin: parsed.data.bin,
    bank_account: parsed.data.account,
    bank_account_name: parsed.data.accountName || null,
  });
  if (error) return fail(error);
  revalidatePath("/nha/ho-so");
  return DONE;
}

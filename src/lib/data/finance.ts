import "server-only";
import { cache } from "react";
import { z } from "zod";
import { can, requireMember } from "@/lib/auth";
import type { Transfer } from "@/lib/domain/ledger";
import { splitRuleSchema } from "@/lib/schemas/expense";
import { createClient } from "@/lib/supabase/server";

type Result = { data: unknown; error: { message: string } | null };
function parse<T extends z.ZodType>(schema: T, { data, error }: Result): z.output<T> {
  if (error) throw new Error(error.message);
  return schema.parse(data);
}

const memberSchema = z.object({ id: z.uuid(), display_name: z.string(), active: z.boolean() });
export type FinanceMember = z.infer<typeof memberSchema>;

const rulesSchema = z.object({
  categories: z.array(z.string()).min(1).catch(["Khác"]),
  default_split: z.enum(["equal", "ratio", "exact"]).catch("equal"),
  fund_monthly_vnd: z.number().int().min(0).catch(0),
});

/** Những gì mọi màn chi tiêu đều cần: thành viên, quyền, quy tắc của nhà. */
export const getFinanceContext = cache(async () => {
  const me = await requireMember();
  const supabase = await createClient();
  const [members, config, expenses, fund, bills] = await Promise.all([
    supabase.from("members").select("id, display_name, active").order("created_at"),
    supabase.from("household_config").select("value").eq("key", "expense_rules").maybeSingle(),
    can("expenses.manage"),
    can("fund.manage"),
    can("bills.manage"),
  ]);
  if (config.error) throw new Error(config.error.message);
  return {
    meId: me.id,
    members: parse(z.array(memberSchema), members),
    rules: rulesSchema.parse(config.data?.value ?? {}),
    can: { expenses, fund, bills },
  };
});
export type FinanceContext = Awaited<ReturnType<typeof getFinanceContext>>;

const expenseSchema = z.object({
  id: z.uuid(),
  payer_id: z.uuid().nullable(),
  amount_vnd: z.number(),
  category: z.string(),
  note: z.string().nullable(),
  spent_at: z.string(),
  source: z.enum(["manual", "bill", "shopping", "fund"]),
  split_type: z.enum(["equal", "ratio", "exact"]),
  created_by: z.uuid(),
  created_at: z.string(),
  expense_splits: z.array(z.object({ member_id: z.uuid(), share_vnd: z.number(), weight: z.number().nullable() })),
});
export type Expense = z.infer<typeof expenseSchema>;

export async function getExpenses({ from, to }: { from: string; to: string }): Promise<Expense[]> {
  const supabase = await createClient();
  return parse(
    z.array(expenseSchema),
    await supabase
      .from("expenses")
      .select("id, payer_id, amount_vnd, category, note, spent_at, source, split_type, created_by, created_at, expense_splits(member_id, share_vnd, weight)")
      .gte("spent_at", from)
      .lte("spent_at", to)
      .order("spent_at", { ascending: false })
      .order("created_at", { ascending: false }),
  );
}

const ledgerSchema = z.array(
  z.object({
    member_id: z.uuid(),
    paid: z.number(),
    owed: z.number(),
    contributed: z.number(),
    sent: z.number(),
    received: z.number(),
    fund_spent: z.number(),
  }),
);
export async function getLedger() {
  const supabase = await createClient();
  return parse(ledgerSchema, await supabase.rpc("get_ledger"));
}

const settlementSchema = z.object({ id: z.uuid(), from_member: z.uuid(), to_member: z.uuid(), amount_vnd: z.number() });
export type PendingSettlement = Transfer & { id: string };

export async function getPendingSettlements(): Promise<PendingSettlement[]> {
  const supabase = await createClient();
  const rows = parse(
    z.array(settlementSchema),
    await supabase.from("settlements").select("id, from_member, to_member, amount_vnd").is("confirmed_at", null).order("settled_at"),
  );
  return rows.map((row) => ({ id: row.id, from: row.from_member, to: row.to_member, amount: row.amount_vnd }));
}

const cycleSchema = z.object({
  id: z.uuid(),
  period: z.string(),
  due_date: z.string(),
  amount_vnd: z.number().nullable(),
  assignee_id: z.uuid().nullable(),
  paid_at: z.string().nullable(),
  bills: z.object({ title: z.string(), est_amount: z.number().nullable() }),
});
export type BillCycle = z.infer<typeof cycleSchema>;

/** Kỳ hoá đơn có hạn trong khoảng, kèm mọi kỳ chưa đóng trước đó. */
export async function getBillCycles({ from, to }: { from: string; to: string }): Promise<BillCycle[]> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ensure_bill_cycles");
  if (error) console.error(error); // vẫn hiện các kỳ đang có
  return parse(
    z.array(cycleSchema),
    await supabase
      .from("bill_cycles")
      .select("id, period, due_date, amount_vnd, assignee_id, paid_at, bills(title, est_amount)")
      .lte("due_date", to)
      .or(`paid_at.is.null,due_date.gte.${from}`)
      .order("due_date"),
  );
}

const billSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  category: z.string(),
  est_amount: z.number().nullable(),
  due_day: z.number(),
  split_rule: splitRuleSchema.catch({ type: "equal" }),
  rotation: z.array(z.uuid()),
});
export type Bill = z.infer<typeof billSchema>;

export async function getBills(): Promise<Bill[]> {
  const supabase = await createClient();
  return parse(
    z.array(billSchema),
    await supabase.from("bills").select("id, title, category, est_amount, due_day, split_rule, rotation").eq("active", true).order("due_day"),
  );
}

const fundEntrySchema = z.object({
  id: z.uuid(),
  member_id: z.uuid(),
  amount_vnd: z.number(),
  type: z.enum(["contribution", "withdrawal"]),
  created_at: z.string(),
});
export async function getFundEntries() {
  const supabase = await createClient();
  return parse(
    z.array(fundEntrySchema),
    await supabase.from("fund_entries").select("id, member_id, amount_vnd, type, created_at").order("created_at", { ascending: false }).limit(50),
  );
}

import "server-only";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { monthOf, monthRange, type DateString } from "@/lib/domain/dates";
import { weekRange, type Range } from "@/lib/domain/board-range";
import { createClient } from "@/lib/supabase/server";

const doneSchema = z.object({ id: z.uuid(), title: z.string(), effort: z.number(), due_date: z.string() });
export type DoneTask = z.infer<typeof doneSchema>;
const pointsSchema = z.array(z.object({ points: z.number(), done: z.number() })).length(1);

/** Điểm tuần, điểm tháng và các việc đã xong gần đây của người đang đăng nhập. */
export async function getMyChoreStats(today: DateString) {
  const me = await requireMember();
  const supabase = await createClient();
  const points = async ({ from, to }: Range) => {
    const { data, error } = await supabase.rpc("my_points", { start_date: from, end_date: to });
    if (error) throw new Error(error.message);
    return pointsSchema.parse(data)[0];
  };
  const [week, month, history] = await Promise.all([
    points(weekRange(today)),
    points(monthRange(monthOf(today))),
    supabase
      .from("chore_instances")
      .select("id, title, effort, due_date")
      .eq("completed_by", me.id)
      .eq("status", "done")
      .order("due_date", { ascending: false })
      .limit(30),
  ]);
  if (history.error) throw new Error(history.error.message);
  return { week, month, history: z.array(doneSchema).parse(history.data) };
}

export async function getMyProfile() {
  const me = await requireMember();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("member_private")
    .select("phone, bank_bin, bank_account, bank_account_name")
    .eq("member_id", me.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const text = z.string().nullish().transform((value) => value ?? "");
  const row = z.object({ phone: text, bank_bin: text, bank_account: text, bank_account_name: text }).parse(data ?? {});
  return {
    name: me.display_name,
    phone: row.phone,
    bank: { bin: row.bank_bin, account: row.bank_account, accountName: row.bank_account_name },
  };
}

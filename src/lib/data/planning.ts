import "server-only";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { AVAILABILITY_TYPES } from "@/lib/domain/availability";
import { addDays, type DateString } from "@/lib/domain/dates";
import { createClient } from "@/lib/supabase/server";

const id = z.uuid();
const memberSchema = z.object({ id, display_name: z.string() });
const availabilitySchema = z.object({
  id,
  member_id: id,
  start_date: z.string(),
  end_date: z.string(),
  type: z.enum(AVAILABILITY_TYPES),
  note: z.string().nullable(),
});
export type Availability = z.infer<typeof availabilitySchema>;
export type PlanningMember = z.infer<typeof memberSchema>;

const planSchema = z.object({
  id,
  start_date: z.string(),
  end_date: z.string(),
  approve_by: z.string().nullable(),
  assignment_items: z.array(
    z.object({
      instance_id: id,
      member_id: id.nullable(),
      reason: z.string(),
      chore_instances: z.object({ title: z.string(), effort: z.number(), due_date: z.string(), assignee_id: id.nullable(), status: z.string() }),
    }),
  ),
});
export type DraftPlan = Omit<z.infer<typeof planSchema>, "assignment_items"> & {
  items: { id: string; memberId: string | null; reason: string; title: string; effort: number; dueDate: DateString }[];
  /** Điểm và số việc đã có người trong khoảng ngày này. */
  assigned: Record<string, { points: number; count: number }>;
};

export async function getDraftPlans(): Promise<{ plans: DraftPlan[]; members: PlanningMember[]; availability: Availability[] }> {
  const supabase = await createClient();
  const [plans, members] = await Promise.all([
    supabase
      .from("assignment_plans")
      .select("id, start_date, end_date, approve_by, assignment_items(instance_id, member_id, reason, chore_instances(title, effort, due_date, assignee_id, status))")
      .eq("status", "draft")
      .order("start_date"),
    supabase.from("members").select("id, display_name").eq("active", true).order("created_at"),
  ]);
  const error = plans.error ?? members.error;
  if (error) throw new Error(error.message);
  const list = z.array(planSchema).parse(plans.data);
  const people = z.array(memberSchema).parse(members.data);
  if (list.length === 0) return { plans: [], members: people, availability: [] };

  const from = list[0].start_date;
  const to = list.map((plan) => plan.end_date).sort().at(-1)!;
  const [tasks, availability] = await Promise.all([
    supabase.from("chore_instances").select("assignee_id, effort, due_date, status").gte("due_date", from).lte("due_date", to),
    supabase.from("availability").select("id, member_id, start_date, end_date, type, note").gte("end_date", from).lte("start_date", to),
  ]);
  const detailError = tasks.error ?? availability.error;
  if (detailError) throw new Error(detailError.message);
  const taken = z
    .array(z.object({ assignee_id: id.nullable(), effort: z.number(), due_date: z.string(), status: z.string() }))
    .parse(tasks.data)
    .filter((task) => task.assignee_id !== null && task.status !== "skipped");

  return {
    members: people,
    availability: z.array(availabilitySchema).parse(availability.data),
    plans: list.map(({ assignment_items, ...plan }) => ({
      ...plan,
      assigned: taken
        .filter((task) => task.due_date >= plan.start_date && task.due_date <= plan.end_date)
        .reduce<DraftPlan["assigned"]>((sum, task) => {
          const { points, count } = sum[task.assignee_id!] ?? { points: 0, count: 0 };
          return { ...sum, [task.assignee_id!]: { points: points + task.effort, count: count + 1 } };
        }, {}),
      items: assignment_items
        // Có người tự nhận trong lúc chờ duyệt thì không còn trong bản nháp.
        .filter((item) => item.chore_instances.assignee_id === null && item.chore_instances.status === "pending")
        .map((item) => ({
          id: item.instance_id,
          memberId: item.member_id,
          reason: item.reason,
          title: item.chore_instances.title,
          effort: item.chore_instances.effort,
          dueDate: item.chore_instances.due_date,
        }))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.effort - a.effort || a.title.localeCompare(b.title, "vi")),
    })),
  };
}

export async function hasDraftPlan(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("assignment_plans").select("id").eq("status", "draft").limit(1);
  if (error) throw new Error(error.message);
  return data.length > 0;
}

export async function getPersonalPlanning(today: DateString) {
  const me = await requireMember();
  const supabase = await createClient();
  const [members, availability, chores, preferences] = await Promise.all([
    supabase.from("members").select("id, display_name").eq("active", true).order("created_at"),
    supabase.from("availability").select("id, member_id, start_date, end_date, type, note").gte("end_date", today).order("start_date"),
    supabase.from("chores").select("id, title").eq("active", true).order("title"),
    supabase.from("chore_preferences").select("chore_id, value").eq("member_id", me.id),
  ]);
  const error = members.error ?? availability.error ?? chores.error ?? preferences.error;
  if (error) throw new Error(error.message);
  return {
    members: z.array(memberSchema).parse(members.data),
    availability: z.array(availabilitySchema).parse(availability.data),
    chores: z.array(z.object({ id, title: z.string() })).parse(chores.data),
    preferences: Object.fromEntries(
      z.array(z.object({ chore_id: id, value: z.number() })).parse(preferences.data).map((row) => [row.chore_id, row.value]),
    ),
  };
}

const shoppingSchema = z.object({
  id,
  title: z.string(),
  qty: z.string().nullable(),
  added_by: id,
  bought_by: id.nullable(),
  bought_at: z.string().nullable(),
  expense_id: id.nullable(),
});
export type ShoppingItem = z.infer<typeof shoppingSchema>;
const RECENT_DAYS = 7;
const COLUMNS = "id, title, qty, added_by, bought_by, bought_at, expense_id";

export async function getShopping(today: DateString): Promise<{ open: ShoppingItem[]; bought: ShoppingItem[] }> {
  const supabase = await createClient();
  const [open, bought] = await Promise.all([
    supabase.from("shopping_items").select(COLUMNS).is("bought_at", null).order("created_at"),
    supabase.from("shopping_items").select(COLUMNS).gte("bought_at", addDays(today, -RECENT_DAYS)).order("bought_at", { ascending: false }),
  ]);
  const error = open.error ?? bought.error;
  if (error) throw new Error(error.message);
  return { open: z.array(shoppingSchema).parse(open.data), bought: z.array(shoppingSchema).parse(bought.data) };
}

export async function countOpenShopping(): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("shopping_items").select("id").is("bought_at", null);
  if (error) throw new Error(error.message);
  return data.length;
}

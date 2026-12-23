import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { DateString } from "@/lib/domain/dates";

const taskSchema = z.object({
  id: z.uuid(),
  chore_id: z.uuid().nullable(),
  title: z.string(),
  effort: z.number(),
  due_date: z.string(),
  assignee_id: z.uuid().nullable(),
  status: z.enum(["pending", "done", "skipped", "overdue"]),
  created_by: z.uuid().nullable(),
  reason: z.string().nullable(),
});
const memberSchema = z.object({ id: z.uuid(), display_name: z.string(), active: z.boolean() });
const swapSchema = z.object({
  id: z.uuid(),
  instance_id: z.uuid(),
  from_member: z.uuid(),
  to_member: z.uuid(),
  status: z.enum(["pending", "awaiting"]), // awaiting = đã nhận lời, chờ người quản lý lịch duyệt
  chore_instances: z.object({ title: z.string(), effort: z.number(), due_date: z.string() }),
});
const boardSchema = z.object({
  members: z.array(memberSchema),
  tasks: z.array(taskSchema),
  swaps: z.array(swapSchema),
});

export type Task = z.infer<typeof taskSchema>;
export type BoardMember = z.infer<typeof memberSchema>;
export type Swap = z.infer<typeof swapSchema>;
export type Board = z.infer<typeof boardSchema>;

/** Dùng chung cho lần tải đầu trên server và các lần làm mới trên trình duyệt. */
export async function fetchBoard(supabase: SupabaseClient, from: DateString, to: DateString): Promise<Board> {
  const [members, tasks, swaps] = await Promise.all([
    supabase.from("members").select("id, display_name, active").order("created_at"),
    supabase
      .from("chore_instances")
      .select("id, chore_id, title, effort, due_date, assignee_id, status, created_by, reason")
      .gte("due_date", from)
      .lte("due_date", to)
      .neq("status", "skipped")
      .order("due_date")
      .order("effort", { ascending: false })
      .order("title"),
    supabase
      .from("swap_requests")
      .select("id, instance_id, from_member, to_member, status, chore_instances(title, effort, due_date)")
      .in("status", ["pending", "awaiting"])
      .order("created_at"),
  ]);
  const error = members.error ?? tasks.error ?? swaps.error;
  if (error) throw new Error(error.message);
  return boardSchema.parse({ members: members.data, tasks: tasks.data, swaps: swaps.data });
}

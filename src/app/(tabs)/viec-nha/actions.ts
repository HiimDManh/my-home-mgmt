"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { todayInVietnam } from "@/lib/domain/dates";
import { toRRule, upcoming } from "@/lib/domain/recurrence";
import { fail, type ActionResult } from "@/lib/errors";
import { choreSchema, oneOffSchema, recurrenceOf } from "@/lib/schemas/chore";
import { createClient } from "@/lib/supabase/server";

const DONE = { ok: true, data: undefined } as const;
const INVALID = { ok: false, error: "Thông tin chưa hợp lệ." } as const;
const FORBIDDEN = { message: "FORBIDDEN" };
const id = z.uuid();

async function rpc(name: string, args: Record<string, unknown>): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(name, args);
  return error ? fail(error) : DONE;
}

export async function setDone(taskId: string, done: boolean): Promise<ActionResult> {
  const args = z.object({ instance_id: id, done: z.boolean() }).safeParse({ instance_id: taskId, done });
  return args.success ? rpc("set_chore_done", args.data) : INVALID;
}

export async function claimTask(taskId: string): Promise<ActionResult> {
  const args = z.object({ instance_id: id }).safeParse({ instance_id: taskId });
  return args.success ? rpc("claim_chore", args.data) : INVALID;
}

export async function respondSwap(swapId: string, response: "accepted" | "declined" | "cancelled"): Promise<ActionResult> {
  const args = z
    .object({ swap_id: id, response: z.enum(["accepted", "declined", "cancelled"]) })
    .safeParse({ swap_id: swapId, response });
  return args.success ? rpc("respond_swap", args.data) : INVALID;
}

/** Duyệt hoặc từ chối lời nhờ đã được nhận, khi nhà bật duyệt đổi việc. */
export async function decideSwap(swapId: string, approve: boolean): Promise<ActionResult> {
  const args = z.object({ swap_id: id, approve: z.boolean() }).safeParse({ swap_id: swapId, approve });
  return args.success ? rpc("decide_swap", args.data) : INVALID;
}

export async function requestSwap(taskId: string, toMember: string): Promise<ActionResult> {
  const args = z.object({ instance_id: id, to_member: id }).safeParse({ instance_id: taskId, to_member: toMember });
  if (!args.success) return INVALID;
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("swap_requests")
    .insert({ ...args.data, household_id: me.households.id, from_member: me.id });
  if (error?.code === "23505") return { ok: false, error: "Việc này đang chờ người khác trả lời." };
  if (error?.code === "42501") return fail({ message: "NOT_YOUR_CHORE" });
  return error ? fail(error) : DONE;
}

/** RLS chỉ cho người có schedule.manage cập nhật trực tiếp; không có quyền thì không dòng nào đổi. */
export async function assignTask(taskId: string, memberId: string | null): Promise<ActionResult> {
  const args = z.object({ taskId: id, memberId: id.nullable() }).safeParse({ taskId, memberId });
  return args.success ? updateOpenTask(args.data.taskId, { assignee_id: args.data.memberId, reason: null }) : INVALID;
}

/** Bỏ một lần của việc lặp lại; khôi phục bằng Hoàn tác trong Nhật ký. */
export async function skipTask(taskId: string): Promise<ActionResult> {
  const parsed = id.safeParse(taskId);
  return parsed.success ? updateOpenTask(parsed.data, { status: "skipped" }) : INVALID;
}

async function updateOpenTask(taskId: string, change: Record<string, unknown>): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chore_instances")
    .update(change)
    .eq("id", taskId)
    .in("status", ["pending", "overdue"])
    .select("id");
  if (error) return fail(error);
  return data.length ? DONE : fail(FORBIDDEN);
}

export async function addOneOff(input: unknown): Promise<ActionResult> {
  const parsed = oneOffSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  if (parsed.data.dueDate < todayInVietnam()) return { ok: false, error: "Hạn chót phải từ hôm nay trở đi." };
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("chore_instances").insert({
    household_id: me.households.id,
    title: parsed.data.title,
    effort: parsed.data.effort,
    due_date: parsed.data.dueDate,
    assignee_id: parsed.data.assigneeId,
    created_by: me.id,
  });
  if (error?.code === "42501") return fail(FORBIDDEN);
  return error ? fail(error) : DONE;
}

export async function deleteOneOff(taskId: string): Promise<ActionResult> {
  const parsed = id.safeParse(taskId);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chore_instances")
    .delete()
    .eq("id", parsed.data)
    .is("chore_id", null)
    .neq("status", "done")
    .select("id");
  if (error) return fail(error);
  return data.length ? DONE : fail(FORBIDDEN);
}

export async function saveChore(choreId: string | null, input: unknown): Promise<ActionResult> {
  const parsed = choreSchema.safeParse(input);
  const parsedId = id.nullable().safeParse(choreId);
  if (!parsed.success || !parsedId.success) return INVALID;
  const rrule = toRRule(recurrenceOf(parsed.data));
  const result = await rpc("save_chore", {
    chore_id: parsedId.data,
    title: parsed.data.title,
    effort: parsed.data.effort,
    rrule,
    start_date: parsed.data.startDate,
    fixed_assignee_id: parsed.data.fixedAssigneeId,
    due_dates: upcoming(rrule, parsed.data.startDate, todayInVietnam()),
  });
  if (result.ok) revalidatePath("/viec-nha/lap-lai");
  return result;
}

export async function archiveChore(choreId: string): Promise<ActionResult> {
  const args = z.object({ chore_id: id }).safeParse({ chore_id: choreId });
  if (!args.success) return INVALID;
  const result = await rpc("archive_chore", args.data);
  if (result.ok) revalidatePath("/viec-nha/lap-lai");
  return result;
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { todayInVietnam } from "@/lib/domain/dates";
import { fail, type ActionResult } from "@/lib/errors";
import { availabilitySchema } from "@/lib/schemas/planning";
import { createClient } from "@/lib/supabase/server";

const PATH = "/nha/lich-rieng";
const DONE = { ok: true, data: undefined } as const;
const INVALID = { ok: false, error: "Thông tin chưa hợp lệ." } as const;
const id = z.uuid();
const taskSchema = z.array(z.object({ id, title: z.string(), due_date: z.string() }));
export type Conflict = z.infer<typeof taskSchema>[number];

/** Lưu lịch vắng, trả về các việc đã giao rơi vào những ngày đó. */
export async function addAvailability(input: unknown): Promise<ActionResult<Conflict[]>> {
  const parsed = availabilitySchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const { memberId, type, startDate, endDate, note } = parsed.data;
  const today = todayInVietnam();
  if (endDate < today) return { ok: false, error: "Những ngày này đã qua." };
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("availability").insert({
    household_id: me.households.id,
    member_id: memberId,
    type,
    start_date: startDate,
    end_date: endDate,
    note: note || null,
  });
  if (error) return fail(error.code === "42501" ? { message: "FORBIDDEN" } : error);
  revalidatePath(PATH);

  const tasks = await supabase
    .from("chore_instances")
    .select("id, title, due_date")
    .eq("assignee_id", memberId)
    .eq("status", "pending")
    .gte("due_date", startDate > today ? startDate : today)
    .lte("due_date", endDate)
    .order("due_date");
  if (tasks.error) return fail(tasks.error);
  return { ok: true, data: taskSchema.parse(tasks.data) };
}

export async function deleteAvailability(availabilityId: string): Promise<ActionResult> {
  const parsed = id.safeParse(availabilityId);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { data, error } = await supabase.from("availability").delete().eq("id", parsed.data).select("id");
  if (error) return fail(error);
  revalidatePath(PATH);
  return data.length ? DONE : fail({ message: "FORBIDDEN" });
}

export async function releaseChores(instanceIds: string[]): Promise<ActionResult> {
  const parsed = z.array(id).min(1).safeParse(instanceIds);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { error } = await supabase.rpc("release_chores", { instance_ids: parsed.data });
  return error ? fail(error) : DONE;
}

/** -1 thích, 2 không thích, null bình thường. */
export async function setPreference(choreId: string, value: number | null): Promise<ActionResult> {
  const parsed = z.object({ choreId: id, value: z.union([z.literal(-1), z.literal(2), z.null()]) }).safeParse({ choreId, value });
  if (!parsed.success) return INVALID;
  const me = await requireMember();
  const supabase = await createClient();
  const { error } =
    parsed.data.value === null
      ? await supabase.from("chore_preferences").delete().eq("member_id", me.id).eq("chore_id", parsed.data.choreId)
      : await supabase.from("chore_preferences").upsert(
          { household_id: me.households.id, member_id: me.id, chore_id: parsed.data.choreId, value: parsed.data.value },
          { onConflict: "member_id,chore_id" },
        );
  if (error) return fail(error);
  revalidatePath(PATH);
  return DONE;
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { planAssignments } from "../domain/assignment.ts";
import { occurrences } from "../domain/recurrence.ts";

/** Dùng chung cho Server Action và Edge Function `assign` (Deno): import tương đối, có đuôi .ts. */

const id = z.uuid();
const period = { start_date: z.string(), end_date: z.string() };
const inputSchema = z.object({
  cycle_start: z.string(),
  cycle_end: z.string(),
  from: z.string(),
  weights: z.object({
    balance: z.number().catch(0.5),
    repeat: z.number().catch(2),
    like: z.number().catch(-1),
    dislike: z.number().catch(2),
  }),
  members: z.array(z.object({ id, name: z.string(), since: z.string() })),
  chores: z.array(z.object({ id, rrule: z.string(), start_date: z.string() })),
  tasks: z.array(
    z.object({
      id,
      chore_id: id.nullable(),
      title: z.string(),
      effort: z.number(),
      due_date: z.string(),
      assignee_id: id.nullable(),
      open: z.boolean(),
      skipped: z.boolean(),
    }),
  ),
  history: z.array(z.object({ member_id: id, chore_id: id.nullable(), due_date: z.string(), points: z.number() })),
  busy: z.array(z.object({ member_id: id, ...period })),
  pauses: z.array(z.object(period)),
  preferences: z.array(z.object({ member_id: id, chore_id: id, value: z.number() })),
});

type Client = Pick<SupabaseClient, "rpc">;
type RpcError = { message: string };

async function load(client: Client, householdId: string, day: string) {
  const { data, error } = await client.rpc("get_assignment_input", { household_id: householdId, day });
  if (error) throw error;
  return inputSchema.parse(data);
}

/** Ngày đầu của chu kỳ ngay sau chu kỳ chứa `day`. */
export async function nextCycleDay(client: Client, householdId: string, day: string): Promise<string> {
  const { cycle_end } = await load(client, householdId, day);
  return new Date(Date.parse(cycle_end) + 86_400_000).toISOString().slice(0, 10);
}

/** Sinh đủ lịch cho chu kỳ chứa `day`, chia việc còn trống rồi lưu bản nháp. Trả về null nếu không còn việc trống. */
export async function createDraft(client: Client, householdId: string, day: string, weekly: boolean): Promise<string | null> {
  let input = await load(client, householdId, day);
  const have = new Set(input.tasks.map((task) => `${task.chore_id} ${task.due_date}`));
  const missing = input.chores.flatMap((chore) =>
    occurrences(chore.rrule, chore.start_date, input.from, input.cycle_end)
      .filter((date) => !have.has(`${chore.id} ${date}`))
      .map((date) => ({ id: chore.id, date })),
  );
  if (missing.length > 0) {
    const { error } = await client.rpc("fill_cycle", {
      household_id: householdId,
      chore_ids: missing.map((item) => item.id),
      due_dates: missing.map((item) => item.date),
    });
    if (error) throw error;
    input = await load(client, householdId, day);
  }

  const { data, error } = await client.rpc("save_assignment_plan", {
    household_id: householdId,
    start_date: input.from,
    end_date: input.cycle_end,
    weekly,
    items: planAssignments(input),
  });
  if (error) throw error;
  return id.nullable().parse(data);
}

export const isRpcError = (error: unknown): error is RpcError =>
  typeof error === "object" && error !== null && "message" in error && typeof error.message === "string";

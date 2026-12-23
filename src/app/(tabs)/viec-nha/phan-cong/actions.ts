"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { createDraft, isRpcError, nextCycleDay } from "@/lib/data/planner";
import { todayInVietnam } from "@/lib/domain/dates";
import { fail, type ActionResult } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

const INVALID = { ok: false, error: "Thông tin chưa hợp lệ." } as const;
const id = z.uuid();

export async function suggestPlan(cycle: "this" | "next"): Promise<ActionResult> {
  const me = await requireMember();
  const supabase = await createClient();
  const today = todayInVietnam();
  try {
    const day = cycle === "next" ? await nextCycleDay(supabase, me.households.id, today) : today;
    const plan = await createDraft(supabase, me.households.id, day, false);
    if (plan === null) return { ok: false, error: "Không còn việc trống nào để chia." };
  } catch (error) {
    if (isRpcError(error)) return fail(error);
    throw error;
  }
  revalidatePath("/viec-nha", "layout");
  return { ok: true, data: undefined };
}

async function rpc(name: string, args: Record<string, unknown>): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(name, args);
  if (error) return fail(error);
  revalidatePath("/viec-nha", "layout");
  return { ok: true, data: undefined };
}

export async function setPlanMember(planId: string, instanceId: string, memberId: string | null): Promise<ActionResult> {
  const args = z
    .object({ plan_id: id, instance_id: id, member_id: id.nullable() })
    .safeParse({ plan_id: planId, instance_id: instanceId, member_id: memberId });
  return args.success ? rpc("set_plan_member", args.data) : INVALID;
}

export async function approvePlan(planId: string): Promise<ActionResult> {
  const args = z.object({ plan_id: id }).safeParse({ plan_id: planId });
  return args.success ? rpc("approve_plan", args.data) : INVALID;
}

export async function discardPlan(planId: string): Promise<ActionResult> {
  const args = z.object({ plan_id: id }).safeParse({ plan_id: planId });
  return args.success ? rpc("discard_plan", args.data) : INVALID;
}

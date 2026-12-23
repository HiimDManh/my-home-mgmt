"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { fail, type ActionResult } from "@/lib/errors";
import { mutedTypesSchema, subscriptionSchema } from "@/lib/schemas/notification";
import { createClient } from "@/lib/supabase/server";

const PATH = "/nha/thong-bao";
const INVALID = { ok: false, error: "Dữ liệu chưa đúng, tải lại trang rồi thử lại." } as const;

export async function saveSubscription(input: unknown): Promise<ActionResult> {
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const { endpoint, keys } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_push_subscription", { endpoint, ...keys });
  if (error) return fail(error);
  revalidatePath(PATH);
  return { ok: true, data: undefined };
}

export async function removeSubscription(endpoint: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", String(endpoint));
  if (error) return fail(error);
  revalidatePath(PATH);
  return { ok: true, data: undefined };
}

export async function saveMutedTypes(input: unknown): Promise<ActionResult> {
  const parsed = mutedTypesSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notification_settings")
    .upsert({ member_id: me.id, household_id: me.households.id, muted_types: parsed.data }, { onConflict: "member_id" });
  if (error) return fail(error);
  revalidatePath(PATH);
  return { ok: true, data: undefined };
}

export async function sendTest(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_test_notification");
  return error ? fail(error) : { ok: true, data: undefined };
}

export async function markAllRead(): Promise<ActionResult> {
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("member_id", me.id)
    .is("read_at", null);
  if (error) return fail(error);
  revalidatePath("/");
  return { ok: true, data: undefined };
}

import "server-only";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { mutedTypesSchema } from "@/lib/schemas/notification";
import { createClient } from "@/lib/supabase/server";

const itemSchema = z.object({
  id: z.uuid(),
  payload: z.object({ title: z.string(), body: z.string(), url: z.string() }),
  created_at: z.string(),
  read_at: z.string().nullable(),
});
export type NotificationItem = z.infer<typeof itemSchema>;

const quietSchema = z.object({ from: z.string(), to: z.string() }).nullable().catch(null);
const scheduleSchema = z.object({
  morning_digest_at: z.string().catch("07:00"),
  chore_reminder_at: z.string().catch("20:00"),
});

export async function getNotificationPage() {
  const me = await requireMember();
  const supabase = await createClient();
  const [items, settings, devices, config, key] = await Promise.all([
    supabase.from("notifications").select("id, payload, created_at, read_at").order("created_at", { ascending: false }).limit(30),
    supabase.from("notification_settings").select("muted_types").eq("member_id", me.id).maybeSingle(),
    supabase.from("push_subscriptions").select("endpoint").eq("member_id", me.id),
    supabase.from("household_config").select("key, value").in("key", ["quiet_hours", "schedule"]),
    supabase.rpc("get_vapid_public_key"),
  ]);
  const error = items.error ?? settings.error ?? devices.error ?? config.error ?? key.error;
  if (error) throw new Error(error.message);
  const values = Object.fromEntries((config.data ?? []).map((row) => [row.key, row.value]));
  return {
    items: z.array(itemSchema).parse(items.data),
    muted: mutedTypesSchema.parse(settings.data?.muted_types ?? []),
    endpoints: z.array(z.object({ endpoint: z.string() })).parse(devices.data).map((device) => device.endpoint),
    quiet: quietSchema.parse(values.quiet_hours ?? null),
    schedule: scheduleSchema.parse(values.schedule ?? {}),
    vapidKey: z.string().nullable().parse(key.data),
  };
}

export async function hasUnreadNotifications(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("notifications").select("id").is("read_at", null).limit(1);
  if (error) throw new Error(error.message);
  return data.length > 0;
}

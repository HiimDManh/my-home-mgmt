"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { fail, type ActionResult } from "@/lib/errors";
import { profileSchema } from "@/lib/schemas/admin";
import { createClient } from "@/lib/supabase/server";

export async function saveProfile(input: unknown): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Thông tin chưa hợp lệ." };
  const me = await requireMember();
  const supabase = await createClient();
  const [name, phone] = await Promise.all([
    supabase.from("members").update({ display_name: parsed.data.displayName }).eq("id", me.id),
    supabase.from("member_private").upsert({ member_id: me.id, household_id: me.households.id, phone: parsed.data.phone || null }),
  ]);
  const error = name.error ?? phone.error;
  if (error) return fail(error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

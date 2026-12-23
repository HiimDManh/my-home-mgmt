"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { fail, type ActionResult } from "@/lib/errors";
import { acceptInviteSchema, createHouseholdSchema, inviteRoleSchema } from "@/lib/schemas/household";
import { createClient } from "@/lib/supabase/server";

const INVALID = { ok: false, error: "Thông tin chưa hợp lệ." } as const;

export async function createHousehold(input: unknown): Promise<ActionResult> {
  const parsed = createHouseholdSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_household", {
    household_name: parsed.data.householdName,
    display_name: parsed.data.displayName,
  });
  if (error) return fail(error);
  redirect("/nha");
}

export async function acceptInvite(token: string, input: unknown): Promise<ActionResult> {
  const parsed = acceptInviteSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invite", {
    token: String(token),
    display_name: parsed.data.displayName,
  });
  if (error) return fail(error);
  redirect("/");
}

/** Quyền members.manage được kiểm tra trong hàm SQL create_invite. */
export async function createInvite(role: unknown): Promise<ActionResult<string>> {
  const parsed = inviteRoleSchema.safeParse(role);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_invite", { invite_role: parsed.data });
  if (error) return fail(error);
  revalidatePath("/nha", "layout");
  return { ok: true, data: `${env.siteUrl}/moi/${data}` };
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { fail, type ActionResult } from "@/lib/errors";
import { shoppingItemSchema } from "@/lib/schemas/planning";
import { createClient } from "@/lib/supabase/server";

const DONE = { ok: true, data: undefined } as const;
const INVALID = { ok: false, error: "Thông tin chưa hợp lệ." } as const;
const id = z.uuid();
const done = () => {
  revalidatePath("/chi-tieu", "layout");
  return DONE;
};

export async function addItem(input: unknown): Promise<ActionResult> {
  const parsed = shoppingItemSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("shopping_items")
    .insert({ household_id: me.households.id, title: parsed.data.title, qty: parsed.data.qty || null, added_by: me.id });
  return error ? fail(error) : done();
}

/** RLS chỉ cho người thêm hoặc người quản lý chi tiêu xoá. */
export async function deleteItem(itemId: string): Promise<ActionResult> {
  const parsed = id.safeParse(itemId);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { data, error } = await supabase.from("shopping_items").delete().eq("id", parsed.data).select("id");
  if (error) return fail(error);
  return data.length ? done() : fail({ message: "FORBIDDEN" });
}

export async function markBought(itemIds: string[]): Promise<ActionResult> {
  const parsed = z.array(id).min(1).safeParse(itemIds);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_items_bought", { item_ids: parsed.data });
  return error ? fail(error) : done();
}

export async function unmarkBought(itemId: string): Promise<ActionResult> {
  const parsed = id.safeParse(itemId);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { error } = await supabase.rpc("unmark_item_bought", { item_id: parsed.data });
  return error ? fail(error) : done();
}

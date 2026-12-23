"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can, requireMember } from "@/lib/auth";
import { todayInVietnam } from "@/lib/domain/dates";
import { upcoming } from "@/lib/domain/recurrence";
import { fail, type ActionResult } from "@/lib/errors";
import { broadcastSchema, pauseSchema, permissionKeySchema, roleSchema } from "@/lib/schemas/admin";
import { CONFIG_KEYS, configSchemas } from "@/lib/schemas/config";
import { createClient } from "@/lib/supabase/server";

const DONE = { ok: true, data: undefined } as const;
const INVALID = { ok: false, error: "Thông tin chưa hợp lệ." } as const;
const FORBIDDEN = { message: "FORBIDDEN" };
const id = z.uuid();

/** Quyền, cấu hình và lịch ảnh hưởng mọi màn nên làm mới tất cả. */
function done(): ActionResult {
  revalidatePath("/", "layout");
  return DONE;
}
const denied = (error: { code: string; message: string }) => fail(error.code === "42501" && error.message.includes("row-level security") ? FORBIDDEN : error);

/** `version` là bản người dùng đang xem; ai đó đã lưu trước thì không ghi đè. */
export async function saveConfig(key: string, version: number, input: unknown): Promise<ActionResult> {
  const parsedKey = z.enum(CONFIG_KEYS).safeParse(key);
  const parsedVersion = z.number().int().safeParse(version);
  if (!parsedKey.success || !parsedVersion.success) return INVALID;
  const parsed = configSchemas[parsedKey.data].safeParse(input);
  if (!parsed.success) return INVALID;
  if (!(await can("settings.manage"))) return fail(FORBIDDEN);

  const supabase = await createClient();
  const current = await supabase.from("household_config").select("value").eq("key", parsedKey.data).eq("version", parsedVersion.data).maybeSingle();
  if (current.error) return fail(current.error);
  const { data, error } = await supabase
    .from("household_config")
    // Giữ lại những ô mà màn này không hiện.
    .update({ value: { ...z.record(z.string(), z.unknown()).catch({}).parse(current.data?.value), ...parsed.data } })
    .eq("key", parsedKey.data)
    .eq("version", parsedVersion.data)
    .select("key");
  if (error) return fail(error);
  if (data.length === 0) {
    revalidatePath("/", "layout");
    return { ok: false, error: "Có người vừa đổi phần này. Đã tải giá trị mới, bạn xem lại rồi lưu." };
  }
  return done();
}

async function updateMember(memberId: string, change: Record<string, unknown>): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("members").update(change).eq("id", memberId).select("id");
  if (error?.code === "23505") return { ok: false, error: "Người này đã tham gia một nhà khác." };
  if (error) return denied(error);
  return data.length ? done() : fail(FORBIDDEN);
}

export async function setRole(memberId: string, role: string): Promise<ActionResult> {
  const args = z.object({ memberId: id, role: roleSchema }).safeParse({ memberId, role });
  return args.success ? updateMember(args.data.memberId, { role: args.data.role }) : INVALID;
}

export async function setActive(memberId: string, active: boolean): Promise<ActionResult> {
  const args = z.object({ memberId: id, active: z.boolean() }).safeParse({ memberId, active });
  if (!args.success) return INVALID;
  const me = await requireMember();
  if (args.data.memberId === me.id) return { ok: false, error: "Bạn không thể tự cho mình rời nhà. Nhờ Admin khác làm giúp." };
  return updateMember(args.data.memberId, { active: args.data.active });
}

export async function setPermission(memberId: string, key: string, granted: boolean): Promise<ActionResult> {
  const args = z.object({ memberId: id, key: permissionKeySchema, granted: z.boolean() }).safeParse({ memberId, key, granted });
  if (!args.success) return INVALID;
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("member_permissions").upsert(
    { household_id: me.households.id, member_id: args.data.memberId, permission_key: args.data.key, granted: args.data.granted },
    { onConflict: "member_id,permission_key" },
  );
  return error ? denied(error) : done();
}

export async function addPause(input: unknown): Promise<ActionResult> {
  const parsed = pauseSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  if (parsed.data.endDate < todayInVietnam()) return { ok: false, error: "Những ngày này đã qua." };
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("schedule_pauses").insert({
    household_id: me.households.id,
    start_date: parsed.data.startDate,
    end_date: parsed.data.endDate,
    reason: parsed.data.reason || null,
  });
  return error ? denied(error) : done();
}

export async function deletePause(pauseId: string): Promise<ActionResult> {
  const parsed = id.safeParse(pauseId);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { data, error } = await supabase.from("schedule_pauses").delete().eq("id", parsed.data).select("id");
  if (error) return denied(error);
  return data.length ? done() : fail({ message: "NOT_FOUND" });
}

export async function sendBroadcast(input: unknown): Promise<ActionResult> {
  const parsed = broadcastSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_broadcast", { message: parsed.data.message });
  return error ? fail(error) : done();
}

const choreSchema = z.object({ title: z.string(), effort: z.number(), rrule: z.string(), start_date: z.string(), fixed_assignee_id: id.nullable() });

export async function undoChange(logId: number): Promise<ActionResult> {
  const parsed = z.number().int().positive().safeParse(logId);
  if (!parsed.success) return INVALID;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("undo_change", { log_id: parsed.data });
  if (error?.code === "23505") return fail({ message: "CHANGED_SINCE" });
  if (error) return fail(error);

  const choreId = id.nullable().parse(data);
  if (choreId) {
    // Ngày lặp tính bằng TypeScript, nên lưu lại việc để lịch 14 ngày tới khớp với lịch lặp cũ.
    const [chore, members] = await Promise.all([
      supabase.from("chores").select("title, effort, rrule, start_date, fixed_assignee_id").eq("id", choreId).eq("active", true).maybeSingle(),
      supabase.from("members").select("id").eq("active", true),
    ]);
    const readError = chore.error ?? members.error;
    if (readError) return fail(readError);
    if (chore.data) {
      const value = choreSchema.parse(chore.data);
      const stillHere = z.array(z.object({ id })).parse(members.data).some((member) => member.id === value.fixed_assignee_id);
      const saved = await supabase.rpc("save_chore", {
        ...value,
        chore_id: choreId,
        fixed_assignee_id: stillHere ? value.fixed_assignee_id : null,
        due_dates: upcoming(value.rrule, value.start_date, todayInVietnam()),
      });
      if (saved.error) return fail(saved.error);
    }
  }
  return done();
}

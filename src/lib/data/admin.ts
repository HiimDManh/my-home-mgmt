import "server-only";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import type { AuditLog } from "@/lib/domain/audit";
import type { DateString } from "@/lib/domain/dates";
import { ROLES, type PermissionKey } from "@/lib/domain/permissions";
import { createClient } from "@/lib/supabase/server";

const id = z.uuid();
const memberSchema = z.object({ id, display_name: z.string(), role: z.enum(ROLES), active: z.boolean() });
export type AdminMember = z.infer<typeof memberSchema> & { phone: string | null; granted: PermissionKey[] };

/** Số điện thoại và quyền riêng chỉ Admin đọc được của người khác (RLS). */
export async function getAdminMembers(): Promise<AdminMember[]> {
  await requireMember();
  const supabase = await createClient();
  const [members, contacts, permissions] = await Promise.all([
    supabase.from("members").select("id, display_name, role, active").order("created_at"),
    supabase.from("member_private").select("member_id, phone"),
    supabase.from("member_permissions").select("member_id, permission_key, granted"),
  ]);
  const error = members.error ?? contacts.error ?? permissions.error;
  if (error) throw new Error(error.message);
  const phones = z.array(z.object({ member_id: id, phone: z.string().nullable() })).parse(contacts.data);
  const granted = z.array(z.object({ member_id: id, permission_key: z.string(), granted: z.boolean() })).parse(permissions.data);
  return z.array(memberSchema).parse(members.data).map((member) => ({
    ...member,
    phone: phones.find((row) => row.member_id === member.id)?.phone ?? null,
    granted: granted.filter((row) => row.member_id === member.id && row.granted).map((row) => row.permission_key as PermissionKey),
  }));
}

const pauseSchema = z.object({ id, start_date: z.string(), end_date: z.string(), reason: z.string().nullable() });
export type Pause = z.infer<typeof pauseSchema>;

export async function getPauses(today: DateString): Promise<Pause[]> {
  await requireMember();
  const supabase = await createClient();
  const { data, error } = await supabase.from("schedule_pauses").select("id, start_date, end_date, reason").gte("end_date", today).order("start_date");
  if (error) throw new Error(error.message);
  return z.array(pauseSchema).parse(data);
}

const json = z.record(z.string(), z.unknown()).nullable();
const logSchema = z.object({
  id: z.number(),
  actor_id: id.nullable(),
  action: z.enum(["insert", "update", "delete"]),
  entity: z.string(),
  entity_id: z.string().nullable(),
  label: z.string().nullable(),
  before: json,
  after: json,
  created_at: z.string(),
  undone_at: z.string().nullable(),
  undone_by: id.nullable(),
});
export const LOG_LIMIT = 100;

/** RLS quyết định thấy dòng nào: của mình, về mình, hoặc thuộc mảng mình quản lý. */
export async function getAuditLogs(): Promise<{ logs: AuditLog[]; names: Record<string, string> }> {
  await requireMember();
  const supabase = await createClient();
  const [logs, members] = await Promise.all([
    supabase
      .from("audit_logs")
      .select("id, actor_id, action, entity, entity_id, label, before, after, created_at, undone_at, undone_by")
      .order("id", { ascending: false })
      .limit(LOG_LIMIT),
    supabase.from("members").select("id, display_name"),
  ]);
  const error = logs.error ?? members.error;
  if (error) throw new Error(error.message);
  return {
    logs: z.array(logSchema).parse(logs.data),
    names: Object.fromEntries(z.array(z.object({ id, display_name: z.string() })).parse(members.data).map((row) => [row.id, row.display_name])),
  };
}

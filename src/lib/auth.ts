import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ROLES, type PermissionKey } from "@/lib/domain/permissions";
import { createClient } from "@/lib/supabase/server";

const memberSchema = z.object({
  id: z.uuid(),
  display_name: z.string(),
  role: z.enum(ROLES),
  households: z.object({ id: z.uuid(), name: z.string() }),
});
export type CurrentMember = z.infer<typeof memberSchema>;

export const getUserId = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
});

/** Thành viên đang đăng nhập, hoặc null nếu tài khoản chưa thuộc nhà nào. */
export const getCurrentMember = cache(async (): Promise<CurrentMember | null> => {
  const userId = await getUserId();
  if (!userId) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("members")
    .select("id, display_name, role, households(id, name)")
    .eq("user_id", userId)
    .eq("active", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data && memberSchema.parse(data);
});

/** Dùng ở đầu mọi màn trong nhà. */
export async function requireMember(): Promise<CurrentMember> {
  if (!(await getUserId())) redirect("/dang-nhap");
  return (await getCurrentMember()) ?? redirect("/tao-nha");
}

/** Hỏi DB qua has_permission(); dùng trong Server Action và để ẩn/hiện nút. */
export async function can(key: PermissionKey): Promise<boolean> {
  const member = await requireMember();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("has_permission", { member_id: member.id, key });
  if (error) throw new Error(error.message);
  return data === true;
}

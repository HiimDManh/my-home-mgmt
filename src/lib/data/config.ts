import "server-only";
import { cache } from "react";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { effectivePermissions, type PermissionKey } from "@/lib/domain/permissions";
import { readConfig } from "@/lib/schemas/config";
import { createClient } from "@/lib/supabase/server";

const rowsSchema = z.array(z.object({ key: z.string(), value: z.unknown(), version: z.number() }));

/** Cấu hình của nhà, đọc một lần cho mỗi lượt tải trang. */
export const getConfig = cache(async () => {
  await requireMember();
  const supabase = await createClient();
  const { data, error } = await supabase.from("household_config").select("key, value, version");
  if (error) throw new Error(error.message);
  return readConfig(rowsSchema.parse(data));
});

const defaultsSchema = z.array(z.object({ role: z.string(), permission_key: z.string() }));
const ownSchema = z.array(z.object({ permission_key: z.string(), granted: z.boolean() }));

/** Mọi quyền của người đang đăng nhập, để ẩn/hiện mục. Quyền thật vẫn do DB kiểm tra. */
export const getMyPermissions = cache(async (): Promise<ReadonlySet<PermissionKey>> => {
  const me = await requireMember();
  const supabase = await createClient();
  const [defaults, own] = await Promise.all([
    supabase.from("role_permissions").select("role, permission_key"),
    supabase.from("member_permissions").select("permission_key, granted").eq("member_id", me.id),
  ]);
  const error = defaults.error ?? own.error;
  if (error) throw new Error(error.message);
  return new Set(effectivePermissions(me.role, defaultsSchema.parse(defaults.data), ownSchema.parse(own.data)));
});

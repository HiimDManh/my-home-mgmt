"use server";

import { redirect } from "next/navigation";
import { safePath } from "@/lib/domain/safe-path";
import { env } from "@/lib/env";
import type { ActionResult } from "@/lib/errors";
import { loginSchema } from "@/lib/schemas/household";
import { createClient } from "@/lib/supabase/server";

const callbackUrl = (next: string) =>
  `${env.siteUrl}/auth/callback?next=${encodeURIComponent(safePath(next))}`;

export async function signInWithGoogle(next: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl(next) },
  });
  if (error || !data.url) return { ok: false, error: "Không mở được đăng nhập Google." };
  redirect(data.url);
}

export async function sendMagicLink(next: string, input: unknown): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Email chưa đúng" };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { emailRedirectTo: callbackUrl(next) },
  });
  if (error) {
    console.error(error);
    return {
      ok: false,
      error: error.status === 429 ? "Bạn vừa yêu cầu link, đợi một phút rồi thử lại." : "Chưa gửi được email, thử lại sau.",
    };
  }
  return { ok: true, data: undefined };
}

/** `endpoint`: đăng ký thông báo của máy đang đăng xuất, nếu có. */
export async function signOut(endpoint?: string) {
  const supabase = await createClient();
  if (endpoint) {
    const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", String(endpoint));
    if (error) console.error(error);
  }
  await supabase.auth.signOut({ scope: "local" });
  redirect("/dang-nhap");
}

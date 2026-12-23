import { NextResponse, type NextRequest } from "next/server";
import { safePath } from "@/lib/domain/safe-path";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * Google trả về `code`. Email dùng `token_hash` (xem supabase/templates) để mở link được cả khi
 * ứng dụng mail dùng trình duyệt khác với nơi bấm gửi.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safePath(params.get("next"));
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const supabase = await createClient();

  const result = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash
      ? await supabase.auth.verifyOtp({ type: "email", token_hash: tokenHash })
      : null;

  if (result && !result.error) return NextResponse.redirect(new URL(next, env.siteUrl));
  const login = new URL("/dang-nhap", env.siteUrl);
  login.searchParams.set("loi", "1");
  login.searchParams.set("next", next);
  return NextResponse.redirect(login);
}

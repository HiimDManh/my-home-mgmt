import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { env } from "@/lib/env";

/** Client chạy với quyền của người đang đăng nhập (RLS áp dụng). */
export async function createClient() {
  // Supabase đọc Date.now() khi kiểm tra phiên; Cache Components cấm việc đó lúc prerender.
  await connection();
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server Component không ghi được cookie; proxy.ts đã làm mới phiên.
        }
      },
    },
  });
}

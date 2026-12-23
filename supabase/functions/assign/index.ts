// Lập bản nháp phân công cho chu kỳ tới. Cron gọi vào giờ chạy (migration 9).
// Thuật toán nằm ở src/lib/domain/assignment.ts, dùng chung với nút tạo gợi ý trong app.
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createDraft } from "../../../src/lib/data/planner.ts";

const need = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Thiếu ${name}`);
  return value;
};

const secret = need("PUSH_SECRET");
const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
const db = createClient(need("SUPABASE_URL"), keys ? JSON.parse(keys).default : need("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const bodySchema = z.object({ household_id: z.uuid(), day: z.iso.date() });

Deno.serve(async (request) => {
  if (request.headers.get("x-push-secret") !== secret) return new Response("Unauthorized", { status: 401 });
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response("Bad request", { status: 400 });
  try {
    return Response.json({ plan: await createDraft(db, body.data.household_id, body.data.day, true) });
  } catch (error) {
    console.error("assign", error instanceof Error ? error.message : JSON.stringify(error));
    return new Response("assign failed", { status: 500 });
  }
});

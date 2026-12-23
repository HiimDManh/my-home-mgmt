import "server-only";
import { z } from "zod";
import { addDays, type DateString } from "@/lib/domain/dates";
import { HORIZON_DAYS, missingInstances } from "@/lib/domain/recurrence";
import { createClient } from "@/lib/supabase/server";

const choresSchema = z.array(z.object({ id: z.uuid(), rrule: z.string(), start_date: z.string() }));
const existingSchema = z.array(z.object({ chore_id: z.uuid().nullable(), due_date: z.string() }));

/** Bù lịch 14 ngày tới. Lỗi ở đây chỉ ghi log để màn hình vẫn mở được với dữ liệu đang có. */
export async function ensureSchedule(today: DateString) {
  const supabase = await createClient();
  const [chores, existing] = await Promise.all([
    supabase.from("chores").select("id, rrule, start_date").eq("active", true),
    supabase
      .from("chore_instances")
      .select("chore_id, due_date")
      .gte("due_date", today)
      .lte("due_date", addDays(today, HORIZON_DAYS - 1)),
  ]);
  const error = chores.error ?? existing.error;
  if (error) return console.error(error);

  const missing = missingInstances(choresSchema.parse(chores.data), existingSchema.parse(existing.data), today);
  if (missing.length === 0) return;
  const { error: rpcError } = await supabase.rpc("ensure_chore_instances", {
    chore_ids: missing.map((item) => item.chore_id),
    due_dates: missing.map((item) => item.due_date),
  });
  if (rpcError) console.error(rpcError);
}

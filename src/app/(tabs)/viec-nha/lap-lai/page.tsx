import type { Metadata } from "next";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { ChoreList } from "@/components/chores/chore-list";
import { can, requireMember } from "@/lib/auth";
import { getConfig } from "@/lib/data/config";
import { todayInVietnam } from "@/lib/domain/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Việc lặp lại" };

const choresSchema = z.array(
  z.object({
    id: z.uuid(),
    title: z.string(),
    effort: z.number(),
    rrule: z.string(),
    start_date: z.string(),
    fixed_assignee_id: z.uuid().nullable(),
  }),
);
const membersSchema = z.array(z.object({ id: z.uuid(), display_name: z.string() }));

export default async function RecurringChoresPage() {
  await requireMember();
  const supabase = await createClient();
  const [chores, members, canManage, config] = await Promise.all([
    supabase.from("chores").select("id, title, effort, rrule, start_date, fixed_assignee_id").eq("active", true).order("title"),
    supabase.from("members").select("id, display_name").eq("active", true).order("created_at"),
    can("chores.manage"),
    getConfig(),
  ]);
  const error = chores.error ?? members.error;
  if (error) throw new Error(error.message);

  return (
    <>
      <div className="space-y-2">
        <BackLink href="/viec-nha">Lịch tuần</BackLink>
        <PageTitle title="Việc lặp lại">
          {canManage ? "Lịch được sinh sẵn cho 14 ngày tới." : "Chỉ người được giao quản lý việc nhà mới sửa được."}
        </PageTitle>
      </div>
      <ChoreList
        chores={choresSchema.parse(chores.data)}
        members={membersSchema.parse(members.data)}
        canManage={canManage}
        showPoints={config.features.value.effort_points}
        today={todayInVietnam()}
      />
    </>
  );
}

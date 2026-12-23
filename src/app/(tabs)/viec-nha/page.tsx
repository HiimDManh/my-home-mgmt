import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/centered-page";
import { WeekView } from "@/components/chores/week-view";
import { buttonVariants } from "@/components/ui/button";
import { can, requireMember } from "@/lib/auth";
import { fetchBoard } from "@/lib/data/board";
import { ensureSchedule } from "@/lib/data/schedule";
import { weekRange } from "@/lib/domain/board-range";
import { todayInVietnam } from "@/lib/domain/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Việc nhà" };

export default async function ChoresPage() {
  const me = await requireMember();
  const today = todayInVietnam();
  const [canManage] = await Promise.all([can("schedule.manage"), ensureSchedule(today)]);
  const { from, to } = weekRange(today);
  const board = await fetchBoard(await createClient(), from, to);
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <PageTitle title="Việc nhà" />
        <Link href="/viec-nha/lap-lai" className={buttonVariants({ variant: "outline", className: "h-11 px-4" })}>
          Việc lặp lại
        </Link>
      </div>
      <WeekView meId={me.id} canManage={canManage} today={today} board={board} />
    </>
  );
}

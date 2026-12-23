import { TodayView } from "@/components/chores/today-view";
import { PageTitle } from "@/components/centered-page";
import { can, requireMember } from "@/lib/auth";
import { fetchBoard } from "@/lib/data/board";
import { ensureSchedule } from "@/lib/data/schedule";
import { todayRange } from "@/lib/domain/board-range";
import { todayInVietnam } from "@/lib/domain/dates";
import { createClient } from "@/lib/supabase/server";

export default async function TodayPage() {
  const me = await requireMember();
  const today = todayInVietnam();
  const [canManage] = await Promise.all([can("schedule.manage"), ensureSchedule(today)]);
  const { from, to } = todayRange(today);
  const board = await fetchBoard(await createClient(), from, to);
  return (
    <>
      <PageTitle title={`Chào ${me.display_name}`} />
      <TodayView meId={me.id} canManage={canManage} today={today} board={board} />
    </>
  );
}

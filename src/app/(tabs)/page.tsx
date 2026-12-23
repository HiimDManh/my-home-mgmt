import { TodayView } from "@/components/chores/today-view";
import { PageTitle } from "@/components/centered-page";
import { AddExpenseButton } from "@/components/finance/expense-dialog";
import { can, requireMember } from "@/lib/auth";
import { fetchBoard } from "@/lib/data/board";
import { getFinanceContext } from "@/lib/data/finance";
import { ensureSchedule } from "@/lib/data/schedule";
import { todayRange } from "@/lib/domain/board-range";
import { todayInVietnam } from "@/lib/domain/dates";
import { createClient } from "@/lib/supabase/server";

export default async function TodayPage() {
  const me = await requireMember();
  const today = todayInVietnam();
  const [canManage, finance] = await Promise.all([can("schedule.manage"), getFinanceContext(), ensureSchedule(today)]);
  const { from, to } = todayRange(today);
  const board = await fetchBoard(await createClient(), from, to);
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <PageTitle title={`Chào ${me.display_name}`} />
        <AddExpenseButton context={finance} today={today} />
      </div>
      <TodayView meId={me.id} canManage={canManage} today={today} board={board} />
    </>
  );
}

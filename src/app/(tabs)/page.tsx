import { TodayView } from "@/components/chores/today-view";
import { PageTitle } from "@/components/centered-page";
import { AddExpenseButton } from "@/components/finance/expense-dialog";
import { BellLink } from "@/components/notifications/bell-link";
import { IosHint } from "@/components/notifications/ios-hint";
import { requireMember } from "@/lib/auth";
import { fetchBoard } from "@/lib/data/board";
import { getConfig, getMyPermissions } from "@/lib/data/config";
import { getFinanceContext } from "@/lib/data/finance";
import { hasUnreadNotifications } from "@/lib/data/notifications";
import { ensureSchedule } from "@/lib/data/schedule";
import { todayRange } from "@/lib/domain/board-range";
import { todayInVietnam } from "@/lib/domain/dates";
import { createClient } from "@/lib/supabase/server";

export default async function TodayPage() {
  const me = await requireMember();
  const today = todayInVietnam();
  const [permissions, config, finance, unread] = await Promise.all([
    getMyPermissions(), getConfig(), getFinanceContext(), hasUnreadNotifications(), ensureSchedule(today),
  ]);
  const { from, to } = todayRange(today);
  const board = await fetchBoard(await createClient(), from, to);
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <PageTitle title={`Chào ${me.display_name}`} />
        <div className="flex shrink-0 items-center gap-1">
          <BellLink unread={unread} />
          <AddExpenseButton context={finance} today={today} />
        </div>
      </div>
      <IosHint />
      <TodayView meId={me.id} canManage={permissions.has("schedule.manage")} showPoints={config.features.value.effort_points} today={today} board={board} />
    </>
  );
}

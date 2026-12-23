import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { MyTasks } from "@/components/chores/my-tasks";
import { requireMember } from "@/lib/auth";
import { fetchBoard } from "@/lib/data/board";
import { getConfig, getMyPermissions } from "@/lib/data/config";
import { getMyChoreStats } from "@/lib/data/personal";
import { ensureSchedule } from "@/lib/data/schedule";
import { myTasksRange } from "@/lib/domain/board-range";
import { relativeDay, todayInVietnam } from "@/lib/domain/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Việc của tôi" };

export default async function MyChoresPage() {
  const me = await requireMember();
  const today = todayInVietnam();
  const [permissions, config] = await Promise.all([getMyPermissions(), getConfig(), ensureSchedule(today)]);
  const showPoints = config.features.value.effort_points;
  const { from, to } = myTasksRange(today);
  const [board, { week, month, history }] = await Promise.all([
    createClient().then((supabase) => fetchBoard(supabase, from, to)),
    getMyChoreStats(today),
  ]);
  const totals = [["Tuần này", week], ["Tháng này", month]] as const;

  return (
    <>
      <div>
        <BackLink href="/viec-nha">Lịch tuần</BackLink>
        <PageTitle title="Việc của tôi" />
      </div>
      <dl className="grid grid-cols-2 gap-4">
        {totals.map(([label, { points, done }]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd>
              <span className="text-xl font-semibold tabular-nums">{showPoints ? `${points} điểm` : `${done} việc`}</span>
              {showPoints && <span className="block text-xs text-muted-foreground tabular-nums">Xong {done} việc</span>}
            </dd>
          </div>
        ))}
      </dl>
      <MyTasks meId={me.id} canManage={permissions.has("schedule.manage")} showPoints={showPoints} today={today} board={board} />
      <section aria-labelledby="history" className="space-y-2">
        <h2 id="history" className="font-medium">Đã làm gần đây</h2>
        {history.length === 0 && <p className="text-sm text-muted-foreground">Chưa có việc nào.</p>}
        {history.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {history.map((task) => (
              <li key={task.id} className="flex min-h-11 items-center justify-between gap-4 px-4 py-1.5 text-sm">
                <span className="min-w-0 break-words">{task.title}</span>
                <span className="shrink-0 text-muted-foreground">{relativeDay(task.due_date, today)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

"use client";

import { claimTask } from "@/app/(tabs)/viec-nha/actions";
import { FormError } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import type { Board } from "@/lib/data/board";
import { todayRange } from "@/lib/domain/board-range";
import { diffDays, relativeDay, type DateString } from "@/lib/domain/dates";
import { AddTaskDialog } from "./add-task-dialog";
import { BoardProvider, useBoard, useToday } from "./board-context";
import { BoardSection as Section, SwapRequests } from "./swap-requests";
import { TaskItem } from "./task-item";

type Props = { meId: string; canManage: boolean; showPoints: boolean; today: DateString; board: Board };

export function TodayView({ today: initialToday, board, ...props }: Props) {
  const today = useToday(initialToday);
  return (
    <BoardProvider {...props} today={today} range={todayRange(today)} initial={{ range: todayRange(initialToday), board }}>
      <TodayContent />
    </BoardProvider>
  );
}

function TodayContent() {
  const { board, meId, today, error, pending, run, points, showPoints } = useBoard();
  if (!board) return <p role="status" className="text-sm text-muted-foreground">Đang tải…</p>;

  const open = board.tasks.filter((task) => task.status !== "done");
  const overdue = open.filter((task) => task.assignee_id === meId && task.due_date < today);
  const mine = board.tasks.filter((task) => task.assignee_id === meId && task.due_date === today);
  // Việc lặp lại đã lỡ thì thôi; việc một lần quá hạn vẫn cần người làm.
  const free = open.filter((task) => task.assignee_id === null && (task.due_date === today || task.chore_id === null));
  const left = mine.filter((task) => task.status !== "done").length + overdue.length;

  return (
    <>
      <p className="text-sm text-muted-foreground">
        {left > 0 ? `Bạn còn ${left} việc.` : mine.length > 0 ? "Bạn đã xong hết việc hôm nay." : "Hôm nay bạn chưa có việc nào."}
      </p>
      <FormError message={error} />

      <SwapRequests />

      {overdue.length > 0 && (
        <Section title="Quá hạn">
          {overdue.map((task) => (
            <li key={task.id}><TaskItem task={task} note={`${relativeDay(task.due_date, today)}${showPoints && diffDays(task.due_date, today) > 1 ? " · quá 24 giờ, không tính điểm" : ""}`} /></li>
          ))}
        </Section>
      )}

      {mine.length > 0 && (
        <Section title="Việc của bạn">
          {mine.map((task) => (
            <li key={task.id}><TaskItem task={task} note={points(task.effort)} /></li>
          ))}
        </Section>
      )}

      {free.length > 0 && (
        <Section title="Chưa có người nhận">
          {free.map((task) => (
            <li key={task.id} className="flex min-h-14 items-center gap-3 py-1.5 pr-1.5 pl-3">
              <p className="min-w-0 flex-1 text-sm break-words">
                {task.title}
                <span className="block text-xs text-muted-foreground">
                  {[task.due_date < today && relativeDay(task.due_date, today), points(task.effort)].filter(Boolean).join(" · ")}
                </span>
              </p>
              <Button variant="outline" className="h-11 px-4" disabled={pending} aria-label={`Nhận: ${task.title}`} onClick={() => run(() => claimTask(task.id))}>
                Nhận
              </Button>
            </li>
          ))}
        </Section>
      )}
      <AddTaskDialog />
    </>
  );
}

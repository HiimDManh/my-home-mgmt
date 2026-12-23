"use client";

import type { ReactNode } from "react";
import { claimTask, respondSwap } from "@/app/(tabs)/viec-nha/actions";
import { FormError } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import type { Board } from "@/lib/data/board";
import { todayRange } from "@/lib/domain/board-range";
import { diffDays, relativeDay, type DateString } from "@/lib/domain/dates";
import { AddTaskDialog } from "./add-task-dialog";
import { BoardProvider, useBoard, useToday } from "./board-context";
import { TaskItem } from "./task-item";

type Props = { meId: string; canManage: boolean; today: DateString; board: Board };

export function TodayView({ today: initialToday, board, ...props }: Props) {
  const today = useToday(initialToday);
  return (
    <BoardProvider {...props} today={today} range={todayRange(today)} initial={{ range: todayRange(initialToday), board }}>
      <TodayContent />
    </BoardProvider>
  );
}

function TodayContent() {
  const { board, meId, today, error, pending, run, nameOf } = useBoard();
  if (!board) return <p role="status" className="text-sm text-muted-foreground">Đang tải…</p>;

  const open = board.tasks.filter((task) => task.status !== "done");
  const overdue = open.filter((task) => task.assignee_id === meId && task.due_date < today);
  const mine = board.tasks.filter((task) => task.assignee_id === meId && task.due_date === today);
  // Việc lặp lại đã lỡ thì thôi; việc một lần quá hạn vẫn cần người làm.
  const free = open.filter((task) => task.assignee_id === null && (task.due_date === today || task.chore_id === null));
  const requests = board.swaps.filter((swap) => swap.to_member === meId);
  const left = mine.filter((task) => task.status !== "done").length + overdue.length;

  return (
    <>
      <p className="text-sm text-muted-foreground">
        {left > 0 ? `Bạn còn ${left} việc.` : mine.length > 0 ? "Bạn đã xong hết việc hôm nay." : "Hôm nay bạn chưa có việc nào."}
      </p>
      <FormError message={error} />

      {requests.length > 0 && (
        <Section title="Nhờ bạn làm hộ">
          {requests.map((swap) => (
            <li key={swap.id} className="space-y-3 p-3">
              <p className="text-sm">
                {nameOf(swap.from_member)} nhờ bạn: <span className="font-medium">{swap.chore_instances.title}</span>
                <span className="block text-xs text-muted-foreground">
                  {relativeDay(swap.chore_instances.due_date, today)} · {swap.chore_instances.effort} điểm
                </span>
              </p>
              <div className="flex gap-2">
                <Button className="h-11 flex-1" disabled={pending} onClick={() => run(() => respondSwap(swap.id, "accepted"))}>Nhận làm</Button>
                <Button variant="outline" className="h-11 flex-1" disabled={pending} onClick={() => run(() => respondSwap(swap.id, "declined"))}>Từ chối</Button>
              </div>
            </li>
          ))}
        </Section>
      )}

      {overdue.length > 0 && (
        <Section title="Quá hạn">
          {overdue.map((task) => (
            <li key={task.id}><TaskItem task={task} note={`${relativeDay(task.due_date, today)}${diffDays(task.due_date, today) > 1 ? " · quá 24 giờ, không tính điểm" : ""}`} /></li>
          ))}
        </Section>
      )}

      {mine.length > 0 && (
        <Section title="Việc của bạn">
          {mine.map((task) => (
            <li key={task.id}><TaskItem task={task} note={`${task.effort} điểm`} /></li>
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
                  {task.due_date < today && `${relativeDay(task.due_date, today)} · `}{task.effort} điểm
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-medium">{title}</h2>
      <ul className="divide-y rounded-lg border">{children}</ul>
    </section>
  );
}

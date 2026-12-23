"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { FormError } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import type { Board } from "@/lib/data/board";
import { weekRange } from "@/lib/domain/board-range";
import { addDays, shortDate, WEEKDAYS_SHORT, type DateString } from "@/lib/domain/dates";
import { HORIZON_DAYS } from "@/lib/domain/recurrence";
import { cn } from "@/lib/utils";
import { AddTaskDialog } from "./add-task-dialog";
import { BoardProvider, useBoard, useToday } from "./board-context";
import { TaskItem } from "./task-item";

type Props = { meId: string; canManage: boolean; today: DateString; board: Board };

export function WeekView({ today: initialToday, board, ...props }: Props) {
  const today = useToday(initialToday);
  const [offset, setOffset] = useState(0);
  const range = weekRange(addDays(today, offset * 7));
  const hasNext = range.to < addDays(today, HORIZON_DAYS - 1);

  return (
    <BoardProvider {...props} today={today} range={range} initial={{ range: weekRange(initialToday), board }}>
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="icon" className="size-11" aria-label="Tuần trước" onClick={() => setOffset(offset - 1)}>
          <ChevronLeft aria-hidden />
        </Button>
        <p aria-live="polite" className="text-sm font-medium">
          {offset === 0 ? "Tuần này" : offset === 1 ? "Tuần sau" : offset === -1 ? "Tuần trước" : "Tuần"} · {shortDate(range.from)}–{shortDate(range.to)}
        </p>
        <Button variant="outline" size="icon" className="size-11" aria-label="Tuần sau" disabled={!hasNext} onClick={() => setOffset(offset + 1)}>
          <ChevronRight aria-hidden />
        </Button>
      </div>
      <WeekTable from={range.from} />
      <AddTaskDialog />
    </BoardProvider>
  );
}

function WeekTable({ from }: { from: DateString }) {
  const { board, meId, today, error } = useBoard();
  if (!board) return error ? <FormError message={error} /> : <p role="status" className="py-10 text-center text-sm text-muted-foreground">Đang tải…</p>;

  const columns = [
    // Việc trống và việc của mình đứng trước để thấy ngay trên điện thoại.
    ...(board.tasks.some((task) => task.assignee_id === null) ? [{ id: null, display_name: "Chưa ai nhận" }] : []),
    // Người đã rời nhà chỉ hiện ở tuần họ còn việc.
    ...board.members
      .filter((member) => member.active || board.tasks.some((task) => task.assignee_id === member.id))
      .sort((a, b) => Number(b.id === meId) - Number(a.id === meId)),
  ];

  return (
    <>
      <FormError message={error} />
      <div tabIndex={0} role="region" aria-label="Lịch tuần" className="-mx-5 overflow-x-auto border-y outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:mx-0 sm:rounded-lg sm:border">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b">
              <th scope="col" className="sticky left-0 z-10 w-14 bg-background px-2 py-3"><span className="sr-only">Ngày</span></th>
              {columns.map((column) => (
                <th key={column.id} scope="col" className="min-w-36 border-l px-3 py-3 text-left font-medium">{column.display_name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {WEEKDAYS_SHORT.map((label, index) => {
              const date = addDays(from, index);
              const isToday = date === today;
              return (
                <tr key={date} className="border-b last:border-b-0">
                  <th scope="row" aria-current={isToday ? "date" : undefined} className={cn("sticky left-0 z-10 w-14 bg-background px-2 py-3 text-center align-top font-medium", isToday && "bg-primary text-primary-foreground")}>
                    {label}
                    <span className={cn("block text-xs font-normal", !isToday && "text-muted-foreground")}>{shortDate(date)}</span>
                  </th>
                  {columns.map((column) => (
                    <td key={column.id} className="border-l p-1 align-top">
                      {board.tasks
                        .filter((task) => task.due_date === date && task.assignee_id === column.id)
                        .map((task) => <TaskItem key={task.id} task={task} />)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { FormError } from "@/components/text-field";
import type { Board, Task } from "@/lib/data/board";
import { myTasksRange } from "@/lib/domain/board-range";
import { relativeDay, type DateString } from "@/lib/domain/dates";
import { BoardProvider, useBoard, useToday } from "./board-context";
import { BoardSection, SwapRequests } from "./swap-requests";
import { TaskItem } from "./task-item";

type Props = { meId: string; canManage: boolean; showPoints: boolean; today: DateString; board: Board };

/** Việc quá hạn, hôm nay và những ngày còn lại trong tuần của người đang đăng nhập. */
export function MyTasks({ today: initialToday, board, ...props }: Props) {
  const today = useToday(initialToday);
  const router = useRouter(); // điểm và lịch sử bên dưới do server hiển thị
  return (
    <BoardProvider {...props} today={today} range={myTasksRange(today)} initial={{ range: myTasksRange(initialToday), board }} onChanged={router.refresh}>
      <Content />
    </BoardProvider>
  );
}

function Content() {
  const { board, meId, today, error, points } = useBoard();
  if (!board) return <p role="status" className="text-sm text-muted-foreground">Đang tải…</p>;
  const mine = board.tasks.filter((task) => task.assignee_id === meId);
  const groups: [string, Task[]][] = [
    ["Quá hạn", mine.filter((task) => task.due_date < today && task.status !== "done")],
    ["Hôm nay", mine.filter((task) => task.due_date === today)],
    ["Còn lại trong tuần", mine.filter((task) => task.due_date > today)],
  ];
  return (
    <>
      <FormError message={error} />
      <SwapRequests showSent />
      {groups.every(([, tasks]) => tasks.length === 0) && <p className="text-sm text-muted-foreground">Từ nay tới hết tuần bạn chưa có việc nào.</p>}
      {groups.map(([title, tasks]) => tasks.length > 0 && (
        <BoardSection key={title} title={title}>
          {tasks.map((task) => (
            <li key={task.id}>
              <TaskItem task={task} note={[task.due_date !== today && relativeDay(task.due_date, today), points(task.effort)].filter(Boolean).join(" · ")} />
            </li>
          ))}
        </BoardSection>
      ))}
    </>
  );
}

"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Task } from "@/lib/data/board";
import { useBoard } from "./board-context";

/** Một lần việc: ô tròn để đánh dấu xong ngay, tên việc để mở chi tiết. */
export function TaskItem({ task, note }: { task: Task; note?: string }) {
  const { meId, canManage, toggleDone, openTask } = useBoard();
  const done = task.status === "done";
  const canToggle = task.assignee_id !== null && (task.assignee_id === meId || canManage);

  return (
    <div className="flex min-h-11 items-center">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`Xong: ${task.title}`}
        disabled={!canToggle}
        onClick={() => toggleDone(task.id, !done)}
        className="group grid size-11 shrink-0 place-items-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="grid size-6 place-items-center rounded-full border-2 border-muted-foreground/60 text-primary-foreground group-disabled:border-dashed group-disabled:opacity-60 group-aria-checked:border-primary group-aria-checked:bg-primary">
          {done && <Check aria-hidden className="size-4" />}
        </span>
      </button>
      <button
        type="button"
        onClick={() => openTask(task.id)}
        className="min-h-11 min-w-0 flex-1 rounded-lg px-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className={cn("block text-sm break-words", done && "text-muted-foreground line-through")}>{task.title}</span>
        {note && <span className="block text-xs text-muted-foreground">{note}</span>}
      </button>
    </div>
  );
}

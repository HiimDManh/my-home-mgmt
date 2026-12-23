"use client";

import { useState, type ReactNode } from "react";
import { DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import type { Task } from "@/lib/data/board";
import { cn } from "@/lib/utils";
import { useBoard } from "./board-context";

const cellId = (date: string, memberId: string | null) => `${date}|${memberId ?? ""}`;

/**
 * Kéo việc sang cột khác để đổi người; chỉ thả được trong cùng một ngày.
 * Bàn phím và trình đọc màn hình dùng mục "Giao cho" khi mở việc.
 */
export function DragBoard({ children }: { children: ReactNode }) {
  const { moveTask, nameOf } = useBoard();
  const [dragging, setDragging] = useState<Task>();
  // Trên màn cảm ứng phải giữ một chút mới kéo, để vuốt cuộn bảng vẫn bình thường.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );
  const drop = ({ active, over }: DragEndEvent) => {
    setDragging(undefined);
    const task = active.data.current as Task;
    if (!over) return;
    const [date, member] = String(over.id).split("|");
    const memberId = member || null;
    if (date === task.due_date && memberId !== task.assignee_id) moveTask(task.id, memberId);
  };

  return (
    <DndContext
      id="week"
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active }) => setDragging(active.data.current as Task)}
      onDragCancel={() => setDragging(undefined)}
      onDragEnd={drop}
      accessibility={{
        announcements: {
          onDragStart: ({ active }) => `Đang kéo ${(active.data.current as Task).title}`,
          onDragOver: ({ over }) => (over ? `Đang ở cột ${nameOf(String(over.id).split("|")[1] || null)}` : undefined),
          onDragEnd: ({ over }) => (over ? `Đã thả vào cột ${nameOf(String(over.id).split("|")[1] || null)}` : "Không đổi"),
          onDragCancel: () => "Không đổi",
        },
        screenReaderInstructions: { draggable: "Mở việc rồi chọn Giao cho để đổi người." },
      }}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        {dragging && <div className="w-36 cursor-grabbing rounded-lg border bg-popover px-3 py-2.5 text-sm shadow-lg">{dragging.title}</div>}
      </DragOverlay>
    </DndContext>
  );
}

export function DropCell({ date, memberId, disabled, children }: { date: string; memberId: string | null; disabled: boolean; children: ReactNode }) {
  const { setNodeRef, isOver, active } = useDroppable({ id: cellId(date, memberId), disabled });
  const allowed = !disabled && (active?.data.current as Task | undefined)?.due_date === date;
  return (
    <td ref={setNodeRef} className={cn("border-l p-1 align-top", allowed && "bg-muted", allowed && isOver && "ring-2 ring-primary ring-inset")}>
      {children}
    </td>
  );
}

export function DragTask({ task, children }: { task: Task; children: ReactNode }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: task.id, data: task, disabled: task.status === "done" });
  return (
    <div ref={setNodeRef} {...listeners} className={cn("select-none [-webkit-touch-callout:none]", isDragging && "opacity-40")}>
      {children}
    </div>
  );
}

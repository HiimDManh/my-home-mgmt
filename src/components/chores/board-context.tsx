"use client";

import { createContext, use, useState, useSyncExternalStore, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { assignTask, setDone } from "@/app/(tabs)/viec-nha/actions";
import { fetchBoard, type Board, type Task } from "@/lib/data/board";
import type { Range } from "@/lib/domain/board-range";
import { todayInVietnam, type DateString } from "@/lib/domain/dates";
import type { ActionResult } from "@/lib/errors";
import { getBrowserClient } from "@/lib/supabase/browser";
import { TaskDialog } from "./task-dialog";

type BoardContext = {
  meId: string;
  canManage: boolean;
  today: DateString;
  board: Board | undefined;
  error?: string;
  pending: boolean;
  /** Chạy một Server Action rồi tải lại; trả về true nếu thành công. */
  run: (action: () => Promise<ActionResult>) => Promise<boolean>;
  toggleDone: (taskId: string, done: boolean) => void;
  /** Đổi người làm, hiện kết quả ngay trước khi server trả lời. */
  moveTask: (taskId: string, memberId: string | null) => void;
  openTask: (taskId: string) => void;
  nameOf: (memberId: string | null) => string;
  showPoints: boolean;
  /** "3 điểm", hoặc chuỗi rỗng khi nhà tắt chấm điểm. */
  points: (effort: number) => string;
};

const Context = createContext<BoardContext | null>(null);

export function useBoard() {
  const value = use(Context);
  if (!value) throw new Error("useBoard phải nằm trong BoardProvider");
  return value;
}

async function unwrap(action: () => Promise<ActionResult>) {
  const result = await action().catch(() => ({ ok: false, error: "Mất kết nối, thử lại nhé." }) as const);
  if (!result.ok) throw new Error(result.error);
}

function subscribeToVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

/** App mở qua đêm thì "hôm nay" đổi theo khi người dùng quay lại. */
export const useToday = (initial: DateString) =>
  useSyncExternalStore(subscribeToVisibility, () => todayInVietnam(), () => initial);

type Props = {
  meId: string;
  canManage: boolean;
  showPoints: boolean;
  today: DateString;
  range: Range;
  initial: { range: Range; board: Board };
  /** Chạy sau mỗi lần ghi, cho phần do server hiển thị. */
  onChanged?: () => void;
  children: ReactNode;
};

export function BoardProvider({ meId, canManage, showPoints, today, range, initial, onChanged, children }: Props) {
  const client = useQueryClient();
  const [openId, setOpenId] = useState<string>();
  const isInitial = range.from === initial.range.from && range.to === initial.range.to;

  // meId nằm trong khoá để đổi tài khoản không thấy dữ liệu của người trước.
  const query = useQuery({
    queryKey: ["board", meId, range.from, range.to],
    queryFn: () => fetchBoard(getBrowserClient(), range.from, range.to),
    initialData: isInitial ? initial.board : undefined,
  });

  const settle = () => {
    onChanged?.();
    return client.invalidateQueries({ queryKey: ["board"] });
  };
  const action = useMutation({ mutationFn: unwrap, onSettled: settle });
  const quick = useMutation({
    mutationFn: (input: { taskId: string; change: Partial<Task>; action: () => Promise<ActionResult> }) => unwrap(input.action),
    onMutate: async (input) => {
      await client.cancelQueries({ queryKey: ["board"] });
      client.setQueriesData<Board>({ queryKey: ["board"] }, (board) =>
        board && {
          ...board,
          tasks: board.tasks.map((task) => (task.id === input.taskId ? { ...task, ...input.change } : task)),
        },
      );
    },
    onSettled: settle, // lỗi thì lần tải lại này trả về trạng thái thật
  });

  const board = query.data;
  const value: BoardContext = {
    meId,
    canManage,
    today,
    board,
    error: (action.error ?? quick.error)?.message ?? (query.isError ? "Chưa tải được dữ liệu mới." : undefined),
    pending: action.isPending,
    run: (fn) => {
      quick.reset();
      return action.mutateAsync(fn).then(() => true, () => false);
    },
    toggleDone: (taskId, next) => {
      action.reset();
      quick.mutate({ taskId, change: { status: next ? "done" : "pending" }, action: () => setDone(taskId, next) });
    },
    moveTask: (taskId, memberId) => {
      action.reset();
      quick.mutate({ taskId, change: { assignee_id: memberId, reason: null }, action: () => assignTask(taskId, memberId) });
    },
    openTask: (taskId) => {
      action.reset();
      quick.reset();
      setOpenId(taskId);
    },
    nameOf: (memberId) =>
      board?.members.find((member) => member.id === memberId)?.display_name ?? "Chưa có người nhận",
    showPoints,
    points: (effort) => (showPoints ? `${effort} điểm` : ""),
  };
  const openTask = board?.tasks.find((task) => task.id === openId);

  return (
    <Context value={value}>
      {children}
      {openTask && <TaskDialog key={openTask.id} task={openTask} onClose={() => setOpenId(undefined)} />}
    </Context>
  );
}

"use client";

import type { ReactNode } from "react";
import { decideSwap, respondSwap } from "@/app/(tabs)/viec-nha/actions";
import { Button } from "@/components/ui/button";
import type { Swap } from "@/lib/data/board";
import { relativeDay } from "@/lib/domain/dates";
import type { ActionResult } from "@/lib/errors";
import { useBoard } from "./board-context";

export function BoardSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-medium">{title}</h2>
      <ul className="divide-y rounded-lg border">{children}</ul>
    </section>
  );
}

/** Lời nhờ làm hộ cần mình trả lời hoặc duyệt; `showSent` thêm các lời nhờ mình đã gửi hoặc đang chờ duyệt. */
export function SwapRequests({ showSent = false }: { showSent?: boolean }) {
  const { board, meId, canManage, nameOf } = useBoard();
  const swaps = board?.swaps ?? [];
  const toMe = swaps.filter((swap) => swap.status === "pending" && swap.to_member === meId);
  const toApprove = canManage ? swaps.filter((swap) => swap.status === "awaiting") : [];
  const waiting = showSent
    ? swaps.filter((swap) => !toMe.includes(swap) && !toApprove.includes(swap) && [swap.from_member, swap.to_member].includes(meId))
    : [];
  const accept = (swap: Swap) => () => respondSwap(swap.id, "accepted");
  const decline = (swap: Swap) => () => respondSwap(swap.id, "declined");

  return (
    <>
      {toMe.length > 0 && (
        <BoardSection title="Nhờ bạn làm hộ">
          {toMe.map((swap) => (
            <Row key={swap.id} swap={swap} text={`${nameOf(swap.from_member)} nhờ bạn: `} yes={["Nhận làm", accept(swap)]} no={["Từ chối", decline(swap)]} />
          ))}
        </BoardSection>
      )}
      {toApprove.length > 0 && (
        <BoardSection title="Đổi việc chờ bạn duyệt">
          {toApprove.map((swap) => (
            <Row
              key={swap.id}
              swap={swap}
              text={`${nameOf(swap.to_member)} làm hộ ${nameOf(swap.from_member)}: `}
              yes={["Duyệt", () => decideSwap(swap.id, true)]}
              no={["Không duyệt", () => decideSwap(swap.id, false)]}
            />
          ))}
        </BoardSection>
      )}
      {waiting.length > 0 && (
        <BoardSection title="Đang chờ trả lời">
          {waiting.map((swap) => (
            <Row
              key={swap.id}
              swap={swap}
              text={swap.from_member === meId ? `Bạn nhờ ${nameOf(swap.to_member)}: ` : `Bạn đồng ý làm hộ ${nameOf(swap.from_member)}: `}
              status={swap.status === "awaiting" ? "Chờ người quản lý lịch duyệt" : undefined}
              no={swap.from_member === meId ? ["Thôi nhờ", () => respondSwap(swap.id, "cancelled")] : undefined}
            />
          ))}
        </BoardSection>
      )}
    </>
  );
}

type Choice = [label: string, action: () => Promise<ActionResult>];

function Row({ swap, text, status, yes, no }: { swap: Swap; text: string; status?: string; yes?: Choice; no?: Choice }) {
  const { today, pending, run, points } = useBoard();
  const task = swap.chore_instances;
  return (
    <li className="space-y-3 p-3">
      <p className="text-sm">
        {text}<span className="font-medium">{task.title}</span>
        <span className="block text-xs text-muted-foreground">
          {[relativeDay(task.due_date, today), points(task.effort), status].filter(Boolean).join(" · ")}
        </span>
      </p>
      {(yes || no) && (
        <div className="flex gap-2">
          {yes && <Button className="h-11 flex-1" disabled={pending} onClick={() => run(yes[1])}>{yes[0]}</Button>}
          {no && <Button variant="outline" className="h-11 flex-1" disabled={pending} onClick={() => run(no[1])}>{no[0]}</Button>}
        </div>
      )}
    </li>
  );
}

"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { DateString } from "@/lib/domain/dates";
import { describeRecurrence } from "@/lib/domain/recurrence";
import { ChoreForm, type Chore, type Member } from "./chore-form";

type Props = { chores: Chore[]; members: Member[]; canManage: boolean; showPoints: boolean; today: DateString };

export function ChoreList({ chores, members, canManage, showPoints, today }: Props) {
  const [editing, setEditing] = useState<Chore | "new">();
  const nameOf = (id: string | null) => members.find((member) => member.id === id)?.display_name;

  const row = (chore: Chore) => (
    <>
      <span className="min-w-0">
        <span className="block break-words">{chore.title}</span>
        <span className="block text-xs text-muted-foreground">
          {describeRecurrence(chore.rrule, chore.start_date)}
          {nameOf(chore.fixed_assignee_id) && ` · ${nameOf(chore.fixed_assignee_id)} phụ trách`}
        </span>
      </span>
      {showPoints && <span className="shrink-0 text-sm text-muted-foreground">{chore.effort} điểm</span>}
    </>
  );
  const rowClass = "flex min-h-14 w-full items-center justify-between gap-4 px-4 py-2 text-left";

  return (
    <>
      {canManage && (
        <Button className="h-11 px-4" onClick={() => setEditing("new")}>
          <Plus aria-hidden /> Thêm việc
        </Button>
      )}
      {chores.length === 0 ? (
        <p className="text-sm text-muted-foreground">Chưa có việc lặp lại nào.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {chores.map((chore) => (
            <li key={chore.id}>
              {canManage ? (
                <button type="button" className={`${rowClass} rounded-lg outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50`} onClick={() => setEditing(chore)}>
                  {row(chore)}
                </button>
              ) : (
                <div className={rowClass}>{row(chore)}</div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(undefined)}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Thêm việc lặp lại" : "Sửa việc"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <ChoreForm
              chore={editing === "new" ? undefined : editing}
              members={members}
              showPoints={showPoints}
              today={today}
              onClose={() => setEditing(undefined)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

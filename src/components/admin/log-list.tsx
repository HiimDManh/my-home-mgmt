"use client";

import { useState } from "react";
import { undoChange } from "@/app/(tabs)/nha/quan-tri/actions";
import { FormError } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";

export type LogRow = { id: number; actor: string; title: string; details: string[]; time: string; undoneBy: string | null; canUndo: boolean };

export function LogList({ rows }: { rows: LogRow[] }) {
  return (
    <ul className="divide-y rounded-lg border">
      {rows.map((row) => <Row key={row.id} row={row} />)}
    </ul>
  );
}

function Row({ row }: { row: LogRow }) {
  const { run, pending, error } = useAction();
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="flex items-start gap-3 py-2.5 pr-1.5 pl-4 text-sm">
      <div className="min-w-0 flex-1 space-y-0.5 break-words">
        <p><span className="font-medium">{row.actor}</span> {row.title}</p>
        {row.details.map((detail) => <p key={detail}>{detail}</p>)}
        <p className="text-xs text-muted-foreground">{row.time}{row.undoneBy && ` · ${row.undoneBy} đã hoàn tác`}</p>
        <FormError message={error} />
      </div>
      {row.canUndo && (
        <Button
          variant={confirming ? "outline" : "ghost"}
          className="h-11 shrink-0 px-3"
          disabled={pending}
          aria-label={`Hoàn tác: ${row.title}`}
          onClick={() => (confirming ? run(() => undoChange(row.id), () => setConfirming(false)) : setConfirming(true))}
        >
          {confirming ? "Chắc chứ?" : "Hoàn tác"}
        </Button>
      )}
    </li>
  );
}

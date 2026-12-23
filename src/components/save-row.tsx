"use client";

import { useState } from "react";
import { FormError } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import type { ActionResult } from "@/lib/errors";

/** Như useAction, thêm trạng thái "đã lưu" cho form ở lại trên trang. */
export function useSave() {
  const { run, pending, error } = useAction();
  const [saved, setSaved] = useState(false);
  const save = (action: () => Promise<ActionResult>, onDone?: () => void) => {
    setSaved(false);
    run(action, () => {
      setSaved(true);
      onDone?.();
    });
  };
  return { save, state: { pending, saved, error } };
}

type Props = { pending: boolean; saved: boolean; error?: string; label?: string; done?: string };

export function SaveRow({ pending, saved, error, label = "Lưu", done = "Đã lưu." }: Props) {
  return (
    <div className="space-y-2">
      <FormError message={error} />
      <Button type="submit" variant="outline" className="h-11 w-full" disabled={pending}>{pending ? "Đang lưu…" : label}</Button>
      {saved && <p role="status" className="text-sm">{done}</p>}
    </div>
  );
}

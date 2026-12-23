"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/lib/errors";

/** Chạy Server Action kèm trạng thái chờ và lỗi; `onDone` chỉ chạy khi thành công. */
export function useAction() {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const run = <T,>(action: () => Promise<ActionResult<T>>, onDone?: (data: T) => void) =>
    startTransition(async () => {
      const result = await action().catch(() => ({ ok: false, error: "Mất kết nối, thử lại nhé." }) as const);
      setError(result.ok ? undefined : result.error);
      if (result.ok) onDone?.(result.data);
    });
  return { run, pending, error };
}

"use client";

import { useId, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Ô nhập kèm nhãn và lỗi, dùng với `register()` của React Hook Form. */
export function TextField({ label, error, ...props }: ComponentProps<"input"> & { label: string; error?: string }) {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} className="h-11" aria-invalid={!!error} aria-describedby={error && `${id}-error`} {...props} />
      {error && <p id={`${id}-error`} className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

export function FormError({ message }: { message?: string }) {
  return message ? <p role="alert" className="text-sm text-destructive">{message}</p> : null;
}

"use client";

import { useId, type ComponentProps } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Select gốc của trình duyệt: trên điện thoại mở bộ chọn quen thuộc của máy. */
export function SelectField({ label, className, ...props }: ComponentProps<"select"> & { label: string }) {
  const id = useId();
  return (
    <div className={cn("min-w-0 space-y-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        className="h-11 w-full rounded-lg border bg-background px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        {...props}
      />
    </div>
  );
}

export function EffortOptions() {
  return [1, 2, 3, 4, 5].map((value) => (
    <option key={value} value={value}>
      {value} điểm{value === 1 ? " (nhẹ)" : value === 5 ? " (nặng)" : ""}
    </option>
  ));
}

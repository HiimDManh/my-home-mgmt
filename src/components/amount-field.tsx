"use client";

import { TextField } from "@/components/text-field";
import { formatNumber, parseAmount } from "@/lib/domain/money";

type Props = { label: string; value: number; onChange: (value: number) => void; error?: string; autoFocus?: boolean };

/** Ô nhập tiền: bàn phím số, tự thêm dấu chấm hàng nghìn. */
export function AmountField({ value, onChange, ...props }: Props) {
  return (
    <TextField
      {...props}
      inputMode="numeric"
      autoComplete="off"
      placeholder="0 ₫"
      value={value ? formatNumber(value) : ""}
      onChange={(event) => onChange(parseAmount(event.target.value))}
    />
  );
}

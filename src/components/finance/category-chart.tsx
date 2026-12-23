"use client";

import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatVnd } from "@/lib/domain/money";

type Row = { name: string; amount: number; previous: number };

/** Tháng này là màu nhấn, tháng trước là màu nền xám để so sánh. Bảng số đầy đủ nằm ngay dưới. */
export function CategoryChart({ rows, label, previousLabel }: { rows: Row[]; label: string; previousLabel: string }) {
  return (
    <figure className="space-y-3">
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-xs bg-primary" />{label}</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-xs bg-muted-foreground/50" />{previousLabel}</span>
      </figcaption>
      <div aria-hidden style={{ height: rows.length * 56 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 96, bottom: 0, left: 0 }} barGap={2} accessibilityLayer={false}>
            <XAxis type="number" hide domain={[0, "dataMax"]} />
            <YAxis type="category" dataKey="name" width={84} axisLine={false} tickLine={false} tick={{ fill: "var(--foreground)", fontSize: 13 }} />
            <Tooltip
              cursor={{ fill: "var(--muted)" }}
              content={({ active, payload }) => {
                const row = active ? (payload?.[0]?.payload as Row | undefined) : undefined;
                return row ? (
                  <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground">
                    <p className="font-medium">{row.name}</p>
                    <p>{label}: {formatVnd(row.amount)}</p>
                    <p className="text-muted-foreground">{previousLabel}: {formatVnd(row.previous)}</p>
                  </div>
                ) : null;
              }}
            />
            <Bar dataKey="amount" fill="var(--primary)" barSize={16} radius={[0, 4, 4, 0]} isAnimationActive={false}>
              <LabelList dataKey="amount" position="right" fill="var(--foreground)" fontSize={12} formatter={(value) => formatVnd(Number(value))} />
            </Bar>
            <Bar dataKey="previous" fill="var(--muted-foreground)" fillOpacity={0.5} barSize={8} radius={[0, 4, 4, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

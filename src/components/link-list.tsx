import type { Route } from "next";
import { ChevronRight } from "lucide-react";
import Link from "next/link";

export type LinkItem = { href: Route; title: string; note?: string; value?: string };

/** Danh sách mục dẫn tới màn khác: `note` nằm dưới tên, `value` nằm bên phải. */
export function LinkList({ items }: { items: LinkItem[] }) {
  return (
    <ul className="divide-y rounded-lg border">
      {items.map((item) => (
        <li key={item.href}>
          <Link href={item.href} className="flex min-h-12 items-center gap-3 rounded-lg px-4 py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
            <span className={item.value ? "shrink-0" : "min-w-0 flex-1"}>
              {item.title}
              {item.note && <span className="block text-xs text-muted-foreground">{item.note}</span>}
            </span>
            {item.value && <span className="min-w-0 flex-1 text-right text-sm text-muted-foreground tabular-nums">{item.value}</span>}
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

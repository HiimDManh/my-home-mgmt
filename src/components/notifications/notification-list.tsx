"use client";

import { useEffect, useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import { markAllRead } from "@/app/(tabs)/nha/thong-bao/actions";
import type { NotificationItem } from "@/lib/data/notifications";
import { notificationTime } from "@/lib/domain/notifications";
import { safePath } from "@/lib/domain/safe-path";

/** Mở trang là đánh dấu đã đọc; giữ danh sách ban đầu để vẫn thấy mục nào mới. */
export function NotificationList({ initial }: { initial: NotificationItem[] }) {
  const [items] = useState(initial);
  const hasUnread = items.some((item) => item.read_at === null);
  useEffect(() => {
    if (hasUnread) markAllRead().catch(console.error);
  }, [hasUnread]);

  return (
    <section aria-labelledby="recent" className="space-y-2">
      <h2 id="recent" className="font-medium">Gần đây</h2>
      {items.length === 0 && <p className="text-sm text-muted-foreground">Chưa có thông báo nào.</p>}
      {items.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={safePath(item.payload.url) as Route}
                className="block min-h-11 px-4 py-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
              >
                <span className={item.read_at === null ? "font-semibold" : "font-medium"}>
                  {item.payload.title}
                  {item.read_at === null && <span className="text-primary"> · Mới</span>}
                </span>
                <span className="block break-words">{item.payload.body}</span>
                <span className="block text-xs text-muted-foreground">{notificationTime(item.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

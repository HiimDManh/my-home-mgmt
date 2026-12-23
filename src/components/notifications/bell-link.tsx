import { Bell } from "lucide-react";
import Link from "next/link";

export function BellLink({ unread }: { unread: boolean }) {
  return (
    <Link
      href="/nha/thong-bao"
      aria-label={unread ? "Thông báo, có mục mới" : "Thông báo"}
      className="relative grid size-11 shrink-0 place-items-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Bell aria-hidden className="size-5" />
      {unread && <span aria-hidden className="absolute top-2 right-2 size-2.5 rounded-full border-2 border-background bg-destructive" />}
    </Link>
  );
}

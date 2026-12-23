"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { currentDevice, isStandalone } from "@/lib/pwa";

const KEY = "ios-hint-hidden";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const shouldShow = () => currentDevice().ios && !isStandalone() && localStorage.getItem(KEY) === null;

/** Chỉ hiện trên iPhone/iPad khi đang mở bằng trình duyệt; đóng rồi thì không hiện lại. */
export function IosHint() {
  const visible = useSyncExternalStore(subscribe, shouldShow, () => false);
  if (!visible) return null;
  return (
    <div className="flex items-center gap-2 rounded-lg border py-1 pr-1 pl-4 text-sm">
      <Link href="/nha/thong-bao" className="flex min-h-11 flex-1 items-center text-primary underline-offset-4 hover:underline">
        Thêm app vào màn hình chính để được nhắc việc
      </Link>
      <Button
        variant="ghost"
        className="size-11"
        aria-label="Đóng gợi ý"
        onClick={() => {
          localStorage.setItem(KEY, "1");
          listeners.forEach((listener) => listener());
        }}
      >
        <X aria-hidden />
      </Button>
    </div>
  );
}

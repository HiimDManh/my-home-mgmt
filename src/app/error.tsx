"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-5">
      <h1 className="text-2xl font-semibold">Chưa tải được trang</h1>
      <p className="text-sm text-muted-foreground">Kiểm tra mạng rồi thử lại.</p>
      <Button className="h-11" onClick={reset}>Thử lại</Button>
    </main>
  );
}

"use client";

import { useEffect, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase/browser";

let browserClient: QueryClient | undefined;

function getQueryClient() {
  if (typeof window === "undefined") return new QueryClient();
  return (browserClient ??= new QueryClient());
}

/** Bộ nhớ đệm phía trình duyệt, tự làm mới khi có người khác trong nhà thay đổi việc. */
export function QueryProvider({ children }: { children: ReactNode }) {
  const client = getQueryClient();

  useEffect(() => {
    const supabase = getBrowserClient();
    let timer: ReturnType<typeof setTimeout>;
    // Gộp loạt thay đổi (lưu một việc sinh tới 14 dòng) thành một lần tải lại.
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => client.invalidateQueries({ queryKey: ["board"] }), 200);
    };
    const channel = supabase
      .channel("chores")
      .on("postgres_changes", { event: "*", schema: "public", table: "chore_instances" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "swap_requests" }, refresh);
    let active = true;
    // Gửi token trước khi đăng ký để RLS áp dụng cho realtime.
    supabase.realtime.setAuth().then(() => {
      if (active) channel.subscribe((status) => status === "SUBSCRIBED" && refresh());
    });
    return () => {
      active = false;
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

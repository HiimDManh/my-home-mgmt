import { Suspense } from "react";
import { BottomNav } from "@/components/bottom-nav";
import { Loading } from "@/components/centered-page";
import { PwaSetup } from "@/components/notifications/pwa-setup";
import { QueryProvider } from "@/components/query-provider";

/** Khung 4 tab. Mỗi page tự gọi requireMember() vì layout không chạy lại khi đổi tab. */
export default function TabsLayout({ children }: LayoutProps<"/">) {
  return (
    <QueryProvider>
      <PwaSetup />
      <main className="mx-auto max-w-2xl space-y-6 px-5 pt-8 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </main>
      <Suspense>
        <BottomNav />
      </Suspense>
    </QueryProvider>
  );
}

import { Suspense, type ReactNode } from "react";

/** Khung cho các màn ngoài app: đăng nhập, tạo nhà, nhận lời mời. */
export function CenteredPage({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-10">
      <Suspense fallback={<Loading />}>{children}</Suspense>
    </main>
  );
}

export function Loading() {
  return <p role="status" className="py-10 text-center text-sm text-muted-foreground">Đang tải…</p>;
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="space-y-1">
      <h1 className="text-2xl font-semibold text-balance">{title}</h1>
      {children && <p className="text-sm text-muted-foreground">{children}</p>}
    </header>
  );
}

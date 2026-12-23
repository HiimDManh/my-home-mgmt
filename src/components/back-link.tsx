import type { Route } from "next";
import Link from "next/link";

export function BackLink({ href, children }: { href: Route; children: string }) {
  return (
    <Link href={href} className="inline-flex h-11 items-center text-sm text-primary underline-offset-4 hover:underline">
      ← {children}
    </Link>
  );
}

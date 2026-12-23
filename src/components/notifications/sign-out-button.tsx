"use client";

import { signOut } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import { getSubscription } from "@/lib/pwa";

/** Đăng xuất thì máy này thôi nhận thông báo của tài khoản cũ. */
export function SignOutButton() {
  const { run, pending } = useAction();
  const submit = () =>
    run(async () => {
      const subscription = await getSubscription().catch(() => null);
      await subscription?.unsubscribe().catch(() => false);
      await signOut(subscription?.endpoint);
      return { ok: true, data: undefined };
    });
  return <Button variant="outline" className="h-11 w-full" disabled={pending} onClick={submit}>Đăng xuất</Button>;
}

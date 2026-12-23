"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { sendMagicLink, signInWithGoogle } from "@/app/auth/actions";
import { FormError, TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { loginSchema } from "@/lib/schemas/household";

export function LoginForm({ next, initialError }: { next: string; initialError?: string }) {
  const [error, setError] = useState(initialError);
  const [sentTo, setSentTo] = useState<string>();
  const [pending, startTransition] = useTransition();
  const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: "" } });

  if (sentTo) {
    return (
      <div role="status" className="space-y-4">
        <p>
          Đã gửi link đăng nhập tới <strong className="font-medium break-all">{sentTo}</strong>. Mở email trên máy này và
          bấm vào link.
        </p>
        <Button variant="outline" className="h-11 w-full" onClick={() => setSentTo(undefined)}>
          Dùng email khác
        </Button>
      </div>
    );
  }

  const withEmail = form.handleSubmit((values) =>
    startTransition(async () => {
      const result = await sendMagicLink(next, values);
      if (result.ok) setSentTo(values.email);
      setError(result.ok ? undefined : result.error);
    }),
  );
  const withGoogle = () =>
    startTransition(async () => {
      const result = await signInWithGoogle(next);
      if (result && !result.ok) setError(result.error);
    });

  return (
    <div className="space-y-6">
      <Button className="h-11 w-full" disabled={pending} onClick={withGoogle}>
        Tiếp tục với Google
      </Button>
      <form onSubmit={withEmail} noValidate className="space-y-4 border-t pt-6">
        <TextField
          label="Hoặc nhận link qua email"
          type="email"
          autoComplete="email"
          placeholder="ban@gmail.com"
          error={form.formState.errors.email?.message}
          {...form.register("email")}
        />
        <Button type="submit" variant="outline" className="h-11 w-full" disabled={pending}>
          {pending ? "Đang gửi…" : "Gửi link đăng nhập"}
        </Button>
      </form>
      <FormError message={error} />
    </div>
  );
}

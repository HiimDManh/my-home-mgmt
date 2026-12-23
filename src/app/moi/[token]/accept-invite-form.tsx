"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { acceptInvite } from "@/app/household-actions";
import { FormError, TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { acceptInviteSchema } from "@/lib/schemas/household";

export function AcceptInviteForm({ token }: { token: string }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(acceptInviteSchema),
    defaultValues: { displayName: "" },
  });
  const submit = handleSubmit((values) =>
    startTransition(async () => {
      const result = await acceptInvite(token, values);
      if (result && !result.ok) setError(result.error);
    }),
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField label="Tên của bạn" autoComplete="given-name" error={formState.errors.displayName?.message} {...register("displayName")} />
      <FormError message={error} />
      <Button type="submit" className="h-11 w-full" disabled={pending}>
        {pending ? "Đang vào nhà…" : "Tham gia"}
      </Button>
    </form>
  );
}

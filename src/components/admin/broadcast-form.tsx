"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { sendBroadcast } from "@/app/(tabs)/nha/quan-tri/actions";
import { SaveRow, useSave } from "@/components/save-row";
import { FormError } from "@/components/text-field";
import { Label } from "@/components/ui/label";
import { broadcastSchema } from "@/lib/schemas/admin";

export function BroadcastForm() {
  const { save, state } = useSave();
  const { register, handleSubmit, reset, control, formState } = useForm({ resolver: zodResolver(broadcastSchema), defaultValues: { message: "" } });
  const length = useWatch({ control, name: "message" }).length;
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit((values) => save(() => sendBroadcast(values), reset))}>
      <div className="space-y-2">
        <Label htmlFor="message">Lời nhắn</Label>
        <textarea
          id="message"
          rows={4}
          maxLength={200}
          placeholder="Ví dụ: Tối nay 8 giờ họp nhà"
          className="w-full rounded-lg border bg-background px-3 py-2 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          {...register("message")}
        />
        <p className="text-right text-xs text-muted-foreground tabular-nums">{length}/200</p>
        <FormError message={formState.errors.message?.message} />
      </div>
      <SaveRow {...state} label="Gửi cho cả nhà" done="Đã gửi." />
    </form>
  );
}

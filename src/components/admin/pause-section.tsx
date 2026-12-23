"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { addPause, deletePause } from "@/app/(tabs)/nha/quan-tri/actions";
import { SaveRow, useSave } from "@/components/save-row";
import { FormError, TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import type { Pause } from "@/lib/data/admin";
import { dateRange } from "@/lib/domain/availability";
import type { DateString } from "@/lib/domain/dates";
import { pauseSchema } from "@/lib/schemas/admin";

export function PauseSection({ pauses, today }: { pauses: Pause[]; today: DateString }) {
  const { run, pending, error } = useAction();
  const { save, state } = useSave();
  const { register, handleSubmit, reset, getValues, setValue, formState } = useForm({
    resolver: zodResolver(pauseSchema),
    defaultValues: { startDate: today, endDate: today, reason: "" },
  });
  const { errors } = formState;

  return (
    <>
      <section aria-labelledby="pauses" className="space-y-2">
        <h2 id="pauses" className="font-medium">Đang và sắp tạm dừng</h2>
        {pauses.length === 0 && <p className="text-sm text-muted-foreground">Lịch đang chạy bình thường.</p>}
        {pauses.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {pauses.map((pause) => (
              <li key={pause.id} className="flex min-h-14 items-center gap-3 py-1.5 pr-1.5 pl-4 text-sm">
                <p className="min-w-0 flex-1 break-words">
                  {dateRange(pause.start_date, pause.end_date)}
                  {pause.reason && <span className="block text-xs text-muted-foreground">{pause.reason}</span>}
                </p>
                <Button variant="ghost" className="h-11 px-3" disabled={pending} aria-label={`Bỏ tạm dừng ${dateRange(pause.start_date, pause.end_date)}`} onClick={() => run(() => deletePause(pause.id))}>
                  Bỏ
                </Button>
              </li>
            ))}
          </ul>
        )}
        <FormError message={error} />
      </section>
      <section aria-labelledby="add-pause" className="space-y-3">
        <h2 id="add-pause" className="font-medium">Thêm đợt tạm dừng</h2>
        <form noValidate className="space-y-4" onSubmit={handleSubmit((values) => save(() => addPause(values), reset))}>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Từ ngày"
              type="date"
              min={today}
              error={errors.startDate?.message}
              {...register("startDate", {
                onChange: (event) => {
                  if (getValues("endDate") < event.target.value) setValue("endDate", event.target.value);
                },
              })}
            />
            <TextField label="Đến ngày" type="date" min={today} error={errors.endDate?.message} {...register("endDate")} />
          </div>
          <TextField label="Lý do" placeholder="Ví dụ: cả nhà về Tết" error={errors.reason?.message} {...register("reason")} />
          <SaveRow {...state} label="Tạm dừng và báo cả nhà" done="Đã tạm dừng." />
        </form>
      </section>
    </>
  );
}

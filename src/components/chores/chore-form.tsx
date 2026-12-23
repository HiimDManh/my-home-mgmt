"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { archiveChore, saveChore } from "@/app/(tabs)/viec-nha/actions";
import { EffortOptions, SelectField } from "@/components/select-field";
import { FormError, TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { WEEKDAYS, WEEKDAYS_SHORT, type DateString } from "@/lib/domain/dates";
import { parseRRule } from "@/lib/domain/recurrence";
import type { ActionResult } from "@/lib/errors";
import { choreSchema, type ChoreInput } from "@/lib/schemas/chore";

export type Member = { id: string; display_name: string };
export type Chore = {
  id: string;
  title: string;
  effort: number;
  rrule: string;
  start_date: DateString;
  fixed_assignee_id: string | null;
};

function defaults(chore: Chore | undefined, members: Member[], today: DateString): ChoreInput {
  const rule = chore && parseRRule(chore.rrule);
  return {
    title: chore?.title ?? "",
    effort: chore?.effort ?? 2,
    kind: rule?.kind ?? "daily",
    days: rule?.kind === "weekly" ? rule.days : [],
    every: rule?.kind === "interval" ? rule.every : 3,
    day: rule?.kind === "monthly" ? rule.day : 1,
    startDate: chore?.start_date ?? today,
    // Người phụ trách cũ đã rời nhà thì coi như chưa chọn.
    fixedAssigneeId: members.find((member) => member.id === chore?.fixed_assignee_id)?.id ?? null,
  };
}

type Props = { chore?: Chore; members: Member[]; showPoints: boolean; today: DateString; onClose: () => void };

export function ChoreForm({ chore, members, showPoints, today, onClose }: Props) {
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, control, setValue, resetField, formState } = useForm({
    resolver: zodResolver(choreSchema),
    defaultValues: defaults(chore, members, today),
  });
  const { errors, isSubmitted } = formState;
  const [kind, days] = useWatch({ control, name: ["kind", "days"] });

  const submit = (action: () => Promise<ActionResult>) =>
    startTransition(async () => {
      const result = await action().catch(() => ({ ok: false, error: "Mất kết nối, thử lại nhé." }) as const);
      if (result.ok) onClose();
      else setError(result.error);
    });
  // Ô số bị ẩn mà còn trống sẽ chặn lưu trong im lặng, nên trả về giá trị ban đầu khi đổi kiểu lặp.
  const resetHidden = () => {
    resetField("every");
    resetField("day");
    resetField("startDate");
  };
  const toggleDay = (day: number) =>
    setValue("days", days.includes(day) ? days.filter((item) => item !== day) : [...days, day], { shouldValidate: isSubmitted });

  return (
    <form onSubmit={handleSubmit((values) => submit(() => saveChore(chore?.id ?? null, values)))} noValidate className="space-y-4">
      <TextField label="Tên việc" error={errors.title?.message} {...register("title")} />
      <div className="grid grid-cols-2 gap-3">
        {showPoints && (
          <SelectField label="Công sức" {...register("effort", { valueAsNumber: true })}>
            <EffortOptions />
          </SelectField>
        )}
        <SelectField label="Lặp lại" {...register("kind", { onChange: resetHidden })}>
          <option value="daily">Hằng ngày</option>
          <option value="weekly">Theo thứ</option>
          <option value="interval">Mỗi N ngày</option>
          <option value="monthly">Hằng tháng</option>
        </SelectField>
      </div>

      {kind === "weekly" && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Các thứ trong tuần</legend>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS_SHORT.map((label, day) => (
              <Button
                key={label}
                type="button"
                variant={days.includes(day) ? "default" : "outline"}
                aria-pressed={days.includes(day)}
                aria-label={WEEKDAYS[day]}
                className="h-11 px-0"
                onClick={() => toggleDay(day)}
              >
                {label}
              </Button>
            ))}
          </div>
          <FormError message={errors.days?.message} />
        </fieldset>
      )}
      {kind === "interval" && (
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Cách mấy ngày" type="number" inputMode="numeric" min={2} max={90} error={errors.every?.message} {...register("every", { valueAsNumber: true })} />
          <TextField label="Bắt đầu từ" type="date" error={errors.startDate?.message} {...register("startDate")} />
        </div>
      )}
      {kind === "monthly" && (
        <TextField label="Ngày trong tháng (tháng ngắn lấy ngày cuối)" type="number" inputMode="numeric" min={1} max={31} error={errors.day?.message} {...register("day", { valueAsNumber: true })} />
      )}

      <SelectField label="Người phụ trách cố định" {...register("fixedAssigneeId", { setValueAs: (value) => value || null })}>
        <option value="">Không, ai rảnh thì nhận</option>
        {members.map((member) => (
          <option key={member.id} value={member.id}>{member.display_name}</option>
        ))}
      </SelectField>

      <FormError message={error} />
      <Button type="submit" className="h-11 w-full" disabled={pending}>Lưu</Button>
      {chore && (
        <Button
          type="button"
          variant="destructive"
          className="h-auto min-h-11 w-full whitespace-normal"
          disabled={pending}
          onClick={() => (confirming ? submit(() => archiveChore(chore.id)) : setConfirming(true))}
        >
          {confirming ? "Bấm lần nữa để ngừng (lịch sử vẫn giữ)" : "Ngừng việc này"}
        </Button>
      )}
    </form>
  );
}

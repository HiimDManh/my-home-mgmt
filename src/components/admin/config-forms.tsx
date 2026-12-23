"use client";

import { useOptimistic, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { saveConfig } from "@/app/(tabs)/nha/quan-tri/actions";
import { AmountField } from "@/components/amount-field";
import { SaveRow, useSave } from "@/components/save-row";
import { SelectField } from "@/components/select-field";
import { FormError, TextField } from "@/components/text-field";
import { ToggleRow } from "@/components/toggle-row";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAction } from "@/components/use-action";
import { WEEKDAYS } from "@/lib/domain/dates";
import { configSchemas, type ConfigKey, type ConfigValue } from "@/lib/schemas/config";

type Props<K extends ConfigKey> = { value: ConfigValue<K>; version: number };

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div>
        <h2 id={id} className="font-medium">{title}</h2>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  );
}

const FEATURES: [keyof ConfigValue<"features">, string, string][] = [
  ["fund", "Quỹ chung", "Góp quỹ và trả tiền từ quỹ. Tắt thì số dư và lịch sử vẫn được giữ"],
  ["effort_points", "Chấm điểm công sức", "Việc nặng tính nhiều điểm hơn. Tắt thì mỗi việc tính như nhau"],
  ["swap_approval", "Duyệt đổi việc", "Nhờ làm hộ phải được người quản lý lịch duyệt"],
  ["shopping", "Danh sách mua sắm", "Ghi món cần mua và ghi tiền khi mua xong"],
  ["morning_digest", "Tóm tắt buổi sáng", "Gửi cho mỗi người việc hôm nay và việc quá hạn"],
];

export function FeatureToggles({ value, version }: Props<"features">) {
  const [shown, setShown] = useOptimistic(value);
  const { run, pending, error } = useAction();
  return (
    <Section id="features" title="Tính năng">
      <ul className="divide-y rounded-lg border">
        {FEATURES.map(([key, label, note]) => (
          <ToggleRow
            key={key}
            label={label}
            note={note}
            checked={shown[key]}
            disabled={pending}
            onChange={(checked) =>
              run(() => {
                const next = { ...shown, [key]: checked };
                setShown(next);
                return saveConfig("features", version, next);
              })
            }
          />
        ))}
      </ul>
      <FormError message={error} />
    </Section>
  );
}

const BILL_DAYS = [7, 5, 3, 2, 1, 0];

export function ScheduleForm({ value, version }: Props<"schedule">) {
  const { save, state } = useSave();
  const { register, handleSubmit, control, setValue, formState } = useForm({ resolver: zodResolver(configSchemas.schedule), values: value });
  const { errors } = formState;
  const days = useWatch({ control, name: "bill_reminder_days" }) ?? [];
  const toggle = (day: number) =>
    setValue("bill_reminder_days", (days.includes(day) ? days.filter((item) => item !== day) : [...days, day]).sort((a, b) => b - a), { shouldValidate: true });

  return (
    <Section id="schedule" title="Lịch chạy" note="App tự chia việc cho chu kỳ kế tiếp, chờ duyệt tới hạn rồi tự chốt.">
      <form noValidate className="space-y-4" onSubmit={handleSubmit((values) => save(() => saveConfig("schedule", version, values)))}>
        <div className="grid grid-cols-2 gap-3">
          <SelectField label="Chu kỳ phân công" {...register("cycle_weeks", { valueAsNumber: true })}>
            <option value={1}>Mỗi tuần</option>
            <option value={2}>Hai tuần một lần</option>
          </SelectField>
          <SelectField label="Chạy vào" {...register("run_dow", { valueAsNumber: true })}>
            {WEEKDAYS.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
          </SelectField>
          <TextField label="Giờ chạy" type="time" error={errors.run_at?.message} {...register("run_at")} />
          <TextField label="Tự chốt lúc" type="time" error={errors.approve_by?.message} {...register("approve_by")} />
          <TextField label="Tóm tắt sáng" type="time" error={errors.morning_digest_at?.message} {...register("morning_digest_at")} />
          <TextField label="Nhắc buổi tối" type="time" error={errors.chore_reminder_at?.message} {...register("chore_reminder_at")} />
        </div>
        <p className="text-xs text-muted-foreground">Chu kỳ kết thúc vào ngày chạy. Tự chốt sớm hơn giờ chạy thì hiểu là hôm sau.</p>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Nhắc hoá đơn trước hạn</legend>
          <div className="grid grid-cols-3 gap-2">
            {[...new Set([...BILL_DAYS, ...value.bill_reminder_days])].sort((a, b) => b - a).map((day) => (
              <Button key={day} type="button" variant={days.includes(day) ? "default" : "outline"} aria-pressed={days.includes(day)} className="h-11 px-2" onClick={() => toggle(day)}>
                {day === 0 ? "Đúng hạn" : `${day} ngày`}
              </Button>
            ))}
          </div>
          <FormError message={errors.bill_reminder_days?.message} />
        </fieldset>
        <SaveRow {...state} label="Lưu lịch chạy" />
      </form>
    </Section>
  );
}

export function QuietForm({ value, version }: Props<"quiet_hours">) {
  const { save, state } = useSave();
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(configSchemas.quiet_hours), values: value });
  return (
    <Section id="quiet" title="Giờ yên lặng" note="Thông báo phát sinh trong khoảng này dời tới lúc kết thúc. Đặt hai giờ bằng nhau để tắt.">
      <form noValidate className="space-y-4" onSubmit={handleSubmit((values) => save(() => saveConfig("quiet_hours", version, values)))}>
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Từ" type="time" error={formState.errors.from?.message} {...register("from")} />
          <TextField label="Đến" type="time" error={formState.errors.to?.message} {...register("to")} />
        </div>
        <SaveRow {...state} label="Lưu giờ yên lặng" />
      </form>
    </Section>
  );
}

export function ExpenseRulesForm({ value, version, showFund }: Props<"expense_rules"> & { showFund: boolean }) {
  const { save, state } = useSave();
  const { register, handleSubmit, control, formState } = useForm({ resolver: zodResolver(configSchemas.expense_rules), values: value });
  const { errors } = formState;
  const categoryError = errors.categories?.message ?? errors.categories?.root?.message ?? (Array.isArray(errors.categories) ? errors.categories.find(Boolean)?.message : undefined);
  return (
    <Section id="rules" title="Chi tiêu">
      <form noValidate className="space-y-4" onSubmit={handleSubmit((values) => save(() => saveConfig("expense_rules", version, values)))}>
        <SelectField label="Cách chia mặc định" {...register("default_split")}>
          <option value="equal">Chia đều</option>
          <option value="ratio">Theo tỷ lệ</option>
          <option value="exact">Theo số tiền</option>
        </SelectField>
        {showFund && (
          <Controller
            control={control}
            name="fund_monthly_vnd"
            render={({ field }) => (
              <AmountField label="Mức góp quỹ mỗi người, mỗi tháng" value={field.value ?? 0} onChange={field.onChange} error={errors.fund_monthly_vnd?.message} />
            )}
          />
        )}
        <Controller
          control={control}
          name="categories"
          render={({ field }) => (
            <div className="space-y-2">
              <Label htmlFor="categories">Danh mục chi, mỗi dòng một mục</Label>
              <textarea
                id="categories"
                rows={6}
                aria-invalid={!!categoryError}
                className="w-full rounded-lg border bg-background px-3 py-2 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                value={(field.value ?? []).join("\n")}
                onChange={(event) => field.onChange(event.target.value.split("\n"))}
                onBlur={() => field.onChange((field.value ?? []).map((item) => item.trim()).filter(Boolean))}
              />
              <FormError message={categoryError} />
              <p className="text-xs text-muted-foreground">Mục đầu tiên được chọn sẵn. Khoản chi cũ giữ nguyên danh mục.</p>
            </div>
          )}
        />
        <SaveRow {...state} label="Lưu quy tắc chi tiêu" />
      </form>
    </Section>
  );
}

const WEIGHTS: [keyof ConfigValue<"algorithm">, string][] = [
  ["balance", "Bù cho người làm ít hơn trong 4 tuần qua (0–5)"],
  ["repeat", "Tránh giao lại việc vừa làm kỳ trước (0–10)"],
  ["like", "Ưu tiên việc người đó thích (0–10)"],
  ["dislike", "Tránh việc người đó không thích (0–10)"],
];

export function AlgorithmForm({ value, version }: Props<"algorithm">) {
  const { save, state } = useSave();
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(configSchemas.algorithm), values: value });
  return (
    <Section id="algorithm" title="Cách chia việc" note="Số càng lớn thì yếu tố đó càng quan trọng, 0 là bỏ qua. Không rõ thì giữ mặc định: 0,5 · 2 · 1 · 2.">
      <form noValidate className="space-y-4" onSubmit={handleSubmit((values) => save(() => saveConfig("algorithm", version, values)))}>
        {WEIGHTS.map(([key, label]) => {
          // Việc thích làm giảm "chi phí" nên lưu số âm; người dùng chỉ thấy số dương.
          const sign = key === "like" ? -1 : 1;
          return (
            <Controller
              key={key}
              control={control}
              name={key}
              render={({ field }) => (
                <TextField
                  label={label}
                  type="number"
                  inputMode="decimal"
                  step={0.5}
                  min={0}
                  error={formState.errors[key]?.message}
                  value={field.value === undefined || Number.isNaN(field.value) ? "" : Math.abs(field.value)}
                  onChange={(event) => field.onChange(event.target.value === "" ? NaN : event.target.valueAsNumber * sign)}
                />
              )}
            />
          );
        })}
        <SaveRow {...state} label="Lưu cách chia việc" />
      </form>
    </Section>
  );
}

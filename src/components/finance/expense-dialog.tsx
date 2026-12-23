"use client";

import { useState, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { deleteExpense, saveExpense } from "@/app/(tabs)/chi-tieu/actions";
import { AmountField } from "@/components/amount-field";
import { SelectField } from "@/components/select-field";
import { FormError, TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAction } from "@/components/use-action";
import type { Expense, FinanceContext } from "@/lib/data/finance";
import type { DateString } from "@/lib/domain/dates";
import type { ActionResult } from "@/lib/errors";
import { formatNumber, formatVnd, parseAmount } from "@/lib/domain/money";
import { computeSplit } from "@/lib/domain/split";
import { expenseSchema, type ExpenseInput } from "@/lib/schemas/expense";

export function AddExpenseButton({ context, today }: { context: FinanceContext; today: DateString }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button className="h-11 px-4" />}>
        <Plus aria-hidden /> Ghi khoản chi
      </DialogTrigger>
      <ExpenseDialogContent title="Ghi khoản chi">
        <ExpenseForm context={context} today={today} onDone={() => setOpen(false)} />
      </ExpenseDialogContent>
    </Dialog>
  );
}

export function ExpenseDialogContent({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <DialogHeader className="pr-10">
        <DialogTitle className="leading-snug break-words">{title}</DialogTitle>
      </DialogHeader>
      {children}
    </DialogContent>
  );
}

function defaults({ meId, members, rules }: FinanceContext, today: DateString, expense?: Expense, note = ""): ExpenseInput {
  const splitOf = (id: string) => expense?.expense_splits.find((split) => split.member_id === id);
  return {
    amount: expense?.amount_vnd ?? 0,
    category: expense?.category ?? rules.categories[0],
    note: expense?.note ?? note,
    payerId: expense ? expense.payer_id : meId,
    spentAt: expense?.spent_at ?? today,
    splitType: expense?.split_type ?? rules.default_split,
    parts: members
      .filter((member) => member.active || splitOf(member.id))
      .map((member) => ({
        memberId: member.id,
        included: expense ? !!splitOf(member.id) : true,
        weight: splitOf(member.id)?.weight ?? (expense?.split_type === "ratio" ? 0 : 1),
        amount: splitOf(member.id)?.share_vnd ?? 0,
      })),
  };
}

type FormProps = {
  context: FinanceContext;
  today: DateString;
  expense?: Expense;
  /** Ghi chú điền sẵn cho khoản mới. */
  note?: string;
  /** Mặc định là tạo hoặc sửa khoản chi. */
  save?: (values: ExpenseInput) => Promise<ActionResult>;
  onDone: () => void;
};

export function ExpenseForm({ context, today, expense, note, onDone, save = (values) => saveExpense(expense?.id ?? null, values) }: FormProps) {
  const { meId, members, rules, can } = context;
  const { run, pending, error } = useAction();
  const { register, control, handleSubmit, setValue, formState } = useForm({
    resolver: zodResolver(expenseSchema),
    defaultValues: defaults(context, today, expense, note),
  });
  const { errors, isSubmitted } = formState;
  const [amount, payerId, splitType, parts] = useWatch({ control, name: ["amount", "payerId", "splitType", "parts"] });

  const nameOf = (id: string) => (id === meId ? "Tôi" : (members.find((member) => member.id === id)?.display_name ?? ""));
  const preview = computeSplit({ type: splitType, amount, payerId, parts });
  const shareOf = (id: string) => (preview.ok ? (preview.shares.find((item) => item.memberId === id)?.share ?? 0) : 0);
  const setPart = (index: number, change: Partial<ExpenseInput["parts"][number]>) =>
    setValue("parts", parts.map((part, i) => (i === index ? { ...part, ...change } : part)), { shouldValidate: isSubmitted });

  const payers = members.filter((member) => member.id === expense?.payer_id || (member.active && (can.expenses || member.id === meId)));
  const categories = [...new Set([...rules.categories, ...(expense ? [expense.category] : [])])];

  return (
    <form onSubmit={handleSubmit((values) => run(() => save(values), onDone))} noValidate className="space-y-4">
      <Controller
        control={control}
        name="amount"
        render={({ field }) => (
          <AmountField label="Số tiền" autoFocus value={field.value} onChange={field.onChange} error={errors.amount?.message} />
        )}
      />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Danh mục" {...register("category")}>
          {categories.map((name) => <option key={name}>{name}</option>)}
        </SelectField>
        <TextField label="Ghi chú" placeholder="Không bắt buộc" error={errors.note?.message} {...register("note")} />
      </div>

      <details open={!!expense} className="rounded-lg border">
        <summary className="flex min-h-11 cursor-pointer items-center rounded-lg px-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          {payerId === null ? "Trả từ quỹ chung" : `${nameOf(payerId)} trả`}, chia {splitType === "equal" ? "đều" : splitType === "ratio" ? "theo tỷ lệ" : "theo số tiền"}
        </summary>
        <div className="space-y-4 border-t p-3">
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Người trả" {...register("payerId", { setValueAs: (value) => value || null })}>
              {payers.map((member) => <option key={member.id} value={member.id}>{nameOf(member.id)}</option>)}
              {(can.fund || payerId === null) && <option value="">Quỹ chung</option>}
            </SelectField>
            <TextField label="Ngày chi" type="date" max={today} error={errors.spentAt?.message} {...register("spentAt")} />
          </div>
          <SelectField label="Cách chia" {...register("splitType")}>
            <option value="equal">Chia đều</option>
            <option value="ratio">Theo tỷ lệ</option>
            <option value="exact">Theo số tiền</option>
          </SelectField>
          <ul className="divide-y">
            {parts.map((part, index) => (
              <li key={part.memberId} className="flex min-h-12 items-center gap-3">
                {splitType === "equal" ? (
                  <label className="flex min-h-11 flex-1 items-center gap-3">
                    <input type="checkbox" className="size-5 accent-primary" checked={part.included} onChange={(event) => setPart(index, { included: event.target.checked })} />
                    {nameOf(part.memberId)}
                  </label>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate">{nameOf(part.memberId)}</span>
                    <Input
                      inputMode="numeric"
                      autoComplete="off"
                      className="h-11 w-28 text-right"
                      aria-label={`${splitType === "ratio" ? "Tỷ lệ" : "Số tiền"} của ${nameOf(part.memberId)}`}
                      value={splitType === "ratio" ? part.weight : part.amount ? formatNumber(part.amount) : ""}
                      placeholder="0"
                      onChange={(event) => {
                        const value = parseAmount(event.target.value);
                        setPart(index, splitType === "ratio" ? { weight: Math.min(value, 1000) } : { amount: value });
                      }}
                    />
                  </>
                )}
                {splitType !== "exact" && (
                  <span className="w-24 shrink-0 text-right text-muted-foreground tabular-nums">{formatVnd(shareOf(part.memberId))}</span>
                )}
              </li>
            ))}
          </ul>
          {splitType === "exact" && amount > 0 && !preview.ok && !errors.splitType && (
            <p className="text-muted-foreground">{preview.error}</p>
          )}
        </div>
      </details>

      <FormError message={errors.splitType?.message ?? error} />
      <Button type="submit" className="h-11 w-full" disabled={pending}>{pending ? "Đang lưu…" : "Lưu"}</Button>
      {expense && <DeleteExpenseButton expense={expense} onDone={onDone} />}
    </form>
  );
}

function DeleteExpenseButton({ expense, onDone }: { expense: Expense; onDone: () => void }) {
  const { run, pending, error } = useAction();
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="destructive"
        className="h-auto min-h-11 w-full whitespace-normal"
        disabled={pending}
        onClick={() => (confirming ? run(() => deleteExpense(expense.id), onDone) : setConfirming(true))}
      >
        {confirming ? "Bấm lần nữa để xoá" : "Xoá khoản chi"}
      </Button>
      <FormError message={error} />
    </>
  );
}

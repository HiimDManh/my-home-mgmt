"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowUp, Plus } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { archiveBill, payBill, saveBill } from "@/app/(tabs)/chi-tieu/actions";
import { AmountField } from "@/components/amount-field";
import { SelectField } from "@/components/select-field";
import { FormError, TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAction } from "@/components/use-action";
import type { Bill, BillCycle, FinanceContext } from "@/lib/data/finance";
import { diffDays, monthLabel, monthOf, shortDate, type DateString } from "@/lib/domain/dates";
import { formatVnd, parseAmount } from "@/lib/domain/money";
import { billSchema, payBillSchema } from "@/lib/schemas/expense";
import { cn } from "@/lib/utils";

function dueText(cycle: BillCycle, today: DateString) {
  if (cycle.paid_at) return "Đã đóng";
  const days = diffDays(today, cycle.due_date);
  if (days < 0) return `Quá hạn ${-days} ngày`;
  if (days === 0) return "Hạn hôm nay";
  return `Hạn ${shortDate(cycle.due_date)}, còn ${days} ngày`;
}

export function CycleList({ cycles, context, today }: { cycles: BillCycle[]; context: FinanceContext; today: DateString }) {
  const [paying, setPaying] = useState<BillCycle>();
  const { meId, members, can } = context;
  const nameOf = (id: string | null) => (id === meId ? "Bạn" : (members.find((member) => member.id === id)?.display_name ?? "Chưa có người"));

  return (
    <>
      <ul className="divide-y rounded-lg border">
        {cycles.map((cycle) => (
          <li key={cycle.id} className="flex min-h-16 items-center justify-between gap-4 px-4 py-2">
            <div className="min-w-0">
              <p className="break-words">{cycle.bills.title}</p>
              <p className={cn("text-xs text-muted-foreground", !cycle.paid_at && cycle.due_date < today && "font-medium text-destructive")}>
                {dueText(cycle, today)}
              </p>
              <p className="text-xs text-muted-foreground">{nameOf(cycle.assignee_id)} phụ trách · {monthLabel(monthOf(cycle.period))}</p>
            </div>
            <div className="shrink-0 space-y-1 text-right">
              {(cycle.amount_vnd ?? cycle.bills.est_amount) !== null && (
                <p className="text-sm tabular-nums">{cycle.paid_at ? "" : "≈ "}{formatVnd((cycle.amount_vnd ?? cycle.bills.est_amount)!)}</p>
              )}
              {!cycle.paid_at && (cycle.assignee_id === meId || can.bills) && (
                <Button variant="outline" className="h-11 px-4" aria-label={`Đã đóng: ${cycle.bills.title}`} onClick={() => setPaying(cycle)}>Đã đóng</Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={!!paying} onOpenChange={(open) => !open && setPaying(undefined)}>
        {paying && (
          <DialogContent>
            <DialogHeader className="pr-10"><DialogTitle>Đã đóng {paying.bills.title}</DialogTitle></DialogHeader>
            <PayBillForm cycle={paying} payer={nameOf(paying.assignee_id ?? meId)} canFund={can.fund} today={today} onDone={() => setPaying(undefined)} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function PayBillForm({ cycle, payer, canFund, today, onDone }: { cycle: BillCycle; payer: string; canFund: boolean; today: DateString; onDone: () => void }) {
  const { run, pending, error } = useAction();
  const { register, control, handleSubmit, formState } = useForm({
    resolver: zodResolver(payBillSchema),
    defaultValues: { amount: cycle.bills.est_amount ?? 0, spentAt: today, fromFund: false },
  });
  return (
    <form onSubmit={handleSubmit((values) => run(() => payBill(cycle.id, values), onDone))} noValidate className="space-y-4">
      <Controller control={control} name="amount" render={({ field }) => (
        <AmountField label="Số tiền trên hoá đơn" autoFocus value={field.value} onChange={field.onChange} error={formState.errors.amount?.message} />
      )} />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Tiền từ đâu" {...register("fromFund", { setValueAs: (value) => value === true || value === "true" })}>
          <option value="false">{payer} ứng</option>
          {canFund && <option value="true">Quỹ chung</option>}
        </SelectField>
        <TextField label="Ngày đóng" type="date" max={today} error={formState.errors.spentAt?.message} {...register("spentAt")} />
      </div>
      <FormError message={error} />
      <Button type="submit" className="h-11 w-full" disabled={pending}>{pending ? "Đang lưu…" : "Lưu và chia tiền"}</Button>
    </form>
  );
}

export function BillManager({ bills, context }: { bills: Bill[]; context: FinanceContext }) {
  const [editing, setEditing] = useState<Bill | "new">();
  const nameOf = (id: string) => context.members.find((member) => member.id === id)?.display_name;
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-medium">Hoá đơn định kỳ</h2>
        <Button variant="outline" className="h-11 px-4" onClick={() => setEditing("new")}><Plus aria-hidden /> Thêm</Button>
      </div>
      {bills.length === 0 ? (
        <p className="text-sm text-muted-foreground">Thêm điện, nước, internet để app nhắc hạn và xoay người đóng.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {bills.map((bill) => (
            <li key={bill.id}>
              <button type="button" onClick={() => setEditing(bill)} className="min-h-14 w-full rounded-lg px-4 py-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
                <span className="block break-words">{bill.title}</span>
                <span className="block text-xs text-muted-foreground">Hạn ngày {bill.due_day} · {bill.rotation.map(nameOf).filter(Boolean).join(" → ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(undefined)}>
        {editing && (
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <DialogHeader><DialogTitle>{editing === "new" ? "Thêm hoá đơn" : "Sửa hoá đơn"}</DialogTitle></DialogHeader>
            <BillForm bill={editing === "new" ? undefined : editing} context={context} onDone={() => setEditing(undefined)} />
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}

function BillForm({ bill, context, onDone }: { bill?: Bill; context: FinanceContext; onDone: () => void }) {
  const { run, pending, error } = useAction();
  const [confirming, setConfirming] = useState(false);
  const members = context.members.filter((member) => member.active);
  const activeIds = members.map((member) => member.id);
  const { register, control, handleSubmit, setValue, formState } = useForm({
    resolver: zodResolver(billSchema),
    defaultValues: {
      title: bill?.title ?? "",
      category: bill?.category ?? context.rules.categories.find((name) => name === "Điện nước") ?? context.rules.categories[0],
      estAmount: bill?.est_amount ?? 0,
      dueDay: bill?.due_day ?? 10,
      rotation: bill ? bill.rotation.filter((id) => activeIds.includes(id)) : activeIds,
      splitRule: bill?.split_rule ?? { type: "equal" as const },
    },
  });
  const { errors, isSubmitted } = formState;
  const [rotation, rule] = useWatch({ control, name: ["rotation", "splitRule"] });
  const categories = [...new Set([...context.rules.categories, ...(bill ? [bill.category] : [])])];
  const setRotation = (next: string[]) => setValue("rotation", next, { shouldValidate: isSubmitted });
  const moveUp = (index: number) =>
    setRotation(rotation.map((id, i) => (i === index - 1 ? rotation[index] : i === index ? rotation[index - 1] : id)));
  // Người trong vòng xoay theo thứ tự, rồi tới người chưa chọn.
  const ordered = [...rotation, ...activeIds.filter((id) => !rotation.includes(id))];
  const nameOf = (id: string) => members.find((member) => member.id === id)?.display_name ?? "";

  return (
    <form onSubmit={handleSubmit((values) => run(() => saveBill(bill?.id ?? null, values), onDone))} noValidate className="space-y-4">
      <TextField label="Tên hoá đơn" placeholder="Tiền điện" error={errors.title?.message} {...register("title")} />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Danh mục" {...register("category")}>
          {categories.map((name) => <option key={name}>{name}</option>)}
        </SelectField>
        <TextField label="Hạn ngày" type="number" inputMode="numeric" min={1} max={31} error={errors.dueDay?.message} {...register("dueDay", { valueAsNumber: true })} />
      </div>
      <Controller control={control} name="estAmount" render={({ field }) => (
        <AmountField label="Ước tính mỗi tháng (không bắt buộc)" value={field.value} onChange={field.onChange} error={errors.estAmount?.message} />
      )} />

      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">Thứ tự người đóng, mỗi tháng một người</legend>
        <ul className="divide-y">
          {ordered.map((id) => {
            const index = rotation.indexOf(id);
            return (
              <li key={id} className="flex min-h-12 items-center gap-2">
                <label className="flex min-h-11 flex-1 items-center gap-3">
                  <input type="checkbox" className="size-5 accent-primary" checked={index >= 0} onChange={(event) => setRotation(event.target.checked ? [...rotation, id] : rotation.filter((item) => item !== id))} />
                  {index >= 0 && `${index + 1}. `}{nameOf(id)}
                </label>
                {index > 0 && (
                  <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Đưa ${nameOf(id)} lên trước`} onClick={() => moveUp(index)}>
                    <ArrowUp aria-hidden />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        <FormError message={errors.rotation?.message} />
      </fieldset>

      <SelectField
        label="Cách chia"
        value={rule.type}
        onChange={(event) =>
          setValue("splitRule", event.target.value === "ratio" ? { type: "ratio", weights: Object.fromEntries(activeIds.map((id) => [id, 1])) } : { type: "equal" }, { shouldValidate: isSubmitted })
        }
      >
        <option value="equal">Chia đều cả nhà</option>
        <option value="ratio">Theo tỷ lệ</option>
      </SelectField>
      {rule.type === "ratio" && (
        <ul className="space-y-2">
          {members.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-4">
              {member.display_name}
              <Input
                inputMode="numeric"
                className="h-11 w-24 text-right"
                aria-label={`Tỷ lệ của ${member.display_name}`}
                value={rule.weights[member.id] ?? 0}
                onChange={(event) =>
                  setValue("splitRule", { type: "ratio", weights: { ...rule.weights, [member.id]: Math.min(parseAmount(event.target.value), 1000) } }, { shouldValidate: isSubmitted })
                }
              />
            </li>
          ))}
        </ul>
      )}
      <FormError message={errors.splitRule?.message ?? error} />
      <Button type="submit" className="h-11 w-full" disabled={pending}>Lưu</Button>
      {bill && (
        <Button type="button" variant="destructive" className="h-auto min-h-11 w-full whitespace-normal" disabled={pending} onClick={() => (confirming ? run(() => archiveBill(bill.id), onDone) : setConfirming(true))}>
          {confirming ? "Bấm lần nữa để ngừng (kỳ đã đóng vẫn giữ)" : "Ngừng hoá đơn này"}
        </Button>
      )}
    </form>
  );
}

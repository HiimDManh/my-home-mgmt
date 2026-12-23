"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { addAvailability, deleteAvailability, releaseChores, type Conflict } from "@/app/(tabs)/nha/lich-rieng/actions";
import { SelectField } from "@/components/select-field";
import { FormError, TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAction } from "@/components/use-action";
import type { Availability, PlanningMember } from "@/lib/data/planning";
import { AVAILABILITY_LABEL, AVAILABILITY_TYPES, dateRange } from "@/lib/domain/availability";
import { relativeDay, type DateString } from "@/lib/domain/dates";
import { availabilitySchema } from "@/lib/schemas/planning";

type Props = { meId: string; canManage: boolean; today: DateString; members: PlanningMember[]; items: Availability[] };

export function AvailabilitySection({ meId, canManage, today, members, items }: Props) {
  const [open, setOpen] = useState(false);
  const { run, pending, error } = useAction();
  const nameOf = (id: string) => (id === meId ? "Bạn" : (members.find((member) => member.id === id)?.display_name ?? "Người đã rời nhà"));

  return (
    <section aria-labelledby="availability" className="space-y-2">
      <div className="flex items-center justify-between gap-4">
        <h2 id="availability" className="font-medium">Ai vắng, ai bận</h2>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger render={<Button className="h-11 px-4" />}>Báo vắng</DialogTrigger>
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <AvailabilityForm meId={meId} canManage={canManage} today={today} members={members} onDone={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
      </div>
      <FormError message={error} />
      {items.length === 0 && <p className="text-sm text-muted-foreground">Sắp tới cả nhà đều có mặt.</p>}
      {items.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {items.map((item) => (
            <li key={item.id} className="flex min-h-14 items-center gap-3 py-1.5 pr-1.5 pl-4 text-sm">
              <p className="min-w-0 flex-1 break-words">
                {nameOf(item.member_id)} · {AVAILABILITY_LABEL[item.type]} {dateRange(item.start_date, item.end_date)}
                {item.note && <span className="block text-xs text-muted-foreground">{item.note}</span>}
              </p>
              {(item.member_id === meId || canManage) && (
                <Button variant="ghost" className="h-11 px-3" disabled={pending} aria-label={`Xoá lịch vắng ${nameOf(item.member_id)} ${dateRange(item.start_date, item.end_date)}`} onClick={() => run(() => deleteAvailability(item.id))}>
                  Xoá
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AvailabilityForm({ meId, canManage, today, members, onDone }: Omit<Props, "items"> & { onDone: () => void }) {
  const { run, pending, error } = useAction();
  const [conflicts, setConflicts] = useState<Conflict[]>();
  const { register, handleSubmit, formState, getValues, setValue } = useForm({
    resolver: zodResolver(availabilitySchema),
    defaultValues: { memberId: meId, type: "away" as const, startDate: today, endDate: today, note: "" },
  });
  const { errors } = formState;

  if (conflicts) {
    const own = getValues("memberId") === meId;
    return (
      <>
        <DialogHeader className="pr-10">
          <DialogTitle className="leading-snug">Trả lại {conflicts.length} việc?</DialogTitle>
          <DialogDescription>
            Đã lưu lịch vắng. {own ? "Bạn" : "Người này"} đang có việc trong những ngày đó. Việc trả lại sẽ để trống cho ai rảnh nhận.
          </DialogDescription>
        </DialogHeader>
        <ul className="divide-y rounded-lg border text-sm">
          {conflicts.map((task) => (
            <li key={task.id} className="flex justify-between gap-4 px-3 py-2">
              <span className="min-w-0 break-words">{task.title}</span>
              <span className="shrink-0 text-muted-foreground">{relativeDay(task.due_date, today)}</span>
            </li>
          ))}
        </ul>
        <FormError message={error} />
        <Button className="h-11" disabled={pending} onClick={() => run(() => releaseChores(conflicts.map((task) => task.id)), onDone)}>Trả lại</Button>
        <Button variant="outline" className="h-11" disabled={pending} onClick={onDone}>Giữ, sẽ tự thu xếp</Button>
      </>
    );
  }

  const submit = handleSubmit((values) =>
    run(() => addAvailability(values), (found) => (found.length > 0 ? setConflicts(found) : onDone())),
  );
  return (
    <>
      <DialogHeader className="pr-10">
        <DialogTitle>Báo vắng hoặc bận</DialogTitle>
        <DialogDescription>Những ngày này app sẽ không giao việc.</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} noValidate className="space-y-4">
        {canManage && (
          <SelectField label="Ai" {...register("memberId")}>
            {members.map((member) => <option key={member.id} value={member.id}>{member.id === meId ? "Tôi" : member.display_name}</option>)}
          </SelectField>
        )}
        <SelectField label="Lý do" {...register("type")}>
          {AVAILABILITY_TYPES.map((type) => <option key={type} value={type}>{AVAILABILITY_LABEL[type]}</option>)}
        </SelectField>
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
        <TextField label="Ghi chú" placeholder="Không bắt buộc, cả nhà đều xem được" error={errors.note?.message} {...register("note")} />
        <FormError message={error} />
        <Button type="submit" className="h-11 w-full" disabled={pending}>{pending ? "Đang lưu…" : "Lưu"}</Button>
      </form>
    </>
  );
}

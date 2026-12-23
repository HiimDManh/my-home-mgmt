"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useForm } from "react-hook-form";
import { addOneOff } from "@/app/(tabs)/viec-nha/actions";
import { EffortOptions, SelectField } from "@/components/select-field";
import { FormError, TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { oneOffSchema } from "@/lib/schemas/chore";
import { useBoard } from "./board-context";

export function AddTaskDialog() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" className="h-11 px-4" />}>
        <Plus aria-hidden /> Việc một lần
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Thêm việc một lần</DialogTitle>
          <DialogDescription>Ví dụ sửa vòi nước, nhận hàng.</DialogDescription>
        </DialogHeader>
        <AddTaskForm onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AddTaskForm({ onSaved }: { onSaved: () => void }) {
  const { board, meId, canManage, showPoints, today, run, pending, error } = useBoard();
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(oneOffSchema),
    defaultValues: { title: "", effort: 2, dueDate: today, assigneeId: meId },
  });
  const members = board?.members.filter((member) => member.active && (canManage || member.id === meId)) ?? [];
  const submit = handleSubmit(async (values) => {
    if (await run(() => addOneOff(values))) onSaved();
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField label="Tên việc" error={formState.errors.title?.message} {...register("title")} />
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Hạn chót" type="date" min={today} error={formState.errors.dueDate?.message} {...register("dueDate")} />
        {showPoints && (
          <SelectField label="Công sức" {...register("effort", { valueAsNumber: true })}>
            <EffortOptions />
          </SelectField>
        )}
      </div>
      <SelectField label="Người làm" {...register("assigneeId", { setValueAs: (value) => value || null })}>
        {members.map((member) => (
          <option key={member.id} value={member.id}>{member.id === meId ? "Tôi" : member.display_name}</option>
        ))}
        <option value="">Để trống, ai rảnh thì nhận</option>
      </SelectField>
      <FormError message={error} />
      <Button type="submit" className="h-11 w-full" disabled={pending}>Thêm việc</Button>
    </form>
  );
}

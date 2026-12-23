"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { saveProfile } from "@/app/(tabs)/nha/ho-so/actions";
import { SaveRow, useSave } from "@/components/save-row";
import { TextField } from "@/components/text-field";
import { profileSchema } from "@/lib/schemas/admin";

export function ProfileForm({ name, phone }: { name: string; phone: string }) {
  const { save, state } = useSave();
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(profileSchema), defaultValues: { displayName: name, phone } });
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit((values) => save(() => saveProfile(values)))}>
      <TextField label="Tên hiển thị" autoComplete="name" error={formState.errors.displayName?.message} {...register("displayName")} />
      <TextField label="Số điện thoại (chỉ bạn và Admin xem được)" type="tel" autoComplete="tel" error={formState.errors.phone?.message} {...register("phone")} />
      <SaveRow {...state} label="Lưu hồ sơ" />
    </form>
  );
}

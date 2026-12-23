"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { saveBankInfo } from "@/app/(tabs)/chi-tieu/actions";
import { SelectField } from "@/components/select-field";
import { FormError, TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import { BANKS } from "@/lib/domain/banks";
import { bankSchema } from "@/lib/schemas/expense";

export function BankForm({ initial }: { initial: { bin: string; account: string; accountName: string } }) {
  const { run, pending, error } = useAction();
  const [saved, setSaved] = useState(false);
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(bankSchema), defaultValues: initial });
  const { errors } = formState;
  const submit = handleSubmit((values) => {
    setSaved(false);
    run(() => saveBankInfo(values), () => setSaved(true));
  });

  return (
    <section aria-labelledby="bank" className="space-y-3">
      <div>
        <h2 id="bank" className="font-medium">Tài khoản nhận tiền của bạn</h2>
        <p className="text-sm text-muted-foreground">Dùng để tạo mã VietQR khi có người trả tiền cho bạn. Chỉ bạn và Admin xem được số tài khoản.</p>
      </div>
      <form onSubmit={submit} noValidate className="space-y-4">
        <SelectField label="Ngân hàng" {...register("bin")}>
          <option value="">Chọn ngân hàng</option>
          {BANKS.map(([bin, name]) => <option key={bin} value={bin}>{name}</option>)}
        </SelectField>
        <FormError message={errors.bin?.message} />
        <TextField label="Số tài khoản" autoComplete="off" error={errors.account?.message} {...register("account")} />
        <TextField label="Tên chủ tài khoản (không bắt buộc)" autoComplete="name" error={errors.accountName?.message} {...register("accountName")} />
        <FormError message={error} />
        <Button type="submit" variant="outline" className="h-11 w-full" disabled={pending}>Lưu tài khoản</Button>
        {saved && <p role="status" className="text-sm">Đã lưu.</p>}
      </form>
    </section>
  );
}

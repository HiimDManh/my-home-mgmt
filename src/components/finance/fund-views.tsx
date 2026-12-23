"use client";

import { useState } from "react";
import { addFundEntries, deleteFundEntry } from "@/app/(tabs)/chi-tieu/actions";
import { AmountField } from "@/components/amount-field";
import { SelectField } from "@/components/select-field";
import { FormError } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";

type Member = { id: string; display_name: string };

export function FundForm({ members, defaultAmount }: { members: Member[]; defaultAmount: number }) {
  const { run, pending, error } = useAction();
  const [type, setType] = useState<"contribution" | "withdrawal">("contribution");
  const [who, setWho] = useState("all");
  const [amount, setAmount] = useState(defaultAmount);
  const memberIds = who === "all" ? members.map((member) => member.id) : [who];

  return (
    <form
      className="space-y-4 rounded-lg border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => addFundEntries({ type, memberIds, amount }), () => setAmount(defaultAmount));
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Loại" value={type} onChange={(event) => setType(event.target.value as typeof type)}>
          <option value="contribution">Góp vào quỹ</option>
          <option value="withdrawal">Rút khỏi quỹ</option>
        </SelectField>
        <SelectField label="Người" value={who} onChange={(event) => setWho(event.target.value)}>
          <option value="all">Cả nhà</option>
          {members.map((member) => <option key={member.id} value={member.id}>{member.display_name}</option>)}
        </SelectField>
      </div>
      <AmountField label={who === "all" ? "Số tiền mỗi người" : "Số tiền"} value={amount} onChange={setAmount} />
      <FormError message={error} />
      <Button type="submit" className="h-11 w-full" disabled={pending || amount === 0}>Ghi vào quỹ</Button>
    </form>
  );
}

export function DeleteFundEntry({ id, label }: { id: string; label: string }) {
  const { run, pending, error } = useAction();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="text-right">
      <Button variant="ghost" className="h-11 px-3" disabled={pending} aria-label={`Xoá: ${label}`} onClick={() => (confirming ? run(() => deleteFundEntry(id)) : setConfirming(true))}>
        {confirming ? "Xoá thật?" : "Xoá"}
      </Button>
      <FormError message={error} />
    </div>
  );
}

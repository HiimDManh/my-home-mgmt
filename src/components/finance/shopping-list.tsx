"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { saveShoppingExpense } from "@/app/(tabs)/chi-tieu/actions";
import { addItem, deleteItem, markBought, unmarkBought } from "@/app/(tabs)/chi-tieu/mua-sam/actions";
import { FormError, TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useAction } from "@/components/use-action";
import type { FinanceContext } from "@/lib/data/finance";
import type { ShoppingItem } from "@/lib/data/planning";
import type { DateString } from "@/lib/domain/dates";
import { shoppingItemSchema } from "@/lib/schemas/planning";
import { ExpenseDialogContent, ExpenseForm } from "./expense-dialog";

type Props = { context: FinanceContext; today: DateString; open: ShoppingItem[]; bought: ShoppingItem[] };
const NOTE_LIMIT = 200; // khớp với expenseSchema

export function ShoppingList({ context, today, open, bought }: Props) {
  const { run, pending, error } = useAction();
  const [picked, setPicked] = useState<string[]>([]);
  const [paying, setPaying] = useState(false);
  // Món người khác vừa mua hoặc xoá thì tự rời khỏi lựa chọn.
  const selected = open.filter((item) => picked.includes(item.id));
  const ids = selected.map((item) => item.id);
  const nameOf = (id: string | null) => (id === context.meId ? "Bạn" : (context.members.find((member) => member.id === id)?.display_name ?? ""));
  const toggle = (id: string) => setPicked((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));

  return (
    <>
      <AddItemForm />
      <section aria-labelledby="to-buy" className="space-y-2">
        <h2 id="to-buy" className="font-medium">Cần mua</h2>
        {open.length === 0 && <p className="text-sm text-muted-foreground">Chưa cần mua gì.</p>}
        {open.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {open.map((item) => (
              <li key={item.id} className="flex min-h-14 items-center gap-2 py-1.5 pr-1.5 pl-4 text-sm">
                <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
                  <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={picked.includes(item.id)} onChange={() => toggle(item.id)} />
                  <span className="min-w-0 break-words">
                    {item.title}{item.qty && ` (${item.qty})`}
                    <span className="block text-xs text-muted-foreground">{nameOf(item.added_by)} thêm</span>
                  </span>
                </label>
                {(item.added_by === context.meId || context.can.expenses) && (
                  <Button variant="ghost" className="h-11 px-3" disabled={pending} aria-label={`Xoá: ${item.title}`} onClick={() => run(() => deleteItem(item.id))}>Xoá</Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <FormError message={error} />
        {selected.length > 0 && (
          <div className="flex gap-2">
            <Button className="h-11 flex-1" disabled={pending} onClick={() => setPaying(true)}>Ghi tiền {selected.length} món</Button>
            <Button variant="outline" className="h-11 flex-1" disabled={pending} onClick={() => run(() => markBought(ids), () => setPicked([]))}>
              Đã mua, không ghi tiền
            </Button>
          </div>
        )}
      </section>

      <Dialog open={paying} onOpenChange={setPaying}>
        <ExpenseDialogContent title={`Đã mua ${selected.length} món`}>
          <ExpenseForm
            context={context}
            today={today}
            note={selected.map((item) => item.title).join(", ").slice(0, NOTE_LIMIT)}
            save={(values) => saveShoppingExpense(ids, values)}
            onDone={() => {
              setPaying(false);
              setPicked([]);
            }}
          />
        </ExpenseDialogContent>
      </Dialog>

      {bought.length > 0 && (
        <section aria-labelledby="bought" className="space-y-2">
          <h2 id="bought" className="font-medium">Đã mua trong 7 ngày</h2>
          <ul className="divide-y rounded-lg border">
            {bought.map((item) => (
              <li key={item.id} className="flex min-h-12 items-center gap-2 py-1.5 pr-1.5 pl-4 text-sm">
                <p className="min-w-0 flex-1 break-words">
                  {item.title}{item.qty && ` (${item.qty})`}
                  <span className="block text-xs text-muted-foreground">
                    {nameOf(item.bought_by)} mua{item.expense_id ? ", đã ghi vào chi tiêu" : ""}
                  </span>
                </p>
                {!item.expense_id && (
                  <Button variant="ghost" className="h-11 px-3" disabled={pending} aria-label={`Chưa mua: ${item.title}`} onClick={() => run(() => unmarkBought(item.id))}>Chưa mua</Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function AddItemForm() {
  const { run, pending, error } = useAction();
  const { register, handleSubmit, reset, setFocus, formState } = useForm({
    resolver: zodResolver(shoppingItemSchema),
    defaultValues: { title: "", qty: "" },
  });
  const submit = handleSubmit((values) =>
    run(() => addItem(values), () => {
      reset();
      setFocus("title");
    }),
  );
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <TextField label="Món cần mua" autoComplete="off" error={formState.errors.title?.message} {...register("title")} />
        <TextField label="Số lượng" autoComplete="off" placeholder="2 hộp" error={formState.errors.qty?.message} {...register("qty")} />
      </div>
      <FormError message={error} />
      <Button type="submit" variant="outline" className="h-11 w-full" disabled={pending}>Thêm vào danh sách</Button>
    </form>
  );
}

"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import type { Expense, FinanceContext } from "@/lib/data/finance";
import { relativeDay, type DateString } from "@/lib/domain/dates";
import { formatVnd } from "@/lib/domain/money";
import { ExpenseDialogContent, ExpenseForm } from "./expense-dialog";

type Item = Expense & { editable: boolean };
type Props = { expenses: Item[]; context: FinanceContext; today: DateString };

export function ExpenseList({ expenses, context, today }: Props) {
  const [openId, setOpenId] = useState<string>();
  const open = expenses.find((expense) => expense.id === openId);
  const close = () => setOpenId(undefined);
  const nameOf = (id: string | null) =>
    id === null ? "Quỹ chung" : id === context.meId ? "Bạn" : (context.members.find((member) => member.id === id)?.display_name ?? "");

  if (expenses.length === 0) return <p className="text-sm text-muted-foreground">Tháng này chưa có khoản chi nào.</p>;

  return (
    <>
      <ul className="divide-y rounded-lg border">
        {expenses.map((expense) => {
          const mine = expense.expense_splits.find((split) => split.member_id === context.meId)?.share_vnd ?? 0;
          return (
            <li key={expense.id}>
              <button
                type="button"
                onClick={() => setOpenId(expense.id)}
                className="flex min-h-14 w-full items-center justify-between gap-4 rounded-lg px-4 py-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="min-w-0">
                  <span className="block truncate">{expense.note || expense.category}</span>
                  <span className="block text-xs text-muted-foreground">
                    {relativeDay(expense.spent_at, today)} · {nameOf(expense.payer_id)} trả
                  </span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block">{formatVnd(expense.amount_vnd)}</span>
                  <span className="block text-xs text-muted-foreground">Phần bạn {formatVnd(mine)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Dialog open={!!open} onOpenChange={(next) => !next && close()}>
        {open && (
          <ExpenseDialogContent title={open.editable ? "Sửa khoản chi" : open.note || open.category}>
            {open.editable ? (
              <ExpenseForm key={open.id} context={context} today={today} expense={open} onDone={close} />
            ) : (
              <div className="space-y-3">
                <p className="text-2xl font-semibold tabular-nums">{formatVnd(open.amount_vnd)}</p>
                <p className="text-muted-foreground">
                  {open.category} · {relativeDay(open.spent_at, today)} · {nameOf(open.payer_id)} trả
                </p>
                <ul className="divide-y border-t">
                  {open.expense_splits.map((split) => (
                    <li key={split.member_id} className="flex min-h-11 items-center justify-between gap-4">
                      <span>{nameOf(split.member_id)}</span>
                      <span className="tabular-nums">{formatVnd(split.share_vnd)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </ExpenseDialogContent>
        )}
      </Dialog>
    </>
  );
}

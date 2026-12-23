import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { MonthNav } from "@/components/finance/month-nav";
import { TransferList } from "@/components/finance/transfer-list";
import { getExpenses, getFinanceContext, getFundEntries, getLedger, getPendingSettlements } from "@/lib/data/finance";
import { monthOf, monthRange, parseMonth, relativeDay, shortDate, todayInVietnam } from "@/lib/domain/dates";
import { balances, remainingTransfers, type Transfer } from "@/lib/domain/ledger";
import { formatVnd } from "@/lib/domain/money";
import { monthReport } from "@/lib/domain/report";

export const metadata: Metadata = { title: "Tài chính của tôi" };

export default async function MyFinancePage({ searchParams }: PageProps<"/chi-tieu/cua-toi">) {
  const { thang } = await searchParams;
  const context = await getFinanceContext();
  const { meId } = context;
  const today = todayInVietnam();
  const month = parseMonth(thang, today);
  const [expenses, ledger, pending, entries] = await Promise.all([getExpenses(monthRange(month)), getLedger(), getPendingSettlements(), getFundEntries()]);

  const list = balances(ledger);
  const net = list.find((item) => item.memberId === meId)?.net ?? 0;
  const contributed = ledger.find((row) => row.member_id === meId)?.contributed ?? 0;
  const mine = monthReport(expenses, []).members.find((row) => row.memberId === meId);
  const involvesMe = (item: Transfer) => item.from === meId || item.to === meId;
  const names = Object.fromEntries(context.members.map((member) => [member.id, member.display_name]));
  const shares = expenses.flatMap((expense) => {
    const share = expense.expense_splits.find((split) => split.member_id === meId)?.share_vnd ?? 0;
    return share > 0 || expense.payer_id === meId ? [{ expense, share }] : [];
  });
  const funding = entries.filter((entry) => entry.member_id === meId);

  return (
    <>
      <div>
        <BackLink href="/chi-tieu">Chi tiêu</BackLink>
        <PageTitle title="Tài chính của tôi" />
      </div>
      <div>
        <p className="text-sm text-muted-foreground">{net < 0 ? "Bạn đang nợ" : net > 0 ? "Bạn được nhận" : "Bạn không nợ ai"}</p>
        <p className="text-3xl font-semibold tabular-nums">{formatVnd(Math.abs(net))}</p>
      </div>
      <TransferList
        meId={meId}
        names={names}
        transfers={remainingTransfers(list, pending).filter(involvesMe)}
        pending={pending.filter(involvesMe)}
        canConfirmAll={context.can.expenses}
      />

      <section className="space-y-3">
        <MonthNav path="/chi-tieu/cua-toi" month={month} current={monthOf(today)} />
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-sm text-muted-foreground">Bạn đã trả</dt>
            <dd className="text-xl font-semibold tabular-nums">{formatVnd(mine?.paid ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Phần bạn chịu</dt>
            <dd className="text-xl font-semibold tabular-nums">{formatVnd(mine?.borne ?? 0)}</dd>
          </div>
        </dl>
        {shares.length === 0 && <p className="text-sm text-muted-foreground">Tháng này chưa có khoản nào của bạn.</p>}
        {shares.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {shares.map(({ expense, share }) => (
              <li key={expense.id} className="flex min-h-14 items-center justify-between gap-4 px-4 py-2">
                <span className="min-w-0">
                  <span className="block truncate">{expense.note || expense.category}</span>
                  <span className="block text-xs text-muted-foreground">
                    {relativeDay(expense.spent_at, today)} · {expense.payer_id === null ? "Quỹ chung" : expense.payer_id === meId ? "Bạn" : names[expense.payer_id]} trả {formatVnd(expense.amount_vnd)}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">{formatVnd(share)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {(context.features.fund || contributed > 0) && (
        <section aria-labelledby="fund" className="space-y-2">
          <h2 id="fund" className="font-medium">Góp quỹ</h2>
          <p className="text-sm text-muted-foreground tabular-nums">Tổng bạn đã góp: {formatVnd(contributed)}</p>
          {funding.length > 0 && (
            <ul className="divide-y rounded-lg border">
              {funding.map((entry) => (
                <li key={entry.id} className="flex min-h-11 items-center justify-between gap-4 px-4 text-sm">
                  <span>{entry.type === "contribution" ? "Góp" : "Rút"} {shortDate(todayInVietnam(new Date(entry.created_at)))}</span>
                  <span className="tabular-nums">{formatVnd(entry.amount_vnd)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

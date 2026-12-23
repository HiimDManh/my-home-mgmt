import type { Metadata, Route } from "next";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { PageTitle } from "@/components/centered-page";
import { AddExpenseButton } from "@/components/finance/expense-dialog";
import { ExpenseList } from "@/components/finance/expense-list";
import { MonthNav } from "@/components/finance/month-nav";
import { getBillCycles, getExpenses, getFinanceContext, getLedger } from "@/lib/data/finance";
import { countOpenShopping } from "@/lib/data/planning";
import { addDays, monthOf, monthRange, parseMonth, todayInVietnam } from "@/lib/domain/dates";
import { balances } from "@/lib/domain/ledger";
import { formatVnd } from "@/lib/domain/money";

export const metadata: Metadata = { title: "Chi tiêu" };

const EDIT_WINDOW_MS = 24 * 3600 * 1000; // khớp với private.lock_expense() trong DB
const SOON_DAYS = 7;

export default async function ExpensesPage({ searchParams }: PageProps<"/chi-tieu">) {
  const { thang } = await searchParams;
  const context = await getFinanceContext();
  const today = todayInVietnam();
  const month = parseMonth(thang, today);
  const [expenses, ledger, cycles, toBuy] = await Promise.all([
    getExpenses(monthRange(month)),
    getLedger(),
    getBillCycles({ from: today, to: addDays(today, SOON_DAYS) }),
    countOpenShopping(),
  ]);

  const net = balances(ledger).find((item) => item.memberId === context.meId)?.net ?? 0;
  const fund = ledger.reduce((acc, row) => acc + row.contributed, 0) - (ledger[0]?.fund_spent ?? 0);
  const dueCount = cycles.filter((cycle) => !cycle.paid_at).length;
  const editableAfter = new Date().getTime() - EDIT_WINDOW_MS;
  const items = expenses.map((expense) => ({
    ...expense,
    editable:
      (expense.payer_id !== null || context.can.fund) &&
      (context.can.expenses || (expense.created_by === context.meId && Date.parse(expense.created_at) > editableAfter)),
  }));

  const links: { href: Route; title: string; value: string }[] = [
    { href: "/chi-tieu/so-no", title: "Sổ nợ", value: net < 0 ? `Bạn nợ ${formatVnd(-net)}` : net > 0 ? `Bạn được nhận ${formatVnd(net)}` : "Bạn không nợ ai" },
    { href: "/chi-tieu/hoa-don", title: "Hoá đơn", value: dueCount ? `${dueCount} hoá đơn cần đóng` : "Tuần này không có hạn nào" },
    { href: "/chi-tieu/mua-sam", title: "Mua sắm", value: toBuy ? `${toBuy} món cần mua` : "Chưa cần mua gì" },
    { href: "/chi-tieu/quy", title: "Quỹ chung", value: `Còn ${formatVnd(fund)}` },
    { href: "/chi-tieu/bao-cao", title: "Báo cáo tháng", value: "Theo danh mục và người" },
  ];

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <PageTitle title="Chi tiêu" />
        <AddExpenseButton context={context} today={today} />
      </div>
      <ul className="divide-y rounded-lg border">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="flex min-h-12 items-center gap-3 rounded-lg px-4 py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
              <span className="shrink-0">{link.title}</span>
              <span className="min-w-0 flex-1 text-right text-sm text-muted-foreground tabular-nums">{link.value}</span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
      <section className="space-y-3">
        <MonthNav path="/chi-tieu" month={month} current={monthOf(today)} />
        <ExpenseList expenses={items} context={context} today={today} />
      </section>
    </>
  );
}

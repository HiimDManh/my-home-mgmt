import type { Metadata } from "next";
import { Check } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { fetchBoard } from "@/lib/data/board";
import { getBillCycles, getExpenses, getFinanceContext, getLedger } from "@/lib/data/finance";
import { ensureSchedule } from "@/lib/data/schedule";
import { weekRange } from "@/lib/domain/board-range";
import { addDays, monthLabel, monthOf, monthRange, relativeDay, shortDate, todayInVietnam, WEEKDAYS } from "@/lib/domain/dates";
import { formatVnd } from "@/lib/domain/money";
import { monthReport } from "@/lib/domain/report";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tổng quan nhà" };

const BILL_DAYS = 14;

export default async function OverviewPage() {
  const context = await getFinanceContext();
  const today = todayInVietnam();
  const month = monthOf(today);
  const week = weekRange(today);
  await ensureSchedule(today);
  const [board, expenses, ledger, cycles] = await Promise.all([
    createClient().then((supabase) => fetchBoard(supabase, week.from, week.to)),
    getExpenses(monthRange(month)),
    getLedger(),
    getBillCycles({ from: today, to: addDays(today, BILL_DAYS) }),
  ]);
  const nameOf = (id: string | null) => (id === null ? "chưa ai nhận" : id === context.meId ? "Bạn" : (context.members.find((member) => member.id === id)?.display_name ?? ""));
  const done = board.tasks.filter((task) => task.status === "done").length;
  const percent = board.tasks.length ? Math.round((100 * done) / board.tasks.length) : 0;
  const report = monthReport(expenses, []);
  const fund = ledger.reduce((sum, row) => sum + row.contributed, 0) - (ledger[0]?.fund_spent ?? 0);
  const unpaid = cycles.filter((cycle) => !cycle.paid_at);

  return (
    <>
      <div>
        <BackLink href="/nha">Nhà</BackLink>
        <PageTitle title="Tổng quan nhà" />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Figure label="Việc tuần này" value={board.tasks.length ? `${percent}%` : "Chưa có"} note={board.tasks.length ? `Xong ${done}/${board.tasks.length} việc` : undefined} />
        <Figure label={`Chi ${monthLabel(month).toLowerCase()}`} value={formatVnd(report.total)} />
        {context.features.fund && <Figure label="Quỹ chung còn" value={formatVnd(fund)} />}
        <Figure label="Hoá đơn chưa đóng" value={String(unpaid.length)} note={`Đến ${shortDate(addDays(today, BILL_DAYS))}`} />
      </dl>

      <section aria-labelledby="week" className="space-y-2">
        <h2 id="week" className="font-medium">Lịch tuần {shortDate(week.from)}–{shortDate(week.to)}</h2>
        {board.tasks.length === 0 && <p className="text-sm text-muted-foreground">Tuần này chưa có việc nào.</p>}
        {board.tasks.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {WEEKDAYS.map((label, index) => {
              const date = addDays(week.from, index);
              const tasks = board.tasks.filter((task) => task.due_date === date);
              return tasks.length > 0 && (
                <li key={date} aria-current={date === today ? "date" : undefined} className="space-y-1 px-4 py-3 text-sm">
                  <h3 className="font-medium">{date === today ? `Hôm nay, ${label}` : label} {shortDate(date)}</h3>
                  <ul className="space-y-1">
                    {tasks.map((task) => (
                      <li key={task.id} className="flex justify-between gap-4">
                        <span className="flex min-w-0 gap-1.5 break-words">
                          {task.title}
                          {task.status === "done" && <Check role="img" aria-label="đã xong" className="mt-0.5 size-4 shrink-0 text-primary" />}
                        </span>
                        <span className="shrink-0 text-muted-foreground">{nameOf(task.assignee_id)}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="spending" className="space-y-2">
        <h2 id="spending" className="font-medium">Chi {monthLabel(month).toLowerCase()} theo danh mục</h2>
        {report.categories.length === 0 && <p className="text-sm text-muted-foreground">Tháng này chưa có khoản chi nào.</p>}
        {report.categories.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {report.categories.map((row) => (
              <li key={row.name} className="flex min-h-11 items-center justify-between gap-4 px-4 text-sm">
                <span className="min-w-0 break-words">{row.name}</span>
                <span className="shrink-0 tabular-nums">{formatVnd(row.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {unpaid.length > 0 && (
        <section aria-labelledby="bills" className="space-y-2">
          <h2 id="bills" className="font-medium">Hoá đơn sắp đến hạn</h2>
          <ul className="divide-y rounded-lg border">
            {unpaid.map((cycle) => {
              const amount = cycle.amount_vnd ?? cycle.bills.est_amount;
              return (
                <li key={cycle.id} className="flex min-h-14 items-center justify-between gap-4 px-4 py-2 text-sm">
                  <span className="min-w-0 break-words">
                    {cycle.bills.title}
                    <span className="block text-xs text-muted-foreground">
                      {cycle.due_date < today ? "Quá hạn từ " : "Hạn "}{relativeDay(cycle.due_date, today).toLowerCase()} · {cycle.assignee_id ? `${nameOf(cycle.assignee_id)} đóng` : "chưa có người đóng"}
                    </span>
                  </span>
                  {amount ? <span className="shrink-0 tabular-nums">{formatVnd(amount)}</span> : null}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd>
        <span className="text-xl font-semibold tabular-nums">{value}</span>
        {note && <span className="block text-xs text-muted-foreground tabular-nums">{note}</span>}
      </dd>
    </div>
  );
}

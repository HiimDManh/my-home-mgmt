import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { CategoryChart } from "@/components/finance/category-chart";
import { MonthNav } from "@/components/finance/month-nav";
import { getExpenses, getFinanceContext } from "@/lib/data/finance";
import { addMonths, monthLabel, monthOf, monthRange, parseMonth, todayInVietnam } from "@/lib/domain/dates";
import { formatVnd } from "@/lib/domain/money";
import { monthReport } from "@/lib/domain/report";

export const metadata: Metadata = { title: "Báo cáo tháng" };

export default async function ReportPage({ searchParams }: PageProps<"/chi-tieu/bao-cao">) {
  const { thang } = await searchParams;
  const context = await getFinanceContext();
  const today = todayInVietnam();
  const month = parseMonth(thang, today);
  const previous = addMonths(month, -1);
  const [current, before] = await Promise.all([getExpenses(monthRange(month)), getExpenses(monthRange(previous))]);
  const report = monthReport(current, before);
  const diff = report.total - report.previousTotal;
  const nameOf = (id: string) => (id === context.meId ? "Bạn" : (context.members.find((member) => member.id === id)?.display_name ?? ""));
  const cell = "py-2.5 pl-3 text-right tabular-nums";

  return (
    <>
      <div>
        <BackLink href="/chi-tieu">Chi tiêu</BackLink>
        <PageTitle title="Báo cáo tháng" />
      </div>
      <MonthNav path="/chi-tieu/bao-cao" month={month} current={monthOf(today)} />
      <div>
        <p className="text-3xl font-semibold tabular-nums">{formatVnd(report.total)}</p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {report.previousTotal === 0
            ? "Tháng trước chưa có khoản chi để so sánh."
            : diff === 0
              ? "Bằng tháng trước."
              : `${diff > 0 ? "Nhiều" : "Ít"} hơn tháng trước ${formatVnd(Math.abs(diff))}.`}
          {report.fromFund > 0 && ` Trong đó ${formatVnd(report.fromFund)} trả từ quỹ.`}
        </p>
      </div>
      {report.categories.length === 0 ? (
        <p className="text-sm text-muted-foreground">Chưa có khoản chi nào.</p>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="font-medium">Theo danh mục</h2>
            <CategoryChart rows={report.categories} label={monthLabel(month)} previousLabel={monthLabel(previous)} />
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 text-left font-normal">Danh mục</th>
                  <th scope="col" className={`${cell} font-normal`}>Tháng này</th>
                  <th scope="col" className={`${cell} font-normal`}>Tháng trước</th>
                </tr>
              </thead>
              <tbody className="divide-y border-t">
                {report.categories.map((row) => (
                  <tr key={row.name}>
                    <th scope="row" className="text-left font-normal">{row.name}</th>
                    <td className={cell}>{formatVnd(row.amount)}</td>
                    <td className={`${cell} text-muted-foreground`}>{formatVnd(row.previous)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="space-y-3">
            <h2 className="font-medium">Theo người</h2>
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 text-left font-normal">Người</th>
                  <th scope="col" className={`${cell} font-normal`}>Đã trả</th>
                  <th scope="col" className={`${cell} font-normal`}>Phần chịu</th>
                  <th scope="col" className={`${cell} font-normal`}>Tháng trước chịu</th>
                </tr>
              </thead>
              <tbody className="divide-y border-t">
                {report.members.map((row) => (
                  <tr key={row.memberId}>
                    <th scope="row" className="text-left font-normal">{nameOf(row.memberId)}</th>
                    <td className={cell}>{formatVnd(row.paid)}</td>
                    <td className={cell}>{formatVnd(row.borne)}</td>
                    <td className={`${cell} text-muted-foreground`}>{formatVnd(row.previousBorne)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </>
  );
}

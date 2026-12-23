import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { BillManager, CycleList } from "@/components/finance/bill-views";
import { getBillCycles, getBills, getFinanceContext } from "@/lib/data/finance";
import { addMonths, monthOf, monthRange, todayInVietnam } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Hoá đơn" };

export default async function BillsPage() {
  const context = await getFinanceContext();
  const today = todayInVietnam();
  const month = monthOf(today);
  const [cycles, bills] = await Promise.all([
    getBillCycles({ from: monthRange(addMonths(month, -1)).from, to: monthRange(addMonths(month, 1)).to }),
    context.can.bills ? getBills() : [],
  ]);
  const open = cycles.filter((cycle) => !cycle.paid_at);
  const paid = cycles.filter((cycle) => cycle.paid_at).reverse();

  return (
    <>
      <div>
        <BackLink href="/chi-tieu">Chi tiêu</BackLink>
        <PageTitle title="Hoá đơn" />
      </div>
      <section className="space-y-2">
        <h2 className="font-medium">Chưa đóng</h2>
        {open.length ? <CycleList cycles={open} context={context} today={today} /> : <p className="text-sm text-muted-foreground">Không có hoá đơn nào đang chờ.</p>}
      </section>
      {paid.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-medium">Đã đóng gần đây</h2>
          <CycleList cycles={paid} context={context} today={today} />
          <p className="text-xs text-muted-foreground">Ghi nhầm? Xoá khoản chi tương ứng ở màn Chi tiêu, hoá đơn sẽ trở lại chưa đóng.</p>
        </section>
      )}
      {context.can.bills && <BillManager bills={bills} context={context} />}
    </>
  );
}

import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { TransferList } from "@/components/finance/transfer-list";
import { getFinanceContext, getLedger, getPendingSettlements } from "@/lib/data/finance";
import { balances, remainingTransfers } from "@/lib/domain/ledger";
import { formatVnd } from "@/lib/domain/money";

export const metadata: Metadata = { title: "Sổ nợ" };

export default async function LedgerPage() {
  const context = await getFinanceContext();
  const [ledger, pending] = await Promise.all([getLedger(), getPendingSettlements()]);
  const list = balances(ledger);
  const names = Object.fromEntries(context.members.map((member) => [member.id, member.display_name]));
  const active = new Set(context.members.filter((member) => member.active).map((member) => member.id));
  const usesFund = list.some((item) => item.fundPaid > 0);

  return (
    <>
      <div>
        <BackLink href="/chi-tieu">Chi tiêu</BackLink>
        <PageTitle title="Sổ nợ">Đã gộp để cả nhà chuyển khoản ít lần nhất.</PageTitle>
      </div>
      <TransferList meId={context.meId} names={names} transfers={remainingTransfers(list, pending)} pending={pending} canConfirmAll={context.can.expenses} />
      <section className="space-y-2">
        <h2 className="font-medium">Số dư từng người</h2>
        <ul className="divide-y rounded-lg border">
          {list.filter((item) => active.has(item.memberId) || item.net !== 0).map((item) => (
            <li key={item.memberId} className="px-4 py-3">
              <p className="flex justify-between gap-4">
                <span>{item.memberId === context.meId ? "Bạn" : names[item.memberId]}</span>
                <span className="font-medium tabular-nums">
                  {item.net > 0 ? `Được nhận ${formatVnd(item.net)}` : item.net < 0 ? `Nợ ${formatVnd(-item.net)}` : "Đã cân bằng"}
                </span>
              </p>
              <p className="text-xs text-muted-foreground tabular-nums">
                Đã trả {formatVnd(item.paid)}
                {item.fundPaid > 0 && ` · qua quỹ ${formatVnd(item.fundPaid)}`} · phần chịu {formatVnd(item.owed)}
                {item.sent > 0 && ` · đã chuyển ${formatVnd(item.sent)}`}
                {item.received > 0 && ` · đã nhận ${formatVnd(item.received)}`}
              </p>
            </li>
          ))}
        </ul>
        {usesFund && (
          <p className="text-xs text-muted-foreground">
            “Qua quỹ” là phần tiền quỹ đã tiêu, tính theo tỷ lệ mỗi người đã góp. Tiền còn trong quỹ không tính là nợ.
          </p>
        )}
      </section>
    </>
  );
}

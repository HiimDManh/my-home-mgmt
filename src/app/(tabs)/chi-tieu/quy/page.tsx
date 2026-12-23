import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { DeleteFundEntry, FundForm } from "@/components/finance/fund-views";
import { getFinanceContext, getFundEntries, getLedger } from "@/lib/data/finance";
import { shortDate, todayInVietnam } from "@/lib/domain/dates";
import { formatVnd } from "@/lib/domain/money";

export const metadata: Metadata = { title: "Quỹ chung" };

export default async function FundPage() {
  const context = await getFinanceContext();
  if (!context.features.fund) redirect("/chi-tieu");
  const [ledger, entries] = await Promise.all([getLedger(), getFundEntries()]);
  const contributed = ledger.reduce((acc, row) => acc + row.contributed, 0);
  const spent = ledger[0]?.fund_spent ?? 0;
  const nameOf = (id: string) => (id === context.meId ? "Bạn" : (context.members.find((member) => member.id === id)?.display_name ?? ""));
  const active = context.members.filter((member) => member.active);

  return (
    <>
      <div>
        <BackLink href="/chi-tieu">Chi tiêu</BackLink>
        <PageTitle title="Quỹ chung" />
      </div>
      <div>
        <p className="text-3xl font-semibold tabular-nums">{formatVnd(contributed - spent)}</p>
        <p className="text-sm text-muted-foreground tabular-nums">Đã góp {formatVnd(contributed)} · đã chi {formatVnd(spent)}</p>
      </div>
      <section className="space-y-2">
        <h2 className="font-medium">Mỗi người đã góp</h2>
        <ul className="divide-y rounded-lg border">
          {ledger.filter((row) => row.contributed > 0 || active.some((member) => member.id === row.member_id)).map((row) => (
            <li key={row.member_id} className="flex min-h-11 items-center justify-between gap-4 px-4">
              <span>{nameOf(row.member_id)}</span>
              <span className="tabular-nums">{formatVnd(row.contributed)}</span>
            </li>
          ))}
        </ul>
      </section>
      {context.can.fund && (
        <section className="space-y-2">
          <h2 className="font-medium">Ghi góp hoặc rút</h2>
          <p className="text-sm text-muted-foreground">Chi từ quỹ thì ghi khoản chi như thường, chọn người trả là Quỹ chung.</p>
          <FundForm members={active} defaultAmount={context.rules.fund_monthly_vnd} />
        </section>
      )}
      {entries.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-medium">Lịch sử góp quỹ</h2>
          <ul className="divide-y rounded-lg border">
            {entries.map((entry) => {
              const text = `${nameOf(entry.member_id)} ${entry.type === "contribution" ? "góp" : "rút"} ${formatVnd(entry.amount_vnd)}`;
              return (
                <li key={entry.id} className="flex min-h-14 items-center justify-between gap-4 px-4 py-1">
                  <p className="text-sm tabular-nums">
                    {text}
                    <span className="block text-xs text-muted-foreground">{shortDate(todayInVietnam(new Date(entry.created_at)))}</span>
                  </p>
                  {context.can.fund && <DeleteFundEntry id={entry.id} label={text} />}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

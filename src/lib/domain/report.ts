type ReportExpense = { amount_vnd: number; category: string; payer_id: string | null; expense_splits: { member_id: string; share_vnd: number }[] };

const sumBy = (entries: [string, number][]) => {
  const totals = new Map<string, number>();
  for (const [key, value] of entries) totals.set(key, (totals.get(key) ?? 0) + value);
  return totals;
};
const total = (list: ReportExpense[]) => list.reduce((acc, item) => acc + item.amount_vnd, 0);

/** Báo cáo một tháng so với tháng trước, từ danh sách khoản chi của hai tháng. */
export function monthReport(current: ReportExpense[], previous: ReportExpense[]) {
  const category = (list: ReportExpense[]) => sumBy(list.map((item) => [item.category, item.amount_vnd]));
  const borne = (list: ReportExpense[]) =>
    sumBy(list.flatMap((item) => item.expense_splits.map((split): [string, number] => [split.member_id, split.share_vnd])));
  const [now, before] = [category(current), category(previous)];
  const [bornNow, bornBefore] = [borne(current), borne(previous)];
  const paid = sumBy(current.flatMap((item): [string, number][] => (item.payer_id ? [[item.payer_id, item.amount_vnd]] : [])));

  return {
    total: total(current),
    previousTotal: total(previous),
    fromFund: total(current.filter((item) => item.payer_id === null)),
    categories: [...new Set([...now.keys(), ...before.keys()])]
      .map((name) => ({ name, amount: now.get(name) ?? 0, previous: before.get(name) ?? 0 }))
      .sort((a, b) => b.amount - a.amount || b.previous - a.previous),
    members: [...new Set([...bornNow.keys(), ...paid.keys(), ...bornBefore.keys()])].map((memberId) => ({
      memberId,
      paid: paid.get(memberId) ?? 0,
      borne: bornNow.get(memberId) ?? 0,
      previousBorne: bornBefore.get(memberId) ?? 0,
    })),
  };
}

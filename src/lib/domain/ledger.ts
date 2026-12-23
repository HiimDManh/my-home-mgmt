import { splitByWeights } from "./split";

/** Một dòng của get_ledger(): tổng cả lịch sử của một người. */
export type LedgerRow = {
  member_id: string;
  paid: number; // đã trả bằng tiền túi
  owed: number; // phần phải chịu, gồm cả khoản trả từ quỹ
  contributed: number; // góp quỹ trừ đã rút
  sent: number; // đã chuyển trả và được xác nhận
  received: number;
  fund_spent: number; // tổng cả nhà đã chi từ quỹ, giống nhau ở mọi dòng
};

export type Transfer = { from: string; to: string; amount: number };
export type Balance = { memberId: string; paid: number; fundPaid: number; owed: number; sent: number; received: number; net: number };

/**
 * Số dư ròng: dương = được nhận, âm = đang nợ.
 * Tiền quỹ đã tiêu coi như mọi người cùng trả theo tỷ lệ đã góp; tiền quỹ chưa tiêu không tạo nợ.
 */
export function balances(rows: LedgerRow[]): Balance[] {
  const fundPaid = splitByWeights(
    rows[0]?.fund_spent ?? 0,
    rows.map((row) => ({ id: row.member_id, weight: row.contributed })),
  );
  return rows.map((row) => {
    const fund = fundPaid.get(row.member_id) ?? 0;
    return {
      memberId: row.member_id,
      paid: row.paid,
      fundPaid: fund,
      owed: row.owed,
      sent: row.sent,
      received: row.received,
      net: row.paid + fund - row.owed + row.sent - row.received,
    };
  });
}

/** Ghép người nợ nhiều nhất với người được nhận nhiều nhất tới khi cân bằng: tối đa n-1 lần chuyển. */
export function settle(nets: { memberId: string; net: number }[]): Transfer[] {
  const left = new Map(nets.map((item) => [item.memberId, item.net]));
  const transfers: Transfer[] = [];
  for (;;) {
    // Bằng nhau thì theo id để kết quả luôn ổn định giữa các lần tải.
    const order = [...left].sort(([idA, a], [idB, b]) => a - b || (idA < idB ? -1 : 1));
    const debtor = order[0];
    const creditor = order[order.length - 1];
    if (!debtor || debtor[1] >= 0 || creditor[1] <= 0) return transfers;
    const amount = Math.min(-debtor[1], creditor[1]);
    transfers.push({ from: debtor[0], to: creditor[0], amount });
    left.set(debtor[0], debtor[1] + amount);
    left.set(creditor[0], creditor[1] - amount);
  }
}

/** Các lần còn phải chuyển nếu những khoản đang chờ xác nhận đều được nhận, để không ai trả hai lần. */
export function remainingTransfers(nets: { memberId: string; net: number }[], pending: Transfer[]): Transfer[] {
  const adjust = (id: string) =>
    pending.reduce((acc, item) => acc + (item.from === id ? item.amount : 0) - (item.to === id ? item.amount : 0), 0);
  return settle(nets.map((item) => ({ ...item, net: item.net + adjust(item.memberId) })));
}

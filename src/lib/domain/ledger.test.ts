import { describe, expect, it } from "vitest";
import { balances, remainingTransfers, settle, type LedgerRow } from "./ledger";

const row = (member_id: string, value: Partial<LedgerRow> = {}): LedgerRow => ({
  member_id, paid: 0, owed: 0, contributed: 0, sent: 0, received: 0, fund_spent: 0, ...value,
});
const nets = (value: Record<string, number>) => Object.entries(value).map(([memberId, net]) => ({ memberId, net }));
const netOf = (rows: LedgerRow[]) => Object.fromEntries(balances(rows).map((item) => [item.memberId, item.net]));

describe("số dư ròng", () => {
  it("đã trả trừ phần phải chịu, cộng trừ khoản đã chuyển", () => {
    expect(netOf([row("a", { paid: 100, owed: 50, received: 20 }), row("b", { owed: 50, sent: 20 })])).toEqual({ a: 30, b: -30 });
  });

  it("góp quỹ đều: tiêu quỹ chung không tạo nợ", () => {
    const base = { contributed: 500, owed: 100, fund_spent: 200 };
    expect(netOf([row("a", base), row("b", base)])).toEqual({ a: 0, b: 0 });
  });

  it("chỉ một người góp: người kia nợ đúng phần đã tiêu, không nợ tiền quỹ còn lại", () => {
    expect(netOf([
      row("a", { contributed: 500_000, owed: 50_000, fund_spent: 100_000 }),
      row("b", { owed: 50_000, fund_spent: 100_000 }),
    ])).toEqual({ a: 50_000, b: -50_000 });
  });

  it("góp quỹ mà chưa tiêu thì không ai nợ", () => {
    expect(netOf([row("a", { contributed: 500_000 }), row("b")])).toEqual({ a: 0, b: 0 });
  });

  it("góp lệch, tiền lẻ: tổng số dư luôn bằng 0", () => {
    const result = netOf([
      row("a", { contributed: 333_333, owed: 33_334, fund_spent: 100_001 }),
      row("b", { contributed: 200_001, owed: 33_333, fund_spent: 100_001 }),
      row("c", { contributed: 1, owed: 33_334, fund_spent: 100_001 }),
    ]);
    expect(Object.values(result).reduce((acc, value) => acc + value, 0)).toBe(0);
  });
});

describe("quyết toán", () => {
  it("ghép người nợ nhiều nhất với người nhận nhiều nhất", () => {
    expect(settle(nets({ a: 70, b: 30, c: -60, d: -40 }))).toEqual([
      { from: "c", to: "a", amount: 60 },
      { from: "d", to: "b", amount: 30 },
      { from: "d", to: "a", amount: 10 },
    ]);
  });

  it("không ai nợ thì không cần chuyển", () => {
    expect(settle(nets({ a: 0, b: 0 }))).toEqual([]);
    expect(settle([])).toEqual([]);
  });

  it("lệch 1 đồng vẫn quyết toán hết", () => {
    expect(settle(nets({ a: 1, b: -1 }))).toEqual([{ from: "b", to: "a", amount: 1 }]);
  });

  it("4 người: tối đa 3 lần chuyển và mọi số dư về 0", () => {
    let seed = 7;
    const random = () => (seed = (seed * 48_271) % 2_147_483_647) % 1_000_003;
    for (let round = 0; round < 300; round++) {
      const [a, b, c] = [random() - 500_000, random() - 500_000, random() - 500_000];
      const start = nets({ a, b, c, d: -(a + b + c) });
      const transfers = settle(start);
      expect(transfers.length).toBeLessThanOrEqual(3);
      const left = new Map(start.map((item) => [item.memberId, item.net]));
      for (const { from, to, amount } of transfers) {
        expect(amount).toBeGreaterThan(0);
        left.set(from, left.get(from)! + amount);
        left.set(to, left.get(to)! - amount);
      }
      expect([...left.values()].every((value) => value === 0)).toBe(true);
    }
  });

  it("khoản đang chờ xác nhận không bị nhắc chuyển lần nữa", () => {
    const start = nets({ a: 100, b: -100 });
    expect(remainingTransfers(start, [{ from: "b", to: "a", amount: 100 }])).toEqual([]);
    expect(remainingTransfers(start, [{ from: "b", to: "a", amount: 40 }])).toEqual([{ from: "b", to: "a", amount: 60 }]);
  });
});

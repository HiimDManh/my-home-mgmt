import { expect, it } from "vitest";
import { monthReport } from "./report";

const expense = (category: string, payer_id: string | null, amount_vnd: number, splits: Record<string, number>) => ({
  category, payer_id, amount_vnd,
  expense_splits: Object.entries(splits).map(([member_id, share_vnd]) => ({ member_id, share_vnd })),
});

it("tổng theo danh mục, theo người, so với tháng trước", () => {
  const report = monthReport(
    [expense("Ăn uống", "a", 100, { a: 50, b: 50 }), expense("Điện nước", null, 300, { a: 150, b: 150 }), expense("Ăn uống", "b", 60, { b: 60 })],
    [expense("Khác", "a", 40, { a: 40 }), expense("Ăn uống", "a", 200, { a: 200 })],
  );
  expect(report).toMatchObject({ total: 460, previousTotal: 240, fromFund: 300 });
  expect(report.categories).toEqual([
    { name: "Điện nước", amount: 300, previous: 0 },
    { name: "Ăn uống", amount: 160, previous: 200 },
    { name: "Khác", amount: 0, previous: 40 },
  ]);
  expect(report.members).toEqual([
    { memberId: "a", paid: 100, borne: 200, previousBorne: 240 },
    { memberId: "b", paid: 60, borne: 260, previousBorne: 0 },
  ]);
});

it("tháng chưa có khoản chi", () => {
  expect(monthReport([], [])).toEqual({ total: 0, previousTotal: 0, fromFund: 0, categories: [], members: [] });
});

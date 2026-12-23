import { describe, expect, it } from "vitest";
import { computeSplit, partsFromRule, splitByWeights, type SplitPart, type SplitType } from "./split";

const part = (memberId: string, value: Partial<SplitPart> = {}): SplitPart => ({ memberId, included: true, weight: 1, amount: 0, ...value });
const shares = (type: SplitType, amount: number, payerId: string | null, parts: SplitPart[]) => {
  const result = computeSplit({ type, amount, payerId, parts });
  return result.ok ? Object.fromEntries(result.shares.map((item) => [item.memberId, item.share])) : result.error;
};

describe("chia đều", () => {
  it("chia hết", () => {
    expect(shares("equal", 100_000, "a", [part("a"), part("b")])).toEqual({ a: 50_000, b: 50_000 });
  });
  it("phần lẻ dồn cho người trả, dù đứng ở đâu", () => {
    expect(shares("equal", 100_000, "b", [part("a"), part("b"), part("c")])).toEqual({ a: 33_333, b: 33_334, c: 33_333 });
    expect(shares("equal", 7, "d", ["a", "b", "c", "d"].map((id) => part(id)))).toEqual({ a: 1, b: 1, c: 1, d: 4 });
  });
  it("người trả không tham gia hoặc trả từ quỹ: phần lẻ về người đầu tiên", () => {
    expect(shares("equal", 101, "x", [part("a"), part("b")])).toEqual({ a: 51, b: 50 });
    expect(shares("equal", 101, null, [part("a"), part("b")])).toEqual({ a: 51, b: 50 });
  });
  it("số tiền nhỏ hơn số người", () => {
    expect(shares("equal", 2, "a", [part("a"), part("b"), part("c")])).toEqual({ a: 2, b: 0, c: 0 });
  });
  it("bỏ người không tham gia; không còn ai thì báo lỗi", () => {
    expect(shares("equal", 100, "a", [part("a"), part("b", { included: false })])).toEqual({ a: 100 });
    expect(shares("equal", 100, "a", [part("a", { included: false })])).toMatch(/ít nhất một người/);
  });
});

describe("chia theo tỷ lệ", () => {
  it("phần lẻ dồn cho người trả; tỷ lệ 0 thì không chịu", () => {
    expect(shares("ratio", 100, "b", [part("a", { weight: 2 }), part("b", { weight: 1 }), part("c", { weight: 0 })])).toEqual({ a: 66, b: 34 });
  });
  it("không sai số khi tỷ lệ là số tiền rất lớn", () => {
    const result = splitByWeights(99_999_999_999, [{ id: "a", weight: 100_000_000_000 }, { id: "b", weight: 99_999_999_999 }]);
    expect(result.get("a")! + result.get("b")!).toBe(99_999_999_999);
    expect(result.get("b")).toBe(49_999_999_999);
  });
});

describe("chia theo số tiền", () => {
  it("phải khớp tổng", () => {
    expect(shares("exact", 100, "a", [part("a", { amount: 30 }), part("b", { amount: 70 }), part("c")])).toEqual({ a: 30, b: 70 });
    expect(shares("exact", 100, "a", [part("a", { amount: 30 })])).toMatch(/Còn thiếu 70/);
    expect(shares("exact", 100, "a", [part("a", { amount: 130 })])).toMatch(/thừa 30/);
  });
});

it("tổng phần chia luôn bằng số tiền", () => {
  for (let amount = 1; amount < 400; amount += 7) {
    for (const weights of [[1, 1, 1], [1, 2, 3, 4], [5, 7], [1, 100, 3]]) {
      const parts = weights.map((weight, index) => ({ id: String(index), weight }));
      const total = [...splitByWeights(amount, parts, "1").values()].reduce((a, b) => a + b, 0);
      expect(total).toBe(amount);
    }
  }
});

it("cách chia của hoá đơn bỏ người đã rời nhà", () => {
  expect(partsFromRule({ type: "ratio", weights: { a: 2, x: 5 } }, ["a", "b"])).toMatchObject({ type: "ratio", parts: [{ weight: 2 }, { weight: 0 }] });
  expect(partsFromRule({ type: "ratio", weights: { x: 5 } }, ["a", "b"])).toMatchObject({ type: "equal", parts: [{ weight: 1 }, { weight: 1 }] });
});

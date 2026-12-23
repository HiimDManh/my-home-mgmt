import { formatVnd } from "./money";

export const SPLIT_TYPES = ["equal", "ratio", "exact"] as const;
export type SplitType = (typeof SPLIT_TYPES)[number];

export type Share = { memberId: string; share: number; weight: number | null };
export type SplitPart = { memberId: string; included: boolean; weight: number; amount: number };

/**
 * Chia `total` theo tỷ lệ, làm tròn xuống từng phần; phần lẻ dồn cho `remainderTo`
 * (người trả), hoặc người đầu tiên nếu người trả không tham gia. Tổng luôn bằng `total`.
 */
export function splitByWeights(
  total: number,
  parts: { id: string; weight: number }[],
  remainderTo?: string | null,
): Map<string, number> {
  const active = parts.filter((part) => part.weight > 0);
  if (active.length === 0) return new Map();
  // BigInt vì total * weight có thể vượt số nguyên an toàn khi weight cũng là số tiền.
  const sum = active.reduce((acc, part) => acc + BigInt(part.weight), BigInt(0));
  const shares = new Map(active.map((part) => [part.id, Number((BigInt(total) * BigInt(part.weight)) / sum)]));
  const rest = total - [...shares.values()].reduce((acc, share) => acc + share, 0);
  const receiver = remainderTo && shares.has(remainderTo) ? remainderTo : active[0].id;
  shares.set(receiver, shares.get(receiver)! + rest);
  return shares;
}

type SplitInput = { type: SplitType; amount: number; payerId: string | null; parts: SplitPart[] };
export type SplitResult = { ok: true; shares: Share[] } | { ok: false; error: string };

export function computeSplit({ type, amount, payerId, parts }: SplitInput): SplitResult {
  if (type === "exact") {
    const shares = parts
      .filter((part) => part.amount > 0)
      .map((part) => ({ memberId: part.memberId, share: part.amount, weight: null }));
    const diff = amount - shares.reduce((acc, item) => acc + item.share, 0);
    if (diff > 0) return { ok: false, error: `Còn thiếu ${formatVnd(diff)} chưa chia.` };
    if (diff < 0) return { ok: false, error: `Chia thừa ${formatVnd(-diff)}.` };
    return { ok: true, shares };
  }
  const weights = parts.map((part) => ({
    id: part.memberId,
    weight: type === "ratio" ? part.weight : Number(part.included),
  }));
  const shares = splitByWeights(amount, weights, payerId);
  if (shares.size === 0) return { ok: false, error: "Chọn ít nhất một người để chia." };
  return {
    ok: true,
    shares: weights
      .filter((item) => shares.has(item.id))
      .map((item) => ({ memberId: item.id, share: shares.get(item.id)!, weight: type === "ratio" ? item.weight : null })),
  };
}

/** Cách chia của hoá đơn: đều cho người đang ở, hoặc theo tỷ lệ đã đặt. */
export type SplitRule = { type: "equal" } | { type: "ratio"; weights: Record<string, number> };

/** Người trong tỷ lệ đã rời nhà hết thì quay về chia đều. */
export function partsFromRule(rule: SplitRule, activeIds: string[]): { type: "equal" | "ratio"; parts: SplitPart[] } {
  const weightOf = (id: string) => (rule.type === "ratio" ? (rule.weights[id] ?? 0) : 1);
  const usable = rule.type === "ratio" && activeIds.some((id) => weightOf(id) > 0);
  return {
    type: usable ? "ratio" : "equal",
    parts: activeIds.map((memberId) => ({ memberId, included: true, weight: usable ? weightOf(memberId) : 1, amount: 0 })),
  };
}

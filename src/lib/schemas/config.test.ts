import { describe, expect, it } from "vitest";
import { configSchemas, readConfig } from "./config";

describe("cấu hình nhà", () => {
  it("thiếu hoặc hỏng thì dùng mặc định, phần còn lại giữ nguyên", () => {
    const config = readConfig([
      { key: "quiet_hours", value: { from: "25:00", to: "06:00" }, version: 3 },
      { key: "features", value: { fund: false, photo_proof: true }, version: 2 },
    ]);
    expect(config.quiet_hours).toEqual({ value: { from: "23:00", to: "06:30" }, version: 3 });
    expect(config.features).toEqual({
      value: { fund: false, effort_points: true, swap_approval: false, shopping: true, morning_digest: true },
      version: 2,
    });
    expect(config.schedule.value.bill_reminder_days).toEqual([3, 1]);
  });
  it("chặn danh mục trùng, trống và hệ số ngoài khoảng", () => {
    const rules = { default_split: "equal", fund_monthly_vnd: 0 };
    expect(configSchemas.expense_rules.safeParse({ ...rules, categories: ["Khác", "Khác "] }).success).toBe(false);
    expect(configSchemas.expense_rules.safeParse({ ...rules, categories: [] }).success).toBe(false);
    expect(configSchemas.algorithm.safeParse({ balance: 6 }).success).toBe(false);
  });
});

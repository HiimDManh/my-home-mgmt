import { z } from "zod";
import { MAX_AMOUNT } from "@/lib/domain/money";
import { SPLIT_TYPES } from "@/lib/domain/split";

/** Khớp với private.config_ok() trong DB. Giá trị mặc định dùng khi nhà chưa có khoá đó. */
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Chọn giờ");
const weight = (min: number, max: number) => 
  z.number("Nhập một số").min(min, min < 0 ? `Tối đa ${-min}` : "Từ 0").max(max, max > 0 ? `Tối đa ${max}` : "Từ 0");

export const configSchemas = {
  features: z.object({
    fund: z.boolean().default(true),
    effort_points: z.boolean().default(true),
    swap_approval: z.boolean().default(false),
    shopping: z.boolean().default(true),
    morning_digest: z.boolean().default(true),
  }),
  schedule: z.object({
    cycle_weeks: z.number().int().min(1).max(2).default(1),
    run_dow: z.number().int().min(1).max(7).default(7), // 1 = Thứ Hai … 7 = Chủ nhật
    run_at: clock.default("20:00"),
    approve_by: clock.default("21:30"),
    morning_digest_at: clock.default("07:00"),
    chore_reminder_at: clock.default("20:00"),
    bill_reminder_days: z.array(z.number().int().min(0).max(30)).max(5, "Tối đa 5 lần nhắc").default([3, 1]),
  }),
  quiet_hours: z.object({ from: clock.default("23:00"), to: clock.default("06:30") }),
  algorithm: z.object({
    balance: weight(0, 5).default(0.5),
    repeat: weight(0, 10).default(2),
    like: weight(-10, 0).default(-1),
    dislike: weight(0, 10).default(2),
  }),
  expense_rules: z.object({
    default_split: z.enum(SPLIT_TYPES).default("equal"),
    fund_monthly_vnd: z.number().int().min(0).max(MAX_AMOUNT).default(0),
    categories: z
      .array(z.string().trim().min(1).max(40, "Mỗi danh mục tối đa 40 ký tự"))
      .min(1, "Cần ít nhất một danh mục")
      .max(20, "Tối đa 20 danh mục")
      .refine((list) => new Set(list).size === list.length, "Có danh mục bị trùng")
      .default(["Khác"]),
  }),
};

export type ConfigKey = keyof typeof configSchemas;
export type ConfigValue<K extends ConfigKey> = z.output<(typeof configSchemas)[K]>;
export const CONFIG_KEYS = Object.keys(configSchemas) as ConfigKey[];

export type HouseholdConfig = { [K in ConfigKey]: { value: ConfigValue<K>; version: number } };

/** Khoá thiếu hoặc hỏng thì dùng mặc định, để một giá trị sai không làm sập cả app. */
export function readConfig(rows: { key: string; value: unknown; version: number }[]): HouseholdConfig {
  const read = <K extends ConfigKey>(key: K) => {
    const row = rows.find((item) => item.key === key);
    const parsed = configSchemas[key].safeParse(row?.value ?? {});
    return { value: parsed.success ? parsed.data : configSchemas[key].parse({}), version: row?.version ?? 0 };
  };
  return Object.fromEntries(CONFIG_KEYS.map((key) => [key, read(key)])) as HouseholdConfig;
}

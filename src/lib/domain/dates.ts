import { formatInTimeZone } from "date-fns-tz";

/** Ngày dạng "yyyy-MM-dd", không kèm giờ, luôn hiểu theo giờ Việt Nam. */
export type DateString = string;

export const TIME_ZONE = "Asia/Ho_Chi_Minh";
const DAY_MS = 86_400_000;

export const todayInVietnam = (now = new Date()): DateString =>
  formatInTimeZone(now, TIME_ZONE, "yyyy-MM-dd");

// Tính toán ở mốc 0 giờ UTC để không lệ thuộc múi giờ của máy.
export const toUtc = (date: DateString) => new Date(`${date}T00:00:00Z`);
export const fromUtc = (date: Date): DateString => date.toISOString().slice(0, 10);

export const addDays = (date: DateString, days: number): DateString =>
  fromUtc(new Date(toUtc(date).getTime() + days * DAY_MS));

export const diffDays = (from: DateString, to: DateString) =>
  (toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS;

/** 0 = Thứ Hai … 6 = Chủ nhật. */
export const weekdayIndex = (date: DateString) => (toUtc(date).getUTCDay() + 6) % 7;

export const startOfWeek = (date: DateString) => addDays(date, -weekdayIndex(date));

export const WEEKDAYS = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"] as const;
export const WEEKDAYS_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;

/** "2026-12-23" → "23/12" */
export const shortDate = (date: DateString) => `${Number(date.slice(8))}/${Number(date.slice(5, 7))}`;

export function relativeDay(date: DateString, today: DateString): string {
  const diff = diffDays(today, date);
  if (diff === 0) return "Hôm nay";
  if (diff === 1) return "Ngày mai";
  if (diff === -1) return "Hôm qua";
  return `${WEEKDAYS[weekdayIndex(date)]} ${shortDate(date)}`;
}

/** Tháng dạng "yyyy-MM". */
export type MonthString = string;
export const monthOf = (date: DateString): MonthString => date.slice(0, 7);

export function addMonths(month: MonthString, count: number): MonthString {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index - 1 + count, 1)).toISOString().slice(0, 7);
}

export const monthRange = (month: MonthString) => ({
  from: `${month}-01`,
  to: addDays(`${addMonths(month, 1)}-01`, -1),
});

/** "2026-12" → "Tháng 12/2026" */
export const monthLabel = (month: MonthString) => `Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`;

/** Tham số ?thang= trên URL; sai hoặc ở tương lai thì về tháng này. */
export function parseMonth(value: unknown, today: DateString): MonthString {
  const current = monthOf(today);
  return typeof value === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(value) && value <= current ? value : current;
}

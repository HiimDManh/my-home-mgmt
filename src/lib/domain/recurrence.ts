import { RRule } from "rrule";
import { addDays, fromUtc, shortDate, toUtc, WEEKDAYS_SHORT, type DateString } from "./dates.ts";

/** Số ngày sinh sẵn, tính cả hôm nay. Khớp với ensure_chore_instances() trong DB. */
export const HORIZON_DAYS = 14;

export type Recurrence =
  | { kind: "daily" }
  | { kind: "weekly"; days: number[] } // 0 = Thứ Hai … 6 = Chủ nhật
  | { kind: "interval"; every: number }
  | { kind: "monthly"; day: number }; // tháng ngắn: lấy ngày cuối tháng

const CODES = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const LAST_DAYS = [28, 29, 30, 31];

export function toRRule(rule: Recurrence): string {
  switch (rule.kind) {
    case "daily":
      return "FREQ=DAILY";
    case "interval":
      return `FREQ=DAILY;INTERVAL=${rule.every}`;
    case "weekly":
      return `FREQ=WEEKLY;BYDAY=${[...new Set(rule.days)].sort().map((day) => CODES[day]).join(",")}`;
    case "monthly":
      return rule.day <= 28
        ? `FREQ=MONTHLY;BYMONTHDAY=${rule.day}`
        : `FREQ=MONTHLY;BYMONTHDAY=${LAST_DAYS.filter((day) => day <= rule.day).join(",")};BYSETPOS=-1`;
  }
}

/** Chỉ nhận bốn dạng do app tạo ra; dạng khác trả về null. */
export function parseRRule(text: string): Recurrence | null {
  const parts = Object.fromEntries(text.split(";").map((part) => part.split("=")));
  let rule: Recurrence | null = null;
  if (parts.FREQ === "DAILY") {
    const every = Number(parts.INTERVAL ?? 1);
    rule = every === 1 ? { kind: "daily" } : { kind: "interval", every };
    if (!Number.isInteger(every) || every < 1 || every > 365) return null;
  } else if (parts.FREQ === "WEEKLY" && parts.BYDAY) {
    const days = parts.BYDAY.split(",").map((code: string) => CODES.indexOf(code));
    if (days.includes(-1)) return null;
    rule = { kind: "weekly", days };
  } else if (parts.FREQ === "MONTHLY" && parts.BYMONTHDAY) {
    const day = Math.max(...parts.BYMONTHDAY.split(",").map(Number));
    if (!Number.isInteger(day) || day < 1 || day > 31) return null;
    rule = { kind: "monthly", day };
  }
  return rule && sameParts(toRRule(rule), text) ? rule : null;
}

const sameParts = (a: string, b: string) => {
  const normalize = (text: string) =>
    text.replace(/;INTERVAL=1$/, "").split(";").map((part) => part.split(/[=,]/).sort().join()).sort().join(";");
  return normalize(a) === normalize(b);
};

/** Các ngày việc diễn ra trong [from, to], tính từ mốc start. */
export function occurrences(rrule: string, start: DateString, from: DateString, to: DateString): DateString[] {
  if (!parseRRule(rrule) || from > to) return [];
  const rule = new RRule({ ...RRule.parseString(rrule), dtstart: toUtc(start) });
  return rule.between(toUtc(from), toUtc(to), true).map(fromUtc);
}

/** Các ngày cần có trong lịch kể từ hôm nay. */
export const upcoming = (rrule: string, start: DateString, today: DateString) =>
  occurrences(rrule, start, today, addDays(today, HORIZON_DAYS - 1));

type Chore = { id: string; rrule: string; start_date: DateString };
type Existing = { chore_id: string | null; due_date: DateString };

/** Những lần việc phải có trong 14 ngày tới nhưng chưa có trong DB. */
export function missingInstances(chores: Chore[], existing: Existing[], today: DateString) {
  const have = new Set(existing.map((item) => `${item.chore_id} ${item.due_date}`));
  return chores.flatMap((chore) =>
    upcoming(chore.rrule, chore.start_date, today)
      .filter((date) => !have.has(`${chore.id} ${date}`))
      .map((date) => ({ chore_id: chore.id, due_date: date })),
  );
}

export function describeRecurrence(rrule: string, start: DateString): string {
  const rule = parseRRule(rrule);
  switch (rule?.kind) {
    case "daily":
      return "Hằng ngày";
    case "interval":
      return `Mỗi ${rule.every} ngày, từ ${shortDate(start)}`;
    case "weekly":
      return `${[...rule.days].sort().map((day) => WEEKDAYS_SHORT[day]).join(", ")} hằng tuần`;
    case "monthly":
      return rule.day === 31 ? "Ngày cuối tháng" : `Ngày ${rule.day} hằng tháng`;
    default:
      return "Lịch lặp không hỗ trợ";
  }
}

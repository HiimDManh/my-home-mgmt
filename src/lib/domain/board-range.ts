import { addDays, startOfWeek, type DateString } from "./dates";

export type Range = { from: DateString; to: DateString };

const OVERDUE_DAYS = 7;

/** Màn Hôm nay: hôm nay và việc quá hạn trong 7 ngày gần nhất. */
export const todayRange = (today: DateString): Range => ({ from: addDays(today, -OVERDUE_DAYS), to: today });

export const weekRange = (date: DateString): Range => {
  const from = startOfWeek(date);
  return { from, to: addDays(from, 6) };
};

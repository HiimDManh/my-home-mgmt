import { shortDate, type DateString } from "./dates";

export const AVAILABILITY_TYPES = ["away", "hometown", "exam", "busy"] as const;
export type AvailabilityType = (typeof AVAILABILITY_TYPES)[number];
export const AVAILABILITY_LABEL: Record<AvailabilityType, string> = {
  away: "Vắng nhà",
  hometown: "Về quê",
  exam: "Thi cử",
  busy: "Bận",
};

/** "28/12" hoặc "28/12–3/1" */
export const dateRange = (from: DateString, to: DateString) => (from === to ? shortDate(from) : `${shortDate(from)}–${shortDate(to)}`);

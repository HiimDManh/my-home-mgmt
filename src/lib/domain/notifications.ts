import { formatInTimeZone } from "date-fns-tz";
import { shortDate, TIME_ZONE, todayInVietnam } from "./dates";

/** Các loại bật/tắt được; khớp với check trong bảng notification_settings. */
export const NOTIFICATION_TYPES = ["digest", "chore_reminder", "bill", "swap", "assignment", "expense", "weekly", "household"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export type Device = {
  ios: boolean;
  /** iOS dưới 16.4 không nhận được thông báo web. */
  tooOld: boolean;
};

/** iPad tự nhận là máy Mac, chỉ khác ở số điểm chạm. */
export function detectDevice(userAgent: string, maxTouchPoints: number): Device {
  const ipad = /Macintosh/.test(userAgent) && maxTouchPoints > 1;
  if (!ipad && !/iPhone|iPad|iPod/.test(userAgent)) return { ios: false, tooOld: false };
  const match = userAgent.match(/OS (\d+)_(\d+)/) ?? userAgent.match(/Version\/(\d+)\.(\d+)/);
  if (!match) return { ios: true, tooOld: false };
  const [major, minor] = [Number(match[1]), Number(match[2])];
  return { ios: true, tooOld: major < 16 || (major === 16 && minor < 4) };
}

/** "Hôm nay 07:00" hoặc "22/12 20:00" */
export function notificationTime(createdAt: string, now = new Date()): string {
  const at = new Date(createdAt);
  const day = todayInVietnam(at);
  return `${day === todayInVietnam(now) ? "Hôm nay" : shortDate(day)} ${formatInTimeZone(at, TIME_ZONE, "HH:mm")}`;
}

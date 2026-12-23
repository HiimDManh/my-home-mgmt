import { expect, it } from "vitest";
import { addDays, relativeDay, startOfWeek, todayInVietnam } from "./dates";

it("ngày Việt Nam sang sớm hơn UTC 7 giờ", () => {
  expect(todayInVietnam(new Date("2026-12-23T16:59:00Z"))).toBe("2026-12-23");
  expect(todayInVietnam(new Date("2026-12-23T17:00:00Z"))).toBe("2026-12-24");
});

it("cộng ngày qua cuối năm và năm nhuận", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
});

it("tuần bắt đầu từ Thứ Hai", () => {
  expect(startOfWeek("2026-12-21")).toBe("2026-12-21");
  expect(startOfWeek("2026-12-27")).toBe("2026-12-21");
});

it("nhãn ngày", () => {
  expect(relativeDay("2026-12-23", "2026-12-23")).toBe("Hôm nay");
  expect(relativeDay("2026-12-20", "2026-12-23")).toBe("Chủ nhật 20/12");
});

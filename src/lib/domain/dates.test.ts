import { expect, it } from "vitest";
import { addDays, addMonths, monthRange, parseMonth, relativeDay, startOfWeek, todayInVietnam } from "./dates";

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

it("tháng: cộng qua năm, ngày cuối tháng, tham số URL", () => {
  expect(addMonths("2026-12", 1)).toBe("2027-01");
  expect(addMonths("2027-01", -1)).toBe("2026-12");
  expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  expect(parseMonth("2026-11", "2026-12-23")).toBe("2026-11");
  for (const bad of ["2027-01", "2026-13", "x", undefined]) expect(parseMonth(bad, "2026-12-23")).toBe("2026-12");
});

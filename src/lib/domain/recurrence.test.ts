import { describe, expect, it } from "vitest";
import { describeRecurrence, missingInstances, occurrences, parseRRule, toRRule, upcoming, type Recurrence } from "./recurrence";

const TODAY = "2026-12-23"; // Thứ Tư

describe("chuyển đổi rrule", () => {
  it.each<[Recurrence, string]>([
    [{ kind: "daily" }, "FREQ=DAILY"],
    [{ kind: "interval", every: 3 }, "FREQ=DAILY;INTERVAL=3"],
    [{ kind: "weekly", days: [0, 2, 4] }, "FREQ=WEEKLY;BYDAY=MO,WE,FR"],
    [{ kind: "monthly", day: 1 }, "FREQ=MONTHLY;BYMONTHDAY=1"],
    [{ kind: "monthly", day: 30 }, "FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1"],
  ])("%j", (rule, text) => {
    expect(toRRule(rule)).toBe(text);
    expect(parseRRule(text)).toEqual(rule);
  });

  it.each(["", "FREQ=SECONDLY", "FREQ=DAILY;COUNT=2", "FREQ=DAILY;INTERVAL=0", "FREQ=WEEKLY", "FREQ=WEEKLY;BYDAY=XX", "FREQ=MONTHLY;BYMONTHDAY=32", "FREQ=MONTHLY;BYMONTHDAY=1,5"])(
    "từ chối %j",
    (text) => {
      expect(parseRRule(text)).toBeNull();
      expect(occurrences(text, TODAY, TODAY, "2027-01-05")).toEqual([]);
    },
  );
});

describe("sinh lịch", () => {
  it("hằng ngày: đủ 14 ngày kể cả hôm nay, qua năm mới", () => {
    const dates = upcoming("FREQ=DAILY", "2026-01-01", TODAY);
    expect(dates).toHaveLength(14);
    expect([dates[0], dates[13]]).toEqual([TODAY, "2027-01-05"]);
  });

  it("theo thứ trong tuần", () => {
    expect(upcoming("FREQ=WEEKLY;BYDAY=MO,SU", "2026-01-01", TODAY)).toEqual([
      "2026-12-27", "2026-12-28", "2027-01-03", "2027-01-04",
    ]);
  });

  it("mỗi N ngày: giữ nhịp từ ngày bắt đầu, không phải từ hôm nay", () => {
    expect(occurrences("FREQ=DAILY;INTERVAL=3", "2026-12-20", TODAY, "2026-12-30")).toEqual([
      "2026-12-23", "2026-12-26", "2026-12-29",
    ]);
    expect(occurrences("FREQ=DAILY;INTERVAL=3", "2026-12-21", TODAY, "2026-12-30")).toEqual([
      "2026-12-24", "2026-12-27", "2026-12-30",
    ]);
  });

  it("ngày 31 hằng tháng: tháng ngắn lấy ngày cuối", () => {
    expect(occurrences(toRRule({ kind: "monthly", day: 31 }), "2027-01-01", "2027-01-01", "2027-04-30")).toEqual([
      "2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30",
    ]);
  });

  it("không sinh trước ngày bắt đầu", () => {
    expect(upcoming("FREQ=DAILY", "2027-01-04", TODAY)).toEqual(["2027-01-04", "2027-01-05"]);
  });
});

it("chỉ bù những lần còn thiếu", () => {
  const chores = [{ id: "a", rrule: "FREQ=WEEKLY;BYDAY=MO", start_date: "2026-01-01" }];
  expect(missingInstances(chores, [{ chore_id: "a", due_date: "2026-12-28" }], TODAY)).toEqual([
    { chore_id: "a", due_date: "2027-01-04" },
  ]);
});

it("mô tả tiếng Việt", () => {
  expect(describeRecurrence("FREQ=WEEKLY;BYDAY=TU,SA", TODAY)).toBe("T3, T7 hằng tuần");
  expect(describeRecurrence("FREQ=DAILY;INTERVAL=14", TODAY)).toBe("Mỗi 14 ngày, từ 23/12");
});

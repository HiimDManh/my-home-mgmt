import { describe, expect, it } from "vitest";
import { planAssignments, recentPoints, type AssignmentInput } from "./assignment";
import { addDays } from "./dates";

const START = "2026-12-28"; // Thứ Hai
const day = (offset: number) => addDays(START, offset);
const names = ["Daniel", "Minh", "Huy", "Nam"];

function input(change: Partial<AssignmentInput> = {}): AssignmentInput {
  return {
    cycle_start: START, cycle_end: day(6), from: START,
    weights: { balance: 0.5, repeat: 2, like: -1, dislike: 2 },
    members: names.map((name) => ({ id: name, name, since: "2026-01-01" })),
    tasks: [], history: [], busy: [], pauses: [], preferences: [],
    ...change,
  };
}
const task = (id: string, effort: number, due = START, extra: Partial<AssignmentInput["tasks"][number]> = {}) =>
  ({ id, chore_id: id, title: id, effort, due_date: due, assignee_id: null, open: true, skipped: false, ...extra });
const who = (data: AssignmentInput) => Object.fromEntries(planAssignments(data).map((item) => [item.instance_id, item.member_id]));
const loads = (data: AssignmentInput) => {
  const result = who(data);
  return names.map((name) => data.tasks.reduce((sum, item) => sum + ((item.assignee_id ?? result[item.id]) === name ? item.effort : 0), 0));
};

describe("cân bằng tải", () => {
  it("cả tuần việc hằng ngày: chênh nhau không quá 1 việc nặng nhất", () => {
    const tasks = Array.from({ length: 7 }, (_, d) => [task(`bát${d}`, 2, day(d)), task(`rác${d}`, 1, day(d)), task(`cơm${d}`, 3, day(d))]).flat();
    const result = loads(input({ tasks }));
    expect(result.reduce((a, b) => a + b)).toBe(42);
    expect(Math.max(...result) - Math.min(...result)).toBeLessThanOrEqual(3);
  });

  it("việc nặng xếp trước, mỗi người một việc", () => {
    const tasks = [task("nhẹ", 1), task("nặng", 5), task("vừa", 3), task("khá", 4)];
    const plan = planAssignments(input({ tasks }));
    expect(plan.map((item) => item.instance_id)).toEqual(["nặng", "khá", "vừa", "nhẹ"]);
    expect(new Set(plan.map((item) => item.member_id)).size).toBe(4);
  });

  it("việc đã có người được giữ và tính vào điểm", () => {
    const tasks = [task("của Daniel", 5, day(0), { assignee_id: "Daniel", open: false }), task("a", 1), task("b", 1), task("c", 1)];
    const result = who(input({ tasks }));
    expect(result).not.toHaveProperty("của Daniel");
    expect(Object.values(result)).not.toContain("Daniel");
  });

  it("4 tuần qua làm nhiều thì tuần này nhẹ hơn", () => {
    const history = [{ member_id: "Daniel", chore_id: null, due_date: day(-10), points: 12 }];
    const [first, ...rest] = loads(input({ history, tasks: Array.from({ length: 8 }, (_, i) => task(`t${i}`, 2, day(i % 7))) }));
    expect(first).toBeLessThan(Math.min(...rest));
  });
});

describe("ngày bận", () => {
  it("không giao cho người bận hôm đó, vẫn giao ngày khác", () => {
    const busy = [{ member_id: "Minh", start_date: day(0), end_date: day(1) }];
    const tasks = [0, 1, 2].flatMap((d) => names.map((_, i) => task(`${d}-${i}`, 2, day(d))));
    const result = who(input({ busy, tasks }));
    for (const item of tasks) if (item.due_date <= day(1)) expect(result[item.id]).not.toBe("Minh");
    expect(Object.values(result)).toContain("Minh");
  });

  it("không ai rảnh thì để trống; một người rảnh thì nói rõ", () => {
    const busy = names.map((name) => ({ member_id: name, start_date: day(0), end_date: name === "Nam" ? day(0) : day(1) }));
    expect(planAssignments(input({ busy, tasks: [task("a", 2, day(0)), task("b", 1, day(1))] }))).toEqual([
      { instance_id: "a", member_id: null, reason: "Không ai rảnh hôm đó." },
      { instance_id: "b", member_id: "Nam", reason: "Chỉ Nam rảnh hôm đó." },
    ]);
  });

  it("tuần vắng trọn hoặc chưa vào nhà được tính bằng trung bình", () => {
    const history = [
      ...["Daniel", "Minh"].map((id) => ({ member_id: id, chore_id: null, due_date: day(-3), points: 10 })),
      { member_id: "Huy", chore_id: null, due_date: day(-10), points: 4 },
    ];
    const members = names.map((name) => ({ id: name, name, since: name === "Nam" ? day(-1) : "2026-01-01" }));
    const recent = recentPoints(input({ history, members, busy: [{ member_id: "Huy", start_date: day(-7), end_date: day(-1) }] }));
    expect(recent.get("Huy")).toBe(14); // 10 của tuần vắng + 4
    expect(recent.get("Nam")).toBeCloseTo(10 + 4 / 3);
  });

  it("bỏ qua ngày tạm dừng, ngày đã qua, việc bị khoá", () => {
    const tasks = [task("dừng", 2, day(1)), task("qua", 2, day(0)), task("khoá", 2, day(3), { open: false }), task("còn", 2, day(3))];
    expect(Object.keys(who(input({ tasks, from: day(1), pauses: [{ start_date: day(1), end_date: day(2) }] })))).toEqual(["còn"]);
  });
});

describe("xoay vòng và sở thích", () => {
  it("người làm việc này tuần trước thì tuần này đổi người", () => {
    const history = names.map((name, i) => ({ member_id: name, chore_id: i === 0 ? "wc" : "khác", due_date: day(-2), points: 4 }));
    const [item] = planAssignments(input({ history, tasks: [task("wc", 4)] }));
    expect(item.member_id).not.toBe("Daniel");
    expect(item.reason).toContain("tuần trước không làm việc này");
    // Làm từ hai tuần trước thì không còn bị trừ
    const old = history.map((row) => ({ ...row, due_date: day(-9) }));
    expect(who(input({ history: old, tasks: [task("wc", 4)] })).wc).toBe("Daniel");
  });

  it("ưu tiên người thích, tránh người không thích", () => {
    const preferences = [
      { member_id: "Nam", chore_id: "cơm", value: -1 },
      ...["Daniel", "Minh", "Huy"].map((id) => ({ member_id: id, chore_id: "wc", value: 2 })),
    ];
    const plan = planAssignments(input({ preferences, tasks: [task("cơm", 3)] }));
    expect(plan[0]).toEqual({ instance_id: "cơm", member_id: "Nam", reason: "Giao cho Nam: thích việc này." });
    expect(who(input({ preferences, tasks: [task("wc", 4)] })).wc).toBe("Nam");
  });

  it("hệ số lấy từ cấu hình", () => {
    const preferences = ["Daniel", "Minh", "Huy"].map((id) => ({ member_id: id, chore_id: "wc", value: 2 }));
    const weights = { balance: 0.5, repeat: 2, like: -1, dislike: 0 };
    expect(who(input({ preferences, weights, tasks: [task("wc", 4)] })).wc).toBe("Daniel");
  });
});

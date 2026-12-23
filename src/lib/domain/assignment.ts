import { addDays, type DateString } from "./dates.ts";

/** Dùng chung cho Server Action và Edge Function `assign` (Deno), nên import phải có đuôi .ts. */

type Period = { start_date: DateString; end_date: DateString };
export type Weights = { balance: number; repeat: number; like: number; dislike: number };
export type AssignmentInput = {
  cycle_start: DateString;
  cycle_end: DateString;
  /** Ngày đầu tiên còn chia được: đầu chu kỳ, hoặc hôm nay nếu chu kỳ đã bắt đầu. */
  from: DateString;
  weights: Weights;
  members: { id: string; name: string; since: DateString }[];
  tasks: {
    id: string;
    chore_id: string | null;
    title: string;
    effort: number;
    due_date: DateString;
    assignee_id: string | null;
    /** Chưa có người, chưa làm và không bị khoá. */
    open: boolean;
    skipped: boolean;
  }[];
  /** Việc đã xong trong 28 ngày trước chu kỳ. */
  history: { member_id: string; chore_id: string | null; due_date: DateString; points: number }[];
  busy: (Period & { member_id: string })[];
  pauses: Period[];
  preferences: { member_id: string; chore_id: string; value: number }[];
};
export type Assignment = { instance_id: string; member_id: string | null; reason: string };

const covers = (period: Period, day: DateString) => period.start_date <= day && day <= period.end_date;
const WEEKS = 4;

/**
 * Điểm 4 tuần trước chu kỳ của từng người. Tuần vắng trọn hoặc chưa vào nhà thì tính bằng
 * trung bình của những người có mặt, để quay lại không bị dồn việc.
 */
export function recentPoints({ members, history, busy, cycle_start }: AssignmentInput): Map<string, number> {
  const totals = new Map(members.map((member) => [member.id, 0]));
  for (let week = 1; week <= WEEKS; week++) {
    const start = addDays(cycle_start, -7 * week);
    const days = Array.from({ length: 7 }, (_, index) => addDays(start, index));
    const points = (id: string) =>
      history.reduce((sum, item) => (item.member_id === id && days.includes(item.due_date) ? sum + item.points : sum), 0);
    const absent = (member: AssignmentInput["members"][number]) =>
      member.since > start || days.every((day) => busy.some((item) => item.member_id === member.id && covers(item, day)));
    const present = members.filter((member) => !absent(member));
    const average = present.length ? present.reduce((sum, member) => sum + points(member.id), 0) / present.length : 0;
    for (const member of members) {
      totals.set(member.id, totals.get(member.id)! + (present.includes(member) ? points(member.id) : average));
    }
  }
  return totals;
}

/** Chia các việc còn trống: việc nặng trước, mỗi việc cho người rảnh có chi phí thấp nhất. */
export function planAssignments(input: AssignmentInput): Assignment[] {
  const { members, tasks, weights, busy, pauses, preferences, history, cycle_start, cycle_end, from } = input;
  const recent = recentPoints(input);
  const average = members.length ? [...recent.values()].reduce((sum, value) => sum + value, 0) / members.length : 0;

  const cycleDays = (Date.parse(cycle_end) - Date.parse(cycle_start)) / 86_400_000 + 1;
  const previousStart = addDays(cycle_start, -cycleDays);
  const didBefore = new Set(
    history.filter((item) => item.chore_id && item.due_date >= previousStart).map((item) => `${item.member_id} ${item.chore_id}`),
  );
  const preference = new Map(preferences.map((item) => [`${item.member_id} ${item.chore_id}`, item.value]));

  const load = new Map(members.map((member) => [member.id, 0]));
  const perDay = new Map<string, number>();
  const give = (memberId: string, task: { effort: number; due_date: DateString }) => {
    if (!load.has(memberId)) return;
    load.set(memberId, load.get(memberId)! + task.effort);
    const key = `${memberId} ${task.due_date}`;
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  };
  // Việc đã có người (tự nhận, cố định) vẫn tính vào điểm của họ.
  for (const task of tasks) if (task.assignee_id && !task.skipped) give(task.assignee_id, task);

  const open = tasks
    .filter((task) => task.open && task.due_date >= from && !pauses.some((pause) => covers(pause, task.due_date)))
    .sort((a, b) => b.effort - a.effort || compare(a.due_date, b.due_date) || compare(a.title, b.title) || compare(a.id, b.id));

  return open.map((task) => {
    const free = members.filter((member) => !busy.some((item) => item.member_id === member.id && covers(item, task.due_date)));
    if (free.length === 0) return { instance_id: task.id, member_id: null, reason: "Không ai rảnh hôm đó." };

    const ranked = free
      .map((member) => {
        const key = `${member.id} ${task.chore_id}`;
        const value = task.chore_id ? preference.get(key) : undefined;
        const balance = recent.get(member.id)! - average;
        const repeated = didBefore.has(key);
        const liked = value !== undefined && value < 0;
        return {
          member,
          balance,
          repeated,
          liked,
          load: load.get(member.id)!,
          today: perDay.get(`${member.id} ${task.due_date}`) ?? 0,
          cost:
            load.get(member.id)! +
            weights.balance * balance +
            (repeated ? weights.repeat : 0) +
            (value === undefined ? 0 : liked ? weights.like : weights.dislike),
        };
      })
      .sort((a, b) => a.cost - b.cost || a.today - b.today || a.balance - b.balance);
    const best = ranked[0];
    give(best.member.id, task);
    return { instance_id: task.id, member_id: best.member.id, reason: explain(best, ranked.slice(1)) };
  });
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

type Candidate = { member: { name: string }; load: number; balance: number; repeated: boolean; liked: boolean };

/** Một câu, tối đa hai lý do, chỉ nêu điều thật sự khác với người còn lại. */
function explain(best: Candidate, others: Candidate[]): string {
  if (others.length === 0) return `Chỉ ${best.member.name} rảnh hôm đó.`;
  const reasons: string[] = [];
  if (best.liked) reasons.push("thích việc này");
  if (others.every((other) => other.load >= best.load) && others.some((other) => other.load > best.load)) {
    reasons.push("đang ít điểm nhất trong tuần");
  }
  if (!best.repeated && others.some((other) => other.repeated)) reasons.push("tuần trước không làm việc này");
  if (best.balance < 0) reasons.push("4 tuần qua làm ít hơn trung bình");
  if (reasons.length === 0) reasons.push("cân bằng điểm nhất trong những người rảnh");
  return `Giao cho ${best.member.name}: ${reasons.slice(0, 2).join(", ")}.`;
}

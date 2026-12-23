"use client";

import { useState } from "react";
import { approvePlan, discardPlan, setPlanMember } from "@/app/(tabs)/viec-nha/phan-cong/actions";
import { FormError } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import type { Availability, DraftPlan, PlanningMember } from "@/lib/data/planning";
import { dateRange } from "@/lib/domain/availability";
import { shortDate, WEEKDAYS, weekdayIndex } from "@/lib/domain/dates";
import { notificationTime } from "@/lib/domain/notifications";

type Props = { plan: DraftPlan; members: PlanningMember[]; availability: Availability[]; showPoints: boolean };

export function PlanCard({ plan, members, availability, showPoints }: Props) {
  const { run, pending, error } = useAction();
  const [confirming, setConfirming] = useState(false);
  const days = [...new Set(plan.items.map((item) => item.dueDate))];
  const isBusy = (memberId: string, day: string) =>
    availability.some((item) => item.member_id === memberId && item.start_date <= day && day <= item.end_date);
  const load = (memberId: string) => {
    const assigned = plan.assigned[memberId] ?? { points: 0, count: 0 };
    const items = plan.items.filter((item) => item.memberId === memberId);
    return showPoints
      ? `${items.reduce((sum, item) => sum + item.effort, assigned.points)} điểm`
      : `${assigned.count + items.length} việc`;
  };
  const unassigned = plan.items.filter((item) => item.memberId === null).length;

  return (
    <section aria-labelledby={`plan-${plan.id}`} className="space-y-4 rounded-lg border p-4">
      <div className="space-y-1">
        <h2 id={`plan-${plan.id}`} className="font-medium">Bản nháp {dateRange(plan.start_date, plan.end_date)}</h2>
        <p className="text-sm text-muted-foreground">
          {plan.approve_by ? `Tự chốt lúc: ${notificationTime(plan.approve_by)}` : "Bản tạo tay, chỉ áp dụng khi bạn duyệt"}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
        {members.map((member) => (
          <div key={member.id} className="flex justify-between gap-2">
            <dt className="min-w-0 truncate">{member.display_name}</dt>
            <dd className="shrink-0 font-medium tabular-nums">{load(member.id)}</dd>
          </div>
        ))}
      </dl>
      {unassigned > 0 && <p className="text-sm">{unassigned} việc chưa có người, sẽ để trống cho ai rảnh nhận.</p>}

      {days.map((day) => (
        <div key={day} className="space-y-1">
          <h3 className="text-sm font-medium">{WEEKDAYS[weekdayIndex(day)]} {shortDate(day)}</h3>
          <ul className="divide-y border-y">
            {plan.items.filter((item) => item.dueDate === day).map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-2 text-sm">
                <p className="min-w-0 flex-1 break-words">
                  {item.title}{showPoints && <span className="text-muted-foreground"> · {item.effort} điểm</span>}
                  <span className="block text-xs text-muted-foreground">{item.reason}</span>
                </p>
                <select
                  aria-label={`Người làm: ${item.title}, ${shortDate(day)}`}
                  className="h-11 w-32 shrink-0 rounded-lg border bg-background px-2 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  value={item.memberId ?? ""}
                  disabled={pending}
                  onChange={(event) => {
                    const memberId = event.target.value || null;
                    run(() => setPlanMember(plan.id, item.id, memberId));
                  }}
                >
                  <option value="">Để trống</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>{member.display_name}{isBusy(member.id, day) ? " (bận)" : ""}</option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <FormError message={error} />
      <div className="flex gap-2">
        <Button className="h-11 flex-1" disabled={pending} onClick={() => run(() => approvePlan(plan.id))}>Duyệt và báo cả nhà</Button>
        <Button
          variant="outline"
          className="h-11 px-4"
          disabled={pending}
          onClick={() => (confirming ? run(() => discardPlan(plan.id)) : setConfirming(true))}
        >
          {confirming ? "Bấm lần nữa để bỏ" : "Bỏ"}
        </Button>
      </div>
    </section>
  );
}

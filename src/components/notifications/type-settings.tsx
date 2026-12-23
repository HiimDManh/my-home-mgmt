"use client";

import { useOptimistic } from "react";
import { saveMutedTypes } from "@/app/(tabs)/nha/thong-bao/actions";
import { FormError } from "@/components/text-field";
import { useAction } from "@/components/use-action";
import { NOTIFICATION_TYPES, type NotificationType } from "@/lib/domain/notifications";

type Props = {
  muted: NotificationType[];
  schedule: { morning_digest_at: string; chore_reminder_at: string };
  quiet: { from: string; to: string };
};

export function TypeSettings({ muted: saved, schedule, quiet }: Props) {
  const [muted, setMuted] = useOptimistic(saved);
  const { run, pending, error } = useAction();
  const labels: Record<NotificationType, [string, string]> = {
    digest: ["Tóm tắt buổi sáng", `${schedule.morning_digest_at}: việc hôm nay và việc quá hạn`],
    chore_reminder: ["Nhắc buổi tối", `${schedule.chore_reminder_at}: khi bạn còn việc chưa xong`],
    bill: ["Hoá đơn", "Sắp đến hạn hoặc quá hạn"],
    swap: ["Nhờ làm hộ", "Có người nhờ bạn hoặc trả lời bạn"],
    assignment: ["Phân công thay đổi", "Bạn được giao hoặc được bỏ việc"],
    weekly: ["Lịch tuần mới", "Số việc tuần tới và tổng kết tuần vừa rồi"],
    household: ["Tin chung của nhà", "Tạm dừng việc nhà, đổi vai trò hoặc quyền, lời nhắn cả nhà"],
    expense: ["Khoản chi và chuyển tiền", "Khoản chi có phần của bạn, xác nhận chuyển tiền"],
  };
  const toggle = (type: NotificationType) =>
    run(() => {
      const next = muted.includes(type) ? muted.filter((item) => item !== type) : [...muted, type];
      setMuted(next);
      return saveMutedTypes(next);
    });

  return (
    <section aria-labelledby="types" className="space-y-2">
      <h2 id="types" className="font-medium">Bạn muốn nhận</h2>
      <ul className="divide-y rounded-lg border">
        {NOTIFICATION_TYPES.map((type) => (
          <li key={type}>
            <label className="flex min-h-14 items-center gap-4 px-4 py-2 text-sm">
              <span className="min-w-0 flex-1">
                {labels[type][0]}
                <span className="block text-xs text-muted-foreground">{labels[type][1]}</span>
              </span>
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={!muted.includes(type)}
                disabled={pending}
                onChange={() => toggle(type)}
              />
            </label>
          </li>
        ))}
      </ul>
      <FormError message={error} />
      <p className="text-xs text-muted-foreground">
        Loại đã tắt vẫn có trong danh sách Gần đây.
        {quiet.from !== quiet.to && ` Từ ${quiet.from} đến ${quiet.to} máy không kêu, thông báo dời tới ${quiet.to}.`}
      </p>
    </section>
  );
}

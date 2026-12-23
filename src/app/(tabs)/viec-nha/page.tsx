import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/centered-page";
import { WeekView } from "@/components/chores/week-view";
import { LinkList } from "@/components/link-list";
import { buttonVariants } from "@/components/ui/button";
import { requireMember } from "@/lib/auth";
import { fetchBoard } from "@/lib/data/board";
import { getConfig, getMyPermissions } from "@/lib/data/config";
import { hasDraftPlan } from "@/lib/data/planning";
import { ensureSchedule } from "@/lib/data/schedule";
import { weekRange } from "@/lib/domain/board-range";
import { todayInVietnam } from "@/lib/domain/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Việc nhà" };

export default async function ChoresPage() {
  const me = await requireMember();
  const today = todayInVietnam();
  const [permissions, config, hasDraft] = await Promise.all([getMyPermissions(), getConfig(), hasDraftPlan(), ensureSchedule(today)]);
  const canManage = permissions.has("schedule.manage");
  const showPoints = config.features.value.effort_points;
  const { from, to } = weekRange(today);
  const board = await fetchBoard(await createClient(), from, to);
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <PageTitle title="Việc nhà" />
        <Link href="/viec-nha/lap-lai" className={buttonVariants({ variant: "outline", className: "h-11 px-4" })}>
          Việc lặp lại
        </Link>
      </div>
      <LinkList
        items={[
          { href: "/viec-nha/cua-toi", title: "Việc của tôi", note: showPoints ? "Hôm nay, trong tuần, điểm và lịch sử" : "Hôm nay, trong tuần và lịch sử" },
          ...(canManage
            ? [{ href: "/viec-nha/phan-cong" as const, title: "Phân công", note: hasDraft ? "Có bản nháp chờ bạn duyệt" : "Để app chia các việc đang trống" }]
            : []),
        ]}
      />
      <WeekView meId={me.id} canManage={canManage} showPoints={showPoints} today={today} board={board} />
    </>
  );
}

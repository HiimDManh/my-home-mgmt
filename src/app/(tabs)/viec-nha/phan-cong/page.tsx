import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { PlanCard } from "@/components/planning/plan-card";
import { SuggestButtons } from "@/components/planning/suggest-buttons";
import { can, requireMember } from "@/lib/auth";
import { getConfig } from "@/lib/data/config";
import { getDraftPlans } from "@/lib/data/planning";

export const metadata: Metadata = { title: "Phân công" };

export default async function PlanPage() {
  await requireMember();
  if (!(await can("schedule.manage"))) {
    return (
      <>
        <BackLink href="/viec-nha">Lịch tuần</BackLink>
        <PageTitle title="Phân công">Chỉ người quản lý lịch xem và duyệt được bản nháp.</PageTitle>
      </>
    );
  }
  const [{ plans, members, availability }, config] = await Promise.all([getDraftPlans(), getConfig()]);
  const showPoints = config.features.value.effort_points;
  return (
    <>
      <div>
        <BackLink href="/viec-nha">Lịch tuần</BackLink>
        <PageTitle title="Phân công">App chia các việc đang trống theo {showPoints ? "điểm công sức" : "số việc"}, ngày bận và sở thích. Bạn duyệt rồi lịch mới đổi.</PageTitle>
      </div>
      <SuggestButtons />
      {plans.length === 0 && <p className="text-sm text-muted-foreground">Chưa có bản nháp nào.</p>}
      {plans.map((plan) => <PlanCard key={plan.id} plan={plan} members={members} availability={availability} showPoints={showPoints} />)}
    </>
  );
}

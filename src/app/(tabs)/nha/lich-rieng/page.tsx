import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { AvailabilitySection } from "@/components/planning/availability-section";
import { PreferenceList } from "@/components/planning/preference-list";
import { can, requireMember } from "@/lib/auth";
import { getPersonalPlanning } from "@/lib/data/planning";
import { todayInVietnam } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Lịch vắng và sở thích" };

export default async function PersonalPlanningPage() {
  const me = await requireMember();
  const today = todayInVietnam();
  const [{ members, availability, chores, preferences }, canManage] = await Promise.all([getPersonalPlanning(today), can("schedule.manage")]);
  return (
    <>
      <div>
        <BackLink href="/nha">Nhà</BackLink>
        <PageTitle title="Lịch vắng và sở thích">App dùng thông tin này khi chia việc.</PageTitle>
      </div>
      <AvailabilitySection meId={me.id} canManage={canManage} today={today} members={members} items={availability} />
      <PreferenceList chores={chores} preferences={preferences} />
    </>
  );
}

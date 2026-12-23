import type { Metadata } from "next";
import { NoAccess } from "@/components/admin/no-access";
import { PauseSection } from "@/components/admin/pause-section";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { getPauses } from "@/lib/data/admin";
import { getMyPermissions } from "@/lib/data/config";
import { todayInVietnam } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Tạm dừng lịch" };

export default async function PausePage() {
  if (!(await getMyPermissions()).has("schedule.manage")) return <NoAccess title="Tạm dừng lịch" />;
  const today = todayInVietnam();
  return (
    <>
      <div>
        <BackLink href="/nha/quan-tri">Quản trị</BackLink>
        <PageTitle title="Tạm dừng lịch">Việc lặp lại trong những ngày này được bỏ qua và không nhắc ai. Việc một lần và hoá đơn vẫn giữ.</PageTitle>
      </div>
      <PauseSection pauses={await getPauses(today)} today={today} />
    </>
  );
}

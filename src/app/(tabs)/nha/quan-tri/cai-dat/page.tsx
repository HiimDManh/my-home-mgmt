import type { Metadata } from "next";
import { AlgorithmForm, ExpenseRulesForm, FeatureToggles, QuietForm, ScheduleForm } from "@/components/admin/config-forms";
import { NoAccess } from "@/components/admin/no-access";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { getConfig, getMyPermissions } from "@/lib/data/config";

export const metadata: Metadata = { title: "Cài đặt nhà" };

export default async function SettingsPage() {
  if (!(await getMyPermissions()).has("settings.manage")) return <NoAccess title="Cài đặt nhà" />;
  const config = await getConfig();
  return (
    <>
      <div>
        <BackLink href="/nha/quan-tri">Quản trị</BackLink>
        <PageTitle title="Cài đặt nhà">Có hiệu lực ngay cho cả nhà. Đổi nhầm thì hoàn tác trong Nhật ký.</PageTitle>
      </div>
      <FeatureToggles {...config.features} />
      <ScheduleForm {...config.schedule} />
      <QuietForm {...config.quiet_hours} />
      <ExpenseRulesForm {...config.expense_rules} showFund={config.features.value.fund} />
      <AlgorithmForm {...config.algorithm} />
    </>
  );
}

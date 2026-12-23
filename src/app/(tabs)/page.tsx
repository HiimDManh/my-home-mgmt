import { PageTitle } from "@/components/centered-page";
import { requireMember } from "@/lib/auth";

export default async function TodayPage() {
  const member = await requireMember();
  return <PageTitle title={`Chào ${member.display_name}`}>Chưa có việc nào cho hôm nay.</PageTitle>;
}

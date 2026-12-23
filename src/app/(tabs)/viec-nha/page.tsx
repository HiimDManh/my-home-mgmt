import type { Metadata } from "next";
import { PageTitle } from "@/components/centered-page";
import { requireMember } from "@/lib/auth";

export const metadata: Metadata = { title: "Việc nhà" };

export default async function ChoresPage() {
  await requireMember();
  return <PageTitle title="Việc nhà">Lịch tuần của cả nhà sẽ hiện ở đây.</PageTitle>;
}

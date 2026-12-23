import type { Metadata } from "next";
import { PageTitle } from "@/components/centered-page";
import { requireMember } from "@/lib/auth";

export const metadata: Metadata = { title: "Chi tiêu" };

export default async function ExpensesPage() {
  await requireMember();
  return <PageTitle title="Chi tiêu">Khoản chi, quỹ chung và hoá đơn sẽ hiện ở đây.</PageTitle>;
}

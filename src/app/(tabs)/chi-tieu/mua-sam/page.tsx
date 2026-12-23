import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { ShoppingList } from "@/components/finance/shopping-list";
import { getFinanceContext } from "@/lib/data/finance";
import { getShopping } from "@/lib/data/planning";
import { todayInVietnam } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Mua sắm" };

export default async function ShoppingPage() {
  const context = await getFinanceContext();
  if (!context.features.shopping) redirect("/chi-tieu");
  const today = todayInVietnam();
  const { open, bought } = await getShopping(today);
  return (
    <>
      <div>
        <BackLink href="/chi-tieu">Chi tiêu</BackLink>
        <PageTitle title="Mua sắm">Hết gì thì thêm vào đây. Ai đi chợ thì chọn món đã mua rồi ghi tiền.</PageTitle>
      </div>
      <ShoppingList context={context} today={today} open={open} bought={bought} />
    </>
  );
}

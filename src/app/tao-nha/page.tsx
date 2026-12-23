import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { CenteredPage, PageTitle } from "@/components/centered-page";
import { Button } from "@/components/ui/button";
import { getCurrentMember, getUserId } from "@/lib/auth";
import { CreateHouseholdForm } from "./create-household-form";

export const metadata: Metadata = { title: "Tạo nhà" };

export default function CreateHouseholdPage() {
  return (
    <CenteredPage>
      <CreateHousehold />
    </CenteredPage>
  );
}

async function CreateHousehold() {
  if (!(await getUserId())) redirect("/dang-nhap");
  if (await getCurrentMember()) redirect("/");
  return (
    <>
      <PageTitle title="Tạo nhà mới">
        Bạn sẽ là Admin. Nếu nhà đã có người tạo, đừng tạo thêm: nhờ Admin gửi link mời rồi mở link đó.
      </PageTitle>
      <CreateHouseholdForm />
      <form action={signOut.bind(null, undefined)}>
        <Button type="submit" variant="ghost" className="h-11 w-full">Đăng xuất</Button>
      </form>
    </>
  );
}

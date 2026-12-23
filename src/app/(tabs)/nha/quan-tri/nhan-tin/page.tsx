import type { Metadata } from "next";
import { BroadcastForm } from "@/components/admin/broadcast-form";
import { NoAccess } from "@/components/admin/no-access";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { getMyPermissions } from "@/lib/data/config";

export const metadata: Metadata = { title: "Nhắn cả nhà" };

export default async function BroadcastPage() {
  if (!(await getMyPermissions()).has("notify.broadcast")) return <NoAccess title="Nhắn cả nhà" />;
  return (
    <>
      <div>
        <BackLink href="/nha/quan-tri">Quản trị</BackLink>
        <PageTitle title="Nhắn cả nhà">Mọi người nhận thông báo trên máy. Trong giờ yên lặng thì dời tới sáng.</PageTitle>
      </div>
      <BroadcastForm />
    </>
  );
}

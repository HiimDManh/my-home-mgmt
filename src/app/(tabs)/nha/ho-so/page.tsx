import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { LinkList } from "@/components/link-list";
import { BankForm } from "@/components/profile/bank-form";
import { ProfileForm } from "@/components/profile/profile-form";
import { getMyProfile } from "@/lib/data/personal";

export const metadata: Metadata = { title: "Hồ sơ" };

export default async function ProfilePage() {
  const { name, phone, bank } = await getMyProfile();
  return (
    <>
      <div>
        <BackLink href="/nha">Nhà</BackLink>
        <PageTitle title="Hồ sơ" />
      </div>
      <ProfileForm name={name} phone={phone} />
      <BankForm initial={bank} />
      <LinkList
        items={[
          { href: "/nha/lich-rieng", title: "Lịch vắng và sở thích" },
          { href: "/nha/thong-bao", title: "Cài đặt thông báo" },
        ]}
      />
    </>
  );
}

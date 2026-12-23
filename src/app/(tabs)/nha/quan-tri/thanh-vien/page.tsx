import type { Metadata } from "next";
import { InviteForm } from "@/components/admin/invite-form";
import { MemberList } from "@/components/admin/member-list";
import { NoAccess } from "@/components/admin/no-access";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { requireMember } from "@/lib/auth";
import { getAdminMembers } from "@/lib/data/admin";
import { getMyPermissions } from "@/lib/data/config";

export const metadata: Metadata = { title: "Quản lý thành viên" };

export default async function MembersPage() {
  const me = await requireMember();
  if (!(await getMyPermissions()).has("members.manage")) return <NoAccess title="Quản lý thành viên" />;
  const isAdmin = me.role === "admin";
  return (
    <>
      <div>
        <BackLink href="/nha/quan-tri">Quản trị</BackLink>
        <PageTitle title="Quản lý thành viên">
          {isAdmin ? "Admin có mọi quyền. Quản lý chỉ làm được những mảng bạn bật." : "Đổi vai trò và cấp quyền thì chỉ Admin làm được."}
        </PageTitle>
      </div>
      <InviteForm roles={isAdmin ? ["member", "manager", "admin"] : ["member"]} />
      <MemberList meId={me.id} isAdmin={isAdmin} members={await getAdminMembers()} />
    </>
  );
}

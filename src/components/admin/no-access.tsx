import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";

export function NoAccess({ title }: { title: string }) {
  return (
    <div>
      <BackLink href="/nha/quan-tri">Quản trị</BackLink>
      <PageTitle title={title}>Bạn chưa được giao quản lý mảng này. Nhờ Admin cấp quyền nếu cần.</PageTitle>
    </div>
  );
}

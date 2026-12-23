import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { LinkList, type LinkItem } from "@/components/link-list";
import { getMyPermissions } from "@/lib/data/config";

export const metadata: Metadata = { title: "Quản trị" };

export default async function AdminPage() {
  const permissions = await getMyPermissions();
  const items: LinkItem[] = [
    ...(permissions.has("members.manage") ? [{ href: "/nha/quan-tri/thanh-vien" as const, title: "Thành viên", note: "Mời, đổi vai trò, cấp quyền" }] : []),
    ...(permissions.has("settings.manage") ? [{ href: "/nha/quan-tri/cai-dat" as const, title: "Cài đặt nhà", note: "Tính năng, giờ giấc, quy tắc chi tiêu" }] : []),
    ...(permissions.has("schedule.manage")
      ? [
          { href: "/viec-nha/phan-cong" as const, title: "Phân công", note: "Tạo gợi ý và duyệt" },
          { href: "/nha/quan-tri/tam-dung" as const, title: "Tạm dừng lịch", note: "Tết, cả nhà đi vắng" },
        ]
      : []),
    ...(permissions.has("chores.manage") ? [{ href: "/viec-nha/lap-lai" as const, title: "Việc lặp lại", note: "Lịch lặp, công sức, người phụ trách cố định" }] : []),
    ...(permissions.has("bills.manage") ? [{ href: "/chi-tieu/hoa-don" as const, title: "Hoá đơn", note: "Hạn đóng, người đóng, cách chia" }] : []),
    ...(permissions.has("notify.broadcast") ? [{ href: "/nha/quan-tri/nhan-tin" as const, title: "Nhắn cả nhà", note: "Gửi thông báo tới mọi người" }] : []),
    { href: "/nha/quan-tri/nhat-ky", title: "Nhật ký", note: "Ai đã đổi gì, hoàn tác khi cần" },
  ];
  return (
    <>
      <div>
        <BackLink href="/nha">Nhà</BackLink>
        <PageTitle title="Quản trị">{permissions.size === 0 ? "Bạn chưa được giao quản lý mảng nào." : "Chỉ hiện những mảng bạn được giao."}</PageTitle>
      </div>
      <LinkList items={items} />
    </>
  );
}

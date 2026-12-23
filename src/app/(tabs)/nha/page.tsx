import type { Metadata } from "next";
import { z } from "zod";
import { PageTitle } from "@/components/centered-page";
import { LinkList, type LinkItem } from "@/components/link-list";
import { SignOutButton } from "@/components/notifications/sign-out-button";
import { requireMember } from "@/lib/auth";
import { getMyPermissions } from "@/lib/data/config";
import { ROLE_LABEL, ROLES } from "@/lib/domain/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Nhà" };

const membersSchema = z.array(z.object({ id: z.uuid(), display_name: z.string(), role: z.enum(ROLES) }));

export default async function HomePage() {
  const me = await requireMember();
  const supabase = await createClient();
  const [{ data, error }, permissions] = await Promise.all([
    supabase.from("members").select("id, display_name, role").eq("active", true).order("created_at"),
    getMyPermissions(),
  ]);
  if (error) throw new Error(error.message);
  const members = membersSchema.parse(data);
  const links: LinkItem[] = [
    { href: "/nha/tong-quan", title: "Tổng quan nhà", note: "Lịch tuần, chi tháng này, hoá đơn sắp đến hạn" },
    { href: "/nha/ho-so", title: "Hồ sơ", note: "Tên, số điện thoại, tài khoản nhận tiền" },
    { href: "/nha/lich-rieng", title: "Lịch vắng và sở thích", note: "Báo ngày vắng nhà, chọn việc thích làm" },
    { href: "/nha/thong-bao", title: "Thông báo", note: "Bật nhắc việc, hoá đơn trên máy này" },
    permissions.size > 0
      ? { href: "/nha/quan-tri", title: "Quản trị", note: "Thành viên, cài đặt, tạm dừng lịch, nhật ký" }
      : { href: "/nha/quan-tri/nhat-ky", title: "Nhật ký", note: "Những thay đổi liên quan đến bạn" },
  ];

  return (
    <>
      <PageTitle title={me.households.name} />
      <LinkList items={links} />
      <section aria-labelledby="members" className="space-y-2">
        <h2 id="members" className="font-medium">Thành viên</h2>
        <ul className="divide-y rounded-lg border">
          {members.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="min-w-0 truncate">
                {member.display_name}
                {member.id === me.id && <span className="text-muted-foreground"> (bạn)</span>}
              </span>
              <span className="shrink-0 text-sm text-muted-foreground">{ROLE_LABEL[member.role]}</span>
            </li>
          ))}
        </ul>
      </section>
      <SignOutButton />
    </>
  );
}

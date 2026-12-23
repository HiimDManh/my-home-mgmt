import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { PageTitle } from "@/components/centered-page";
import { SignOutButton } from "@/components/notifications/sign-out-button";
import { can, requireMember } from "@/lib/auth";
import { ROLE_LABEL, ROLES } from "@/lib/domain/permissions";
import { createClient } from "@/lib/supabase/server";
import { BankForm } from "./bank-form";
import { InviteForm } from "./invite-form";

export const metadata: Metadata = { title: "Nhà" };

const membersSchema = z.array(z.object({ id: z.uuid(), display_name: z.string(), role: z.enum(ROLES) }));

export default async function HomePage() {
  const me = await requireMember();
  const supabase = await createClient();
  const [{ data, error }, bank, canInvite] = await Promise.all([
    supabase.from("members").select("id, display_name, role").eq("active", true).order("created_at"),
    supabase.from("member_private").select("bank_bin, bank_account, bank_account_name").eq("member_id", me.id).maybeSingle(),
    can("members.manage"),
  ]);
  if (error ?? bank.error) throw new Error((error ?? bank.error)?.message);
  const members = membersSchema.parse(data);

  return (
    <>
      <PageTitle title={me.households.name} />
      <Link
        href="/nha/thong-bao"
        className="flex min-h-14 items-center justify-between gap-4 rounded-lg border px-4 py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span>
          Thông báo
          <span className="block text-xs text-muted-foreground">Bật nhắc việc, hoá đơn trên máy này</span>
        </span>
        <span aria-hidden>→</span>
      </Link>
      <Link
        href="/nha/lich-rieng"
        className="flex min-h-14 items-center justify-between gap-4 rounded-lg border px-4 py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span>
          Lịch vắng và sở thích
          <span className="block text-xs text-muted-foreground">Báo ngày vắng nhà, chọn việc thích làm</span>
        </span>
        <span aria-hidden>→</span>
      </Link>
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
      {canInvite && <InviteForm roles={me.role === "admin" ? ["member", "manager", "admin"] : ["member"]} />}
      <BankForm
        initial={{
          bin: bank.data?.bank_bin ?? "",
          account: bank.data?.bank_account ?? "",
          accountName: bank.data?.bank_account_name ?? "",
        }}
      />
      <SignOutButton />
    </>
  );
}

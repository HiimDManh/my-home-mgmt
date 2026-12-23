import type { Metadata } from "next";
import { z } from "zod";
import { signOut } from "@/app/auth/actions";
import { PageTitle } from "@/components/centered-page";
import { Button } from "@/components/ui/button";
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
      <form action={signOut}>
        <Button type="submit" variant="outline" className="h-11 w-full">Đăng xuất</Button>
      </form>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { CenteredPage, PageTitle } from "@/components/centered-page";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentMember, getUserId } from "@/lib/auth";
import { ROLE_LABEL, ROLES } from "@/lib/domain/permissions";
import { createClient } from "@/lib/supabase/server";
import { AcceptInviteForm } from "./accept-invite-form";

// Token nằm trong URL nên không gửi referrer ra ngoài và không cho index.
export const metadata: Metadata = { title: "Lời mời", referrer: "no-referrer", robots: { index: false } };

const inviteSchema = z
  .object({ household_name: z.string(), role: z.enum(ROLES), status: z.enum(["valid", "used", "expired"]) })
  .nullable();

export default function InvitePage({ params }: PageProps<"/moi/[token]">) {
  return (
    <CenteredPage>
      <Invite params={params} />
    </CenteredPage>
  );
}

async function Invite({ params }: Pick<PageProps<"/moi/[token]">, "params">) {
  const { token } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_invite", { token }).maybeSingle();
  if (error) throw new Error(error.message);
  const invite = inviteSchema.parse(data);

  if (invite?.status !== "valid") {
    return (
      <PageTitle title="Link mời không dùng được">
        {invite?.status === "used" ? "Link này đã có người dùng." : "Link này sai hoặc đã hết hạn."} Nhờ Admin gửi link mới.
      </PageTitle>
    );
  }

  if (await getCurrentMember()) {
    return (
      <>
        <PageTitle title="Bạn đã thuộc một nhà">
          Mỗi tài khoản chỉ ở một nhà. Để vào {invite.household_name}, hãy đăng nhập bằng tài khoản khác.
        </PageTitle>
        <Link href="/" className={buttonVariants({ className: "h-11" })}>Về nhà của tôi</Link>
      </>
    );
  }

  return (
    <>
      <PageTitle title={`Vào ${invite.household_name}`}>
        Bạn được mời với vai trò {ROLE_LABEL[invite.role]}.
      </PageTitle>
      {(await getUserId()) ? (
        <AcceptInviteForm token={token} />
      ) : (
        <Link
          href={`/dang-nhap?next=${encodeURIComponent(`/moi/${token}`)}`}
          className={buttonVariants({ className: "h-11" })}
        >
          Đăng nhập để tham gia
        </Link>
      )}
    </>
  );
}

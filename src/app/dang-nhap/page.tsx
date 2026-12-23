import type { Metadata } from "next";
import { CenteredPage, PageTitle } from "@/components/centered-page";
import { safePath } from "@/lib/domain/safe-path";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Đăng nhập" };

export default function LoginPage({ searchParams }: PageProps<"/dang-nhap">) {
  return (
    <CenteredPage>
      <Login searchParams={searchParams} />
    </CenteredPage>
  );
}

async function Login({ searchParams }: Pick<PageProps<"/dang-nhap">, "searchParams">) {
  const { next, loi } = await searchParams;
  return (
    <>
      <PageTitle title="Nhà Mình">Việc nhà, chi tiêu chung và lịch của cả nhà ở một chỗ.</PageTitle>
      <LoginForm
        next={safePath(next)}
        initialError={loi ? "Chưa đăng nhập được. Nếu bạn mở link từ email, link có thể đã hết hạn: gửi lại link mới nhé." : undefined}
      />
    </>
  );
}

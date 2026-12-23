# Nhà Mình

PWA quản lý việc nhà và chi tiêu chung. Tiến độ: [progress.md](progress.md).

## Chạy trên máy

Cần Node 24 và một project Supabase (gói miễn phí là đủ).

```bash
npm install
cp .env.example .env.local        # điền URL và publishable key của Supabase
npx supabase login
npx supabase link                 # chọn project
npm run db:push                   # tạo bảng và quyền
npm run dev
```

Muốn có dữ liệu mẫu trên project **chỉ để thử**: `npx supabase db push --remote --include-seed`. Đừng chạy lệnh này trên
database cả nhà đang dùng.

## Cấu hình đăng nhập trong Supabase Dashboard

1. **Authentication → URL Configuration:** Site URL là địa chỉ app; Redirect URLs thêm `http://localhost:3000/**`
   và `https://<tên-miền>/**`.
2. **Google:** tạo OAuth Client loại Web trong Google Cloud Console, redirect URI là
   `https://<project>.supabase.co/auth/v1/callback`; dán Client ID và Secret vào Authentication → Providers → Google.
3. **Email:** dán nội dung `supabase/templates/login.html` vào hai mẫu *Magic Link* và *Confirm signup*. Email mặc định
   của Supabase bị giới hạn số lượng và người nhận; muốn cả nhà dùng link email thì cấu hình SMTP riêng.

## Cài đặt thông báo

Làm một lần cho mỗi project Supabase, sau khi đã `npm run db:push`:

```bash
npm run push:setup    # tạo khoá, lưu vào Supabase, deploy Edge Function
```

Sau này sửa `supabase/functions` hoặc thuật toán phân công thì chạy `npm run push:deploy`. Mỗi người tự bật trong app: **Nhà → Thông báo**.
iPhone cần iOS 16.4 trở lên và phải thêm app vào màn hình chính trước; trang đó có hướng dẫn. Thông báo chỉ chạy trên
HTTPS (hoặc `localhost`).

Không thấy thông báo tới: xem log ở Dashboard → Edge Functions → push (gửi) và assign (lập bản nháp phân công), và Integrations → Cron.

## Deploy Vercel

Import repo, thêm 3 biến trong `.env.example` (`NEXT_PUBLIC_SITE_URL` là tên miền thật), rồi deploy.

## Kiểm tra

```bash
npm run check    # lint + typecheck + test (không cần Supabase hay Docker)
npm run build
```

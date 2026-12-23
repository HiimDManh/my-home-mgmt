# Tiến độ

Cập nhật: 2026-12-23

**Hiện tại:** Giai đoạn 0 đã code xong, database đã push lên Supabase cloud; chờ Daniel thử đăng nhập thật.
**Tiếp theo:** Giai đoạn 1, Việc nhà (`docs/phases.md`), khi được giao.

| Giai đoạn | Trạng thái |
| --- | --- |
| 0. Nền tảng | Code xong, DB đã lên cloud; chưa thử đăng nhập thật, chưa deploy |
| 1. Việc nhà | Chưa làm |
| 2. Chi tiêu | Chưa làm |
| 3. Thông báo & PWA | Chưa làm |
| 4. Gợi ý thông minh | Chưa làm |
| 4b. Phân quyền chi tiết & quản trị | Nền DB có sẵn, chưa có giao diện |
| Kiểm tra cuối | Chưa làm |

## Đã kiểm tra ở giai đoạn 0
- `npm run check`, `npm run build`; test RLS trên PGlite: chéo nhà, vai trò, lời mời, 24 giờ, tổng phần chia
- Chạy bản build bằng trình duyệt với Supabase giả lập: đăng nhập, tạo nhà, mời, nhận lời mời, 4 tab

## Chưa kiểm tra
- Google OAuth, gửi email thật, deploy Vercel

## Cần nhớ cho giai đoạn sau
- GĐ 1: cần RPC cho đánh dấu xong, nhận/từ chối đổi việc (member không có quyền UPDATE `chore_instances`);
  thêm bảng vào publication `supabase_realtime`; cài TanStack Query, date-fns-tz, rrule
- GĐ 2: ghi khoản chi phải qua RPC (trigger kiểm tra tổng phần chia lúc commit); RPC đóng hoá đơn, xác nhận
  nhận tiền; RPC trả thông tin VietQR chỉ khi người gọi đang nợ người đó
- GĐ 4: chưa có chỗ lưu bản nháp phân công, cần thêm migration
- GĐ 4b: `audit_logs` có bảng nhưng chưa có trigger ghi

## Câu hỏi đang mở
- Xem các mục "chờ xác nhận" trong `docs/decisions.md`

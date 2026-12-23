# Tiến độ

Cập nhật: 2026-12-23

**Hiện tại:** Giai đoạn 4b đã code xong trên nhánh `giai-doan-4b`; migration 10 đã lên cloud.
**Tiếp theo:** Daniel thử thật và review, rồi "Kiểm tra cuối" khi được giao.

| Giai đoạn | Trạng thái |
| --- | --- |
| 0. Nền tảng | Xong, DB đã lên cloud; chưa xác nhận đăng nhập thật, chưa deploy |
| 1. Việc nhà | Xong, DB đã lên cloud; chưa xác nhận realtime với Supabase thật |
| 2. Chi tiêu | Code xong, DB đã lên cloud; chưa thử với Supabase thật |
| 3. Thông báo & PWA | Code xong, đã lên cloud; chưa thử trên điện thoại thật |
| 4. Gợi ý thông minh | Code xong, đã lên cloud; chưa thử với dữ liệu thật |
| 4b. Phân quyền chi tiết & quản trị | Code xong, đã lên cloud; chưa thử với dữ liệu thật |
| Kiểm tra cuối | Chưa làm |

## Chưa kiểm tra
- Realtime: mở app trên hai máy, một bên đánh dấu xong, bên kia phải tự đổi
- Quét mã VietQR bằng app ngân hàng thật
- Thông báo đẩy thật trên Android và iPhone (cần HTTPS nên phải deploy Vercel trước)
- Cron tối Chủ nhật gọi function `assign` trên cloud (function đã khởi động được, chưa có lần chạy thật)
- Google OAuth, gửi email thật, deploy Vercel

## Cần nhớ cho giai đoạn sau
- Ảnh xác nhận để lại sau; cột `chore_instances.locked` chưa dùng
- Kiểm tra cuối: chưa có Playwright trong repo

## Câu hỏi đang mở
- Các mục "chờ xác nhận" trong `docs/decisions.md`

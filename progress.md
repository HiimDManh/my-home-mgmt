# Tiến độ

Cập nhật: 2026-12-23

**Hiện tại:** Giai đoạn 4 đã code xong trên nhánh `giai-doan-4`; migration 9, function `push` và `assign` đã lên cloud.
**Tiếp theo:** Daniel thử thật và review (lần chạy tự động đầu tiên: 20:00 Chủ nhật 27/12/2026), rồi giai đoạn 4b khi được giao.

| Giai đoạn | Trạng thái |
| --- | --- |
| 0. Nền tảng | Xong, DB đã lên cloud; chưa xác nhận đăng nhập thật, chưa deploy |
| 1. Việc nhà | Xong, DB đã lên cloud; chưa xác nhận realtime với Supabase thật |
| 2. Chi tiêu | Code xong, DB đã lên cloud; chưa thử với Supabase thật |
| 3. Thông báo & PWA | Code xong, đã lên cloud; chưa thử trên điện thoại thật |
| 4. Gợi ý thông minh | Code xong, đã lên cloud; chưa thử với dữ liệu thật |
| 4b. Phân quyền chi tiết & quản trị | Nền DB có sẵn, chưa có giao diện |
| Kiểm tra cuối | Chưa làm |

## Chưa kiểm tra
- Realtime: mở app trên hai máy, một bên đánh dấu xong, bên kia phải tự đổi
- Quét mã VietQR bằng app ngân hàng thật
- Thông báo đẩy thật trên Android và iPhone (cần HTTPS nên phải deploy Vercel trước)
- Cron tối Chủ nhật gọi function `assign` trên cloud (function đã khởi động được, chưa có lần chạy thật)
- Google OAuth, gửi email thật, deploy Vercel

## Cần nhớ cho giai đoạn sau
- GĐ 4b: `features.shopping` chưa ẩn màn mua sắm; `schedule_pauses` đã được thuật toán bỏ qua nhưng chưa có giao diện;
  giao diện sửa giờ yên lặng, giờ nhắc, số ngày nhắc hoá đơn (đổi trong `household_config` là có hiệu lực ngay);
  `audit_logs` chưa có trigger ghi; sinh lịch chưa xét `schedule_pauses`; chưa có giao diện bỏ qua một ngày,
  `features.swap_approval`, bật/tắt quỹ, mức góp quỹ, danh mục chi (mặc định trong `household_config.expense_rules`)
- Kiểm tra cuối: chưa có Playwright trong repo

## Câu hỏi đang mở
- Các mục "chờ xác nhận" trong `docs/decisions.md`

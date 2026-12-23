# Tiến độ

Cập nhật: 2026-12-23

**Hiện tại:** Giai đoạn 3 đã code xong trên nhánh `giai-doan-3`; migration 7, 8, khoá và function `push` đã lên cloud.
**Tiếp theo:** Daniel thử thông báo thật và review, rồi giai đoạn 4 (`docs/phases.md`) khi được giao.

| Giai đoạn | Trạng thái |
| --- | --- |
| 0. Nền tảng | Xong, DB đã lên cloud; chưa xác nhận đăng nhập thật, chưa deploy |
| 1. Việc nhà | Xong, DB đã lên cloud; chưa xác nhận realtime với Supabase thật |
| 2. Chi tiêu | Code xong, DB đã lên cloud; chưa thử với Supabase thật |
| 3. Thông báo & PWA | Code xong, đã lên cloud; chưa thử trên điện thoại thật |
| 4. Gợi ý thông minh | Chưa làm |
| 4b. Phân quyền chi tiết & quản trị | Nền DB có sẵn, chưa có giao diện |
| Kiểm tra cuối | Chưa làm |

## Chưa kiểm tra
- Realtime: mở app trên hai máy, một bên đánh dấu xong, bên kia phải tự đổi
- Quét mã VietQR bằng app ngân hàng thật
- Thông báo đẩy thật trên Android và iPhone (cần HTTPS nên phải deploy Vercel trước)
- Google OAuth, gửi email thật, deploy Vercel

## Cần nhớ cho giai đoạn sau
- GĐ 4: thông báo tổng kết cuối chu kỳ (thêm vào `private.run_household`); ghi phân công trong một câu UPDATE để mỗi người
  chỉ nhận một thông báo; chưa có chỗ lưu bản nháp phân công, cần thêm migration; quá hạn 24 giờ không tính điểm;
  mua sắm thành khoản chi cần `save_expense` ghi `source = 'shopping'`
- GĐ 4b: giao diện sửa giờ yên lặng, giờ nhắc, số ngày nhắc hoá đơn (đổi trong `household_config` là có hiệu lực ngay);
  `audit_logs` chưa có trigger ghi; sinh lịch chưa xét `schedule_pauses`; chưa có giao diện bỏ qua một ngày,
  `features.swap_approval`, bật/tắt quỹ, mức góp quỹ, danh mục chi (mặc định trong `household_config.expense_rules`)
- Kiểm tra cuối: chưa có Playwright trong repo

## Câu hỏi đang mở
- Các mục "chờ xác nhận" trong `docs/decisions.md`

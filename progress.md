# Tiến độ

Cập nhật: 2026-12-23

**Hiện tại:** Giai đoạn 2 đã code xong trên nhánh `giai-doan-2`, migration đã push lên cloud; chờ Daniel thử thật và review.
**Tiếp theo:** Giai đoạn 3, Thông báo & PWA (`docs/phases.md`), khi được giao.

| Giai đoạn | Trạng thái |
| --- | --- |
| 0. Nền tảng | Xong, DB đã lên cloud; chưa xác nhận đăng nhập thật, chưa deploy |
| 1. Việc nhà | Xong, DB đã lên cloud; chưa xác nhận realtime với Supabase thật |
| 2. Chi tiêu | Code xong, DB đã lên cloud; chưa thử với Supabase thật |
| 3. Thông báo & PWA | Chưa làm |
| 4. Gợi ý thông minh | Chưa làm |
| 4b. Phân quyền chi tiết & quản trị | Nền DB có sẵn, chưa có giao diện |
| Kiểm tra cuối | Chưa làm |

## Chưa kiểm tra
- Realtime: mở app trên hai máy, một bên đánh dấu xong, bên kia phải tự đổi
- Quét mã VietQR bằng app ngân hàng thật
- Google OAuth, gửi email thật, deploy Vercel

## Cần nhớ cho giai đoạn sau
- GĐ 3: cron ghi `status = 'overdue'`, sinh lịch việc hằng ngày; `ensure_bill_cycles()` đang lọc theo người đăng nhập,
  cron cần bản chạy cho mọi nhà
- GĐ 4: chưa có chỗ lưu bản nháp phân công, cần thêm migration; quá hạn 24 giờ không tính điểm;
  mua sắm thành khoản chi cần `save_expense` ghi `source = 'shopping'`
- GĐ 4b: `audit_logs` chưa có trigger ghi; sinh lịch chưa xét `schedule_pauses`; chưa có giao diện bỏ qua một ngày,
  `features.swap_approval`, bật/tắt quỹ, mức góp quỹ, danh mục chi (mặc định trong `household_config.expense_rules`)
- Kiểm tra cuối: chưa có Playwright trong repo

## Câu hỏi đang mở
- Các mục "chờ xác nhận" trong `docs/decisions.md`

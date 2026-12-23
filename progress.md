# Tiến độ

Cập nhật: 2026-12-23

**Hiện tại:** Giai đoạn 1 đã code xong trên nhánh `giai-doan-1`, migration đã push lên cloud; chờ Daniel thử thật và review.
**Tiếp theo:** Giai đoạn 2, Chi tiêu (`docs/phases.md`), khi được giao.

| Giai đoạn | Trạng thái |
| --- | --- |
| 0. Nền tảng | Xong, DB đã lên cloud; chưa xác nhận đăng nhập thật, chưa deploy |
| 1. Việc nhà | Code xong, DB đã lên cloud; chưa thử với Supabase thật |
| 2. Chi tiêu | Chưa làm |
| 3. Thông báo & PWA | Chưa làm |
| 4. Gợi ý thông minh | Chưa làm |
| 4b. Phân quyền chi tiết & quản trị | Nền DB có sẵn, chưa có giao diện |
| Kiểm tra cuối | Chưa làm |

## Chưa kiểm tra
- Realtime (cần Supabase thật): mở app trên hai máy, một bên đánh dấu xong, bên kia phải tự đổi
- Google OAuth, gửi email thật, deploy Vercel

## Cần nhớ cho giai đoạn sau
- GĐ 2: ghi khoản chi phải qua RPC (trigger kiểm tra tổng phần chia lúc commit); RPC đóng hoá đơn, xác nhận
  nhận tiền; RPC trả thông tin VietQR chỉ khi người gọi đang nợ người đó
- GĐ 3: cron ghi `status = 'overdue'` và sinh lịch hằng ngày (hiện chỉ bù khi có người mở app)
- GĐ 4: chưa có chỗ lưu bản nháp phân công, cần thêm migration; quá hạn 24 giờ không tính điểm
- GĐ 4b: `audit_logs` chưa có trigger ghi; sinh lịch chưa xét `schedule_pauses`; chưa có giao diện bỏ qua một ngày
  và `features.swap_approval`
- Kiểm tra cuối: chưa có Playwright trong repo

## Câu hỏi đang mở
- Các mục "chờ xác nhận" trong `docs/decisions.md`; khoản chi từ quỹ cần chốt trước giai đoạn 2

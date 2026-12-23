# Prompt theo từng giai đoạn

Chỉ làm giai đoạn được giao. Trạng thái: progress.md.

1. **Giai đoạn 0:** “Làm giai đoạn 0: khởi tạo repo, viết migration toàn bộ schema kèm RLS theo household_id, cột role, đăng nhập Google + magic link, luồng tạo nhà và mời thành viên bằng link, layout 4 tab. Chưa làm tính năng nghiệp vụ.”
2. **Giai đoạn 1:** “Làm module Việc nhà: CRUD việc lặp lại (rrule, effort), sinh instance 14 ngày tới, màn Hôm nay và lịch tuần dạng bảng ngày × thành viên, đánh dấu xong, đổi việc, realtime. Viết test cho hàm sinh lịch.”
3. **Giai đoạn 2:** “Làm module Chi tiêu: ghi khoản chi 3 kiểu chia, quỹ chung, hoá đơn định kỳ xoay vòng, sổ nợ + quyết toán tối thiểu + VietQR, báo cáo tháng bằng Recharts. Test kỹ hàm chia tiền và quyết toán, gồm trường hợp tiền lẻ.”
4. **Giai đoạn 3:** “Biến app thành PWA và làm thông báo: manifest, service worker, đăng ký Web Push, trang cài đặt thông báo, Edge Function + pg_cron cho nhắc việc, nhắc hoá đơn, tóm tắt 7:00. Hướng dẫn cài đặt cho iOS.”
5. **Giai đoạn 4:** “Làm gợi ý thông minh: lịch vắng nhà, sở thích việc, thuật toán phân công theo công thức trong CLAUDE.md với unit test (cân bằng tải, ngày bận, xoay vòng), cron, màn duyệt bản nháp, danh sách mua sắm chuyển thành khoản chi.”
6. **Giai đoạn 4b:** “Làm phân quyền chi tiết và trang quản trị theo mục Phân quyền và Trang quản trị trong CLAUDE.md: role_permissions, member_permissions, has_permission() và cập nhật mọi policy; household_config thay cho cấu hình cứng, cron đọc cấu hình mỗi lần chạy; kéo thả phân công, khoá việc, tạm dừng lịch; audit_logs và hoàn tác; 4 màn của member. Viết test: member không sửa được dữ liệu người khác, manager chỉ thao tác được mảng được cấp.”
7. **Kiểm tra cuối:** “Rà soát toàn bộ app: RLS có chặn truy cập chéo giữa hai nhà và giữa các vai trò không, Lighthouse PWA, Playwright cho 4 luồng: ghi chi → quyết toán, phân công → đánh dấu xong, admin đổi lịch → member nhận push, admin rút quyền → manager bị chặn. Liệt kê lỗi và đề xuất sửa.”

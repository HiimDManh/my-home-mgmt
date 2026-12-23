# Đặc tả nghiệp vụ

Trích nguyên văn từ prompt chính của bản kế hoạch. Chỉ đọc mục cần cho giai đoạn đang làm.
Khi prompt giai đoạn ghi "theo mục … trong CLAUDE.md" thì mục đó nằm ở đây.
Chỗ nào code khác đặc tả: xem docs/decisions.md.

## Schema
households, members (role admin/manager/member, phone, bank_bin, bank_account), chores
(effort 1-5, rrule, checklist jsonb), chore_instances (due_date, assignee_id, status,
completed_by, reason, locked), swap_requests, availability, chore_preferences (-1 thích /
+2 không thích), expenses (payer_id, amount_vnd, category, source, created_by), expense_splits,
fund_entries, bills (due_day, split_rule, rotation), bill_cycles, settlements, shopping_items,
push_subscriptions, notifications, role_permissions, member_permissions (granted bool),
household_config (key, value jsonb, version, updated_by), schedule_pauses, audit_logs
(actor_id, action, entity, entity_id, before, after). Tự thiết kế kiểu dữ liệu, index, khoá ngoại.

## Phân quyền
- Vai trò: admin (toàn quyền, nhà luôn có ít nhất 1 admin), manager (quản lý mảng được giao),
  member (xem tổng quan, thao tác trên phần của mình)
- Quyền lẻ dạng module.action: chores.manage, schedule.manage, expenses.manage, fund.manage,
  bills.manage, members.manage, settings.manage, notify.broadcast, audit.view
- Quyền hiệu lực = quyền mặc định của role + member_permissions (true cấp thêm, false rút bớt);
  admin luôn có mọi quyền
- Hàm SQL has_permission(member_id, key) dùng trong mọi RLS policy và Server Action;
  UI chỉ ẩn nút cho tiện, không thay cho kiểm tra ở server
- Member: chỉ đánh dấu/đổi việc của mình, chỉ ghi khoản mình trả, sửa/xoá khoản mình tạo
  trong 24 giờ, xác nhận khoản mình nhận; tự sửa hồ sơ, lịch bận, sở thích, cài đặt thông báo
- Số điện thoại và số tài khoản chỉ admin và chính chủ xem đầy đủ; người khác chỉ thấy mã
  VietQR khi cần chuyển tiền cho người đó

## Trang quản trị (admin, manager theo quyền)
- Thành viên: mời, vô hiệu hoá (giữ lịch sử), đổi vai trò, cấp/rút quyền lẻ
- Tính năng: bật/tắt quỹ chung, chấm điểm, ảnh xác nhận, duyệt đổi việc, mua sắm, tóm tắt sáng
- Lịch trình: chu kỳ phân công, giờ chạy tự động và hạn duyệt, giờ tóm tắt, giờ yên lặng,
  số ngày nhắc hoá đơn, tạm dừng lịch theo khoảng ngày
- Phân công thủ công: kéo thả trên lịch tuần, khoá việc cho một người, bỏ qua một ngày
- Quy tắc: hệ số thuật toán, điểm công sức, kiểu chia mặc định, mức góp quỹ, danh mục chi
- Mọi thay đổi ghi audit_logs và hoàn tác được; thay đổi ảnh hưởng người khác tự gửi push
- Cron và Edge Function đọc household_config mỗi lần chạy: đổi cấu hình có hiệu lực ngay

## Màn hình của member
Tổng quan nhà (chỉ đọc: lịch tuần cả nhà, % hoàn thành, số dư quỹ, chi tháng, hoá đơn sắp
đến hạn) · Việc của tôi · Tài chính của tôi (đã trả, phần phải chịu, nợ / được nợ, góp quỹ) ·
Hồ sơ cá nhân.

## Thuật toán phân công (theo lịch trong household_config, mặc định Chủ nhật 20:00)
Sắp xếp lần việc chu kỳ tới theo effort giảm dần, bỏ qua việc đã khoá và ngày bị tạm dừng.
Với mỗi lần việc, gán cho thành viên rảnh có cost nhỏ nhất:
  cost = điểm đã gán chu kỳ này + 0.5 * (điểm 4 tuần - trung bình 4 tuần)
       + 2 nếu chu kỳ trước đã làm đúng việc này + preference + vô cùng nếu bận hôm đó
Hệ số đọc từ household_config. Lưu reason tiếng Việt một câu cho mỗi gán.
Tạo bản nháp cho người có schedule.manage duyệt; quá hạn duyệt thì tự chốt và push cả nhà.
Đổi việc thành công thì điểm tính cho người làm thực tế. Quá hạn 24h không tính điểm.

## Quyết toán
Số dư ròng = đã trả - phần phải chịu. Ghép người nợ lớn nhất với người nhận lớn nhất
cho đến khi cân bằng (tối đa n-1 giao dịch). Mỗi giao dịch hiển thị ảnh VietQR từ
https://img.vietqr.io với bank_bin, bank_account, amount, nội dung chuyển khoản.

## Thông báo
Việc đến hạn / quá hạn, hoá đơn trước N ngày (cấu hình), yêu cầu đổi việc, khoản chi mới
liên quan đến mình, phân công bị admin thay đổi, tóm tắt buổi sáng, tổng kết cuối chu kỳ.
Tôn trọng giờ yên lặng và cài đặt bật/tắt từng loại theo người. Ghi lại vào bảng notifications.
iOS cần 16.4+ và cài PWA vào màn hình chính: hiện hướng dẫn khi phát hiện iOS.

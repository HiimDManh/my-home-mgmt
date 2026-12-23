# Quyết định

Mỗi mục: quyết định và lý do. "Chờ xác nhận" = agent chọn tạm, Daniel chưa chốt.

## Chờ xác nhận
- **Quản lý không có quyền mặc định**: chỉ làm được mảng Admin cấp. Lý do: ma trận quyền ghi "Quản lý (khi được cấp)".
  Muốn đổi thì thêm dòng vào `role_permissions`.
- **Đổi vai trò và cấp quyền lẻ chỉ Admin làm được**, kể cả khi người khác có `members.manage` (quyền này chỉ cho
  mời Thành viên và vô hiệu hoá người không phải Admin). Lý do: chặn tự nâng quyền.
- **Mỗi tài khoản chỉ thuộc một nhà** đang hoạt động.
- **Link mời dùng một lần, hạn 7 ngày**: mời 3 người thì tạo 3 link.

## Đã chốt (Daniel, 2026-12-23)
- **Trước giai đoạn 4, lần việc sinh ra để trống**; việc có người cố định thì giao sẵn. Thành viên tự nhận việc trống.
- **Nhờ làm hộ là chuyển một chiều:** việc và điểm sang người nhận. Không có đổi việc hai chiều.
- **Chỉ người được giao và người có `schedule.manage` đánh dấu xong được.** Quản lý bấm hộ thì điểm tính cho người được giao.
- **Ai cũng tạo được việc một lần** cho mình hoặc để trống; giao cho người khác cần `schedule.manage`.

- **Khoản chi từ quỹ có tính vào nợ, theo mức góp:** tiền quỹ đã tiêu coi như mọi người cùng trả theo tỷ lệ đã góp
  (cộng dồn cả lịch sử); so với phần phải chịu ra chênh lệch. Góp đều thì không ai nợ; tiền quỹ chưa tiêu không tạo nợ.
- **Nợ chỉ trừ khi người nhận xác nhận.** Khoản đang chờ không bị nhắc chuyển lần nữa.
- **Đóng hoá đơn chọn nguồn tiền mỗi lần:** người phụ trách ứng, hoặc quỹ chung (cần `fund.manage`).
- **Cả nhà xem được toàn bộ sổ nợ.**

## Kỹ thuật
- **Phần lẻ dồn cho người trả** ở cả chia đều và theo tỷ lệ; người trả không tham gia hoặc trả từ quỹ thì về người đầu tiên.
- **Khoản chi chỉ ghi qua RPC** (`save_expense`, `pay_bill`, `delete_expense`); quyền ghi thẳng bảng đã thu hồi.
- **Muốn hoàn tác hoá đơn đã đóng thì xoá khoản chi của nó.**
- **Quỹ không được âm, không ai rút quá phần đã góp** (trigger `private.check_fund`).
- **Xoay vòng hoá đơn tính bằng SQL** (`private.bill_assignee`) để cron giai đoạn 3 gọi lại `ensure_bill_cycles()`.
- **VietQR:** `get_payment_info` chỉ trả tài khoản khi người gọi đang nợ và người kia đang được nhận. Ảnh lấy từ
  img.vietqr.io nên số tài khoản có gửi tới dịch vụ này, theo đặc tả.
- **Ngày lặp tính bằng TypeScript** (`src/lib/domain/recurrence.ts`), DB chỉ nhận danh sách ngày. Chưa có cron nên lịch được
  bù khi có người mở Hôm nay hoặc Việc nhà. Chỉ nhận 4 dạng rrule do app tạo.
- **Ngày 29–31 hằng tháng:** tháng ngắn lấy ngày cuối tháng.
- **Quá hạn suy ra từ ngày**, chưa ghi `status = 'overdue'`. Việc lặp lại không ai nhận thì qua ngày không nhắc nữa.
- **Member hoàn tác được trong 24 giờ**; người quản lý lịch thì không giới hạn.
- **Số điện thoại, tài khoản ngân hàng ở bảng `member_private`**, không nằm trong `members` như đặc tả:
  RLS chặn theo dòng, không theo cột.
- **Bảng thêm so với đặc tả:** `household_invites` (lưu hash token, không lưu token gốc).
- **Thành viên không bị xoá**, chỉ `active = false`; được mời lại thì dùng lại dòng cũ để giữ lịch sử.
- **`has_permission()` có từ giai đoạn 0** thay vì 4b, để policy không phải viết lại.
- **Test RLS bằng PGlite** vì máy không có Docker; `supabase/tests/db.ts` giả lập phần `auth` tối thiểu.
- **Email dùng `token_hash`** thay vì `code`: `code` chỉ mở được trên đúng trình duyệt đã bấm gửi.
- **Kết quả Supabase parse bằng Zod**, chưa sinh kiểu tự động; sau khi `supabase link` có thể dùng `npm run db:types`.

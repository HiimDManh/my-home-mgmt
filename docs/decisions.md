# Quyết định

Mỗi mục: quyết định và lý do. "Chờ xác nhận" = agent chọn tạm, Daniel chưa chốt.

## Chờ xác nhận
- **Quản lý không có quyền mặc định**: chỉ làm được mảng Admin cấp. Lý do: ma trận quyền ghi "Quản lý (khi được cấp)".
  Muốn đổi thì thêm dòng vào `role_permissions`.
- **Đổi vai trò và cấp quyền lẻ chỉ Admin làm được**, kể cả khi người khác có `members.manage` (quyền này chỉ cho
  mời Thành viên và vô hiệu hoá người không phải Admin). Lý do: chặn tự nâng quyền.
- **Khoản chi từ quỹ** (`source = 'fund'`) không có người trả và không có phần chia, nên không tạo nợ.
- **Mỗi tài khoản chỉ thuộc một nhà** đang hoạt động.
- **Link mời dùng một lần, hạn 7 ngày**: mời 3 người thì tạo 3 link.

## Kỹ thuật
- **Số điện thoại, tài khoản ngân hàng ở bảng `member_private`**, không nằm trong `members` như đặc tả:
  RLS chặn theo dòng, không theo cột.
- **Bảng thêm so với đặc tả:** `household_invites` (lưu hash token, không lưu token gốc).
- **Thành viên không bị xoá**, chỉ `active = false`; được mời lại thì dùng lại dòng cũ để giữ lịch sử.
- **`has_permission()` có từ giai đoạn 0** thay vì 4b, để policy không phải viết lại.
- **Test RLS bằng PGlite** vì máy không có Docker; `supabase/tests/db.ts` giả lập phần `auth` tối thiểu.
- **Email dùng `token_hash`** thay vì `code`: `code` chỉ mở được trên đúng trình duyệt đã bấm gửi.
- **Kết quả Supabase parse bằng Zod**, chưa sinh kiểu tự động; sau khi `supabase link` có thể dùng `npm run db:types`.

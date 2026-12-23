# Quyết định

Mỗi mục: quyết định và lý do. "Chờ xác nhận" = agent chọn tạm, Daniel chưa chốt.

## Chờ xác nhận
- **Đổi vai trò và cấp quyền lẻ chỉ Admin làm được**, kể cả khi người khác có `members.manage` (quyền này chỉ cho
  mời Thành viên và vô hiệu hoá người không phải Admin). Lý do: chặn tự nâng quyền.
- **Mỗi tài khoản chỉ thuộc một nhà** đang hoạt động.
- **Link mời dùng một lần, hạn 7 ngày**: mời 3 người thì tạo 3 link.

## Đã chốt (Daniel, 2026-12-23)
- **Lần việc sinh ra để trống tới khi chốt phân công**; việc có người cố định thì giao sẵn. Thành viên tự nhận việc trống.
- **Nhờ làm hộ là chuyển một chiều:** việc và điểm sang người nhận. Không có đổi việc hai chiều.
- **Chỉ người được giao và người có `schedule.manage` đánh dấu xong được.** Quản lý bấm hộ thì điểm tính cho người được giao.
- **Ai cũng tạo được việc một lần** cho mình hoặc để trống; giao cho người khác cần `schedule.manage`.

- **Khoản chi từ quỹ có tính vào nợ, theo mức góp:** tiền quỹ đã tiêu coi như mọi người cùng trả theo tỷ lệ đã góp
  (cộng dồn cả lịch sử); so với phần phải chịu ra chênh lệch. Góp đều thì không ai nợ; tiền quỹ chưa tiêu không tạo nợ.
- **Nợ chỉ trừ khi người nhận xác nhận.** Khoản đang chờ không bị nhắc chuyển lần nữa.
- **Đóng hoá đơn chọn nguồn tiền mỗi lần:** người phụ trách ứng, hoặc quỹ chung (cần `fund.manage`).
- **Cả nhà xem được toàn bộ sổ nợ.**

- **Nhắc việc hai lần một ngày:** tóm tắt 7:00, và 20:00 cho người còn việc hôm nay chưa xong (gộp một thông báo).
- **Việc quá hạn nhắc một lần,** trong tóm tắt sáng hôm sau, chỉ người phụ trách.
- **Hoá đơn:** nhắc người phụ trách trước 3 ngày và 1 ngày; quá hạn thì nhắc cả nhà mỗi ngày một lần tới khi đóng.
- **Thông báo phát sinh trong giờ yên lặng (23:00–6:30) dời tới 6:30.**

- **Bản nháp phân công chỉ người có `schedule.manage` xem;** chốt rồi thì ai cũng xem được lý do từng việc.
- **Báo vắng sau khi đã chốt lịch:** app hỏi có trả lại việc trùng ngày không; việc trả lại để trống, người quản lý lịch được báo.
- **Tạo gợi ý bằng tay được** cho phần còn lại của tuần này và tuần tới, chỉ chia việc đang trống.
- **Tổng kết tuần gộp vào thông báo chốt lịch:** số việc tuần tới, điểm của mình, % cả nhà đã xong; không so sánh từng người.

- **Quản lý không có quyền mặc định:** chỉ làm được mảng Admin cấp. Muốn đổi thì thêm dòng vào `role_permissions`.
- **Ảnh xác nhận để lại sau:** không hiện nút bật; `features.photo_proof` vẫn nằm trong cấu hình, chưa có tác dụng.
- **Hoàn tác được từ Nhật ký:** cài đặt, vai trò, quyền, tạm dừng, việc lặp lại, giao việc và chốt phân công. Khoản chi, quỹ, hoá đơn
  chỉ ghi nhật ký, sửa ở màn Chi tiêu.
- **Tạm dừng lịch:** việc lặp lại trong những ngày đó bị bỏ qua, kể cả đã có người; bỏ tạm dừng thì có lại đúng người.
  Việc một lần và hoá đơn vẫn giữ.

## Kỹ thuật
- **Phần lẻ dồn cho người trả** ở cả chia đều và theo tỷ lệ; người trả không tham gia hoặc trả từ quỹ thì về người đầu tiên.
- **Khoản chi chỉ ghi qua RPC** (`save_expense`, `pay_bill`, `delete_expense`); quyền ghi thẳng bảng đã thu hồi.
- **Muốn hoàn tác hoá đơn đã đóng thì xoá khoản chi của nó.**
- **Quỹ không được âm, không ai rút quá phần đã góp** (trigger `private.check_fund`).
- **Xoay vòng hoá đơn tính bằng SQL** (`private.bill_assignee`) để cron giai đoạn 3 gọi lại `ensure_bill_cycles()`.
- **VietQR:** `get_payment_info` chỉ trả tài khoản khi người gọi đang nợ và người kia đang được nhận. Ảnh lấy từ
  img.vietqr.io nên số tài khoản có gửi tới dịch vụ này, theo đặc tả.
- **Ngày lặp tính bằng TypeScript** (`src/lib/domain/recurrence.ts`), DB chỉ nhận danh sách ngày. Lịch được
  bù trước 14 ngày khi có người mở Hôm nay hoặc Việc nhà; cron không sinh lịch, nên 14 ngày không ai mở app thì hết việc để nhắc. Chỉ nhận 4 dạng rrule do app tạo.
- **Ngày 29–31 hằng tháng:** tháng ngắn lấy ngày cuối tháng.
- **Quá hạn trên giao diện suy ra từ ngày**; cron ghi thêm `status = 'overdue'` nên lọc việc chưa xong phải tính cả hai. Việc lặp lại không ai nhận thì qua ngày không nhắc nữa.
- **Member hoàn tác được trong 24 giờ**; người quản lý lịch thì không giới hạn.
- **Số điện thoại, tài khoản ngân hàng ở bảng `member_private`**, không nằm trong `members` như đặc tả:
  RLS chặn theo dòng, không theo cột.
- **Bảng thêm so với đặc tả:** `household_invites` (lưu hash token, không lưu token gốc).
- **Thành viên không bị xoá**, chỉ `active = false`; được mời lại thì dùng lại dòng cũ để giữ lịch sử.
- **`has_permission()` có từ giai đoạn 0** thay vì 4b, để policy không phải viết lại.
- **Test RLS bằng PGlite** vì máy không có Docker; `supabase/tests/db.ts` giả lập phần `auth` tối thiểu.
- **Email dùng `token_hash`** thay vì `code`: `code` chỉ mở được trên đúng trình duyệt đã bấm gửi.
- **Kết quả Supabase parse bằng Zod**, chưa sinh kiểu tự động; sau khi `supabase link` có thể dùng `npm run db:types`.
- **Thông báo đi qua hàng đợi trong bảng `notifications`:** trigger và cron chỉ ghi dòng (`private.notify`); `private.tick()` chạy mỗi
  phút, có dòng tới giờ (`send_after`) thì gọi Edge Function `push`. Vì vậy thông báo tới trễ tối đa khoảng một phút.
- **Không báo cho chính người thao tác;** khoản chi sửa lại không báo lần nữa. Gửi lỗi thì thử lại sau 5 phút, tối đa 5 lần.
- **Bật/tắt từng loại theo người** (`notification_settings`), không theo máy; cột `push_subscriptions.prefs` không dùng.
- **Khoá:** khoá riêng VAPID chỉ nằm trong Edge Function secrets; URL, khoá gọi function và khoá công khai nằm trong Vault. App lấy
  khoá công khai qua RPC nên không thêm biến môi trường.
- **Service worker không cache dữ liệu**, chỉ có trang báo mất mạng: số tiền và việc cũ dễ gây hiểu nhầm.
- **Phân công chạy bằng TypeScript cả ở app lẫn cron:** database chỉ cấp dữ liệu, giữ bản nháp và chốt. Tới giờ chạy, `private.run_assignment`
  gọi function `assign`; lỗi thì thử lại mỗi 5 phút trong 6 giờ.
- **Chỉ chia việc đang trống;** việc đã tự nhận hoặc có người cố định được giữ và tính vào điểm của họ. Mọi loại lịch bận đều là không giao việc.
- **Tuần vắng trọn, hoặc chưa vào nhà, tính bằng điểm trung bình** của người có mặt, để quay lại không bị dồn việc.
- **Quá hạn 24 giờ** tính từ hết ngày đến hạn; làm muộn hơn vẫn đánh dấu xong được nhưng 0 điểm (`private.earned`).
- **Tự chốt thì bỏ qua người vừa báo vắng** (việc để trống); người duyệt cố ý chọn người bận thì vẫn giao.
- **Xoá khoản chi mua sắm thì món vẫn là đã mua,** bấm "Chưa mua" để đưa lại vào danh sách.
- **Khoá việc cho một người** = "Người phụ trách cố định" của việc lặp lại; không có khoá riêng cho từng ngày (cột `locked` chưa dùng).
- **Kéo thả chỉ đổi người, không đổi ngày:** ngày do lịch lặp quyết định. Bàn phím và trình đọc màn hình dùng "Giao cho" khi mở việc.
- **Cấu hình kiểm tra hai lớp:** Zod (`src/lib/schemas/config.ts`) và `private.config_ok` trong DB, vì cron đọc thẳng. Lưu kèm `version`,
  người khác vừa đổi thì từ chối thay vì ghi đè.
- **Nhật ký ghi bằng trigger** `private.audit`, chỉ khi có người thao tác (cron không ghi, trừ tự chốt phân công), giữ 1 năm. Ai xem được:
  người làm, người bị ảnh hưởng, người quản lý mảng đó, người có `audit.view`. Đã bị đổi tiếp thì không hoàn tác được.
- **Đổi việc cần duyệt** thêm trạng thái `awaiting`: người nhận đồng ý rồi, việc vẫn của người cũ tới khi được duyệt.
- **Tắt chấm điểm** thì mỗi việc tính 1, ẩn chữ "điểm". **Tắt quỹ, mua sắm** chỉ ẩn màn và nút, dữ liệu vẫn giữ.
- **Push khi quản trị:** vai trò, quyền, giao hoặc bỏ việc, tạm dừng, nhắn cả nhà. Đổi cài đặt thì chỉ có trong nhật ký.
- **Rời nhà:** việc sắp tới để trống, lời nhờ đang mở bị huỷ; lịch sử và nợ giữ nguyên. Không ai tự cho mình rời nhà.

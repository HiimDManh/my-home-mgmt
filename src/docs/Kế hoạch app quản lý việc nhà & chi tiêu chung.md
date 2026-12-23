# Kế hoạch app quản lý việc nhà & chi tiêu chung

Dec 17, 2026 · @Daniel Vu

## Tổng quan

Đề xuất: xây một web app PWA tên tạm **“Nhà Mình”** — 4 anh em cùng xem việc nhà, chi tiêu chung và lịch trong một chỗ, có thông báo đẩy và gợi ý phân công tự động. PWA cài được lên điện thoại như app thật, không phải lên App Store, một codebase dùng cho cả máy tính và di động.

**Bối cảnh:** 4 người ở chung căn hộ, anh cả (Daniel) là người điều phối. Vấn đề thường gặp: việc nhà dồn cho một người, quên đóng tiền điện nước, khó nhớ ai đã ứng tiền mua đồ chung, không ai biết tủ lạnh hết gì.

**Mục tiêu đo được:**

- Mọi việc lặp lại (rửa bát, đổ rác, lau nhà…) đều có người phụ trách, lệch tải giữa các thành viên dưới 15% mỗi tháng
- 100% hoá đơn cố định được nhắc trước hạn ít nhất 3 ngày
- Cuối tháng biết ngay ai nợ ai bao nhiêu, quyết toán bằng tối đa 3 lần chuyển khoản

**Nguyên tắc thiết kế:**

1. Nhập liệu dưới 10 giây: ghi một khoản chi hay đánh dấu xong việc chỉ cần 1–2 chạm
2. Minh bạch nhưng không soi mói: ai cũng xem được tổng quan, không có bảng xếp hạng gây áp lực
3. Công bằng có thể giải thích: mỗi gợi ý phân công đều kèm lý do (“Minh đang ít điểm việc nhất tuần này”)
4. Tiếng Việt, đơn vị VNĐ, giờ Asia/Ho\_Chi\_Minh

## Tính năng

App gồm 5 module. Nhãn **\[MVP\]** là phần làm trước trong 3–4 tuần đầu, **\[V2\]** làm sau khi cả nhà đã dùng quen.

### 1. Việc nhà

- **\[MVP\]** Danh sách việc lặp lại: hằng ngày / theo thứ trong tuần / mỗi N ngày / hằng tháng; mỗi việc có điểm công sức 1–5 (đổ rác = 1, dọn nhà vệ sinh = 4)
- **\[MVP\]** Lịch tuần dạng bảng: hàng = ngày, cột = thành viên; chạm để đánh dấu xong
- **\[MVP\]** Việc phát sinh một lần (sửa vòi nước, nhận hàng) có hạn chót và người nhận
- **\[MVP\]** Đổi việc / nhờ làm hộ: gửi yêu cầu, người kia chấp nhận thì điểm chuyển theo
- **\[V2\]** Ảnh xác nhận tuỳ chọn cho việc lớn, checklist con (dọn bếp = rửa bát + lau bếp + đổ rác bếp)
- **\[V2\]** Lịch bảo trì tài sản: vệ sinh máy lạnh 3 tháng/lần, thay lõi lọc nước, kiểm tra bình gas

### 2. Chi tiêu

- **\[MVP\]** Ghi khoản chi: ai trả, chia cho ai, kiểu chia (đều / theo tỷ lệ / theo số tiền cụ thể), danh mục (ăn uống, điện nước, đồ dùng, internet…)
- **\[MVP\]** Quỹ chung: mỗi người góp cố định hằng tháng, theo dõi số dư quỹ và các khoản chi từ quỹ
- **\[MVP\]** Hoá đơn định kỳ: điện, nước, internet, phí quản lý, gas — có ngày đến hạn, người phụ trách đóng, trạng thái đã đóng
- **\[MVP\]** Sổ nợ và quyết toán: tính ai nợ ai bằng thuật toán giảm số lần chuyển khoản; mỗi khoản có mã VietQR để quét trả ngay
- **\[MVP\]** Báo cáo tháng: tổng chi theo danh mục, theo người, so với tháng trước
- **\[V2\]** Ngân sách theo danh mục, cảnh báo khi vượt 80%
- **\[V2\]** Chụp hoá đơn / bill siêu thị để tự đọc số tiền và mặt hàng (OCR + LLM)

### 3. Thông báo

- **\[MVP\]** Web Push (PWA) cho: việc đến hạn hôm nay, việc quá hạn, hoá đơn sắp đến hạn (trước 3 ngày và 1 ngày), có người nhờ đổi việc, có khoản chi mới liên quan đến mình
- **\[MVP\]** Tóm tắt buổi sáng 7:00 (việc hôm nay của bạn) và tổng kết tối Chủ nhật (tuần qua + phân công tuần tới)
- **\[MVP\]** Giờ yên lặng 23:00–6:30 và tuỳ chỉnh loại thông báo theo từng người
- **\[V2\]** Kênh phụ qua Telegram bot (dễ tích hợp hơn Zalo OA); nhóm chat nhà nhận tổng kết tuần

### 4. Gợi ý thông minh

- **\[MVP\]** Tự phân công tuần mới vào tối Chủ nhật, cân bằng điểm công sức và tránh ngày bận của từng người; admin duyệt hoặc sửa trước khi chốt
- **\[MVP\]** Giải thích mỗi gợi ý bằng một câu
- **\[V2\]** Nhập bằng câu tự nhiên: “Minh trả 250k tiền gas chia đều” → app tạo khoản chi; “tối nay ai rửa bát?” → trả lời từ lịch
- **\[V2\]** Dự báo chi tiêu tháng từ dữ liệu 3 tháng gần nhất; gợi ý danh sách đi chợ từ tần suất mua

### 5. Quản lý nhà và thành viên

- **\[MVP\]** Thành viên và phân quyền: Admin (Daniel) tạo việc, duyệt phân công, sửa quỹ; Thành viên ghi chi, đánh dấu việc, đổi việc
- **\[MVP\]** Lịch chung: ai vắng nhà, ai thi, ai về quê — dữ liệu này cấp cho thuật toán phân công
- **\[MVP\]** Danh sách mua sắm chung: ai thấy hết đồ thì thêm, người đi chợ đánh dấu và chuyển thẳng thành khoản chi
- **\[V2\]** Kho đồ / tủ lạnh: món sắp hết, đồ sắp hết hạn
- **\[V2\]** Thực đơn tuần và phân công nấu ăn
- **\[V2\]** Bảng tin nhà: nội quy, số điện thoại ban quản lý, lịch cắt điện nước; bình chọn nhanh (cuối tuần ăn gì)
- **\[V2\]** Thành tích cá nhân nhẹ nhàng: chuỗi ngày hoàn thành việc, huy hiệu tháng — chỉ hiện cho chính mình, không xếp hạng công khai

## Phân quyền và trang quản trị

Dùng phân quyền theo vai trò kèm quyền lẻ: mỗi người có một vai trò mặc định, Admin cấp thêm hoặc rút bớt từng quyền cho từng người. Admin chỉnh được tính năng, lịch trình và quy tắc mà không cần sửa code; thành viên xem được toàn cảnh nhà và chi tiết phần của mình.

### Vai trò

- **Admin** (Daniel): toàn quyền, không thể bị rút quyền; nhà luôn có ít nhất 1 Admin
- **Quản lý**: thành viên được Admin giao một mảng, ví dụ một em lo toàn bộ chi tiêu và hoá đơn
- **Thành viên**: xem tổng quan, thao tác trên phần việc và dữ liệu của chính mình

### Ma trận quyền

| Chức năng | Admin | Quản lý (khi được cấp) | Thành viên |
| --- | --- | --- | --- |
| Xem tổng quan nhà: lịch tuần, tiến độ việc, quỹ, tổng chi, hoá đơn | Có | Có | Có (chỉ đọc) |
| Tạo / sửa / xoá việc lặp lại, điểm công sức | Có | Có | Không |
| Chỉnh phân công: gán lại, khoá việc cho một người, duyệt bản nháp tuần | Có | Có | Không |
| Đánh dấu xong, yêu cầu đổi việc | Có | Có | Việc của mình |
| Ghi khoản chi | Có | Có | Khoản mình trả |
| Sửa / xoá khoản chi | Mọi khoản | Mọi khoản | Khoản mình tạo, trong 24 giờ |
| Quản lý quỹ chung, hoá đơn định kỳ, danh mục chi | Có | Có | Không |
| Xác nhận đã nhận tiền quyết toán | Có | Có | Khoản mình nhận |
| Bật / tắt module, lịch chạy tự động, hệ số thuật toán | Có | Không | Không |
| Mời, vô hiệu hoá thành viên, đổi vai trò, cấp quyền lẻ | Có | Không | Không |
| Gửi thông báo cho cả nhà | Có | Có | Không |
| Xem nhật ký thay đổi | Toàn bộ | Mảng được giao | Thay đổi liên quan đến mình |

Quyền lẻ đặt tên theo dạng `module.hành_động`: chores.manage, schedule.manage, expenses.manage, fund.manage, bills.manage, members.manage, settings.manage, notify.broadcast, audit.view.

### Admin chỉnh linh động được gì

- **Bật / tắt tính năng:** quỹ chung, chấm điểm công sức, ảnh xác nhận, đổi việc có cần duyệt hay không, danh sách mua sắm, tóm tắt buổi sáng
- **Lịch trình:** chu kỳ phân công (tuần / 2 tuần), giờ chạy tự động và hạn duyệt, giờ tóm tắt sáng, giờ yên lặng, số ngày nhắc trước hạn hoá đơn, tạm dừng lịch trong kỳ nghỉ (ví dụ Tết cả nhà về quê)
- **Phân công thủ công:** kéo thả việc giữa các ô trong lịch tuần, khoá một việc cố định cho một người, bỏ qua một ngày
- **Quy tắc:** hệ số thuật toán, điểm công sức, kiểu chia tiền mặc định, mức góp quỹ hằng tháng, danh mục chi
- **Thành viên:** mời, vô hiệu hoá (giữ lịch sử), đổi vai trò, cấp quyền lẻ

Mọi thay đổi cấu hình ghi vào nhật ký (ai, lúc nào, giá trị cũ → mới) và hoàn tác được bằng một chạm. Thay đổi ảnh hưởng đến người khác (đổi lịch, gán lại việc) tự gửi thông báo cho người liên quan.

### Thành viên thấy gì

- **Tổng quan nhà:** lịch tuần của cả nhà, % việc hoàn thành tuần, số dư quỹ, tổng chi tháng theo danh mục, hoá đơn sắp đến hạn
- **Việc của tôi:** việc hôm nay và cả tuần, điểm tuần / tháng, lịch sử đã làm, yêu cầu đổi việc đang chờ
- **Tài chính của tôi:** đã trả, phần phải chịu, đang nợ ai / ai nợ mình, lịch sử góp quỹ
- **Hồ sơ cá nhân:** tên, ảnh, số điện thoại, tài khoản ngân hàng, lịch bận, việc thích / không thích, cài đặt thông báo — tự sửa được

Số điện thoại và số tài khoản chỉ Admin và chính người đó xem đầy đủ; người khác chỉ thấy mã VietQR khi cần chuyển tiền cho người đó.

### Cách thực thi

UI ẩn nút theo quyền chỉ để tiện dùng; kiểm tra thật nằm ở server. Một hàm SQL `has_permission(member, key)` đọc vai trò và quyền lẻ, được dùng trong mọi RLS policy và Server Action. Cấu hình hệ thống lưu trong bảng riêng có phiên bản, cron đọc cấu hình mỗi lần chạy nên đổi lịch có hiệu lực ngay, không cần deploy lại.

## Thuật toán phân công và quyết toán

MVP dùng thuật toán tham lam có luật rõ ràng, chưa cần AI: dễ giải thích, dễ test, chạy tức thì với 4 người. LLM chỉ thêm ở V2 cho phần nhập bằng câu.

### Phân công việc tuần

**Đầu vào:** các lần việc trong tuần (sinh từ luật lặp lại), điểm công sức mỗi việc, lịch bận của từng người, sở thích (thích / không thích việc nào), tổng điểm 4 tuần gần nhất.

**Cách chạy** (cron tối Chủ nhật 20:00):

1. Sinh danh sách lần việc của tuần tới, sắp xếp theo điểm công sức giảm dần (việc nặng xếp trước để dễ cân bằng)
2. Với mỗi lần việc, tính chi phí cho từng thành viên rảnh hôm đó và gán cho người có chi phí thấp nhất
3. Lưu lý do bằng một câu, ví dụ “Giao cho Minh: ít điểm nhất tuần này, đã không làm việc này tuần trước”
4. Gửi bản nháp cho admin duyệt; quá 21:30 chưa duyệt thì tự chốt và thông báo cả nhà

```latex
\text{cost}(m, t) = L_{\text{tuần}}(m) + 0.5 \cdot D_{4\text{ tuần}}(m) + 2 \cdot \text{lặp}(m, t) + \text{pref}(m, t) + \infty \cdot \text{bận}(m, t)
```

Trong đó L là điểm đã gán trong tuần, D là điểm vượt trung bình 4 tuần (âm nếu đang làm ít), lặp = 1 nếu người đó làm đúng việc này tuần trước, pref = −1 nếu thích và +2 nếu không thích. Các hệ số đặt trong cấu hình để chỉnh sau.

**Luật bổ sung:**

- Đổi việc thành công: điểm chuyển sang người làm thực tế
- Việc quá hạn 24 giờ: không tính điểm, app gợi ý người rảnh nhất làm thay và nhắc người phụ trách cũ
- Ai vắng nhà cả tuần: không nhận việc, tuần sau không bị tính là “làm ít”

### Quyết toán chi tiêu

1. Tính số dư ròng mỗi người = tổng đã trả − tổng phần phải chịu
2. Ghép người nợ nhiều nhất với người được nhận nhiều nhất, chuyển số nhỏ hơn trong hai số, lặp lại đến khi mọi số dư bằng 0
3. Với 4 người, kết quả tối đa 3 lần chuyển khoản; mỗi lần kèm mã VietQR theo số tài khoản người nhận tự khai

Tiền lưu dạng số nguyên VNĐ (không dùng số thực); phần lẻ khi chia đều dồn cho người trả.

### Nhắc hoá đơn

Mỗi hoá đơn định kỳ có ngày đến hạn và người phụ trách xoay vòng hằng tháng. Nhắc người phụ trách trước 3 ngày, trước 1 ngày, và nhắc cả nhà nếu quá hạn. Khi đánh dấu đã đóng, app tự tạo khoản chi chia theo cấu hình của hoá đơn đó.

## Kiến trúc và dữ liệu

Chọn Next.js + Supabase: một người dev làm được, gói miễn phí đủ cho 4 người, có sẵn đăng nhập, realtime và cron.

### Tech stack

| Lớp | Lựa chọn | Lý do |
| --- | --- | --- |
| Frontend | Next.js (App Router), TypeScript, Tailwind, shadcn/ui | Một codebase cho web và mobile qua PWA |
| State / form | TanStack Query, React Hook Form, Zod | Cache dữ liệu, validate dùng chung client và server |
| Backend | Supabase: Postgres, Auth, Realtime, Storage | Có sẵn Row Level Security để tách dữ liệu theo nhà |
| Việc định kỳ | Supabase Edge Functions + pg\_cron | Chạy phân công tối Chủ nhật, nhắc hoá đơn, tóm tắt 7:00 |
| Thông báo | Web Push (VAPID, thư viện web-push); V2 thêm Telegram bot | Không cần app store |
| Biểu đồ | Recharts | Báo cáo chi tiêu tháng |
| Thời gian | date-fns + date-fns-tz, rrule | Lịch lặp lại, múi giờ Asia/Ho\_Chi\_Minh |
| Test | Vitest (thuật toán), Playwright (luồng chính) | Thuật toán phân công và quyết toán phải có unit test |
| Deploy | Vercel + Supabase cloud | Miễn phí ở quy mô này |

Lưu ý: Web Push trên iPhone cần iOS 16.4 trở lên và phải “Thêm vào màn hình chính” trước. Nếu sau này muốn app native, có thể chuyển frontend sang Expo (React Native) và giữ nguyên Supabase.

### Mô hình dữ liệu

| Bảng | Trường chính | Ghi chú |
| --- | --- | --- |
| households | id, name, timezone, settings (jsonb) | Một nhà; settings chứa hệ số thuật toán, giờ yên lặng |
| members | id, household\_id, user\_id, display\_name, role, avatar, bank\_bin, bank\_account | role: admin / manager / member; thông tin ngân hàng để tạo VietQR |
| chores | id, household\_id, title, effort (1–5), rrule, active, checklist (jsonb) | Định nghĩa việc lặp lại |
| chore\_instances | id, chore\_id, due\_date, assignee\_id, status, completed\_by, completed\_at, reason | status: pending / done / skipped / overdue |
| swap\_requests | id, instance\_id, from\_member, to\_member, status | Đổi việc / nhờ làm hộ |
| availability | id, member\_id, start\_date, end\_date, type | Vắng nhà, bận thi… |
| chore\_preferences | member\_id, chore\_id, value (−1 / +2) | Thích / không thích |
| expenses | id, household\_id, payer\_id, amount\_vnd (bigint), category, note, spent\_at, source | source: manual / bill / shopping / fund |
| expense\_splits | expense\_id, member\_id, share\_vnd | Tổng share bằng amount |
| fund\_entries | id, member\_id, amount\_vnd, type, created\_at | type: contribution / withdrawal |
| bills | id, title, est\_amount, due\_day, split\_rule, rotation (member ids) | Hoá đơn định kỳ |
| bill\_cycles | id, bill\_id, period, amount\_vnd, assignee\_id, paid\_at, expense\_id | Mỗi kỳ một dòng |
| settlements | id, from\_member, to\_member, amount\_vnd, settled\_at | Ghi nhận đã chuyển khoản |
| shopping\_items | id, title, qty, added\_by, bought\_by, expense\_id | Danh sách mua sắm |
| push\_subscriptions | id, member\_id, endpoint, keys, prefs (jsonb) | Mỗi thiết bị một dòng |
| notifications | id, member\_id, type, payload, sent\_at, read\_at | Lịch sử thông báo |

Mọi bảng có household\_id (trực tiếp hoặc qua khoá ngoại) và bật RLS: người dùng chỉ đọc/ghi dữ liệu của nhà mình; thao tác chỉ dành cho admin kiểm tra role trong policy.

Bảng bổ sung cho phân quyền và cấu hình động:

| Bảng | Trường chính | Ghi chú |
| --- | --- | --- |
| role\_permissions | role, permission\_key | Quyền mặc định của từng vai trò (seed sẵn) |
| member\_permissions | member\_id, permission\_key, granted (bool) | Quyền lẻ: true = cấp thêm, false = rút bớt |
| household\_config | household\_id, key, value (jsonb), version, updated\_by | Feature flag, lịch chạy, giờ yên lặng, hệ số; thay cho settings jsonb chung |
| schedule\_pauses | household\_id, start\_date, end\_date, reason | Tạm dừng lịch việc trong kỳ nghỉ |
| audit\_logs | id, household\_id, actor\_id, action, entity, entity\_id, before, after (jsonb), created\_at | Nhật ký thay đổi, dùng để hoàn tác |

## Lộ trình phát triển

Khoảng 8 tuần cho MVP nếu làm buổi tối và cuối tuần, có Agent hỗ trợ code. Mỗi giai đoạn kết thúc bằng một bản deploy cả nhà dùng thử được.

### Giai đoạn 0 — Nền tảng (tuần 1)

- [ ] Tạo repo Next.js + TypeScript + Tailwind + shadcn/ui, kết nối Supabase
- [ ] Viết migration cho toàn bộ schema và RLS policy
- [ ] Đăng nhập Google / magic link; tạo nhà, mời 3 em bằng link mời
- [ ] Layout mobile-first: thanh điều hướng dưới với 4 tab Hôm nay · Việc nhà · Chi tiêu · Nhà

### Giai đoạn 1 — Việc nhà (tuần 2–3)

- [ ] CRUD việc lặp lại với rrule và điểm công sức
- [ ] Sinh chore\_instances cho 14 ngày tới; màn Hôm nay và lịch tuần
- [ ] Đánh dấu xong, đổi việc / nhờ làm hộ, realtime cập nhật cho cả nhà

### Giai đoạn 2 — Chi tiêu (tuần 3–4)

- [ ] Ghi khoản chi với 3 kiểu chia; quỹ chung
- [ ] Hoá đơn định kỳ và xoay vòng người đóng
- [ ] Sổ nợ, quyết toán tối thiểu, mã VietQR
- [ ] Báo cáo tháng theo danh mục và theo người

### Giai đoạn 3 — Thông báo và PWA (tuần 5)

- [ ] Manifest, service worker, cài lên màn hình chính
- [ ] Đăng ký Web Push, trang cài đặt thông báo, giờ yên lặng
- [ ] Cron: nhắc việc đến hạn / quá hạn, nhắc hoá đơn, tóm tắt 7:00

### Giai đoạn 4 — Gợi ý thông minh (tuần 6)

- [ ] Lịch vắng nhà và sở thích việc
- [ ] Thuật toán phân công có unit test, cron tối Chủ nhật, màn duyệt cho admin
- [ ] Danh sách mua sắm chuyển thành khoản chi

### Giai đoạn 4b — Phân quyền và trang quản trị (tuần 7)

- [ ] Bảng quyền, hàm `has_permission`, cập nhật mọi RLS policy và Server Action dùng hàm này
- [ ] Trang quản trị: thành viên và quyền, bật / tắt tính năng, lịch trình, quy tắc và hệ số
- [ ] Kéo thả phân công trên lịch tuần, khoá việc, tạm dừng lịch
- [ ] Nhật ký thay đổi và hoàn tác
- [ ] Màn của thành viên: Tổng quan nhà, Việc của tôi, Tài chính của tôi, Hồ sơ cá nhân

Nền tảng quyền (cột role, RLS theo nhà) đã có từ giai đoạn 0; giai đoạn này mở rộng thành quyền chi tiết và giao diện quản trị.

### Giai đoạn 5 — Dùng thử (tuần 8)

- [ ] Cả nhà dùng 2 tuần, ghi lại góp ý ngay trong app
- [ ] Chỉnh hệ số thuật toán, sửa lỗi, đo các mục tiêu ở phần Tổng quan

### V2 (sau MVP)

Nhập bằng câu tự nhiên (LLM), chụp hoá đơn OCR, ngân sách và cảnh báo, kho đồ / tủ lạnh, thực đơn tuần, bảng tin và bình chọn, Telegram bot, thành tích cá nhân, lịch bảo trì tài sản.

## Prompt cho Agent

Dán prompt chính vào đầu phiên làm việc với Agent (Claude Code hoặc tương tự), hoặc lưu thành file CLAUDE.md ở gốc repo. Sau đó giao từng giai đoạn bằng các prompt ngắn bên dưới, review và commit sau mỗi giai đoạn.

### Prompt chính

```markdown
# Dự án: "Nhà Mình" — web app quản lý việc nhà và chi tiêu chung

## Bối cảnh
Bạn là senior full-stack engineer. Xây PWA cho 4 anh em ở chung một căn hộ tại Việt Nam
(1 admin là anh cả, 3 member). Mục tiêu: phân chia việc nhà công bằng, quản lý chi tiêu
chung minh bạch, nhắc việc bằng push notification, tự gợi ý phân công mỗi tuần, admin cấu hình
linh động tính năng và lịch trình mà không cần sửa code.
Toàn bộ UI bằng tiếng Việt, tiền tệ VNĐ, múi giờ Asia/Ho_Chi_Minh.

## Tech stack (bắt buộc)
- Next.js (App Router) + TypeScript strict + Tailwind + shadcn/ui
- Supabase: Postgres, Auth (Google + magic link), Realtime, Storage, Edge Functions, pg_cron
- TanStack Query, React Hook Form, Zod (schema dùng chung client/server)
- date-fns + date-fns-tz, rrule cho lịch lặp lại; Recharts cho biểu đồ; dnd-kit cho kéo thả
- Web Push với VAPID (thư viện web-push); PWA có manifest + service worker
- Vitest cho logic, Playwright cho luồng chính; deploy Vercel

## Quy tắc code
- Mobile-first, thanh điều hướng dưới 4 tab: Hôm nay · Việc nhà · Chi tiêu · Nhà
  (Admin/Quản lý thấy thêm mục "Quản trị" trong tab Nhà)
- Ghi một khoản chi hoặc đánh dấu xong việc tối đa 2 chạm từ màn Hôm nay
- Tiền lưu dạng bigint VNĐ, không dùng float; phần lẻ khi chia đều dồn cho người trả
- Mọi bảng bật RLS theo household_id và kiểm tra quyền qua has_permission()
- Logic nghiệp vụ (phân công, quyết toán, sinh lịch, tính quyền) viết dạng hàm thuần trong
  /lib/domain, có unit test, không phụ thuộc UI hay DB
- Không commit secret; dùng .env.local và cập nhật .env.example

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

## Cách làm việc
- Làm theo từng giai đoạn tôi giao, không tự làm trước giai đoạn sau
- Đầu mỗi giai đoạn: nêu kế hoạch ngắn (file sẽ tạo/sửa, migration) rồi mới code
- Cuối mỗi giai đoạn: chạy lint, typecheck, test; báo cáo đã làm gì, cách thử thủ công,
  việc còn tồn đọng
- Gặp quyết định sản phẩm chưa rõ: hỏi tôi thay vì tự đoán
- Tạo seed data: 1 nhà, 4 thành viên (1 admin, 1 manager, 2 member), 10 việc lặp lại,
  5 hoá đơn, 20 khoản chi mẫu, cấu hình mặc định
```

### Prompt theo từng giai đoạn

1. **Giai đoạn 0:** “Làm giai đoạn 0: khởi tạo repo, viết migration toàn bộ schema kèm RLS theo household\_id, cột role, đăng nhập Google + magic link, luồng tạo nhà và mời thành viên bằng link, layout 4 tab. Chưa làm tính năng nghiệp vụ.”
2. **Giai đoạn 1:** “Làm module Việc nhà: CRUD việc lặp lại (rrule, effort), sinh instance 14 ngày tới, màn Hôm nay và lịch tuần dạng bảng ngày × thành viên, đánh dấu xong, đổi việc, realtime. Viết test cho hàm sinh lịch.”
3. **Giai đoạn 2:** “Làm module Chi tiêu: ghi khoản chi 3 kiểu chia, quỹ chung, hoá đơn định kỳ xoay vòng, sổ nợ + quyết toán tối thiểu + VietQR, báo cáo tháng bằng Recharts. Test kỹ hàm chia tiền và quyết toán, gồm trường hợp tiền lẻ.”
4. **Giai đoạn 3:** “Biến app thành PWA và làm thông báo: manifest, service worker, đăng ký Web Push, trang cài đặt thông báo, Edge Function + pg\_cron cho nhắc việc, nhắc hoá đơn, tóm tắt 7:00. Hướng dẫn cài đặt cho iOS.”
5. **Giai đoạn 4:** “Làm gợi ý thông minh: lịch vắng nhà, sở thích việc, thuật toán phân công theo công thức trong CLAUDE.md với unit test (cân bằng tải, ngày bận, xoay vòng), cron, màn duyệt bản nháp, danh sách mua sắm chuyển thành khoản chi.”
6. **Giai đoạn 4b:** “Làm phân quyền chi tiết và trang quản trị theo mục Phân quyền và Trang quản trị trong CLAUDE.md: role\_permissions, member\_permissions, has\_permission() và cập nhật mọi policy; household\_config thay cho cấu hình cứng, cron đọc cấu hình mỗi lần chạy; kéo thả phân công, khoá việc, tạm dừng lịch; audit\_logs và hoàn tác; 4 màn của member. Viết test: member không sửa được dữ liệu người khác, manager chỉ thao tác được mảng được cấp.”
7. **Kiểm tra cuối:** “Rà soát toàn bộ app: RLS có chặn truy cập chéo giữa hai nhà và giữa các vai trò không, Lighthouse PWA, Playwright cho 4 luồng: ghi chi → quyết toán, phân công → đánh dấu xong, admin đổi lịch → member nhận push, admin rút quyền → manager bị chặn. Liệt kê lỗi và đề xuất sửa.”

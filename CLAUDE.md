# Nhà Mình: PWA quản lý việc nhà & chi tiêu chung

Cho 4 anh em ở chung căn hộ tại Việt Nam. UI tiếng Việt, tiền VNĐ, múi giờ Asia/Ho_Chi_Minh.

## Bắt đầu phiên
1. Đọc `progress.md` để biết đang ở đâu, làm gì tiếp.
2. Chỉ mở thêm tài liệu khi cần:
   - `docs/phases.md`: prompt của từng giai đoạn
   - `docs/spec.md`: nghiệp vụ (quyền, phân công, quyết toán, thông báo); tìm theo tên mục
   - `docs/decisions.md`: quyết định đã chốt và lý do
   - `README.md`: cài đặt, kết nối Supabase
   - `src/docs/`: bản kế hoạch gốc, dài; chỉ mở khi `docs/` không đủ

## Lệnh
- `npm run check`: lint + typecheck + test (bắt buộc trước khi báo xong)
- `npx vitest run <đường dẫn>`: chạy một file test
- `npm run build`: chạy thêm khi đổi route, layout hoặc cách lấy dữ liệu
- Máy không có Docker: không dùng `supabase start`. SQL/RLS test bằng PGlite trong `supabase/tests`.
- Supabase CLI 3 mặc định nhắm database trên máy: lệnh cho cloud phải có `--remote`. Chỉ push khi Daniel đồng ý.

## Bản đồ mã nguồn
- `src/app/(tabs)`: 4 tab `/`, `/viec-nha`, `/chi-tieu`, `/nha`; ngoài tab: `dang-nhap`, `tao-nha`, `moi/[token]`, `auth`
- `src/lib/auth.ts`: `requireMember()`, `can(key)`; `src/lib/errors.ts`: mã lỗi SQL → tiếng Việt
- Quản trị: `src/app/(tabs)/nha/quan-tri`, `src/components/admin`; cấu hình nhà đọc bằng `getConfig()`, quyền để ẩn/hiện bằng `getMyPermissions()`
  (`src/lib/data/config.ts`); câu chữ nhật ký ở `src/lib/domain/audit.ts`
- `src/lib/domain`: hàm thuần có unit test, không import UI/DB
- `src/lib/data`: đọc dữ liệu (`board.ts` dùng chung server/trình duyệt); `src/components/chores`, `src/components/finance`: màn việc nhà, chi tiêu
- `src/lib/schemas`: Zod dùng chung client/server; `src/components/ui`: shadcn (Base UI)
- Phân công: `src/lib/domain/assignment.ts` (thuật toán), `src/lib/data/planner.ts` (lập bản nháp), `src/components/planning`,
  Edge Function `supabase/functions/assign`
- Thông báo: `supabase/functions/push` (Edge Function, Deno), `src/lib/pwa.ts`, `public/sw.js`, `src/components/notifications`
- `supabase/migrations`: schema → quyền → RLS → onboarding → việc nhà → chi tiêu → thông báo → cron → phân công & mua sắm → quản trị; `supabase/seed.sql`: dữ liệu mẫu

## Quy tắc
- Stack bắt buộc: Next.js App Router, TS strict, Tailwind, shadcn/ui, Supabase, TanStack Query, React Hook Form,
  Zod, date-fns(-tz), rrule, Recharts, dnd-kit, web-push, Vitest, Playwright. Cài thư viện khi giai đoạn cần tới.
- Mobile-first, vùng chạm từ 44px. Ghi khoản chi hoặc đánh dấu xong việc tối đa 2 chạm từ màn Hôm nay.
- Tiền là số nguyên VNĐ (`bigint` trong DB), không float; phần lẻ khi chia đều dồn cho người trả.
- Logic nghiệp vụ viết ở `src/lib/domain` kèm test. `assignment.ts`, `recurrence.ts`, `dates.ts`, `planner.ts` chạy cả trong Deno:
  import tương đối có đuôi `.ts`, không dùng `@/`; sửa thì chạy `npm run push:deploy`.
- Quyền kiểm tra ở DB: RLS + `has_permission()`. UI ẩn nút chỉ để tiện.
- Màn cần cập nhật ngay: server tải lần đầu, TanStack Query làm mới, realtime gọi `invalidateQueries` (`query-provider.tsx`);
  ghi qua Server Action. Hàm mà server cần gọi không được đặt trong file `"use client"`.
- Màn chi tiêu tải trên server, làm mới bằng `revalidatePath` trong Server Action (chưa có realtime). Form gọi action qua `useAction()`.
- Hiện tiền bằng `formatVnd()`, nhập tiền bằng `AmountField`, chia tiền bằng `computeSplit()`.
- Thông báo mới: gọi `private.notify(...)` trong trigger hoặc `private.run_household`; không gửi push từ app. Loại mới thì
  thêm vào check của `notification_settings` và `src/lib/domain/notifications.ts`.
- Cấu hình mới: thêm vào `src/lib/schemas/config.ts`, `private.config_ok` và nhãn trong `audit.ts`. Bảng mà người quản lý sửa được: thêm trigger
  `private.audit(cột…)`, `private.audit_permission` và câu mô tả trong `audit.ts`.
- Ngày là chuỗi `yyyy-MM-dd` theo giờ VN, dùng `src/lib/domain/dates.ts`.
- Dữ liệu từ Supabase phải parse bằng Zod trước khi dùng.
- Không commit secret; biến mới thì cập nhật `.env.example`.

## Database
- Không sửa migration đã push; thêm file mới. Đổi SQL thì thêm test vào `supabase/tests`.
- Bảng mới: `household_id`, khoá ngoại kép `(household_id, x_id)`, `revoke all ... from anon, authenticated`,
  bật RLS, rồi mới grant phần cần (Supabase tự cấp quyền cho bảng mới).
- Policy dùng `(select private.my_household_id())`, `(select private.my_member_id())`, `(select private.can('x.manage'))`.
- Thao tác của member giới hạn theo cột hoặc ghi nhiều bảng: viết RPC `security definer set search_path = ''`,
  tự kiểm tra quyền, revoke từ public/anon, báo lỗi bằng mã IN HOA rồi thêm vào `src/lib/errors.ts`.

## Next.js 16 (khác bản cũ)
- Tài liệu đúng phiên bản: `node_modules/next/dist/docs/`; đọc trước khi dùng API lạ.
- Bật Cache Components: đọc phiên/params/searchParams phải nằm trong `<Suspense>`. Middleware tên là `src/proxy.ts`.
- Lỗi prerender có thể chỉ hiện lúc chạy: sau khi đổi cách lấy dữ liệu, chạy `next start` và xem log server.

## Cách làm việc
- Chỉ làm giai đoạn được giao. Đầu giai đoạn nêu kế hoạch ngắn rồi mới code.
- Quyết định sản phẩm chưa rõ: hỏi, không tự đoán. Đã chốt thì ghi vào `docs/decisions.md`.
- Cuối giai đoạn: `npm run check`, cập nhật `progress.md`, báo cáo đã làm gì, cách thử thủ công, việc tồn đọng.
- Giữ `progress.md` dưới 60 dòng; giai đoạn xong rút còn một dòng.

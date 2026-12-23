/** Mã lỗi do các hàm SQL `raise exception` → câu tiếng Việt cho người dùng. */
const MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: "Bạn cần đăng nhập lại.",
  ALREADY_IN_HOUSEHOLD: "Tài khoản này đã thuộc một nhà.",
  INVITE_INVALID: "Link mời đã dùng hoặc hết hạn. Nhờ Admin gửi link mới.",
  FORBIDDEN: "Bạn không có quyền làm việc này.",
  ADMIN_ONLY: "Chỉ Admin làm được việc này.",
  NOT_FOUND: "Mục này không còn nữa.",
  NOT_YOUR_CHORE: "Việc này không giao cho bạn.",
  ALREADY_TAKEN: "Việc này đã có người nhận.",
  NO_ASSIGNEE: "Việc này chưa có người nhận.",
  TOO_LATE: "Đã quá 24 giờ nên không hoàn tác được.",
  SWAP_CLOSED: "Lời nhờ này đã được xử lý.",
  MEMBER_INACTIVE: "Người này không còn trong nhà.",
  PAYER_FORBIDDEN: "Bạn chỉ ghi được khoản do mình trả.",
  EXPENSE_LOCKED: "Đã quá 24 giờ, nhờ Admin sửa giúp.",
  EXPENSE_SPLIT_MISMATCH: "Tổng phần chia chưa khớp số tiền.",
  FUND_OVERDRAWN: "Quỹ không đủ tiền cho thay đổi này.",
  NOT_YOUR_BILL: "Hoá đơn này không giao cho bạn.",
  ALREADY_PAID: "Hoá đơn này đã đóng rồi.",
  SETTLEMENT_CONFIRMED: "Khoản này đã được xác nhận.",
  NOT_IN_DEBT: "Bạn không còn nợ người này. Tải lại trang để xem số mới.",
  PLAN_CLOSED: "Bản nháp này đã được chốt hoặc đã bỏ. Tải lại trang để xem lịch mới.",
  ALREADY_BOUGHT: "Có món vừa được người khác mua hoặc xoá. Tải lại trang rồi chọn lại.",
  TOO_SOON: "Vừa gửi rồi, đợi một phút rồi thử lại.",
  CONFIG_INVALID: "Giá trị này chưa hợp lệ.",
  CHANGED_SINCE: "Mục này đã được đổi tiếp sau đó nên không hoàn tác được nữa.",
  MESSAGE_INVALID: "Lời nhắn dài từ 1 đến 200 ký tự.",
  LAST_ADMIN: "Nhà phải luôn có ít nhất một Admin.",
};

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export function fail(error: { message: string }): { ok: false; error: string } {
  const known = MESSAGES[error.message];
  if (!known) console.error(error);
  return { ok: false, error: known ?? "Có lỗi xảy ra, thử lại sau ít phút." };
}

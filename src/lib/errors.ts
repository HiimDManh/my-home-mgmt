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
  LAST_ADMIN: "Nhà phải luôn có ít nhất một Admin.",
};

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export function fail(error: { message: string }): { ok: false; error: string } {
  const known = MESSAGES[error.message];
  if (!known) console.error(error);
  return { ok: false, error: known ?? "Có lỗi xảy ra, thử lại sau ít phút." };
}

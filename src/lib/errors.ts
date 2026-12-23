/** Mã lỗi do các hàm SQL `raise exception` → câu tiếng Việt cho người dùng. */
const MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: "Bạn cần đăng nhập lại.",
  ALREADY_IN_HOUSEHOLD: "Tài khoản này đã thuộc một nhà.",
  INVITE_INVALID: "Link mời đã dùng hoặc hết hạn. Nhờ Admin gửi link mới.",
  FORBIDDEN: "Bạn không có quyền làm việc này.",
  ADMIN_ONLY: "Chỉ Admin làm được việc này.",
  LAST_ADMIN: "Nhà phải luôn có ít nhất một Admin.",
};

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export function fail(error: { message: string }): { ok: false; error: string } {
  const known = MESSAGES[error.message];
  if (!known) console.error(error);
  return { ok: false, error: known ?? "Có lỗi xảy ra, thử lại sau ít phút." };
}

/** Mã BIN dùng cho VietQR, đối chiếu với api.vietqr.io/v2/banks ngày 2026-12-23. */
export const BANKS = [
  ["970436", "Vietcombank"], ["970415", "VietinBank"], ["970418", "BIDV"], ["970405", "Agribank"],
  ["970407", "Techcombank"], ["970422", "MB Bank"], ["970416", "ACB"], ["970432", "VPBank"],
  ["970423", "TPBank"], ["970403", "Sacombank"], ["970437", "HDBank"], ["970441", "VIB"],
  ["970443", "SHB"], ["970431", "Eximbank"], ["970426", "MSB"], ["970448", "OCB"],
  ["970440", "SeABank"], ["970449", "LPBank"], ["970428", "Nam A Bank"], ["970409", "Bac A Bank"],
  ["970454", "BVBank"], ["970429", "SCB"], ["970412", "PVcomBank"], ["970425", "ABBANK"],
  ["970427", "VietABank"], ["970419", "NCB"], ["970452", "KienlongBank"], ["970433", "VietBank"],
  ["970438", "BaoViet Bank"], ["970430", "PGBank"], ["970400", "Saigonbank"], ["970424", "Shinhan Bank"],
  ["970457", "Woori Bank"], ["546034", "CAKE"], ["546035", "Ubank"], ["963388", "Timo"],
] as const;

export const bankName = (bin: string) => BANKS.find(([code]) => code === bin)?.[1] ?? "Ngân hàng khác";

/** Ảnh VietQR. Nội dung chuyển khoản bỏ dấu vì nhiều ngân hàng không nhận tiếng Việt. */
export function vietQrUrl(input: { bin: string; account: string; amount: number; note: string }) {
  const note = input.note
    .normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9 ]/g, "").slice(0, 50);
  const query = new URLSearchParams({ amount: String(input.amount), addInfo: note });
  return `https://img.vietqr.io/image/${encodeURIComponent(input.bin)}-${encodeURIComponent(input.account)}-qr_only.svg?${query}`;
}

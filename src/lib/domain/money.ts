/** Mọi số tiền là số nguyên VNĐ. */
export const MAX_AMOUNT = 100_000_000_000;

const format = new Intl.NumberFormat("vi-VN");
export const formatNumber = (amount: number) => format.format(amount);
// Dấu cách không ngắt để số và đơn vị không bị tách dòng.
export const formatVnd = (amount: number) => `${format.format(amount)}\u00a0₫`;

/** "250.000" → 250000; không có chữ số → 0. */
export const parseAmount = (text: string) => Math.min(Number(text.replace(/\D/g, "")), MAX_AMOUNT);

import { expect, it } from "vitest";
import { BANKS, vietQrUrl } from "./banks";

it("link VietQR bỏ dấu và ký tự lạ trong nội dung", () => {
  expect(vietQrUrl({ bin: "970436", account: "123", amount: 45_001, note: "Đạt trả tiền & Nhà" })).toBe(
    "https://img.vietqr.io/image/970436-123-qr_only.svg?amount=45001&addInfo=Dat+tra+tien++Nha",
  );
});

it("mã BIN đủ 6 số và không trùng", () => {
  expect(BANKS.every(([bin]) => /^\d{6}$/.test(bin))).toBe(true);
  expect(new Set(BANKS.map(([bin]) => bin)).size).toBe(BANKS.length);
});

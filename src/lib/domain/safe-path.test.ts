import { expect, it } from "vitest";
import { safePath } from "./safe-path";

it("giữ đường dẫn nội bộ", () => {
  expect(safePath("/moi/abc?x=1")).toBe("/moi/abc?x=1");
});

it.each(["https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "javascript:alert(1)", "", null])(
  "chặn %j",
  (value) => expect(safePath(value)).toBe("/"),
);

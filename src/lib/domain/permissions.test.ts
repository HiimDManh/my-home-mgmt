import { describe, expect, it } from "vitest";
import { effectivePermissions, PERMISSION_KEYS } from "./permissions";

const defaults = [{ role: "manager", permission_key: "bills.manage" }];

describe("effectivePermissions", () => {
  it("Admin luôn có mọi quyền, kể cả khi có dòng rút quyền", () => {
    expect(effectivePermissions("admin", [], [{ permission_key: "fund.manage", granted: false }])).toEqual(PERMISSION_KEYS);
  });
  it("quyền riêng thắng quyền mặc định của vai trò", () => {
    expect(effectivePermissions("manager", defaults, [])).toEqual(["bills.manage"]);
    expect(effectivePermissions("manager", defaults, [{ permission_key: "bills.manage", granted: false }, { permission_key: "fund.manage", granted: true }])).toEqual(["fund.manage"]);
    expect(effectivePermissions("member", defaults, [])).toEqual([]);
  });
});

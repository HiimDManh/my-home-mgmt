import { describe, expect, it } from "vitest";
import { detectDevice, notificationTime } from "./notifications";

const iphone = (os: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1`;
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Safari/605.1.15";

describe("detectDevice", () => {
  it.each([["16_3_1", true], ["15_7", true], ["16_4", false], ["18_6", false]])("iPhone iOS %s", (os, tooOld) => {
    expect(detectDevice(iphone(os), 5)).toEqual({ ios: true, tooOld });
  });
  it("iPad giả làm Mac, còn Mac thật thì không phải iOS", () => {
    expect(detectDevice(MAC, 5)).toEqual({ ios: true, tooOld: true });
    expect(detectDevice(MAC, 0).ios).toBe(false);
  });
  it("Android", () => {
    expect(detectDevice("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/143.0 Mobile Safari/537.36", 5).ios).toBe(false);
  });
});

it("notificationTime theo giờ Việt Nam", () => {
  const now = new Date("2026-12-23T02:00:00Z");
  expect(notificationTime("2026-12-22T23:30:00Z", now)).toBe("Hôm nay 06:30");
  expect(notificationTime("2026-12-22T13:00:00Z", now)).toBe("22/12 20:00");
});

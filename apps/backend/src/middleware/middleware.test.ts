import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rateLimit";
import { parseTelegramId, safeEqual } from "./auth";

describe("safeEqual", () => {
  it("bir xil satrlar uchun true, farqli/uzunligi boshqa uchun false", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("parseTelegramId", () => {
  it("raqamli ID ni o'qiydi", () => {
    expect(parseTelegramId("123456789")).toBe(123456789);
  });
  it.each([undefined, "", "abc", "-1", "12.5", "1".repeat(16)])("noto'g'ri qiymat: %s", (raw) => {
    expect(() => parseTelegramId(raw)).toThrow(/x-telegram-id/);
  });
});

describe("createRateLimiter", () => {
  it("oyna ichida max dan oshsa bloklaydi, oyna tugagach qayta ruxsat beradi", () => {
    let t = 0;
    const limiter = createRateLimiter({ windowMs: 10_000, max: 2, now: () => t });
    expect(limiter.hit("u")).toBeNull();
    expect(limiter.hit("u")).toBeNull();
    expect(limiter.hit("u")).toBe(10);
    expect(limiter.hit("boshqa")).toBeNull();
    t = 10_000;
    expect(limiter.hit("u")).toBeNull();
  });
});

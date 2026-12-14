import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rateLimit";
import { parseBearerToken, safeEqual } from "./auth";

describe("safeEqual", () => {
  it("bir xil satrlar uchun true, farqli/uzunligi boshqa uchun false", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("parseBearerToken", () => {
  it("Bearer tokenni ajratib oladi", () => {
    expect(parseBearerToken("Bearer tok123")).toBe("tok123");
    expect(parseBearerToken("bearer  tok123 ")).toBe("tok123");
  });
  it.each([undefined, "", "Basic abc", "Bearer ", "Bearer a b"])("noto'g'ri qiymat: %s", (raw) => {
    expect(() => parseBearerToken(raw)).toThrow(/Autorizatsiya/);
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

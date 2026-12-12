import { describe, expect, it } from "vitest";
import { loadEnv, publicBaseUrl } from "./env";

const valid = {
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "x".repeat(40),
  GEMINI_API_KEY: "g".repeat(20),
  INTERNAL_API_KEY: "i".repeat(32),
};

describe("loadEnv", () => {
  it("default qiymatlarni qo'yadi", () => {
    const env = loadEnv(valid);
    expect(env).toMatchObject({ PORT: 3000, EMBEDDING_DIMENSIONS: 768, SEARCH_TOP_K: 5, CHUNK_SIZE_TOKENS: 500 });
  });
  it("raqamli qiymatlarni satrdan o'giradi", () => {
    expect(loadEnv({ ...valid, PORT: "8080", MIN_SIMILARITY: "0.6" })).toMatchObject({ PORT: 8080, MIN_SIMILARITY: 0.6 });
  });
  it("yetishmayotgan kalitlarni ro'yxat qilib xato beradi", () => {
    expect(() => loadEnv({})).toThrow(/GEMINI_API_KEY[\s\S]*INTERNAL_API_KEY|INTERNAL_API_KEY[\s\S]*GEMINI_API_KEY/);
  });
  it("overlap bo'lak hajmidan katta bo'lsa xato", () => {
    expect(() => loadEnv({ ...valid, CHUNK_SIZE_TOKENS: "100", CHUNK_OVERLAP_TOKENS: "100" })).toThrow(/OVERLAP/);
  });

  it("Telegram sozlamalari ixtiyoriy, lekin birga beriladi", () => {
    expect(loadEnv(valid).TELEGRAM_BOT_TOKEN).toBeUndefined();
    const token = "123456789:" + "A".repeat(35);
    const secret = "a".repeat(64);
    expect(loadEnv({ ...valid, TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret })).toMatchObject({
      TELEGRAM_BOT_TOKEN: token,
    });
    expect(() => loadEnv({ ...valid, TELEGRAM_BOT_TOKEN: token })).toThrow(/birga/);
  });

  it("webhook secret Telegram talabiga mos bo'lishi kerak", () => {
    const token = "123456789:" + "A".repeat(35);
    expect(() => loadEnv({ ...valid, TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: "bad secret!" + "x".repeat(10) })).toThrow(
      /TELEGRAM_WEBHOOK_SECRET/,
    );
    expect(() => loadEnv({ ...valid, TELEGRAM_BOT_TOKEN: "notatoken", TELEGRAM_WEBHOOK_SECRET: "a".repeat(32) })).toThrow(
      /TELEGRAM_BOT_TOKEN/,
    );
  });

  it("publicBaseUrl: PUBLIC_URL ustun, bo'lmasa RENDER_EXTERNAL_URL", () => {
    expect(publicBaseUrl(loadEnv({ ...valid, RENDER_EXTERNAL_URL: "https://x.onrender.com/" }))).toBe("https://x.onrender.com");
    expect(publicBaseUrl(loadEnv({ ...valid, PUBLIC_URL: "https://a.uz", RENDER_EXTERNAL_URL: "https://x.onrender.com" }))).toBe(
      "https://a.uz",
    );
    expect(publicBaseUrl(loadEnv(valid))).toBeUndefined();
  });
});

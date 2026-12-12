import { describe, expect, it } from "vitest";
import { loadEnv } from "./env";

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
});

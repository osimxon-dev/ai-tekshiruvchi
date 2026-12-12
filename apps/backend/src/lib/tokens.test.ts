import { describe, expect, it } from "vitest";
import { CHARS_PER_TOKEN, estimateTokens, tokensToChars } from "./tokens";

describe("tokens", () => {
  it("belgilar soni bo'yicha tokenni yuqoriga yaxlitlab taxmin qiladi", () => {
    expect(estimateTokens("")).toBe(0);
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateTokens("abcde")).toBe(2);
  });
  it("tokenni belgiga aylantiradi", () => {
    expect(tokensToChars(500)).toBe(500 * CHARS_PER_TOKEN);
  });
});

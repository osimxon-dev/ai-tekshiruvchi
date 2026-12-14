import { describe, expect, it } from "vitest";
import { AUTH_TOKEN_TTL_SEC, signAuthToken, verifyAuthToken } from "./authToken";

const SECRET = "test-auth-token-secret-123456";
const USER_ID = "11111111-1111-4111-8111-111111111111";

describe("authToken", () => {
  it("token yaratadi va muddat ichida userId ni qaytaradi", () => {
    const t0 = 1_700_000_000_000;
    const token = signAuthToken(USER_ID, SECRET, () => t0);
    expect(verifyAuthToken(token, SECRET, () => t0 + 1000)).toBe(USER_ID);
  });

  it("30 kundan keyin muddati tugaydi", () => {
    const t0 = 1_700_000_000_000;
    const token = signAuthToken(USER_ID, SECRET, () => t0);
    expect(() => verifyAuthToken(token, SECRET, () => t0 + AUTH_TOKEN_TTL_SEC * 1000)).toThrow(/Token/);
  });

  it("boshqa kalit yoki o'zgartirilgan payload bilan rad etadi", () => {
    const token = signAuthToken(USER_ID, SECRET);
    expect(() => verifyAuthToken(token, "wrong-secret-1234567890")).toThrow(/Token/);

    const [h, , s] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ sub: "99999999-9999-4999-8999-999999999999", iat: 1, exp: 9_999_999_999 }),
    ).toString("base64url");
    expect(() => verifyAuthToken(`${h}.${forgedPayload}.${s}`, SECRET)).toThrow(/Token/);
  });
});

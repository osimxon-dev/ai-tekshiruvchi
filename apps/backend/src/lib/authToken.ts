import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { AppError } from "./errors";

export const AUTH_TOKEN_TTL_SEC = 30 * 24 * 60 * 60; // 30 kun

const JWT_HEADER = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
const payloadSchema = z.object({
  sub: z.uuid(),
  iat: z.number().int().nonnegative(),
  exp: z.number().int().positive(),
});

function signPart(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

function safeEqualText(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) {
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

/** Desktop mijozlari uchun 30 kunlik HMAC-SHA256 imzolangan Bearer token yaratadi. */
export function signAuthToken(userId: string, secret: string, nowMs: () => number = Date.now): string {
  const iat = Math.floor(nowMs() / 1000);
  const exp = iat + AUTH_TOKEN_TTL_SEC;
  const payload = Buffer.from(JSON.stringify({ sub: userId, iat, exp })).toString("base64url");
  const signingInput = `${JWT_HEADER}.${payload}`;
  return `${signingInput}.${signPart(signingInput, secret)}`;
}

/** Token imzosini va muddatini tekshirib, foydalanuvchi ID sini qaytaradi. */
export function verifyAuthToken(token: string, secret: string, nowMs: () => number = Date.now): string {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new AppError("UNAUTHORIZED", "Token yaroqsiz yoki muddati tugagan.");
  }
  const [headerB64, payloadB64, sigB64] = parts as [string, string, string];
  const expectedSig = signPart(`${headerB64}.${payloadB64}`, secret);
  if (!safeEqualText(sigB64, expectedSig)) {
    throw new AppError("UNAUTHORIZED", "Token yaroqsiz yoki muddati tugagan.");
  }

  let rawHeader: unknown;
  let rawPayload: unknown;
  try {
    rawHeader = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
    rawPayload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    throw new AppError("UNAUTHORIZED", "Token yaroqsiz yoki muddati tugagan.");
  }

  if (typeof rawHeader !== "object" || rawHeader === null || (rawHeader as { alg?: unknown }).alg !== "HS256") {
    throw new AppError("UNAUTHORIZED", "Token yaroqsiz yoki muddati tugagan.");
  }

  const parsed = payloadSchema.safeParse(rawPayload);
  const nowSec = Math.floor(nowMs() / 1000);
  if (!parsed.success || parsed.data.exp <= nowSec) {
    throw new AppError("UNAUTHORIZED", "Token yaroqsiz yoki muddati tugagan.");
  }
  return parsed.data.sub;
}

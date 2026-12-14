import { timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import { verifyAuthToken } from "../lib/authToken";
import { AppError } from "../lib/errors";
import type { UserService } from "../services";
import type { AppEnv } from "../types";

/** Uzunligi farq qilsa ham vaqt bo'yicha sizdirmaydigan solishtirish. */
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) {
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

/** Authorization: Bearer <token> sarlavhasidan tokenni ajratib oladi. */
export function parseBearerToken(header: string | undefined): string {
  if (!header) {
    throw new AppError("UNAUTHORIZED", "Autorizatsiya tokeni ko'rsatilmagan.");
  }
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match?.[1]) {
    throw new AppError("UNAUTHORIZED", "Autorizatsiya sarlavhasi noto'g'ri.");
  }
  return match[1];
}

/**
 * Server tomonidan berilgan Bearer tokenni tekshiradi va foydalanuvchini bazadan oladi.
 * Mijoz yuborgan x-telegram-id yoki user_id ga ishonilmaydi.
 */
export function auth(tokenSecret: string, users: UserService): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = parseBearerToken(c.req.header("authorization"));
    const userId = verifyAuthToken(token, tokenSecret);
    c.set("user", await users.getById(userId));
    await next();
  };
}

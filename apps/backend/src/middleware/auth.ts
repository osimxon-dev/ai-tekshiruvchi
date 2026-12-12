import { timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";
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

export function parseTelegramId(raw: string | undefined): number {
  if (!raw || !/^\d{1,15}$/.test(raw)) {
    throw new AppError("UNAUTHORIZED", "x-telegram-id sarlavhasi yo'q yoki noto'g'ri.");
  }
  return Number(raw);
}

/**
 * 1-bosqich autentifikatsiyasi: ishonchli mijoz (bot) ichki kalit + Telegram ID yuboradi.
 * Desktop uchun bir martalik kod orqali token 3-bosqichda qo'shiladi.
 */
export function auth(internalApiKey: string, users: UserService): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const key = c.req.header("x-api-key");
    if (!key || !safeEqual(key, internalApiKey)) {
      throw new AppError("UNAUTHORIZED", "API kaliti noto'g'ri yoki ko'rsatilmagan.");
    }
    const telegramId = parseTelegramId(c.req.header("x-telegram-id"));
    c.set("user", await users.ensureTelegramUser(telegramId));
    await next();
  };
}

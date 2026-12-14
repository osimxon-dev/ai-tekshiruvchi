import type { MiddlewareHandler } from "hono";
import { AppError } from "../lib/errors";
import type { AppEnv } from "../types";
import { createRateLimiter, type RateLimiter } from "./rateLimit";

export interface ConnectLimits {
  perIp: RateLimiter;
  /** IP sarlavhalarini soxtalashtirish mumkin, shuning uchun 6 xonali kodni asosan shu umumiy limit himoya qiladi. */
  global: RateLimiter;
}

/** IP bo'yicha 5, jami 30 urinish/daqiqa. */
export function createConnectLimits(): ConnectLimits {
  return {
    perIp: createRateLimiter({ windowMs: 60_000, max: 5 }),
    global: createRateLimiter({ windowMs: 60_000, max: 30 }),
  };
}

/** Render oldidagi proksi bergan manzil; bo'lmasa x-forwarded-for dagi birinchisi. */
export function clientIp(header: (name: string) => string | undefined): string {
  return header("cf-connecting-ip")?.trim() || header("x-forwarded-for")?.split(",")[0]?.trim() || "anonymous";
}

/** Autentifikatsiyasiz kod almashtirish uchun. IP limiti bloklagan so'rov umumiy limitni sarflamaydi. */
export function connectLimit(limits: ConnectLimits): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const ip = clientIp((name) => c.req.header(name));
    const retryAfter = limits.perIp.hit(ip) ?? limits.global.hit("connect");
    if (retryAfter !== null) {
      c.header("retry-after", String(retryAfter));
      throw new AppError("RATE_LIMITED", `Urinishlar juda ko'p. ${retryAfter} soniyadan so'ng urinib ko'ring.`);
    }
    await next();
  };
}

import type { MiddlewareHandler } from "hono";
import { AppError } from "../lib/errors";
import type { AppEnv } from "../types";

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  now?: () => number;
}

export interface RateLimiter {
  /** Ruxsat berilsa null, aks holda necha soniyadan keyin qayta urinish mumkinligi. */
  hit(key: string): number | null;
}

/** Xotiradagi fixed-window limiter (bitta server instansiyasi uchun yetarli). */
export function createRateLimiter({ windowMs, max, now = Date.now }: RateLimitOptions): RateLimiter {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return {
    hit(key) {
      const t = now();
      if (buckets.size > 10_000) {
        for (const [k, b] of buckets) if (b.resetAt <= t) buckets.delete(k);
      }
      const bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= t) {
        buckets.set(key, { count: 1, resetAt: t + windowMs });
        return null;
      }
      bucket.count++;
      return bucket.count > max ? Math.ceil((bucket.resetAt - t) / 1000) : null;
    },
  };
}

/** auth dan keyin ishlatiladi: limit foydalanuvchi bo'yicha. */
export function rateLimit(limiter: RateLimiter): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get("user");
    if (user?.unlimited) return next();
    const key = user?.id ?? c.req.header("x-forwarded-for") ?? "anonymous";
    const retryAfter = limiter.hit(key);
    if (retryAfter !== null) {
      c.header("retry-after", String(retryAfter));
      throw new AppError("RATE_LIMITED", `So'rovlar juda ko'p. ${retryAfter} soniyadan so'ng urinib ko'ring.`);
    }
    await next();
  };
}

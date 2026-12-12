import { isTelegramUpdate, type WebhookProcessor } from "@hujjat/bot";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { AppError } from "../lib/errors";
import type { Logger } from "../lib/logger";
import { safeEqual } from "../middleware/auth";
import type { AppEnv } from "../types";

export const TELEGRAM_SECRET_HEADER = "x-telegram-bot-api-secret-token";

export interface TelegramRouteDeps {
  secret: string;
  processor: WebhookProcessor;
  logger: Logger;
}

/**
 * Telegram webhook: secret tekshiriladi, update fonda qayta ishlanadi, javob darhol 200.
 * Aks holda sekin Gemini javobida Telegram update'ni qayta yuboradi (takror javob).
 */
export function telegramRoutes(deps: TelegramRouteDeps) {
  return new Hono<AppEnv>().post(
    "/",
    bodyLimit({
      maxSize: 1024 * 1024,
      onError: () => {
        throw new AppError("VALIDATION_ERROR", "Update juda katta.");
      },
    }),
    async (c) => {
      const header = c.req.header(TELEGRAM_SECRET_HEADER);
      if (!header || !safeEqual(header, deps.secret)) {
        throw new AppError("UNAUTHORIZED", "Webhook secret noto'g'ri.");
      }
      let body: unknown;
      try {
        body = await c.req.json();
      } catch {
        throw new AppError("VALIDATION_ERROR", "Update JSON formatida emas.");
      }
      if (!isTelegramUpdate(body)) throw new AppError("VALIDATION_ERROR", "update_id topilmadi.");

      if (deps.processor.submit(body) === null) {
        deps.logger.info("telegram: duplicate update ignored", { updateId: body.update_id });
      }
      return c.json({ ok: true });
    },
  );
}

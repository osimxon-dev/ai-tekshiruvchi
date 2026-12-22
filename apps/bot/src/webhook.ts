import type { Bot } from "grammy";
import type { Update } from "grammy/types";
import type { BotContext } from "./bot";
import { createUpdateDeduper, type UpdateDeduper } from "./dedupe";
import type { BotLogger } from "./types";

export interface WebhookProcessor {
  /**
   * Update'ni fonda qayta ishlashga yuboradi va darhol qaytadi (Telegram ~10s kutadi,
   * indekslash va Gemini javobi undan uzoq cho'zilishi mumkin).
   * Takroriy update uchun null qaytaradi.
   */
  submit(update: Update): Promise<void> | null;
  /** Fondagi barcha ishlar tugashini kutadi (server to'xtashidan oldin). */
  idle(): Promise<void>;
}

export function isTelegramUpdate(body: unknown): body is Update {
  return typeof body === "object" && body !== null && Number.isSafeInteger((body as { update_id?: unknown }).update_id);
}

export function createWebhookProcessor(
  bot: Bot<BotContext>,
  logger: BotLogger,
  deduper: UpdateDeduper = createUpdateDeduper(),
): WebhookProcessor {
  let ready: Promise<void> | null = null;
  const ensureReady = () => {
    ready ??= bot.init().catch((err: unknown) => {
      ready = null; // keyingi update'da qayta urinadi
      throw err;
    });
    return ready;
  };

  /** Har foydalanuvchining oxirgi ishi: keyingi xabari shundan keyin boshlanadi. */
  const tails = new Map<number, Promise<void>>();
  const pending = new Set<Promise<void>>();

  return {
    submit(update) {
      if (!deduper.firstSeen(update.update_id)) return null;
      const userId = (update.message ?? update.callback_query)?.from?.id;
      const previous = (userId !== undefined && tails.get(userId)) || Promise.resolve();
      const task = previous
        .then(ensureReady)
        .then(() => bot.handleUpdate(update))
        .catch((err: unknown) => {
          logger.error("bot: update processing failed", {
            updateId: update.update_id,
            name: err instanceof Error ? err.name : typeof err,
          });
        });
      pending.add(task);
      void task.then(() => pending.delete(task));
      if (userId !== undefined) {
        tails.set(userId, task);
        void task.then(() => {
          if (tails.get(userId) === task) tails.delete(userId);
        });
      }
      return task;
    },
    async idle() {
      while (pending.size > 0) await Promise.all(pending);
    },
  };
}

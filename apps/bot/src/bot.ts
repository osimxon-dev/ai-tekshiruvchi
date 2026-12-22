import type { ChatResponse, DocumentDto } from "@hujjat/shared";
import { Bot, type Context, GrammyError, InlineKeyboard } from "grammy";
import type { BotConfig } from "grammy";

type BotInfo = NonNullable<BotConfig<BotContext>["botInfo"]>;
import { errorCode, userMessageFor } from "./errors";
import { downloadTelegramFile, FileDownloadError, isSupportedFileBytes, isSupportedFileName, TELEGRAM_DOWNLOAD_LIMIT_BYTES } from "./files";
import { formatAnswer, formatDocumentLine, TEXT, truncate } from "./messages";
import { createThrottle, type Throttle } from "./throttle";
import type { BotLogger, BotServices, BotUser } from "./types";

export type BotContext = Context & { appUser: BotUser };

export interface CreateBotOptions {
  token: string;
  services: BotServices;
  logger: BotLogger;
  /** Backend MAX_UPLOAD_MB; Telegram 20 MB chegarasi bilan solishtirilib kichigi olinadi. */
  maxFileBytes: number;
  throttle?: Throttle;
  /** Testlarda getMe chaqiruvisiz ishlash uchun. */
  botInfo?: BotInfo;
  fetchImpl?: typeof fetch;
}

const HTML = { parse_mode: "HTML" as const };
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const MAX_DOCS_IN_LIST = 30;
const MB = 1024 * 1024;
const MAX_VOICE_MINUTES = 5;
/** Gemini'ga to'g'ridan-to'g'ri yuboriladigan fayl chegarasi: base64 bilan so'rov 20 MB dan oshmasin. */
const MEDIA_LIMIT_BYTES = 14 * MB;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_QUOTED_CHARS = 1500;
const TYPING_REFRESH_MS = 4_000;
const DEFAULT_IMAGE_QUESTION = "Bu rasmda nima bor? Matn bo'lsa, uni ham yozib ber.";

/** Bir xil matn/tugmani qayta tahrirlash (masalan, ikki marta bosish) Telegram'da 400 beradi — bu xato emas. */
export function isNotModifiedError(err: unknown): boolean {
  return err instanceof GrammyError && /message is not modified/i.test(err.description);
}

async function safeEdit(edit: () => Promise<unknown>): Promise<void> {
  try {
    await edit();
  } catch (err) {
    if (!isNotModifiedError(err)) throw err;
  }
}

export function buildDocsKeyboard(docs: DocumentDto[], selectedId: string | null): InlineKeyboard {
  return InlineKeyboard.from(
    docs
      .slice(0, MAX_DOCS_IN_LIST)
      .map((doc) => [
        InlineKeyboard.text(formatDocumentLine(doc, doc.id === selectedId), `sel:${doc.id}`),
        InlineKeyboard.text("📄", `sum:${doc.id}`),
        InlineKeyboard.text("🗑", `del:${doc.id}`),
      ]),
  );
}

export function createBot(opts: CreateBotOptions): Bot<BotContext> {
  const { services, logger } = opts;
  const bot = new Bot<BotContext>(opts.token, opts.botInfo ? { botInfo: opts.botInfo } : undefined);
  const throttle = opts.throttle ?? createThrottle({ windowMs: 60_000, max: 20 });
  const fileLimit = Math.min(opts.maxFileBytes, TELEGRAM_DOWNLOAD_LIMIT_BYTES);
  const mediaLimit = Math.min(fileLimit, MEDIA_LIMIT_BYTES);

  /**
   * Eng tashqi qatlam: har qanday xato logga (token/URL siz) va foydalanuvchiga o'zbekcha xabar.
   * bot.catch() faqat polling rejimida ishlaydi — webhook (handleUpdate) uchun shu middleware kerak.
   */
  bot.use(async (ctx, next) => {
    try {
      await next();
    } catch (error) {
      logger.error("bot: unhandled error", {
        updateId: ctx.update.update_id,
        code: errorCode(error),
        name: error instanceof Error ? error.name : typeof error,
      });
      try {
        if (ctx.chat) await ctx.reply(userMessageFor(error)); // tugma so'rovi allaqachon yopilgan bo'lishi mumkin, shuning uchun xabar
        if (ctx.callbackQuery) await ctx.answerCallbackQuery();
      } catch {
        // javob yuborib bo'lmasa ham jarayon to'xtamasin
      }
    }
  });

  /** Faqat shaxsiy chatlar; har update'da foydalanuvchi users jadvaliga yoziladi. */
  bot.use(async (ctx, next) => {
    if (!ctx.from || ctx.from.is_bot) return;
    if (ctx.chat && ctx.chat.type !== "private") return;
    ctx.appUser = await services.ensureUser(ctx.from.id);
    await next();
  });

  const throttled = async (ctx: BotContext): Promise<boolean> => {
    if (ctx.appUser.unlimited) return false;
    const retryAfter = throttle.hit(ctx.appUser.id);
    if (retryAfter === null) return false;
    await ctx.reply(TEXT.tooManyRequests(retryAfter));
    return true;
  };

  async function download(ctx: BotContext, fileId: string): Promise<Uint8Array> {
    const file = await ctx.api.getFile(fileId);
    if (!file.file_path) throw new FileDownloadError();
    return downloadTelegramFile(opts.token, file.file_path, opts.fetchImpl, fileLimit);
  }

  async function sendAnswer(ctx: BotContext, question: string, response: ChatResponse): Promise<void> {
    for (const message of formatAnswer(response)) await ctx.reply(message, HTML);
    await services.recordExchange(ctx.appUser.id, question, response).catch((err: unknown) => {
      logger.warn("bot: history save failed", { code: errorCode(err) });
    });
  }

  /** Telegram "yozmoqda…" holatini ~5 soniyadan keyin o'chiradi, shuning uchun ish tugaguncha yangilab turiladi. */
  async function withTyping<T>(ctx: BotContext, work: () => Promise<T>): Promise<T> {
    const send = () => ctx.replyWithChatAction("typing").catch(() => undefined); // holat ko'rinmasa ham javob to'xtamasin
    await send();
    const timer = setInterval(send, TYPING_REFRESH_MS);
    try {
      return await work();
    } finally {
      clearInterval(timer);
    }
  }

  async function answerQuestion(ctx: BotContext, question: string, documentId?: string): Promise<void> {
    const id = documentId ?? (await services.getSelectedDocument(ctx.appUser.id))?.id;
    await sendAnswer(ctx, question, await services.ask(ctx.appUser.id, question, id ? [id] : undefined));
  }

  async function sendDocList(ctx: BotContext, edit = false): Promise<void> {
    const [docs, selected] = await Promise.all([
      services.listDocuments(ctx.appUser.id),
      services.getSelectedDocument(ctx.appUser.id),
    ]);
    if (docs.length === 0) {
      await (edit ? safeEdit(() => ctx.editMessageText(TEXT.noDocuments)) : ctx.reply(TEXT.noDocuments));
      return;
    }
    const keyboard = buildDocsKeyboard(docs, selected?.id ?? null);
    await (edit
      ? safeEdit(() => ctx.editMessageText(TEXT.docsHeader, { ...HTML, reply_markup: keyboard }))
      : ctx.reply(TEXT.docsHeader, { ...HTML, reply_markup: keyboard }));
  }

  bot.command(["start", "help"], (ctx) => ctx.reply(TEXT.start, HTML));

  bot.command("docs", (ctx) => sendDocList(ctx));

  bot.command("clear", async (ctx) => {
    await services.clearHistory(ctx.appUser.id);
    await services.selectDocument(ctx.appUser.id, null);
    await ctx.reply(TEXT.cleared);
  });

  bot.command("connect", async (ctx) => {
    const { code } = await services.createConnectCode(ctx.appUser.id);
    await ctx.reply(TEXT.connectCode(code), HTML);
  });

  const tooLarge = async (ctx: BotContext, size: number | undefined, limit: number): Promise<boolean> => {
    if ((size ?? 0) <= limit) return false;
    await ctx.reply(TEXT.fileTooLarge(Math.max(1, Math.round(limit / MB))));
    return true;
  };

  async function handleImage(ctx: BotContext, file: { file_id: string; file_size?: number }, mimeType: string, caption?: string) {
    if (await tooLarge(ctx, file.file_size, mediaLimit)) return;
    if (await throttled(ctx)) return;
    await withTyping(ctx, async () => {
      const bytes = await download(ctx, file.file_id);
      const question = caption?.trim() || DEFAULT_IMAGE_QUESTION;
      await sendAnswer(ctx, `[Rasm] ${question}`, await services.askAboutImage(ctx.appUser.id, question, { mimeType, bytes }));
    });
  }

  async function handleAudio(ctx: BotContext, audio: { file_id: string; file_size?: number; duration: number; mime_type?: string }) {
    if (audio.duration > MAX_VOICE_MINUTES * 60) return void (await ctx.reply(TEXT.voiceTooLong(MAX_VOICE_MINUTES)));
    if (await tooLarge(ctx, audio.file_size, mediaLimit)) return;
    if (await throttled(ctx)) return;
    await withTyping(ctx, async () => {
      const bytes = await download(ctx, audio.file_id);
      const question = await services.transcribe({ mimeType: audio.mime_type ?? "audio/ogg", bytes });
      if (!question) return void (await ctx.reply(TEXT.noSpeech));
      await ctx.reply(TEXT.heard(question), HTML);
      await answerQuestion(ctx, question);
    });
  }

  bot.on("message:document", async (ctx) => {
    const doc = ctx.message.document;
    if (IMAGE_TYPES.has(doc.mime_type ?? "")) return handleImage(ctx, doc, doc.mime_type!, ctx.message.caption);
    const name = doc.file_name ?? "hujjat";
    if (!isSupportedFileName(name)) return void (await ctx.reply(TEXT.unsupportedFile));
    if (await tooLarge(ctx, doc.file_size, fileLimit)) return;
    if (await throttled(ctx)) return;

    const status = await ctx.reply(TEXT.indexing(name), HTML);
    const edit = (text: string, reply_markup?: InlineKeyboard) =>
      safeEdit(() => ctx.api.editMessageText(ctx.chat.id, status.message_id, text, { ...HTML, reply_markup }));
    let documentId: string;
    try {
      const bytes = await download(ctx, doc.file_id);
      if (!isSupportedFileBytes(name, bytes)) {
        await edit(TEXT.unsupportedFile);
        return;
      }
      const indexed = await services.indexDocument(ctx.appUser.id, { name, mimeType: doc.mime_type ?? "", bytes });
      // Eski tanlov qolsa, yangi hujjat qidiruvdan chetda qolardi.
      await services.selectDocument(ctx.appUser.id, null);
      await edit(TEXT.indexed(indexed), new InlineKeyboard().text("📄 Qisqacha mazmuni", `sum:${indexed.id}`));
      documentId = indexed.id;
    } catch (err) {
      logger.warn("bot: indexing failed", { code: errorCode(err) });
      await edit(TEXT.indexFailed(userMessageFor(err)));
      return;
    }
    const question = ctx.message.caption?.trim();
    if (question) await withTyping(ctx, () => answerQuestion(ctx, question, documentId));
  });

  bot.callbackQuery(new RegExp(`^sel:(${UUID})$`), async (ctx) => {
    const id = ctx.match[1]!;
    const deselect = (await services.getSelectedDocument(ctx.appUser.id))?.id === id;
    try {
      await services.selectDocument(ctx.appUser.id, deselect ? null : id);
    } catch (err) {
      return void (await ctx.answerCallbackQuery({ text: userMessageFor(err), show_alert: true }));
    }
    await ctx.answerCallbackQuery({ text: deselect ? "Barcha hujjatlar" : "✅ Tanlandi" });
    await sendDocList(ctx, true);
  });

  bot.callbackQuery(new RegExp(`^sum:(${UUID})$`), async (ctx) => {
    await ctx.answerCallbackQuery();
    if (await throttled(ctx)) return;
    await withTyping(ctx, async () => {
      const response = await services.summarize(ctx.appUser.id, ctx.match[1]!);
      await sendAnswer(ctx, "Hujjatning qisqacha mazmunini ayt", response);
    });
  });

  bot.callbackQuery(new RegExp(`^del:(${UUID})$`), async (ctx) => {
    const id = ctx.match[1]!;
    const doc = (await services.listDocuments(ctx.appUser.id)).find((d) => d.id === id);
    if (!doc) return void (await ctx.answerCallbackQuery({ text: TEXT.documentGone, show_alert: true }));
    await ctx.answerCallbackQuery();
    await safeEdit(() =>
      ctx.editMessageText(TEXT.confirmDelete(doc.name), {
        ...HTML,
        reply_markup: new InlineKeyboard().text("🗑 Ha, o'chir", `delok:${id}`).text("Bekor qilish", "cancel"),
      }),
    );
  });

  bot.callbackQuery(new RegExp(`^delok:(${UUID})$`), async (ctx) => {
    try {
      await services.deleteDocument(ctx.appUser.id, ctx.match[1]!);
    } catch (err) {
      return void (await ctx.answerCallbackQuery({ text: userMessageFor(err), show_alert: true }));
    }
    await ctx.answerCallbackQuery({ text: TEXT.deleted });
    await sendDocList(ctx, true);
  });

  bot.callbackQuery("cancel", async (ctx) => {
    await ctx.answerCallbackQuery({ text: TEXT.cancelled });
    await sendDocList(ctx, true);
  });

  /** Javob (reply) qilib yozilgan savolga o'sha xabar matnini qo'shadi, aks holda "bu nima degani?" tushunarsiz. */
  const withQuoted = (question: string, message: { quote?: { text: string }; reply_to_message?: { text?: string; caption?: string } }) => {
    const quoted = message.quote?.text ?? message.reply_to_message?.text ?? message.reply_to_message?.caption;
    return quoted ? `${question}\n\nSavol shu xabar haqida: «${truncate(quoted, MAX_QUOTED_CHARS)}»` : question;
  };

  bot.on("message:text", async (ctx) => {
    const question = ctx.message.text.trim();
    if (question.startsWith("/")) return void (await ctx.reply(TEXT.unknownCommand));
    const photo = ctx.message.reply_to_message?.photo?.at(-1);
    if (photo) return handleImage(ctx, photo, "image/jpeg", question);
    if (await throttled(ctx)) return;

    await withTyping(ctx, () => answerQuestion(ctx, withQuoted(question, ctx.message)));
  });

  bot.on("message:voice", (ctx) => handleAudio(ctx, ctx.message.voice));
  bot.on("message:audio", (ctx) => handleAudio(ctx, ctx.message.audio));
  // oxirgi o'lcham — eng kattasi
  bot.on("message:photo", (ctx) => handleImage(ctx, ctx.message.photo.at(-1)!, "image/jpeg", ctx.message.caption));

  bot.on("message", (ctx) => ctx.reply("Hozircha matn, ovozli xabar, rasm va PDF, DOCX yoki TXT fayllarni tushunaman. Yordam: /help"));

  return bot;
}

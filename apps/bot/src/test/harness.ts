import type { DocumentDto } from "@hujjat/shared";
import { vi } from "vitest";
import { createBot, type CreateBotOptions } from "../bot";
import type { BotServices } from "../types";

export const TOKEN = `123456789:${"T".repeat(35)}`;
export const USER_ID = "11111111-1111-4111-8111-111111111111";
export const DOC_ID = "22222222-2222-4222-8222-222222222222";
export const CHAT_ID = 42;

export function makeDoc(overrides: Partial<DocumentDto> = {}): DocumentDto {
  return {
    id: DOC_ID,
    name: "mehnat-qoidalari.pdf",
    mimeType: "application/pdf",
    pageCount: 3,
    chunkCount: 3,
    status: "ready",
    createdAt: "2026-12-12T00:00:00.000Z",
    ...overrides,
  };
}

export function fakeServices(): { [K in keyof BotServices]: ReturnType<typeof vi.fn> & BotServices[K] } {
  return {
    ensureUser: vi.fn(async () => ({ id: USER_ID, unlimited: false })),
    indexDocument: vi.fn(async () => makeDoc()),
    listDocuments: vi.fn(async () => [] as DocumentDto[]),
    deleteDocument: vi.fn(async () => undefined),
    getSelectedDocument: vi.fn(async () => null as DocumentDto | null),
    selectDocument: vi.fn(async () => undefined),
    ask: vi.fn(async () => ({ found: false, answer: "Bu savolga javob hujjatda topilmadi.", sources: [] })),
    askAboutImage: vi.fn(async () => ({ found: false, answer: "Rasmda mushuk bor.", sources: [] })),
    summarize: vi.fn(async () => ({ found: false, answer: "Qisqacha mazmun.", sources: [] })),
    transcribe: vi.fn(async () => "Poytaxt qaysi shahar?"),
    recordExchange: vi.fn(async () => undefined),
    clearHistory: vi.fn(async () => undefined),
    createConnectCode: vi.fn(async () => ({ code: "042137", expiresAt: new Date(0) })),
  } as never;
}

export interface ApiCall {
  method: string;
  payload: Record<string, unknown>;
}

function resultFor(method: string, payload: Record<string, unknown>): unknown {
  if (method === "sendMessage") {
    return { message_id: 100, date: 0, chat: { id: payload.chat_id, type: "private", first_name: "A" }, text: payload.text };
  }
  if (method === "getFile") return { file_id: payload.file_id, file_unique_id: "u", file_path: "documents/file_1.pdf" };
  return true;
}

/** Tarmoqsiz bot: Telegram API chaqiruvlari ushlanadi, update'lar handleUpdate orqali beriladi. */
export function setupBot(
  opts: Partial<CreateBotOptions> = {},
  /** Ma'lum metod uchun Telegram javobini almashtirish (masalan, 400 xato). */
  apiOverride?: (method: string) => Record<string, unknown> | undefined,
) {
  const services = fakeServices();
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const fetchImpl = vi.fn(async () => new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])));
  const bot = createBot({
    token: TOKEN,
    services,
    logger,
    maxFileBytes: 20 * 1024 * 1024,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    botInfo: {
      id: 1,
      is_bot: true,
      first_name: "Yordamchi",
      username: "yordamchi_bot",
      can_join_groups: false,
      can_read_all_group_messages: false,
      supports_inline_queries: false,
      can_connect_to_business: false,
      has_main_web_app: false,
    } as never,
    ...opts,
  });
  const calls: ApiCall[] = [];
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload: payload as Record<string, unknown> });
    const override = apiOverride?.(method);
    if (override) return override as never;
    return { ok: true, result: resultFor(method, payload as Record<string, unknown>) } as never;
  });

  let updateId = 1;
  const from = { id: CHAT_ID, is_bot: false, first_name: "Ali" };
  const chat = { id: CHAT_ID, type: "private" as const, first_name: "Ali" };
  const base = () => ({ message_id: 1, date: 0, chat, from });

  const sendText = (text: string, chatOverride?: object) => {
    const cmd = text.match(/^\/\w+/)?.[0];
    return bot.handleUpdate({
      update_id: updateId++,
      message: {
        ...base(),
        ...(chatOverride ? { chat: chatOverride } : {}),
        text,
        ...(cmd ? { entities: [{ type: "bot_command", offset: 0, length: cmd.length }] } : {}),
      },
    } as never);
  };
  const sendMessage = (fields: Record<string, unknown>) =>
    bot.handleUpdate({ update_id: updateId++, message: { ...base(), ...fields } } as never);
  const sendDocument = (document: Record<string, unknown>) =>
    bot.handleUpdate({ update_id: updateId++, message: { ...base(), document: { file_id: "F1", file_unique_id: "U1", ...document } } } as never);
  const sendCallback = (data: string) =>
    bot.handleUpdate({
      update_id: updateId++,
      callback_query: { id: "cb1", from, chat_instance: "ci", data, message: { ...base(), message_id: 55, text: "x" } },
    } as never);

  const sent = (method = "sendMessage") => calls.filter((c) => c.method === method);
  const lastText = () => String(calls.filter((c) => "text" in c.payload).at(-1)?.payload.text ?? "");

  return { bot, services, logger, fetchImpl, calls, sendText, sendMessage, sendDocument, sendCallback, sent, lastText };
}

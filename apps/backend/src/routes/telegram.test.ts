import { describe, expect, it, vi } from "vitest";
import { createApp, type AppDeps } from "../app";
import { silentLogger } from "../lib/logger";
import { createRateLimiter } from "../middleware";
import { USER } from "../test/fakes";
import { TELEGRAM_SECRET_HEADER } from "./telegram";

const SECRET = "webhook-secret-abcdef123456";

function setup(submitResult: Promise<void> | null = Promise.resolve()) {
  const processor = { submit: vi.fn(() => submitResult), idle: vi.fn(async () => undefined) };
  const services = {
    users: { ensureTelegramUser: vi.fn(async () => USER) },
    indexing: { indexDocument: vi.fn() },
    documents: { list: vi.fn(), remove: vi.fn(), failStale: vi.fn(), getText: vi.fn() },
    answers: { ask: vi.fn() },
  } as unknown as AppDeps["services"];
  const app = createApp({
    logger: silentLogger,
    authTokenSecret: "auth-token-secret-1234567890",
    maxUploadBytes: 1024,
    exposeErrorDetails: false,
    rateLimiter: createRateLimiter({ windowMs: 60_000, max: 1 }),
    services,
    telegram: { secret: SECRET, processor },
  });
  return { app, processor };
}

const post = (app: ReturnType<typeof setup>["app"], body: unknown, secret?: string) =>
  app.request("/telegram/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", ...(secret ? { [TELEGRAM_SECRET_HEADER]: secret } : {}) },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("POST /telegram/webhook", () => {
  it("secret yo'q yoki noto'g'ri — 401, update qayta ishlanmaydi", async () => {
    const { app, processor } = setup();
    expect((await post(app, { update_id: 1 })).status).toBe(401);
    expect((await post(app, { update_id: 1 }, "notogri-secret-abcdef12345")).status).toBe(401);
    expect(processor.submit).not.toHaveBeenCalled();
  });

  it("to'g'ri secret — darhol 200 (fon ishini kutmaydi)", async () => {
    const never = new Promise<void>(() => {}); // hech qachon tugamaydigan og'ir ish
    const { app, processor } = setup(never);
    const res = await post(app, { update_id: 7, message: { text: "salom" } }, SECRET);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(processor.submit).toHaveBeenCalledWith({ update_id: 7, message: { text: "salom" } });
  });

  it("takroriy update ham 200 qaytaradi (Telegram qayta yubormasin)", async () => {
    const { app } = setup(null);
    expect((await post(app, { update_id: 7 }, SECRET)).status).toBe(200);
  });

  it("noto'g'ri JSON yoki update_id siz — 400", async () => {
    const { app } = setup();
    expect((await post(app, "{oops", SECRET)).status).toBe(400);
    expect((await post(app, { foo: 1 }, SECRET)).status).toBe(400);
  });

  it("x-api-key talab qilmaydi va API rate limitiga tushmaydi", async () => {
    const { app } = setup();
    for (let i = 0; i < 3; i++) expect((await post(app, { update_id: 100 + i }, SECRET)).status).toBe(200);
  });

  it("bot sozlanmagan bo'lsa route yo'q — 404", async () => {
    const app = createApp({
      logger: silentLogger,
      authTokenSecret: "auth-token-secret-1234567890",
      maxUploadBytes: 1024,
      exposeErrorDetails: false,
      rateLimiter: createRateLimiter({ windowMs: 60_000, max: 1 }),
      services: {} as AppDeps["services"],
    });
    expect((await post(app, { update_id: 1 }, SECRET)).status).toBe(404);
  });
});

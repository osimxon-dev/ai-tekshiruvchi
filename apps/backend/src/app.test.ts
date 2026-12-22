import { describe, expect, it, vi } from "vitest";
import { createApp, type AppDeps } from "./app";
import { signAuthToken } from "./lib/authToken";
import { AppError } from "./lib/errors";
import { silentLogger } from "./lib/logger";
import { createRateLimiter } from "./middleware";
import { makeDocument, USER } from "./test/fakes";

const TOKEN_SECRET = "test-auth-token-secret-123456";
const bearer = (userId = USER.id) => ({ authorization: `Bearer ${signAuthToken(userId, TOKEN_SECRET)}` });
const headers = bearer();

function setup(overrides: Partial<AppDeps["services"]> = {}, rateMax = 100, unlimited = false) {
  const services: AppDeps["services"] = {
    users: {
      ensureTelegramUser: vi.fn(async () => USER),
      getById: vi.fn(async (id: string) => {
        if (id !== USER.id) throw new AppError("UNAUTHORIZED", "Foydalanuvchi topilmadi.");
        return { ...USER, unlimited };
      }),
    },
    indexing: { indexDocument: vi.fn(async () => makeDocument({ status: "ready", chunkCount: 3 })) },
    documents: { list: vi.fn(async () => []), remove: vi.fn(async () => undefined), failStale: vi.fn(async () => undefined), getText: vi.fn(async () => ({ name: "a", text: "b", truncated: false })) },
    answers: {
      ask: vi.fn(async () => ({
        found: true,
        answer: "21 kun",
        sources: [{ documentId: "d", documentName: "qoidalar.pdf", page: 2, chunkIndex: 0, snippet: "…", similarity: 0.8 }],
      })),
    },
    connect: {
      createCode: vi.fn(async () => ({ code: "123456", expiresAt: new Date(Date.now() + 60_000) })),
      redeemCode: vi.fn(async (code: string) => (code === "123456" ? USER.id : null)),
    },
    ...overrides,
  };
  const app = createApp({
    logger: silentLogger,
    authTokenSecret: TOKEN_SECRET,
    maxUploadBytes: 1024,
    exposeErrorDetails: false,
    rateLimiter: createRateLimiter({ windowMs: 60_000, max: rateMax }),
    services,
  });
  return { app, services };
}

const chat = (app: ReturnType<typeof setup>["app"], body: unknown, h: Record<string, string> = headers) =>
  app.request("/api/chat", { method: "POST", headers: { ...h, "content-type": "application/json" }, body: JSON.stringify(body) });

describe("GET /health", () => {
  it("auth talab qilmaydi va ok qaytaradi", async () => {
    const res = await setup().app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "ok" });
  });
});

describe("auth", () => {
  it("Bearer tokensiz — 401", async () => {
    const res = await chat(setup().app, { question: "Savol?" }, {});
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: { code: "UNAUTHORIZED" } });
  });
  it("x-api-key + x-telegram-id bilan kirish rad etiladi — 401", async () => {
    const res = await chat(setup().app, { question: "Savol?" }, { "x-api-key": "any-key", "x-telegram-id": "42" });
    expect(res.status).toBe(401);
  });
  it("noto'g'ri Bearer token — 401", async () => {
    const res = await chat(setup().app, { question: "Savol?" }, { authorization: "Bearer invalid.token.here" });
    expect(res.status).toBe(401);
  });
  it("POST /api/auth/connect to'g'ri kod uchun Bearer token qaytaradi, noto'g'risi — 401", async () => {
    const { app } = setup();
    const ok = await app.request("/api/auth/connect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: "123456" }),
    });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { token: string; tokenType: string; expiresIn: number };
    expect(body.tokenType).toBe("Bearer");
    expect(body.expiresIn).toBe(30 * 24 * 60 * 60);

    const authed = await app.request("/api/documents", { headers: { authorization: `Bearer ${body.token}` } });
    expect(authed.status).toBe(200);

    const bad = await app.request("/api/auth/connect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: "000000" }),
    });
    expect(bad.status).toBe(401);
  });
});

describe("POST /api/chat", () => {
  it("javob va manbalarni qaytaradi", async () => {
    const { app, services } = setup();
    const res = await chat(app, { question: "  Ta'til necha kun?  " });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ found: true, sources: [{ page: 2 }] });
    expect(services.answers.ask).toHaveBeenCalledWith({ userId: USER.id, question: "Ta'til necha kun?" });
  });

  it("bo'sh savol — 400, o'zbekcha xabar", async () => {
    const res = await chat(setup().app, { question: "" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "VALIDATION_ERROR", message: "Savol juda qisqa" } });
  });

  it("noto'g'ri JSON — 400", async () => {
    const res = await setup().app.request("/api/chat", { method: "POST", headers, body: "{oops" });
    expect(res.status).toBe(400);
  });

  it("noto'g'ri documentIds — 400", async () => {
    const res = await chat(setup().app, { question: "Savol?", documentIds: ["123"] });
    expect(res.status).toBe(400);
  });

  it("servis AppError tashlasa — mos status va xabar", async () => {
    const { app } = setup({ answers: { ask: vi.fn(async () => Promise.reject(new AppError("UPSTREAM_BUSY", "AI band"))) } });
    const res = await chat(app, { question: "Savol?" });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: { code: "UPSTREAM_BUSY", message: "AI band" } });
  });

  it("kutilmagan xato — 500, ichki tafsilot chiqmaydi", async () => {
    const { app } = setup({ answers: { ask: vi.fn(async () => Promise.reject(new Error("db password=secret"))) } });
    const res = await chat(app, { question: "Savol?" });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });

  it("rate limit — 429 va retry-after", async () => {
    const { app } = setup({}, 1);
    await chat(app, { question: "Savol?" });
    const res = await chat(app, { question: "Savol?" });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
  });
});

describe("/api/documents", () => {
  const upload = (app: ReturnType<typeof setup>["app"], form: FormData) =>
    app.request("/api/documents", { method: "POST", headers, body: form });

  it("fayl yuklaydi — 201 va DTO", async () => {
    const { app, services } = setup();
    const form = new FormData();
    form.append("file", new File(["Salom"], "a.txt", { type: "text/plain" }));
    const res = await upload(app, form);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({ status: "ready", chunkCount: 3 });
    expect(body).not.toHaveProperty("storagePath");
    expect(services.indexing.indexDocument).toHaveBeenCalledWith(USER.id, expect.objectContaining({ name: "a.txt" }));
  });

  it("'file' maydoni yo'q — 400", async () => {
    const form = new FormData();
    form.append("boshqa", "x");
    expect((await upload(setup().app, form)).status).toBe(400);
  });

  it("katta fayl — 413", async () => {
    const form = new FormData();
    form.append("file", new File(["x".repeat(5000)], "a.txt"));
    const res = await upload(setup().app, form);
    expect(res.status).toBe(413);
    expect(await res.json()).toMatchObject({ error: { code: "FILE_TOO_LARGE" } });
  });

  it("ro'yxat va o'chirish", async () => {
    const { app, services } = setup();
    expect((await app.request("/api/documents", { headers })).status).toBe(200);
    const id = "22222222-2222-4222-8222-222222222222";
    expect((await app.request(`/api/documents/${id}`, { method: "DELETE", headers })).status).toBe(204);
    expect(services.documents.remove).toHaveBeenCalledWith(USER.id, id);
    expect((await app.request("/api/documents/not-uuid", { method: "DELETE", headers })).status).toBe(400);
  });
});

describe("noma'lum manzil", () => {
  it("404 JSON", async () => {
    const res = await setup().app.request("/yoq");
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
  });
});

const connect = (app: ReturnType<typeof setup>["app"], h: Record<string, string> = {}, code = "000000") =>
  app.request("/api/auth/connect", {
    method: "POST",
    headers: { "content-type": "application/json", ...h },
    body: JSON.stringify({ code }),
  });

describe("POST /api/auth/connect limiti", () => {
  it("bitta IP dan 6-urinish — 429, kod tekshirilmaydi", async () => {
    const { app, services } = setup();
    const ip = { "x-forwarded-for": "1.1.1.1" };
    for (let i = 0; i < 5; i++) expect((await connect(app, ip)).status).toBe(401);
    const res = await connect(app, ip, "123456");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    expect(services.connect.redeemCode).toHaveBeenCalledTimes(5);
  });

  it("IP sarlavhasini almashtirib ham umumiy limitdan o'tib bo'lmaydi", async () => {
    const { app, services } = setup();
    for (let i = 0; i < 30; i++) expect((await connect(app, { "x-forwarded-for": `10.0.0.${i}` })).status).toBe(401);
    expect((await connect(app, { "x-forwarded-for": "10.0.1.1", "cf-connecting-ip": "10.0.1.2" })).status).toBe(429);
    expect(services.connect.redeemCode).toHaveBeenCalledTimes(30);
  });

  it("bloklangan IP umumiy limitni sarflamaydi", async () => {
    const { app } = setup();
    for (let i = 0; i < 40; i++) await connect(app, { "x-forwarded-for": "1.1.1.1" });
    expect((await connect(app, { "x-forwarded-for": "2.2.2.2" }, "123456")).status).toBe(200);
  });
});

describe("foydalanuvchi limiti", () => {
  const list = (app: ReturnType<typeof setup>["app"], h: Record<string, string> = {}) =>
    app.request("/api/documents", { headers: { ...headers, ...h } });

  it("x-forwarded-for o'zgarsa ham foydalanuvchi bo'yicha sanaydi, har so'rov bir marta", async () => {
    const { app } = setup({}, 2);
    expect((await list(app, { "x-forwarded-for": "1.1.1.1" })).status).toBe(200);
    expect((await list(app, { "x-forwarded-for": "2.2.2.2" })).status).toBe(200);
    expect((await list(app, { "x-forwarded-for": "3.3.3.3" })).status).toBe(429);
  });

  it("unlimited foydalanuvchiga limit qo'llanmaydi", async () => {
    const { app } = setup({}, 1, true);
    for (let i = 0; i < 4; i++) expect((await list(app)).status).toBe(200);
  });

  it("tokensiz so'rov — 401 (429 emas)", async () => {
    const { app } = setup({}, 1);
    for (let i = 0; i < 3; i++) expect((await app.request("/api/documents")).status).toBe(401);
    expect((await app.request("/api/chat", { method: "POST" })).status).toBe(401);
  });
});

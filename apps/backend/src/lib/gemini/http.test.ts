import { describe, expect, it, vi } from "vitest";
import { jsonResponse, queuedFetch } from "../../test/fakes";
import { backoffDelay, GEMINI_BASE_URL, geminiPost } from "./http";

const noSleep = vi.fn(async () => undefined);

describe("geminiPost", () => {
  it("API kalitini sarlavhada yuboradi (URL da emas)", async () => {
    const fetchImpl = queuedFetch(jsonResponse({ ok: true }));
    await geminiPost("models/x:generateContent", { a: 1 }, { apiKey: "secret-key", fetchImpl, sleep: noSleep });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${GEMINI_BASE_URL}/models/x:generateContent`);
    expect(url).not.toContain("secret-key");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("secret-key");
  });

  it("429 dan keyin qayta urinadi va muvaffaqiyatli javob qaytaradi", async () => {
    const fetchImpl = queuedFetch(new Response("busy", { status: 429 }), jsonResponse({ value: 7 }));
    await expect(geminiPost("p", {}, { apiKey: "k", fetchImpl, sleep: noSleep })).resolves.toEqual({ value: 7 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("urinishlar tugasa 429 → UPSTREAM_BUSY", async () => {
    const fetchImpl = queuedFetch(new Response("", { status: 429 }), new Response("", { status: 429 }));
    await expect(geminiPost("p", {}, { apiKey: "k", fetchImpl, sleep: noSleep, maxRetries: 1 })).rejects.toMatchObject({
      code: "UPSTREAM_BUSY",
      status: 503,
    });
  });

  it("urinishlar tugasa 503 (high demand) → UPSTREAM_BUSY", async () => {
    const fetchImpl = queuedFetch(new Response("", { status: 503 }), new Response("", { status: 503 }));
    await expect(geminiPost("p", {}, { apiKey: "k", fetchImpl, sleep: noSleep, maxRetries: 1 })).rejects.toMatchObject({
      code: "UPSTREAM_BUSY",
    });
  });

  it("400 xatoda qayta urinmaydi → UPSTREAM_ERROR", async () => {
    const fetchImpl = queuedFetch(new Response("bad request", { status: 400 }));
    await expect(geminiPost("p", {}, { apiKey: "k", fetchImpl, sleep: noSleep })).rejects.toMatchObject({
      code: "UPSTREAM_ERROR",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("tarmoq xatosida qayta urinadi, oxirida UPSTREAM_ERROR", async () => {
    const fetchImpl = queuedFetch(new Error("ECONNRESET"), new Error("ECONNRESET"));
    await expect(geminiPost("p", {}, { apiKey: "k", fetchImpl, sleep: noSleep, maxRetries: 1 })).rejects.toMatchObject({
      code: "UPSTREAM_ERROR",
    });
  });

  it("backoff eksponensial o'sadi", () => {
    expect([0, 1, 2].map((a) => backoffDelay(a, 500))).toEqual([500, 1000, 2000]);
  });
});

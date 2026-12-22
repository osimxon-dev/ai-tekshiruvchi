import { describe, expect, it, vi } from "vitest";
import { makeDocument, USER } from "../test/fakes";
import { createBotServices, type BotServiceDeps } from "./botServices";

function deps(): BotServiceDeps {
  return {
    users: { ensureTelegramUser: vi.fn(async () => USER), getById: vi.fn(async () => USER) },
    indexing: { indexDocument: vi.fn(async () => makeDocument({ status: "ready", chunkCount: 3 })) },
    documents: { list: vi.fn(async () => []), remove: vi.fn(async () => undefined), failStale: vi.fn(async () => undefined), getText: vi.fn(async () => ({ name: "a", text: "b", truncated: false })) },
    assistant: {
      ask: vi.fn(async () => ({ found: false, answer: "x", sources: [] })),
      askAboutImage: vi.fn(async () => ({ found: false, answer: "x", sources: [] })),
      summarize: vi.fn(async () => ({ found: false, answer: "x", sources: [] })),
      transcribe: vi.fn(async () => "x"),
    },
    selection: { getSelected: vi.fn(async () => null), select: vi.fn(async () => undefined) },
    history: { recordExchange: vi.fn(async () => undefined), recent: vi.fn(async () => []), clear: vi.fn(async () => undefined) },
    connect: { createCode: vi.fn(async () => ({ code: "123456", expiresAt: new Date(0) })), redeemCode: vi.fn(async () => USER.id) },
  };
}

describe("createBotServices", () => {
  it("foydalanuvchining faqat ichki ID sini beradi", async () => {
    expect(await createBotServices(deps()).ensureUser(42)).toEqual({ id: USER.id, unlimited: false });
  });

  it("indekslash natijasini storage yo'lisiz DTO ga aylantiradi", async () => {
    const doc = await createBotServices(deps()).indexDocument(USER.id, { name: "a.pdf", mimeType: "", bytes: new Uint8Array() });
    expect(doc).toMatchObject({ status: "ready", chunkCount: 3 });
    expect(doc).not.toHaveProperty("storagePath");
  });

  it("savolni documentIds bilan yordamchiga uzatadi", async () => {
    const d = deps();
    await createBotServices(d).ask(USER.id, "Savol?", ["doc-1"]);
    expect(d.assistant.ask).toHaveBeenCalledWith({ userId: USER.id, question: "Savol?", documentIds: ["doc-1"] });
  });
});

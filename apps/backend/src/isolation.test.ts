import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { signAuthToken } from "./lib/authToken";
import { silentLogger } from "./lib/logger";
import { createRateLimiter } from "./middleware";
import type { ChunkRepository, DocumentRepository, StorageRepository } from "./repositories";
import { createAnswerService, createDocumentService, createIndexingService, createSearchService } from "./services";
import { fakeChat, fakeEmbeddings } from "./test/fakes";
import type { DocumentRecord, NewChunk, User } from "./types";

const SECRET = "isolation-test-secret-123456";
const USER_A: User = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", telegramId: 101, unlimited: false, createdAt: "2026-12-14T00:00:00.000Z" };
const USER_B: User = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", telegramId: 202, unlimited: false, createdAt: "2026-12-14T00:00:00.000Z" };

function setupIsolationApp() {
  const docs = new Map<string, DocumentRecord>();
  const chunks: Array<NewChunk & { id: string }> = [];
  let seq = 0;

  const docRepo: DocumentRepository = {
    create: async (d) => {
      const id = `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
      const rec: DocumentRecord = {
        id,
        userId: d.userId,
        name: d.name,
        mimeType: d.mimeType,
        storagePath: d.storagePath,
        pageCount: d.pageCount,
        chunkCount: 0,
        status: "processing",
        error: null,
        createdAt: "2026-12-14T00:00:00.000Z",
      };
      docs.set(id, rec);
      return rec;
    },
    markReady: async (id, chunkCount) => {
      const rec = { ...docs.get(id)!, status: "ready" as const, chunkCount };
      docs.set(id, rec);
      return rec;
    },
    markFailed: async () => undefined,
    failStale: async () => 0,
    listByUser: async (userId) => [...docs.values()].filter((d) => d.userId === userId),
    findForUser: async (userId, id) => {
      const d = docs.get(id);
      return d && d.userId === userId ? d : null;
    },
    delete: async (userId, id) => {
      const d = docs.get(id);
      if (d && d.userId === userId) docs.delete(id);
    },
  };

  const chunkRepo: ChunkRepository = {
    insertMany: async (rows) => {
      for (const r of rows) chunks.push({ ...r, id: `c-${chunks.length + 1}` });
    },
    listContents: async (userId, documentId) =>
      chunks.filter((c) => c.userId === userId && c.documentId === documentId).map((c) => c.content),
    match: async ({ userId, documentIds }) =>
      chunks
        .filter((c) => c.userId === userId && (!documentIds || documentIds.includes(c.documentId)))
        .map((c) => ({
          id: c.id,
          documentId: c.documentId,
          documentName: docs.get(c.documentId)?.name ?? "doc",
          chunkIndex: c.index,
          page: c.page,
          content: c.content,
          similarity: 0.9,
        })),
  };

  const storage: StorageRepository = { upload: vi.fn(async () => undefined), remove: vi.fn(async () => undefined) };
  const embeddings = fakeEmbeddings();
  const chat = fakeChat({ found: true, answer: "Maxfiy javob", sourceNumbers: [1] });
  const search = createSearchService({ chunks: chunkRepo, embeddings, defaultLimit: 5 });

  const app = createApp({
    logger: silentLogger,
    authTokenSecret: SECRET,
    maxUploadBytes: 1024 * 1024,
    exposeErrorDetails: false,
    rateLimiter: createRateLimiter({ windowMs: 60_000, max: 100 }),
    services: {
      users: {
        ensureTelegramUser: vi.fn(async () => USER_A),
        getById: async (id) => (id === USER_A.id ? USER_A : USER_B),
      },
      indexing: createIndexingService({
        documents: docRepo,
        chunks: chunkRepo,
        storage,
        embeddings,
        logger: silentLogger,
        chunkOptions: { chunkSizeTokens: 500, overlapTokens: 50 },
      }),
      documents: createDocumentService({ documents: docRepo, chunks: chunkRepo, storage, logger: silentLogger }),
      answers: createAnswerService({ search, chat, logger: silentLogger, minSimilarity: 0.6 }),
      connect: { createCode: vi.fn(), redeemCode: vi.fn(async () => null) },
    },
  });

  return { app, tokenA: signAuthToken(USER_A.id, SECRET), tokenB: signAuthToken(USER_B.id, SECRET) };
}

describe("user isolation (/api/*)", () => {
  it("foydalanuvchi B, foydalanuvchi A ning hujjatini ko'ra olmaydi, o'chira olmaydi (404) va chatda ishlata olmaydi", async () => {
    const { app, tokenA, tokenB } = setupIsolationApp();

    const form = new FormData();
    form.append("file", new File(["A ning maxfiy shartnomasi"], "a-secret.txt", { type: "text/plain" }));
    const uploadRes = await app.request("/api/documents", {
      method: "POST",
      headers: { authorization: `Bearer ${tokenA}` },
      body: form,
    });
    expect(uploadRes.status).toBe(201);
    const docA = (await uploadRes.json()) as { id: string };

    // 1. B ning ro'yxati bo'sh (A ning hujjati ko'rinmaydi), hatto x-telegram-id yuborilsa ham
    const listB = await app.request("/api/documents", {
      headers: { authorization: `Bearer ${tokenB}`, "x-telegram-id": String(USER_A.telegramId) },
    });
    expect(listB.status).toBe(200);
    expect(await listB.json()).toEqual({ documents: [] });

    // 2. B, A ning hujjatini o'chirishga urinsa -> 404, A da hujjat saqlanib qoladi
    const delB = await app.request(`/api/documents/${docA.id}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(delB.status).toBe(404);

    const listA = await app.request("/api/documents", { headers: { authorization: `Bearer ${tokenA}` } });
    expect(((await listA.json()) as { documents: unknown[] }).documents).toHaveLength(1);

    // 3. B, A ning documentIds ini berib chatga murojaat qilsa -> topilmaydi (found: false)
    const chatB = await app.request("/api/chat", {
      method: "POST",
      headers: { authorization: `Bearer ${tokenB}`, "content-type": "application/json" },
      body: JSON.stringify({ question: "Maxfiy shartnomada nima bor?", documentIds: [docA.id] }),
    });
    expect(chatB.status).toBe(200);
    expect(await chatB.json()).toMatchObject({ found: false, sources: [] });
  });
});

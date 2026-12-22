import { vi } from "vitest";
import type { ChunkRepository, DocumentRepository, StorageRepository, UserRepository } from "../repositories";
import type { EmbeddingClient } from "../lib/gemini/embedding";
import type { ChatClient } from "../lib/gemini/chat";
import type { DocumentRecord, MatchedChunk, User } from "../types";

export const USER: User = { id: "11111111-1111-4111-8111-111111111111", telegramId: 42, unlimited: false, createdAt: "2026-12-12T00:00:00.000Z" };
export const DOC_ID = "22222222-2222-4222-8222-222222222222";

export function makeDocument(overrides: Partial<DocumentRecord> = {}): DocumentRecord {
  return {
    id: DOC_ID,
    userId: USER.id,
    name: "qoidalar.pdf",
    mimeType: "application/pdf",
    storagePath: `${USER.id}/x.pdf`,
    pageCount: 3,
    chunkCount: 0,
    status: "processing",
    error: null,
    createdAt: "2026-12-12T00:00:00.000Z",
    ...overrides,
  };
}

export function makeChunk(overrides: Partial<MatchedChunk> = {}): MatchedChunk {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    documentId: DOC_ID,
    documentName: "qoidalar.pdf",
    chunkIndex: 0,
    page: 2,
    content: "Har bir xodimga yiliga 21 kalendar kunlik ta'til beriladi.",
    similarity: 0.82,
    ...overrides,
  };
}

export function fakeUserRepo(): UserRepository {
  return {
    upsertByTelegramId: vi.fn(async (telegramId: number) => ({ ...USER, telegramId })),
    findById: vi.fn(async (id: string) => (id === USER.id ? USER : null)),
    getSelectedDocumentId: vi.fn(async () => null as string | null),
    setSelectedDocumentId: vi.fn(async () => undefined),
  };
}

export function fakeDocumentRepo(): DocumentRepository {
  return {
    create: vi.fn(async (d) => makeDocument({ ...d })),
    markReady: vi.fn(async (_id, chunkCount) => makeDocument({ status: "ready", chunkCount })),
    markFailed: vi.fn(async () => undefined),
    failStale: vi.fn(async () => 0),
    listByUser: vi.fn(async () => [makeDocument({ status: "ready" })]),
    findForUser: vi.fn(async () => makeDocument()),
    delete: vi.fn(async () => undefined),
  };
}

export function fakeChunkRepo(matches: MatchedChunk[] = []): ChunkRepository {
  return { insertMany: vi.fn(async () => undefined), match: vi.fn(async () => matches), listContents: vi.fn(async () => matches.map((m) => m.content)) };
}

export function fakeStorage(): StorageRepository {
  return { upload: vi.fn(async () => undefined), remove: vi.fn(async () => undefined) };
}

export function fakeEmbeddings(dim = 4): EmbeddingClient {
  return {
    embedDocuments: vi.fn(async (items) => items.map(() => Array(dim).fill(0.5))),
    embedQuery: vi.fn(async () => Array(dim).fill(0.5)),
  };
}

export function fakeChat(response: unknown, text = ""): ChatClient {
  return { generateJson: vi.fn(async () => response), generateText: vi.fn(async () => text) };
}

/** fetch o'rnini bosuvchi: navbatdagi javoblarni ketma-ket qaytaradi. */
export function queuedFetch(...responses: (Response | Error)[]) {
  const fn = vi.fn(async (_input: string | URL | Request, _init?: RequestInit): Promise<Response> => {
    const next = responses.shift();
    if (!next) throw new Error("kutilmagan fetch chaqiruvi");
    if (next instanceof Error) throw next;
    return next;
  });
  return fn as unknown as typeof fetch & typeof fn;
}

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

import { describe, expect, it } from "vitest";
import { jsonResponse, queuedFetch } from "../../test/fakes";
import {
  createGeminiEmbeddingClient,
  formatDocumentForEmbedding,
  formatQueryForEmbedding,
  toBatches,
} from "./embedding";

const vec = (dim: number, v = 0.1) => ({ values: Array(dim).fill(v) });
const baseOpts = { apiKey: "k", model: "gemini-embedding-2", dimensions: 3, sleep: async () => undefined };

function requestBody(fetchImpl: ReturnType<typeof queuedFetch>, call = 0) {
  const init = fetchImpl.mock.calls[call]![1] as RequestInit;
  return JSON.parse(init.body as string) as { requests: { content: { parts: { text: string }[] }; outputDimensionality: number }[] };
}

describe("prefikslar (gemini-embedding-2 da task_type yo'q)", () => {
  it("hujjat va savol uchun to'g'ri prefiks", () => {
    expect(formatDocumentForEmbedding("qoidalar.pdf", "matn")).toBe("title: qoidalar.pdf | text: matn");
    expect(formatDocumentForEmbedding("  ", "matn")).toBe("title: none | text: matn");
    expect(formatQueryForEmbedding("savol")).toBe("task: search result | query: savol");
  });
});

describe("toBatches", () => {
  it("ro'yxatni teng bo'laklarga ajratadi", () => {
    expect(toBatches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(toBatches([], 2)).toEqual([]);
  });
});

describe("createGeminiEmbeddingClient", () => {
  it("N ta bo'lak → N ta vektor, har biri alohida request (birlashtirilmaydi)", async () => {
    const fetchImpl = queuedFetch(jsonResponse({ embeddings: [vec(3, 1), vec(3, 2), vec(3, 3)] }));
    const client = createGeminiEmbeddingClient({ ...baseOpts, fetchImpl });
    const vectors = await client.embedDocuments([
      { title: "a", text: "x" },
      { title: "a", text: "y" },
      { title: "a", text: "z" },
    ]);
    expect(vectors).toEqual([[1, 1, 1], [2, 2, 2], [3, 3, 3]]);
    const body = requestBody(fetchImpl);
    expect(body.requests).toHaveLength(3);
    expect(body.requests[1]!.content.parts).toEqual([{ text: "title: a | text: y" }]);
    expect(body.requests[0]!.outputDimensionality).toBe(3);
    expect(String(fetchImpl.mock.calls[0]![0])).toContain("gemini-embedding-2:batchEmbedContents");
  });

  it("batchSize bo'yicha bir nechta so'rovga bo'ladi va tartibni saqlaydi", async () => {
    const fetchImpl = queuedFetch(
      jsonResponse({ embeddings: [vec(3, 1), vec(3, 2)] }),
      jsonResponse({ embeddings: [vec(3, 3)] }),
    );
    const client = createGeminiEmbeddingClient({ ...baseOpts, fetchImpl, batchSize: 2 });
    const vectors = await client.embedDocuments(["a", "b", "c"].map((text) => ({ title: "t", text })));
    expect(vectors.map((v) => v[0])).toEqual([1, 2, 3]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("vektorlar soni mos kelmasa xato beradi", async () => {
    const fetchImpl = queuedFetch(jsonResponse({ embeddings: [vec(3)] }));
    const client = createGeminiEmbeddingClient({ ...baseOpts, fetchImpl });
    await expect(client.embedDocuments([{ title: "", text: "a" }, { title: "", text: "b" }])).rejects.toMatchObject({
      code: "UPSTREAM_ERROR",
    });
  });

  it("o'lcham mos kelmasa xato beradi", async () => {
    const fetchImpl = queuedFetch(jsonResponse({ embeddings: [vec(5)] }));
    const client = createGeminiEmbeddingClient({ ...baseOpts, fetchImpl });
    await expect(client.embedQuery("savol")).rejects.toThrow(/o'lcham/);
  });

  it("savol uchun query prefiksi bilan bitta vektor qaytaradi", async () => {
    const fetchImpl = queuedFetch(jsonResponse({ embeddings: [vec(3, 0.7)] }));
    const client = createGeminiEmbeddingClient({ ...baseOpts, fetchImpl });
    expect(await client.embedQuery("ta'til")).toEqual([0.7, 0.7, 0.7]);
    expect(requestBody(fetchImpl).requests[0]!.content.parts[0]!.text).toBe("task: search result | query: ta'til");
  });
});

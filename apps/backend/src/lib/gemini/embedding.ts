import { AppError } from "../errors";
import { geminiPost, type GeminiHttpOptions } from "./http";

export interface EmbeddingClient {
  /** Har bir hujjat bo'lagi uchun alohida vektor (N kirish → N vektor). */
  embedDocuments(items: { title: string; text: string }[]): Promise<number[][]>;
  embedQuery(query: string): Promise<number[]>;
}

export interface GeminiEmbeddingOptions extends GeminiHttpOptions {
  model: string;
  dimensions: number;
  batchSize?: number;
}

/**
 * gemini-embedding-2 da task_type maydoni yo'q — vazifa matn prefiksi orqali beriladi.
 * https://ai.google.dev/gemini-api/docs/embeddings
 */
export function formatDocumentForEmbedding(title: string, text: string): string {
  return `title: ${title.trim() || "none"} | text: ${text}`;
}

export function formatQueryForEmbedding(query: string): string {
  return `task: search result | query: ${query}`;
}

interface BatchEmbedResponse {
  embeddings?: { values?: number[] }[];
}

/** Ro'yxatni teng bo'laklarga ajratadi. */
export function toBatches<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * batchEmbedContents ishlatiladi: embedContent ga bir nechta part berilsa,
 * embedding-2 ularni BITTA vektorga birlashtirib yuboradi — bu qidiruvni jimgina buzadi.
 */
async function embedBatch(texts: string[], opts: GeminiEmbeddingOptions): Promise<number[][]> {
  const model = `models/${opts.model}`;
  const res = await geminiPost<BatchEmbedResponse>(
    `${model}:batchEmbedContents`,
    {
      requests: texts.map((text) => ({
        model,
        content: { parts: [{ text }] },
        outputDimensionality: opts.dimensions,
      })),
    },
    opts,
  );
  const vectors = (res.embeddings ?? []).map((e) => e.values ?? []);
  if (vectors.length !== texts.length) {
    throw new AppError("UPSTREAM_ERROR", "Embedding soni kirish matnlari soniga mos kelmadi.", {
      expected: texts.length,
      received: vectors.length,
    });
  }
  for (const v of vectors) {
    if (v.length !== opts.dimensions) {
      throw new AppError("UPSTREAM_ERROR", "Embedding o'lchami kutilganidan farq qiladi.", {
        expected: opts.dimensions,
        received: v.length,
      });
    }
  }
  return vectors;
}

export function createGeminiEmbeddingClient(opts: GeminiEmbeddingOptions): EmbeddingClient {
  const batchSize = opts.batchSize ?? 50;
  return {
    async embedDocuments(items) {
      const texts = items.map((i) => formatDocumentForEmbedding(i.title, i.text));
      const result: number[][] = [];
      for (const batch of toBatches(texts, batchSize)) {
        result.push(...(await embedBatch(batch, opts)));
      }
      return result;
    },
    async embedQuery(query) {
      const [vector] = await embedBatch([formatQueryForEmbedding(query)], opts);
      return vector!;
    },
  };
}

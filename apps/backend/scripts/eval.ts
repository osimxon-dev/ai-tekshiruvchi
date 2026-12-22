/**
 * eval/dataset.json dagi savollarni haqiqiy Gemini bilan tekshiradi (bazaga tegmaydi: vektorlar xotirada).
 * To'g'ri deb hisoblanadi: topildi/topilmadi holati mos va manbalar ichida kutilgan sahifa bor.
 *
 *   pnpm --filter @hujjat/backend eval
 */
import { readFileSync } from "node:fs";
import { loadEnv } from "../src/config/env";
import { chunkPages } from "../src/lib/chunking";
import { extractPages } from "../src/lib/extract";
import { createGeminiChatClient } from "../src/lib/gemini/chat";
import { createGeminiEmbeddingClient } from "../src/lib/gemini/embedding";
import { silentLogger } from "../src/lib/logger";
import type { ChunkRepository } from "../src/repositories";
import { createAnswerService, createSearchService } from "../src/services";
import { embedChunks } from "../src/services/indexingService";

interface Case {
  id: number;
  question: string;
  page: number | null;
  answerable: boolean;
}

const CONCURRENCY = 4;
/** Bepul kalit daqiqasiga ~15 chat so'rovi beradi: 429 da 2, 4, 8, 16, 32 s kutib qayta uriniladi. */
const PATIENT = { maxRetries: 5, baseDelayMs: 2_000 };
const SAMPLE = "mehnat-qoidalari.pdf";
const read = (path: string) => readFileSync(new URL(path, import.meta.url));

async function main() {
  const env = loadEnv();
  const cases = JSON.parse(read("../eval/dataset.json").toString()) as Case[];
  const gemini = { apiKey: env.GEMINI_API_KEY, timeoutMs: 20_000, ...PATIENT };
  const embeddings = createGeminiEmbeddingClient({ ...gemini, model: env.GEMINI_EMBEDDING_MODEL, dimensions: env.EMBEDDING_DIMENSIONS });

  const pages = await extractPages("pdf", read(`../../../docs/samples/${SAMPLE}`));
  const chunks = chunkPages(pages, { chunkSizeTokens: env.CHUNK_SIZE_TOKENS, overlapTokens: env.CHUNK_OVERLAP_TOKENS });
  const vectors = await embedChunks(embeddings, SAMPLE, chunks);
  // Vektorlar normallashtirilgan, shuning uchun skalyar ko'paytma = kosinus o'xshashlik.
  const dot = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0);
  const repo: Pick<ChunkRepository, "match"> = {
    match: async ({ embedding, limit }) =>
      chunks
        .map((c, i) => ({
          id: String(i),
          documentId: "sample",
          documentName: SAMPLE,
          chunkIndex: c.index,
          page: c.page,
          content: c.content,
          similarity: dot(embedding, vectors[i]!),
        }))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, limit),
  };
  const answers = createAnswerService({
    search: createSearchService({ chunks: repo as ChunkRepository, embeddings, defaultLimit: env.SEARCH_TOP_K }),
    chat: createGeminiChatClient({ ...gemini, model: env.GEMINI_CHAT_MODEL, temperature: env.GEMINI_TEMPERATURE }),
    logger: silentLogger,
    minSimilarity: env.MIN_SIMILARITY,
  });

  let passed = 0;
  const check = async (c: Case) => {
    try {
      const res = await answers.ask({ userId: "eval", question: c.question });
      const ok = res.found === c.answerable && (!c.answerable || res.sources.some((s) => s.page === c.page));
      if (ok) passed++;
      else console.log(`✗ ${c.id}. ${c.question}\n    ${res.answer} [${res.sources.map((s) => s.page).join(", ")}], kutilgan: ${c.answerable ? `${c.page}-sahifa` : "topilmadi"}`);
    } catch (err) {
      console.log(`✗ ${c.id}. ${c.question}\n    xato: ${err instanceof Error ? err.message : err}`);
    }
  };
  const started = Date.now();
  const queue = [...cases];
  const worker = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) await check(c);
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  console.log(`${passed}/${cases.length} to'g'ri, ${Math.round((Date.now() - started) / 1000)} s, model: ${env.GEMINI_CHAT_MODEL}`);
  if (passed < cases.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

import type { AppDeps } from "./app";
import type { Env } from "./config/env";
import { createGeminiChatClient } from "./lib/gemini/chat";
import { createGeminiEmbeddingClient } from "./lib/gemini/embedding";
import { createLogger, type Logger } from "./lib/logger";
import { createRateLimiter } from "./middleware";
import {
  createChunkRepository,
  createDocumentRepository,
  createStorageRepository,
  createSupabase,
  createUserRepository,
} from "./repositories";
import {
  createAnswerService,
  createDocumentService,
  createIndexingService,
  createSearchService,
  createUserService,
} from "./services";

/** Haqiqiy bog'liqliklarni (Supabase, Gemini) env asosida yig'adi. */
export function buildContainer(env: Env, logger: Logger = createLogger(env.LOG_LEVEL)): AppDeps {
  const db = createSupabase(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const users = createUserRepository(db);
  const documents = createDocumentRepository(db);
  const chunks = createChunkRepository(db);
  const storage = createStorageRepository(db, env.SUPABASE_STORAGE_BUCKET);

  const embeddings = createGeminiEmbeddingClient({
    apiKey: env.GEMINI_API_KEY,
    model: env.GEMINI_EMBEDDING_MODEL,
    dimensions: env.EMBEDDING_DIMENSIONS,
  });
  const chat = createGeminiChatClient({
    apiKey: env.GEMINI_API_KEY,
    model: env.GEMINI_CHAT_MODEL,
    temperature: env.GEMINI_TEMPERATURE,
  });

  const search = createSearchService({ chunks, embeddings, defaultLimit: env.SEARCH_TOP_K });
  return {
    logger,
    internalApiKey: env.INTERNAL_API_KEY,
    maxUploadBytes: env.MAX_UPLOAD_MB * 1024 * 1024,
    exposeErrorDetails: env.NODE_ENV !== "production",
    rateLimiter: createRateLimiter({ windowMs: env.RATE_LIMIT_WINDOW_MS, max: env.RATE_LIMIT_MAX }),
    services: {
      users: createUserService(users),
      indexing: createIndexingService({
        documents,
        chunks,
        storage,
        embeddings,
        logger,
        chunkOptions: { chunkSizeTokens: env.CHUNK_SIZE_TOKENS, overlapTokens: env.CHUNK_OVERLAP_TOKENS },
      }),
      documents: createDocumentService({ documents, storage, logger }),
      answers: createAnswerService({ search, chat, logger, minSimilarity: env.MIN_SIMILARITY }),
    },
  };
}

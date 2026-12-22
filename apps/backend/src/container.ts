import { BOT_COMMANDS, createBot, createThrottle, createWebhookProcessor } from "@hujjat/bot";
import type { AppDeps } from "./app";
import type { Env } from "./config/env";
import { createGeminiChatClient } from "./lib/gemini/chat";
import { createGeminiEmbeddingClient } from "./lib/gemini/embedding";
import { createLogger, type Logger } from "./lib/logger";
import { createRateLimiter } from "./middleware";
import {
  createChatHistoryRepository,
  createChunkRepository,
  createConnectCodeRepository,
  createDocumentRepository,
  createStorageRepository,
  createSupabase,
  createUserRepository,
} from "./repositories";
import {
  createAnswerService,
  createAssistantService,
  createConnectService,
  createDocumentService,
  createHistoryService,
  createIndexingService,
  createOcrService,
  createSearchService,
  createSelectionService,
  createUserService,
} from "./services";
import { createBotServices } from "./telegram/botServices";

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
    fallbackModels: env.GEMINI_FALLBACK_MODELS,
    temperature: env.GEMINI_TEMPERATURE,
    // Zaxira bor: bitta band modelda uzoq kutmasdan keyingisiga o'tiladi.
    maxRetries: 1,
    timeoutMs: 30_000,
    logger,
  });

  const search = createSearchService({ chunks, embeddings, defaultLimit: env.SEARCH_TOP_K });
  const maxUploadBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
  const connectSecret = env.CONNECT_CODE_SECRET ?? env.INTERNAL_API_KEY;
  const authTokenSecret = env.AUTH_TOKEN_SECRET ?? connectSecret;
  const connect = createConnectService({ codes: createConnectCodeRepository(db), hashSecret: connectSecret });
  const services = {
    users: createUserService(users),
    indexing: createIndexingService({
      documents,
      chunks,
      storage,
      embeddings,
      ocr: createOcrService(chat),
      logger,
      chunkOptions: { chunkSizeTokens: env.CHUNK_SIZE_TOKENS, overlapTokens: env.CHUNK_OVERLAP_TOKENS },
      maxUploadBytes,
    }),
    documents: createDocumentService({ documents, chunks, storage, logger }),
    answers: createAnswerService({ search, chat, logger, minSimilarity: env.MIN_SIMILARITY }),
    connect,
  };

  const history = createHistoryService(createChatHistoryRepository(db));

  return {
    logger,
    authTokenSecret,
    maxUploadBytes,
    exposeErrorDetails: env.NODE_ENV !== "production",
    rateLimiter: createRateLimiter({ windowMs: env.RATE_LIMIT_WINDOW_MS, max: env.RATE_LIMIT_MAX }),
    services,
    telegram: buildTelegram(env, logger, maxUploadBytes, {
      ...services,
      assistant: createAssistantService({ answers: services.answers, chat, history, documents: services.documents }),
      selection: createSelectionService({ users, documents }),
      history,
    }),
  };
}

/** Bot faqat token va secret berilganda yoqiladi. */
function buildTelegram(
  env: Env,
  logger: Logger,
  maxFileBytes: number,
  deps: Parameters<typeof createBotServices>[0],
): AppDeps["telegram"] {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) return undefined;
  const bot = createBot({
    token: env.TELEGRAM_BOT_TOKEN,
    services: createBotServices(deps),
    logger,
    maxFileBytes,
    throttle: createThrottle({ windowMs: 60_000, max: env.BOT_RATE_LIMIT_MAX }),
  });
  // Menyu har deploy'da kod bilan bir xil bo'lsin; muvaffaqiyatsiz bo'lsa bot baribir ishlaydi.
  void bot.api.setMyCommands(BOT_COMMANDS).catch((err: unknown) => {
    logger.warn("bot: setMyCommands failed", { name: err instanceof Error ? err.name : typeof err });
  });
  return { secret: env.TELEGRAM_WEBHOOK_SECRET, processor: createWebhookProcessor(bot, logger) };
}

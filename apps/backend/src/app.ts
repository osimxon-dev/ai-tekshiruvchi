import type { WebhookProcessor } from "@hujjat/bot";
import { Hono } from "hono";
import { TELEGRAM_WEBHOOK_PATH } from "./config/env";
import {
  auth,
  connectLimit,
  createConnectLimits,
  errorHandler,
  notFoundHandler,
  rateLimit,
  requestLogger,
  type ConnectLimits,
  type RateLimiter,
} from "./middleware";
import { authRoutes, chatRoutes, documentRoutes, healthRoutes, telegramRoutes } from "./routes";
import type { AnswerService, ConnectService, DocumentService, IndexingService, UserService } from "./services";
import type { Logger } from "./lib/logger";
import type { AppEnv } from "./types";

export interface AppDeps {
  logger: Logger;
  authTokenSecret: string;
  maxUploadBytes: number;
  exposeErrorDetails: boolean;
  rateLimiter: RateLimiter;
  /** POST /api/auth/connect uchun; berilmasa createConnectLimits(). */
  connectLimits?: ConnectLimits;
  services: {
    users: UserService;
    indexing: IndexingService;
    documents: DocumentService;
    answers: AnswerService;
    connect: ConnectService;
  };
  /** Bot sozlangan bo'lsa (TELEGRAM_BOT_TOKEN + TELEGRAM_WEBHOOK_SECRET) — webhook ulanadi. */
  telegram?: { secret: string; processor: WebhookProcessor };
}

/** Ilovani yig'adi. Bog'liqliklar tashqaridan beriladi — testlarda soxta (fake) servislar ishlatiladi. */
export function createApp(deps: AppDeps) {
  const app = new Hono<AppEnv>();
  app.use("*", requestLogger(deps.logger));
  app.onError(errorHandler(deps.logger, deps.exposeErrorDetails));
  app.notFound(notFoundHandler);

  app.route("/health", healthRoutes());

  // /api/* dan tashqarida: webhook secret bilan himoyalanadi
  if (deps.telegram) {
    app.route(
      TELEGRAM_WEBHOOK_PATH,
      telegramRoutes({ secret: deps.telegram.secret, processor: deps.telegram.processor, logger: deps.logger }),
    );
  }

  app.use("/api/auth/*", connectLimit(deps.connectLimits ?? createConnectLimits()));
  app.route("/api/auth", authRoutes({ connect: deps.services.connect, tokenSecret: deps.authTokenSecret }));

  // Avval auth, keyin limit: limit foydalanuvchi bo'yicha ishlaydi va `unlimited` hisobga olinadi.
  // "/x/*" shabloni "/x" ni ham qamraydi, shuning uchun bitta ro'yxatga olish yetarli.
  const requireAuth = auth(deps.authTokenSecret, deps.services.users);
  const userLimit = rateLimit(deps.rateLimiter);
  app.use("/api/documents/*", requireAuth, userLimit);
  app.use("/api/chat/*", requireAuth, userLimit);

  app.route(
    "/api/documents",
    documentRoutes({
      indexing: deps.services.indexing,
      documents: deps.services.documents,
      maxUploadBytes: deps.maxUploadBytes,
    }),
  );
  app.route("/api/chat", chatRoutes(deps.services.answers));
  return app;
}

export type App = ReturnType<typeof createApp>;

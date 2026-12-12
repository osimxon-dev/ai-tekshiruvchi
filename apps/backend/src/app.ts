import { Hono } from "hono";
import { auth, errorHandler, notFoundHandler, rateLimit, requestLogger, type RateLimiter } from "./middleware";
import { chatRoutes, documentRoutes, healthRoutes } from "./routes";
import type { AnswerService, DocumentService, IndexingService, UserService } from "./services";
import type { Logger } from "./lib/logger";
import type { AppEnv } from "./types";

export interface AppDeps {
  logger: Logger;
  internalApiKey: string;
  maxUploadBytes: number;
  exposeErrorDetails: boolean;
  rateLimiter: RateLimiter;
  services: {
    users: UserService;
    indexing: IndexingService;
    documents: DocumentService;
    answers: AnswerService;
  };
}

/** Ilovani yig'adi. Bog'liqliklar tashqaridan beriladi — testlarda soxta (fake) servislar ishlatiladi. */
export function createApp(deps: AppDeps) {
  const app = new Hono<AppEnv>();
  app.use("*", requestLogger(deps.logger));
  app.onError(errorHandler(deps.logger, deps.exposeErrorDetails));
  app.notFound(notFoundHandler);

  app.route("/health", healthRoutes());

  app.use("/api/*", auth(deps.internalApiKey, deps.services.users), rateLimit(deps.rateLimiter));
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

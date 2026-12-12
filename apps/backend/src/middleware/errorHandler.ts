import type { ApiError } from "@hujjat/shared";
import type { Context, ErrorHandler, NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";
import { isAppError } from "../lib/errors";
import type { Logger } from "../lib/logger";
import type { AppEnv } from "../types";

function body(code: string, message: string, details?: unknown): ApiError {
  return { error: { code, message, ...(details !== undefined ? { details } : {}) } };
}

/** Barcha xatolarni bir xil JSON formatga keltiradi; ichki tafsilotlar faqat logga yoziladi. */
export function errorHandler(logger: Logger, exposeDetails: boolean): ErrorHandler<AppEnv> {
  return (err, c: Context<AppEnv>) => {
    const requestId = c.get("requestId");
    if (isAppError(err)) {
      const level = err.status >= 500 ? "error" : "warn";
      logger[level]("app error", { requestId, code: err.code, message: err.message, details: err.details });
      const showDetails = err.code === "VALIDATION_ERROR" || exposeDetails;
      return c.json(body(err.code, err.message, showDetails ? err.details : undefined), err.status);
    }
    if (err instanceof ZodError) {
      return c.json(body("VALIDATION_ERROR", "So'rov ma'lumotlari noto'g'ri.", err.issues), 400);
    }
    if (err instanceof HTTPException) {
      return c.json(body("HTTP_ERROR", err.message || "So'rovda xatolik."), err.status);
    }
    logger.error("unhandled error", { requestId, error: err instanceof Error ? err.stack : String(err) });
    return c.json(body("INTERNAL_ERROR", "Serverda kutilmagan xatolik yuz berdi."), 500);
  };
}

export const notFoundHandler: NotFoundHandler<AppEnv> = (c) =>
  c.json(body("NOT_FOUND", `Bunday manzil yo'q: ${c.req.method} ${c.req.path}`), 404);

import { chatRequestSchema } from "@hujjat/shared";
import { Hono } from "hono";
import { AppError } from "../lib/errors";
import { readJson } from "../lib/http";
import type { AnswerService } from "../services";
import type { AppEnv } from "../types";

export function chatRoutes(answers: AnswerService) {
  return new Hono<AppEnv>().post("/", async (c) => {
    const parsed = chatRequestSchema.safeParse(await readJson(c.req.raw));
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "So'rov noto'g'ri.", parsed.error.issues);
    }
    const result = await answers.ask({ userId: c.get("user").id, ...parsed.data });
    return c.json(result);
  });
}

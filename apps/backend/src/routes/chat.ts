import { chatRequestSchema } from "@hujjat/shared";
import { Hono } from "hono";
import { AppError } from "../lib/errors";
import type { AnswerService } from "../services";
import type { AppEnv } from "../types";

async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError("VALIDATION_ERROR", "So'rov tanasi to'g'ri JSON bo'lishi kerak.");
  }
}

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

import { connectRequestSchema, type ConnectResponse } from "@hujjat/shared";
import { Hono } from "hono";
import { AUTH_TOKEN_TTL_SEC, signAuthToken } from "../lib/authToken";
import { AppError } from "../lib/errors";
import { readJson } from "../lib/http";
import type { ConnectService } from "../services";
import type { AppEnv } from "../types";

export interface AuthRouteDeps {
  connect: ConnectService;
  tokenSecret: string;
}

/** Desktop ilova uchun 6 xonali bir martalik kodni Bearer tokenga almashtiradi. */
export function authRoutes(deps: AuthRouteDeps) {
  return new Hono<AppEnv>().post("/connect", async (c) => {
    const parsed = connectRequestSchema.safeParse(await readJson(c.req.raw));
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "So'rov noto'g'ri.", parsed.error.issues);
    }
    const userId = await deps.connect.redeemCode(parsed.data.code);
    if (!userId) {
      throw new AppError("UNAUTHORIZED", "Kod noto'g'ri yoki muddati tugagan.");
    }
    const token = signAuthToken(userId, deps.tokenSecret);
    return c.json({ token, tokenType: "Bearer", expiresIn: AUTH_TOKEN_TTL_SEC } satisfies ConnectResponse);
  });
}

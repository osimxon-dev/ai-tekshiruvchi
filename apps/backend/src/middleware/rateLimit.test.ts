import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { silentLogger } from "../lib/logger";
import { toUser } from "../repositories/userRepository";
import { USER } from "../test/fakes";
import type { AppEnv } from "../types";
import { errorHandler } from "./errorHandler";
import { createRateLimiter, rateLimit } from "./rateLimit";

function appFor(unlimited: boolean) {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 1 });
  const hit = vi.spyOn(limiter, "hit");
  const app = new Hono<AppEnv>();
  app.onError(errorHandler(silentLogger, false));
  app.use("*", async (c, next) => {
    c.set("user", { ...USER, unlimited });
    await next();
  });
  app.use("*", rateLimit(limiter));
  app.get("/", (c) => c.text("ok"));
  return { app, hit };
}

const statuses = async (app: Hono<AppEnv>, n: number) => {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push((await app.request("/")).status);
  return out;
};

describe("rateLimit middleware", () => {
  it("oddiy foydalanuvchi limitdan oshsa 429", async () => {
    const { app, hit } = appFor(false);
    expect(await statuses(app, 3)).toEqual([200, 429, 429]);
    expect(hit).toHaveBeenCalledTimes(3);
  });

  it("unlimited foydalanuvchi limitdan o'tadi, hit() chaqirilmaydi", async () => {
    const { app, hit } = appFor(true);
    expect(await statuses(app, 3)).toEqual([200, 200, 200]);
    expect(hit).not.toHaveBeenCalled();
  });
});

describe("toUser", () => {
  const row = { id: "u", telegram_id: 1, created_at: "2026-12-12T00:00:00.000Z" };
  it("unlimited ustunini o'qiydi; ustun yo'q yoki null bo'lsa false", () => {
    expect(toUser({ ...row, unlimited: true }).unlimited).toBe(true);
    expect(toUser({ ...row, unlimited: false }).unlimited).toBe(false);
    expect(toUser({ ...row, unlimited: null }).unlimited).toBe(false);
    expect(toUser(row).unlimited).toBe(false);
  });
});

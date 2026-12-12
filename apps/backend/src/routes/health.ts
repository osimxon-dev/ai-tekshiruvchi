import { Hono } from "hono";
import type { AppEnv } from "../types";

/** UptimeRobot uchun: bazaga murojaat qilmaydi, tez javob beradi. */
export function healthRoutes(startedAt = Date.now()) {
  return new Hono<AppEnv>().get("/", (c) =>
    c.json({ status: "ok", uptimeSeconds: Math.round((Date.now() - startedAt) / 1000), time: new Date().toISOString() }),
  );
}

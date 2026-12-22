import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { loadEnv } from "./config/env";
import { buildContainer } from "./container";

function main() {
  let env;
  try {
    env = loadEnv();
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
  const deps = buildContainer(env);
  const app = createApp(deps);
  const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
    deps.logger.info("server started", { port: info.port, env: env.NODE_ENV, telegramBot: deps.telegram ? "on" : "off" });
  });

  // Oldingi jarayon o'ldirilgan bo'lsa, hujjat abadiy "processing" da qolardi.
  void deps.services.documents.failStale();
  setInterval(() => void deps.services.documents.failStale(), 10 * 60_000).unref();

  const shutdown = (signal: string) => {
    deps.logger.info("shutting down", { signal });
    // Webhook darhol 200 qaytaradi, shuning uchun bot ishi so'rovlar tugagandan keyin ham davom etadi.
    server.close(() => void (deps.telegram?.processor.idle() ?? Promise.resolve()).then(() => process.exit(0)));
    setTimeout(() => process.exit(1), 25_000).unref(); // Render 30 soniyadan keyin majburan to'xtatadi
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main();

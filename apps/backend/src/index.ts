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

  const shutdown = (signal: string) => {
    deps.logger.info("shutting down", { signal });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main();

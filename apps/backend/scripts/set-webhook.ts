/**
 * Telegram webhook'ni ro'yxatdan o'tkazadi va bot buyruqlarini o'rnatadi.
 * Tartib: deploy → Render'da env → migratsiya → shu skript (aks holda Telegram 404 oladi).
 *
 *   pnpm --filter @hujjat/backend set-webhook            # o'rnatish
 *   pnpm --filter @hujjat/backend set-webhook -- --info  # faqat holatni ko'rish
 *
 * Token va secret ekranga chiqarilmaydi.
 */
import { Api } from "grammy";
import { loadEnv, publicBaseUrl, TELEGRAM_WEBHOOK_PATH } from "../src/config/env";

const COMMANDS = [
  { command: "start", description: "Qo'llanma" },
  { command: "docs", description: "Hujjatlar: tanlash va o'chirish" },
  { command: "clear", description: "Suhbatni tozalash" },
  { command: "connect", description: "Desktop ilovani ulash kodi" },
  { command: "help", description: "Yordam" },
];

async function main() {
  const env = loadEnv();
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) {
    throw new Error("TELEGRAM_BOT_TOKEN va TELEGRAM_WEBHOOK_SECRET .env da bo'lishi kerak");
  }
  const api = new Api(env.TELEGRAM_BOT_TOKEN);
  const me = await api.getMe();
  console.log(`Bot: @${me.username}`);

  if (!process.argv.includes("--info")) {
    const base = publicBaseUrl(env);
    if (!base) throw new Error("PUBLIC_URL (masalan https://ai-tekshiruvchi.onrender.com) .env da yo'q");
    const url = `${base}${TELEGRAM_WEBHOOK_PATH}`;
    await api.setWebhook(url, {
      secret_token: env.TELEGRAM_WEBHOOK_SECRET,
      allowed_updates: ["message", "callback_query"],
      drop_pending_updates: true,
      max_connections: 10,
    });
    await api.setMyCommands(COMMANDS);
    console.log(`Webhook o'rnatildi: ${url}`);
  }

  const info = await api.getWebhookInfo();
  console.log({
    url: info.url,
    pending_update_count: info.pending_update_count,
    last_error_date: info.last_error_date ? new Date(info.last_error_date * 1000).toISOString() : null,
    last_error_message: info.last_error_message ?? null,
    allowed_updates: info.allowed_updates,
  });
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

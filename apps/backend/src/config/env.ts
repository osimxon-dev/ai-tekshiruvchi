import { z } from "zod";

const required = (name: string) => ({ error: `${name} kiritilmagan` });
const intFromEnv = (def: number) => z.coerce.number().int().positive().default(def);

/** Barcha sozlamalar shu yerda tekshiriladi — noto'g'ri .env bo'lsa server ishga tushmaydi. */
export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: intFromEnv(3000),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),

  SUPABASE_URL: z.url({ error: (i) => (i.input === undefined ? "SUPABASE_URL kiritilmagan" : "SUPABASE_URL to'g'ri URL bo'lishi kerak") }),
  SUPABASE_SERVICE_ROLE_KEY: z.string(required("SUPABASE_SERVICE_ROLE_KEY")).min(20, "SUPABASE_SERVICE_ROLE_KEY juda qisqa"),
  SUPABASE_STORAGE_BUCKET: z.string().min(1).default("documents"),

  GEMINI_API_KEY: z.string(required("GEMINI_API_KEY")).min(10, "GEMINI_API_KEY juda qisqa"),
  GEMINI_CHAT_MODEL: z.string().min(1).default("gemini-3.6-flash"),
  /** Asosiy model band bo'lsa, vergul bilan ajratilgan shu modellar sinaladi. Bo'sh qoldirilsa — zaxirasiz. */
  GEMINI_FALLBACK_MODELS: z
    .string()
    .default("gemini-3.5-flash-lite,gemini-3.1-flash-lite")
    .transform((v) => v.split(",").map((m) => m.trim()).filter(Boolean)),
  GEMINI_EMBEDDING_MODEL: z.string().min(1).default("gemini-embedding-2"),
  /** Migratsiyadagi vector(768) bilan bir xil bo'lishi shart. */
  EMBEDDING_DIMENSIONS: intFromEnv(768),
  GEMINI_TEMPERATURE: z.coerce.number().min(0).max(2).optional(),

  /** Ichki/admin ishlar uchun kalit. Yaratish: openssl rand -hex 32 */
  INTERNAL_API_KEY: z.string(required("INTERNAL_API_KEY")).min(16, "INTERNAL_API_KEY kamida 16 belgi bo'lishi kerak"),
  /** Desktop ulanish kodlari uchun HMAC kaliti (berilmasa INTERNAL_API_KEY ishlatiladi). */
  CONNECT_CODE_SECRET: z.string().min(16, "CONNECT_CODE_SECRET kamida 16 belgi bo'lishi kerak").optional(),
  /** Desktop Bearer tokenlarini imzolash kaliti (berilmasa CONNECT_CODE_SECRET/INTERNAL_API_KEY). */
  AUTH_TOKEN_SECRET: z.string().min(16, "AUTH_TOKEN_SECRET kamida 16 belgi bo'lishi kerak").optional(),

  CHUNK_SIZE_TOKENS: intFromEnv(500),
  CHUNK_OVERLAP_TOKENS: z.coerce.number().int().min(0).default(60),
  SEARCH_TOP_K: intFromEnv(5),
  /** Shundan past o'xshashlikdagi bo'laklar e'tiborga olinmaydi. Eval bosqichida sozlanadi. */
  MIN_SIMILARITY: z.coerce.number().min(-1).max(1).default(0.6),
  MAX_UPLOAD_MB: intFromEnv(20),

  RATE_LIMIT_WINDOW_MS: intFromEnv(60_000),
  RATE_LIMIT_MAX: intFromEnv(30),

  /** Telegram bot (ixtiyoriy): ikkalasi birga beriladi yoki ikkalasi ham bo'lmaydi. */
  TELEGRAM_BOT_TOKEN: z
    .string()
    .regex(/^\d+:[A-Za-z0-9_-]{30,}$/, "TELEGRAM_BOT_TOKEN formati noto'g'ri (BotFather bergan token)")
    .optional(),
  /** Telegram talabi: faqat A-Z a-z 0-9 _ -, 1–256 belgi. Yaratish: openssl rand -hex 32 */
  TELEGRAM_WEBHOOK_SECRET: z
    .string()
    .regex(/^[A-Za-z0-9_-]{16,256}$/, "TELEGRAM_WEBHOOK_SECRET 16–256 belgi, faqat A-Z a-z 0-9 _ - bo'lishi kerak")
    .optional(),
  /** Webhook manzili uchun tashqi URL. Render'da RENDER_EXTERNAL_URL avtomatik beriladi. */
  PUBLIC_URL: z.url("PUBLIC_URL to'g'ri URL bo'lishi kerak").optional(),
  RENDER_EXTERNAL_URL: z.url().optional(),
  /** Bot uchun foydalanuvchi bo'yicha limit (fayl + savol, daqiqasiga). */
  BOT_RATE_LIMIT_MAX: intFromEnv(20),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema
    .refine((e) => e.CHUNK_OVERLAP_TOKENS < e.CHUNK_SIZE_TOKENS, {
      message: "CHUNK_OVERLAP_TOKENS CHUNK_SIZE_TOKENS dan kichik bo'lishi kerak",
      path: ["CHUNK_OVERLAP_TOKENS"],
    })
    .refine((e) => !!e.TELEGRAM_BOT_TOKEN === !!e.TELEGRAM_WEBHOOK_SECRET, {
      message: "TELEGRAM_BOT_TOKEN va TELEGRAM_WEBHOOK_SECRET birga berilishi kerak",
      path: ["TELEGRAM_WEBHOOK_SECRET"],
    })
    .safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`.env sozlamalari noto'g'ri:\n${lines.join("\n")}`);
  }
  return result.data;
}

/** Webhook uchun tashqi manzil: PUBLIC_URL, bo'lmasa Render bergan RENDER_EXTERNAL_URL. */
export function publicBaseUrl(env: Env): string | undefined {
  return (env.PUBLIC_URL ?? env.RENDER_EXTERNAL_URL)?.replace(/\/+$/, "");
}

export const TELEGRAM_WEBHOOK_PATH = "/telegram/webhook";

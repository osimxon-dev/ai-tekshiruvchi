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
  GEMINI_EMBEDDING_MODEL: z.string().min(1).default("gemini-embedding-2"),
  /** Migratsiyadagi vector(768) bilan bir xil bo'lishi shart. */
  EMBEDDING_DIMENSIONS: intFromEnv(768),
  GEMINI_TEMPERATURE: z.coerce.number().min(0).max(2).optional(),

  /** Bot va boshqa ishonchli mijozlar uchun ichki kalit (x-api-key). */
  INTERNAL_API_KEY: z.string(required("INTERNAL_API_KEY")).min(16, "INTERNAL_API_KEY kamida 16 belgi bo'lishi kerak"),

  CHUNK_SIZE_TOKENS: intFromEnv(500),
  CHUNK_OVERLAP_TOKENS: z.coerce.number().int().min(0).default(60),
  SEARCH_TOP_K: intFromEnv(5),
  /** Shundan past o'xshashlikdagi bo'laklar e'tiborga olinmaydi. Eval bosqichida sozlanadi. */
  MIN_SIMILARITY: z.coerce.number().min(-1).max(1).default(0.6),
  MAX_UPLOAD_MB: intFromEnv(20),

  RATE_LIMIT_WINDOW_MS: intFromEnv(60_000),
  RATE_LIMIT_MAX: intFromEnv(30),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema
    .refine((e) => e.CHUNK_OVERLAP_TOKENS < e.CHUNK_SIZE_TOKENS, {
      message: "CHUNK_OVERLAP_TOKENS CHUNK_SIZE_TOKENS dan kichik bo'lishi kerak",
      path: ["CHUNK_OVERLAP_TOKENS"],
    })
    .safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`.env sozlamalari noto'g'ri:\n${lines.join("\n")}`);
  }
  return result.data;
}

import { AppError } from "../errors";

export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

export interface GeminiHttpOptions {
  apiKey: string;
  fetchImpl?: typeof fetch;
  maxRetries?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const RETRYABLE = new Set([429, 500, 502, 503, 504]);

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Exponential backoff: 500ms, 1s, 2s, ... */
export function backoffDelay(attempt: number, baseDelayMs: number): number {
  return baseDelayMs * 2 ** attempt;
}

function toAppError(status: number, body: string): AppError {
  if (status === 429) {
    return new AppError("UPSTREAM_BUSY", "AI xizmati hozir band (limit tugadi). Birozdan so'ng qayta urinib ko'ring.");
  }
  if (status === 503) {
    return new AppError("UPSTREAM_BUSY", "AI xizmati hozir haddan tashqari band. Birozdan so'ng qayta urinib ko'ring.");
  }
  return new AppError("UPSTREAM_ERROR", "AI xizmatidan xato javob keldi.", { status, body: body.slice(0, 500) });
}

/** Gemini REST API ga POST so'rov: 429/5xx da qayta urinadi, xatolarni AppError ga aylantiradi. */
export async function geminiPost<T>(path: string, body: unknown, opts: GeminiHttpOptions): Promise<T> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const maxRetries = opts.maxRetries ?? 3;
  const baseDelayMs = opts.baseDelayMs ?? 500;
  const sleep = opts.sleep ?? defaultSleep;

  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetchImpl(`${GEMINI_BASE_URL}/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": opts.apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
      });
    } catch (err) {
      if (attempt < maxRetries) {
        await sleep(backoffDelay(attempt, baseDelayMs));
        continue;
      }
      throw new AppError("UPSTREAM_ERROR", "AI xizmatiga ulanib bo'lmadi.", undefined, { cause: err });
    }

    if (res.ok) return (await res.json()) as T;

    const text = await res.text().catch(() => "");
    if (RETRYABLE.has(res.status) && attempt < maxRetries) {
      await sleep(backoffDelay(attempt, baseDelayMs));
      continue;
    }
    throw toAppError(res.status, text);
  }
}

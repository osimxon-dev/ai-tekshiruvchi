import { AppError, isAppError } from "../errors";
import type { Logger } from "../logger";
import { geminiPost, type GeminiHttpOptions } from "./http";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface MediaFile {
  mimeType: string;
  bytes: Uint8Array;
}

export interface TextGenerationRequest {
  system: string;
  prompt: string;
  /** Oldingi xabarlar, eskisidan yangisiga. */
  history?: ChatTurn[];
  /** Savolga ilova qilingan rasm yoki audio. */
  file?: MediaFile;
  /** Uzoq ish (OCR) uchun odatdagi kutish vaqtini uzaytiradi. */
  timeoutMs?: number;
}

export interface JsonGenerationRequest extends TextGenerationRequest {
  /** Gemini responseSchema (OpenAPI subset). */
  schema: Record<string, unknown>;
}

export interface ChatClient {
  generateJson(req: JsonGenerationRequest): Promise<unknown>;
  generateText(req: TextGenerationRequest): Promise<string>;
}

export interface GeminiChatOptions extends GeminiHttpOptions {
  model: string;
  /** Asosiy model band yoki ishlamasa navbat bilan sinaladi (bepul limit har model uchun alohida). */
  fallbackModels?: string[];
  logger?: Logger;
  temperature?: number;
}

interface GenerateContentResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

/** Javobdagi matn qismlarini birlashtiradi ("thought" qismlari tashlab yuboriladi). */
export function extractResponseText(res: GenerateContentResponse): string {
  if (res.promptFeedback?.blockReason) {
    throw new AppError("UPSTREAM_ERROR", "AI so'rovni rad etdi.", { blockReason: res.promptFeedback.blockReason });
  }
  const candidate = res.candidates?.[0];
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
  if (!text) {
    throw new AppError("UPSTREAM_ERROR", "AI bo'sh javob qaytardi.", { finishReason: candidate?.finishReason });
  }
  return text;
}

export function parseJsonText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new AppError("UPSTREAM_ERROR", "AI javobi JSON formatida emas.", { text: text.slice(0, 300) }, { cause: err });
  }
}

/** 400 — so'rovning o'zi noto'g'ri: boshqa model ham rad etadi. */
function isBadRequest(err: unknown): boolean {
  return isAppError(err) && (err.details as { status?: number } | undefined)?.status === 400;
}

export function createGeminiChatClient(opts: GeminiChatOptions): ChatClient {
  const models = [...new Set([opts.model, ...(opts.fallbackModels ?? [])])];
  const postWithFallback = async (body: unknown, timeoutMs = opts.timeoutMs): Promise<GenerateContentResponse> => {
    for (const [i, model] of models.entries()) {
      try {
        return await geminiPost<GenerateContentResponse>(`models/${model}:generateContent`, body, {
          ...opts,
          timeoutMs,
          // Zaxira bor ekan, band modelni qayta kutgandan ko'ra keyingisiga o'tish tezroq.
          ...(i < models.length - 1 ? { maxRetries: 0 } : {}),
        });
      } catch (err) {
        if (i === models.length - 1 || isBadRequest(err)) throw err;
        opts.logger?.warn("gemini: falling back", { from: model, to: models[i + 1], error: String(err) });
      }
    }
    throw new Error("unreachable");
  };
  const generate = async ({ system, prompt, history = [], file, timeoutMs }: TextGenerationRequest, config: Record<string, unknown> = {}) => {
    const res = await postWithFallback(
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: [
          ...history.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
          {
            role: "user",
            parts: [
              ...(file ? [{ inlineData: { mimeType: file.mimeType, data: Buffer.from(file.bytes).toString("base64") } }] : []),
              { text: prompt },
            ],
          },
        ],
        generationConfig: {
          ...config,
          ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
        },
      },
      timeoutMs,
    );
    return extractResponseText(res);
  };
  return {
    generateText: (req) => generate(req),
    generateJson: async (req) =>
      parseJsonText(await generate(req, { responseMimeType: "application/json", responseSchema: req.schema })),
  };
}

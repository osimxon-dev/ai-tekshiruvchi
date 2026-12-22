import { AppError } from "../errors";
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

export function createGeminiChatClient(opts: GeminiChatOptions): ChatClient {
  const generate = async ({ system, prompt, history = [], file }: TextGenerationRequest, config: Record<string, unknown> = {}) => {
    const res = await geminiPost<GenerateContentResponse>(
      `models/${opts.model}:generateContent`,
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
      opts,
    );
    return extractResponseText(res);
  };
  return {
    generateText: (req) => generate(req),
    generateJson: async (req) =>
      parseJsonText(await generate(req, { responseMimeType: "application/json", responseSchema: req.schema })),
  };
}

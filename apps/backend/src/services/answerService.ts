import { NOT_FOUND_MESSAGE, type ChatResponse, type Script, type SourceRef } from "@hujjat/shared";
import { z } from "zod";
import type { MatchedChunk } from "../types";
import { AppError } from "../lib/errors";
import type { ChatClient } from "../lib/gemini/chat";
import type { Logger } from "../lib/logger";
import { ANSWER_RESPONSE_SCHEMA, ANSWER_SYSTEM_PROMPT, buildAnswerPrompt } from "../lib/prompt";
import { detectScript } from "../lib/transliterate";
import type { SearchService } from "./searchService";

export interface AskParams {
  userId: string;
  question: string;
  documentIds?: string[];
}

export interface AnswerService {
  ask(params: AskParams): Promise<ChatResponse>;
}

export interface AnswerDeps {
  search: SearchService;
  chat: ChatClient;
  logger: Logger;
  minSimilarity: number;
}

const modelAnswerSchema = z.object({
  found: z.boolean(),
  answer: z.string(),
  sourceNumbers: z.array(z.number().int()),
});
export type ModelAnswer = z.infer<typeof modelAnswerSchema>;

const SNIPPET_LENGTH = 240;

export function notFound(script: Script): ChatResponse {
  return { found: false, answer: NOT_FOUND_MESSAGE[script], sources: [] };
}

/** O'xshashlik chegarasidan o'tgan bo'laklarni qoldiradi. */
export function filterRelevant(chunks: MatchedChunk[], minSimilarity: number): MatchedChunk[] {
  return chunks.filter((c) => c.similarity >= minSimilarity);
}

export function parseModelAnswer(raw: unknown): ModelAnswer {
  const result = modelAnswerSchema.safeParse(raw);
  if (!result.success) {
    throw new AppError("UPSTREAM_ERROR", "AI javobi kutilgan formatda emas.", result.error.issues);
  }
  return result.data;
}

export function toSourceRef(chunk: MatchedChunk): SourceRef {
  const snippet = chunk.content.length > SNIPPET_LENGTH ? `${chunk.content.slice(0, SNIPPET_LENGTH)}…` : chunk.content;
  return {
    documentId: chunk.documentId,
    documentName: chunk.documentName,
    page: chunk.page,
    chunkIndex: chunk.chunkIndex,
    snippet,
    similarity: Math.round(chunk.similarity * 1000) / 1000,
  };
}

/**
 * Model qaytargan manba raqamlarini (1 dan boshlanadi) haqiqiy bo'laklarga aylantiradi.
 * Mavjud bo'lmagan raqamlar va takrorlar tashlab yuboriladi — sahifa raqamini model emas, baza beradi.
 */
export function resolveSources(numbers: number[], chunks: MatchedChunk[]): SourceRef[] {
  const seen = new Set<number>();
  const sources: SourceRef[] = [];
  for (const n of numbers) {
    const chunk = chunks[n - 1];
    if (!chunk || seen.has(n)) continue;
    seen.add(n);
    sources.push(toSourceRef(chunk));
  }
  return sources;
}

export function createAnswerService(deps: AnswerDeps): AnswerService {
  return {
    async ask({ userId, question, documentIds }) {
      const script = detectScript(question);
      const matches = await deps.search.search({ userId, query: question, documentIds });
      const relevant = filterRelevant(matches, deps.minSimilarity);

      // 1-to'siq: mos bo'lak yo'q — LLM chaqirilmaydi, javob to'qilish ehtimoli nol.
      if (relevant.length === 0) {
        deps.logger.info("answer: no relevant chunks", { best: matches[0]?.similarity ?? null });
        return notFound(script);
      }

      const raw = await deps.chat.generateJson({
        system: ANSWER_SYSTEM_PROMPT,
        prompt: buildAnswerPrompt(question, relevant, script),
        schema: ANSWER_RESPONSE_SCHEMA,
      });
      const parsed = parseModelAnswer(raw);
      const sources = resolveSources(parsed.sourceNumbers, relevant);

      // 2-to'siq: model "topilmadi" desa yoki manba ko'rsatmasa — javob qabul qilinmaydi.
      if (!parsed.found || sources.length === 0 || !parsed.answer.trim()) {
        return notFound(script);
      }
      return { found: true, answer: parsed.answer.trim(), sources };
    },
  };
}

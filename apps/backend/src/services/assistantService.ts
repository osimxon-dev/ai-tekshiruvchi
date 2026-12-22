import type { ChatResponse } from "@hujjat/shared";
import { z } from "zod";
import { AppError } from "../lib/errors";
import type { ChatClient, ChatTurn, MediaFile } from "../lib/gemini/chat";
import {
  buildAssistantSystemPrompt,
  buildRewriteSystemPrompt,
  REWRITE_RESPONSE_SCHEMA,
  SUMMARY_SYSTEM_PROMPT,
  TRANSCRIBE_PROMPT,
  TRANSCRIBE_RESPONSE_SCHEMA,
  TRANSCRIBE_SYSTEM_PROMPT,
} from "../lib/prompt";
import { detectScript } from "../lib/transliterate";
import type { AnswerService, AskParams } from "./answerService";
import type { DocumentService } from "./documentService";
import type { HistoryService } from "./historyService";

export interface AssistantService {
  /** Avval hujjatlardan manbali javob; topilmasa — umumiy bilimdan (found=false, manbasiz). */
  ask(params: AskParams): Promise<ChatResponse>;
  /** Rasm haqidagi savol. Hujjatlardan qidirilmaydi. */
  askAboutImage(userId: string, question: string, image: MediaFile): Promise<ChatResponse>;
  /** Hujjatning qisqacha mazmuni. */
  summarize(userId: string, documentId: string): Promise<ChatResponse>;
  /** Ovozli xabar matni; nutq bo'lmasa bo'sh satr. */
  transcribe(audio: MediaFile): Promise<string>;
}

/** Bundan uzun savol odatda o'zi tushunarli bo'ladi: qayta yozishga Gemini chaqiruvi sarflanmaydi. */
const FOLLOW_UP_MAX_CHARS = 80;

const rewriteSchema = z.object({ isFollowUp: z.boolean(), question: z.string().trim().min(2).max(2000) });
const transcriptSchema = z.object({ hasSpeech: z.boolean(), text: z.string() });

export function createAssistantService(deps: {
  answers: AnswerService;
  chat: ChatClient;
  history: Pick<HistoryService, "recent">;
  documents: Pick<DocumentService, "list" | "getText">;
}): AssistantService {
  const general = async (prompt: string, history: ChatTurn[], file?: MediaFile): Promise<ChatResponse> => {
    const answer = await deps.chat.generateText({
      system: buildAssistantSystemPrompt(new Date()),
      prompt,
      history,
      file,
    });
    return { found: false, answer, sources: [] };
  };

  /** "Aholisi-chi?" kabi davom savolini qidiruv uchun to'liq shaklga keltiradi. */
  const standalone = async (question: string, history: ChatTurn[]): Promise<string> => {
    if (history.length === 0 || question.length > FOLLOW_UP_MAX_CHARS) return question;
    const parsed = await deps.chat
      .generateJson({
        system: buildRewriteSystemPrompt(detectScript(question)),
        prompt: question,
        history,
        schema: REWRITE_RESPONSE_SCHEMA,
      })
      .then(rewriteSchema.safeParse, () => null); // yordamchi qadam: ishlamasa asl savol bilan davom etamiz
    return parsed?.success && parsed.data.isFollowUp ? parsed.data.question : question;
  };

  return {
    askAboutImage: async (userId, question, image) => general(question, await deps.history.recent(userId), image),
    async summarize(userId, documentId) {
      const { name, text, truncated } = await deps.documents.getText(userId, documentId);
      const answer = await deps.chat.generateText({
        system: SUMMARY_SYSTEM_PROMPT,
        prompt: `<hujjat nomi="${name}">\n${text}\n</hujjat>`,
        timeoutMs: 60_000, // uzun hujjat
      });
      const note = truncated ? "\n\nHujjat juda uzun, shuning uchun faqat boshi o'qildi." : "";
      return { found: false, answer: `📄 ${name}\n\n${answer.trim()}${note}`, sources: [] };
    },
    async transcribe(audio) {
      const raw = await deps.chat.generateJson({
        system: TRANSCRIBE_SYSTEM_PROMPT,
        prompt: TRANSCRIBE_PROMPT,
        schema: TRANSCRIBE_RESPONSE_SCHEMA,
        file: audio,
      });
      const parsed = transcriptSchema.safeParse(raw);
      if (!parsed.success) throw new AppError("UPSTREAM_ERROR", "AI javobi kutilgan formatda emas.", parsed.error.issues);
      const text = parsed.data.text.trim();
      // Jim audioda model ko'pincha so'rovning o'zini "nutq" deb qaytaradi.
      return parsed.data.hasSpeech && text !== TRANSCRIBE_PROMPT ? text : "";
    },
    async ask(params) {
      const [history, documents] = await Promise.all([
        deps.history.recent(params.userId),
        deps.documents.list(params.userId),
      ]);
      if (documents.some((d) => d.status === "ready")) {
        const question = await standalone(params.question, history);
        const fromDocuments = await deps.answers.ask({ ...params, question });
        if (fromDocuments.found) return fromDocuments;
        // Qayta yozish mavzuni adashtirgan bo'lishi mumkin, shuning uchun asl savol ham sinaladi.
        if (question !== params.question) {
          const fromOriginal = await deps.answers.ask(params);
          if (fromOriginal.found) return fromOriginal;
        }
      }
      return general(params.question, history);
    },
  };
}

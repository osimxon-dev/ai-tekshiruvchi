import type { ChatResponse } from "@hujjat/shared";
import { z } from "zod";
import { AppError } from "../lib/errors";
import type { ChatClient, MediaFile } from "../lib/gemini/chat";
import { buildAssistantSystemPrompt, TRANSCRIBE_PROMPT, TRANSCRIBE_RESPONSE_SCHEMA, TRANSCRIBE_SYSTEM_PROMPT } from "../lib/prompt";
import type { AnswerService, AskParams } from "./answerService";
import type { HistoryService } from "./historyService";

export interface AssistantService {
  /** Avval hujjatlardan manbali javob; topilmasa — umumiy bilimdan (found=false, manbasiz). */
  ask(params: AskParams): Promise<ChatResponse>;
  /** Rasm haqidagi savol. Hujjatlardan qidirilmaydi. */
  askAboutImage(userId: string, question: string, image: MediaFile): Promise<ChatResponse>;
  /** Ovozli xabar matni; nutq bo'lmasa bo'sh satr. */
  transcribe(audio: MediaFile): Promise<string>;
}

const transcriptSchema = z.object({ hasSpeech: z.boolean(), text: z.string() });

export function createAssistantService(deps: {
  answers: AnswerService;
  chat: ChatClient;
  history: Pick<HistoryService, "recent">;
}): AssistantService {
  const general = async (userId: string, prompt: string, file?: MediaFile): Promise<ChatResponse> => {
    const answer = await deps.chat.generateText({
      system: buildAssistantSystemPrompt(new Date()),
      prompt,
      history: await deps.history.recent(userId),
      file,
    });
    return { found: false, answer, sources: [] };
  };

  return {
    askAboutImage: general,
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
      // shortcut: hujjat qidiruvi suhbatni hisobga olmaydi ("u-chi?" topilmaydi), kerak bo'lsa savolni avval to'liq shaklga keltirish.
      const fromDocuments = await deps.answers.ask(params);
      if (fromDocuments.found) return fromDocuments;

      return general(params.userId, params.question);
    },
  };
}

import type { ChatResponse } from "@hujjat/shared";
import type { ChatClient } from "../lib/gemini/chat";
import { buildAssistantSystemPrompt } from "../lib/prompt";
import type { AnswerService, AskParams } from "./answerService";
import type { HistoryService } from "./historyService";

export interface AssistantService {
  /** Avval hujjatlardan manbali javob; topilmasa — umumiy bilimdan (found=false, manbasiz). */
  ask(params: AskParams): Promise<ChatResponse>;
}

export function createAssistantService(deps: {
  answers: AnswerService;
  chat: ChatClient;
  history: Pick<HistoryService, "recent">;
}): AssistantService {
  return {
    async ask(params) {
      // shortcut: hujjat qidiruvi suhbatni hisobga olmaydi ("u-chi?" topilmaydi), kerak bo'lsa savolni avval to'liq shaklga keltirish.
      const fromDocuments = await deps.answers.ask(params);
      if (fromDocuments.found) return fromDocuments;

      const answer = await deps.chat.generateText({
        system: buildAssistantSystemPrompt(new Date()),
        prompt: params.question,
        history: await deps.history.recent(params.userId),
      });
      return { found: false, answer, sources: [] };
    },
  };
}

import type { ChatResponse } from "@hujjat/shared";
import type { ChatClient } from "../lib/gemini/chat";
import { buildAssistantSystemPrompt } from "../lib/prompt";
import type { AnswerService, AskParams } from "./answerService";

export interface AssistantService {
  /** Avval hujjatlardan manbali javob; topilmasa — umumiy bilimdan (found=false, manbasiz). */
  ask(params: AskParams): Promise<ChatResponse>;
}

export function createAssistantService(deps: { answers: AnswerService; chat: ChatClient }): AssistantService {
  return {
    async ask(params) {
      const fromDocuments = await deps.answers.ask(params);
      if (fromDocuments.found) return fromDocuments;

      const answer = await deps.chat.generateText({
        system: buildAssistantSystemPrompt(new Date()),
        prompt: params.question,
      });
      return { found: false, answer, sources: [] };
    },
  };
}

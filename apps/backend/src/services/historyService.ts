import type { ChatResponse } from "@hujjat/shared";
import type { ChatHistoryRepository } from "../repositories";

export interface HistoryService {
  /** Savol va javobni tarixga yozadi (javob mantig'ida ishlatilmaydi — desktop chati uchun). */
  recordExchange(userId: string, question: string, response: ChatResponse): Promise<void>;
  clear(userId: string): Promise<void>;
}

export function createHistoryService(history: ChatHistoryRepository): HistoryService {
  return {
    recordExchange(userId, question, response) {
      return history.append(userId, [
        { role: "user", content: question },
        { role: "assistant", content: response.answer, sources: response.sources },
      ]);
    },
    clear(userId) {
      return history.clear(userId);
    },
  };
}

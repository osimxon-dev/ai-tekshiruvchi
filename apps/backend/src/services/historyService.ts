import type { ChatResponse } from "@hujjat/shared";
import type { ChatHistoryRepository, ChatMessageInput } from "../repositories";

/** Assistent eslab qoladigan xabarlar soni (5 ta savol-javob). */
const MEMORY_MESSAGES = 10;

export interface HistoryService {
  /** Savol va javobni tarixga yozadi (assistent xotirasi). */
  recordExchange(userId: string, question: string, response: ChatResponse): Promise<void>;
  recent(userId: string): Promise<ChatMessageInput[]>;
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
    recent: (userId) => history.recent(userId, MEMORY_MESSAGES),
    clear(userId) {
      return history.clear(userId);
    },
  };
}

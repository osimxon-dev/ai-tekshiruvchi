import type { SourceRef } from "@hujjat/shared";
import { throwIfDbError, type Db } from "./supabaseClient";

export interface ChatMessageInput {
  role: "user" | "assistant";
  content: string;
  sources?: SourceRef[];
}

export interface ChatHistoryRepository {
  append(userId: string, messages: ChatMessageInput[]): Promise<void>;
  clear(userId: string): Promise<void>;
}

export function createChatHistoryRepository(db: Db): ChatHistoryRepository {
  return {
    async append(userId, messages) {
      const rows = messages.map((m) => ({ user_id: userId, role: m.role, content: m.content, sources: m.sources ?? [] }));
      const { error } = await db.from("chat_messages").insert(rows);
      throwIfDbError(error, "chat_messages.insert");
    },
    async clear(userId) {
      const { error } = await db.from("chat_messages").delete().eq("user_id", userId);
      throwIfDbError(error, "chat_messages.clear");
    },
  };
}

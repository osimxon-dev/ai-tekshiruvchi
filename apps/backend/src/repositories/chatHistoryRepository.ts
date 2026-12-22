import type { SourceRef } from "@hujjat/shared";
import { throwIfDbError, type Db } from "./supabaseClient";

export interface ChatMessageInput {
  role: "user" | "assistant";
  content: string;
  sources?: SourceRef[];
}

export interface ChatHistoryRepository {
  append(userId: string, messages: ChatMessageInput[]): Promise<void>;
  /** Oxirgi xabarlar, eskisidan yangisiga. */
  recent(userId: string, limit: number): Promise<ChatMessageInput[]>;
  clear(userId: string): Promise<void>;
}

export function createChatHistoryRepository(db: Db): ChatHistoryRepository {
  return {
    async append(userId, messages) {
      const rows = messages.map((m) => ({ user_id: userId, role: m.role, content: m.content, sources: m.sources ?? [] }));
      const { error } = await db.from("chat_messages").insert(rows);
      throwIfDbError(error, "chat_messages.insert");
    },
    async recent(userId, limit) {
      const { data, error } = await db
        .from("chat_messages")
        .select("role, content")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        // Savol va javob bitta insert'da yoziladi, created_at teng: teskari tartibda "assistant" avval keladi.
        .order("role", { ascending: true })
        .limit(limit);
      throwIfDbError(error, "chat_messages.recent");
      return ((data ?? []) as ChatMessageInput[]).reverse();
    },
    async clear(userId) {
      const { error } = await db.from("chat_messages").delete().eq("user_id", userId);
      throwIfDbError(error, "chat_messages.clear");
    },
  };
}

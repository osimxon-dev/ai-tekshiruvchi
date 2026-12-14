import type { User } from "../types";
import { throwIfDbError, type Db } from "./supabaseClient";

export interface UserRepository {
  upsertByTelegramId(telegramId: number): Promise<User>;
  findById(id: string): Promise<User | null>;
  getSelectedDocumentId(userId: string): Promise<string | null>;
  setSelectedDocumentId(userId: string, documentId: string | null): Promise<void>;
}

interface UserRow {
  id: string;
  telegram_id: number;
  /** Migratsiya hali qo'llanmagan bazada ustun bo'lmasligi mumkin. */
  unlimited?: boolean | null;
  created_at: string;
}

export const toUser = (r: UserRow): User => ({
  id: r.id,
  telegramId: Number(r.telegram_id),
  unlimited: r.unlimited === true,
  createdAt: r.created_at,
});

export function createUserRepository(db: Db): UserRepository {
  return {
    async upsertByTelegramId(telegramId) {
      const { data, error } = await db
        .from("users")
        .upsert({ telegram_id: telegramId }, { onConflict: "telegram_id" })
        .select()
        .single<UserRow>();
      throwIfDbError(error, "users.upsert");
      return toUser(data!);
    },
    async findById(id) {
      const { data, error } = await db.from("users").select().eq("id", id).maybeSingle<UserRow>();
      throwIfDbError(error, "users.findById");
      return data ? toUser(data) : null;
    },
    async getSelectedDocumentId(userId) {
      const { data, error } = await db
        .from("users")
        .select("selected_document_id")
        .eq("id", userId)
        .maybeSingle<{ selected_document_id: string | null }>();
      throwIfDbError(error, "users.getSelected");
      return data?.selected_document_id ?? null;
    },
    async setSelectedDocumentId(userId, documentId) {
      const { error } = await db.from("users").update({ selected_document_id: documentId }).eq("id", userId);
      throwIfDbError(error, "users.setSelected");
    },
  };
}

import type { User } from "../types";
import { throwIfDbError, type Db } from "./supabaseClient";

export interface UserRepository {
  upsertByTelegramId(telegramId: number): Promise<User>;
}

interface UserRow {
  id: string;
  telegram_id: number;
  created_at: string;
}

const toUser = (r: UserRow): User => ({ id: r.id, telegramId: Number(r.telegram_id), createdAt: r.created_at });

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
  };
}

import type { UserRepository } from "../repositories";
import type { User } from "../types";
import { AppError } from "../lib/errors";

export interface UserService {
  ensureTelegramUser(telegramId: number): Promise<User>;
  getById(id: string): Promise<User>;
}

export function createUserService(users: UserRepository): UserService {
  return {
    async ensureTelegramUser(telegramId) {
      if (!Number.isSafeInteger(telegramId) || telegramId <= 0) {
        throw new AppError("UNAUTHORIZED", "Telegram ID noto'g'ri.");
      }
      return users.upsertByTelegramId(telegramId);
    },
    async getById(id) {
      const user = await users.findById(id);
      if (!user) throw new AppError("UNAUTHORIZED", "Foydalanuvchi topilmadi.");
      return user;
    },
  };
}

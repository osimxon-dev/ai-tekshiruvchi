import type { UserRepository } from "../repositories";
import type { User } from "../types";
import { AppError } from "../lib/errors";

export interface UserService {
  ensureTelegramUser(telegramId: number): Promise<User>;
}

export function createUserService(users: UserRepository): UserService {
  return {
    async ensureTelegramUser(telegramId) {
      if (!Number.isSafeInteger(telegramId) || telegramId <= 0) {
        throw new AppError("UNAUTHORIZED", "Telegram ID noto'g'ri.");
      }
      return users.upsertByTelegramId(telegramId);
    },
  };
}

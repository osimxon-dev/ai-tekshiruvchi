import { describe, expect, it } from "vitest";
import { fakeUserRepo } from "../test/fakes";
import { createUserService } from "./userService";

describe("userService.ensureTelegramUser", () => {
  it("foydalanuvchini yaratadi yoki qaytaradi", async () => {
    const repo = fakeUserRepo();
    const user = await createUserService(repo).ensureTelegramUser(12345);
    expect(repo.upsertByTelegramId).toHaveBeenCalledWith(12345);
    expect(user.telegramId).toBe(12345);
  });

  it.each([0, -5, 1.5, Number.MAX_SAFE_INTEGER + 1])("noto'g'ri ID (%s) rad etiladi", async (id) => {
    await expect(createUserService(fakeUserRepo()).ensureTelegramUser(id)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

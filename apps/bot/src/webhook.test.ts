import { describe, expect, it, vi } from "vitest";
import { createUpdateDeduper } from "./dedupe";
import { createWebhookProcessor, isTelegramUpdate } from "./webhook";

function fakeBot() {
  return { init: vi.fn(async () => undefined), handleUpdate: vi.fn(async () => undefined) };
}
const logger = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });

describe("isTelegramUpdate", () => {
  it("update_id butun son bo'lishi kerak", () => {
    expect(isTelegramUpdate({ update_id: 5 })).toBe(true);
    expect(isTelegramUpdate({ update_id: "5" })).toBe(false);
    expect(isTelegramUpdate(null)).toBe(false);
    expect(isTelegramUpdate([])).toBe(false);
  });
});

describe("createWebhookProcessor", () => {
  it("update'ni bir marta qayta ishlaydi; takroriysini tashlaydi", async () => {
    const bot = fakeBot();
    const p = createWebhookProcessor(bot as never, logger());
    await p.submit({ update_id: 1 } as never);
    expect(p.submit({ update_id: 1 } as never)).toBeNull();
    await p.submit({ update_id: 2 } as never);
    expect(bot.handleUpdate).toHaveBeenCalledTimes(2);
    expect(bot.init).toHaveBeenCalledTimes(1); // getMe faqat bir marta
  });

  it("bir foydalanuvchining xabarlari navbat bilan, boshqalarniki parallel ishlanadi", async () => {
    const bot = fakeBot();
    const log: string[] = [];
    let release = () => {};
    bot.handleUpdate.mockImplementation((async (u: { update_id: number }) => {
      log.push(`start ${u.update_id}`);
      if (u.update_id === 1) await new Promise<void>((r) => (release = r));
      log.push(`end ${u.update_id}`);
    }) as never);
    const p = createWebhookProcessor(bot as never, logger());
    const from = (id: number, user: number) => ({ update_id: id, message: { from: { id: user } } }) as never;
    const first = p.submit(from(1, 7));
    const second = p.submit(from(2, 7));
    await p.submit(from(3, 8));
    expect(log).toEqual(["start 1", "start 3", "end 3"]);
    release();
    await Promise.all([first, second]);
    expect(log.slice(3)).toEqual(["end 1", "start 2", "end 2"]);
  });

  it("idle() fondagi ish tugaguncha kutadi", async () => {
    const bot = fakeBot();
    let done = false;
    bot.handleUpdate.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 10));
      done = true;
      return undefined;
    });
    const p = createWebhookProcessor(bot as never, logger());
    void p.submit({ update_id: 1 } as never);
    await p.idle();
    expect(done).toBe(true);
  });

  it("xato fon jarayonini yiqitmaydi va logga (tafsilotsiz) yoziladi", async () => {
    const bot = fakeBot();
    bot.handleUpdate.mockRejectedValue(new Error("token 123:ABC ichida"));
    const log = logger();
    await expect(createWebhookProcessor(bot as never, log).submit({ update_id: 3 } as never)).resolves.toBeUndefined();
    expect(log.error).toHaveBeenCalledWith("bot: update processing failed", { updateId: 3, name: "Error" });
  });

  it("init muvaffaqiyatsiz bo'lsa keyingi update'da qayta urinadi", async () => {
    const bot = fakeBot();
    bot.init.mockRejectedValueOnce(new Error("network"));
    const p = createWebhookProcessor(bot as never, logger());
    await p.submit({ update_id: 1 } as never);
    await p.submit({ update_id: 2 } as never);
    expect(bot.init).toHaveBeenCalledTimes(2);
    expect(bot.handleUpdate).toHaveBeenCalledTimes(1);
  });
});

describe("createUpdateDeduper", () => {
  it("sig'im to'lganda eng eskisini unutadi", () => {
    const d = createUpdateDeduper(2);
    expect([d.firstSeen(1), d.firstSeen(2), d.firstSeen(1)]).toEqual([true, true, false]);
    d.firstSeen(3);
    expect(d.firstSeen(1)).toBe(true);
  });
});

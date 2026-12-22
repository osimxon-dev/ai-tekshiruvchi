import { describe, expect, it, vi } from "vitest";
import { fakeChat, USER } from "../test/fakes";
import { createAssistantService } from "./assistantService";

const question = { userId: USER.id, question: "Poytaxt qaysi shahar?" };

const turns = [{ role: "user" as const, content: "Salom" }, { role: "assistant" as const, content: "Salom!" }];
const history = { recent: vi.fn(async () => turns) };

describe("assistantService.ask", () => {
  it("hujjatdan topilsa — manbali javobni o'zgartirmay qaytaradi, umumiy javob so'ralmaydi", async () => {
    const found = { found: true, answer: "21 kun", sources: [] };
    const chat = fakeChat({}, "umumiy");
    const service = createAssistantService({ answers: { ask: vi.fn(async () => found) }, chat, history });
    expect(await service.ask(question)).toBe(found);
    expect(chat.generateText).not.toHaveBeenCalled();
  });

  it("hujjatda bo'lmasa — umumiy bilimdan, suhbat tarixi bilan, manbasiz javob beradi", async () => {
    const chat = fakeChat({}, "Toshkent.");
    const service = createAssistantService({
      answers: { ask: vi.fn(async () => ({ found: false, answer: "topilmadi", sources: [] })) },
      chat,
      history,
    });
    expect(await service.ask(question)).toEqual({ found: false, answer: "Toshkent.", sources: [] });
    expect(chat.generateText).toHaveBeenCalledWith(expect.objectContaining({ prompt: question.question, history: turns }));
  });
});

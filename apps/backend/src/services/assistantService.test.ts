import { describe, expect, it, vi } from "vitest";
import { fakeChat, USER } from "../test/fakes";
import { TRANSCRIBE_PROMPT } from "../lib/prompt";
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

describe("rasm va ovoz", () => {
  const file = { mimeType: "image/jpeg", bytes: new Uint8Array([1]) };
  const answers = { ask: vi.fn() };

  it("rasm haqidagi savol hujjatlardan qidirilmaydi, rasm modelga uzatiladi", async () => {
    const chat = fakeChat({}, "Mushuk.");
    const service = createAssistantService({ answers, chat, history });
    expect(await service.askAboutImage(USER.id, "Bu nima?", file)).toEqual({ found: false, answer: "Mushuk.", sources: [] });
    expect(chat.generateText).toHaveBeenCalledWith(expect.objectContaining({ prompt: "Bu nima?", file, history: turns }));
    expect(answers.ask).not.toHaveBeenCalled();
  });

  it("transcribe matnni qaytaradi, nutq bo'lmasa to'qilgan matnni tashlaydi, noto'g'ri formatda UPSTREAM_ERROR", async () => {
    const ok = createAssistantService({ answers, chat: fakeChat({ hasSpeech: true, text: " Salom " }), history });
    expect(await ok.transcribe(file)).toBe("Salom");
    for (const raw of [{ hasSpeech: false, text: "to'qima" }, { hasSpeech: true, text: TRANSCRIBE_PROMPT }]) {
      const silent = createAssistantService({ answers, chat: fakeChat(raw), history });
      expect(await silent.transcribe(file)).toBe("");
    }
    const bad = createAssistantService({ answers, chat: fakeChat({}), history });
    await expect(bad.transcribe(file)).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });
  });
});

import { describe, expect, it, vi } from "vitest";
import { fakeChat, makeDocument, USER } from "../test/fakes";
import { TRANSCRIBE_PROMPT } from "../lib/prompt";
import { createAssistantService } from "./assistantService";
import { toDocumentDto } from "./documentService";

const question = { userId: USER.id, question: "Poytaxt qaysi shahar?" };

const turns = [{ role: "user" as const, content: "Salom" }, { role: "assistant" as const, content: "Salom!" }];
const history = { recent: vi.fn(async () => turns) };
const documents = { list: vi.fn(async () => [toDocumentDto(makeDocument({ status: "ready" }))]), getText: vi.fn(async () => ({ name: "a.pdf", text: "matn", truncated: true })) };
const notFound = { found: false, answer: "topilmadi", sources: [] };

describe("assistantService.ask", () => {
  it("hujjatdan topilsa — manbali javobni o'zgartirmay qaytaradi, umumiy javob so'ralmaydi", async () => {
    const found = { found: true, answer: "21 kun", sources: [] };
    const chat = fakeChat({}, "umumiy");
    const service = createAssistantService({ answers: { ask: vi.fn(async () => found) }, chat, history, documents });
    expect(await service.ask(question)).toBe(found);
    expect(chat.generateText).not.toHaveBeenCalled();
  });

  it("hujjatda bo'lmasa — umumiy bilimdan, suhbat tarixi bilan, manbasiz javob beradi", async () => {
    const chat = fakeChat({}, "Toshkent.");
    const service = createAssistantService({
      answers: { ask: vi.fn(async () => ({ found: false, answer: "topilmadi", sources: [] })) },
      chat,
      history,
      documents,
    });
    expect(await service.ask(question)).toEqual({ found: false, answer: "Toshkent.", sources: [] });
    expect(chat.generateText).toHaveBeenCalledWith(expect.objectContaining({ prompt: question.question, history: turns }));
  });
});

describe("davom savoli", () => {
  const setup = (rewrite: unknown, recent = turns) => {
    const answers = { ask: vi.fn(async () => notFound) };
    const chat = fakeChat(rewrite, "umumiy");
    return { answers, chat, service: createAssistantService({ answers, chat, history: { recent: async () => recent }, documents }) };
  };
  const ask = (q: string) => ({ userId: USER.id, question: q });

  it("suhbat bo'lsa hujjatdan to'liq savol qidiriladi, umumiy javobga esa asl savol boradi", async () => {
    const { answers, chat, service } = setup({ isFollowUp: true, question: "Kasallik ta'tili necha kun?" });
    await service.ask(ask("Kasallikniki-chi?"));
    expect(answers.ask).toHaveBeenNthCalledWith(1, ask("Kasallik ta'tili necha kun?"));
    expect(chat.generateText).toHaveBeenCalledWith(expect.objectContaining({ prompt: "Kasallikniki-chi?" }));
  });

  it("suhbat bo'lmasa yoki savol uzun bo'lsa ortiqcha chaqiruv yo'q", async () => {
    const fresh = setup({}, []);
    await fresh.service.ask(ask("Savol?"));
    expect(fresh.chat.generateJson).not.toHaveBeenCalled();
    const long = setup({});
    await long.service.ask(ask("uzun savol ".repeat(10)));
    expect(long.chat.generateJson).not.toHaveBeenCalled();
  });

  it("qayta yozilgan savol topilmasa asl savol ham qidiriladi", async () => {
    const { answers, chat, service } = setup({ isFollowUp: true, question: "Fransiyada oylik ijara qancha?" });
    const found = { found: true, answer: "3 500 000 so'm", sources: [] };
    answers.ask.mockResolvedValueOnce(notFound).mockResolvedValueOnce(found);
    expect(await service.ask(ask("Oylik ijara qancha?"))).toBe(found);
    expect(answers.ask).toHaveBeenLastCalledWith(ask("Oylik ijara qancha?"));
    expect(chat.generateText).not.toHaveBeenCalled();
  });

  it("davom savoli bo'lmasa model qaytargan matn ishlatilmaydi", async () => {
    const { answers, service } = setup({ isFollowUp: false, question: "Yillik ta'til necha kun?" });
    await service.ask(ask("Rahmat!"));
    expect(answers.ask).toHaveBeenCalledWith(ask("Rahmat!"));
  });

  it("qayta yozish ishlamasa asl savol qidiriladi", async () => {
    const { answers, chat, service } = setup({ question: "" });
    await service.ask(ask("Nega?"));
    vi.mocked(chat.generateJson).mockRejectedValue(new Error("band"));
    await service.ask(ask("Nega?"));
    expect(answers.ask).toHaveBeenCalledTimes(2);
    expect(answers.ask).toHaveBeenLastCalledWith(ask("Nega?"));
  });

  it("tayyor hujjat bo'lmasa qidiruv umuman o'tkazilmaydi", async () => {
    const answers = { ask: vi.fn() };
    const chat = fakeChat({}, "umumiy");
    const list = async () => [toDocumentDto(makeDocument({ status: "processing" }))];
    const service = createAssistantService({ answers, chat, history, documents: { ...documents, list } });
    expect((await service.ask(ask("Salom"))).answer).toBe("umumiy");
    expect(answers.ask).not.toHaveBeenCalled();
    expect(chat.generateJson).not.toHaveBeenCalled();
  });
});

describe("summarize", () => {
  it("hujjat matnidan xulosa qiladi va kesilgan bo'lsa aytadi", async () => {
    const chat = fakeChat({}, "Xulosa.");
    const res = await createAssistantService({ answers: { ask: vi.fn() }, chat, history, documents }).summarize(USER.id, "d");
    expect(chat.generateText).toHaveBeenCalledWith(expect.objectContaining({ prompt: expect.stringContaining("matn") }));
    expect(res.answer).toMatch(/a\.pdf[^]*Xulosa\.[^]*faqat boshi/);
  });
});

describe("rasm va ovoz", () => {
  const file = { mimeType: "image/jpeg", bytes: new Uint8Array([1]) };
  const answers = { ask: vi.fn() };

  it("rasm haqidagi savol hujjatlardan qidirilmaydi, rasm modelga uzatiladi", async () => {
    const chat = fakeChat({}, "Mushuk.");
    const service = createAssistantService({ answers, chat, history, documents });
    expect(await service.askAboutImage(USER.id, "Bu nima?", file)).toEqual({ found: false, answer: "Mushuk.", sources: [] });
    expect(chat.generateText).toHaveBeenCalledWith(expect.objectContaining({ prompt: "Bu nima?", file, history: turns }));
    expect(answers.ask).not.toHaveBeenCalled();
  });

  it("transcribe matnni qaytaradi, nutq bo'lmasa to'qilgan matnni tashlaydi, noto'g'ri formatda UPSTREAM_ERROR", async () => {
    const ok = createAssistantService({ answers, chat: fakeChat({ hasSpeech: true, text: " Salom " }), history, documents });
    expect(await ok.transcribe(file)).toBe("Salom");
    for (const raw of [{ hasSpeech: false, text: "to'qima" }, { hasSpeech: true, text: TRANSCRIBE_PROMPT }]) {
      const silent = createAssistantService({ answers, chat: fakeChat(raw), history, documents });
      expect(await silent.transcribe(file)).toBe("");
    }
    const bad = createAssistantService({ answers, chat: fakeChat({}), history, documents });
    await expect(bad.transcribe(file)).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });
  });
});

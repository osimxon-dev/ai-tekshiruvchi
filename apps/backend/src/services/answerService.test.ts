import { NOT_FOUND_MESSAGE } from "@hujjat/shared";
import { describe, expect, it, vi } from "vitest";
import { silentLogger } from "../lib/logger";
import { fakeChat, makeChunk, USER } from "../test/fakes";
import type { MatchedChunk } from "../types";
import { createAnswerService, filterRelevant, parseModelAnswer, resolveSources } from "./answerService";
import type { SearchService } from "./searchService";

const fakeSearch = (results: MatchedChunk[]): SearchService => ({ search: vi.fn(async () => results) });

function setup(results: MatchedChunk[], modelResponse: unknown) {
  const search = fakeSearch(results);
  const chat = fakeChat(modelResponse);
  const service = createAnswerService({ search, chat, logger: silentLogger, minSimilarity: 0.5 });
  return { service, search, chat };
}

const p2 = makeChunk({ id: "a", page: 2, similarity: 0.81 });
const p3 = makeChunk({ id: "b", page: 3, chunkIndex: 4, content: "Masofaviy ish haftasiga 2 kun.", similarity: 0.66 });

describe("answerService.ask", () => {
  it("javob topilsa — javob va bazadagi sahifa raqamli manbalar qaytadi", async () => {
    const { service, chat } = setup([p2, p3], { found: true, answer: "Yiliga 21 kun ta'til beriladi.", sourceNumbers: [1] });
    const res = await service.ask({ userId: USER.id, question: "Ta'til necha kun?" });
    expect(res).toEqual({
      found: true,
      answer: "Yiliga 21 kun ta'til beriladi.",
      sources: [expect.objectContaining({ documentName: "qoidalar.pdf", page: 2, chunkIndex: 0 })],
    });
    expect(chat.generateJson).toHaveBeenCalledOnce();
  });

  it("o'xshash bo'lak yo'q bo'lsa — LLM chaqirilmaydi, 'topilmadi' qaytadi", async () => {
    const { service, chat } = setup([makeChunk({ similarity: 0.3 })], {});
    const res = await service.ask({ userId: USER.id, question: "Direktor kim?" });
    expect(res).toEqual({ found: false, answer: NOT_FOUND_MESSAGE.latin, sources: [] });
    expect(chat.generateJson).not.toHaveBeenCalled();
  });

  it("hujjat umuman bo'lmasa ham 'topilmadi'", async () => {
    const { service } = setup([], {});
    expect((await service.ask({ userId: USER.id, question: "Nimadir?" })).found).toBe(false);
  });

  it("model found=false desa — 'topilmadi' (model matni ishlatilmaydi)", async () => {
    const { service } = setup([p2], { found: false, answer: "Menimcha direktor Aliyev", sourceNumbers: [] });
    const res = await service.ask({ userId: USER.id, question: "Direktor kim?" });
    expect(res).toEqual({ found: false, answer: NOT_FOUND_MESSAGE.latin, sources: [] });
  });

  it("model found=true deb manba ko'rsatmasa — to'qilgan javob deb rad etiladi", async () => {
    const { service } = setup([p2], { found: true, answer: "To'qilgan javob", sourceNumbers: [] });
    expect((await service.ask({ userId: USER.id, question: "Savol?" })).found).toBe(false);
  });

  it("model mavjud bo'lmagan manba raqamini bersa — rad etiladi", async () => {
    const { service } = setup([p2], { found: true, answer: "Javob", sourceNumbers: [7] });
    expect((await service.ask({ userId: USER.id, question: "Savol?" })).found).toBe(false);
  });

  it("kirill savolga kirill 'topilmadi' xabari", async () => {
    const { service } = setup([], {});
    const res = await service.ask({ userId: USER.id, question: "Директор ким?" });
    expect(res.answer).toBe(NOT_FOUND_MESSAGE.cyrillic);
  });

  it("documentIds qidiruvga uzatiladi", async () => {
    const { service, search } = setup([], {});
    await service.ask({ userId: USER.id, question: "Savol?", documentIds: ["d1"] });
    expect(search.search).toHaveBeenCalledWith({ userId: USER.id, query: "Savol?", documentIds: ["d1"] });
  });

  it("model noto'g'ri format qaytarsa — UPSTREAM_ERROR", async () => {
    const { service } = setup([p2], { answer: 1 });
    await expect(service.ask({ userId: USER.id, question: "Savol?" })).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });
  });

  it("faqat chegaradan o'tgan bo'laklar promptga kiradi", async () => {
    const { service, chat } = setup([p2, makeChunk({ content: "KERAKSIZ", similarity: 0.2 })], {
      found: true,
      answer: "21 kun",
      sourceNumbers: [1],
    });
    await service.ask({ userId: USER.id, question: "Ta'til?" });
    const { prompt } = vi.mocked(chat.generateJson).mock.calls[0]![0];
    expect(prompt).not.toContain("KERAKSIZ");
  });
});

describe("yordamchi funksiyalar", () => {
  it("filterRelevant chegarani qo'llaydi", () => {
    expect(filterRelevant([p2, p3], 0.7)).toEqual([p2]);
  });

  it("resolveSources takror va noto'g'ri raqamlarni tashlaydi", () => {
    const sources = resolveSources([2, 2, 0, 9, 1], [p2, p3]);
    expect(sources.map((s) => s.page)).toEqual([3, 2]);
  });

  it("resolveSources uzun matnni qisqartiradi", () => {
    const [s] = resolveSources([1], [makeChunk({ content: "a".repeat(500) })]);
    expect(s!.snippet.length).toBeLessThanOrEqual(241);
  });

  it("parseModelAnswer to'g'ri tuzilmani qabul qiladi", () => {
    expect(parseModelAnswer({ found: true, answer: "x", sourceNumbers: [1] })).toEqual({
      found: true,
      answer: "x",
      sourceNumbers: [1],
    });
    expect(() => parseModelAnswer({ found: "ha" })).toThrow();
  });
});

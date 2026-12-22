import { describe, expect, it } from "vitest";
import { fakeChat } from "../test/fakes";
import { createOcrService } from "./ocrService";

const bytes = new Uint8Array([1]);

describe("ocrService.readPdf", () => {
  it("sahifalarni qaytaradi, mavjud bo'lmagan sahifa raqamini tashlaydi", async () => {
    const chat = fakeChat({ pages: [{ page: 1, text: "bir" }, { page: 9, text: "to'qima" }] });
    expect(await createOcrService(chat).readPdf(bytes, 2)).toEqual([{ page: 1, text: "bir" }]);
  });

  it("juda uzun yoki katta PDF uchun Gemini chaqirilmaydi", async () => {
    const chat = fakeChat({});
    await expect(createOcrService(chat).readPdf(bytes, 16)).rejects.toMatchObject({ code: "EMPTY_DOCUMENT" });
    await expect(createOcrService(chat).readPdf(new Uint8Array(15 * 1024 * 1024), 1)).rejects.toMatchObject({ code: "EMPTY_DOCUMENT" });
    expect(chat.generateJson).not.toHaveBeenCalled();
  });

  it("noto'g'ri formatda UPSTREAM_ERROR", async () => {
    await expect(createOcrService(fakeChat({ x: 1 })).readPdf(bytes, 1)).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });
  });
});

import { describe, expect, it } from "vitest";
import { cyrillicToLatin, detectScript, normalizeApostrophes, normalizeForEmbedding } from "./transliterate";

describe("cyrillicToLatin", () => {
  it.each([
    ["ўқитувчи", "o'qituvchi"],
    ["ғишт", "g'isht"],
    ["ҳужжат", "hujjat"],
    ["чой", "choy"],
    ["ёшлар", "yoshlar"],
    ["юлдуз", "yulduz"],
    ["ярим", "yarim"],
    ["маъно", "ma'no"],
    ["Тошкент", "Toshkent"],
  ])("%s → %s", (cyr, lat) => {
    expect(cyrillicToLatin(cyr)).toBe(lat);
  });

  it("'е' so'z boshida va unlidan keyin 'ye', undoshdan keyin 'e'", () => {
    expect(cyrillicToLatin("ер")).toBe("yer");
    expect(cyrillicToLatin("оила ер")).toBe("oila yer");
    expect(cyrillicToLatin("келди")).toBe("keldi");
    expect(cyrillicToLatin("шоир ешитди")).toBe("shoir yeshitdi");
  });

  it("'ц' unlidan keyin 'ts', boshqa joyda 's'", () => {
    expect(cyrillicToLatin("цирк")).toBe("sirk");
    expect(cyrillicToLatin("милиция")).toBe("militsiya");
    expect(cyrillicToLatin("акция")).toBe("aksiya");
  });

  it("katta harflarni saqlaydi", () => {
    expect(cyrillicToLatin("Шаҳар")).toBe("Shahar");
    expect(cyrillicToLatin("ШАҲАР")).toBe("SHAHAR");
    expect(cyrillicToLatin("Ўзбекистон")).toBe("O'zbekiston");
  });

  it("lotin matn va raqamlarni o'zgartirmaydi", () => {
    expect(cyrillicToLatin("Ta'til 21 kun, 2026-yil")).toBe("Ta'til 21 kun, 2026-yil");
  });
});

describe("normalizeApostrophes", () => {
  it("o'/g' dagi turli belgilarni bitta apostrofga keltiradi", () => {
    expect(normalizeApostrophes("oʻqish gʻisht o‘g’il o`rin")).toBe("o'qish g'isht o'g'il o'rin");
  });
});

describe("normalizeForEmbedding", () => {
  it("kirill va lotin variantlar bir xil natija beradi", () => {
    expect(normalizeForEmbedding("Таътил неча кун?")).toBe(normalizeForEmbedding("Ta’til necha kun?"));
  });

  it("ortiqcha bo'shliqlarni olib tashlaydi", () => {
    expect(normalizeForEmbedding("  bir\n\n  ikki\t uch ")).toBe("bir ikki uch");
  });
});

describe("detectScript", () => {
  it("asosan kirill matnni aniqlaydi", () => {
    expect(detectScript("Таътил неча кун?")).toBe("cyrillic");
  });
  it("lotin va aralash (lotin ko'p) matn — latin", () => {
    expect(detectScript("Ta'til necha kun?")).toBe("latin");
    expect(detectScript("PDF hujjatda таътил")).toBe("latin");
  });
  it("harfsiz matn uchun default latin", () => {
    expect(detectScript("123?")).toBe("latin");
  });
});

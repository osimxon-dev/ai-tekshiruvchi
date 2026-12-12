import { describe, expect, it } from "vitest";
import { chunkPages, cleanText, findBreakPoint, splitText } from "./chunking";

const sentence = (i: number) => `Bu ${i}-gap bo'lib, unda muhim ma'lumot bor. `;
const longText = (n: number) => Array.from({ length: n }, (_, i) => sentence(i)).join("");

describe("cleanText", () => {
  it("bo'shliqlarni siqadi, paragraflarni saqlaydi", () => {
    expect(cleanText("  a   b \r\n\r\n\r\n\r\n c\t d  ")).toBe("a b\n\nc d");
  });
});

describe("findBreakPoint", () => {
  it("paragraf chegarasini gapdan ustun qo'yadi", () => {
    const text = "Birinchi gap. Ikkinchi\n\nUchinchi gap";
    expect(text.slice(0, findBreakPoint(text, 5, text.length - 1))).toBe("Birinchi gap. Ikkinchi\n\n");
  });
  it("chegara topilmasa maxEnd qaytaradi", () => {
    expect(findBreakPoint("abcdefghij", 2, 8)).toBe(8);
  });
});

describe("splitText", () => {
  it("qisqa matnni bitta bo'lak qiladi, bo'sh matn — bo'laksiz", () => {
    expect(splitText("qisqa", 100, 10)).toEqual(["qisqa"]);
    expect(splitText("", 100, 10)).toEqual([]);
  });

  it("bo'laklar maxChars dan oshmaydi va matnni to'liq qamraydi", () => {
    const text = longText(60);
    const pieces = splitText(text, 300, 50);
    expect(pieces.length).toBeGreaterThan(1);
    for (const p of pieces) expect(p.length).toBeLessThanOrEqual(300);
    for (let i = 0; i < 60; i++) expect(pieces.some((p) => p.includes(`Bu ${i}-gap`))).toBe(true);
  });

  it("qo'shni bo'laklar orasida overlap bor", () => {
    const pieces = splitText(longText(30), 300, 80);
    const tail = pieces[0]!.slice(-30);
    expect(pieces[1]!.includes(tail.trim().split(" ").slice(-2).join(" "))).toBe(true);
  });

  it("gap chegarasida kesadi (so'z o'rtasida emas)", () => {
    const pieces = splitText(longText(30), 300, 0);
    for (const p of pieces.slice(0, -1)) expect(p.endsWith(".")).toBe(true);
  });

  it("noto'g'ri parametrlarda xato beradi", () => {
    expect(() => splitText("abc", 0, 0)).toThrow();
    expect(() => splitText("abc", 10, 10)).toThrow();
  });

  it("bo'shliqsiz uzun matnda ham cheksiz siklga tushmaydi", () => {
    const pieces = splitText("x".repeat(1000), 300, 50);
    expect(pieces.length).toBeGreaterThanOrEqual(4);
    expect(pieces.every((p) => p.length <= 300)).toBe(true);
  });
});

describe("chunkPages", () => {
  it("har bir bo'lak o'z sahifa raqamini saqlaydi va index ketma-ket", () => {
    const chunks = chunkPages(
      [
        { page: 1, text: longText(40) },
        { page: 2, text: "Ikkinchi sahifa matni." },
        { page: 3, text: "   " },
      ],
      { chunkSizeTokens: 100, overlapTokens: 10 },
    );
    expect(chunks.map((c) => c.index)).toEqual(chunks.map((_, i) => i));
    expect(chunks.at(-1)).toMatchObject({ page: 2, content: "Ikkinchi sahifa matni." });
    expect(chunks.filter((c) => c.page === 1).length).toBeGreaterThan(1);
    expect(chunks.some((c) => c.page === 3)).toBe(false);
  });

  it("sahifasiz format uchun page = null", () => {
    expect(chunkPages([{ page: null, text: "Matn" }], { chunkSizeTokens: 500, overlapTokens: 50 })).toEqual([
      { index: 0, page: null, content: "Matn" },
    ]);
  });
});

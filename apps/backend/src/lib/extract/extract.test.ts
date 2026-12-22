import { Document, Packer, Paragraph } from "docx";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { AppError } from "../errors";
import { detectFileKind, extractPages } from "./index";
import { extractTxtPages } from "./txt";

async function makePdf(pages: string[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const text of pages) pdf.addPage().drawText(text, { x: 50, y: 700, size: 12, font });
  return pdf.save();
}

describe("detectFileKind", () => {
  it("kengaytma bo'yicha aniqlaydi (katta-kichik harf farqsiz)", () => {
    expect(detectFileKind("Qoidalar.PDF")).toBe("pdf");
    expect(detectFileKind("hisobot.docx")).toBe("docx");
    expect(detectFileKind("eslatma.txt")).toBe("txt");
  });
  it("qo'llab-quvvatlanmaydigan formatda tushunarli xato", () => {
    expect(() => detectFileKind("rasm.png")).toThrow(AppError);
    expect(() => detectFileKind("eski.doc")).toThrow(/docx/);
  });
  it("magic bytes kengaytmaga mos kelmasa UNSUPPORTED_FILE", () => {
    expect(() => detectFileKind("soxta.pdf", new TextEncoder().encode("bu pdf emas"))).toThrow(/mos kelmaydi/);
    expect(() => detectFileKind("soxta.docx", new TextEncoder().encode("bu zip emas"))).toThrow(/mos kelmaydi/);
    expect(() => detectFileKind("binar.txt", new Uint8Array([0x61, 0x00, 0x62]))).toThrow(/mos kelmaydi/);
    expect(() => detectFileKind("aslida-pdf.txt", new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toThrow(/mos kelmaydi/);
  });
});

describe("extractTxtPages", () => {
  it("UTF-8 BOM ni olib tashlaydi, sahifasiz bo'lsa page = null", () => {
    const bytes = new TextEncoder().encode("﻿Salom, dunyo! Ўзбек");
    expect(extractTxtPages(bytes)).toEqual([{ page: null, text: "Salom, dunyo! Ўзбек" }]);
  });
  it("form-feed bo'yicha sahifalarga bo'ladi", () => {
    const bytes = new TextEncoder().encode("birinchi\fikkinchi");
    expect(extractTxtPages(bytes)).toEqual([
      { page: 1, text: "birinchi" },
      { page: 2, text: "ikkinchi" },
    ]);
  });
  it("null-bayt bo'lsa UNSUPPORTED_FILE", () => {
    expect(() => extractTxtPages(new Uint8Array([0x41, 0x00]))).toThrow(AppError);
  });

  it("eski Windows (windows-1251) va UTF-16 fayllarni o'qiydi", () => {
    expect(extractTxtPages(new Uint8Array([0xd1, 0xe0, 0xeb, 0xee, 0xec]))[0]!.text).toBe("Салом");
    const utf16 = new Uint8Array([0xff, 0xfe, 0x21, 0x04, 0x30, 0x04]);
    expect(detectFileKind("a.txt", utf16)).toBe("txt");
    expect(extractTxtPages(utf16)[0]!.text).toBe("Са");
  });
});

describe("extractPages", () => {
  it("PDF dan matnni sahifa raqami bilan ajratadi", async () => {
    const pages = await extractPages("pdf", await makePdf(["Ish vaqti 9:00 dan", "Ta'til 21 kun"]));
    expect(pages).toHaveLength(2);
    expect(pages[0]).toMatchObject({ page: 1 });
    expect(pages[0]!.text).toContain("Ish vaqti");
    expect(pages[1]).toMatchObject({ page: 2 });
    expect(pages[1]!.text).toContain("21 kun");
  });

  it("DOCX dan matn ajratadi (page = null)", async () => {
    const doc = new Document({ sections: [{ children: [new Paragraph("Masofaviy ish haftasiga 2 kun.")] }] });
    const bytes = new Uint8Array(await Packer.toBuffer(doc));
    const pages = await extractPages("docx", bytes);
    expect(pages).toHaveLength(1);
    expect(pages[0]!.page).toBeNull();
    expect(pages[0]!.text).toContain("Masofaviy ish haftasiga 2 kun.");
  });

  it("buzilgan faylda AppError qaytaradi", async () => {
    await expect(extractPages("pdf", new TextEncoder().encode("bu pdf emas"))).rejects.toMatchObject({
      code: "UNSUPPORTED_FILE",
    });
  });
});

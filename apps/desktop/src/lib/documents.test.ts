import type { DocumentDto } from "@hujjat/shared";
import { describe, expect, it } from "vitest";
import { describeDocument, isSupportedFile, keepSelection } from "./documents";

const doc: DocumentDto = {
  id: "d1",
  name: "a.pdf",
  mimeType: "application/pdf",
  pageCount: 3,
  chunkCount: 3,
  status: "ready",
  createdAt: "2026-12-14T00:00:00.000Z",
};

describe("isSupportedFile", () => {
  it("faqat ruxsat etilgan formatlar (katta harf ham)", () => {
    for (const name of ["a.pdf", "b.DOCX", "c.d.txt", "e.md", "f.csv"]) expect(isSupportedFile(name)).toBe(true);
    for (const name of ["a.exe", "pdf", "a.doc"]) expect(isSupportedFile(name)).toBe(false);
  });
});

describe("describeDocument", () => {
  it("holatni o'zbekcha ko'rsatadi", () => {
    expect(describeDocument(doc)).toBe("Tayyor · 3 sahifa");
    expect(describeDocument({ ...doc, pageCount: null })).toBe("Tayyor");
    expect(describeDocument({ ...doc, status: "failed" })).toBe("Indekslashda xato");
    expect(describeDocument({ ...doc, status: "processing" })).toBe("Indekslanmoqda…");
  });
});

describe("keepSelection", () => {
  it("o'chirilgan yoki tayyor bo'lmagan hujjat tanlovdan chiqadi", () => {
    expect(keepSelection("d1", [doc])).toBe("d1");
    expect(keepSelection("d1", [])).toBeNull();
    expect(keepSelection("d1", [{ ...doc, status: "processing" }])).toBeNull();
  });
});

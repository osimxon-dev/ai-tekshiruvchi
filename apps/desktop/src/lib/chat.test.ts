import type { SourceRef } from "@hujjat/shared";
import { describe, expect, it } from "vitest";
import { formatSource, uniqueSources } from "./chat";

const source: SourceRef = { documentId: "d", documentName: "a.pdf", page: 2, chunkIndex: 0, snippet: "…", similarity: 0.8 };

describe("formatSource", () => {
  it("sahifa bo'lsa ko'rsatadi, bo'lmasa faqat nom", () => {
    expect(formatSource(source)).toBe("a.pdf, 2-sahifa");
    expect(formatSource({ ...source, page: null })).toBe("a.pdf");
  });
});

describe("uniqueSources", () => {
  it("bir xil hujjat va sahifa bir marta chiqadi", () => {
    const result = uniqueSources([source, { ...source, chunkIndex: 1 }, { ...source, page: 3 }]);
    expect(result.map((s) => s.page)).toEqual([2, 3]);
  });
});

import { describe, expect, it } from "vitest";
import { fakeChunkRepo, fakeEmbeddings, makeChunk, USER } from "../test/fakes";
import { createSearchService } from "./searchService";

describe("searchService.search", () => {
  it("savolni lotinga keltirib embedding qiladi va top-K bo'yicha qidiradi", async () => {
    const chunks = fakeChunkRepo([makeChunk({ similarity: 0.6 }), makeChunk({ id: "z", similarity: 0.9 })]);
    const embeddings = fakeEmbeddings();
    const service = createSearchService({ chunks, embeddings, defaultLimit: 5 });

    const results = await service.search({ userId: USER.id, query: "Таътил неча кун?", documentIds: ["d1"] });

    expect(embeddings.embedQuery).toHaveBeenCalledWith("Ta'til necha kun?");
    expect(chunks.match).toHaveBeenCalledWith({
      userId: USER.id,
      embedding: [0.5, 0.5, 0.5, 0.5],
      documentIds: ["d1"],
      limit: 5,
    });
    expect(results.map((r) => r.similarity)).toEqual([0.9, 0.6]);
  });

  it("limit berilsa default o'rniga ishlatiladi", async () => {
    const chunks = fakeChunkRepo();
    const service = createSearchService({ chunks, embeddings: fakeEmbeddings(), defaultLimit: 5 });
    await service.search({ userId: USER.id, query: "savol", limit: 2 });
    expect(chunks.match).toHaveBeenCalledWith(expect.objectContaining({ limit: 2 }));
  });
});

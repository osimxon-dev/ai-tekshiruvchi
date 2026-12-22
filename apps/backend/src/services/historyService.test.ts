import { describe, expect, it, vi } from "vitest";
import { USER } from "../test/fakes";
import { createHistoryService } from "./historyService";

describe("historyService", () => {
  it("savol va javobni (manbalar bilan) tarixga yozadi", async () => {
    const repo = { append: vi.fn(async () => undefined), recent: vi.fn(async () => []), clear: vi.fn(async () => undefined) };
    const sources = [{ documentId: "d", documentName: "a.pdf", page: 2, chunkIndex: 0, snippet: "s", similarity: 0.8 }];
    await createHistoryService(repo).recordExchange(USER.id, "Savol?", { found: true, answer: "Javob", sources });
    expect(repo.append).toHaveBeenCalledWith(USER.id, [
      { role: "user", content: "Savol?" },
      { role: "assistant", content: "Javob", sources },
    ]);
  });

  it("tarixni tozalaydi", async () => {
    const repo = { append: vi.fn(), recent: vi.fn(async () => []), clear: vi.fn(async () => undefined) };
    await createHistoryService(repo).clear(USER.id);
    expect(repo.clear).toHaveBeenCalledWith(USER.id);
  });
});

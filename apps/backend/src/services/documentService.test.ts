import { describe, expect, it, vi } from "vitest";
import { silentLogger } from "../lib/logger";
import { DOC_ID, fakeChunkRepo, fakeDocumentRepo, fakeStorage, makeChunk, makeDocument, USER } from "../test/fakes";
import { createDocumentService, toDocumentDto } from "./documentService";

function setup() {
  const deps = { documents: fakeDocumentRepo(), chunks: fakeChunkRepo([makeChunk({ content: "bir" }), makeChunk({ content: "ikki" })]), storage: fakeStorage(), logger: silentLogger };
  return { deps, service: createDocumentService(deps) };
}

describe("toDocumentDto", () => {
  it("storage yo'lini va userId ni tashqariga chiqarmaydi", () => {
    const dto = toDocumentDto(makeDocument());
    expect(dto).not.toHaveProperty("storagePath");
    expect(dto).not.toHaveProperty("userId");
    expect(dto).toMatchObject({ id: DOC_ID, name: "qoidalar.pdf" });
  });
});

describe("documentService", () => {
  it("foydalanuvchi hujjatlarini ro'yxatlaydi", async () => {
    const { service } = setup();
    expect(await service.list(USER.id)).toEqual([expect.objectContaining({ id: DOC_ID, status: "ready" })]);
  });

  it("hujjatni bazadan va storage'dan o'chiradi", async () => {
    const { deps, service } = setup();
    await service.remove(USER.id, DOC_ID);
    expect(deps.documents.delete).toHaveBeenCalledWith(USER.id, DOC_ID);
    expect(deps.storage.remove).toHaveBeenCalledWith(`${USER.id}/x.pdf`);
  });

  it("boshqa foydalanuvchining hujjati — NOT_FOUND", async () => {
    const { deps, service } = setup();
    vi.mocked(deps.documents.findForUser).mockResolvedValueOnce(null);
    await expect(service.remove(USER.id, DOC_ID)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(deps.documents.delete).not.toHaveBeenCalled();
  });

  it("storage xatosi o'chirishni buzmaydi", async () => {
    const { deps, service } = setup();
    vi.mocked(deps.storage.remove).mockRejectedValueOnce(new Error("network"));
    await expect(service.remove(USER.id, DOC_ID)).resolves.toBeUndefined();
  });

  it("getText matnni beradi; tayyor bo'lmagan yoki begona hujjatga NOT_FOUND", async () => {
    const { deps, service } = setup();
    vi.mocked(deps.documents.findForUser).mockResolvedValueOnce(makeDocument({ status: "ready", chunkCount: 201 }));
    expect(await service.getText(USER.id, DOC_ID)).toEqual({ name: "qoidalar.pdf", text: "bir\n\nikki", truncated: true });
    vi.mocked(deps.documents.findForUser).mockResolvedValueOnce(null);
    await expect(service.getText(USER.id, DOC_ID)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(service.getText(USER.id, DOC_ID)).rejects.toMatchObject({ code: "NOT_FOUND" }); // processing
  });

  it("failStale 15 daqiqadan eski ishlarni yopadi va baza xatosida yiqilmaydi", async () => {
    const { deps, service } = setup();
    await service.failStale();
    const before = vi.mocked(deps.documents.failStale).mock.calls[0]![0];
    expect(Date.now() - before.getTime()).toBeGreaterThanOrEqual(15 * 60_000);
    vi.mocked(deps.documents.failStale).mockRejectedValue(new Error("db"));
    await expect(service.failStale()).resolves.toBeUndefined();
  });
});

import { describe, expect, it, vi } from "vitest";
import { silentLogger } from "../lib/logger";
import { DOC_ID, fakeDocumentRepo, fakeStorage, makeDocument, USER } from "../test/fakes";
import { createDocumentService, toDocumentDto } from "./documentService";

function setup() {
  const deps = { documents: fakeDocumentRepo(), storage: fakeStorage(), logger: silentLogger };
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
});

import { describe, expect, it, vi } from "vitest";
import { DOC_ID, fakeDocumentRepo, fakeUserRepo, makeDocument, USER } from "../test/fakes";
import { createSelectionService } from "./selectionService";

function setup() {
  const users = fakeUserRepo();
  const documents = fakeDocumentRepo();
  return { users, documents, service: createSelectionService({ users, documents }) };
}

describe("selectionService.select", () => {
  it("o'z va tayyor hujjatini tanlaydi", async () => {
    const { users, documents, service } = setup();
    vi.mocked(documents.findForUser).mockResolvedValueOnce(makeDocument({ status: "ready" }));
    await service.select(USER.id, DOC_ID);
    expect(documents.findForUser).toHaveBeenCalledWith(USER.id, DOC_ID);
    expect(users.setSelectedDocumentId).toHaveBeenCalledWith(USER.id, DOC_ID);
  });

  it("boshqa foydalanuvchining hujjati — NOT_FOUND, tanlov o'zgarmaydi", async () => {
    const { users, documents, service } = setup();
    vi.mocked(documents.findForUser).mockResolvedValueOnce(null);
    await expect(service.select(USER.id, DOC_ID)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(users.setSelectedDocumentId).not.toHaveBeenCalled();
  });

  it("tayyor bo'lmagan hujjat tanlanmaydi", async () => {
    const { documents, service } = setup();
    vi.mocked(documents.findForUser).mockResolvedValueOnce(makeDocument({ status: "failed" }));
    await expect(service.select(USER.id, DOC_ID)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("null — tanlovni bekor qiladi", async () => {
    const { users, service } = setup();
    await service.select(USER.id, null);
    expect(users.setSelectedDocumentId).toHaveBeenCalledWith(USER.id, null);
  });
});

describe("selectionService.getSelected", () => {
  it("tanlov yo'q bo'lsa null", async () => {
    expect(await setup().service.getSelected(USER.id)).toBeNull();
  });

  it("tanlangan tayyor hujjatni DTO ko'rinishida qaytaradi", async () => {
    const { users, documents, service } = setup();
    vi.mocked(users.getSelectedDocumentId).mockResolvedValueOnce(DOC_ID);
    vi.mocked(documents.findForUser).mockResolvedValueOnce(makeDocument({ status: "ready" }));
    expect(await service.getSelected(USER.id)).toMatchObject({ id: DOC_ID, status: "ready" });
  });

  it("tanlangan hujjat o'chirilgan bo'lsa null", async () => {
    const { users, documents, service } = setup();
    vi.mocked(users.getSelectedDocumentId).mockResolvedValueOnce(DOC_ID);
    vi.mocked(documents.findForUser).mockResolvedValueOnce(null);
    expect(await service.getSelected(USER.id)).toBeNull();
  });
});

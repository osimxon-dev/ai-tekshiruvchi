import { describe, expect, it, vi } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { AppError } from "../lib/errors";
import { silentLogger } from "../lib/logger";
import { DOC_ID, fakeChunkRepo, fakeDocumentRepo, fakeEmbeddings, fakeStorage, USER } from "../test/fakes";
import { buildStoragePath, createIndexingService, embedChunks, prepareDocument } from "./indexingService";

const chunkOptions = { chunkSizeTokens: 500, overlapTokens: 50 };
const txt = (name: string, text: string) => ({ name, mimeType: "text/plain", bytes: new TextEncoder().encode(text) });

function setup() {
  const deps = {
    documents: fakeDocumentRepo(),
    chunks: fakeChunkRepo(),
    storage: fakeStorage(),
    embeddings: fakeEmbeddings(),
    logger: silentLogger,
    chunkOptions,
  };
  return { deps, service: createIndexingService(deps) };
}

describe("buildStoragePath", () => {
  it("original nom (kirill) ishlatilmaydi — faqat ASCII kalit", () => {
    expect(buildStoragePath("u1", "pdf", "abc")).toBe("u1/abc.pdf");
    expect(buildStoragePath("u1", "docx")).toMatch(/^u1\/[0-9a-f-]{36}\.docx$/);
  });
});

describe("prepareDocument", () => {
  it("TXT ni bo'laklarga ajratadi, sahifasiz bo'lsa pageCount = null", async () => {
    const prepared = await prepareDocument(txt("a.txt", "Salom dunyo."), chunkOptions);
    expect(prepared).toEqual({ kind: "txt", pageCount: null, chunks: [{ index: 0, page: null, content: "Salom dunyo." }] });
  });

  it("bo'sh fayl va matnsiz hujjatda EMPTY_DOCUMENT", async () => {
    await expect(prepareDocument(txt("a.txt", ""), chunkOptions)).rejects.toMatchObject({ code: "EMPTY_DOCUMENT" });
    await expect(prepareDocument(txt("a.txt", "   \n  "), chunkOptions)).rejects.toMatchObject({ code: "EMPTY_DOCUMENT" });
  });

  it("matnsiz PDF OCR dan o'tadi; matnli PDF uchun OCR chaqirilmaydi", async () => {
    const pdf = async (text?: string) => {
      const doc = await PDFDocument.create();
      const page = doc.addPage();
      if (text) page.drawText(text, { font: await doc.embedFont(StandardFonts.Helvetica) });
      return { name: "skan.pdf", mimeType: "application/pdf", bytes: await doc.save() };
    };
    const ocr = { readPdf: vi.fn(async () => [{ page: 1, text: "Skandan matn" }]) };
    expect(await prepareDocument(await pdf(), chunkOptions, ocr)).toEqual({
      kind: "pdf",
      pageCount: 1,
      chunks: [{ index: 0, page: 1, content: "Skandan matn" }],
    });
    await prepareDocument(await pdf("Oddiy matn"), chunkOptions, ocr);
    expect(ocr.readPdf).toHaveBeenCalledOnce();
  });

  it("qo'llab-quvvatlanmaydigan format", async () => {
    await expect(prepareDocument(txt("rasm.png", "x"), chunkOptions)).rejects.toBeInstanceOf(AppError);
  });
});

describe("embedChunks", () => {
  it("kirill matnni lotinga keltirib embedding qiladi", async () => {
    const embeddings = fakeEmbeddings();
    await embedChunks(embeddings, "Қоидалар.txt", [{ index: 0, page: null, content: "Таътил 21 кун" }]);
    expect(embeddings.embedDocuments).toHaveBeenCalledWith([{ title: "Qoidalar.txt", text: "Ta'til 21 kun" }]);
  });
});

describe("indexingService.indexDocument", () => {
  it("fayl → storage → hujjat → bo'laklar (asl matn bilan) → ready", async () => {
    const { deps, service } = setup();
    const doc = await service.indexDocument(USER.id, txt("Қоидалар.txt", "Таътил 21 кун."));

    expect(deps.storage.upload).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^${USER.id}/.+\\.txt$`)), expect.any(Uint8Array), "text/plain");
    expect(deps.documents.create).toHaveBeenCalledWith(expect.objectContaining({ userId: USER.id, name: "Қоидалар.txt", pageCount: null }));
    expect(deps.chunks.insertMany).toHaveBeenCalledWith([
      { index: 0, page: null, content: "Таътил 21 кун.", documentId: DOC_ID, userId: USER.id, embedding: [0.5, 0.5, 0.5, 0.5] },
    ]);
    expect(deps.documents.markReady).toHaveBeenCalledWith(DOC_ID, 1);
    expect(doc.status).toBe("ready");
  });

  it("embedding xatosida hujjat 'failed' deb belgilanadi va xato qaytadi", async () => {
    const { deps, service } = setup();
    vi.mocked(deps.embeddings.embedDocuments).mockRejectedValueOnce(new AppError("UPSTREAM_BUSY", "band"));
    await expect(service.indexDocument(USER.id, txt("a.txt", "matn"))).rejects.toMatchObject({ code: "UPSTREAM_BUSY" });
    expect(deps.documents.markFailed).toHaveBeenCalledWith(DOC_ID, "band");
    expect(deps.chunks.insertMany).not.toHaveBeenCalled();
  });

  it("matn ajratib bo'lmasa hech narsa saqlanmaydi", async () => {
    const { deps, service } = setup();
    await expect(service.indexDocument(USER.id, txt("a.txt", ""))).rejects.toBeInstanceOf(AppError);
    expect(deps.storage.upload).not.toHaveBeenCalled();
    expect(deps.documents.create).not.toHaveBeenCalled();
  });

  it("MAX_UPLOAD_MB dan katta fayl va soxta magic bytes rad etiladi", async () => {
    const deps = {
      documents: fakeDocumentRepo(),
      chunks: fakeChunkRepo(),
      storage: fakeStorage(),
      embeddings: fakeEmbeddings(),
      logger: silentLogger,
      chunkOptions,
      maxUploadBytes: 10,
    };
    const service = createIndexingService(deps);
    await expect(service.indexDocument(USER.id, txt("a.txt", "01234567890"))).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
    });
    await expect(service.indexDocument(USER.id, txt("soxta.pdf", "matn"))).rejects.toMatchObject({
      code: "UNSUPPORTED_FILE",
    });
    expect(deps.storage.upload).not.toHaveBeenCalled();
  });
});

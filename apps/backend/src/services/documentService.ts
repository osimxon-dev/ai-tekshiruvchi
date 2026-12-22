import type { DocumentDto } from "@hujjat/shared";
import type { ChunkRepository, DocumentRepository, StorageRepository } from "../repositories";
import type { DocumentRecord } from "../types";
import { AppError } from "../lib/errors";
import type { Logger } from "../lib/logger";

export interface DocumentService {
  list(userId: string): Promise<DocumentDto[]>;
  remove(userId: string, documentId: string): Promise<void>;
  /** Hujjat matni (juda uzun bo'lsa boshi). Begona yoki tayyor bo'lmagan hujjat uchun NOT_FOUND. */
  getText(userId: string, documentId: string): Promise<{ name: string; text: string; truncated: boolean }>;
  /** Server qayta ishga tushganda yarim yo'lda qolgan indekslashlarni yopadi. Xato tashlamaydi. */
  failStale(): Promise<void>;
}

/** Eng uzun indekslashdan ancha ko'p: ishlab turgan jarayonga tegmaslik uchun. */
const STALE_AFTER_MS = 15 * 60_000;

export interface DocumentDeps {
  documents: DocumentRepository;
  chunks: Pick<ChunkRepository, "listContents">;
  storage: StorageRepository;
  logger: Logger;
}

/** ~100 ming token: bepul Gemini kalitining daqiqalik token limitiga sig'adi. */
const MAX_TEXT_CHUNKS = 200;

/** Ichki yozuvni API javobiga aylantiradi (storage yo'li tashqariga chiqmaydi). */
export function toDocumentDto(doc: DocumentRecord): DocumentDto {
  return {
    id: doc.id,
    name: doc.name,
    mimeType: doc.mimeType,
    pageCount: doc.pageCount,
    chunkCount: doc.chunkCount,
    status: doc.status,
    createdAt: doc.createdAt,
  };
}

export function createDocumentService(deps: DocumentDeps): DocumentService {
  return {
    async list(userId) {
      return (await deps.documents.listByUser(userId)).map(toDocumentDto);
    },
    async getText(userId, documentId) {
      const doc = await deps.documents.findForUser(userId, documentId);
      if (!doc || doc.status !== "ready") throw new AppError("NOT_FOUND", "Hujjat topilmadi.");
      const parts = await deps.chunks.listContents(userId, doc.id, MAX_TEXT_CHUNKS);
      return { name: doc.name, text: parts.join("\n\n"), truncated: doc.chunkCount > MAX_TEXT_CHUNKS };
    },
    async failStale() {
      try {
        const count = await deps.documents.failStale(new Date(Date.now() - STALE_AFTER_MS));
        if (count > 0) deps.logger.warn("stale documents marked failed", { count });
      } catch (err) {
        deps.logger.warn("stale document cleanup failed", { error: String(err) });
      }
    },
    async remove(userId, documentId) {
      const doc = await deps.documents.findForUser(userId, documentId);
      if (!doc) throw new AppError("NOT_FOUND", "Hujjat topilmadi.");
      await deps.documents.delete(userId, doc.id); // bo'laklar CASCADE bilan o'chadi
      await deps.storage.remove(doc.storagePath).catch((err: unknown) => {
        // Baza toza — storage'dagi qoldiq faylni logga yozamiz, foydalanuvchiga xato bermaymiz
        deps.logger.warn("storage cleanup failed", { path: doc.storagePath, error: String(err) });
      });
    },
  };
}

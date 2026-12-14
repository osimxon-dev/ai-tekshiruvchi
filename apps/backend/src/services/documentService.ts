import type { DocumentDto } from "@hujjat/shared";
import type { DocumentRepository, StorageRepository } from "../repositories";
import type { DocumentRecord } from "../types";
import { AppError } from "../lib/errors";
import type { Logger } from "../lib/logger";

export interface DocumentService {
  list(userId: string): Promise<DocumentDto[]>;
  remove(userId: string, documentId: string): Promise<void>;
}

export interface DocumentDeps {
  documents: DocumentRepository;
  storage: StorageRepository;
  logger: Logger;
}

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

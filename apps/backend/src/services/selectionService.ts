import type { DocumentDto } from "@hujjat/shared";
import type { DocumentRepository, UserRepository } from "../repositories";
import { AppError } from "../lib/errors";
import { toDocumentDto } from "./documentService";

export interface SelectionService {
  /** Tanlangan va tayyor hujjat; o'chirilgan yoki tayyor bo'lmasa null. */
  getSelected(userId: string): Promise<DocumentDto | null>;
  /** null — tanlovni bekor qiladi. Hujjat shu foydalanuvchiniki va tayyor bo'lishi shart. */
  select(userId: string, documentId: string | null): Promise<void>;
}

export function createSelectionService(deps: { users: UserRepository; documents: DocumentRepository }): SelectionService {
  return {
    async getSelected(userId) {
      const id = await deps.users.getSelectedDocumentId(userId);
      if (!id) return null;
      const doc = await deps.documents.findForUser(userId, id);
      return doc && doc.status === "ready" ? toDocumentDto(doc) : null;
    },
    async select(userId, documentId) {
      if (documentId === null) return deps.users.setSelectedDocumentId(userId, null);
      const doc = await deps.documents.findForUser(userId, documentId);
      if (!doc) throw new AppError("NOT_FOUND", "Hujjat topilmadi.");
      if (doc.status !== "ready") {
        throw new AppError("VALIDATION_ERROR", "Bu hujjat hali tayyor emas yoki indekslashda xato bo'lgan.");
      }
      await deps.users.setSelectedDocumentId(userId, doc.id);
    },
  };
}

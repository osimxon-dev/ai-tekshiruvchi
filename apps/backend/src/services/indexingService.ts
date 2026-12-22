import { randomUUID } from "node:crypto";
import type { ChunkRepository, DocumentRepository, StorageRepository } from "../repositories";
import type { DocumentRecord, FileKind, NewChunk, TextChunk, UploadedFile } from "../types";
import { chunkPages, type ChunkOptions } from "../lib/chunking";
import { AppError } from "../lib/errors";
import { detectFileKind, extractPages, MIME_BY_KIND } from "../lib/extract";
import type { EmbeddingClient } from "../lib/gemini/embedding";
import type { Logger } from "../lib/logger";
import { normalizeForEmbedding } from "../lib/transliterate";
import type { OcrService } from "./ocrService";

export interface IndexingDeps {
  documents: DocumentRepository;
  chunks: ChunkRepository;
  storage: StorageRepository;
  embeddings: EmbeddingClient;
  ocr?: OcrService;
  logger: Logger;
  chunkOptions: ChunkOptions;
  maxUploadBytes?: number;
}

export interface PreparedDocument {
  kind: FileKind;
  pageCount: number | null;
  chunks: TextChunk[];
}

export interface IndexingService {
  /** Fayl → matn (sahifalar bilan) → bo'laklar → embedding → baza. */
  indexDocument(userId: string, file: UploadedFile): Promise<DocumentRecord>;
}

/** Storage kaliti: original nom (kirill/bo'shliq) ishlatilmaydi — Supabase faqat ASCII qabul qiladi. */
export function buildStoragePath(userId: string, kind: FileKind, id: string = randomUUID()): string {
  return `${userId}/${id}.${kind}`;
}

/** Faylni tahlil qiladi: turini aniqlaydi, matnni ajratadi, bo'laklarga bo'ladi. */
export async function prepareDocument(file: UploadedFile, options: ChunkOptions, ocr?: OcrService): Promise<PreparedDocument> {
  if (file.bytes.byteLength === 0) throw new AppError("EMPTY_DOCUMENT", "Fayl bo'sh.");
  const kind = detectFileKind(file.name, file.bytes);
  const pages = await extractPages(kind, file.bytes);
  let chunks = chunkPages(pages, options);
  if (chunks.length === 0 && kind === "pdf" && ocr) chunks = chunkPages(await ocr.readPdf(file.bytes, pages.length), options);
  if (chunks.length === 0) {
    throw new AppError(
      "EMPTY_DOCUMENT",
      "Hujjatda o'qib bo'ladigan matn topilmadi.",
    );
  }
  const pageCount = kind === "pdf" ? pages.length : pages.every((p) => p.page !== null) ? pages.length : null;
  return { kind, pageCount, chunks };
}

/** Bo'laklarga embedding qo'shadi (lotin yozuviga keltirilgan matn bo'yicha). */
export async function embedChunks(
  embeddings: EmbeddingClient,
  documentName: string,
  chunks: TextChunk[],
): Promise<number[][]> {
  return embeddings.embedDocuments(
    chunks.map((c) => ({ title: normalizeForEmbedding(documentName), text: normalizeForEmbedding(c.content) })),
  );
}

export function createIndexingService(deps: IndexingDeps): IndexingService {
  return {
    async indexDocument(userId, file) {
      if (deps.maxUploadBytes !== undefined && file.bytes.byteLength > deps.maxUploadBytes) {
        const maxMb = Math.max(1, Math.round(deps.maxUploadBytes / (1024 * 1024)));
        throw new AppError("FILE_TOO_LARGE", `Fayl hajmi ${maxMb} MB dan oshmasligi kerak.`);
      }
      const prepared = await prepareDocument(file, deps.chunkOptions, deps.ocr);
      const storagePath = buildStoragePath(userId, prepared.kind);
      const mimeType = MIME_BY_KIND[prepared.kind];

      await deps.storage.upload(storagePath, file.bytes, mimeType);
      const doc = await deps.documents.create({
        userId,
        name: file.name,
        mimeType,
        storagePath,
        pageCount: prepared.pageCount,
      });

      try {
        const vectors = await embedChunks(deps.embeddings, file.name, prepared.chunks);
        const rows: NewChunk[] = prepared.chunks.map((c, i) => ({
          ...c,
          documentId: doc.id,
          userId,
          embedding: vectors[i]!,
        }));
        await deps.chunks.insertMany(rows);
        const ready = await deps.documents.markReady(doc.id, rows.length);
        deps.logger.info("document indexed", { documentId: doc.id, chunks: rows.length, pages: prepared.pageCount });
        return ready;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        deps.logger.error("indexing failed", { documentId: doc.id, error: message });
        await deps.documents.markFailed(doc.id, message).catch(() => undefined);
        throw err;
      }
    },
  };
}

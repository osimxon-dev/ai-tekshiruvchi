import type { DocumentStatus } from "@hujjat/shared";
import type { DocumentRecord, NewDocument } from "../types";
import { throwIfDbError, type Db } from "./supabaseClient";

export interface DocumentRepository {
  create(doc: NewDocument): Promise<DocumentRecord>;
  markReady(id: string, chunkCount: number): Promise<DocumentRecord>;
  markFailed(id: string, error: string): Promise<void>;
  /** Shu vaqtdan oldin boshlanib, hali ham "processing" turgan hujjatlarni xato deb belgilaydi. Sonini qaytaradi. */
  failStale(before: Date): Promise<number>;
  listByUser(userId: string): Promise<DocumentRecord[]>;
  findForUser(userId: string, id: string): Promise<DocumentRecord | null>;
  delete(userId: string, id: string): Promise<void>;
}

interface DocumentRow {
  id: string;
  user_id: string;
  name: string;
  mime_type: string;
  storage_path: string;
  page_count: number | null;
  chunk_count: number;
  status: DocumentStatus;
  error: string | null;
  created_at: string;
}

const toRecord = (r: DocumentRow): DocumentRecord => ({
  id: r.id,
  userId: r.user_id,
  name: r.name,
  mimeType: r.mime_type,
  storagePath: r.storage_path,
  pageCount: r.page_count,
  chunkCount: r.chunk_count,
  status: r.status,
  error: r.error,
  createdAt: r.created_at,
});

export function createDocumentRepository(db: Db): DocumentRepository {
  const table = () => db.from("documents");
  return {
    async create(doc) {
      const { data, error } = await table()
        .insert({
          user_id: doc.userId,
          name: doc.name,
          mime_type: doc.mimeType,
          storage_path: doc.storagePath,
          page_count: doc.pageCount,
          status: "processing",
        })
        .select()
        .single<DocumentRow>();
      throwIfDbError(error, "documents.insert");
      return toRecord(data!);
    },
    async markReady(id, chunkCount) {
      const { data, error } = await table()
        .update({ status: "ready", chunk_count: chunkCount, error: null })
        .eq("id", id)
        .select()
        .single<DocumentRow>();
      throwIfDbError(error, "documents.markReady");
      return toRecord(data!);
    },
    async markFailed(id, message) {
      const { error } = await table().update({ status: "failed", error: message.slice(0, 1000) }).eq("id", id);
      throwIfDbError(error, "documents.markFailed");
    },
    async failStale(before) {
      const { data, error } = await table()
        .update({ status: "failed", error: "Indekslash server to'xtagani uchun uzilib qoldi." })
        .eq("status", "processing")
        .lt("created_at", before.toISOString())
        .select("id");
      throwIfDbError(error, "documents.failStale");
      return data?.length ?? 0;
    },
    async listByUser(userId) {
      const { data, error } = await table()
        .select()
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .returns<DocumentRow[]>();
      throwIfDbError(error, "documents.list");
      return (data ?? []).map(toRecord);
    },
    async findForUser(userId, id) {
      const { data, error } = await table()
        .select()
        .eq("user_id", userId)
        .eq("id", id)
        .maybeSingle<DocumentRow>();
      throwIfDbError(error, "documents.find");
      return data ? toRecord(data) : null;
    },
    async delete(userId, id) {
      const { error } = await table().delete().eq("user_id", userId).eq("id", id);
      throwIfDbError(error, "documents.delete");
    },
  };
}

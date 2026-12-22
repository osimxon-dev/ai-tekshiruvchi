import type { MatchedChunk, NewChunk } from "../types";
import { throwIfDbError, type Db } from "./supabaseClient";

export interface MatchParams {
  userId: string;
  embedding: number[];
  documentIds?: string[];
  limit: number;
}

export interface ChunkRepository {
  insertMany(chunks: NewChunk[]): Promise<void>;
  match(params: MatchParams): Promise<MatchedChunk[]>;
  /** Hujjat matni bo'laklari, boshidan boshlab. */
  listContents(userId: string, documentId: string, limit: number): Promise<string[]>;
}

interface MatchRow {
  id: string;
  document_id: string;
  document_name: string;
  chunk_index: number;
  page: number | null;
  content: string;
  similarity: number;
}

const INSERT_BATCH = 200;

export function createChunkRepository(db: Db): ChunkRepository {
  return {
    async insertMany(chunks) {
      for (let i = 0; i < chunks.length; i += INSERT_BATCH) {
        const rows = chunks.slice(i, i + INSERT_BATCH).map((c) => ({
          document_id: c.documentId,
          user_id: c.userId,
          chunk_index: c.index,
          page: c.page,
          content: c.content,
          // pgvector matn ko'rinishini qabul qiladi: "[0.1,0.2,...]"
          embedding: JSON.stringify(c.embedding),
        }));
        const { error } = await db.from("chunks").insert(rows);
        throwIfDbError(error, "chunks.insert");
      }
    },
    async listContents(userId, documentId, limit) {
      const { data, error } = await db
        .from("chunks")
        .select("content")
        .eq("user_id", userId)
        .eq("document_id", documentId)
        .order("chunk_index", { ascending: true })
        .limit(limit);
      throwIfDbError(error, "chunks.listContents");
      return ((data ?? []) as { content: string }[]).map((r) => r.content);
    },
    async match({ userId, embedding, documentIds, limit }) {
      const { data, error } = await db.rpc("match_chunks", {
          query_embedding: JSON.stringify(embedding),
          p_user_id: userId,
          p_document_ids: documentIds ?? null,
          match_count: limit,
        });
      throwIfDbError(error, "rpc.match_chunks");
      return ((data ?? []) as MatchRow[]).map((r) => ({
        id: r.id,
        documentId: r.document_id,
        documentName: r.document_name,
        chunkIndex: r.chunk_index,
        page: r.page,
        content: r.content,
        similarity: Number(r.similarity),
      }));
    },
  };
}

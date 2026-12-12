import type { ChunkRepository } from "../repositories";
import type { MatchedChunk } from "../types";
import type { EmbeddingClient } from "../lib/gemini/embedding";
import { normalizeForEmbedding } from "../lib/transliterate";

export interface SearchParams {
  userId: string;
  query: string;
  documentIds?: string[];
  limit?: number;
}

export interface SearchService {
  /** Savolga eng o'xshash bo'laklar (o'xshashlik bo'yicha kamayish tartibida). */
  search(params: SearchParams): Promise<MatchedChunk[]>;
}

export interface SearchDeps {
  chunks: ChunkRepository;
  embeddings: EmbeddingClient;
  defaultLimit: number;
}

export function createSearchService(deps: SearchDeps): SearchService {
  return {
    async search({ userId, query, documentIds, limit }) {
      const embedding = await deps.embeddings.embedQuery(normalizeForEmbedding(query));
      const results = await deps.chunks.match({ userId, embedding, documentIds, limit: limit ?? deps.defaultLimit });
      return [...results].sort((a, b) => b.similarity - a.similarity);
    },
  };
}

import type { DocumentStatus, SupportedExtension } from "@hujjat/shared";

export interface User {
  id: string;
  telegramId: number;
  /** true bo'lsa rate limit tekshirilmaydi (bazada qo'lda yoqiladi). */
  unlimited: boolean;
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  userId: string;
  name: string;
  mimeType: string;
  storagePath: string;
  pageCount: number | null;
  chunkCount: number;
  status: DocumentStatus;
  error: string | null;
  createdAt: string;
}

export interface NewDocument {
  userId: string;
  name: string;
  mimeType: string;
  storagePath: string;
  pageCount: number | null;
}

/** Fayldan ajratilgan bitta sahifa (yoki sahifasiz format uchun butun matn). */
export interface PageText {
  page: number | null;
  text: string;
}

/** Embeddingdan oldingi bo'lak. */
export interface TextChunk {
  index: number;
  page: number | null;
  content: string;
}

export interface NewChunk extends TextChunk {
  documentId: string;
  userId: string;
  embedding: number[];
}

/** Vektor qidiruv natijasi. */
export interface MatchedChunk {
  id: string;
  documentId: string;
  documentName: string;
  chunkIndex: number;
  page: number | null;
  content: string;
  similarity: number;
}

export interface UploadedFile {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}

export type FileKind = SupportedExtension;

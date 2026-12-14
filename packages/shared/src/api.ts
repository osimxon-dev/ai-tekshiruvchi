import { z } from "zod";

/** POST /api/chat so'rov tanasi — bot va desktop ham shu sxemadan foydalanadi. */
export const chatRequestSchema = z.object({
  question: z
    .string({ error: "Savol matn bo'lishi kerak" })
    .trim()
    .min(2, "Savol juda qisqa")
    .max(2000, "Savol 2000 belgidan oshmasligi kerak"),
  documentIds: z.array(z.uuid("Hujjat ID noto'g'ri")).min(1).max(20).optional(),
});
export type ChatRequest = z.infer<typeof chatRequestSchema>;

export interface SourceRef {
  documentId: string;
  documentName: string;
  /** PDF uchun sahifa raqami; DOCX/TXT da qat'iy sahifa yo'q — null. */
  page: number | null;
  chunkIndex: number;
  snippet: string;
  similarity: number;
}

export interface ChatResponse {
  found: boolean;
  answer: string;
  sources: SourceRef[];
}

export type DocumentStatus = "processing" | "ready" | "failed";

export interface DocumentDto {
  id: string;
  name: string;
  mimeType: string;
  pageCount: number | null;
  chunkCount: number;
  status: DocumentStatus;
  createdAt: string;
}

export interface ApiError {
  error: { code: string; message: string; details?: unknown };
}

/** POST /api/auth/connect so'rov tanasi: botdagi /connect bergan 6 xonali kod. */
export const connectRequestSchema = z.object({
  code: z.string({ error: "Kod kiritilmagan" }).trim().regex(/^\d{6}$/, "Kod 6 ta raqamdan iborat bo'lishi kerak"),
});
export type ConnectRequest = z.infer<typeof connectRequestSchema>;

export interface ConnectResponse {
  /** Keyingi so'rovlarda `Authorization: Bearer <token>`. */
  token: string;
  tokenType: "Bearer";
  /** Token necha soniya amal qiladi. */
  expiresIn: number;
}

import type { ChatResponse, DocumentDto } from "@hujjat/shared";

export interface BotUser {
  id: string;
  /** true bo'lsa throttle tekshirilmaydi. */
  unlimited: boolean;
}

export interface MediaFile {
  mimeType: string;
  bytes: Uint8Array;
}

export interface IncomingFile extends MediaFile {
  name: string;
}

/**
 * Bot backend servislarini shu interfeys orqali chaqiradi (HTTP emas, bitta jarayon ichida).
 * Bot paketi backend kodini import qilmaydi — moslashtirgich backend'da yoziladi.
 */
export interface BotServices {
  ensureUser(telegramId: number): Promise<BotUser>;
  indexDocument(userId: string, file: IncomingFile): Promise<DocumentDto>;
  listDocuments(userId: string): Promise<DocumentDto[]>;
  deleteDocument(userId: string, documentId: string): Promise<void>;
  getSelectedDocument(userId: string): Promise<DocumentDto | null>;
  /** Egalik backend'da tekshiriladi; null — tanlovni bekor qilish. */
  selectDocument(userId: string, documentId: string | null): Promise<void>;
  /** documentIds berilmasa — barcha hujjatlar; hujjatda bo'lmasa umumiy bilimdan javob (found=false). */
  ask(userId: string, question: string, documentIds?: string[]): Promise<ChatResponse>;
  askAboutImage(userId: string, question: string, image: MediaFile): Promise<ChatResponse>;
  summarize(userId: string, documentId: string): Promise<ChatResponse>;
  /** Ovozli xabar matni; nutq bo'lmasa bo'sh satr. */
  transcribe(audio: MediaFile): Promise<string>;
  recordExchange(userId: string, question: string, response: ChatResponse): Promise<void>;
  clearHistory(userId: string): Promise<void>;
  createConnectCode(userId: string): Promise<{ code: string; expiresAt: Date }>;
}

export interface BotLogger {
  info(msg: string, data?: Record<string, unknown>): void;
  warn(msg: string, data?: Record<string, unknown>): void;
  error(msg: string, data?: Record<string, unknown>): void;
}

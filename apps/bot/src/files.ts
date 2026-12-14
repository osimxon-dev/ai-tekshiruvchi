import { getFileExtension, hasValidFileMagicBytes, SUPPORTED_EXTENSIONS, type SupportedExtension } from "@hujjat/shared";

export const TELEGRAM_DOWNLOAD_LIMIT_BYTES = 20 * 1024 * 1024; // Bot API getFile chegarasi
const MB = 1024 * 1024;

export function isSupportedFileName(name: string): boolean {
  const ext = getFileExtension(name);
  return (SUPPORTED_EXTENSIONS as readonly string[]).includes(ext);
}

/** Fayl kengaytmasi va uning magic bytes / UTF-8 tarkibini birga tekshiradi. */
export function isSupportedFileBytes(name: string, bytes: Uint8Array): boolean {
  if (!isSupportedFileName(name)) return false;
  return hasValidFileMagicBytes(getFileExtension(name) as SupportedExtension, bytes);
}

export class FileDownloadError extends Error {
  readonly code = "FILE_DOWNLOAD_ERROR";
  constructor() {
    super("Faylni Telegram'dan yuklab olib bo'lmadi. Qayta yuborib ko'ring.");
  }
}

export class FileTooLargeError extends Error {
  readonly code = "FILE_TOO_LARGE";
  constructor(maxBytes: number) {
    const maxMb = Math.max(1, Math.round(maxBytes / MB));
    super(`Fayl hajmi ${maxMb} MB dan oshmasligi kerak.`);
  }
}

async function readStreamWithLimit(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new FileTooLargeError(maxBytes);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Faylni Telegram serveridan yuklaydi (maxBytes chegarasi bilan). URL ichida bot tokeni bor —
 * shuning uchun xato xabari va loglarga URL yoki asl xato obyekti CHIQARILMAYDI.
 */
export async function downloadTelegramFile(
  token: string,
  filePath: string,
  fetchImpl: typeof fetch = fetch,
  maxBytes: number = TELEGRAM_DOWNLOAD_LIMIT_BYTES,
): Promise<Uint8Array> {
  let res: Response;
  try {
    res = await fetchImpl(`https://api.telegram.org/file/bot${token}/${filePath}`, {
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new FileDownloadError();
  }
  if (!res.ok) throw new FileDownloadError();
  const contentLength = res.headers.get("content-length");
  if (contentLength !== null && Number(contentLength) > maxBytes) {
    throw new FileTooLargeError(maxBytes);
  }
  if (res.body) {
    return readStreamWithLimit(res.body, maxBytes);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength > maxBytes) throw new FileTooLargeError(maxBytes);
  return bytes;
}

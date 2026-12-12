import { SUPPORTED_EXTENSIONS } from "@hujjat/shared";

export const TELEGRAM_DOWNLOAD_LIMIT_BYTES = 20 * 1024 * 1024; // Bot API getFile chegarasi

export function isSupportedFileName(name: string): boolean {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return (SUPPORTED_EXTENSIONS as readonly string[]).includes(ext);
}

export class FileDownloadError extends Error {
  readonly code = "FILE_DOWNLOAD_ERROR";
  constructor() {
    super("Faylni Telegram'dan yuklab olib bo'lmadi. Qayta yuborib ko'ring.");
  }
}

/**
 * Faylni Telegram serveridan yuklaydi. URL ichida bot tokeni bor — shuning uchun
 * xato xabari va loglarga URL yoki asl xato obyekti CHIQARILMAYDI.
 */
export async function downloadTelegramFile(
  token: string,
  filePath: string,
  fetchImpl: typeof fetch = fetch,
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
  return new Uint8Array(await res.arrayBuffer());
}

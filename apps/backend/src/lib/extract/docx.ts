import mammoth from "mammoth";
import type { PageText } from "../../types";

/** DOCX da qat'iy sahifa yo'q (sahifalash ekran/printerga bog'liq) — shuning uchun page = null. */
export async function extractDocxPages(bytes: Uint8Array): Promise<PageText[]> {
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
  return [{ page: null, text: value }];
}

import type { FileKind, PageText } from "../../types";
import { AppError } from "../errors";
import { extractDocxPages } from "./docx";
import { extractPdfPages } from "./pdf";
import { extractTxtPages } from "./txt";

export { detectFileKind, MIME_BY_KIND } from "./fileType";

/** Fayl turiga qarab matnni ajratadi. Buzilgan fayl bo'lsa tushunarli xato qaytaradi. */
export async function extractPages(kind: FileKind, bytes: Uint8Array): Promise<PageText[]> {
  try {
    if (kind === "pdf") return await extractPdfPages(bytes);
    if (kind === "docx") return await extractDocxPages(bytes);
    return extractTxtPages(bytes);
  } catch (err) {
    throw new AppError("UNSUPPORTED_FILE", "Faylni o'qib bo'lmadi: u buzilgan yoki parol bilan himoyalangan bo'lishi mumkin.", undefined, {
      cause: err,
    });
  }
}

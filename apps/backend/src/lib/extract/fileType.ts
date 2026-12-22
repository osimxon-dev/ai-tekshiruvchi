import { getFileExtension, hasValidFileMagicBytes, SUPPORTED_EXTENSIONS, type SupportedExtension } from "@hujjat/shared";
import { AppError } from "../errors";

export const MIME_BY_KIND: Record<SupportedExtension, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
};

/** Fayl turini kengaytma va (berilsa) magic bytes bo'yicha aniqlaydi. */
export function detectFileKind(fileName: string, bytes?: Uint8Array): SupportedExtension {
  const ext = getFileExtension(fileName);
  if ((SUPPORTED_EXTENSIONS as readonly string[]).includes(ext)) {
    const kind = ext as SupportedExtension;
    if (bytes && !hasValidFileMagicBytes(kind, bytes)) {
      throw new AppError("UNSUPPORTED_FILE", "Fayl tarkibi uning kengaytmasiga mos kelmaydi.");
    }
    return kind;
  }
  if (ext === "doc") {
    throw new AppError("UNSUPPORTED_FILE", "Eski .doc formati qo'llab-quvvatlanmaydi. Faylni .docx yoki .pdf qilib saqlang.");
  }
  throw new AppError("UNSUPPORTED_FILE", `Faqat ${SUPPORTED_EXTENSIONS.join(", ")} fayllar qabul qilinadi.`);
}

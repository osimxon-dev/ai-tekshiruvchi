import { SUPPORTED_EXTENSIONS, type SupportedExtension } from "@hujjat/shared";
import { AppError } from "../errors";

export const MIME_BY_KIND: Record<SupportedExtension, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
};

/** Fayl turini kengaytma bo'yicha aniqlaydi (MIME mijozlarda ko'pincha noto'g'ri keladi). */
export function detectFileKind(fileName: string): SupportedExtension {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  if ((SUPPORTED_EXTENSIONS as readonly string[]).includes(ext)) return ext as SupportedExtension;
  if (ext === "doc") {
    throw new AppError("UNSUPPORTED_FILE", "Eski .doc formati qo'llab-quvvatlanmaydi. Faylni .docx yoki .pdf qilib saqlang.");
  }
  throw new AppError("UNSUPPORTED_FILE", `Faqat ${SUPPORTED_EXTENSIONS.join(", ")} fayllar qabul qilinadi.`);
}

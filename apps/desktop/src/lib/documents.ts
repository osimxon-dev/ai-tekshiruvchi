import { SUPPORTED_EXTENSIONS, type DocumentDto } from "@hujjat/shared";

export const ACCEPTED_FILES = SUPPORTED_EXTENSIONS.map((e) => `.${e}`).join(",");

export function isSupportedFile(name: string): boolean {
  const extension = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  return (SUPPORTED_EXTENSIONS as readonly string[]).includes(extension);
}

export function describeDocument(doc: DocumentDto): string {
  if (doc.status === "processing") return "Indekslanmoqda…";
  if (doc.status === "failed") return "Indekslashda xato";
  return doc.pageCount === null ? "Tayyor" : `Tayyor · ${doc.pageCount} sahifa`;
}

/** Tanlov ro'yxatda qolmagan yoki tayyor bo'lmasa — bekor qilinadi. */
export function keepSelection(selectedId: string | null, documents: DocumentDto[]): string | null {
  return documents.some((d) => d.id === selectedId && d.status === "ready") ? selectedId : null;
}

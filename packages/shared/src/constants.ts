/** Yozuv turi: savol qaysi alifboda yozilganini bildiradi. */
export type Script = "latin" | "cyrillic";

/** Hujjatda javob bo'lmaganda qaytariladigan qat'iy xabar (model o'zidan to'qimaydi). */
export const NOT_FOUND_MESSAGE: Record<Script, string> = {
  latin: "Bu savolga javob hujjatda topilmadi.",
  cyrillic: "Бу саволга жавоб ҳужжатда топилмади.",
};

export const SUPPORTED_EXTENSIONS = ["pdf", "docx", "txt", "md", "csv"] as const;
export type SupportedExtension = (typeof SUPPORTED_EXTENSIONS)[number];

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // %PDF-
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04] as const; // PK\x03\x04 (DOCX)

function startsWithBytes(bytes: Uint8Array, prefix: readonly number[]): boolean {
  if (bytes.byteLength < prefix.length) return false;
  return prefix.every((b, i) => bytes[i] === b);
}

export function getFileExtension(fileName: string): string {
  return fileName.toLowerCase().split(".").pop() ?? "";
}

const UTF16_BOMS = [[0xff, 0xfe], [0xfe, 0xff]] as const;

/** Fayl tarkibi kengaytmasiga mosligini tekshiradi: magic bytes yoki (matn uchun) binar emasligi. */
export function hasValidFileMagicBytes(kind: SupportedExtension, bytes: Uint8Array): boolean {
  if (kind === "pdf") return startsWithBytes(bytes, PDF_MAGIC);
  if (kind === "docx") return startsWithBytes(bytes, ZIP_MAGIC);
  if (startsWithBytes(bytes, PDF_MAGIC) || startsWithBytes(bytes, ZIP_MAGIC)) return false;
  return !bytes.includes(0) || UTF16_BOMS.some((bom) => startsWithBytes(bytes, bom));
}

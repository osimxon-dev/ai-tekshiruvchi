import type { PageText } from "../../types";
import { AppError } from "../errors";

/** BOM bo'yicha UTF-16, aks holda UTF-8; UTF-8 bo'lmasa — eski Windows kirill fayli (windows-1251). */
function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  if (bytes.includes(0)) throw new AppError("UNSUPPORTED_FILE", "Matn fayli binar ma'lumot saqlamasligi kerak.");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
}

/** Agar form-feed (\f) bilan sahifalarga bo'lingan bo'lsa — sahifa raqami beriladi. */
export function extractTxtPages(bytes: Uint8Array): PageText[] {
  const text = decodeText(bytes);
  const parts = text.split("\f");
  if (parts.length === 1) return [{ page: null, text }];
  return parts.map((part, i) => ({ page: i + 1, text: part }));
}

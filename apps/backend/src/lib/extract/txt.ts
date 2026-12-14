import type { PageText } from "../../types";
import { AppError } from "../errors";

/** TXT: UTF-8 (fatal). Agar form-feed (\f) bilan sahifalarga bo'lingan bo'lsa — sahifa raqami beriladi. */
export function extractTxtPages(bytes: Uint8Array): PageText[] {
  if (bytes.includes(0)) {
    throw new AppError("UNSUPPORTED_FILE", "Matn fayli binar ma'lumot saqlamasligi kerak.");
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    throw new AppError("UNSUPPORTED_FILE", "TXT fayl UTF-8 formatida bo'lishi kerak.");
  }
  const parts = text.split("\f");
  if (parts.length === 1) return [{ page: null, text }];
  return parts.map((part, i) => ({ page: i + 1, text: part }));
}

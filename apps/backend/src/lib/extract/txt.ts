import type { PageText } from "../../types";

/** TXT: UTF-8. Agar form-feed (\f) bilan sahifalarga bo'lingan bo'lsa — sahifa raqami beriladi. */
export function extractTxtPages(bytes: Uint8Array): PageText[] {
  const text = new TextDecoder("utf-8").decode(bytes).replace(/^﻿/, "");
  const parts = text.split("\f");
  if (parts.length === 1) return [{ page: null, text }];
  return parts.map((part, i) => ({ page: i + 1, text: part }));
}

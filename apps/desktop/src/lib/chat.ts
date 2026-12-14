import type { ChatResponse, SourceRef } from "@hujjat/shared";

export type ChatMessage =
  | { role: "user"; text: string }
  | { role: "assistant"; response: ChatResponse }
  | { role: "error"; text: string };

/** DOCX/TXT da sahifa yo'q — faqat hujjat nomi. */
export function formatSource(source: SourceRef): string {
  return source.page === null ? source.documentName : `${source.documentName}, ${source.page}-sahifa`;
}

/** Bir sahifadan kelgan bir nechta bo'lak bitta manba sifatida ko'rsatiladi. */
export function uniqueSources(sources: SourceRef[]): SourceRef[] {
  const byLabel = new Map<string, SourceRef>();
  for (const source of sources) {
    const label = formatSource(source);
    if (!byLabel.has(label)) byLabel.set(label, source);
  }
  return [...byLabel.values()];
}

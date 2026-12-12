import type { PageText, TextChunk } from "../types";
import { tokensToChars } from "./tokens";

export interface ChunkOptions {
  chunkSizeTokens: number;
  overlapTokens: number;
}

/** Bo'shliqlarni tozalaydi, lekin paragraf chegaralarini (\n\n) saqlaydi. */
export function cleanText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const BREAK_PATTERNS = ["\n\n", ". ", "! ", "? ", "\n", "; ", ", ", " "];

/** [minEnd, maxEnd] oralig'ida eng tabiiy kesish nuqtasini topadi (paragraf > gap > so'z). */
export function findBreakPoint(text: string, minEnd: number, maxEnd: number): number {
  const window = text.slice(minEnd, maxEnd);
  for (const pattern of BREAK_PATTERNS) {
    const pos = window.lastIndexOf(pattern);
    if (pos !== -1) return minEnd + pos + pattern.length;
  }
  return maxEnd;
}

/** Overlap boshlanishini so'z boshiga suradi, so'z o'rtasidan boshlanmasin. */
function alignToWordStart(text: string, pos: number): number {
  if (pos <= 0 || /\s/.test(text[pos - 1]!)) return pos;
  const nextSpace = text.slice(pos).search(/\s/);
  return nextSpace === -1 ? pos : pos + nextSpace + 1;
}

/** Bitta matnni overlapli bo'laklarga ajratadi. */
export function splitText(text: string, maxChars: number, overlapChars: number): string[] {
  if (maxChars <= 0) throw new Error("maxChars musbat bo'lishi kerak");
  if (overlapChars >= maxChars) throw new Error("overlap bo'lak hajmidan kichik bo'lishi kerak");
  if (text.length <= maxChars) return text ? [text] : [];

  const pieces: string[] = [];
  let start = 0;
  while (start < text.length) {
    const hardEnd = Math.min(start + maxChars, text.length);
    const end = hardEnd === text.length ? hardEnd : findBreakPoint(text, start + Math.floor(maxChars / 2), hardEnd);
    const piece = text.slice(start, end).trim();
    if (piece) pieces.push(piece);
    if (end >= text.length) break;
    const next = alignToWordStart(text, end - overlapChars);
    start = next > start && next < end ? next : end;
  }
  return pieces;
}

/** Sahifalarni bo'laklarga ajratadi; har bir bo'lak o'z sahifa raqamini saqlaydi. */
export function chunkPages(pages: PageText[], options: ChunkOptions): TextChunk[] {
  const maxChars = tokensToChars(options.chunkSizeTokens);
  const overlapChars = tokensToChars(options.overlapTokens);
  const chunks: TextChunk[] = [];
  for (const { page, text } of pages) {
    for (const content of splitText(cleanText(text), maxChars, overlapChars)) {
      chunks.push({ index: chunks.length, page, content });
    }
  }
  return chunks;
}

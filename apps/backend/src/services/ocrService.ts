import { z } from "zod";
import { AppError } from "../lib/errors";
import type { ChatClient } from "../lib/gemini/chat";
import { OCR_RESPONSE_SCHEMA, OCR_SYSTEM_PROMPT } from "../lib/prompt";
import type { PageText } from "../types";

export interface OcrService {
  /** Skanerlangan PDF matnini sahifama-sahifa o'qiydi. */
  readPdf(bytes: Uint8Array, pageCount: number): Promise<PageText[]>;
}

/** Model javobi uzunligi cheklangan: ko'p sahifada matn o'rtasidan uzilib qolardi. */
const MAX_PAGES = 15;
/** Gemini so'rovi base64 bilan 20 MB dan oshmasligi kerak. */
const MAX_BYTES = 14 * 1024 * 1024;

const pagesSchema = z.object({ pages: z.array(z.object({ page: z.number().int(), text: z.string() })) });

export function createOcrService(chat: ChatClient): OcrService {
  return {
    async readPdf(bytes, pageCount) {
      if (pageCount > MAX_PAGES || bytes.byteLength > MAX_BYTES) {
        throw new AppError(
          "EMPTY_DOCUMENT",
          `Bu skanerlangan PDF. Bunday fayl ${MAX_PAGES} sahifa va ${MAX_BYTES / 1024 / 1024} MB dan oshmasligi kerak — uni bo'lib yuboring.`,
        );
      }
      const raw = await chat.generateJson({
        system: OCR_SYSTEM_PROMPT,
        prompt: `PDF da ${pageCount} sahifa bor. Hammasini o'qi.`,
        schema: OCR_RESPONSE_SCHEMA,
        file: { mimeType: "application/pdf", bytes },
        timeoutMs: 120_000,
      });
      const parsed = pagesSchema.safeParse(raw);
      if (!parsed.success) throw new AppError("UPSTREAM_ERROR", "AI javobi kutilgan formatda emas.", parsed.error.issues);
      return parsed.data.pages.filter((p) => p.page >= 1 && p.page <= pageCount);
    },
  };
}

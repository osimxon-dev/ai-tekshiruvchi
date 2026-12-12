import { extractText, getDocumentProxy } from "unpdf";
import type { PageText } from "../../types";

/** PDF dan matnni sahifama-sahifa ajratadi (sahifa raqami 1 dan boshlanadi). */
export async function extractPdfPages(bytes: Uint8Array): Promise<PageText[]> {
  // pdf.js buferni o'zgartirishi mumkin — nusxa beramiz
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: false });
  return text.map((pageText, i) => ({ page: i + 1, text: pageText }));
}

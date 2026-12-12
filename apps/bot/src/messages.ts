import type { ChatResponse, DocumentDto, SourceRef } from "@hujjat/shared";

export const MAX_MESSAGE_LENGTH = 3800; // Telegram chegarasi 4096 — zaxira bilan

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

export const TEXT = {
  start: [
    "<b>Assalomu alaykum! Men hujjatlar bo'yicha yordamchiman.</b>",
    "",
    "1. PDF, DOCX yoki TXT fayl yuboring — men uni o'qib, indekslayman.",
    "2. Savolingizni lotin yoki kirill yozuvida yozing.",
    "3. Javobni faqat hujjatdan topaman va manbasini (sahifa) ko'rsataman. Hujjatda bo'lmasa, \"topilmadi\" deyman.",
    "",
    "<b>Buyruqlar:</b>",
    "/docs — hujjatlar ro'yxati: tanlash va o'chirish",
    "/clear — suhbatni tozalash",
    "/connect — desktop ilovani ulash uchun kod",
    "/help — shu qo'llanma",
  ].join("\n"),
  unsupportedFile: "Faqat PDF, DOCX yoki TXT fayllarni qabul qilaman.",
  fileTooLarge: (mb: number) => `Fayl juda katta. Hajmi ${mb} MB dan oshmasligi kerak.`,
  indexing: (name: string) => `⏳ «${escapeHtml(name)}» qabul qilindi. O'qib, indekslayapman…`,
  indexed: (doc: DocumentDto) =>
    `✅ «${escapeHtml(doc.name)}» tayyor${doc.pageCount ? `: ${doc.pageCount} sahifa` : ""}.\nU tanlandi — endi savolingizni yozing.`,
  indexFailed: (reason: string) => `❌ Hujjatni indekslab bo'lmadi: ${escapeHtml(reason)}`,
  noDocuments: "Sizda hali hujjat yo'q. Boshlash uchun PDF, DOCX yoki TXT fayl yuboring.",
  docsHeader: "<b>Hujjatlaringiz</b> (✅ — tanlangan). Tanlash uchun nomini bosing:",
  selectFirst: "Avval /docs orqali savol beriladigan hujjatni tanlang.",
  selected: (name: string) => `✅ Tanlandi: «${escapeHtml(name)}». Endi savol bering.`,
  confirmDelete: (name: string) => `«${escapeHtml(name)}» hujjatini o'chiraymi? Bu amalni qaytarib bo'lmaydi.`,
  deleted: "🗑 Hujjat o'chirildi.",
  cancelled: "Bekor qilindi.",
  documentGone: "Bu hujjat topilmadi (o'chirilgan bo'lishi mumkin). /docs ni qayta oching.",
  cleared: "🧹 Suhbat tozalandi. Hujjat tanlovi ham bekor qilindi — /docs orqali qayta tanlang.",
  connectCode: (code: string) =>
    `🔑 Desktop ilovada shu kodni kiriting:\n\n<code>${code}</code>\n\nKod 10 daqiqa amal qiladi va faqat bir marta ishlatiladi. Uni hech kimga bermang.`,
  unknownCommand: "Bunday buyruq yo'q. /help ni bosing.",
  tooManyRequests: (sec: number) => `Juda tez-tez yozyapsiz. ${sec} soniyadan keyin qayta urinib ko'ring.`,
  genericError: "Kutilmagan xatolik yuz berdi. Birozdan so'ng qayta urinib ko'ring.",
  notReady: "Bu hujjat hali tayyor emas yoki indekslashda xato bo'lgan. Boshqasini tanlang yoki qayta yuklang.",
};

function sourceLabel(s: SourceRef): string {
  return s.page === null ? `«${escapeHtml(s.documentName)}»` : `«${escapeHtml(s.documentName)}», ${s.page}-sahifa`;
}

/** Javob + manbalar (bir xil sahifa bir marta ko'rsatiladi). */
export function formatAnswer(res: ChatResponse): string {
  const answer = escapeHtml(truncate(res.answer, MAX_MESSAGE_LENGTH - 400));
  if (!res.found || res.sources.length === 0) return answer;
  const labels = [...new Set(res.sources.map(sourceLabel))];
  return `${answer}\n\n📎 <b>Manba:</b> ${labels.join("; ")}`;
}

export function formatDocumentLine(doc: DocumentDto, selected: boolean): string {
  const status = doc.status === "ready" ? "" : doc.status === "processing" ? " ⏳" : " ⚠️";
  return `${selected ? "✅ " : ""}${truncate(doc.name, 40)}${status}`;
}

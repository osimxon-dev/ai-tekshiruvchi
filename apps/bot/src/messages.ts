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
    "<b>Assalomu alaykum! Men AI yordamchiman.</b>",
    "",
    "• Istalgan savolni yozing: tushuntiraman, matn yozaman, tarjima qilaman.",
    "• Suhbatning oxirgi xabarlarini eslab qolaman, davomini so'rayvering. Yangi mavzu uchun /clear.",
    "• 🎤 Ovozli xabar yoki 🖼 rasm yuboring (rasmga savolingizni izoh qilib yozing).",
    "• PDF, DOCX yoki TXT fayl yuboring — savollaringizga barcha hujjatlaringizdan javob qidiraman.",
    "• 📎 Manba ko'rsatilgan javob hujjatdan olingan. Manbasiz javob — umumiy bilimdan, unda xato bo'lishi mumkin.",
    "",
    "<b>Buyruqlar:</b>",
    "/docs — hujjatlar: bittasini tanlash yoki o'chirish",
    "/clear — suhbatni tozalash",
    "/connect — desktop ilovani ulash uchun kod",
    "/help — shu qo'llanma",
  ].join("\n"),
  unsupportedFile: "Faqat PDF, DOCX yoki TXT fayllarni qabul qilaman.",
  fileTooLarge: (mb: number) => `Fayl juda katta. Hajmi ${mb} MB dan oshmasligi kerak.`,
  indexing: (name: string) => `⏳ «${escapeHtml(name)}» qabul qilindi. O'qib, indekslayapman…`,
  indexed: (doc: DocumentDto) =>
    `✅ «${escapeHtml(doc.name)}» tayyor${doc.pageCount ? `: ${doc.pageCount} sahifa` : ""}.\nEndi savolingizni yozing — barcha hujjatlaringizdan qidiraman.`,
  indexFailed: (reason: string) => `❌ Hujjatni indekslab bo'lmadi: ${escapeHtml(reason)}`,
  noDocuments: "Sizda hali hujjat yo'q. Boshlash uchun PDF, DOCX yoki TXT fayl yuboring.",
  docsHeader: "<b>Hujjatlaringiz</b> \nFaqat bittasidan qidirish uchun nomini bosing (✅), yana bossangiz bekor bo'ladi. ✅ bo'lmasa, barchasidan qidiraman.\n📄 — qisqacha mazmuni.",
  confirmDelete: (name: string) => `«${escapeHtml(name)}» hujjatini o'chiraymi? Bu amalni qaytarib bo'lmaydi.`,
  deleted: "🗑 Hujjat o'chirildi.",
  cancelled: "Bekor qilindi.",
  documentGone: "Bu hujjat topilmadi (o'chirilgan bo'lishi mumkin). /docs ni qayta oching.",
  cleared: "🧹 Suhbat tozalandi. Endi barcha hujjatlardan qidiraman.",
  connectCode: (code: string) =>
    `🔑 Desktop ilovada shu kodni kiriting:\n\n<code>${code}</code>\n\nKod 10 daqiqa amal qiladi va faqat bir marta ishlatiladi. Uni hech kimga bermang.`,
  unknownCommand: "Bunday buyruq yo'q. /help ni bosing.",
  voiceTooLong: (min: number) => `Ovozli xabar ${min} daqiqadan oshmasligi kerak.`,
  noSpeech: "Ovozli xabarda nutqni eshitmadim. Qayta yozib yuboring.",
  heard: (text: string) => `🎤 <i>${escapeHtml(truncate(text, 1000))}</i>`,
  tooManyRequests: (sec: number) => `Juda tez-tez yozyapsiz. ${sec} soniyadan keyin qayta urinib ko'ring.`,
  genericError: "Kutilmagan xatolik yuz berdi. Birozdan so'ng qayta urinib ko'ring.",
  notReady: "Bu hujjat hali tayyor emas yoki indekslashda xato bo'lgan. Boshqasini tanlang yoki qayta yuklang.",
};

function sourceLabel(s: SourceRef): string {
  return s.page === null ? `«${escapeHtml(s.documentName)}»` : `«${escapeHtml(s.documentName)}», ${s.page}-sahifa`;
}

/** Uzun matnni bo'laklaydi: avval qator, keyin so'z chegarasidan. */
export function splitText(text: string, max: number): string[] {
  const parts: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const newline = rest.lastIndexOf("\n", max);
    const space = rest.lastIndexOf(" ", max);
    const cut = newline > max / 2 ? newline : space > 0 ? space : max;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  return rest ? [...parts, rest] : parts;
}

/** Javob xabarlari + oxirgisida manbalar (bir xil sahifa bir marta ko'rsatiladi). */
export function formatAnswer(res: ChatResponse): string[] {
  const messages = splitText(res.answer.trim(), MAX_MESSAGE_LENGTH - 400).map(escapeHtml);
  if (!res.found || res.sources.length === 0) return messages;
  const labels = [...new Set(res.sources.map(sourceLabel))];
  messages[messages.length - 1] += `\n\n📎 <b>Manba:</b> ${labels.join("; ")}`;
  return messages;
}

export function formatDocumentLine(doc: DocumentDto, selected: boolean): string {
  const status = doc.status === "ready" ? "" : doc.status === "processing" ? " ⏳" : " ⚠️";
  return `${selected ? "✅ " : ""}${truncate(doc.name, 40)}${status}`;
}

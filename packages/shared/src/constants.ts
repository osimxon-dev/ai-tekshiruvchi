/** Yozuv turi: savol qaysi alifboda yozilganini bildiradi. */
export type Script = "latin" | "cyrillic";

/** Hujjatda javob bo'lmaganda qaytariladigan qat'iy xabar (model o'zidan to'qimaydi). */
export const NOT_FOUND_MESSAGE: Record<Script, string> = {
  latin: "Bu savolga javob hujjatda topilmadi.",
  cyrillic: "Бу саволга жавоб ҳужжатда топилмади.",
};

export const SUPPORTED_EXTENSIONS = ["pdf", "docx", "txt"] as const;
export type SupportedExtension = (typeof SUPPORTED_EXTENSIONS)[number];

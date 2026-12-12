import type { Script } from "@hujjat/shared";

/** O'zbek kirill → lotin (rasmiy 1995 alifbosi asosida, kichik harflar). */
const CYR_TO_LAT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", ё: "yo", ж: "j", з: "z", и: "i", й: "y",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u",
  ф: "f", х: "x", ч: "ch", ш: "sh", щ: "sh", ы: "i", э: "e", ю: "yu", я: "ya",
  ў: "o'", қ: "q", ғ: "g'", ҳ: "h", ъ: "'", ь: "",
};

const VOWELS = new Set("аеёиоуэюяўaeiou".split(""));
const CYRILLIC_LETTER = /[Ѐ-ӿ]/;
const LATIN_LETTER = /[A-Za-z]/;

function isUpper(ch: string | undefined): boolean {
  return !!ch && ch !== ch.toLowerCase() && ch === ch.toUpperCase();
}

/** "е" so'z boshida yoki unlidan keyin "ye", aks holda "e" bo'ladi. */
function mapE(prev: string | undefined): string {
  if (!prev || !CYRILLIC_LETTER.test(prev) || VOWELS.has(prev.toLowerCase()) || "ъь".includes(prev.toLowerCase())) {
    return "ye";
  }
  return "e";
}

/** "ц" so'z boshida va undoshdan keyin "s", unlidan keyin "ts". */
function mapTs(prev: string | undefined): string {
  return prev && VOWELS.has(prev.toLowerCase()) ? "ts" : "s";
}

function mapLower(lower: string, prev: string | undefined): string | undefined {
  if (lower === "е") return mapE(prev);
  if (lower === "ц") return mapTs(prev);
  return CYR_TO_LAT[lower];
}

/** Katta harfni saqlaydi: "Ш" + kichik harf → "Sh", "ШАҲАР" → "SHAHAR". */
function applyCase(latin: string, original: string, next: string | undefined): string {
  if (!isUpper(original) || latin.length === 0) return latin;
  if (latin.length === 1 || !isUpper(next)) return latin[0]!.toUpperCase() + latin.slice(1);
  return latin.toUpperCase();
}

/** O'zbek kirill matnini lotinga o'giradi. Lotin va boshqa belgilar o'zgarmaydi. */
export function cyrillicToLatin(text: string): string {
  const chars = Array.from(text);
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    const mapped = mapLower(ch.toLowerCase(), chars[i - 1]);
    out += mapped === undefined ? ch : applyCase(mapped, ch, chars[i + 1]);
  }
  return out;
}

/** O' va G' dagi turli tutuq belgilarini (ʻ ‘ ’ ` ʼ) bitta ASCII apostrofga keltiradi. */
export function normalizeApostrophes(text: string): string {
  return text.replace(/[ʻʼ‘’`´]/g, "'");
}

/** Embedding uchun yagona ko'rinish: NFC, lotin yozuvi, bir xil apostrof, ortiqcha bo'shliqsiz. */
export function normalizeForEmbedding(text: string): string {
  return normalizeApostrophes(cyrillicToLatin(text.normalize("NFC")))
    .replace(/\s+/g, " ")
    .trim();
}

/** Matn asosan qaysi yozuvda ekanini aniqlaydi (javob shu yozuvda qaytadi). */
export function detectScript(text: string): Script {
  let cyr = 0;
  let lat = 0;
  for (const ch of text) {
    if (CYRILLIC_LETTER.test(ch)) cyr++;
    else if (LATIN_LETTER.test(ch)) lat++;
  }
  return cyr > lat ? "cyrillic" : "latin";
}

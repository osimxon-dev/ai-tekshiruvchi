/**
 * Gemini tokenizerining lokal versiyasi yo'q, shuning uchun tokenlar belgilar soni orqali taxmin qilinadi.
 * O'zbek lotin matni uchun ~4 belgi ≈ 1 token (eval bosqichida countTokens bilan aniqlashtiriladi).
 */
export const CHARS_PER_TOKEN = 4;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

export function tokensToChars(tokens: number): number {
  return tokens * CHARS_PER_TOKEN;
}

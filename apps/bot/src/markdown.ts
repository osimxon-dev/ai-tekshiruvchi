export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Kod bo'laklari vaqtincha shu belgi bilan almashtiriladi: ichidagi ** formatlanmasin. */
const MARK = "\uE000";

/**
 * Modelning oddiy Markdown'ini (``` blok, `kod`, **qalin**, # sarlavha) Telegram HTML'iga o'giradi.
 * Juftlanmagan belgilar o'z holicha qoladi, shuning uchun natija har doim yaroqli HTML.
 */
export function markdownToHtml(markdown: string): string {
  const codes: string[] = [];
  const keep = (html: string) => `${MARK}${codes.push(html) - 1}${MARK}`;
  return escapeHtml(markdown.replaceAll(MARK, ""))
    .replace(/```[^\n`]*\n([\s\S]*?)\n?```/g, (_, code: string) => keep(`<pre>${code}</pre>`))
    .replace(/`([^`\n]+)`/g, (_, code: string) => keep(`<code>${code}</code>`))
    .replace(/^#{1,6} +(.+)$/gm, (_, title: string) => `<b>${title.replaceAll("**", "")}</b>`)
    .replace(/\*\*(?=\S)([^*\n]+?)\*\*/g, "<b>$1</b>")
    .replace(/^(\s*)[*-] +/gm, "$1• ")
    .replace(new RegExp(`${MARK}(\\d+)${MARK}`, "g"), (_, i: string) => codes[Number(i)]!);
}

/** Xabar chegarasida bo'lingan kod blokini yopib, keyingi xabarda qayta ochadi. */
export function balanceFences(parts: string[]): string[] {
  let open = false;
  return parts.map((part) => {
    const text = open ? `\`\`\`\n${part}` : part;
    open = (text.match(/```/g)?.length ?? 0) % 2 === 1;
    return open ? `${text}\n\`\`\`` : text;
  });
}

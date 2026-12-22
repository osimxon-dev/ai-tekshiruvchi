import { describe, expect, it } from "vitest";
import { balanceFences, markdownToHtml } from "./markdown";

describe("markdownToHtml", () => {
  it("qalin, sarlavha, ro'yxat va kodni o'giradi", () => {
    expect(markdownToHtml("## Reja **1**\n- **Non** oling\n* `npm i`")).toBe("<b>Reja 1</b>\n• <b>Non</b> oling\n• <code>npm i</code>");
    expect(markdownToHtml("```js\nif (a < b) **x**\n```")).toBe("<pre>if (a &lt; b) **x**</pre>");
  });
  it("juftlanmagan belgilar va oddiy matn buzilmaydi", () => {
    for (const text of ["2 ** 3", "**ochiq", "`ochiq", "fayl_nomi_1.pdf", "3 * 4 = 12"]) expect(markdownToHtml(text)).toBe(text);
  });
  it("foydalanuvchi HTML'i ekranlanadi", () => {
    expect(markdownToHtml("**<b>** & `<i>`")).toBe("<b>&lt;b&gt;</b> &amp; <code>&lt;i&gt;</code>");
  });
  it("qalin matn ichidagi kod teglari to'g'ri joylashadi", () => {
    expect(markdownToHtml("**a `b` c**")).toBe("<b>a <code>b</code> c</b>");
    expect(markdownToHtml("**a `b** c`")).toBe("**a <code>b** c</code>");
  });
});

it("balanceFences bo'lingan kod blokini yopadi va qayta ochadi", () => {
  expect(balanceFences(["matn\n```\na", "b\n```\noxiri", "yana"])).toEqual(["matn\n```\na\n```", "```\nb\n```\noxiri", "yana"]);
});

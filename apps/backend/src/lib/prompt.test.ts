import { describe, expect, it } from "vitest";
import { makeChunk } from "../test/fakes";
import { ANSWER_RESPONSE_SCHEMA, ANSWER_SYSTEM_PROMPT, buildAnswerPrompt } from "./prompt";

describe("buildAnswerPrompt", () => {
  it("manbalarni raqam, hujjat nomi va sahifa bilan joylaydi", () => {
    const prompt = buildAnswerPrompt(
      "Ta'til necha kun?",
      [makeChunk({ page: 2 }), makeChunk({ page: null, documentName: "eslatma.docx", content: "Boshqa matn" })],
      "latin",
    );
    expect(prompt).toContain('<manba raqam="1" joy="qoidalar.pdf, 2-sahifa">');
    expect(prompt).toContain('<manba raqam="2" joy="eslatma.docx">');
    expect(prompt).toContain("Boshqa matn");
    expect(prompt).toContain("Savol (lotin yozuvida): Ta'til necha kun?");
  });

  it("kirill savolda yozuvni ko'rsatadi", () => {
    expect(buildAnswerPrompt("Таътил?", [makeChunk()], "cyrillic")).toContain("kirill yozuvida");
  });
});

describe("system prompt va schema", () => {
  it("to'qimaslik qoidasi va majburiy maydonlar bor", () => {
    expect(ANSWER_SYSTEM_PROMPT).toMatch(/to'qima/);
    expect(ANSWER_RESPONSE_SCHEMA.required).toEqual(["found", "answer", "sourceNumbers"]);
  });
});

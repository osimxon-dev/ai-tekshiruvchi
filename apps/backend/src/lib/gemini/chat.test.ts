import { describe, expect, it } from "vitest";
import { jsonResponse, queuedFetch } from "../../test/fakes";
import { createGeminiChatClient, extractResponseText, parseJsonText } from "./chat";

describe("extractResponseText", () => {
  it("matn qismlarini birlashtiradi, thought qismlarini tashlaydi", () => {
    const text = extractResponseText({
      candidates: [{ content: { parts: [{ text: "ichki fikr", thought: true }, { text: '{"a":' }, { text: "1}" }] } }],
    });
    expect(text).toBe('{"a":1}');
  });
  it("bloklangan so'rovda xato", () => {
    expect(() => extractResponseText({ promptFeedback: { blockReason: "SAFETY" } })).toThrow(/rad/);
  });
  it("bo'sh javobda xato", () => {
    expect(() => extractResponseText({ candidates: [{ finishReason: "MAX_TOKENS" }] })).toThrow(/bo'sh/);
  });
});

describe("parseJsonText", () => {
  it("JSON ni o'qiydi yoki tushunarli xato beradi", () => {
    expect(parseJsonText('{"found":true}')).toEqual({ found: true });
    expect(() => parseJsonText("not json")).toThrow(/JSON/);
  });
});

describe("createGeminiChatClient", () => {
  it("systemInstruction, JSON schema va modelni to'g'ri yuboradi", async () => {
    const fetchImpl = queuedFetch(jsonResponse({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }));
    const client = createGeminiChatClient({ apiKey: "k", model: "gemini-test", fetchImpl });
    const result = await client.generateJson({ system: "SYS", prompt: "PROMPT", schema: { type: "OBJECT" } });
    expect(result).toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("models/gemini-test:generateContent");
    const body = JSON.parse(init.body as string);
    expect(body.systemInstruction.parts[0].text).toBe("SYS");
    expect(body.contents[0].parts[0].text).toBe("PROMPT");
    expect(body.generationConfig).toEqual({ responseMimeType: "application/json", responseSchema: { type: "OBJECT" } });
  });

  it("generateText JSON rejimisiz, suhbat tarixi bilan ishlaydi", async () => {
    const fetchImpl = queuedFetch(jsonResponse({ candidates: [{ content: { parts: [{ text: "Salom!" }] } }] }));
    const client = createGeminiChatClient({ apiKey: "k", model: "m", fetchImpl });
    expect(await client.generateText({
      system: "SYS",
      prompt: "Salom",
      history: [{ role: "user", content: "a" }, { role: "assistant", content: "b" }],
    })).toBe("Salom!");
    const body = JSON.parse((fetchImpl.mock.calls[0]![1] as RequestInit).body as string);
    expect(body.contents.map((c: { role: string; parts: { text: string }[] }) => [c.role, c.parts[0]!.text])).toEqual([
      ["user", "a"],
      ["model", "b"],
      ["user", "Salom"],
    ]);
    expect(body.generationConfig).toEqual({});
  });

  it("faylni savoldan oldin base64 qilib yuboradi", async () => {
    const fetchImpl = queuedFetch(jsonResponse({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }));
    const client = createGeminiChatClient({ apiKey: "k", model: "m", fetchImpl });
    await client.generateText({ system: "", prompt: "Bu nima?", file: { mimeType: "image/jpeg", bytes: new Uint8Array([1, 2, 3]) } });
    const body = JSON.parse((fetchImpl.mock.calls[0]![1] as RequestInit).body as string);
    expect(body.contents[0].parts).toEqual([{ inlineData: { mimeType: "image/jpeg", data: "AQID" } }, { text: "Bu nima?" }]);
  });

  describe("zaxira model", () => {
    const ok = () => jsonResponse({ candidates: [{ content: { parts: [{ text: "ok" }] } }] });
    const make = (fetchImpl: ReturnType<typeof queuedFetch>) =>
      createGeminiChatClient({ apiKey: "k", model: "a", fallbackModels: ["a", "b"], maxRetries: 0, fetchImpl });
    const ask = { system: "", prompt: "x" };

    it("asosiy model band bo'lsa yoki javob bermasa keyingisi ishlatiladi", async () => {
      for (const failure of [jsonResponse({}, 429), jsonResponse({}, 404), new Error("timeout")]) {
        const fetchImpl = queuedFetch(failure, ok());
        expect(await make(fetchImpl).generateText(ask)).toBe("ok");
        expect(String(fetchImpl.mock.calls[1]![0])).toContain("models/b:");
      }
    });

    it("faqat oxirgi model qayta uriniladi", async () => {
      const fetchImpl = queuedFetch(jsonResponse({}, 503), jsonResponse({}, 503), ok());
      const client = createGeminiChatClient({ apiKey: "k", model: "a", fallbackModels: ["b"], maxRetries: 1, sleep: async () => {}, fetchImpl });
      expect(await client.generateText(ask)).toBe("ok");
      expect(fetchImpl.mock.calls.map((c) => /models\/(\w):/.exec(String(c[0]))![1])).toEqual(["a", "b", "b"]);
    });

    it("hammasi band bo'lsa oxirgi xato, 400 da esa darhol xato qaytadi", async () => {
      await expect(make(queuedFetch(jsonResponse({}, 503), jsonResponse({}, 429))).generateText(ask)).rejects.toMatchObject({
        code: "UPSTREAM_BUSY",
      });
      const bad = queuedFetch(jsonResponse({}, 400), ok());
      await expect(make(bad).generateText(ask)).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });
      expect(bad).toHaveBeenCalledOnce();
    });
  });

  it("temperature berilsa yuboradi", async () => {
    const fetchImpl = queuedFetch(jsonResponse({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }));
    const client = createGeminiChatClient({ apiKey: "k", model: "m", temperature: 0.2, fetchImpl });
    await client.generateJson({ system: "", prompt: "", schema: {} });
    const body = JSON.parse((fetchImpl.mock.calls[0]![1] as RequestInit).body as string);
    expect(body.generationConfig.temperature).toBe(0.2);
  });
});

import { describe, expect, it, vi } from "vitest";
import { errorCode, userMessageFor } from "./errors";
import { downloadTelegramFile, FileDownloadError, FileTooLargeError, isSupportedFileBytes, isSupportedFileName } from "./files";
import { escapeHtml } from "./markdown";
import { formatAnswer, formatDocumentLine, splitText, TEXT, truncate } from "./messages";
import { createThrottle } from "./throttle";
import { makeDoc } from "./test/harness";

describe("messages", () => {
  it("escapeHtml", () => {
    expect(escapeHtml("a < b & c > d")).toBe("a &lt; b &amp; c &gt; d");
  });
  it("truncate", () => {
    expect(truncate("abc", 5)).toBe("abc");
    expect(truncate("abcdef", 4)).toBe("abc…");
  });
  it("formatAnswer: sahifasiz manba faqat nom bilan", () => {
    const text = formatAnswer({
      found: true,
      answer: "Javob",
      sources: [{ documentId: "d", documentName: "eslatma.docx", page: null, chunkIndex: 0, snippet: "", similarity: 1 }],
    });
    expect(text).toEqual(["Javob\n\n📎 <b>Manba:</b> «eslatma.docx»"]);
  });
  it("formatAnswer: juda uzun javob Telegram chegarasidan oshmaydigan bo'laklarga bo'linadi", () => {
    const messages = formatAnswer({ found: false, answer: "x".repeat(10_000), sources: [] });
    expect(messages.join("")).toHaveLength(10_000);
    for (const m of messages) expect(m.length).toBeLessThan(4096);
  });
  it("splitText qator, keyin so'z chegarasidan bo'ladi", () => {
    expect(splitText("bir ikki\nuch", 10)).toEqual(["bir ikki", "uch"]);
    expect(splitText("bir ikki uch", 9)).toEqual(["bir ikki", "uch"]);
    expect(splitText("qisqa", 10)).toEqual(["qisqa"]);
  });
  it("formatDocumentLine: holat belgilari", () => {
    expect(formatDocumentLine(makeDoc(), true)).toBe("✅ mehnat-qoidalari.pdf");
    expect(formatDocumentLine(makeDoc({ status: "failed" }), false)).toBe("mehnat-qoidalari.pdf ⚠️");
  });
});

describe("errors", () => {
  it("AppError ko'rinishidagi xatoning xabarini qaytaradi", () => {
    expect(userMessageFor(Object.assign(new Error("AI band"), { code: "UPSTREAM_BUSY" }))).toBe("AI band");
  });
  it("boshqa xatolar uchun umumiy xabar", () => {
    expect(userMessageFor(new Error("ichki"))).toBe(TEXT.genericError);
    expect(userMessageFor("satr")).toBe(TEXT.genericError);
    expect(userMessageFor(Object.assign(new Error("x"), { code: 400 }))).toBe(TEXT.genericError);
  });
  it("errorCode", () => {
    expect(errorCode(Object.assign(new Error(), { code: "X" }))).toBe("X");
    expect(errorCode(null)).toBeUndefined();
  });
});

describe("files", () => {
  it("isSupportedFileName", () => {
    expect(isSupportedFileName("A.PDF")).toBe(true);
    expect(isSupportedFileName("b.docx")).toBe(true);
    expect(isSupportedFileName("c.doc")).toBe(false);
    expect(isSupportedFileName("noext")).toBe(false);
  });

  it("isSupportedFileBytes magic bytes va UTF-8 ni tekshiradi", () => {
    expect(isSupportedFileBytes("a.pdf", new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]))).toBe(true);
    expect(isSupportedFileBytes("a.pdf", new TextEncoder().encode("not pdf"))).toBe(false);
    expect(isSupportedFileBytes("b.docx", new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
    expect(isSupportedFileBytes("b.docx", new TextEncoder().encode("not zip"))).toBe(false);
    expect(isSupportedFileBytes("c.txt", new TextEncoder().encode("Salom"))).toBe(true);
    expect(isSupportedFileBytes("c.txt", new Uint8Array([0x41, 0x00]))).toBe(false);
  });

  it("downloadTelegramFile baytlarni qaytaradi", async () => {
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
    expect(await downloadTelegramFile("T", "p/f.pdf", fetchImpl as never)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("downloadTelegramFile content-length yoki stream hajmi maxBytes dan oshsa FileTooLargeError", async () => {
    const byHeader = vi.fn(async () => new Response("x", { headers: { "content-length": "100" } }));
    await expect(downloadTelegramFile("T", "p/f.pdf", byHeader as never, 10)).rejects.toBeInstanceOf(FileTooLargeError);

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(6));
        controller.enqueue(new Uint8Array(6));
        controller.close();
      },
    });
    const byStream = vi.fn(async () => new Response(stream));
    await expect(downloadTelegramFile("T", "p/f.pdf", byStream as never, 10)).rejects.toBeInstanceOf(FileTooLargeError);
  });

  it("HTTP xatosi yoki tarmoq xatosi — tokensiz FileDownloadError", async () => {
    const bad = vi.fn(async () => new Response("", { status: 404 }));
    await expect(downloadTelegramFile("SECRET", "p", bad as never)).rejects.toBeInstanceOf(FileDownloadError);
    const down = vi.fn(async () => Promise.reject(new Error("SECRET url")));
    const err = await downloadTelegramFile("SECRET", "p", down as never).catch((e: Error) => e);
    expect(err).toBeInstanceOf(FileDownloadError);
    expect(String((err as Error).message)).not.toContain("SECRET");
  });
});

describe("throttle", () => {
  it("oyna ichida limit, keyin qayta ruxsat", () => {
    let t = 0;
    const th = createThrottle({ windowMs: 1000, max: 1, now: () => t });
    expect(th.hit("u")).toBeNull();
    expect(th.hit("u")).toBe(1);
    t = 1000;
    expect(th.hit("u")).toBeNull();
  });

  it("joy to'lganda faqat muddati o'tganlar o'chadi, faol limitlar saqlanadi", () => {
    let t = 0;
    const th = createThrottle({ windowMs: 1000, max: 1, now: () => t, maxKeys: 2 });
    th.hit("eski");
    t = 500;
    th.hit("faol");
    t = 1000;
    th.hit("yangi");
    expect(th.hit("faol")).toBe(1);
  });
});

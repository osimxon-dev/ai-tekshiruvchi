import { describe, expect, it, vi } from "vitest";
import { BOT_COMMANDS } from "./commands";
import { TEXT } from "./messages";
import { createThrottle } from "./throttle";
import { CHAT_ID, DOC_ID, makeDoc, setupBot, TOKEN, USER_ID } from "./test/harness";

const found = {
  found: true,
  answer: "Yiliga 21 kun ta'til beriladi.",
  sources: [
    { documentId: DOC_ID, documentName: "mehnat-qoidalari.pdf", page: 2, chunkIndex: 1, snippet: "…", similarity: 0.8 },
    { documentId: DOC_ID, documentName: "mehnat-qoidalari.pdf", page: 2, chunkIndex: 2, snippet: "…", similarity: 0.7 },
  ],
};

describe("/start va umumiy", () => {
  it("/start: foydalanuvchini Telegram ID bilan yozadi va qo'llanma yuboradi", async () => {
    const t = setupBot();
    await t.sendText("/start");
    expect(t.services.ensureUser).toHaveBeenCalledWith(CHAT_ID);
    expect(t.sent()[0]!.payload).toMatchObject({ chat_id: CHAT_ID, text: TEXT.start, parse_mode: "HTML" });
  });

  it("guruh chatlarida ishlamaydi", async () => {
    const t = setupBot();
    await t.sendText("/start", { id: -100, type: "group", title: "G" });
    expect(t.calls).toHaveLength(0);
    expect(t.services.ensureUser).not.toHaveBeenCalled();
  });

  it("menyudagi har bir buyruq botda bor", async () => {
    for (const { command } of BOT_COMMANDS) {
      const t = setupBot();
      await t.sendText(`/${command}`);
      expect(t.lastText()).not.toBe(TEXT.unknownCommand);
    }
  });

  it("noma'lum buyruq — yordam xabari", async () => {
    const t = setupBot();
    await t.sendText("/nimadir");
    expect(t.lastText()).toBe(TEXT.unknownCommand);
  });
});

describe("savol-javob", () => {
  it("tanlangan hujjat bo'yicha javob va manbani (takrorsiz) yuboradi, tarixga yozadi", async () => {
    const t = setupBot();
    t.services.getSelectedDocument.mockResolvedValue(makeDoc());
    t.services.ask.mockResolvedValue(found);
    await t.sendText("Ta'til necha kun?");

    expect(t.services.ask).toHaveBeenCalledWith(USER_ID, "Ta'til necha kun?", [DOC_ID]);
    expect(t.sent("sendChatAction")[0]!.payload).toMatchObject({ action: "typing" });
    const text = t.lastText();
    expect(text).toContain("Yiliga 21 kun");
    expect(text).toContain("«mehnat-qoidalari.pdf», 2-sahifa");
    expect(text.match(/2-sahifa/g)).toHaveLength(1);
    expect(t.services.recordExchange).toHaveBeenCalledWith(USER_ID, "Ta'til necha kun?", found);
  });

  it("uzoq javobda 'yozmoqda' holati yangilanib turadi va javobdan keyin to'xtaydi", async () => {
    vi.useFakeTimers();
    try {
      const t = setupBot();
      t.services.ask.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(found), 9_000)));
      const done = t.sendText("Savol?");
      await vi.advanceTimersByTimeAsync(9_000);
      await done;
      expect(t.sent("sendChatAction")).toHaveLength(3); // 0, 4 va 8-soniya
      await vi.advanceTimersByTimeAsync(20_000);
      expect(t.sent("sendChatAction")).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("'topilmadi' javobida manba ko'rsatilmaydi", async () => {
    const t = setupBot();
    t.services.getSelectedDocument.mockResolvedValue(makeDoc());
    await t.sendText("Direktor kim?");
    expect(t.lastText()).toBe("Bu savolga javob hujjatda topilmadi.");
  });

  it("javobdagi HTML belgilar ekranlanadi", async () => {
    const t = setupBot();
    t.services.getSelectedDocument.mockResolvedValue(makeDoc({ name: "<b>x</b>.pdf" }));
    t.services.ask.mockResolvedValue({ ...found, answer: "<script>alert(1)</script> & boshqa" });
    await t.sendText("Savol?");
    expect(t.lastText()).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; boshqa");
  });

  it("hujjat tanlanmagan bo'lsa — barcha hujjatlar bo'yicha so'raydi", async () => {
    const t = setupBot();
    await t.sendText("Savol?");
    expect(t.services.ask).toHaveBeenCalledWith(USER_ID, "Savol?", undefined);
  });

  it("javob qilib yozilgan savolga o'sha xabar (yoki ajratilgan qismi) qo'shiladi", async () => {
    const t = setupBot();
    await t.sendMessage({ text: "Bu nima degani?", reply_to_message: { text: "Neustoyka 0,5%" } });
    expect(t.services.ask).toHaveBeenLastCalledWith(USER_ID, expect.stringMatching(/^Bu nima degani\?[^]*«Neustoyka 0,5%»$/), undefined);
    await t.sendMessage({ text: "Bu-chi?", quote: { text: "0,5%" }, reply_to_message: { text: "Neustoyka 0,5%" } });
    expect(t.services.ask).toHaveBeenLastCalledWith(USER_ID, expect.stringContaining("«0,5%»"), undefined);
  });

  it("rasmga javob qilib yozilgan savol o'sha rasm haqida", async () => {
    const t = setupBot();
    await t.sendMessage({ text: "Narxi qancha?", reply_to_message: { photo: [{ file_id: "S" }, { file_id: "L" }] } });
    expect(t.services.askAboutImage).toHaveBeenCalledWith(USER_ID, "Narxi qancha?", expect.anything());
    expect(t.services.ask).not.toHaveBeenCalled();
  });

  it("backend AppError xabari foydalanuvchiga o'zbekcha ko'rsatiladi", async () => {
    const t = setupBot();
    t.services.getSelectedDocument.mockResolvedValue(makeDoc());
    t.services.ask.mockRejectedValue(Object.assign(new Error("AI xizmati hozir band."), { code: "UPSTREAM_BUSY" }));
    await t.sendText("Savol?");
    expect(t.lastText()).toBe("AI xizmati hozir band.");
  });

  it("kutilmagan xatoning ichki tafsiloti chiqmaydi", async () => {
    const t = setupBot();
    t.services.getSelectedDocument.mockRejectedValue(new Error("connection string postgres://secret"));
    await t.sendText("Savol?");
    expect(t.lastText()).toBe(TEXT.genericError);
    expect(JSON.stringify(t.logger.error.mock.calls)).not.toContain("secret");
  });

  it("juda tez-tez yozilsa — limit xabari, Gemini chaqirilmaydi", async () => {
    const t = setupBot({ throttle: createThrottle({ windowMs: 60_000, max: 1 }) });
    t.services.getSelectedDocument.mockResolvedValue(makeDoc());
    await t.sendText("Birinchi savol?");
    await t.sendText("Ikkinchi savol?");
    expect(t.services.ask).toHaveBeenCalledTimes(1);
    expect(t.lastText()).toMatch(/Juda tez-tez/);
  });

  it("unlimited foydalanuvchi limitdan o'tadi, hit() chaqirilmaydi", async () => {
    const throttle = { hit: vi.fn(() => 30) }; // oddiy foydalanuvchi uchun har doim bloklaydi
    const t = setupBot({ throttle });
    t.services.ensureUser.mockResolvedValue({ id: USER_ID, unlimited: true });
    t.services.getSelectedDocument.mockResolvedValue(makeDoc());
    await t.sendText("Birinchi savol?");
    await t.sendDocument({ file_name: "a.pdf", file_size: 10 });
    expect(throttle.hit).not.toHaveBeenCalled();
    expect(t.services.ask).toHaveBeenCalledTimes(1);
    expect(t.services.indexDocument).toHaveBeenCalledTimes(1);
  });

  it("uzun javob bir nechta xabarda, manba faqat oxirgisida", async () => {
    const t = setupBot();
    t.services.ask.mockResolvedValue({ ...found, answer: "so'z ".repeat(1500) });
    await t.sendText("Savol?");
    const texts = t.sent().map((c) => String(c.payload.text));
    expect(texts.length).toBeGreaterThan(1);
    expect(texts.filter((x) => x.includes("Manba"))).toEqual([texts.at(-1)]);
  });
});

describe("ovozli xabar va rasm", () => {
  const voice = (duration: number) => ({ voice: { file_id: "V1", file_unique_id: "V", duration, mime_type: "audio/ogg" } });
  const photo = [{ file_id: "S" }, { file_id: "L" }];

  it("ovoz matnga aylanadi, ko'rsatiladi va oddiy savol kabi javob oladi", async () => {
    const t = setupBot();
    await t.sendMessage(voice(5));
    expect(t.services.transcribe).toHaveBeenCalledWith({ mimeType: "audio/ogg", bytes: expect.any(Uint8Array) });
    expect(t.sent()[0]!.payload.text).toContain("Poytaxt qaysi shahar?");
    expect(t.services.ask).toHaveBeenCalledWith(USER_ID, "Poytaxt qaysi shahar?", undefined);
    expect(t.services.recordExchange).toHaveBeenCalledOnce();
  });

  it("nutq bo'lmasa yoki juda uzun bo'lsa — savol berilmaydi", async () => {
    const t = setupBot();
    t.services.transcribe.mockResolvedValue("");
    await t.sendMessage(voice(5));
    expect(t.lastText()).toBe(TEXT.noSpeech);
    await t.sendMessage(voice(301));
    expect(t.lastText()).toBe(TEXT.voiceTooLong(5));
    expect(t.services.transcribe).toHaveBeenCalledOnce();
    expect(t.services.ask).not.toHaveBeenCalled();
  });

  it("rasmning eng kattasi izohdagi savol bilan yuboriladi va tarixga yoziladi", async () => {
    const t = setupBot();
    await t.sendMessage({ photo, caption: "Bu nima?" });
    expect(t.sent("getFile")[0]!.payload).toMatchObject({ file_id: "L" });
    expect(t.services.askAboutImage).toHaveBeenCalledWith(USER_ID, "Bu nima?", { mimeType: "image/jpeg", bytes: expect.any(Uint8Array) });
    expect(t.services.recordExchange).toHaveBeenCalledWith(USER_ID, "[Rasm] Bu nima?", expect.anything());
    expect(t.lastText()).toBe("Rasmda mushuk bor.");
  });

  it("fayl qilib yuborilgan rasm va audio ham tushuniladi", async () => {
    const t = setupBot();
    await t.sendMessage({ document: { file_id: "P1", file_name: "a.png", mime_type: "image/png", file_size: 10 }, caption: "Nima bu?" });
    expect(t.services.askAboutImage).toHaveBeenCalledWith(USER_ID, "Nima bu?", { mimeType: "image/png", bytes: expect.any(Uint8Array) });
    expect(t.services.indexDocument).not.toHaveBeenCalled();
    await t.sendMessage({ audio: { file_id: "A1", duration: 9, mime_type: "audio/mpeg" } });
    expect(t.services.transcribe).toHaveBeenCalledWith({ mimeType: "audio/mpeg", bytes: expect.any(Uint8Array) });
  });

  it("14 MB dan katta rasm yuklab olinmaydi", async () => {
    const t = setupBot();
    await t.sendMessage({ document: { file_id: "P1", mime_type: "image/png", file_size: 15 * 1024 * 1024 } });
    expect(t.lastText()).toBe(TEXT.fileTooLarge(14));
    expect(t.sent("getFile")).toHaveLength(0);
  });

  it("izohsiz rasmda ham javob beradi, limit rasm va ovozga ham amal qiladi", async () => {
    const t = setupBot({ throttle: createThrottle({ windowMs: 60_000, max: 1 }) });
    await t.sendMessage({ photo });
    expect(t.services.askAboutImage).toHaveBeenCalledOnce();
    await t.sendMessage({ photo });
    await t.sendMessage(voice(5));
    expect(t.services.askAboutImage).toHaveBeenCalledOnce();
    expect(t.services.transcribe).not.toHaveBeenCalled();
  });
});

describe("fayl yuborish", () => {
  it("PDF: yuklab oladi, indekslaydi, eski tanlovni bekor qiladi va holat xabarini yangilaydi", async () => {
    const t = setupBot();
    await t.sendDocument({ file_name: "mehnat-qoidalari.pdf", mime_type: "application/pdf", file_size: 1000 });

    expect(t.sent()[0]!.payload.text).toContain("indekslayapman");
    expect(t.sent("getFile")[0]!.payload).toMatchObject({ file_id: "F1" });
    expect(t.fetchImpl).toHaveBeenCalledWith(`https://api.telegram.org/file/bot${TOKEN}/documents/file_1.pdf`, expect.anything());
    expect(t.services.indexDocument).toHaveBeenCalledWith(USER_ID, {
      name: "mehnat-qoidalari.pdf",
      mimeType: "application/pdf",
      bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
    });
    expect(t.services.selectDocument).toHaveBeenCalledWith(USER_ID, null);
    const edit = t.sent("editMessageText")[0]!.payload;
    expect(edit).toMatchObject({ chat_id: CHAT_ID, message_id: 100 });
    expect(edit.text).toContain("tayyor: 3 sahifa");
  });

  it("faylga yozilgan izoh — shu hujjat bo'yicha savol", async () => {
    const t = setupBot();
    await t.sendMessage({ document: { file_id: "F1", file_name: "a.pdf", file_size: 10 }, caption: "Muddati qachon?" });
    expect(t.services.ask).toHaveBeenCalledWith(USER_ID, "Muddati qachon?", [DOC_ID]);

    t.services.indexDocument.mockRejectedValue(Object.assign(new Error("Buzilgan"), { code: "UNSUPPORTED_FILE" }));
    await t.sendMessage({ document: { file_id: "F1", file_name: "a.pdf", file_size: 10 }, caption: "Muddati qachon?" });
    expect(t.services.ask).toHaveBeenCalledOnce();
  });

  it("qo'llab-quvvatlanmaydigan format — indekslanmaydi", async () => {
    const t = setupBot();
    await t.sendDocument({ file_name: "rasm.png", file_size: 10 });
    expect(t.lastText()).toBe(TEXT.unsupportedFile);
    expect(t.services.indexDocument).not.toHaveBeenCalled();
  });

  it("noto'g'ri format (.exe) — rad etiladi va yuklab olinmaydi", async () => {
    const t = setupBot();
    await t.sendDocument({ file_name: "dastur.exe", mime_type: "application/x-msdownload", file_size: 2048 });
    expect(t.lastText()).toBe(TEXT.unsupportedFile);
    expect(t.sent("getFile")).toHaveLength(0);
    expect(t.services.indexDocument).not.toHaveBeenCalled();
  });

  it("bir vaqtda ikki fayl yuborilsa — ikkalasi ham indekslanadi", async () => {
    const t = setupBot();
    t.fetchImpl
      .mockResolvedValueOnce(new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])))
      .mockResolvedValueOnce(new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04])));
    const doc1 = makeDoc({ id: "44444444-4444-4444-8444-444444444444", name: "bir.pdf", pageCount: 2 });
    const doc2 = makeDoc({ id: "55555555-5555-4555-8555-555555555555", name: "ikki.docx", pageCount: null });
    t.services.indexDocument.mockResolvedValueOnce(doc1).mockResolvedValueOnce(doc2);

    await Promise.all([
      t.sendDocument({ file_id: "F1", file_unique_id: "U1", file_name: "bir.pdf", mime_type: "application/pdf", file_size: 500 }),
      t.sendDocument({
        file_id: "F2",
        file_unique_id: "U2",
        file_name: "ikki.docx",
        mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        file_size: 700,
      }),
    ]);

    expect(t.services.indexDocument).toHaveBeenCalledTimes(2);
    expect(t.services.indexDocument).toHaveBeenCalledWith(USER_ID, expect.objectContaining({ name: "bir.pdf" }));
    expect(t.services.indexDocument).toHaveBeenCalledWith(USER_ID, expect.objectContaining({ name: "ikki.docx" }));
    expect(t.sent("editMessageText")).toHaveLength(2);
  });

  it("20 MB dan katta fayl — yuklab olinmaydi", async () => {
    const t = setupBot();
    await t.sendDocument({ file_name: "katta.pdf", file_size: 25 * 1024 * 1024 });
    expect(t.lastText()).toBe(TEXT.fileTooLarge(20));
    expect(t.sent("getFile")).toHaveLength(0);
  });

  it("file_size bo'lmasa ham maxFileBytes dan katta oqim rad etiladi", async () => {
    const t = setupBot({ maxFileBytes: 5 });
    t.fetchImpl.mockResolvedValueOnce(new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31])));
    await t.sendDocument({ file_name: "katta.pdf", file_size: undefined });
    expect(t.sent("editMessageText")[0]!.payload.text).toContain("oshmasligi kerak");
    expect(t.services.indexDocument).not.toHaveBeenCalled();
  });

  it("kengaytmaga mos kelmaydigan magic bytes — indekslanmaydi", async () => {
    const t = setupBot();
    t.fetchImpl.mockResolvedValueOnce(new Response(new TextEncoder().encode("bu pdf emas")));
    await t.sendDocument({ file_name: "soxta.pdf", file_size: 11 });
    expect(t.sent("editMessageText")[0]!.payload.text).toBe(TEXT.unsupportedFile);
    expect(t.services.indexDocument).not.toHaveBeenCalled();
  });

  it("indekslash xatosi holat xabarida o'zbekcha ko'rsatiladi", async () => {
    const t = setupBot();
    t.services.indexDocument.mockRejectedValue(
      Object.assign(new Error("Hujjatdan matn ajratib bo'lmadi."), { code: "EMPTY_DOCUMENT" }),
    );
    await t.sendDocument({ file_name: "skan.pdf", file_size: 1000 });
    expect(t.sent("editMessageText")[0]!.payload.text).toBe("❌ Hujjatni indekslab bo'lmadi: Hujjatdan matn ajratib bo'lmadi.");
    expect(t.services.selectDocument).not.toHaveBeenCalled();
  });

  it("yuklab olish xatosida token xabarda ham, logda ham chiqmaydi", async () => {
    const t = setupBot();
    t.fetchImpl.mockRejectedValue(new Error(`fetch failed https://api.telegram.org/file/bot${TOKEN}/x`));
    await t.sendDocument({ file_name: "a.pdf", file_size: 1000 });
    const everything = JSON.stringify([t.calls, t.logger.warn.mock.calls, t.logger.error.mock.calls]);
    expect(everything).not.toContain(TOKEN);
    expect(t.sent("editMessageText")[0]!.payload.text).toContain("yuklab olib bo'lmadi");
  });
});

describe("/docs", () => {
  const docs = [makeDoc(), makeDoc({ id: "33333333-3333-4333-8333-333333333333", name: "eslatma.txt", pageCount: null })];

  it("ro'yxatni tanlash va o'chirish tugmalari bilan ko'rsatadi", async () => {
    const t = setupBot();
    t.services.listDocuments.mockResolvedValue(docs);
    t.services.getSelectedDocument.mockResolvedValue(docs[0]!);
    await t.sendText("/docs");
    const keyboard = (t.sent()[0]!.payload.reply_markup as { inline_keyboard: { text: string; callback_data: string }[][] })
      .inline_keyboard;
    expect(keyboard).toHaveLength(2);
    expect(keyboard[0]![0]).toEqual({ text: "✅ mehnat-qoidalari.pdf", callback_data: `sel:${DOC_ID}` });
    expect(keyboard[0]!.slice(1).map((k) => k.callback_data)).toEqual([`sum:${DOC_ID}`, `del:${DOC_ID}`]);
    expect(keyboard[1]![0]!.text).toBe("eslatma.txt");
    for (const row of keyboard) for (const b of row) expect(Buffer.byteLength(b.callback_data)).toBeLessThanOrEqual(64);
  });

  it("hujjat yo'q bo'lsa — tushuntiradi", async () => {
    const t = setupBot();
    await t.sendText("/docs");
    expect(t.lastText()).toBe(TEXT.noDocuments);
  });

  it("tanlash tugmasi hujjatni tanlaydi va ro'yxatni yangilaydi", async () => {
    const t = setupBot();
    t.services.listDocuments.mockResolvedValue(docs);
    await t.sendCallback(`sel:${DOC_ID}`);
    expect(t.services.selectDocument).toHaveBeenCalledWith(USER_ID, DOC_ID);
    expect(t.sent("answerCallbackQuery")[0]!.payload).toMatchObject({ text: "✅ Tanlandi" });
    expect(t.sent("editMessageText")).toHaveLength(1);
  });

  it("tanlangan hujjatni yana bosish tanlovni bekor qiladi", async () => {
    const t = setupBot();
    t.services.listDocuments.mockResolvedValue(docs);
    t.services.getSelectedDocument.mockResolvedValue(docs[0]!);
    await t.sendCallback(`sel:${DOC_ID}`);
    expect(t.services.selectDocument).toHaveBeenCalledWith(USER_ID, null);
  });

  it("ro'yxat o'zgarmasa ham tugma xato bermaydi (message is not modified)", async () => {
    const t = setupBot({}, (method) =>
      method === "editMessageText"
        ? { ok: false, error_code: 400, description: "Bad Request: message is not modified: specified new message content is exactly the same" }
        : undefined,
    );
    t.services.listDocuments.mockResolvedValue(docs);
    await t.sendCallback(`sel:${DOC_ID}`);
    expect(t.sent("answerCallbackQuery")).toHaveLength(1);
    expect(t.sent("answerCallbackQuery")[0]!.payload).toMatchObject({ text: "✅ Tanlandi" });
    expect(t.logger.error).not.toHaveBeenCalled();
  });

  it("boshqa tahrirlash xatosi baribir ushlanadi va logga yoziladi", async () => {
    const t = setupBot({}, (method) =>
      method === "editMessageText" ? { ok: false, error_code: 400, description: "Bad Request: message to edit not found" } : undefined,
    );
    t.services.listDocuments.mockResolvedValue(docs);
    await t.sendCallback(`sel:${DOC_ID}`);
    expect(t.logger.error).toHaveBeenCalledWith("bot: unhandled error", expect.objectContaining({ name: "GrammyError" }));
  });

  it("📄 tugmasi qisqacha mazmunni yuboradi va tarixga yozadi", async () => {
    const t = setupBot();
    await t.sendCallback(`sum:${DOC_ID}`);
    expect(t.services.summarize).toHaveBeenCalledWith(USER_ID, DOC_ID);
    expect(t.lastText()).toBe("Qisqacha mazmun.");
    expect(t.services.recordExchange).toHaveBeenCalledOnce();
  });

  it("tugma ishidagi xato xabar bo'lib keladi", async () => {
    const t = setupBot();
    t.services.summarize.mockRejectedValue(Object.assign(new Error("AI band."), { code: "UPSTREAM_BUSY" }));
    await t.sendCallback(`sum:${DOC_ID}`);
    expect(t.lastText()).toBe("AI band.");
  });

  it("tanlash xatosi alert sifatida ko'rsatiladi", async () => {
    const t = setupBot();
    t.services.selectDocument.mockRejectedValue(Object.assign(new Error("Hujjat topilmadi."), { code: "NOT_FOUND" }));
    await t.sendCallback(`sel:${DOC_ID}`);
    expect(t.sent("answerCallbackQuery")[0]!.payload).toMatchObject({ text: "Hujjat topilmadi.", show_alert: true });
  });

  it("o'chirish avval tasdiq so'raydi, keyin o'chiradi", async () => {
    const t = setupBot();
    t.services.listDocuments.mockResolvedValue(docs);
    await t.sendCallback(`del:${DOC_ID}`);
    expect(t.services.deleteDocument).not.toHaveBeenCalled();
    expect(t.lastText()).toContain("o'chiraymi");

    await t.sendCallback(`delok:${DOC_ID}`);
    expect(t.services.deleteDocument).toHaveBeenCalledWith(USER_ID, DOC_ID);
  });

  it("noto'g'ri callback_data e'tiborsiz qoldiriladi (UUID emas)", async () => {
    const t = setupBot();
    await t.sendCallback("sel:../../etc");
    expect(t.services.selectDocument).not.toHaveBeenCalled();
  });
});

describe("/clear va /connect", () => {
  it("/clear tarixni o'chiradi va tanlovni bekor qiladi", async () => {
    const t = setupBot();
    await t.sendText("/clear");
    expect(t.services.clearHistory).toHaveBeenCalledWith(USER_ID);
    expect(t.services.selectDocument).toHaveBeenCalledWith(USER_ID, null);
    expect(t.lastText()).toBe(TEXT.cleared);
  });

  it("/connect 6 xonali kodni yuboradi", async () => {
    const t = setupBot();
    await t.sendText("/connect");
    expect(t.services.createConnectCode).toHaveBeenCalledWith(USER_ID);
    expect(t.lastText()).toContain("<code>042137</code>");
    expect(t.lastText()).toContain("10 daqiqa");
  });

  it("/connect xatosida tushunarli xabar", async () => {
    const t = setupBot();
    t.services.createConnectCode.mockRejectedValue(Object.assign(new Error("Kod yaratib bo'lmadi."), { code: "INTERNAL_ERROR" }));
    await t.sendText("/connect");
    expect(t.lastText()).toBe("Kod yaratib bo'lmadi.");
  });
});

describe("boshqa xabarlar", () => {
  it("stiker kabi xabarlarga yo'l-yo'riq beradi", async () => {
    const t = setupBot();
    await t.bot.handleUpdate({
      update_id: 999,
      message: { message_id: 1, date: 0, chat: { id: CHAT_ID, type: "private", first_name: "A" }, from: { id: CHAT_ID, is_bot: false, first_name: "A" }, sticker: { file_id: "s" } },
    } as never);
    expect(t.lastText()).toMatch(/PDF, DOCX yoki TXT/);
  });

  it("logger chaqiruvlari xavfsiz", () => {
    expect(vi.isMockFunction(setupBot().logger.error)).toBe(true);
  });
});

# Arxitektura (1-bosqich)

```
Telegram bot (apps/bot) ──┐  webhook: POST /telegram/webhook (bitta jarayon ichida)
                          ├─► Hono REST API (apps/backend) ─► Supabase Postgres + pgvector
Desktop ilova (3-bosqich) ┘                                ├─► Supabase Storage (asl fayllar)
                                                           └─► Gemini API (embedding + javob)
```

> Diagrammada LLM sifatida Claude ko'rsatilgan, lekin loyiha talabiga ko'ra **Gemini** ishlatiladi.

## Qatlamlar (`apps/backend/src`)

| Papka | Vazifa |
|---|---|
| `routes/` | HTTP endpointlar: so'rovni o'qish, validatsiya, servisni chaqirish |
| `services/` | Biznes logika: indekslash, qidiruv, javob, hujjatlar, foydalanuvchilar |
| `repositories/` | Supabase (jadval, RPC, storage) bilan ishlash — faqat shu qatlam bazani biladi |
| `lib/` | Sof yordamchi funksiyalar: matn ajratish, chunking, transliteratsiya, Gemini klientlari |
| `middleware/` | auth, xatolarni ushlash, logging, rate limit |
| `config/` | `.env` ni zod bilan tekshirish |
| `types/` | Domen turlari |

Bog'liqliklar `container.ts` da yig'iladi va `createApp(deps)` ga beriladi, shuning uchun testlarda
Supabase va Gemini o'rniga soxta (fake) obyektlar ishlatiladi. API kalitlarsiz testlar ishlaydi.

## RAG oqimi

1. **Yuklash** — `POST /api/documents`. Fayl turi kengaytmadan aniqlanadi. PDF sahifama-sahifa
   ajratiladi (`unpdf`). DOCX (`mammoth`) va TXT da qat'iy sahifa yo'q, shuning uchun `page = null`.
   TXT da `\f` (form feed) bo'lsa, sahifalarga bo'linadi.
2. **Chunking** — har bir sahifa ichida ~500 token (≈2000 belgi), 60 token overlap. Kesish paragraf,
   gap yoki so'z chegarasida bo'ladi. Bo'lak sahifa chegarasidan o'tmaydi, shuning uchun har bir
   bo'lakning sahifa raqami aniq.
3. **Indekslash** — embeddingdan oldin matn `normalizeForEmbedding` dan o'tadi: kirill lotinga
   o'giriladi va `ʻ ‘ ’` belgilari bitta `'` ga keltiriladi. Model `gemini-embedding-2`, 768 o'lchov,
   `batchEmbedContents` orqali (har bir bo'lakka alohida vektor). Bazaga **asl** matn saqlanadi.
4. **Qidiruv** — savol ham xuddi shunday normallashtiriladi va `task: search result | query: …`
   prefiksi bilan embedding qilinadi. `match_chunks` RPC kosinus o'xshashlik bo'yicha top-5 bo'lakni
   qaytaradi (faqat shu foydalanuvchining va, so'ralgan bo'lsa, faqat ko'rsatilgan hujjatlarning bo'laklari).
5. **Javob** — ikki to'siq:
   - O'xshashlik `MIN_SIMILARITY` dan past bo'lsa, Gemini **chaqirilmaydi** va "topilmadi" qaytadi.
   - Gemini qat'iy JSON qaytaradi: `{found, answer, sourceNumbers}`. `found=false` bo'lsa, manba
     ko'rsatilmasa yoki manba raqami noto'g'ri bo'lsa, javob rad etiladi.
   - Manbalar (hujjat nomi, sahifa) model matnidan emas, **bazadan** olinadi.

## Nega shunday qarorlar

- **768 o'lchov.** pgvector HNSW indeksi 2000 o'lchovgacha ishlaydi (default 3072 sig'maydi).
  `gemini-embedding-2` kichik o'lchovlarni avtomatik normallashtiradi.
- **`task_type` yo'q.** `gemini-embedding-2` bu maydonni qabul qilmaydi, vazifa matn prefiksi bilan beriladi.
- **Transliteratsiya.** Google hujjatlarida o'zbek tili alohida tilga olinmagan ("100+ til").
  Kirill va lotinni bitta ko'rinishga keltirish qidiruvni yozuvga bog'liq qilmaydi.
  Haqiqiy natija `pnpm --filter @hujjat/backend check:gemini` bilan tekshiriladi.
- **Storage kaliti `userId/uuid.ext`.** Supabase Storage kirill harfli va bo'shliqli kalitlarni qabul
  qilmaydi. Asl nom `documents.name` da saqlanadi.
- **REST (SDK emas).** Gemini'ning ikkita endpointi `fetch` bilan chaqiriladi: kam bog'liqlik, oson mock, qayta urinish (429/5xx) nazorat ostida.

## Telegram bot (2-bosqich)

- `apps/bot` faqat `createBot(deps)` va `createWebhookProcessor` ni eksport qiladi va o'zining
  `BotServices` interfeysiga tayanadi. Backend kodini import qilmaydi.
- Moslashtirgich `apps/backend/src/telegram/botServices.ts` da: bot servislarni HTTP orqali emas,
  to'g'ridan-to'g'ri (bitta jarayonda) chaqiradi.
- **Assistent:** `assistantService` avval yuqoridagi qat'iy hujjat javobini so'raydi (tanlangan hujjat yoki
  barchasi). Topilmasa, umumiy bilimdan manbasiz javob beradi (`found=false`) va oxirgi 10 ta
  xabarni (`chat_messages`) hisobga oladi. Qisqa davom savoli
  ("u-chi?") qidiruvdan oldin suhbat asosida to'liq savolga aylantiriladi. Tayyor hujjat bo'lmasa, qidiruv o'tkazilmaydi.
  Ovozli xabar avval Gemini'da matnga aylanadi, keyin oddiy savol kabi ketadi. Rasm hujjatlardan qidirilmasdan
  to'g'ridan-to'g'ri modelga beriladi. Ovoz va rasm saqlanmaydi, tarixga faqat matni yoziladi. `/api/chat` va desktop
  qat'iy rejimda qoladi: u yerda umumiy javob yo'q.
- **Webhook:** secret tekshiriladi, keyin darhol 200 qaytadi va update fonda qayta ishlanadi. Telegram
  ~10 soniyadan keyin update'ni qayta yuboradi, Gemini javobi esa undan uzoq bo'lishi mumkin.
  Takroriy `update_id` xotirada tashlab yuboriladi.
- **Xatolar:** eng tashqi middleware ushlaydi. grammY'ning `bot.catch` faqat polling'da ishlaydi.
  Foydalanuvchiga backend `AppError` ning o'zbekcha xabari yoki umumiy xabar beriladi. Logga token yoki URL yozilmaydi
  (fayl yuklash URL'ida bot tokeni bor).
- **Limit:** foydalanuvchi bo'yicha daqiqasiga `BOT_RATE_LIMIT_MAX` ta fayl/savol (Gemini pullik).
- **`/connect`:** `crypto.randomInt` bilan 6 xonali kod. Bazada `HMAC-SHA256(kod, INTERNAL_API_KEY)`
  saqlanadi, chunki oddiy sha256 ni 10⁶ variant bilan bir zumda tiklash mumkin. Yangi kod oldingi
  faol kodlarni bekor qiladi. Ishlatish `redeem_connect_code()` orqali atomar bo'ladi (3-bosqich).

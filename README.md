# Hujjat Yordamchi

O'zbek tilidagi AI yordamchi. Telegram bot istalgan savolga javob beradi va siz yuklagan hujjatlardan (PDF, DOCX, TXT) qidiradi.
Hujjatdan olingan javob manbasi (hujjat nomi, sahifa) bilan ko'rsatiladi, manbasiz javob umumiy bilimdan bo'ladi.
Desktop ilova esa **faqat hujjatdan** javob beradi: topilmasa, "topilmadi" deydi.

## Nima qila oladi

- **Hujjat yuklash:** PDF, DOCX, TXT. Matn bo'laklarga bo'linib, vektor qidiruv uchun indekslanadi.
- **Manbali javob:** har bir javobda hujjat nomi va sahifa ko'rsatiladi.
- **Ikki yozuv:** lotin va kirill yozuvida savol berish mumkin.
- **Umumiy assistent (bot):** hujjatda yo'q savolga umumiy bilimdan, manbasiz javob beradi va suhbatning oxirgi 10 ta xabarini eslab qoladi.
- **Ovoz va rasm (bot):** ovozli xabarni (5 daqiqagacha) matnga aylantirib javob beradi, rasm haqidagi savolga javob beradi.
- **"Topilmadi" qoidasi (desktop va API):** hujjatda yo'q savolga javob to'qilmaydi.
- **Ikki platforma:** Telegram bot va desktop ilova, ikkalasi bitta backend bilan ishlaydi.

## Natijalar

- **Aniqlik:** 20 ta savollik eval to'plamida **20/20** to'g'ri javob (12 ta hujjatdagi va 8 ta hujjatda yo'q savollar aralash).
- **Tezlik:** javob o'rtacha vaqt oladi. Javob oqimini (streaming) qo'shish rejalashtirilgan.

## Qanday ishlatiladi

### Telegram bot (tavsiya etiladi)
1. Telegram'da **@pgaiassistantbot** ni oching va `/start` yozing.
2. Istalgan savolni yozing.
3. Hujjatlaringizdan javob olish uchun fayl yuboring (PDF, DOCX yoki TXT) va "tayyor" deganidan keyin savol bering.

| Buyruq | Vazifasi |
|---|---|
| `/start`, `/help` | Qo'llanma |
| Fayl yuborish | Hujjatni yuklab, indekslaydi |
| `/docs` | Hujjatlar ro'yxati: faqat bittasidan qidirish yoki o'chirish |
| Oddiy matn | Hujjatlardan manbali javob, topilmasa umumiy javob |
| `/clear` | Suhbatni tozalash va hujjat tanlovini bekor qilish |
| `/connect` | Desktop ilovani ulash uchun 6 xonali kod (10 daqiqa amal qiladi) |

### Desktop ilova
Desktop ilova Tauri + React bilan yozilgan. Linux uchun tayyor `.deb` paket: [v0.1.0 relizi](https://github.com/osimxon-dev/ai-tekshiruvchi/releases/tag/v0.1.0).

```bash
# Yuklab olgan fayl joylashgan papkada:
sudo apt install ./hujjat-yordamchi_0.1.0_amd64.deb
```

Linux'da WebKit 4.1 kerak (`libwebkit2gtk-4.1`). O'rnatgach, menyudan **Hujjat Yordamchi** ni oching.

1. Botda `/connect` yuboring va chiqqan 6 xonali kodni oling.
2. Ilovani oching va kodni kiriting. Ilova tokenni o'zi saqlaydi.
3. Hujjat yuklang va savol bering.

Build qilish va sozlash: [apps/desktop/README.md](apps/desktop/README.md).

## Dasturchilar uchun

**Stack:** TypeScript · Hono (Node.js) · Supabase (Postgres + pgvector + Storage) · Gemini API · grammY · Tauri · Vitest

```
apps/backend      Hono REST API (routes → services → repositories, lib, middleware, config)
apps/bot          Telegram bot (grammY), backend bilan bitta serverda
apps/desktop      Tauri + React + Tailwind ilova
packages/shared   API turlari va konstantalar (bot va desktop bilan umumiy)
supabase/         SQL migratsiyalar
docs/             arxitektura, API
```

Batafsil: [docs/architecture.md](docs/architecture.md) · [docs/api.md](docs/api.md)

### Talablar
- Node.js 22+ va pnpm (`corepack enable`)
- Bepul [Supabase](https://supabase.com) loyihasi
- [Gemini API kaliti](https://aistudio.google.com/apikey)
- Telegram bot tokeni (botni ishlatmoqchi bo'lsangiz): [@BotFather](https://t.me/BotFather)

### 1. O'rnatish
```bash
pnpm install
```

### 2. Bazani tayyorlash
Supabase Dashboard → **SQL Editor** da `supabase/migrations/` ichidagi fayllarni nomi bo'yicha tartib bilan ishga tushiring:
1. `20261212000000_init.sql`: jadvallar, `vector` kengaytmasi, qidiruv funksiyasi
2. `20261212100000_phase2_bot.sql`: bot va desktop uchun jadvallar
3. `20261212200000_unlimited_users.sql`: rate limitdan ozod foydalanuvchilar
4. `20261214000000_user_isolation_defense.sql`: foydalanuvchi izolyatsiyasi

Keyin `20261214000000` ning `match_chunks` qismi qayta yuklanishi kerak bo'lsa, `main` dagi versiyasini ishlating.

### 3. `.env`
```bash
cp apps/backend/.env.example apps/backend/.env
```

| O'zgaruvchi | Qayerdan olinadi |
|---|---|
| `SUPABASE_URL` | Project Settings → API → Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API Keys: **Secret key** (yoki eski `service_role`) |
| `GEMINI_API_KEY` | aistudio.google.com/apikey |
| `INTERNAL_API_KEY` | `openssl rand -hex 32` bilan yarating |
| `TELEGRAM_BOT_TOKEN` | @BotFather (bot ishlatmoqchi bo'lsangiz) |
| `TELEGRAM_WEBHOOK_SECRET` | `openssl rand -hex 32` (bot yoqilganda) |

> Kalitlar faqat `.env` da turadi. `.env` `.gitignore` da, uni commit qilmang.

Gemini modellarini tekshirish:
```bash
pnpm --filter @hujjat/backend check:gemini
```

### 4. Ishga tushirish
```bash
pnpm dev
```
Server `http://localhost:3000` da ishlaydi. Holatini tekshirish: `curl http://localhost:3000/health`

### 5. Telegram webhook
Bot yoqilgan bo'lsa, webhook'ni ulang (`.env` da `PUBLIC_URL` bo'lishi kerak):
```bash
pnpm --filter @hujjat/backend set-webhook
```
Holatni ko'rish: `pnpm --filter @hujjat/backend set-webhook -- --info`

### Deploy (Render)
- **Web Service**, Free tarif, Node.
- Build: `pnpm install --frozen-lockfile --prod=false && pnpm build`
- Start: `pnpm start`
- Health check: `/health`
- Environment Variables: `.env` dagi qiymatlar (`PORT` qo'shmang, Render o'zi beradi)
- Bepul server 15 daqiqa so'rov kelmasa uxlaydi. [UptimeRobot](https://uptimerobot.com) orqali `/health` ni har 5 daqiqada tekshirib turing.

## API

Backend `/api/*` yo'llari Bearer token talab qiladi. Tokenni botdan `/connect` kodi orqali oladi:

```bash
curl -X POST http://localhost:3000/api/auth/connect -H "content-type: application/json" -d '{"code":"123456"}'
```

Keyin tokenni sarlavhada yuboring:

```bash
curl -H "authorization: Bearer <TOKEN>" -F "file=@docs/samples/mehnat-qoidalari.pdf" http://localhost:3000/api/documents
curl -H "authorization: Bearer <TOKEN>" -H "content-type: application/json" -d '{"question":"Yillik ta'"'"'til necha kun?"}' http://localhost:3000/api/chat
```

To'liq ro'yxat: [docs/api.md](docs/api.md).

## Testlar
```bash
pnpm test
pnpm typecheck
```
Javob sifatini haqiqiy Gemini bilan tekshirish (20 savol, bepul kalitda ~2 daqiqa, bazaga tegmaydi):
```bash
pnpm --filter @hujjat/backend eval
```

Unit testlar Supabase va Gemini o'rniga soxta obyektlar bilan ishlaydi, API kalitlari kerak emas.

## Rate limit va limitdan ozod qilish
- Hujjat va savol so'rovlari foydalanuvchi bo'yicha 1 daqiqada `RATE_LIMIT_MAX` ta bilan cheklanadi.
- Ma'lum foydalanuvchiga limit qo'llanmasligi uchun Supabase SQL Editor'da:
  ```sql
  update public.users set unlimited = true where telegram_id = 123456789;
  ```

## Cheklovlar
- DOCX va TXT da qat'iy sahifa yo'q, shuning uchun manba faqat hujjat nomi bilan ko'rsatiladi.
- Skanerlangan PDF Gemini bilan o'qiladi (OCR): 15 sahifa va 14 MB gacha. Bir qismi matnli, bir qismi skan bo'lgan PDF da faqat matnli sahifalar o'qiladi.
- Gemini bepul tarifida katta hujjat indekslanganda 429 (limit) xatosi chiqishi mumkin, bir daqiqa kutib qayta yuklang.
- Bot update'larni xotirada qayta ishlaydi. Server qayta ishga tushsa, ayni paytdagi ish yo'qolishi mumkin.
- Har savol alohida qidiriladi, suhbat tarixi javob mantig'iga ta'sir qilmaydi.

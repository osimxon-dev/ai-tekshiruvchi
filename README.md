# Hujjat Yordamchi

O'zbek tilidagi AI yordamchi. Telegram bot istalgan savolga javob beradi va siz yuklagan hujjatlardan (PDF, DOCX, TXT) qidiradi.
Hujjatdan olingan javob manbasi (hujjat nomi, sahifa) bilan ko'rsatiladi, manbasiz javob umumiy bilimdan bo'ladi.
Desktop ilova esa **faqat hujjatdan** javob beradi: topilmasa, "topilmadi" deydi.

## Nima qila oladi

**Telegram bot: umumiy AI yordamchi**
- Istalgan savolga javob beradi, matn yozadi, tarjima qiladi. Suhbatning oxirgi 10 ta xabarini eslab qoladi.
- Yuklangan hujjatlardan qidiradi va javobga manba (hujjat nomi, sahifa) qo'shadi. Hujjatda yo'q savolga umumiy bilimdan, manbasiz javob beradi.
- Davom savolini ("kasallikniki-chi?") va javob (reply) qilingan xabarni tushunadi.
- Ovozli xabar va audioni (5 daqiqagacha), rasmni (JPG, PNG, WEBP) tushunadi.
- Hujjatning qisqacha mazmunini bitta tugma bilan beradi.

**Desktop ilova: faqat hujjatdan javob**
- Bitta yoki barcha hujjatlardan manbali javob. Topilmasa, "topilmadi" deydi va to'qimaydi.

**Hujjatlar:** PDF (skanerlangani ham), DOCX, TXT, MD, CSV. Savol o'zbekcha (lotin yoki kirill), ruscha yoki inglizcha bo'lishi mumkin.

## Natijalar

20 ta savollik eval to'plamida (15 ta javobi hujjatda bor, 5 ta yo'q) **20/20**: topildi/topilmadi holati va sahifa to'g'ri (`gemini-3.1-flash-lite`, 2026-12-22). O'zingiz tekshirish: `pnpm --filter @hujjat/backend eval`.

## Qanday ishlatiladi

### Telegram bot (tavsiya etiladi)
1. Telegram'da **@pgaiassistantbot** ni oching va `/start` yozing.
2. Istalgan savolni yozing.
3. Hujjatlaringizdan javob olish uchun fayl yuboring (PDF, DOCX yoki TXT) va "tayyor" deganidan keyin savol bering.

| Buyruq | Vazifasi |
|---|---|
| `/start`, `/help` | Qo'llanma |
| Fayl yuborish | Hujjatni yuklab, indekslaydi. Izohda savol yozilsa, darhol javob beradi |
| Ovozli xabar, rasm | Savolga javob beradi |
| `/docs` | Hujjatlar ro'yxati: qisqacha mazmun, faqat bittasidan qidirish, o'chirish |
| Oddiy matn | Hujjatlardan manbali javob, topilmasa umumiy javob |
| `/clear` | Suhbatni tozalash va hujjat tanlovini bekor qilish |
| `/connect` | Desktop ilovani ulash uchun 6 xonali kod (10 daqiqa amal qiladi) |

### Desktop ilova
Desktop ilova Tauri + React bilan yozilgan. Tayyor paketlar (Linux `.deb`, Windows `.exe`, macOS `.dmg`): [oxirgi reliz](https://github.com/osimxon-dev/ai-tekshiruvchi/releases/latest).

```bash
# Yuklab olgan fayl joylashgan papkada:
sudo apt install ./Hujjat.Yordamchi_*_amd64.deb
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
- Bot update'larni xotirada qayta ishlaydi. Server to'xtashidan oldin 25 soniya kutiladi, undan uzoq ish yo'qoladi va hujjat keyinroq "xato" deb belgilanadi.
- Botda internet qidiruvi yo'q: yangilik, ob-havo va kurslarni bilmaydi (Google qidiruvi bepul Gemini kalitida ishlamaydi).
- Bepul Gemini kaliti daqiqasiga ~15 chat so'rovi beradi, bitta savolga 1–3 tasi ketadi. Asosiy model band bo'lsa, zaxira modellar ishlatiladi (`GEMINI_FALLBACK_MODELS`).

# Hujjat Yordamchi

O'zbek tilidagi AI yordamchi. Foydalanuvchi PDF, DOCX yoki TXT hujjat yuklaydi va lotin yoki kirill
yozuvida savol beradi. Javob **faqat shu hujjatdan** olinadi va manbasi (hujjat nomi, sahifa) ko'rsatiladi.
Hujjatda javob bo'lmasa, yordamchi "topilmadi" deydi va o'zidan to'qimaydi.

**Stack:** TypeScript · Hono (Node.js) · Supabase (Postgres + pgvector + Storage) · Gemini API · Vitest

| Bosqich | Holat |
|---|---|
| 1. Backend: yuklash, indekslash, `/api/chat`, `/health` | ✅ shu repoda |
| 2. Telegram bot (grammY, webhook) | ✅ shu repoda |
| 3. Desktop ilova (Tauri + React + Tailwind) | ⏳ |
| 4. Eval (20 test savol), deploy (Render) | ⏳ |

```
apps/backend      Hono REST API (routes → services → repositories, lib, middleware, config)
apps/bot          Telegram bot (grammY) — backend bilan bitta serverda
apps/desktop      3-bosqich
packages/shared   API turlari va konstantalar (bot va desktop bilan umumiy)
supabase/         SQL migratsiyalar
docs/             arxitektura, API, namuna PDF
```

Batafsil: [docs/architecture.md](docs/architecture.md) · [docs/api.md](docs/api.md)

## Lokal ishga tushirish

### 0. Talablar
- Node.js 22+ va pnpm (`corepack enable`)
- Bepul [Supabase](https://supabase.com) loyihasi
- [Gemini API kaliti](https://aistudio.google.com/apikey)

### 1. O'rnatish
```bash
pnpm install
```

### 2. Bazani tayyorlash (Supabase)
Ikki usuldan biri:

- **SQL Editor:** Supabase Dashboard → SQL Editor oynasida `supabase/migrations/` ichidagi fayllarni
  nomi bo'yicha tartib bilan ishga tushiring: avval `20261212000000_init.sql`, keyin
  `20261212100000_phase2_bot.sql` (bot: tanlangan hujjat, suhbat tarixi, ulanish kodlari), so'ng
  `20261212200000_unlimited_users.sql` (rate limitdan ozod foydalanuvchilar).
- **Supabase CLI:**
  ```bash
  npx supabase init      # supabase/config.toml yo'q bo'lsa
  npx supabase link --project-ref <PROJECT_REF>
  npx supabase db push
  ```

Migratsiya `vector` kengaytmasini yoqadi, `users`, `documents` va `chunks` jadvallarini, `match_chunks`
qidiruv funksiyasini va yopiq `documents` storage bucket'ini yaratadi.

### 3. `.env`
```bash
cp apps/backend/.env.example apps/backend/.env
```
To'ldiriladigan qiymatlar:
- `SUPABASE_URL` va `SUPABASE_SERVICE_ROLE_KEY` (Project Settings → API Keys: yangi loyihalarda `sb_secret_…` kaliti, eskilarida `service_role` kaliti)
- `GEMINI_API_KEY`
- `INTERNAL_API_KEY` (`openssl rand -hex 32` bilan yarating)

> Kalitlar faqat `.env` da turadi. `.env` `.gitignore` da, uni commit qilmang.

Gemini modellari va o'zbek tilini tekshirish:
```bash
pnpm --filter @hujjat/backend check:gemini
```
Skript modellar mavjudligini va lotin/kirill savollar hujjatga qanchalik o'xshashligini ko'rsatadi.
`GEMINI_CHAT_MODEL` ni aniq versiyaga (masalan, `gemini-3.x-flash`) qo'yish tavsiya etiladi.

### 4. Serverni ishga tushirish
```bash
pnpm dev
```
Server `http://localhost:3000` da ishlaydi.

## curl bilan tekshirish

```bash
export KEY=<INTERNAL_API_KEY qiymati>
```

**Health:**
```bash
curl http://localhost:3000/health
```

**PDF yuklash** (namuna PDF: `docs/samples/mehnat-qoidalari.pdf`, 3 sahifa):
```bash
curl -H "x-api-key: $KEY" -H "x-telegram-id: 100001" -F "file=@docs/samples/mehnat-qoidalari.pdf" http://localhost:3000/api/documents
```

**Savol** (javob 2-sahifadan topiladi):
```bash
curl -H "x-api-key: $KEY" -H "x-telegram-id: 100001" -H "content-type: application/json" -d '{"question":"Yillik ta'"'"'til necha kun?"}' http://localhost:3000/api/chat
```

**Hujjatda yo'q savol** → `{"found":false,"answer":"Bu savolga javob hujjatda topilmadi.","sources":[]}`:
```bash
curl -H "x-api-key: $KEY" -H "x-telegram-id: 100001" -H "content-type: application/json" -d '{"question":"Kompaniya direktori kim?"}' http://localhost:3000/api/chat
```

Hammasini (lotin, kirill va "topilmadi" holatlari) bitta skript bilan tekshirish:
```bash
INTERNAL_API_KEY=$KEY ./scripts/smoke.sh
```

## Telegram bot

Bot backend bilan **bitta serverda** ishlaydi: Telegram update'larni `POST /telegram/webhook` ga yuboradi.
So'rov `X-Telegram-Bot-Api-Secret-Token` sarlavhasi bilan tekshiriladi, update fonda qayta ishlanadi
va Telegram'ga darhol 200 qaytadi. Shunda sekin javoblar takrorlanmaydi.

| Buyruq | Vazifasi |
|---|---|
| `/start`, `/help` | Qo'llanma; foydalanuvchi Telegram ID bilan `users` jadvaliga yoziladi |
| Fayl yuborish | PDF/DOCX/TXT ni indekslaydi, holatini xabar qiladi va hujjatni avtomatik tanlaydi |
| `/docs` | Hujjatlar ro'yxati: nomini bosib tanlash, 🗑 bilan (tasdiqlab) o'chirish |
| Oddiy matn | Tanlangan hujjatdan manbali javob ("topilmadi" mantiqi backend'dagi bilan bir xil) |
| `/clear` | Suhbat tarixini o'chiradi va hujjat tanlovini bekor qiladi |
| `/connect` | Desktop uchun 6 xonali, 10 daqiqalik bir martalik kod (bazada faqat HMAC xeshi) |

Bot faqat `TELEGRAM_BOT_TOKEN` va `TELEGRAM_WEBHOOK_SECRET` ikkalasi berilganda yoqiladi.

**Ishga tushirish tartibi:**
1. Migratsiyani qo'llang (`20261212100000_phase2_bot.sql`).
2. Render → Environment: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` (`openssl rand -hex 32`).
3. Deploy (loglarda `"telegramBot":"on"` ko'rinadi).
4. Webhook'ni ro'yxatdan o'tkazing. Lokal `.env` da `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` (Render bilan bir xil) va `PUBLIC_URL` bo'lishi kerak:
   ```bash
   pnpm --filter @hujjat/backend set-webhook
   ```
   Holatni ko'rish:
   ```bash
   pnpm --filter @hujjat/backend set-webhook -- --info
   ```

## Rate limit

- `/api/documents` va `/api/chat`: foydalanuvchi bo'yicha (`RATE_LIMIT_MAX`), auth'dan keyin.
- `/api/auth/connect`: IP bo'yicha 5 va jami 30 urinish/daqiqa, 6 xonali kodni saralab topishga qarshi.

## Rate limitdan ozod qilish

Kerakli foydalanuvchiga Supabase SQL Editor'da bayroq qo'ying. Unga API limiti ham, bot limiti ham qo'llanmaydi:

```sql
update public.users set unlimited = true where telegram_id = 123456789;
```

## Testlar
```bash
pnpm test
```
```bash
pnpm typecheck
```
Unit testlar API kalitlarsiz ishlaydi: Supabase va Gemini o'rniga soxta (fake) obyektlar ishlatiladi.
Qamrab olinganlar: chunking, transliteratsiya, PDF/DOCX/TXT ajratish, Gemini klientlari (qayta urinish,
batch), barcha servislar ("topilmadi" mantiqi ham), middleware va HTTP endpointlar.

## Cheklovlar
- DOCX va TXT da qat'iy sahifa yo'q, shuning uchun ularda manba faqat hujjat nomi bilan ko'rsatiladi (`page: null`).
- Skanerlangan (rasm ko'rinishidagi) PDF dan matn ajratilmaydi, bunday holatda 422 qaytadi. OCR keyingi bosqichlarda.
- Token soni belgilar orqali taxmin qilinadi (≈4 belgi = 1 token).
- Auth: ichki kalit va Telegram ID. Desktop uchun bir martalik kod 2–3-bosqichda qo'shiladi.
- `MIN_SIMILARITY` (0.6): o'lchovlarda mos savol ~0.78, boshqa mavzudagi savol ~0.67 ball oldi. Ballar bir-biriga yaqin, shuning uchun chegara faqat butunlay aloqasiz bo'laklarni chiqarib tashlaydi, "topilmadi" qarorini esa 2-to'siq (Gemini JSON va manba tekshiruvi) qabul qiladi. 4-bosqichdagi eval bilan aniqlashtiriladi.
- Gemini bepul tarifida katta PDF indekslanayotganda 429 (limit) xatosi chiqishi mumkin. Bunday holatda bir daqiqa kutib, qayta yuklang.
- Bot update'larni xotirada (bitta instansiya) qayta ishlaydi. Render jarayonni qayta ishga tushirsa, ayni paytda bajarilayotgan indekslash yoki javob yo'qolishi mumkin; foydalanuvchi faylni qayta yuboradi.
- `/connect` kodi hozir faqat yaratiladi. Desktop'da uni kiritish (`redeem_connect_code`) 3-bosqichda qo'shiladi.
- Suhbat tarixi saqlanadi (desktop chati uchun), lekin javob mantig'iga ta'sir qilmaydi: har savol alohida qidiriladi.

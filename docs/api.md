# API (1-bosqich)

Barcha `/api/*` so'rovlari uchun sarlavhalar:

| Sarlavha | Qiymat |
|---|---|
| `x-api-key` | `.env` dagi `INTERNAL_API_KEY` |
| `x-telegram-id` | Foydalanuvchining Telegram ID si (birinchi so'rovda avtomatik yaratiladi) |

Xato formati: `{"error": {"code": "VALIDATION_ERROR", "message": "Savol juda qisqa"}}`

## `GET /health`
Auth talab qilinmaydi. `{"status":"ok","uptimeSeconds":12,"time":"..."}`

## `POST /api/documents`
`multipart/form-data`, maydon nomi `file` (pdf, docx, txt; ≤ `MAX_UPLOAD_MB`). Indekslash tugagach javob qaytadi.

```json
201 {"id":"…","name":"mehnat-qoidalari.pdf","mimeType":"application/pdf","pageCount":3,"chunkCount":3,"status":"ready","createdAt":"…"}
```

## `GET /api/documents`
`{"documents":[…]}`

## `DELETE /api/documents/:id`
`204`. Bo'laklar va asl fayl ham o'chadi.

## `POST /api/chat`
```json
{"question": "Yillik ta'til necha kun?", "documentIds": ["…"]}
```
`documentIds` ixtiyoriy. Berilmasa, foydalanuvchining barcha hujjatlari bo'yicha qidiriladi.

Javob topilganda:
```json
{
  "found": true,
  "answer": "Har bir xodimga yiliga 21 kalendar kunlik ta'til beriladi.",
  "sources": [{"documentId":"…","documentName":"mehnat-qoidalari.pdf","page":2,"chunkIndex":1,"snippet":"…","similarity":0.78}]
}
```
Topilmaganda (savol kirillda bo'lsa, xabar ham kirillda):
```json
{"found": false, "answer": "Bu savolga javob hujjatda topilmadi.", "sources": []}
```

| Kod | Status | Qachon |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Noto'g'ri JSON, bo'sh savol, `file` yo'q |
| `UNAUTHORIZED` | 401 | Kalit yoki Telegram ID noto'g'ri |
| `NOT_FOUND` | 404 | Hujjat yoki manzil yo'q |
| `FILE_TOO_LARGE` | 413 | Fayl limitdan katta |
| `UNSUPPORTED_FILE` | 415 | Format noto'g'ri yoki fayl buzilgan |
| `EMPTY_DOCUMENT` | 422 | Matn ajratib bo'lmadi (masalan, skanerlangan PDF) |
| `RATE_LIMITED` | 429 | So'rovlar juda ko'p (`retry-after` sarlavhasi bilan) |
| `UPSTREAM_ERROR` / `UPSTREAM_BUSY` | 502 / 503 | Gemini xatosi yoki limit |

## `POST /telegram/webhook`
Faqat Telegram uchun (bot yoqilgan bo'lsa). `x-api-key` kerak emas, o'rniga
`X-Telegram-Bot-Api-Secret-Token: <TELEGRAM_WEBHOOK_SECRET>` tekshiriladi.

| Holat | Javob |
|---|---|
| Secret yo'q yoki noto'g'ri | `401 UNAUTHORIZED` |
| JSON noto'g'ri yoki `update_id` yo'q | `400 VALIDATION_ERROR` |
| To'g'ri update (yoki takroriy `update_id`) | darhol `200 {"ok":true}`, ish fonda bajariladi |

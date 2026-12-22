# API

`/health`, `/api/auth/connect` va `/telegram/webhook` dan boshqa barcha yo'llar uchun sarlavha:

```
Authorization: Bearer <TOKEN>
```

Tokenni `POST /api/auth/connect` beradi, u 30 kun amal qiladi.

Xato formati: `{"error": {"code": "VALIDATION_ERROR", "message": "Savol juda qisqa"}}`

## `GET /health`
Auth talab qilinmaydi. `{"status":"ok","uptimeSeconds":12,"time":"..."}`

## `POST /api/auth/connect`
Botdagi `/connect` bergan 6 xonali kodni tokenga almashtiradi. Kod 10 daqiqa amal qiladi va bir marta ishlaydi.

```json
{"code": "123456"}
```
```json
200 {"token": "…", "tokenType": "Bearer", "expiresIn": 2592000}
```
Kod noto'g'ri yoki eskirgan bo'lsa `401`. Limit: IP bo'yicha 5, jami 30 urinish/daqiqa.

## `POST /api/documents`
`multipart/form-data`, maydon nomi `file` (pdf, docx, txt, md, csv; ≤ `MAX_UPLOAD_MB`). Indekslash tugagach javob qaytadi.
Matnsiz (skanerlangan) PDF 15 sahifagacha OCR bilan o'qiladi.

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
Javob faqat hujjatlardan olinadi. Botdagi umumiy suhbat (rasm, ovoz, xotira) bu yo'lda yo'q.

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
| `UNAUTHORIZED` | 401 | Token yo'q, noto'g'ri yoki muddati tugagan |
| `NOT_FOUND` | 404 | Hujjat yoki manzil yo'q |
| `FILE_TOO_LARGE` | 413 | Fayl limitdan katta |
| `UNSUPPORTED_FILE` | 415 | Format noto'g'ri yoki fayl buzilgan |
| `EMPTY_DOCUMENT` | 422 | Matn topilmadi yoki skanerlangan PDF 15 sahifadan uzun |
| `RATE_LIMITED` | 429 | So'rovlar juda ko'p (`retry-after` sarlavhasi bilan) |
| `UPSTREAM_ERROR` / `UPSTREAM_BUSY` | 502 / 503 | Gemini xatosi yoki limit |

## `POST /telegram/webhook`
Faqat Telegram uchun (bot yoqilgan bo'lsa). Bearer token kerak emas, o'rniga
`X-Telegram-Bot-Api-Secret-Token: <TELEGRAM_WEBHOOK_SECRET>` tekshiriladi.

| Holat | Javob |
|---|---|
| Secret yo'q yoki noto'g'ri | `401 UNAUTHORIZED` |
| JSON noto'g'ri yoki `update_id` yo'q | `400 VALIDATION_ERROR` |
| To'g'ri update (yoki takroriy `update_id`) | darhol `200 {"ok":true}`, ish fonda bajariladi |

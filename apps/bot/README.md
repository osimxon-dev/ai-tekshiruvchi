# apps/bot

grammY Telegram bot. Alohida jarayon emas: backend uni `createBot(deps)` orqali yaratadi va
`POST /telegram/webhook` ga ulaydi (bitta server).

- `src/bot.ts` — buyruqlar, fayl yuklash, `/docs` tugmalari, savol-javob, xatolar
- `src/webhook.ts` — update'ni fonda qayta ishlash va takrorlarni tashlash
- `src/messages.ts` — o'zbekcha matnlar va HTML formatlash
- `src/types.ts` — `BotServices` interfeysi (backend moslashtirgichi shuni amalga oshiradi)

Testlar tarmoqsiz ishlaydi: `bot.api.config.use()` Telegram chaqiruvlarini ushlaydi.

```bash
pnpm --filter @hujjat/bot test
```

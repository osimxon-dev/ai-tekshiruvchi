# apps/desktop

Tauri 2 + React + Tailwind desktop ilova: botdagi kod bilan ulanish, hujjat yuklash va manbali savol-javob.

## Talablar (Linux)
- Node.js 22+, pnpm, [Rust](https://rustup.rs)
- `sudo apt install libwebkit2gtk-4.1-dev libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev build-essential`
- Ishlab turgan kalit saqlagichi (GNOME Keyring yoki KWallet) — token shu yerda turadi

## Sozlash
```bash
cp apps/desktop/.env.example apps/desktop/.env
```
`VITE_API_URL` ga backend manzilini yozing. Manzil build vaqtida ilovaga yoziladi va HTTP ruxsati faqat
shu manzilning `/api/*` yo'llariga beriladi (`src-tauri/build.rs`). O'zgartirsangiz, qayta build qiling.

Serverda `20261214000000_desktop_tokens.sql` migratsiyasi qo'llangan bo'lishi kerak.

## Ishga tushirish
```bash
pnpm --filter desktop tauri dev
```
```bash
pnpm --filter desktop tauri build
```
`.deb` paketi `apps/desktop/src-tauri/target/release/bundle/deb/` da chiqadi.

## Ulanish
Telegram botda `/connect` → 6 xonali kodni ilovaga kiriting (10 daqiqa amal qiladi, bir marta ishlaydi).
Token 90 kun amal qiladi; "Chiqish" uni serverda ham bekor qiladi.

## Testlar
```bash
pnpm --filter desktop test
```
Kalit saqlagichini tekshirish (haqiqiy keyring kerak), `apps/desktop/src-tauri` ichida:
```bash
cargo test -- --ignored
```

## Hozircha yo'q
Papka sinxroni, hujjatni o'chirish (botda `/docs`), chat tarixini saqlash (ilova yopilsa yoki boshqa hujjat tanlansa tozalanadi).

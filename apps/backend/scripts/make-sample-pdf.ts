/**
 * curl testi uchun 3 sahifali namuna PDF yaratadi: docs/samples/mehnat-qoidalari.pdf
 * Ishga tushirish: pnpm --filter @hujjat/backend sample:pdf
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts } from "pdf-lib";

const PAGES: string[][] = [
  [
    "1-bob. Ish vaqti",
    "Kompaniyada ish kuni soat 9:00 da boshlanadi va 18:00 da tugaydi.",
    "Tushlik tanaffusi 13:00 dan 14:00 gacha davom etadi.",
    "Ish haftasi dushanbadan jumagacha, besh kunlik.",
  ],
  [
    "2-bob. Ta'til",
    "Har bir xodimga yiliga 21 kalendar kunlik haq to'lanadigan ta'til beriladi.",
    "Ta'tilga chiqish uchun kamida 14 kun oldin ariza yoziladi.",
    "Kasallik varaqasi bo'lsa, kasallik kunlari ta'til hisobiga kirmaydi.",
  ],
  [
    "3-bob. Masofaviy ish",
    "Xodimlar haftasiga 2 kungacha masofadan (uydan) ishlashi mumkin.",
    "Masofaviy ish kunlari bo'lim rahbari bilan oldindan kelishiladi.",
    "Masofaviy ishda xodim soat 10:00 dan 17:00 gacha aloqada bo'lishi shart.",
  ],
];

async function main() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  for (const [title, ...lines] of PAGES) {
    const page = pdf.addPage();
    page.drawText(title!, { x: 50, y: 760, size: 16, font: bold });
    lines.forEach((line, i) => page.drawText(line, { x: 50, y: 720 - i * 24, size: 11, font }));
  }
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
  const out = resolve(root, "docs/samples/mehnat-qoidalari.pdf");
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, await pdf.save());
  console.log(`Yaratildi: ${out}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

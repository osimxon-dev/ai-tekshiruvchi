/**
 * Gemini sozlamalarini tekshiradi (haqiqiy API kaliti kerak):
 *  1) chat va embedding modellari mavjudmi
 *  2) o'zbek tili: bir xil gap lotin/kirillda o'xshash, boshqa mavzudagi gap esa uzoq bo'lishi kerak
 * Ishga tushirish: pnpm --filter @hujjat/backend check:gemini
 */
import { loadEnv } from "../src/config/env";
import { createGeminiEmbeddingClient } from "../src/lib/gemini/embedding";
import { GEMINI_BASE_URL } from "../src/lib/gemini/http";
import { normalizeForEmbedding } from "../src/lib/transliterate";

const cosine = (a: number[], b: number[]) => {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i]! * b[i]!; na += a[i]! ** 2; nb += b[i]! ** 2; }
  return dot / Math.sqrt(na * nb);
};

async function modelExists(apiKey: string, model: string): Promise<boolean> {
  const res = await fetch(`${GEMINI_BASE_URL}/models/${model}`, { headers: { "x-goog-api-key": apiKey } });
  return res.ok;
}

async function main() {
  const env = loadEnv();
  for (const model of [env.GEMINI_CHAT_MODEL, env.GEMINI_EMBEDDING_MODEL]) {
    console.log(`${(await modelExists(env.GEMINI_API_KEY, model)) ? "✓" : "✗"} model: ${model}`);
  }

  const client = createGeminiEmbeddingClient({
    apiKey: env.GEMINI_API_KEY,
    model: env.GEMINI_EMBEDDING_MODEL,
    dimensions: env.EMBEDDING_DIMENSIONS,
  });
  const doc = "Har bir xodimga yiliga 21 kalendar kunlik ta'til beriladi.";
  const [docVec] = await client.embedDocuments([{ title: "qoidalar", text: doc }]);
  const queries = {
    "lotin (mos)": "Ta'til necha kun?",
    "kirill (mos)": "Таътил неча кун?",
    "kirill → lotin (mos)": normalizeForEmbedding("Таътил неча кун?"),
    "boshqa mavzu": "Kompaniya direktori kim?",
  };
  for (const [label, q] of Object.entries(queries)) {
    console.log(`${label.padEnd(22)} ${cosine(docVec!, await client.embedQuery(q)).toFixed(3)}  «${q}»`);
  }
  console.log(`\nMIN_SIMILARITY=${env.MIN_SIMILARITY}: mos savollar undan yuqori, boshqa mavzu esa past bo'lishi kerak.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node22",
  platform: "node",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  // workspace paketlari TS manba sifatida eksport qilinadi — bundle ichiga qo'shamiz
  noExternal: ["@hujjat/shared", "@hujjat/bot"],
});

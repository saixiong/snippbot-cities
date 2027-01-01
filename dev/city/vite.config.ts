/**
 * The pages of all cities, each under the name its own small server looks for (server/*_page.py --page <out>), so that
 * one folder serves them all: vite build --config dev/city/vite.config.ts --outDir <out>. CITY=sky builds only one.
 */
import react from "@vitejs/plugin-react";
import { readdirSync } from "node:fs";
import { defineConfig } from "vite";

const here = import.meta.dirname;
const one = process.env.CITY;
export default defineConfig({
  root: here,
  cacheDir: `${here}/../../node_modules/.vite-city`,
  plugins: [react()],
  build: {
    target: "esnext",
    emptyOutDir: true,
    rollupOptions: {
      input: readdirSync(here)
        .filter((f) => (one ? f === `${one}.html` : f.endsWith(".html")))
        .map((f) => `${here}/${f}`),
    },
  },
});

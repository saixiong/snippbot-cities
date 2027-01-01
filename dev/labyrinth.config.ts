/** Builds Labyrinth's page by itself: `npx vite build --config dev/labyrinth.config.ts --outDir <folder>`. */
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  base: "./",
  cacheDir: `${import.meta.dirname}/../node_modules/.vite-labyrinth`,
  plugins: [react()],
  build: {
    target: "esnext",
    chunkSizeWarningLimit: 4000,
    rollupOptions: { input: `${import.meta.dirname}/labyrinth.html` },
  },
  server: { host: "127.0.0.1", port: 5272, proxy: { "/api/labyrinth": "http://127.0.0.1:5271" } },
});

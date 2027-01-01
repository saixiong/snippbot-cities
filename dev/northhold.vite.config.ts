/** Northhold's page by itself: `npx vite build --config dev/northhold.vite.config.ts --outDir <folder>`. */
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: `${import.meta.dirname}/../node_modules/.vite-northhold`,
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 4000,
    rollupOptions: { input: [`${import.meta.dirname}/northhold.html`] },
  },
  server: { host: "127.0.0.1", port: 5262, strictPort: true },
});

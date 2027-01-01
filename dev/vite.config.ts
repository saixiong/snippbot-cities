import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: `${import.meta.dirname}/../node_modules/.vite`,
  plugins: [react()],
  build: {
    rollupOptions: {
      input: ["sky.html", "deep.html"].map(
        (f) => `${import.meta.dirname}/${f}`,
      ),
    },
  },
  server: { host: "127.0.0.1", port: 5199 },
});

/** `node dev/zion-tell.mjs <file.ts>` runs a small script on the plan, without a browser. */
import { createServer } from "vite";
const s = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } });
try {
  const m = await s.ssrLoadModule(process.argv[2]);
  await m.default?.(...process.argv.slice(3));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await s.close();
}

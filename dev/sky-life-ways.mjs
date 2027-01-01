/**
 * Works out the map of the outdoors on the drawn city and writes it into `src/sky/folk/errands-baked-data.ts`:
 * `node dev/sky-life-ways.mjs`. Run it again whenever the drawing changes; a test says when.
 */
import { writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { createServer } from "vite";

const root = `${import.meta.dirname}/..`;
const vite = await createServer({
  root,
  configFile: false,
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
const t = performance.now();
const { make } = await vite.ssrLoadModule("/dev/sky-life-ways.ts");
const { sum, bytes } = make();
const b64 = gzipSync(bytes, { level: 9 }).toString("base64");
const lines = b64.match(/.{1,120}/g).map((l) => `  "${l}",`);
await writeFile(
  `${root}/src/sky/folk/errands-baked-data.ts`,
  `/** Written by dev/sky-life-ways.mjs from the drawn city: don't edit. The map of the outdoors, gzipped. */\n` +
    `export const BAKED_SUM = ${sum};\n` +
    `export const BAKED = [\n${lines.join("\n")}\n].join("");\n`,
);
if (process.env.PARTS) {
  // How much each part takes, gzipped: `PARTS=1 node dev/sky-life-ways.mjs`.
  const dv = new DataView(bytes.buffer, bytes.byteOffset);
  const many = dv.getUint32(12, true);
  let at = (4 + many) * 4;
  for (let i = 0; i < many; i++) {
    const len = dv.getUint32((4 + i) * 4, true);
    console.log(i, len, gzipSync(bytes.subarray(at, at + len), { level: 9 }).length);
    at += len;
  }
}
console.log(`${bytes.length} bytes, ${b64.length} in base64, drawing ${sum}, ${((performance.now() - t) / 1000).toFixed(1)} s`);
await vite.close();

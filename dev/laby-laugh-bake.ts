/** Bakes the Long Laugh's line: `npx vite-node dev/laby-laugh-bake.ts` (after the city changed where it runs). */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { planLaugh } from "../src/laby/laugh";
const { pts, outs } = planLaugh();
const r = (x: number) => Math.round(x * 1000) / 1000;
writeFileSync(fileURLToPath(new URL("../src/laby/laugh-line.json", import.meta.url)), JSON.stringify({ pts: pts.map((p) => p.map(r)), outs: outs.map(r) }));
console.log("baked", pts.length, "left", (globalThis as { laughLeft?: number }).laughLeft ?? 0);
process.exit(0);

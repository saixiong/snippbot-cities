/**
 * Bakes what the life lane would otherwise find again at every start: `npx vite-node dev/laby-life-bake.ts`
 * writes src/laby/life/runners.json (where runner vines hang), jellies.json (which tries at a jelly are in free air)
 * and src/laby/swings.json (where swingvines cross a gap). tests/laby-life.test.ts and tests/laby-swing.test.ts ask
 * that all three are today's answer.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const { searchRunners } = await import("../src/laby/life/machines");
const { searchJellies } = await import("../src/laby/life/beasts");
const { searchSwings } = await import("../src/laby/life/swing");
const file = (name: string) => fileURLToPath(new URL(`../src/laby/life/${name}`, import.meta.url));
const nl = String.fromCharCode(10);
let t = performance.now();
const jellies = searchJellies();
writeFileSync(file("jellies.json"), JSON.stringify(jellies) + nl);
console.log("jellies", jellies.length, Math.round(performance.now() - t), "ms");
t = performance.now();
const why: Record<string, number> = {};
const pairs = searchRunners(why);
writeFileSync(file("runners.json"), JSON.stringify(pairs, null, 1) + nl);
console.log("runners", pairs.length, JSON.stringify(why), Math.round(performance.now() - t), "ms");
t = performance.now();
const swings = searchSwings();
writeFileSync(file("../swings.json"), `[${nl}${swings.map((s) => ` ${JSON.stringify(s)}`).join(`,${nl}`)}${nl}]${nl}`);
console.log("swings", swings.length, Math.round(performance.now() - t), "ms");
process.exit(0);

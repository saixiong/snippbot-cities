/**
 * `npx vite-node dev/laby-supper-bake.ts` writes src/laby/green/supper-ground.json: every question green/supper.ts
 * puts to barkAt while the city is grown (at import and in World), with its answer, worked out from the drawn bough and
 * its streets. Run it again when the bough, its streets or the Supper's layout change; tests/laby-supper-ground.test.ts
 * fails until then.
 */
import { writeFileSync } from "node:fs";

(globalThis as { __SUPPER_RECORD?: boolean }).__SUPPER_RECORD = true;
const { SUPPER_GROUND } = await import("../src/laby/green/supper");
const { World } = await import("../src/laby/world");
// all at once (no lanesLater): on the page the fine parts are grown after the first picture, and ask then
new World();
if (SUPPER_GROUND.clashes) throw new Error(`${SUPPER_GROUND.clashes} questions alike to six places had different answers`);
const asked = [...SUPPER_GROUND.asked];
writeFileSync(new URL("../src/laby/green/supper-ground.json", import.meta.url), `${JSON.stringify({ asked })}\n`);
console.log(`${asked.length} questions baked`);
process.exit(0);

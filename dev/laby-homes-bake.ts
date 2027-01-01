/** Bakes every yes or no of homes.ts into src/laby/homes-gates.json: `vite-node dev/laby-homes-bake.ts`. */
import { writeFileSync } from "node:fs";
(globalThis as { __HOMES_RECORD?: boolean }).__HOMES_RECORD = true;
const { HOMES, HOMES_GATES } = await import("../src/laby/homes");
writeFileSync(new URL("../src/laby/homes-gates.json", import.meta.url), `${JSON.stringify({ homes: HOMES.length, bits: HOMES_GATES.asked.join(""), picks: HOMES_GATES.picked })}\n`);
console.log(`baked ${HOMES_GATES.asked.length} answers for ${HOMES.length} homes`);

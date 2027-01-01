/** Bakes the outside views that aren't clear as they are (clearview.ts) to src/zion/baked-views.json. */
const { writeFileSync } = await import("node:fs");
const { join } = await import("node:path");
const { freshViews } = await import("../src/zion/clearview");
const fresh = freshViews();
writeFileSync(join(import.meta.dirname, "../src/zion/baked-views.json"), `${JSON.stringify(fresh)}\n`);
console.log("T baked", Object.keys(fresh.views).length, "views,", fresh.opened.length, "homes opened");
export {};

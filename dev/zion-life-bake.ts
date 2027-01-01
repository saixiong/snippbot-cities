/**
 * `node dev/zion-tell.mjs dev/zion-life-bake.ts`: makes every errand afresh and writes them to
 * src/zion/life/baked-errands.json (life/bake.ts). Run it after changing homes, walks, skins, the households or the making
 * of errands; tests/zion-life-bake.test.ts fails while the file is out of date.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

export default async () => {
  (globalThis as { ZION_NO_LIFE_BAKE?: boolean }).ZION_NO_LIFE_BAKE = true;
  const t = performance.now();
  const { madeState, MADE, ARENA_MADE, ROOMLESS_WHY, LONG_TABLE, TOWNSFOLK } = await import("../src/zion/life/errands");
  console.log("townsfolk", JSON.stringify(TOWNSFOLK));
  const { ARENA_ROWS } = await import("../src/zion/life/errands");
  console.log("rows kept", JSON.stringify(ARENA_ROWS.kept), "ordered", JSON.stringify(ARENA_ROWS.ordered));
  console.log("long table", JSON.stringify(LONG_TABLE));
  console.log(ROOMLESS_WHY.join(" || "));
  const { crackDoor } = await import("../src/zion/life/arena");
  const pl = crackDoor();
  console.log("arena", JSON.stringify(ARENA_MADE), "portal", pl ? `${pl.ground} at ${pl.at.map((v) => v.toFixed(1))} bone ${pl.bone.map((v) => v.toFixed(1))}` : "none", "took", JSON.stringify(MADE.took));
  const { encode, decode } = await import("../src/zion/life/bake");
  const { lookFor } = await import("../src/zion/life/folk");
  const m = madeState();
  // Every look must come back from its id as it was made, or the file would dress people differently.
  const hex = (l: ReturnType<typeof lookFor>) => [l.calling, l.coat.getHexString(), l.sash.getHexString(), l.skin.getHexString(), l.hair.getHexString(), l.hairdo, l.child, l.tall].join(" ");
  const odd = m.errands.filter((e) => hex(e.who) !== hex(lookFor(e.id, e.who.calling, e.who.child)));
  if (odd.length) throw new Error(`${odd.length} looks don't come back from their ids, e.g. ${odd[0].id}`);
  const out = encode(m.errands, m.citizens, m.well, m.made, m.posts, m.ferries);
  const { planBeasts } = await import("../src/zion/life/beasts");
  const { encodeBeasts } = await import("../src/zion/life/bake");
  out.beasts = encodeBeasts(planBeasts(false));
  const { workSectors } = await import("../src/zion/stands");
  writeFileSync(join(import.meta.dirname, "../src/zion/life/baked-stands.json"), JSON.stringify({ sectors: workSectors() }));
  // two files: the small one read with the page, the big one fetched beside it (bake.ts)
  const { splitBake } = await import("../src/zion/life/bake");
  const { meta, big } = splitBake(out);
  writeFileSync(join(import.meta.dirname, "../src/zion/life/baked-life.json"), JSON.stringify(meta));
  const text = JSON.stringify(big);
  writeFileSync(join(import.meta.dirname, "../src/zion/life/baked-errands.json"), text);
  const back = decode(out);
  const pts = m.errands.reduce((n, e) => n + e.steps.reduce((k, s) => k + (s.kind === "walk" ? s.pts.length : 0), 0), 0);
  console.log(`baked ${m.errands.length} errands (${back.errands.length} back), ${pts} walk points as ${out.pts.length * 0.75 / 16} in the table, ${(text.length / 1e6).toFixed(2)} MB, made in ${MADE.ms} ms, all in ${Math.round(performance.now() - t)} ms, key ${out.key}`);
};

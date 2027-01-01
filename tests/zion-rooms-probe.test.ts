/**
 * Not a check: prints what the rooms are like, for whoever builds them. ZION_ROOMS_PROBE=1 to run it.
 */
import { describe, it } from "vitest";
import { opens, peopled, resting, standing, unlike, walking } from "../src/zion/rooms/check";
import { HOMES as HOMES_ } from "../src/zion/homes";
import { homesOf } from "../src/zion/rooms/index";
import { planOf } from "../src/zion/rooms/layout";
import { householdOf } from "../src/zion/rooms/names";
import { sceneAt } from "../src/zion/rooms/people";
import { area, shapeOf } from "../src/zion/rooms/shape";
import type { HomeSpec } from "../src/zion/rooms/kinds";

describe.runIf(process.env.ZION_ROOMS_PROBE)("rooms probe", () => {
  it("prints", () => {
    const t0 = performance.now();
    const HOMES = homesOf({ homes: HOMES_ });
    const t1 = performance.now();
    const plan = (s: HomeSpec) => planOf(s, HOMES, shapeOf, householdOf);
    const by: Record<string, number> = {};
    const floors: Record<string, number[]> = {};
    const empty: string[] = [];
    for (const h of HOMES) {
      by[h.build] = (by[h.build] ?? 0) + 1;
      const sh = shapeOf(h);
      (floors[h.build] ??= []).push(sh.floors.length);
      if (!sh.floors.length) empty.push(`${h.id} ${h.build} floors=${h.floors} wide=${h.wide.toFixed(1)} deep=${h.deep.toFixed(1)}`);
    }
    const t2 = performance.now();
    console.log("homes", HOMES.length, "load ms", Math.round(t1 - t0), "shapes ms", Math.round(t2 - t1));
    console.log("by build", JSON.stringify(by));
    for (const [b, l] of Object.entries(floors)) console.log(" floors", b, "min", Math.min(...l), "max", Math.max(...l), "mean", (l.reduce((a, x) => a + x, 0) / l.length).toFixed(2));
    console.log("no floors:", empty.length, empty.slice(0, 12));
    const ok = HOMES.filter((h) => shapeOf(h).floors.length);
    const f: Record<string, string[]> = { opens: [], peopled: [], standing: [], resting: [] };
    const t3 = performance.now();
    let items = 0;
    let people = 0;
    for (const h of ok) {
      const sh = shapeOf(h);
      const p = plan(h);
      items += p.rooms.reduce((a, r) => a + r.items.length, 0);
      f.opens.push(...opens(h, sh, p));
      f.resting.push(...resting(h, sh, p));
      for (const hr of [8, 15, 22]) {
        const sc = sceneAt(h, sh, p, householdOf(h), hr);
        people += sc.placed.length;
        f.peopled.push(...peopled(h, sc, hr));
        (f.walking ??= []).push(...walking(h, sh, p, sc));
        f.standing.push(...standing(h, sh, p, sc).map((x) => {
          const who = sc.placed.find((q) => x.includes(q.person.name));
          return `${x} [${who?.act} item=${who?.item} seat=${who?.seat} at ${who?.x.toFixed(2)},${who?.z.toFixed(2)}]`;
        }));
      }
    }
    const t4 = performance.now();
    console.log("plans+scenes ms", Math.round(t4 - t3), "items", items, "people (3 hours)", people);
    for (const [k, l] of Object.entries(f)) console.log(k, l.length, JSON.stringify(l.slice(0, 10), null, 1));
    const u = unlike(ok, plan);
    console.log("unlike", u.length, u.slice(0, 5));
    // A few homes in words.
    for (const b of ["carved", "leaner", "nod", "hung", "kettle", "bell", "rookery", "tent", "bone"]) {
      const h = ok.find((x) => x.build === b);
      if (!h) continue;
      const sh = shapeOf(h);
      const p = plan(h);
      console.log(b, h.id, householdOf(h).name, "|", householdOf(h).people.map((q) => `${q.name} (${q.age}, ${q.job}, ${q.shift})`).join("; "));
      for (const r of p.rooms) console.log("   floor", r.floor, r.role, "y", sh.floors[r.floor].y.toFixed(2), "h", sh.floors[r.floor].h.toFixed(2), "area", area(sh.floors[r.floor].pts).toFixed(1), "items", r.items.map((i) => i.name).join(", "));
    }
  }, 900000);
});

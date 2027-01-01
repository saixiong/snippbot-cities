/**
 * Audit (lane audit): "See Inside" must look at the building, not at rock. The page's first flight to a building is
 * `clearAim(b, null, floor, 40, aspect)` (`page/world.ts`); from that eye the line to the building's middle must not pass
 * through the mountain (the drawn terrain) or stone that never folds away: walls, towers, gates, the castle, the mines.
 * Houses in the way fold down, so they don't count. Looked at for a phone (390x844) and a desktop (1600x930).
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { castle, keeps, spires } from "../src/hold/castle";
import { mines } from "../src/hold/mines";
import { GATES, TOWERS } from "../src/hold/plan";
import { BUILDINGS } from "../src/hold/register";
import { gate, terrain, tower, walls } from "../src/hold/rock";
import { clearAim, eyeOf } from "../src/hold/rooms/view";
import { weather } from "../src/hold/stuff";
import { Solid } from "./hold-solid";

const stone = new Solid();
stone.add("walls", walls);
stone.add("towers", (k) => TOWERS.forEach((t) => tower(k, t)));
stone.add("gates", (k) => GATES.forEach((g) => gate(k, g)));
stone.add("castle", castle);
stone.add("keeps", keeps);
stone.add("spires", spires);
stone.add("mines", mines);
stone.addGroup("mountain", terrain(weather()));

/** What stands between an eye and a point, leaving the last bit before the point (its own walls) out. */
export const between = (eye: THREE.Vector3, to: THREE.Vector3, own = 3, self = ""): string | null => {
  const d = to.clone().sub(eye);
  const l = d.length();
  if (l <= own) return null;
  // what stands within the last tenth of the way is the building's own neighbourhood: only what is clearly before it counts
  const end = eye.clone().addScaledVector(d, Math.min((l - own) / l, 0.9));
  const hit = stone.meets(eye.toArray(), end.toArray()).filter((h) => h.stuff !== "glow" && h.stuff !== "water" && h.stuff !== "ice" && h.what !== self)[0];
  return hit ? `${hit.what} ${hit.stuff} at ${(hit.at * eye.distanceTo(end)).toFixed(0)} of ${l.toFixed(0)}` : null;
};
const blocked = (aspect: number) =>
  BUILDINGS.flatMap((b) => {
    const eye = eyeOf(clearAim(b, null, "all", 40, aspect));
    const mid = new THREE.Vector3(b.x, b.y + b.high * 0.5, b.z);
    const own = Math.max(b.w, b.d) * 0.6 + 1;
    // the castle's own stone is drawn by `castle`, its six towers by `keeps`, the two lens towers by `spires`
    const self = b.id === "castle" ? "castle" : b.id.startsWith("castle-") ? "keeps" : b.id.endsWith("spire") ? "spires" : "";
    const why = between(eye, mid, own, self);
    return why ? [`${b.id}: ${why}, eye ${eye.toArray().map((v) => v.toFixed(0)).join(",")}`] : [];
  });

describe("audit: See Inside looks at the building", () => {
  it("there are buildings", () => expect(BUILDINGS.length).toBeGreaterThan(700));
  for (const [name, aspect] of [["phone 390x844", 390 / 844], ["desktop 1600x930", 1600 / 930]] as const)
    it(`${name}: no rock between the eye and the building`, () => {
      const bad = blocked(aspect);
      expect(bad.length, bad.slice(0, 30).join("\n")).toBe(0);
    }, 300000);
  it("planted: an eye inside the mountain, looking out, is seen as blocked", () => {
    const b = BUILDINGS.find((q) => q.id === "castle-king") ?? BUILDINGS[0];
    const mid = new THREE.Vector3(b.x, b.y + b.high * 0.5, b.z);
    // straight back into the mountain, far behind the castle
    expect(between(new THREE.Vector3(b.x, b.y + 20, b.z - 160), mid, 4)).not.toBeNull();
  });
});

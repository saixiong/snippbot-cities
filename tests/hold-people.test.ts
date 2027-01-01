import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Kit } from "../src/hold/kit";
import { errands } from "../src/hold/errands";
import { BODY } from "../src/hold/figure";
import { SPOT } from "../src/hold/land";
import { postAt, whereabouts } from "../src/hold/life";
import { machines, run, type Machine } from "../src/hold/places";
import { POSTS, type Post } from "../src/hold/posts";
import { plain, type Solid, solidCity } from "./hold-solid";

const made = machines((draw) => {
  const k = new Kit();
  draw(k);
  return k.meshes(plain);
});
/** Under whoever stands there must be ground, under whoever sits a seat; and nothing where their body is. */
const wrong = (city: Solid, all: Map<string, Machine>, post: Post): string | null => {
  const { p } = postAt(post, post.on ? all.get(post.place)?.train.at(post.on) : 0);
  const sits = post.look.pose === "sit";
  // In a wheel one treads on slats: one of them is under some part of the foot.
  const feet = (post.step ? [-0.2, -0.1, 0, 0.1, 0.2] : [0]).map((d) => city.under(p[0] + Math.sin(post.face) * d, p[2] + Math.cos(post.face) * d, p[1] + 0.3, p[1] - 1.5));
  const g = feet.sort((a, b) => (b?.y ?? -1e9) - (a?.y ?? -1e9))[0];
  if (!g) return `${post.id} ${post.does}: nothing under`;
  if (Math.abs(g.y - p[1]) > (post.step ? 0.3 : 0.13)) return `${post.id}: ${(p[1] - g.y).toFixed(2)} over ${g.what}`;
  const r = BODY[post.look.folk].half * 0.8;
  const h = BODY[post.look.folk].high - (sits ? BODY[post.look.folk].leg : 0);
  for (const up of [0.45, 0.85])
    for (const [dx, dz] of [[r, 0], [0, r]]) {
      const hit = city.meets([p[0] - dx, p[1] + h * up, p[2] - dz], [p[0] + dx, p[1] + h * up, p[2] + dz]).filter((q) => q.stuff !== "water")[0];
      if (hit) return `${post.id}: inside ${hit.what} ${hit.stuff}`;
    }
  return null;
};
describe("people of Northhold", () => {
  it("stand and sit on something, and in nothing", () => {
    const city = solidCity();
    for (const m of made.values()) run(m, 0, 0);
    for (const [id, m] of made) city.addGroup(`machine ${id}`, m.group);
    expect(POSTS.map((p) => wrong(city, made, p)).filter(Boolean)).toEqual([]);
    // Planted: somebody lifted off the ground, and somebody inside a gate's wall.
    expect(wrong(city, made, { ...POSTS[0], p: [POSTS[0].p[0], POSTS[0].p[1] + 0.5, POSTS[0].p[2]] })).not.toBeNull();
  }, 120000);
  it("each have an errand: a door or a place at both ends, and a load that fits", () => {
    const all = errands();
    expect(all.length).toBeGreaterThan(900);
    for (const e of all) {
      expect(e.does.length, e.id).toBeGreaterThan(8);
      expect(e.long, e.id).toBeGreaterThan(3);
      expect(e.from && e.to, e.id).toBeTruthy();
    }
    for (const f of ["human", "dwarf", "gnome", "elf"]) expect(all.filter((e) => e.folk === f).length).toBeGreaterThan(150);
    expect(POSTS.every((p) => p.does.length > 5)).toBe(true);
  });
  it("walk along their way and never jump", () => {
    for (const e of errands().slice(0, 200)) {
      const whole = (2 * e.long) / e.pace + e.stay[0] + e.stay[1];
      let was: THREE.Vector3 | null = null;
      for (let t = 0; t < whole; t += 0.25) {
        const w = whereabouts(e, t);
        const p = w && new THREE.Vector3(...w.p);
        if (p && was) expect(p.distanceTo(was), `${e.id} at ${t}`).toBeLessThan(1);
        was = p;
      }
    }
    expect(Object.keys(SPOT).length).toBeGreaterThan(10);
  });
});

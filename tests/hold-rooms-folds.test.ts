/**
 * whatever opens, folds and closes in quick succession, the city's triangles end as drawn,
 * to the last number. A1: a house still closing folded out of a neighbour's way (it was saved flat and written back
 * flat for good). A2: two openings that share cliff or castle triangles (the second kept the first one's folded copy
 * and wrote it back: a hole for good). The rooms run on a stand-in world without a picture.
 * `ROOMS_PAIRS=<part>/<parts>` also opens every building with its nearest neighbour, in that part of the list.
 */
import { describe, expect, it } from "vitest";
import { BUILDINGS } from "../src/hold/register";
import { rooms } from "../src/hold/rooms";
import { makeWorld } from "./hold-rooms-world";

const world = makeWorld();
const r = rooms(world);
r.instant = true;
/** Every position of the city's meshes, as one list. */
const all = () => [...world.drawn.geo.values()].map((g) => (g.getAttribute("position").array as Float32Array).slice());
let start = all();
/** Each case from what is there before it, so one case's leftover doesn't count in the next. */
const begin = () => (start = all());
/** How many numbers differ from the start. */
const changed = () => all().reduce((n, a, i) => n + a.reduce((m, v, j) => m + (v !== start[i][j] ? 1 : 0), 0), 0);
let time = 0;
const frames = (n: number) => {
  for (let i = 0; i < n; i++) r.move((time += 1 / 30), 10, 1 / 30);
};
/** Everything put away and back up: closed, nothing folded. */
const settle = () => {
  r.exterior();
  r.fold([]);
  frames(40);
};
const near = (id: string, pick: (b: (typeof BUILDINGS)[number]) => boolean) => {
  const a = BUILDINGS.find((b) => b.id === id)!;
  return BUILDINGS.filter((b) => b.id !== id && pick(b)).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0];
};

describe("the city's triangles end as drawn", () => {
  it("A1: a house still closing, folded out of a neighbour's way, stands again when all is closed", () => {
    begin();
    const a = BUILDINGS.find((b) => b.kind === "house" && b.id.startsWith("foot-"))!;
    const b = near(a.id, (x) => x.kind === "house");
    r.show(a.id, 0);
    frames(20);
    expect(changed()).toBeGreaterThan(0);
    // Within 0.7 s: the neighbour opened, the first, still closing, in its way.
    r.show(b.id, 0);
    r.fold([a.id]);
    frames(10);
    settle();
    expect(changed()).toBe(0);
  }, 300_000);
  it("A2: the King's Tower, then each other castle tower at once, then the exterior", () => {
    const bad: string[] = [];
    for (const t of BUILDINGS.filter((x) => x.id.startsWith("castle-") && x.id !== "castle-king")) {
      begin();
      r.show("castle-king", 0);
      frames(20);
      r.show(t.id, 0);
      frames(10);
      settle();
      if (changed()) bad.push(`castle-king then ${t.id}: ${changed()}`);
    }
    expect(bad).toEqual([]);
  }, 600_000);
  it("A2: two houses cut into the cliff side by side", () => {
    begin();
    const rock = BUILDINGS.filter((b) => b.house?.form === "rockface");
    const pair = rock.map((a) => [a, near(a.id, (x) => x.house?.form === "rockface")] as const).sort((p, q) => Math.hypot(p[0].x - p[1].x, p[0].z - p[1].z) - Math.hypot(q[0].x - q[1].x, q[0].z - q[1].z))[0];
    r.show(pair[0].id, 0);
    frames(20);
    r.show(pair[1].id, 0);
    r.fold([pair[0].id]);
    frames(10);
    settle();
    expect(changed()).toBe(0);
  }, 300_000);
  const part = process.env.ROOMS_PAIRS;
  it.runIf(!!part)("every building with its nearest neighbour, in quick succession", () => {
    begin();
    const [k, n] = part!.split("/").map(Number);
    const bad: string[] = [];
    BUILDINGS.forEach((a, i) => {
      if (i % n !== k - 1) return;
      const b = near(a.id, () => true);
      r.show(a.id, 0);
      frames(3);
      r.show(b.id, 0);
      r.fold([a.id]);
      frames(3);
      settle();
      if (changed()) {
        bad.push(`${a.id} then ${b.id}`);
        begin();
      }
    });
    expect(bad).toEqual([]);
  }, 3_600_000);
});

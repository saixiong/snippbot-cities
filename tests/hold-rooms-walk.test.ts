/**
 * indoors nobody jumps when the hour changes. An open building is watched with all its floors open
 * from before an hour to well after it, thirty pictures a second, by the bodies the crowd draws (whatever the code does
 * inside): every body seen must have been seen a moment before within a stride of where it is, or come out of a stair
 * or in by the door; every body that goes away goes into a stair or out of the door. The same person keeps the same
 * look at every hour. With less motion asked for it is the same as in the street: they walk, on the World's slower clock.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BUILDINGS } from "../src/hold/register";
import { motion, rooms } from "../src/hold/rooms";
import { peopleIn, prepare } from "../src/hold/rooms/open";
import { Walkers } from "../src/hold/rooms/walk";
import { indoorsForChecks, makeWorld } from "./hold-rooms-world";

const world = makeWorld();
const r = rooms(world);
r.instant = true;
// The city's clock may stand below nought (the page starts it where it likes): the people walk all the same.
let time = -500;
/** Every body drawn now: where it stands in the world. */
const bodies = (): THREE.Vector3[] => {
  const out: THREE.Vector3[] = [];
  const m = new THREE.Matrix4();
  for (const o of world.scene.children) {
    const b = o as THREE.BatchedMesh;
    if (!b.isBatchedMesh) continue;
    for (let i = 0; i < b.instanceCount; i++) {
      if (!b.getVisibleAt(i)) continue;
      b.getMatrixAt(i, m);
      out.push(new THREE.Vector3().setFromMatrixPosition(m));
    }
  }
  return out;
};
/** Where one may come into sight or go out of it: a stair's foot or a door, on every floor, in the world. */
const ways = (): THREE.Vector3[] => {
  const w = r.where()!;
  const p = r.prepared()!;
  const it = p.inside;
  const g = new THREE.Object3D();
  g.position.set(w.b.x, w.b.y, w.b.z);
  g.rotation.y = w.b.face;
  g.updateMatrixWorld(true);
  // Each at the height of its own floor: a body may come or go only by a way of the floor it is on.
  return it.storeys.flatMap((s, i) => [...(it.stairs[i] ?? []), ...(it.stairs[i - 1] ?? []), ...(i === 0 ? it.doorsIn() : [])].map(([x, z]) => new THREE.Vector3(x * it.k, s.y * it.k, z * it.k).applyMatrix4(g.matrixWorld)));
};
const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
/**
 * Watches one building from `h0`, all floors open, while the hour is moved on four times in quick succession, as
 * "+1 h" pressed and the page's clock going back and forth would: after 1, 4, 9 and 16 s to h0+1, h0+2, h0+1, h0+2, so
 * that some are listed, not listed and listed again. The jumps seen, and how many were listed again while
 * leaving.
 */
let relisted = 0;
/** how many pictures showed somebody walking */
let walked = 0;
const HOURS: readonly [number, number][] = [[1, 1], [4, 2], [9, 1], [16, 2]];
const watch = (id: string, h0: number, seconds = 50) => {
  r.show(id, "all");
  for (let i = 0; i < 40; i++) r.move((time += 1 / 30), h0, 1 / 30);
  const at = ways();
  const near = (p: THREE.Vector3) => at.some((q) => flat(p, q) < 2.6 && Math.abs(p.y - q.y) < 0.9);
  const leaving = new Set<string>();
  const jumps: string[] = [];
  let was = bodies();
  // How long each has been on a stair, out of sight: never longer than 2.5 s a floor and 10 s.
  const floors = r.prepared()!.inside.storeys.length;
  const onStair = new Map<string, number>();
  for (let i = 0; i < seconds * 30; i++) {
    const h = h0 + HOURS.reduce((v, [s, d]) => (i >= s * 30 ? d : v), 0);
    r.move((time += 1 / 30), h, 1 / 30);
    const now = bodies();
    for (const p of now) if (!was.some((q) => q.distanceTo(p) < 0.6) && !near(p)) jumps.push(`${id} ${h0}->${h0 + 1}: came at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
    for (const q of was) if (!now.some((p) => p.distanceTo(q) < 0.6) && !near(q)) jumps.push(`${id} ${h0}->${h0 + 1}: went at ${q.x.toFixed(1)},${q.z.toFixed(1)}`);
    was = now;
    for (const w of r.walking()) {
      if (w.state === "walk") walked++;
      if (w.leaving) leaving.add(w.id);
      else if (leaving.delete(w.id)) relisted++;
      const n = w.state === "stair" ? (onStair.get(w.id) ?? 0) + 1 : 0;
      onStair.set(w.id, n);
      if (n === Math.round((2.5 * floors + 10) * 30)) jumps.push(`${id} ${h0}->${h0 + 1}: ${w.id} on a stair over ${2.5 * floors + 10} s`);
    }
  }
  r.exterior();
  for (let i = 0; i < 40; i++) r.move((time += 1 / 30), h0, 1 / 30);
  return jumps;
};
/** A few buildings of different kinds: a home, a tavern, an inn, a shop, a smithy, a tower. */
const SOME = ["foot-m99-2", "foot-96-44", "leg-m75-m4", "bod-20-m34", "market", "foot-m100-m2"].filter((id) => BUILDINGS.some((b) => b.id === id));

describe("indoors nobody jumps when the hour changes", () => {
  it("the same person keeps the same look at every hour", () => {
    const bad: string[] = [];
    for (const b of BUILDINGS.slice(0, 120)) {
      const seen = new Map<string, string>();
      // Hours where many change places: the evening, bedtime, getting up.
      for (const h of [8, 13, 20, 22, 5]) {
        for (const x of peopleFor(b.id, h)) {
          const look = `${x.look.folk} ${x.look.dress} ${x.look.tone}`;
          const was = seen.get(x.id);
          if (was && was !== look) bad.push(`${x.id}: ${was} at one hour, ${look} at ${h}`);
          seen.set(x.id, look);
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  }, 600_000);
  it("on every floor seen, from an hour to the next: nobody comes or goes but at a stair or the door", () => {
    const jumps = SOME.flatMap((id) => [21, 5, 7, 12].flatMap((h) => watch(id, h)));
    expect(jumps.slice(0, 8)).toEqual([]);
    // (The check saw the case it is for: somebody leaving who was listed again.)
    expect(relisted).toBeGreaterThan(0);
  }, 1_800_000);
  it("with less motion asked for, indoors is as the street: nobody is put at the new place at once, they walk", () => {
    motion.calm = true;
    try {
      // (The World's clock goes at a third then, as for those in the street: here the same clock, so the same walk.)
      const jumps = watch(SOME[1], 18, 30);
      expect(jumps.slice(0, 5)).toEqual([]);
      expect(walked).toBeGreaterThan(0);
    } finally {
      motion.calm = null;
    }
  }, 600_000);
  it("in thirty buildings of every kind, from 18 to 22 by four quick hours: a minute later nobody waits for good", () => {
    const bad: string[] = [];
    for (const b of BUILDINGS.filter((_, i) => i % 25 === 3)) {
      r.show(b.id, "all");
      for (let i = 0; i < 40; i++) r.move((time += 1 / 30), 18, 1 / 30);
      for (let i = 0; i < 70 * 30; i++) r.move((time += 1 / 30), 18 + Math.min(4, Math.floor(i / 20)), 1 / 30);
      for (const w of r.walking()) if (w.state !== "there" && !w.errand) bad.push(`${w.id} ${w.state} f${w.floor}`);
      r.exterior();
      for (let i = 0; i < 40; i++) r.move((time += 1 / 30), 22, 1 / 30);
    }
    expect(bad).toEqual([]);
  }, 1_800_000);
  it("nobody waits for the clock: people are under way from the first picture, and at any moment after it, on one hour", () => {
    const bad: string[] = [];
    for (const id of ["foot-96-44", "leg-m75-m4", "bod-20-m34", "market", ...BUILDINGS.filter((_, i) => i % 60 === 7).map((b) => b.id)]) {
      r.show(id, "all");
      for (let i = 0; i < 60 && !r.walking().length; i++) r.move((time += 1 / 30), 11, 1 / 30);
      const awake = () => r.walking().filter((w) => (w.to as { spot: { act: string } }).spot.act !== "lie").length;
      if (!r.walking().some((w) => w.state === "walk")) bad.push(`${id}: nobody walks as it opens (${awake()} awake)`);
      const prev = new Map(r.walking().map(w => [w.id, [w.x, w.z]]));
      let [still, most] = [0, 0];
      const away = new Map<string, number>();
      for (let i = 0; i < 28 * 30; i++) {
        r.move((time += 1 / 30), 11, 1 / 30);
        let moved = false;
        for (const w of r.walking()) {
          const pos = prev.get(w.id);
          if (pos && Math.hypot(w.x - pos[0], w.z - pos[1]) > 0.0001) moved = true;
          prev.set(w.id, [w.x, w.z]);
        }
        still = moved ? 0 : still + 1;
        most = Math.max(most, still);
        for (const w of r.walking()) away.set(w.id, w.errand ? (away.get(w.id) ?? 0) + 1 : 0);
      }
      for (const [who, frames] of away) if (frames === 28 * 30) bad.push(id + ": stuck on errand " + who);
      if (most > 6 * 30) bad.push(`${id}: nobody moved for ${(most / 30).toFixed(1)} s`);
      const floors = r.prepared()!.inside.storeys;
      for (const w of r.walking()) if (w.state !== "stair" && !floors[w.floor].grid.free(w.x, w.z) && w.errand && w.state === "wait" && !floors[w.floor].spots.some((s) => Math.hypot(s.x - w.x, s.z - w.z) < 0.01)) bad.push(`${id}: ${w.id} is busy where nobody can stand`);
      r.exterior();
      for (let i = 0; i < 40; i++) r.move((time += 1 / 30), 11, 1 / 30);
    }
    expect(bad).toEqual([]);
  }, 600_000);
  it("somebody asked to another place gets there, whatever the city's clock says (it may be below nought)", () => {
    r.show(SOME[1], "all");
    for (let i = 0; i < 40; i++) r.move((time += 1 / 30), 6, 1 / 30);
    for (let i = 0; i < 60 * 30; i++) r.move((time += 1 / 30), i < 30 ? 6 : 10, 1 / 30);
    const stuck = () => r.walking().filter((w) => w.state !== "there" && !w.errand).map((w) => `${w.id} ${w.state} f${w.floor} ${w.x.toFixed(2)},${w.z.toFixed(2)}`);
    expect(r.walking().length).toBeGreaterThan(0);
    expect(stuck()).toEqual([]);
    // And "+1 h" pressed four times, from 18 to 22 (bedtime: many go up the stairs, which stand by a wall): a minute
    // later everybody is at their place, nobody waits for good.
    for (let i = 0; i < 60 * 30; i++) r.move((time += 1 / 30), 18 + Math.min(4, Math.floor(i / 20)), 1 / 30);
    expect(stuck()).toEqual([]);
    r.exterior();
    for (let i = 0; i < 40; i++) r.move((time += 1 / 30), 10, 1 / 30);
  }, 300_000);

});

/** The hour's people of a building, by the rules of the rooms (no picture). */
const prepared = new Map<string, ReturnType<typeof prepare>>();
function peopleFor(id: string, hour: number) {
  let p = prepared.get(id);
  if (!p) {
    p = prepare(world.drawn, id, indoorsForChecks);
    while (!p.inside.ready) p.inside.build();
    prepared.set(id, p);
  }
  return peopleIn(p, hour).here;
}

it.each([["foot-96-44", 0], ["leg-m75-m4", 880], ["bod-m20-m4", 880]] as const)("keeps both legs of errands clear of other occupants in %s", (id, offset) => {
  const room = rooms(makeWorld());
  room.instant = true;
  room.show(id, "all");
  let now = -500 + offset / 30;
  let minimum = Infinity;
  let samples = 0;
  let closest = "";
  for (let frame = 0; frame < 900; frame++) {
    room.move((now += 1 / 30), 11, 1 / 30);
    const people = room.walking();
    for (const a of people) {
      if (a.state !== "walk") continue;
      for (const b of people) {
        if (b.id === a.id || b.floor !== a.floor || b.state === "out" || b.state === "stair") continue;
        samples++;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < minimum) {
          minimum = d;
          closest = [frame, a.id, b.id, b.state].join(" ");
        }
      }
    }
  }
  expect(samples).toBeGreaterThan(100);
  expect(minimum, closest).toBeGreaterThan(0.4);
});

/** Pairs that come closer than 0.4 while one of them walks, from a little before an hour to well after it. */
const tooClose = (ids: readonly string[]) => {
  const room = rooms(makeWorld());
  room.instant = true;
  let now = -500;
  const pairs = new Set<string>();
  const late: string[] = [];
  for (const id of ids)
    for (const h of [11, 18]) {
      room.show(id, "all");
      for (let i = 0; i < 40; i++) room.move((now += 1 / 30), h, 1 / 30);
      for (let i = 0; i < 60 * 30; i++) {
        room.move((now += 1 / 30), h + (i > 60 ? 1 : 0), 1 / 30);
        const people = room.walking();
        for (const a of people)
          for (const b of people) {
            if (a.state !== "walk" || b.id === a.id || b.floor !== a.floor || b.state === "out" || b.state === "stair") continue;
            if (Math.hypot(a.x - b.x, a.z - b.z) < 0.4) pairs.add([id, h, ...[a.id, b.id].sort()].join(" "));
          }
      }
      for (const w of room.walking()) if (w.state !== "there" && !w.errand) late.push(`${id} ${h}: ${w.id} ${w.state}`);
      room.exterior();
      for (let i = 0; i < 40; i++) room.move((now += 1 / 30), h, 1 / 30);
    }
  return { pairs: pairs.size, late };
};
it("when the hour changes people let each other by, and everybody still gets to their place (r48)", () => {
  const ids = BUILDINGS.filter((_, i) => i % 96 === 5).map((b) => b.id);
  const now = tooClose(ids);
  expect(now.late).toEqual([]);
  // Planted (as before r48, straight through whoever is in the way): the count sees it.
  Walkers.yields = false;
  try {
    const before = tooClose(ids);
    expect(before.pairs).toBeGreaterThan(20);
    expect(now.pairs).toBeLessThan(before.pairs * 0.8);
  } finally {
    Walkers.yields = true;
  }
}, 600_000);

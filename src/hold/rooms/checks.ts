/**
 * What every open building must hold to, as plain sums that say what is wrong: it opens on every floor and one gets
 * from each to the next; every floor in use at an hour has somebody on it; nobody stands in furniture or a wall, sits on
 * nothing or sleeps beside the bed; everything stands on the floor, on something else or hangs on a wall; and no two
 * homes in one street have the same room. The tests run these on the real city and on faulty copies.
 */
import type { Thing } from "../kit";
import { depth, type P2 } from "../shape";
import type { FloorUse, Here } from "./folk";
import type { Prepared } from "./open";

export interface Fault {
  id: string;
  floor?: number;
  what: string;
}
const inWall = (outline: readonly P2[][], x: number, z: number) => Math.max(...outline.map((pts) => depth(pts, x, z)));

/** Every floor has walls round it, a room in it and a stair to the next; the ground floor is reached from a door. */
export function opens(p: Prepared): Fault[] {
  const out: Fault[] = [];
  const { b, inside, levels } = p;
  const want = b.kind === "place" ? 1 : Math.max(1, b.floors);
  if (levels.length < want) out.push({ id: b.id, what: `${levels.length} floors for ${want} rows of windows` });
  inside.storeys.forEach((s, i) => {
    if (!s.outline.length || !s.outline[0].length) out.push({ id: b.id, floor: i, what: "no walls round it" });
    if (!s.rooms.length) out.push({ id: b.id, floor: i, what: "no room on it" });
    if (i < inside.storeys.length - 1 && !(inside.stairs[i]?.length)) out.push({ id: b.id, floor: i, what: "no stair up to the next floor" });
    let free = 0;
    for (const v of s.grid.ok) free += v;
    if (free * 0.0625 < 1) out.push({ id: b.id, floor: i, what: "nowhere to stand" });
  });
  return out;
}
/** Every floor in use at that hour has somebody on it, and one that isn't says why. */
export function peopled(p: Prepared, here: readonly Here[], uses: readonly FloorUse[], hour: number): Fault[] {
  const out: Fault[] = [];
  uses.forEach((u, i) => {
    const n = here.filter((h) => h.floor === i).length;
    if (u.used && n < 2) out.push({ id: p.b.id, floor: i, what: `${n} on a floor in use at ${hour}:00 (${p.inside.storeys[i].kind}): two at least` });
    if (!u.used && !u.why) out.push({ id: p.b.id, floor: i, what: `empty at ${hour}:00 with no reason` });
  });
  return out;
}
const SEATS = /^(chair|stool|bench|bath|platform|throne)$/;
const BEDS = /^(bed|bunk|pallet)$/;
const within = (t: Thing, x: number, z: number, by: number) => x > t.box[0][0] - by && x < t.box[1][0] + by && z > t.box[0][2] - by && z < t.box[1][2] + by;
/** Nobody stands in a wall or in furniture; who sits sits on a seat, who lies lies on a bed. */
export function standing(p: Prepared, here: readonly Here[]): Fault[] {
  const out: Fault[] = [];
  for (const h of here) {
    const s = p.inside.storeys[h.floor];
    const { x, z, act } = h.spot;
    const tag = { id: p.b.id, floor: h.floor };
    if (inWall(s.outline, x, z) < (act === "lie" ? 0.02 : 0.12)) {
      out.push({ ...tag, what: `${h.id} (${act}) in or behind a wall at ${x.toFixed(2)},${z.toFixed(2)}` });
      continue;
    }
    if (act === "sit") {
      if (!s.things.some((t) => SEATS.test(t.name) && within(t, x, z, 0.12))) out.push({ ...tag, what: `${h.id} sits on nothing at ${x.toFixed(2)},${z.toFixed(2)}` });
    } else if (act === "lie") {
      if (!s.things.some((t) => BEDS.test(t.name) && within(t, x, z, 0.15))) out.push({ ...tag, what: `${h.id} lies on no bed at ${x.toFixed(2)},${z.toFixed(2)}` });
    } else {
      const g = s.solid;
      const hit = [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]].some(([a, c]) => {
        const n = g.index(x + a, z + c);
        return n >= 0 && !g.ok[n] && inWall(s.outline, x + a, z + c) > 0;
      });
      if (hit) out.push({ ...tag, what: `${h.id} (${act}) stands in furniture at ${x.toFixed(2)},${z.toFixed(2)}` });
    }
  }
  return out;
}
/** Hung on a wall or from the ceiling, by what it is. */
const HUNG = /^(clock|map|herbs|washing line|bell|bell rope|clockwork|lamp)$/;
/** Everything stands on the floor, on something else, or hangs on a wall; and none of it stands outside the walls. */
export function resting(p: Prepared): Fault[] {
  const out: Fault[] = [];
  p.inside.storeys.forEach((s, i) => {
    for (const t of s.things) {
      const [lo, hi] = t.box;
      if (inWall(s.outline, (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2) < 0) out.push({ id: p.b.id, floor: i, what: `${t.key} stands outside the walls` });
      if (lo[1] < 0.06) continue;
      const on = s.things.some(
        (o) => o !== t && o.box[0][1] < lo[1] && o.box[1][1] > lo[1] - 0.12 && o.box[0][0] < hi[0] && o.box[1][0] > lo[0] && o.box[0][2] < hi[2] && o.box[1][2] > lo[2],
      );
      if (on) continue;
      const mid: P2 = [(lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2];
      if (HUNG.test(t.name) && (inWall(s.outline, ...mid) < 0.7 || t.name.startsWith("bell") || t.name === "clockwork" || t.name === "lamp")) continue;
      out.push({ id: p.b.id, floor: i, what: `${t.key} floats ${lo[1].toFixed(2)} over the floor` });
    }
  });
  return out;
}
/** What a floor's rooms are, so that two alike are seen: which room, its size, and what stands where in it. */
export function roomsOf(p: Prepared): string[] {
  return p.inside.storeys.map((s) =>
    [
      s.kind,
      ...s.rooms.map((r) => `${r.kind}:${r.turn}:${r.w.toFixed(1)}x${r.d.toFixed(1)}`),
      ...s.things.map((t) => `${t.name}@${Math.round(t.at[0] * 2)},${Math.round(t.at[2] * 2)},${Math.round(t.face * 2)}`).sort(),
    ].join(" "),
  );
}
/** Homes in one street: of one terrace, within a short walk, and looking the same way. */
export const sameStreet = (a: Prepared["b"], b: Prepared["b"]) =>
  a.tier === b.tier && Math.hypot(a.x - b.x, a.z - b.z) < 16 && Math.abs(Math.atan2(Math.sin(a.face - b.face), Math.cos(a.face - b.face))) < 0.6;
/** No two homes in one street have the same room twice. */
export function repeats(all: readonly { b: Prepared["b"]; rooms: string[] }[]): Fault[] {
  const out: Fault[] = [];
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const [a, c] = [all[i], all[j]];
      if (!sameStreet(a.b, c.b)) continue;
      const same = a.rooms.find((r) => r.split(" ").length > 2 && c.rooms.includes(r));
      if (same) out.push({ id: a.b.id, what: `has the same room as ${c.b.id}: ${same.slice(0, 80)}` });
    }
  return out;
}

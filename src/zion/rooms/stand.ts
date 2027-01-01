/**
 * Where the homes are, until the lead's register (`src/zion/homes.ts`) is full: a stand-in made from the plan, never by
 * hand, with the lead's `HomeSpec` fields. Everything in this folder only reads `HomeSpec`s, so the real register
 * replaces this without a change elsewhere. The lead may also take this as it is.
 *
 * - Carved fronts stand on terraces: the crown of a mass that people walk on, against the face of a mass that stands on
 *   it. The door is on the terrace, the rooms go up into the face above and down into the terrace's own rock (cellars).
 * - A Nod is lived in from its crown down: its rooms hang under the street, one under another.
 * - Leaners are carved like Drums, but their walls lean with the fallen tower.
 * - Kettles bulge from a face; bells stand against a face at the tide line; rookeries and small tents on open crowns;
 *   cabins hang off a terrace's rim, a ladder down from the street.
 * - A needle has one stair and one stubborn family.
 * - The eight hollow bones are one building each.
 */
import { add, dice, sin, cos, TAU, type P3 } from "../base";
import { near, ROCKS, type Rock } from "../plan";
import { crownAt, gap, place, rock, type Body } from "../stone";
import { LIVED, type Lived } from "../strewn";
import { crownY, walkable } from "./ground";
import { BUILT_BY, type Build, type Calling, type HomeSpec } from "./kinds";
import { shapeOf } from "./shape";

const CALLINGS: Calling[] = ["carver", "rigger", "wingfolk", "kettler", "fogfolk"];
/** One home in four belongs to somebody of another calling than the one who built it. */
const ownerOf = (build: Build, seed: number): Calling => {
  const own = BUILT_BY[build];
  if (dice(seed + 0.71) >= 0.25) return own;
  const others = CALLINGS.filter((c) => c !== own);
  return others[Math.floor(dice(seed + 0.93) * others.length)];
};
const wealthOf = (seed: number, high: number): 0 | 1 | 2 => {
  // Higher is airier and dearer; but a poor family lives everywhere.
  const q = dice(seed + 0.37) + (high - 90) / 400;
  return q < 0.38 ? 0 : q < 0.83 ? 1 : 2;
};
/** Free over a point: nothing of the rock within so much, from its foot to a height. */
const open = (k: Rock, p: P3, high: number, skip: Body[], room = 0.6) => {
  for (let y = 0.6; y <= high; y += 1.2) {
    const q: P3 = [p[0], p[1] + y, p[2]];
    if (k.bodies.some((m) => !skip.includes(m) && gap(m, q) < room)) return false;
  }
  return true;
};

const out: HomeSpec[] = [];
const add1 = (s: Omit<HomeSpec, "id" | "name" | "calling" | "owner" | "wealth"> & { seed: number }) => {
  const { seed, ...rest } = s;
  const n = out.length + 1;
  out.push({ ...rest, id: `stand-${n}`, name: "", calling: BUILT_BY[s.build], owner: ownerOf(s.build, seed), wealth: wealthOf(seed, s.sill[1]) });
};
/** Where on a terrace homes may still go, so that two don't take the same piece of street. */
const taken: { p: P3; r: number }[] = [];
const freeOf = (p: P3, r: number) => !taken.some((t) => Math.hypot(t.p[0] - p[0], t.p[2] - p[2]) < t.r + r && Math.abs(t.p[1] - p[1]) < 6);

for (const k of ROCKS) {
  if (k.why === "carries the Skull") continue;
  const seedK = k.x * 0.37 + k.z * 0.71;
  const bodies = k.bodies.filter((b) => !b.aside);
  // A Nod: homes going down from the crown of its great block.
  if (k.fam === "nod") {
    const b = k.bodies[k.crown];
    if (b.r < 3.5) continue;
    // Homes all round the rim, each its share of the block, the core left solid to carry them.
    const many = Math.max(1, Math.min(12, Math.round((TAU * b.r * 0.85) / 8)));
    const turn = dice(seedK) * TAU;
    for (let i = 0; i < many; i++) {
      const a = turn + (i / many) * TAU;
      const R = rock(b, a, Math.min(b.top, crownAt(b, a, 1)));
      const f = many === 1 ? 0.2 : 0.7;
      const sill = place(b, [sin(a) * R * f, crownAt(b, a, f), cos(a) * R * f]);
      // The door faces the middle of the crown; the rooms lie towards the rim and down.
      const face = Math.atan2(b.x - sill[0], b.z - sill[2]);
      const high = b.top - b.lo;
      add1({ build: "nod", rock: k.id, body: k.crown, sill, face, wide: many === 1 ? TAU * R : (TAU * R) / many - 0.6, deep: many === 1 ? R : 5.5, floors: Math.max(1, Math.min(5, Math.floor(high / 3.4) - 1)), seed: seedK + i * 3.1 });
    }
    continue;
  }
  // A needle: one stair and one stubborn family, high up, its rooms down the needle under the crown.
  if (k.fam === "needle") {
    const b = k.bodies[k.crown];
    if (!walkable(b)) continue;
    const a = dice(seedK + 2) * TAU;
    const R = rock(b, a, Math.min(b.top, crownAt(b, a, 1)));
    const sill = place(b, [sin(a) * R * 0.25, crownAt(b, a, 0.25), cos(a) * R * 0.25]);
    const face = Math.atan2(b.x - sill[0], b.z - sill[2]);
    add1({ build: "nod", rock: k.id, body: k.crown, sill, face, wide: TAU * R, deep: R, floors: Math.max(2, Math.min(6, Math.floor((b.top - Math.max(b.lo, 12)) / 3.2))), seed: seedK });
    continue;
  }
  const leaning = k.fam === "leaner" || bodies.some((m) => (m.tilt?.by ?? 0) > 0.08);
  if (leaning) {
    // A Leaner is lived in from its crowns down: its faces lean too far to carve a front in.
    for (const B of bodies.filter(walkable)) {
      const bi = k.bodies.indexOf(B);
      const many = Math.max(1, Math.min(8, Math.round((TAU * B.r * 0.8) / 8.5)));
      for (let i = 0; i < many; i++) {
        const a = (i / many) * TAU + dice(seedK + bi) * TAU;
        const R = rock(B, a, Math.min(B.top, crownAt(B, a, 1)));
        const f = many === 1 ? 0.2 : 0.7;
        const sill = place(B, [sin(a) * R * f, crownAt(B, a, f), cos(a) * R * f]);
        if (sill[1] < 10 || !freeOf(sill, 2.5)) continue;
        const face = Math.atan2(B.x - sill[0], B.z - sill[2]);
        add1({ build: "leaner", rock: k.id, body: bi, sill, face, wide: many === 1 ? TAU * R : (TAU * R) / many - 0.6, deep: many === 1 ? R : 5.5, floors: Math.max(1, Math.min(5, Math.floor((B.top - Math.max(B.lo, 10)) / 3.4))), seed: seedK + bi * 7 + i * 3.1 });
        taken.push({ p: sill, r: 2.5 });
      }
    }
    continue;
  }
  bodies.forEach((B) => {
    if (!walkable(B)) return;
    const bi = k.bodies.indexOf(B);
    const uppers = bodies.filter((C) => C !== B && Math.abs(C.lo - B.top) < 3.5 && Math.hypot(C.x - B.x, C.z - B.z) < B.r && C.top - C.lo > 4);
    // 1. Fronts carved in each face that stands on this terrace.
    for (const C of uppers) {
      const step = 6.2 / Math.max(4, C.r);
      for (let a = dice(seedK + bi) * TAU, n = 0; n < TAU / step; n++, a += step) {
        const foot = place(C, [sin(a) * (rock(C, a, C.lo + 1) + 1), C.lo + 1, cos(a) * (rock(C, a, C.lo + 1) + 1)]);
        const y0 = crownY(B, foot[0], foot[2]);
        if (!Number.isFinite(y0) || y0 < 10) continue;
        const R = rock(C, a, y0);
        const face0: P3 = place(C, [sin(a) * R, y0, cos(a) * R]);
        face0[1] = y0;
        // In front of the door: terrace, not air, and nothing over it.
        const out1: P3 = [sin(a), 0, cos(a)];
        const front = add(face0, out1, 2.6);
        const fy = crownY(B, front[0], front[2]);
        if (!Number.isFinite(fy) || Math.abs(fy - y0) > 1.6) continue;
        if (!open(k, front, 3, [B])) continue;
        if (!freeOf(face0, 3.2)) continue;
        const seed = seedK + bi * 17 + n * 3.3;
        const q = dice(seed + 0.2);
        const tide = y0 > 44 && y0 < 66;
        const build: Build = tide && q < 0.6 ? "bell" : q < 0.3 ? "kettle" : "carved";
        const high = C.top - y0;
        const up = build === "bell" ? 2 : Math.max(1, Math.min(build === "kettle" ? 3 : 5, Math.floor(high / 2.1)));
        const cellar = build === "bell" || (build !== "kettle" && B.top - Math.max(B.lo, 8) > 7 && dice(seed + 0.6) < 0.6) ? 1 : 0;
        const wide = build === "kettle" ? 6 + dice(seed) * 3 : build === "bell" ? 5 + dice(seed) * 2 : 4.5 + dice(seed) * 3.5;
        // Round houses stand half out of the face, their door on the terrace in front.
        const sill = build === "kettle" || build === "bell" ? add(face0, out1, wide * 0.45) : face0;
        add1({ build, rock: k.id, body: k.bodies.indexOf(C), sill, face: a, back: 0, wide, deep: Math.min(build === "bell" || build === "kettle" ? wide : 7, Math.max(3.5, R * 0.45)), floors: up + cellar, seed });
        taken.push({ p: face0, r: wide / 2 + 0.6 });
      }
    }
    // 2. On an open crown: rookeries, small tents, and cabins hung off its rim.
    if (uppers.length && B.r < 9) return;
    const many = Math.max(1, Math.min(5, Math.floor(B.r / 5)));
    for (let i = 0; i < many; i++) {
      const seed = seedK + bi * 23 + i * 5.7;
      const a = (i / many) * TAU + dice(seed) * 0.6;
      const R = rock(B, a, Math.min(B.top, crownAt(B, a, 1)));
      const q = dice(seed + 0.4);
      if (q < 0.14) {
        // A cabin hung off the rim, under the street, a ladder down to its door.
        const rim = place(B, [sin(a) * R * 0.94, crownAt(B, a, 0.94), cos(a) * R * 0.94]);
        if (!freeOf(rim, 3)) continue;
        // It hangs in the open: nothing of any rock where the cabin will be.
        const W = 4 + dice(seed) * 2;
        const D = 3.5 + dice(seed + 1) * 1.5;
        const out1: P3 = [sin(a), 0, cos(a)];
        const side: P3 = [cos(a), 0, -sin(a)];
        let air = true;
        for (const dz of [1.1, 1.1 + D / 2, 1.1 + D])
          for (const dx of [-W / 2, 0, W / 2])
            for (const dy of [-0.8, -2.5, -4.4]) {
              const p: P3 = [rim[0] + out1[0] * dz + side[0] * dx, rim[1] + dy, rim[2] + out1[2] * dz + side[2] * dx];
              if (near(p[0], p[2], 8).some((q) => q.bodies.some((m) => gap(m, p) < 0.5))) air = false;
            }
        if (!air) continue;
        add1({ build: "hung", rock: k.id, body: bi, sill: rim, face: a + Math.PI, wide: W, deep: D, floors: dice(seed + 2) < 0.5 ? 2 : 1, seed });
        taken.push({ p: rim, r: 3 });
        continue;
      }
      // It stands on the crown, all of it: its door towards the middle, its back short of the rim.
      const tide0 = crownAt(B, a, 0.5) > 44 && crownAt(B, a, 0.5) < 66;
      const kind0: Build = tide0 && q < 0.6 ? "bell" : q < 0.46 ? "rookery" : q < 0.64 ? "tent" : q < 0.84 ? "kettle" : "rookery";
      const W0 = kind0 === "rookery" ? 7 + dice(seed) * 3 : kind0 === "tent" ? 4 + dice(seed) * 2 : 5.5 + dice(seed) * 2.5;
      const D0 = kind0 === "rookery" ? 5 + dice(seed + 1) * 2 : kind0 === "tent" ? 4 : W0;
      let sill: P3 | null = null;
      for (const f of [uppers.length ? 0.82 : 0.66, 0.55, 0.45, 0.35]) {
        const p = place(B, [sin(a) * R * f, crownAt(B, a, f), cos(a) * R * f]);
        const face = Math.atan2(B.x - p[0], B.z - p[2]);
        const [c, sn] = [cos(face), sin(face)];
        const foot = ([x, z]: [number, number]): P3 => [p[0] + x * c + z * sn, p[1], p[2] - x * sn + z * c];
        const ok = [[-W0 / 2, -0.2], [W0 / 2, -0.2], [-W0 / 2, -D0 - 0.4], [W0 / 2, -D0 - 0.4], [0, -D0 / 2]].every((q2) => {
          const w = foot(q2 as [number, number]);
          const y = crownY(B, w[0], w[2]);
          return Number.isFinite(y) && Math.abs(y - p[1]) < 1.2;
        });
        if (ok) {
          sill = p;
          break;
        }
      }
      if (!sill || sill[1] < 10 || !freeOf(sill, 3.5) || !open(k, sill, 5, [B])) continue;
      const face = Math.atan2(B.x - sill[0], B.z - sill[2]);
      const build = kind0;
      const wide = W0;
      add1({ build, rock: k.id, body: bi, sill, face, wide, deep: D0, floors: build === "rookery" ? 2 : build === "tent" ? 1 : build === "bell" ? 3 : 2 + (dice(seed + 3) < 0.5 ? 1 : 0), seed });
      taken.push({ p: sill, r: 4 });
    }
  });
}
// 3. The hollow bones, one building each, with the lead's ids and numbers (homes.ts boneHome).
const BONE_CALLING: Record<Lived["kind"], Calling> = { thigh: "carver", arm: "rigger", vertebra: "kettler", horn: "wingfolk" };
for (const [i, l] of LIVED.entries()) {
  const d = l.doors[0];
  const L = l.pts.slice(1).reduce((s, p, j) => s + Math.hypot(p[0] - l.pts[j][0], p[1] - l.pts[j][1], p[2] - l.pts[j][2]), 0);
  const standing = Math.abs(l.pts[l.pts.length - 1][1] - l.pts[0][1]) > L * 0.35;
  out.push({
    id: `bone:${l.id}`,
    name: l.id.replace(/^./, (c) => c.toUpperCase()),
    calling: BONE_CALLING[l.kind],
    owner: BONE_CALLING[l.kind],
    build: "bone",
    rock: l.rock,
    bone: l.id,
    sill: add(d.at, d.out, 1.5),
    face: Math.atan2(d.out[0], d.out[2]),
    wide: Math.max(...l.r) * 2,
    deep: L,
    floors: standing ? Math.max(1, Math.floor((L * 0.8) / 3.2)) : 1,
    wealth: (i % 3) as 0 | 1 | 2,
  });
}

/** Every home of the stand-in that has room to live in (a block too thin for one floor holds no home). */
export const STAND: HomeSpec[] = out.filter((h) => shapeOf(h).floors.length > 0);

/**
 * The upturned skull as it is drawn: the bowl of bone, its fangs with private boxes, the striped awnings between them,
 * the fighting skin low in it, and the spire it is set into, whose blocks rise round its crown.
 */
import * as THREE from "three";
import { cos, dice, mix, sin, TAU, type P3 } from "./base";
import { ARENA, BONE, bowl, BOWL_BOX, FANGS, flip, head, inHollow, SEAT, SKULL, toWorld, type Fang, type Place } from "./dragon";
import { type Shine } from "./cloth";
import { Kit, type V3 } from "./kit";
import { namedSolid, solid } from "./mesh";
import { drawBraziers, drawStands, sectors } from "./stands";
import { place, rock, type Body } from "./stone";

/** The bowl of bone, in the canyon. Inside faces are a little darker than the weathered outside. */
/** The skull's surface, from the bake or worked out: a narrow band (the same surface, dev/zion-solid.ts), no normals by the
 * function (face normals are made below). */
export const skullSolid = (small: boolean) => namedSolid(small ? "skull-small" : "skull", () => solid(bowl, BOWL_BOX[0], BOWL_BOX[1], small ? 2.2 : 1.15, false, 1, false));
export function skullMesh(mat: THREE.Material, small: boolean, s: Place = SKULL): THREE.Mesh {
  // a narrow band (the same surface, dev/zion-solid.ts) and no normals by the function: face normals replace them below
  const g = skullSolid(small);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const nor = g.getAttribute("normal") as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const [c, n] = [cos(s.yaw), sin(s.yaw)];
  for (let i = 0; i < pos.count; i++) {
    const p: P3 = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const [ux, uy, uz] = flip(p);
    // The inside of the shell was never in the weather: paler, and darker in the depths of the bowl.
    const inside = head(ux, uy, Math.abs(uz)) < -BONE * 0.5 ? 1 : 0;
    const deep = Math.max(0, Math.min(1, (ARENA.top - p[1]) / 30));
    const k = inside ? mix(1.05, 0.72, deep) : 0.92 + 0.08 * dice(Math.floor(p[0] / 9) + Math.floor(p[2] / 9) * 7);
    // The same ivory as the ribs and the fangs, so that by day the skull is as pale as the rest of the bones.
    col.set([k * 0.95, k * 0.86, k * 0.68], i * 3);
    pos.setXYZ(i, ...toWorld(p, s));
    const [nx, ny, nz] = [nor.getX(i), nor.getY(i), nor.getZ(i)];
    nor.setXYZ(i, nx * n + nz * c, ny, nx * c - nz * n);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  // Normals from the faces: drawn two-sided, those are lit the right way whichever way a face was wound.
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const IVORY = "#efe3c8";
/**
 * A fang as drawn, in the bowl's terms: `n + 1` points on the curve through its root, a point beside its middle and its
 * tip, each with the tube's radius there.
 */
export const fangCurve = (f: Fang, n: number): { at: P3; r: number }[] => Array.from({ length: n + 1 }, (_, j) => fangAt(f, j / n));
/** A point of a fang's curve, `t` from root to tip, with the tube's radius there. */
export const fangAt = (f: Fang, t: number): { at: P3; r: number } => {
  const side = Math.sign(f.root[2]);
  const mid: P3 = [mix(f.root[0], f.tip[0], 0.5) + 1.2, mix(f.root[1], f.tip[1], 0.5), mix(f.root[2], f.tip[2], 0.5) - side * 0.6];
  const [a, b, c] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
  return { at: [0, 1, 2].map((q) => a * f.root[q] + b * (2 * mid[q] - 0.5 * f.root[q] - 0.5 * f.tip[q]) + c * f.tip[q]) as P3, r: (f.wide / 2) * (1 - 0.88 * Math.pow(t, 1.3)) + 0.15 };
};
/** An awning between two fangs, in the bowl's terms: its outer edge pa to pb, its inner edge inA to inB, its sag. */
export interface Awning {
  i: number;
  side: number;
  pa: P3;
  pb: P3;
  inA: P3;
  inB: P3;
  sag: number;
}
export const AWNING_STRIPS = 6;
/** A point of an awning: `t` from fang a to fang b, `u` from its outer edge (0) to its inner edge (1). */
export const awningAt = (w: Awning, t: number, u: number): P3 => {
  const sag = -w.sag * 4 * t * (1 - t);
  const o: P3 = [mix(w.pa[0], w.pb[0], t), mix(w.pa[1], w.pb[1], t) + sag, mix(w.pa[2], w.pb[2], t)];
  const n: P3 = [mix(w.inA[0], w.inB[0], t), mix(w.inA[1], w.inB[1], t) + sag, mix(w.inA[2], w.inB[2], t)];
  return [mix(o[0], n[0], u), mix(o[1], n[1], u), mix(o[2], n[2], u)];
};
/** How deep a point lies inside the nearest fang (bowl's terms; below 0 it is outside), against curves of 70 steps. */
export const inFang = (p: P3, fangs: readonly Fang[] = FANGS) => {
  let deep = -Infinity;
  for (const f of fangs) {
    if (f.gap) continue;
    if (Math.abs(p[0] - f.root[0]) > f.wide + 12) continue;
    const { pts, lo, hi, r } = curve70(f);
    // no point of this fang can be deeper than its thickest radius less the way to its box: then it can't win
    const dx = Math.max(lo[0] - p[0], 0, p[0] - hi[0]);
    const dy = Math.max(lo[1] - p[1], 0, p[1] - hi[1]);
    const dz = Math.max(lo[2] - p[2], 0, p[2] - hi[2]);
    if (r - Math.hypot(dx, dy, dz) <= deep) continue;
    for (const c of pts) deep = Math.max(deep, c.r - Math.hypot(p[0] - c.at[0], p[1] - c.at[1], p[2] - c.at[2]));
  }
  return deep;
};
/**
 * Each fang's curve of 70 steps, worked out once, with the box round its points and its thickest radius (the awnings
 * ask inFang thousands of times: 2.2 s at import, 28 Dec).
 */
const curves = new WeakMap<Fang, { pts: { at: P3; r: number }[]; lo: P3; hi: P3; r: number }>();
const curve70 = (f: Fang) => {
  let c = curves.get(f);
  if (!c) {
    const pts = fangCurve(f, 70);
    const lo = [0, 1, 2].map((q) => Math.min(...pts.map((x) => x.at[q]))) as P3;
    const hi = [0, 1, 2].map((q) => Math.max(...pts.map((x) => x.at[q]))) as P3;
    curves.set(f, (c = { pts, lo, hi, r: Math.max(...pts.map((x) => x.r)) }));
  }
  return c;
};
/**
 * The awnings, tied at each fang's surface on the side towards the other at 0.72 of its height, falling 3.2 inward over
 * the tiers and sagging 1.6. Where that cloth would cut into a fang (audit A6: all 21 did, 3 to 18%, because each fang
 * widens towards its root, which the inner edge falls towards), it is tied a little farther off the bone and its inner
 * edge drawn in towards the gap's middle, step by step, until no point of a 25 by 9 grid on it is inside a fang.
 */
export const AWNINGS: Awning[] = (() => {
  const out: Awning[] = [];
  for (const side of [1, -1]) {
    const row = FANGS.filter((f) => Math.sign(f.root[2]) === side && !f.gap).sort((a, b) => b.root[0] - a.root[0]);
    for (let i = 0; i < row.length - 1; i++) {
      const [a, b] = [row[i], row[i + 1]];
      if (Math.abs(a.root[0] - b.root[0]) > 16) continue;
      // on each fang's curve as drawn, at 0.72 of the way to its tip
      const [fa, fb] = [fangAt(a, 0.72), fangAt(b, 0.72)];
      const [ca, cb] = [fa.at, fb.at];
      const [ha, hb] = [ca[1], cb[1]];
      const rAt = (f: Fang) => (f === a ? fa : fb).r;
      const towards = (from: P3, to: P3, by: number): P3 => {
        const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
        const l = Math.hypot(dx, dz) || 1;
        return [from[0] + (dx / l) * by, from[1], from[2] + (dz / l) * by];
      };
      const near = row.filter((f) => Math.abs(f.root[0] - (a.root[0] + b.root[0]) / 2) < 20);
      let best: Awning | null = null;
      search: for (const off of [0.35, 0.6, 0.9, 1.2])
        for (const pull of [0, 0.8, 1.6, 2.4, 3.2, 4, 5, 6]) {
          const pa = towards(ca, cb, rAt(a) + off);
          const pb = towards(cb, ca, rAt(b) + off);
          const ia: P3 = [pa[0], ha - 3.2, pa[2] - side * 7];
          const ib: P3 = [pb[0], hb - 3.2, pb[2] - side * 7];
          const w: Awning = { i, side, pa, pb, inA: towards(ia, ib, pull), inB: towards(ib, ia, pull), sag: 1.6 };
          let clear = true;
          for (let u = 0; u <= 24 && clear; u++) for (let v = 0; v <= 8 && clear; v++) if (inFang(awningAt(w, u / 24, v / 8), near) > -0.05) clear = false;
          best = w;
          if (clear) break search;
        }
      out.push(best!);
    }
  }
  return out;
})();
const CLOTH = ["#d8a02a", "#2d3f8f", "#b8323a", "#efe7d6", "#2f8f78"];
/** Fangs with their boxes, awnings between them, and the fighting skin. All in the canyon's terms. */
export function skullKit(k: Kit, s: Place = SKULL, glow?: Kit, lamps?: Shine[]) {
  const W = (p: P3): V3 => toWorld(p, s);
  for (const [i, f] of FANGS.entries()) {
    if (f.gap) continue;
    const side = Math.sign(f.root[2]);
    const curve = fangCurve(f, 7);
    k.tube("plain", curve.map((c) => W(c.at)), curve.map((c) => c.r), IVORY, 10);
    // a worn round tip, not a cut disc (review 13)
    const end = curve[curve.length - 1];
    k.ball("plain", ...W(end.at), end.r, IVORY, 10);
    if (f.box) {
      // A private box: a door cut in the fang's inner face, a curtain, and a little balcony over the tiers.
      const r = f.wide / 2;
      const at = (dy: number, inward: number, along = 0): P3 => [f.root[0] + along, f.root[1] + dy, f.root[2] - side * (r * 0.75 + inward)];
      const h = Math.min(5, (f.tip[1] - f.root[1]) * 0.32);
      k.quad("plain", [W(at(0.4, 0.05, -r * 0.45)), W(at(0.4, 0.05, r * 0.45)), W(at(h, 0.05, r * 0.45)), W(at(h, 0.05, -r * 0.45))].map((v) => v) as [V3, V3, V3, V3], "#2a1b14");
      const cloth = CLOTH[i % CLOTH.length];
      k.quad("plain", [W(at(h * 0.95, 0.4, -r * 0.5)), W(at(h * 0.95, 0.4, r * 0.5)), W(at(h * 0.55, 0.9, r * 0.35)), W(at(h * 0.55, 0.9, -r * 0.35))] as [V3, V3, V3, V3], cloth);
      k.beam("plain", W(at(0.2, 1.6, -r * 0.7)), W(at(0.2, 1.6, r * 0.7)), 0.35, "#6b4a2e", 4);
      k.beam("plain", W(at(1.4, 1.6, -r * 0.7)), W(at(1.4, 1.6, r * 0.7)), 0.12, "#6b4a2e", 4);
    }
  }
  // Patched, striped awnings run from fang to fang along each side, clear of both fangs (AWNINGS).
  for (const aw of AWNINGS)
    for (let j = 0; j < AWNING_STRIPS; j++) {
      const [t0, t1] = [j / AWNING_STRIPS, (j + 1) / AWNING_STRIPS];
      const col = j % 2 ? "#efe7d6" : CLOTH[(aw.i + (aw.side > 0 ? 0 : 2)) % CLOTH.length];
      const quad = [W(awningAt(aw, t0, 0)), W(awningAt(aw, t1, 0)), W(awningAt(aw, t1, 1)), W(awningAt(aw, t0, 1))] as [V3, V3, V3, V3];
      k.quad("plain", quad, dice(aw.i * 7 + j) < 0.12 ? "#8a6a4a" : col);
    }
  // The fighting skin, tuned high, low in the bowl: as far out as the lowest tier. A shed hide, worn pale where the
  // fights are, darker towards its rim, stitched from pieces with seams, patched, and lashed to the bone all round.
  const mid: P3 = [-16, ARENA.floor, 0];
  const N = 72;
  const ring: P3[] = [];
  const reach: number[] = [];
  for (let j = 0; j < N; j++) {
    const a = (j / N) * TAU;
    let r = 2;
    const [x0, z0] = [cos(a), sin(a)];
    while (r < 90 && bowl(mid[0] + x0 * r, ARENA.floor + 0.4, z0 * r) > 0 && inHollow(mid[0] + x0 * r, ARENA.floor + 0.4, z0 * r)) r += 0.5;
    // The skin ends at the stands' front wall where there are stands (stands.ts), else at the bone.
    const sec = sectors().find((q) => q.rows > 0 && angleIn(a, q.a0, q.a1));
    if (sec) r = Math.min(r, Math.min(...sec.front) + 0.2);
    reach.push(r);
    ring.push([mid[0] + x0 * (r - 0.8), ARENA.floor + 0.1, z0 * (r - 0.8)]);
  }
  const at = (j: number, f: number): P3 => {
    const q = ring[((j % N) + N) % N];
    // The hide sags a little to its middle.
    return [mix(mid[0], q[0], f), ARENA.floor + 0.1 - 0.25 * (1 - f * f), mix(mid[2], q[2], f)];
  };
  const RINGS = [0, 0.3, 0.55, 0.8, 1];
  for (let j = 0; j < N; j++)
    for (let r = 0; r < RINGS.length - 1; r++) {
      const [f0, f1] = [RINGS[r], RINGS[r + 1]];
      const worn = 1 - f1;
      const n = dice(Math.floor(j / 5) * 3.1 + r * 7.7);
      const base = n < 0.08 ? "#6e4a30" : n < 0.16 ? "#c9a777" : worn > 0.4 ? "#c29a6a" : "#a77b4e";
      const quad = [W(at(j, f0)), W(at(j + 1, f0)), W(at(j + 1, f1)), W(at(j, f1))] as [V3, V3, V3, V3];
      if (f0 === 0) k.tri("plain", [W(mid), W(at(j + 1, f1)), W(at(j, f1))], base);
      else k.quad("plain", [quad[0], quad[3], quad[2], quad[1]], base);
    }
  // Seams: where the pieces are sewn, darker and raised a little.
  for (let j = 0; j < N; j += 9) k.beam("plain", W([at(j, 0.08)[0], ARENA.floor + 0.08, at(j, 0.08)[2]]), W([at(j, 0.98)[0], ARENA.floor + 0.1, at(j, 0.98)[2]]), 0.06, "#5a3a22", 3);
  for (const f of [0.55, 0.8])
    for (let j = 0; j < N; j++) k.beam("plain", W([at(j, f)[0], at(j, f)[1] + 0.05, at(j, f)[2]]), W([at(j + 1, f)[0], at(j + 1, f)[1] + 0.05, at(j + 1, f)[2]]), 0.05, "#6a4428", 3);
  // Lashings: from the laced rim of the hide up to rings in the bone of the lowest tier.
  for (let j = 0; j < N; j++) {
    const a = (j / N) * TAU;
    const p = ring[j];
    k.beam("plain", W(p), W([mid[0] + cos(a) * (reach[j] + 0.4), ARENA.floor + 1.2, sin(a) * (reach[j] + 0.4)]), 0.12, "#d6b67f", 3);
    k.beam("plain", W(p), W(ring[(j + 1) % N]), 0.2, "#4a3220", 3);
  }
  // The hatch over the crack in the crown, under the lowest tier: the way in from below comes up here. A raised frame,
  // its lid open, a ladder's head out of the dark, and a lamp.
  const [hx, hz, hw, hd] = [-34, 0, 4.4, 3.2];
  const H = (x: number, z: number, y = 0): V3 => W([hx + x, ARENA.floor + 0.3 + y, hz + z]);
  k.quad("plain", [H(-hw, hd), H(hw, hd), H(hw, -hd), H(-hw, -hd)], "#0d0806");
  for (const [a, b] of [[[-hw, -hd], [hw, -hd]], [[hw, -hd], [hw, hd]], [[hw, hd], [-hw, hd]], [[-hw, hd], [-hw, -hd]]] as const) {
    k.beam("plain", H(a[0], a[1], 0.35), H(b[0], b[1], 0.35), 0.4, "#7a5232", 4);
    k.beam("plain", H(a[0], a[1], 1.3), H(b[0], b[1], 1.3), 0.12, "#5b3b22", 4);
    k.beam("plain", H(a[0], a[1], 0), H(a[0], a[1], 1.35), 0.14, "#5b3b22", 4);
  }
  k.quad("plain", [H(-hw, -hd, 0.4), H(hw, -hd, 0.4), H(hw, -hd - 0.6, 4.6), H(-hw, -hd - 0.6, 4.6)], "#8a5d38");
  for (const s of [-1.2, 1.2]) k.beam("plain", H(s, 0.6, -3), H(s, 0.4, 2.2), 0.14, "#a07548", 4);
  for (let r = 0; r < 4; r++) k.beam("plain", H(-1.2, 0.5, -2.4 + r * 1.2), H(1.2, 0.5, -2.4 + r * 1.2), 0.1, "#a07548", 3);
  k.ball("glow", ...H(hw + 0.6, hd + 0.6, 2.1), 0.4, "#ffb258", 6);
  k.beam("plain", H(hw + 0.6, hd + 0.6, 0), H(hw + 0.6, hd + 0.6, 2), 0.1, "#3a3430", 4);
  drawStands(k, W);
  // People, for size: spectators on the tiers, fighters on the skin, somebody in each box.
  people(k, s);
  // Fire in the arena: braziers on the skin inside the rope (stands.ts, the life lane's since 28 Dec).
  if (glow && lamps) drawBraziers(k, glow, lamps, W, (c) => new THREE.Color(c));
}
/** Whether angle a lies between a0 and a1 (a1 > a0, either may be past a full turn). */
const angleIn = (a: number, a0: number, a1: number) => {
  const d = (((a - a0) % TAU) + TAU) % TAU;
  return d < a1 - a0;
};
/** One person: about 1.7 m (0.85 units), in a colour of their own. */
/** Box people from before the life lane: off, since life draws every person outdoors (merged 27 Dec, its request). */
export const BOX_PEOPLE = false;
export const person = (k: Kit, p: V3, col: string, sit = false) => {
  if (!BOX_PEOPLE) return;
  const h = sit ? 0.55 : 0.85;
  k.box("plain", p[0], p[1], p[2], 0.34, h * 0.62, 0.26, col);
  k.box("plain", p[0], p[1] + h * 0.66, p[2], 0.2, 0.22, 0.2, "#c08a64");
};
export const COATS = ["#c0392b", "#2c3e8f", "#e0a020", "#2f8f78", "#efe7d6", "#7a2f6f", "#d86a3a", "#4a6a2a", "#1f1f2a"];
function people(k: Kit, s: Place) {
  const W = (p: P3): V3 => toWorld(p, s);
  const mid: P3 = [-16, 0, 0];
  let n = 0;
  for (let t = 1; ARENA.floor + t * ARENA.step < ARENA.top - 1.5; t++) {
    const Y = ARENA.floor + t * ARENA.step;
    for (let j = 0; j < 200; j++) {
      const a = (j / 200) * TAU + t * 0.013;
      if (dice(j * 1.3 + t * 7.1) < 0.35) continue;
      const [cx, cz] = [cos(a), sin(a)];
      let r = 4;
      while (r < 95 && bowl(mid[0] + cx * r, Y + 0.3, cz * r) > 0) r += 1.4;
      if (r >= 95) continue;
      let lo = r - 1.4;
      for (let s = 0; s < 5; s++) {
        const m = (lo + r) / 2;
        if (bowl(mid[0] + cx * m, Y + 0.3, cz * m) > 0) lo = m;
        else r = m;
      }
      if (!inHollow(mid[0] + cx * r, Y + 0.3, cz * r)) continue;
      const p: P3 = [mid[0] + cx * (r - 0.6), Y + 0.02, cz * (r - 0.6)];
      // Only on a tread: solid just under the feet.
      if (bowl(p[0], Y - 0.25, p[2]) > 0) continue;
      person(k, W(p), COATS[Math.floor(dice(j * 2.7 + t) * COATS.length)], true);
      n++;
    }
  }
  // Fighters on the skin: two teams, and a judge.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.3;
    const r = i === 8 ? 0 : 6 + (i % 2) * 5;
    person(k, W([mid[0] + cos(a) * r, ARENA.floor + 0.15, sin(a) * r * 0.8]), i === 8 ? "#111" : i % 2 ? "#b8323a" : "#2d3f8f");
  }
  // Somebody in each private box, at its door.
  for (const f of FANGS)
    if (f.box && !f.gap) person(k, W([f.root[0], f.root[1] + 0.3, f.root[2] - Math.sign(f.root[2]) * (f.wide * 0.5 + 1.2)]), COATS[Math.floor(dice(f.root[0]) * COATS.length)]);
  return n;
}
/** The way in, as numbers: up the face of the spire's top drum from its brow to the portal under the skull. */
function wayIn(spire: Body[], s: Place) {
  const [, , brow, top] = spire;
  // The portal looks out to the skull's left side, a little back from the eyes.
  const towards = toWorld([SEAT.x - 6, 0, -60], s);
  const a1 = Math.atan2(towards[0] - top.x, towards[2] - top.z);
  const a0 = a1 - 0.95;
  const [y0, y1] = [brow.top + 0.5, top.top - 9];
  // a step of at most WAY_RISE (life, 28 Dec: steps of 0.85, 1.7 m, nobody could climb)
  const n = Math.ceil((y1 - y0) / WAY_RISE);
  const surf = (a: number, y: number, out: number): V3 => {
    const r = rock(top, a, y) + out;
    return place(top, [sin(a) * r, y, cos(a) * r]);
  };
  const at = (i: number) => ({ a: mix(a0, a1 - 0.08, i / n), y: mix(y0, y1, i / n) });
  return { top, a1, y1, n, surf, at };
}
/** How high one step of the way in rises (0.24, half a metre at most). */
export const WAY_RISE = 0.24;
/**
 * The way in for walkers (life): the middle of each tread at its top, from the brow up to the portal's sill, in the world,
 * the same line skullWay draws.
 */
export function skullWayLine(spire: Body[], s: Place = SKULL): P3[] {
  const w = wayIn(spire, s);
  return Array.from({ length: w.n + 1 }, (_, i) => {
    const { a, y } = w.at(i);
    const [p, q] = [w.surf(a, y, 1.6), w.surf(a + 0.03, y, 1.6)];
    return [(p[0] + q[0]) / 2, y, (p[2] + q[2]) / 2];
  });
}
/** The way in: a stair cut up the face of the spire's top drum to a portal under the skull, and iron where bone meets rock. */
export function skullWay(k: Kit, spire: Body[], s: Place = SKULL) {
  const { a1, y1, n, surf, at } = wayIn(spire, s);
  const line = skullWayLine(spire, s);
  for (let i = 0; i <= n; i++) {
    const { a, y } = at(i);
    // A tread cut into the rock and built out with a slab where the face falls back.
    const p = line[i];
    k.box("plain", p[0], y - 0.85, p[2], 3.2, 0.85, 3.2, i % 20 < 4 ? "#946049" : "#a8644a");
    // A rail on posts on the open side.
    if (i % 12 === 0) k.beam("plain", surf(a, y, 3.4), surf(a, y + 2.6, 3.4), 0.12, "#5b3b22", 4);
    if (i % 12 === 0 && i + 12 <= n) k.beam("plain", surf(a, y + 2.6, 3.4), surf(at(i + 12).a, at(i + 12).y + 2.6, 3.4), 0.1, "#c9a77a", 3);
  }
  // The portal: a dark arch in the drum's face, with two old tusks for door posts.
  const [w, h] = [5.5, 8];
  const mid = surf(a1, y1, 0.3);
  const side: V3 = [cos(a1), 0, -sin(a1)];
  const P = (u: number, v: number, o = 0): V3 => {
    const b = surf(a1, y1 + v, 0.3 + o);
    return [b[0] + side[0] * u, b[1], b[2] + side[2] * u];
  };
  k.quad("plain", [P(-w / 2, 0), P(w / 2, 0), P(w / 2, h * 0.75), P(-w / 2, h * 0.75)], "#140c08");
  k.tri("plain", [P(-w / 2, h * 0.75), P(w / 2, h * 0.75), P(0, h)], "#140c08");
  for (const u of [-1, 1]) k.tube("plain", [P(u * (w / 2 + 0.8), -0.2, 0.6), P(u * (w / 2 + 1.2), h * 0.6, 1.2), P(u * (w / 2 - 0.4), h * 1.05, 1.0)], [0.9, 0.6, 0.15], "#efe3c8", 7);
  void mid;
  // Iron staples from the blocks round the crown to the bone, where cracks were pinned.
  for (const b of spire.slice(4, 13)) {
    const from = place(b, [0, b.top - 2, 0]);
    const c = toWorld([SEAT.x, -22, 0], s);
    const to: V3 = [mix(from[0], c[0], 0.35), from[1] + 1, mix(from[2], c[2], 0.35)];
    k.beam("plain", from, to, 0.35, "#3a3430", 4);
  }
}

export { skullSpire } from "./spire";
export { flip };

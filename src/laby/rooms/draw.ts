/**
 * Draws the inside of one building where it stands, a mesh for each floor: the floor and what is under it, the wall
 * as what grew (a ringed shaft, the flesh of a stalk, a hall of ribs and panes under a ceiling of gills, a curved
 * hull, petals, a woven bowl, silk), the holes the outside's windows and door make in it, the way up, the things and
 * the light that is there. Light at night is laid into the points as the city's is, so it wakes with the Kindling.
 */
import * as THREE from "three";
import { clamp, curve, dice, mix, TAU, type V3 } from "../base";
import { cutHat, greatHat } from "../caps";
import { homeHats, wakesAt } from "../dwell";
import { HOME } from "../homes";
import { GREAT_CAPS } from "../plan";
import { blend, geometryOf, Grow, Lamps, type RGB, rgb, tone } from "../mesh";
import { skin } from "../skin";
import { cutSkin } from "./cut";
import { at, floorAt, gap, holesOf, N, polarOf, STEP, wallAt, wallSteps, type Hole, type Inside, type Room, type Stair } from "./plan";
import { drawThing, type Look } from "./stuff";

let mats: { wall: THREE.Material; stuff: THREE.Material } | null = null;
export const roomMats = () =>
  (mats ??= { wall: cutSkin(skin({ side: THREE.DoubleSide }), false, true), stuff: cutSkin(skin({ side: THREE.DoubleSide }), true, true) });

/** How far the wall stands in at a height inside the room, as a part of its distance at the floor. */
const lean = (room: Room, v: number) => {
  switch (room.kind) {
    case "burl": return 1 + 0.06 * Math.sin(v * Math.PI);
    case "hull": return 1 - 0.2 * v * v;
    case "bud": return 1 + 0.05 * Math.sin(v * 2.2) - 0.18 * v * v;
    case "bowl": return 1 + 0.04 * Math.sin(v * 2.6);
    case "tent": return 1 - 0.42 * v;
    default: return 1;
  }
};
const WALL: Record<string, { kind: Parameters<Grow["sheet"]>[3]["kind"]; col: (k: Look, u: number, y: number) => RGB }> = {
  // heartwood, ringed: the rings are the years
  shaft: { kind: "wood", col: (k, u, y) => tone(blend(rgb("#9c6a40"), rgb("#4a2c1a"), k.age), 0.78 + 0.22 * Math.abs(Math.sin(y * 9.7 + Math.sin(u * 40) * 0.6))) },
  burl: { kind: "worn", col: (k, u, y) => tone(blend(rgb("#a8784a"), rgb("#3e2616"), k.age), 0.8 + 0.2 * Math.sin(u * 50 + y * 5)) },
  stalk: { kind: "stalk", col: (k, u) => tone(blend(k.under, rgb("#e8dcc0"), 0.5), 0.82 + 0.18 * Math.abs(Math.sin(u * 90))) },
  gillhall: { kind: "stalk", col: (k, u) => tone(blend(k.under, rgb("#d8c8a8"), 0.3), 0.75 + 0.2 * Math.abs(Math.sin(u * 70))) },
  hull: { kind: "wood", col: (k, u) => tone(blend(k.col, rgb("#d8c080"), 0.4), 0.7 + 0.3 * Math.abs(Math.cos(u * 28))) },
  bud: { kind: "petal", col: (k, u, y) => blend(blend(k.col, rgb("#fff4ec"), 0.35), rgb("#a8c070"), clamp(0.4 - y * 0.25) * (Math.round(u * 14) % 2 ? 0.7 : 0.4)) },
  bowl: { kind: "wood", col: (k, u, y) => tone(blend(rgb("#a58d5e"), k.under, 0.35), 0.7 + 0.35 * Math.abs(Math.sin(u * 140 + (Math.round(y * 9) % 2) * 1.57))) },
  tent: { kind: "silk", col: (k, u) => (Math.floor(u * 16) % 2 ? k.col : blend(k.under, rgb("#fff8f0"), 0.3)) },
  hall: { kind: "wood", col: (k, u, y) => tone(blend(k.col, rgb("#7a5034"), 0.55), 0.78 + 0.22 * Math.abs(Math.sin(y * 6 + u * 30))) },
};
const FLOOR: Record<string, { kind: Parameters<Grow["sheet"]>[3]["kind"]; col: (k: Look, d: number, t: number) => RGB }> = {
  shaft: { kind: "worn", col: (k, d) => tone(blend(rgb("#b07a48"), rgb("#5a3620"), k.age), 0.8 + 0.2 * Math.sin(d * 11)) },
  burl: { kind: "worn", col: (k, d) => tone(blend(rgb("#a8743e"), rgb("#4a2c18"), k.age), 0.82 + 0.18 * Math.sin(d * 9)) },
  // the rings of a stalk cut across, waxed by feet
  stalk: { kind: "stalk", col: (k, d) => tone(blend(k.under, rgb("#a07048"), 0.66), 0.82 + 0.16 * Math.sin(d * 14)) },
  // trodden brown, darker than the pale walls and gills round it: a floor as pale as they are left nothing to tell apart
  gillhall: { kind: "worn", col: (k, d) => tone(blend(k.under, rgb("#8f5f38"), 0.72), 0.82 + 0.1 * Math.sin(d * 7)) },
  hull: { kind: "wood", col: (k, _d, t) => tone(blend(k.col, rgb("#c8b070"), 0.5), 0.7 + 0.25 * Math.abs(Math.cos(t * 8))) },
  bud: { kind: "leaf", col: (_k, d, t) => tone(rgb("#7aa04a"), 0.75 + 0.2 * Math.abs(Math.sin(t * 9 + d))) },
  bowl: { kind: "wood", col: (k, d, t) => tone(blend(rgb("#b09868"), k.under, 0.3), 0.72 + 0.3 * Math.abs(Math.sin(t * 30 + d * 20))) },
  tent: { kind: "wood", col: (k, d, t) => tone(blend(rgb("#b09868"), k.col, 0.25), 0.72 + 0.3 * Math.abs(Math.sin(t * 30 + d * 20))) },
  open: { kind: "worn", col: (k, d) => tone(blend(k.col, rgb("#8a6a4a"), 0.6), 0.85 + 0.1 * Math.sin(d * 5)) },
  terrace: { kind: "worn", col: (k) => k.col },
  clear: { kind: "amber", col: (_k, d, t) => blend(rgb("#0c2c36"), rgb("#1e5a5a"), 0.4 + 0.3 * Math.sin(d * 3 + t * 2)) },
  // a great hall's floor is trodden earth, calm, with paths worn paler between the rows
  hall: { kind: "skin", col: (k, d) => tone(blend(k.col, rgb("#7a5a3c"), 0.72), 0.86 + 0.04 * Math.sin(d * 2.3)) },
};
const outerAt = (room: Room, t: number) => {
  const u = ((((t / TAU) * N) % N) + N) % N;
  const i = Math.floor(u);
  return mix(room.outer[i], room.outer[(i + 1) % N], u - i);
};

/** The wall from `y0` to `y1`, in narrow strips, with the holes left open. */
const wall = (g: Grow, room: Room, k: Look, holes: Hole[], y0: number, y1: number, kindKey: string, out = 0) => {
  const S = WALL[kindKey] ?? WALL.hall;
  const NW = 144;
  for (let i = 0; i < NW; i++) {
    const [ta, tb] = [(i / NW) * TAU, ((i + 1) / NW) * TAU];
    const tm = (ta + tb) / 2;
    let parts: [number, number][] = [[y0, y1]];
    for (const h of holes) {
      const off = gap(tm, h.t);
      if (off >= h.half) continue;
      // a knothole is round, a door an arch: the hole is as tall at this strip as its outline is there
      const k = Math.sqrt(Math.max(0, 1 - (off / h.half) ** 2));
      const door = h.y0 < room.y + 0.05;
      const mid = (h.y0 + h.y1) / 2;
      const y0 = door ? h.y0 : mid - (mid - h.y0) * k;
      const y1 = door ? h.y0 + (h.y1 - h.y0) * k ** 0.55 : mid + (h.y1 - mid) * k;
      parts = parts.flatMap(([a, b]): [number, number][] => (y1 <= a || y0 >= b ? [[a, b]] : [...(y0 > a ? [[a, y0] as [number, number]] : []), ...(y1 < b ? [[y1, b] as [number, number]] : [])]));
    }
    for (const [a, b] of parts) {
      if (b - a < 0.02) continue;
      const nv = Math.max(1, Math.ceil((b - a) / 0.45));
      g.sheet(1, nv, (u, v) => {
        const t = mix(ta, tb, u);
        const y = mix(a, b, v);
        const r = (wallAt(room, t) + out) * lean(room, (y - room.y) / room.h);
        return [room.mx + Math.sin(t) * r, y, room.mz + Math.cos(t) * r];
      }, { kind: S.kind, flip: true, col: (u, v) => S.col(k, (ta + (tb - ta) * u) / TAU, mix(a, b, v) - room.y) });
    }
  }
  // a lip round each window, and a sill: knotholes have lips inside as well
  for (const h of holes) {
    if (h.y0 < room.y + 0.05) continue;
    const ring = Array.from({ length: 13 }, (_, j): V3 => {
      const a = (j / 12) * TAU;
      const t = h.t + Math.cos(a) * h.half;
      const y = (h.y0 + h.y1) / 2 + Math.sin(a) * (h.y1 - h.y0) / 2;
      const r = (wallAt(room, t) + out - 0.03) * lean(room, (y - room.y) / room.h);
      return [room.mx + Math.sin(t) * r, y, room.mz + Math.cos(t) * r];
    });
    g.tube(ring, 0.04, 4, { kind: "wood", col: tone(S.col(k, h.t / TAU, h.y0 - room.y), 0.75) });
  }
};
interface Cut { x: number; z: number; r: number }
/** A floor: rings from the core (or the middle) out under the wall, with the holes the ways up come through. */
const floor = (g: Grow, room: Room, k: Look, cuts: Cut[], arcs: { t0: number; t1: number; d: number }[], y: number, under: boolean, kindKey: string, over = 0.35) => {
  const S = FLOOR[kindKey] ?? FLOOR.hall;
  /** how far the floor goes at a turn: under the wall, or out to the bark where the wall is thick */
  const edge = (t: number) => (room.outer.length ? outerAt(room, t) - 0.12 : wallAt(room, t) + over);
  const Rm = Math.max(...room.R, ...room.outer) + over;
  const inner = room.core;
  const rings = Math.max(2, Math.ceil((Rm - inner) / 0.32));
  for (let j = 0; j < rings; j++) {
    const [f0, f1] = [j / rings, (j + 1) / rings];
    let run: number[] = [];
    const flush = () => {
      if (run.length) {
        const [a, b] = [run[0], run[run.length - 1] + 1];
        g.sheet(b - a, 1, (u, v) => {
          const t = mix((a / N) * TAU, (b / N) * TAU, u);
          const R = edge(t);
          const d = mix(inner, R, mix(f0, f1, v));
          return [room.mx + Math.sin(t) * d, y, room.mz + Math.cos(t) * d];
        }, { kind: S.kind, flip: !under, col: (u, v, p) => {
          const c = S.col(k, mix(f0, f1, v) * Rm, mix(a, b, u) / N * TAU);
          // inside the thickness of the wall: the cut heartwood, darker
          return room.outer.length && Math.hypot(p[0] - room.mx, p[2] - room.mz) > wallAt(room, Math.atan2(p[0] - room.mx, p[2] - room.mz)) + 0.05 ? tone(c, 0.55) : c;
        } });
      }
      run = [];
    };
    for (let i = 0; i < N; i++) {
      const t = ((i + 0.5) / N) * TAU;
      const d = mix(inner, edge(t), (f0 + f1) / 2);
      const [x, z] = at(room, t, d);
      const hole = cuts.some((c) => Math.hypot(c.x - x, c.z - z) < c.r) || arcs.some((a) => gap(t, (a.t0 + a.t1) / 2) < Math.abs(a.t1 - a.t0) / 2 && d > a.d);
      if (hole) flush();
      else run.push(i);
    }
    flush();
  }
};

/** A ceiling: the dome that closes the top floor, by what grew. */
const dome = (g: Grow, room: Room, k: Look, y: number, rise: number, kindKey: string) => {
  const S = WALL[kindKey] ?? WALL.hall;
  g.sheet(N, 5, (u, v) => {
    const t = u * TAU;
    const r = wallAt(room, t) * lean(room, 1) * Math.cos(v * 1.45);
    return [room.mx + Math.sin(t) * r, y + Math.sin(v * 1.45) * rise, room.mz + Math.cos(t) * r];
  }, { kind: S.kind, round: true, col: (u, v) => tone(S.col(k, u, v * 3), 0.85) });
};

const stairOf = (g: Grow, s: Stair, a: Room, b: Room, k: Look) => {
  const dy = b.y - a.y;
  const steps = Math.max(4, Math.round(dy / 0.17));
  if (s.kind === "wall") {
    // thick shelves grown out of the living wood of the wall, thickest where they grow from it, a rail on the open side
    const wood = tone(blend(rgb("#9c6a40"), rgb("#4a2c1a"), k.age), 0.9);
    for (const st of wallSteps(s, a, b)) {
      const prof = (v: number): [number, number] => {
        const q = v * 3;
        if (q < 1) return [mix(-0.06, STEP.out, q), 0];
        if (q < 2) return [STEP.out, -0.08 * (q - 1)];
        return [mix(STEP.out, -0.06, (q - 2) ** 0.7), -0.08 - (STEP.under - 0.08) * (q - 2) ** 1.5];
      };
      g.sheet(6, 9, (u, v) => {
        const tt = st.t + (u - 0.5) * 2 * (st.half / st.R);
        const [d, h] = prof(v);
        const R = wallAt(a, tt);
        return [a.mx + Math.sin(tt) * (R - d), st.y + h, a.mz + Math.cos(tt) * (R - d)];
      }, { kind: "wood", both: true, col: (u, v) => (v < 0.33 ? tone(blend(wood, rgb("#c8a070"), 0.35), 0.95 + 0.08 * Math.sin(u * 6)) : tone(wood, 0.75)) });
    }
    const rail = Array.from({ length: 13 }, (_, i): V3 => {
      const t = mix(s.t0, s.t1, i / 12);
      const [x, z] = at(a, t, wallAt(a, t) - 0.6);
      return [x, a.y + (i / 12) * dy + 0.55, z];
    });
    g.tube(curve(rail, 0.4), 0.025, 4, { kind: "wood", col: rgb("#a58d5e") });
    for (let i = 0; i <= 12; i += 2) g.tube([[rail[i][0], rail[i][1] - 0.55, rail[i][2]], rail[i]], 0.018, 3, { kind: "wood", col: rgb("#a58d5e") });
    return;
  }
  if (s.kind === "column") {
    // the stalk goes on up inside: a round living column, swelling a little at its foot, with pegs grown out of it
    // winding up round it to the hatch above
    const top = floorAt(b, s.x, s.z) + 0.05;
    const open = dice(k.seed) * TAU;
    const rc = s.r * 0.62;
    g.tube([[s.x, a.y - 0.02, s.z], [s.x, mix(a.y, top, 0.5), s.z], [s.x, top, s.z]], (t) => rc * (1 + 0.35 * (1 - t) ** 4), 12, { kind: "stalk", col: tone(blend(k.under, rgb("#e0d0b0"), 0.5), 0.85) });
    for (let i = 0; i < steps; i++) {
      const y = a.y + ((i + 0.6) / steps) * dy;
      const t = open + i * 1.1;
      g.tube([[s.x + Math.sin(t) * rc * 0.9, y - 0.03, s.z + Math.cos(t) * rc * 0.9], [s.x + Math.sin(t) * (s.r + 0.12), y, s.z + Math.cos(t) * (s.r + 0.12)]], (u) => 0.045 * (1 - u * 0.4), 6, { kind: "wood", col: rgb("#8a6a40") });
    }
    return;
  }
  if (s.kind === "rope" || s.kind === "ladder") {
    const t = dice(k.seed + a.i) * TAU;
    const foot: V3 = [s.x + Math.sin(t) * s.r * 0.6, a.y, s.z + Math.cos(t) * s.r * 0.6];
    const top: V3 = [s.x - Math.sin(t) * s.r * 0.5, b.y + 0.02, s.z - Math.cos(t) * s.r * 0.5];
    if (s.kind === "rope") {
      // a silk rope with loops for feet, from the edge of the hole above
      const pts = Array.from({ length: 9 }, (_, i): V3 => [mix(top[0], foot[0], i / 8 * 0.3), mix(top[1], a.y + 0.08, i / 8), mix(top[2], foot[2], i / 8 * 0.3)]);
      g.tube(pts, 0.022, 4, { kind: "silk", col: tone(k.col, 0.9), sway: (_, v) => v * 0.05 });
      for (let i = 1; i < 8; i++) g.spun([pts[i][0], pts[i][1] - 0.02, pts[i][2]], (v) => [0.05 + 0.02 * Math.sin(v * 3), v * 0.04], 6, 2, { kind: "silk", col: tone(k.under, 0.9) });
    } else {
      // two bent canes and rungs lashed with reed
      const side: V3 = [Math.cos(t) * 0.18, 0, -Math.sin(t) * 0.18];
      for (const sg of [-1, 1]) g.tube(curve([[foot[0] + side[0] * sg, foot[1], foot[2] + side[2] * sg], [mix(foot[0], top[0], 0.5) + side[0] * sg * 1.1, mix(foot[1], top[1], 0.5), mix(foot[2], top[2], 0.5) + side[2] * sg * 1.1], [top[0] + side[0] * sg, top[1] + 0.25, top[2] + side[2] * sg]], 0.2), 0.028, 4, { kind: "wood", col: rgb("#b8a060") });
      for (let i = 1; i < steps / 1.6; i++) {
        const f = i / (steps / 1.6);
        const c: V3 = [mix(foot[0], top[0], f), mix(foot[1], top[1], f), mix(foot[2], top[2], f)];
        g.tube([[c[0] - side[0], c[1], c[2] - side[2]], [c[0] + side[0], c[1], c[2] + side[2]]], 0.02, 3, { kind: "wood", col: rgb("#a89050") });
      }
    }
    return;
  }
  // A living newel with thick shelves grown out of it, wound up round it: each step is wood of the stem, thickest
  // where it grows from it and tapering to a lip, the steps close enough that they read as one stair. A rope of twisted
  // vine on posts runs along the open edge.
  const rn = clamp(s.r * 0.3, 0.1, 0.19);
  const wood = blend(rgb("#7a5234"), k.col, 0.12);
  const tread = tone(blend(wood, rgb("#c8a070"), 0.45), 1);
  g.tube([[s.x, a.y - 0.02, s.z], [s.x, mix(a.y, b.y, 0.5), s.z], [s.x, b.y - 0.02, s.z]], (u) => rn * (1 + 0.5 * (1 - u) ** 6) + 0.012 * Math.sin(u * 23), 8, { kind: "bark", col: wood });
  // roots at its foot, into the floor
  for (let j = 0; j < 5; j++) {
    const t = dice(k.seed + j * 5.1) * TAU;
    g.tube(curve([[s.x + Math.sin(t) * rn * 0.8, a.y + 0.22, s.z + Math.cos(t) * rn * 0.8], [s.x + Math.sin(t) * (rn + 0.16), a.y + 0.04, s.z + Math.cos(t) * (rn + 0.16)], [s.x + Math.sin(t) * (rn + 0.34), a.y, s.z + Math.cos(t) * (rn + 0.34)]], 0.3), (u) => 0.05 * (1 - u * 0.7), 4, { kind: "bark", col: wood }, { flatTop: () => 0.01 });
  }
  const t00 = dice(k.seed + a.i) * TAU;
  const turn = TAU * 1.1;
  const per = turn / steps;
  const P = (t: number, d: number, y: number): V3 => [s.x + Math.sin(t) * d, y, s.z + Math.cos(t) * d];
  // the outline of a step across: from the stem at its top, out to the lip, down the lip, and back under it into the stem
  const prof = (v: number, y: number): [number, number] => {
    const q = v * 4;
    if (q < 1) return [mix(rn - 0.01, s.r, q), y];
    if (q < 2) return [s.r + 0.015 * Math.sin((q - 1) * Math.PI), y - 0.075 * (q - 1)];
    if (q < 3) return [mix(s.r, rn + 0.06, (q - 2) ** 0.8), y - 0.075 - 0.24 * (q - 2) ** 1.6];
    return [mix(rn + 0.06, rn - 0.01, q - 3), y - 0.315 - 0.03 * (q - 3)];
  };
  for (let i = 0; i < steps; i++) {
    const t = t00 + (i + 0.5) * per;
    const y = a.y + ((i + 1) / steps) * dy;
    const w = per * 0.56;
    g.sheet(6, 12, (u, v) => {
      const [d, h] = prof(v, y);
      return P(t + (u - 0.5) * 2 * w, d, h);
    }, { kind: "wood", both: true, col: (u, v) => (v < 0.25 ? tone(tread, 0.92 + 0.1 * Math.sin(u * 5 + i)) : tone(wood, v < 0.5 ? 0.85 : 0.7)) });
    // its two sides, closed
    for (const e of [-1, 1])
      g.sheet(12, 1, (u, v) => {
        const [d, h] = prof(u, y);
        const [cd, ch] = [mix(rn, s.r, 0.4), y - 0.12];
        return P(t + e * w, mix(cd, d, v), mix(ch, h, v));
      }, { kind: "wood", both: true, col: tone(wood, 0.78) });
  }
  // the rail along the open edge
  const rail = Array.from({ length: steps + 1 }, (_, i): V3 => P(t00 + i * per, s.r - 0.04, a.y + (i / steps) * dy + 0.78));
  g.tube(curve(rail, 0.35), 0.022, 4, { kind: "wood", col: rgb("#8a7048") });
  for (let i = 2; i <= steps; i += 3) g.tube([P(t00 + (i - 0.5) * per, s.r - 0.04, a.y + (i / steps) * dy), P(t00 + (i - 0.5) * per, s.r - 0.04, a.y + (i / steps) * dy + 0.8)], 0.016, 3, { kind: "wood", col: rgb("#8a7048") });
};

/** The gills of a cap, seen from the hall: one skin in pleats from the stalk to the rim, its lower edges glowing by night. */
const gills = (g: Grow, room: Room, k: Look, y: number) => {
  const many = clamp(Math.round(Math.max(...room.R) * 7), 24, 96);
  g.sheet(N, 2, (u, v) => {
    const t = u * TAU;
    const r = wallAt(room, t) * 1.04 * v;
    return [room.mx + Math.sin(t) * r, y + 0.25 - v * 0.15, room.mz + Math.cos(t) * r];
  }, { kind: "cap", round: true, col: tone(k.under, 0.7) });
  // (Blade by blade they ended in a row of loose teeth where an open home is cut through; a pleated skin ends in one line.)
  const down = (t: number, d: number, up: number) => {
    const R = wallAt(room, t) * 1.02;
    const deep = 0.12 + 0.3 * Math.sin((d / R) * Math.PI * 0.9) ** 0.7;
    return y + 0.2 - deep * (up ? 0.66 : 1);
  };
  g.sheet(many * 2, 6, (u, v) => {
    const t = u * TAU;
    const d = mix(0.3, wallAt(room, t) * 1.02, v);
    return [room.mx + Math.sin(t) * d, down(t, d, Math.round(u * many * 2) % 2), room.mz + Math.cos(t) * d];
  }, { kind: "gill", both: true, round: true, col: (u, v) => tone(blend(k.under, k.col, 0.15), (Math.round(u * many * 2) % 2 ? 0.6 : 0.98) + 0.06 * Math.sin(v * 9)) });
  for (let i = 0; i < many; i += 2) {
    const t = (i / many) * TAU;
    const R = wallAt(room, t) * 1.02;
    g.tube(Array.from({ length: 6 }, (_, j): V3 => { const d = mix(0.5, R * 0.98, j / 5); return [room.mx + Math.sin(t) * d, down(t, d, 0) + 0.01, room.mz + Math.cos(t) * d]; }), 0.012, 3, { kind: "glow", col: blend(rgb("#ffb090"), k.col, 0.25), far: [0, 0] });
  }
};
/** The hall's wall under a cap: a low sill and ribs, with the panes between them open on the city. */
const ribs = (g: Grow, room: Room, k: Look, holes: Hole[]) => {
  wall(g, room, k, holes.filter((h) => h.y0 < room.y + 0.1), room.y, room.y + 0.45, "gillhall");
  const many = 12 + (k.seed % 5);
  for (let i = 0; i < many; i++) {
    const t = (i / many) * TAU + 0.13;
    if (holes.some((h) => h.y0 < room.y + 0.1 && gap(t, h.t) < h.half + 0.05)) continue;
    const R = wallAt(room, t);
    g.tube(curve([[room.mx + Math.sin(t) * R, room.y + 0.4, room.mz + Math.cos(t) * R], [room.mx + Math.sin(t) * (R + 0.05), room.y + room.h * 0.6, room.mz + Math.cos(t) * (R + 0.05)], [room.mx + Math.sin(t) * R * 0.98, room.y + room.h, room.mz + Math.cos(t) * R * 0.98]], 0.3), 0.07, 5, { kind: "stalk", col: tone(k.under, 0.8) });
  }
  // a rail of twine at the sill
  g.tube(Array.from({ length: N + 1 }, (_, i): V3 => { const t = (i / N) * TAU; const R = wallAt(room, t) - 0.05; return [room.mx + Math.sin(t) * R, room.y + 0.48, room.mz + Math.cos(t) * R]; }), 0.03, 4, { kind: "wood", col: rgb("#a58d5e") });
};
/** Rings of the years in a shaft's wall: low ridges all round, broken at the holes. */
const yearRings = (g: Grow, room: Room, k: Look, holes: Hole[]) => {
  const col = tone(blend(rgb("#7a4c2c"), rgb("#2e1a0e"), k.age), 0.9);
  for (let y = room.y + 0.55; y < room.y + room.h - 0.1; y += 0.62) {
    let run: V3[] = [];
    for (let i = 0; i <= 64; i++) {
      const t = (i / 64) * TAU;
      const blocked = holes.some((h) => gap(t, h.t) < h.half + 0.04 && y > h.y0 - 0.05 && y < h.y1 + 0.05);
      if (blocked) {
        if (run.length > 1) g.tube(run, 0.035, 3, { kind: "bark", col, far: [0, 0] });
        run = [];
        continue;
      }
      const R = wallAt(room, t) - 0.02;
      run.push([room.mx + Math.sin(t) * R, y, room.mz + Math.cos(t) * R]);
    }
    if (run.length > 1) g.tube(run, 0.035, 3, { kind: "bark", col, far: [0, 0] });
  }
};

/** A Reed floor is clear as water: panes of insect wing in a frame of ribs, and under them the dark water and its fish. */
const clearFloor = (g: Grow, s: Grow, room: Room, k: Look, cuts: Cut[]) => {
  floor(g, room, k, cuts, [], room.y - 0.01, false, "clear", 0.12);
  const rib = tone(blend(k.col, rgb("#c8b070"), 0.5), 0.7);
  for (let i = 0; i < 7; i++) {
    const t = (i / 7) * Math.PI;
    const R1 = wallAt(room, t);
    const R2 = wallAt(room, t + Math.PI);
    g.tube([[room.mx + Math.sin(t) * R1, room.y + 0.02, room.mz + Math.cos(t) * R1], [room.mx - Math.sin(t) * R2, room.y + 0.02, room.mz - Math.cos(t) * R2]], 0.05, 4, { kind: "wood", col: rib }, { flatTop: () => 0.02 });
  }
  g.tube(Array.from({ length: N + 1 }, (_, i): V3 => { const t = (i / N) * TAU; const R = wallAt(room, t) - 0.08; return [room.mx + Math.sin(t) * R, room.y + 0.02, room.mz + Math.cos(t) * R]; }), 0.09, 4, { kind: "wood", col: rib }, { flatTop: () => 0.03 });
  // fish under the glass, and weed
  for (let i = 0; i < 7; i++) {
    const t = dice(k.seed + i * 3.3) * TAU;
    const d = dice(k.seed + i * 1.7) * Math.min(...room.R) * 0.7;
    const [x, z] = at(room, t, d);
    const a = t + 1.2 + dice(i) * 2;
    s.sheet(6, 2, (u, v) => {
      const L = 0.18 + dice(k.seed + i) * 0.12;
      const f = (u - 0.5) * 2 * L;
      const w = L * 0.35 * Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 2)) * (v - 0.5) * 2;
      return [x + Math.sin(a) * f + Math.cos(a) * w, room.y - 0.004, z + Math.cos(a) * f - Math.sin(a) * w];
    }, { kind: "skin", both: true, col: i % 3 ? rgb("#c8743a") : rgb("#d8c860") });
  }
};
/** The light inside a building: its own lamps, and the city's that reach into it. The walls and things carry it in
 *  their points, and the people are lit by the same (`lightAt`). */
export const lampsOf = (inside: Inside, world: Lamps | null) => {
  const lamps = new Lamps();
  for (const r of inside.rooms) {
    // indoor light is soft: many small lamps rather than a few that burn; and a room is as warmly lit with one jar of
    // beetles as with a ring of glowing gills: the lamps of a room share about the same light (a pod's one jar is
    // brighter, a gill hall's many dimmer), so no room is dark at night and none washed out
    const sum = r.lights.reduce((a, l) => a + l.power, 0);
    // (pale silk, petal and stalk walls throw back much more of it than dark hulls of seed-wood)
    const pale = r.kind === "tent" || r.kind === "bud" || r.kind === "bowl" || r.kind === "stalk" ? 0.45 : r.kind === "gillhall" ? 0.6 : r.kind === "hull" ? 1.8 : 1;
    const share = 0.4 * pale * clamp(3 / Math.max(0.1, sum), 0.5, 1.6);
    // Beetles and gills keep their own hours: they glow as soon as it is dark. Glim in the wall waits for the Kindling.
    for (const l of r.lights) lamps.put({ p: l.p, r: l.r * 1.25, col: l.col, power: l.power * share, when: l.by === "glim" ? wakesAt(r.y) : 0.005, by: inside.id, means: l.by === "glim" ? "glim" : "company" });
  }
  if (world) for (const l of world.all) if (Math.hypot(l.p[0] - inside.round.x, l.p[2] - inside.round.z) < inside.round.R + l.r && l.p[1] > inside.round.foot - l.r && l.p[1] < inside.round.top + l.r) lamps.put(l);
  return lamps;
};
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/**
 * The lamp light on a person standing at a point, by the same sums as the skin gives a wall there (mesh.ts Lamps.at,
 * skin.ts: each lamp lit once the Kindling has reached its hour), so that a person is as bright as the floor beside
 * them; and a bounce from the lit room all round, so that nobody far from a lamp is drawn as a black shape.
 */
export const lightAt = (lamps: Lamps, x: number, y: number, z: number, kindle: number, glowing: number, night: number): [number, number, number] => {
  const out: [number, number, number] = [0, 0, 0];
  let most = 0;
  for (const l of lamps.all) {
    const d = Math.hypot(l.p[0] - x, l.p[1] - y, l.p[2] - z);
    if (d > l.r) continue;
    const lit = smooth(l.when - 0.004, l.when + 0.02, kindle) * glowing;
    if (lit <= 0) continue;
    const f = 1 - d / l.r;
    const k = l.power * f * f * 0.75 * lit * 3.15;
    for (let c = 0; c < 3; c++) out[c] += l.col[c] * k;
    most = Math.max(most, lit);
  }
  // what the walls throw back: warm where the lamps burn, the dusk's blue where they don't yet
  // (by day the light that comes in at the windows and off the floor, which the sky alone gives a body too little of)
  const bounce = night * (most > 0 ? 0.5 : 0.4) + (1 - night) * 0.45;
  const tint = most > 0 || night < 0.5 ? [1, 0.86, 0.7] : [0.72, 0.8, 1];
  for (let c = 0; c < 3; c++) out[c] += bounce * tint[c];
  return out;
};
/** What hangs on a wall and goes with it where the wall is cut away: hangings, shelves, nets, glim, racks. */
const ON_WALL = new Set(["hanging", "shelf", "nets", "scrolls", "cords", "awning", "glimrun", "rack", "drawers", "masks", "doorgrew", "saplings"]);
export interface FloorMesh {
  room: Room;
  group: THREE.Group;
  /** what sways with a nest, and from where */
  pivot: V3 | null;
}
/** Everything inside one building, a group per floor. Light by the hour is in the points. */
export const drawInside = (inside: Inside, look: Omit<Look, "seed">, world: Lamps | null): FloorMesh[] => {
  const { wall: wallMat, stuff: stuffMat } = roomMats();
  const out: FloorMesh[] = [];
  const lamps = lampsOf(inside, world);
  // the hat over a cap home's hall: lit from outside, as it is while the home is shut
  const home = HOME[inside.id];
  const great = GREAT_CAPS.find((c) => c.id === inside.id);
  const hats = home ? homeHats(home) : great ? [greatHat(great)] : [];
  const outer = lampsOf({ ...inside, rooms: [] }, world);
  const cover = (g: Grow, hall?: Room) => {
    for (const [i, [h, size]] of hats.entries()) cutHat(g, h, size, i || !hall ? undefined : { r: (t) => wallAt(hall, t), ceil: hall.y + hall.h + 0.2 });
  };
  for (const r of inside.rooms) {
    const k: Look = { ...look, seed: Math.abs((inside.shape.p[0] * 13 + inside.shape.p[2] * 7 + r.i * 7) | 0) };
    const g = new Grow();
    const s = new Grow();
    const alone = new Grow();
    /** what is there only while all floors are open together */
    const together = new Grow();
    g.apart = s.apart = alone.apart = together.apart = `${inside.id}/${r.i}`;
    const holes = holesOf(r);
    // the ways up that arrive in this floor make holes in it
    const cuts: Cut[] = [];
    const arcs: { t0: number; t1: number; d: number }[] = [];
    for (const st of inside.stairs.filter((x) => x.to === r.i)) {
      if (st.kind === "wall") arcs.push({ t0: st.t1 - 0.75, t1: st.t1 + 0.05, d: Math.min(...r.R) - 0.8 });
      else cuts.push({ x: st.x, z: st.z, r: st.r + 0.06 });
    }
    // under a hole a way up comes through, while this floor is shown alone: the dark of the floor below, not what grew
    for (const c of cuts) alone.spun([c.x, r.y - 0.22, c.z], (v) => [c.r * 1.05 * (1 - v), 0], 16, 2, { kind: "worn", col: tone(rgb("#5a3a22"), 0.6) });
    // the lip round a hole a way up comes through: a ring of grown wood, so the hole reads as a hatch, not a break
    for (const c of cuts)
      g.tube(Array.from({ length: 17 }, (_, j): V3 => [c.x + Math.sin((j / 16) * TAU) * c.r, r.y + 0.02, c.z + Math.cos((j / 16) * TAU) * c.r]), 0.045, 4, { kind: "wood", col: rgb("#8a6a40") }, { flatTop: () => 0.03 });
    const fk = r.kind === "gillhall" ? "gillhall" : r.kind;
    if (r.kind === "hull" && r.i === 0) clearFloor(g, s, r, k, cuts);
    else if (r.kind !== "terrace" && r.kind !== "open") floor(g, r, k, cuts, arcs, r.y, false, fk, r.kind === "shaft" || r.kind === "burl" ? 0.5 : 0.12);
    if (r.kind === "open") floor(g, r, k, cuts, arcs, r.y, false, "open", 0.05);
    // the underside, for whoever looks up from below
    if (r.i > 0 && r.kind !== "terrace") floor(g, r, k, cuts, arcs, r.y - 0.14, true, fk, 0.1);
    const next = inside.rooms[r.i + 1];
    const roofed = next && next.kind !== "terrace" && next.y < r.y + r.h + 0.6;
    switch (r.kind) {
      case "shaft":
        wall(g, r, k, holes, r.y, r.y + r.h, "shaft");
        yearRings(g, r, k, holes);
        if (r.outer.length) {
          // the wall is as thick as the trunk: its cut top, dark heartwood with the rings of the years, out to the bark
          const dark = blend(rgb("#5a3620"), rgb("#2a160c"), k.age);
          g.sheet(N, 3, (u, v) => {
            const t = u * TAU;
            const d = mix(wallAt(r, t) + 0.01, outerAt(r, t) - 0.12, v);
            return [r.mx + Math.sin(t) * d, r.y + 0.03, r.mz + Math.cos(t) * d];
          }, { kind: "bark", round: true, flip: true, col: (_u, v) => tone(dark, 0.8 + 0.25 * Math.abs(Math.sin(v * 17))) });
        }
        if (r.core > 0) {
          // the gallery's edge over the open core: a woven rail
          for (const y of [0.55, 0.3]) g.tube(Array.from({ length: N + 1 }, (_, i): V3 => { const t = (i / N) * TAU; return [r.mx + Math.sin(t) * (r.core - 0.05), r.y + y, r.mz + Math.cos(t) * (r.core - 0.05)]; }), 0.03, 4, { kind: "wood", col: rgb("#a58d5e") });
          for (let i = 0; i < 16; i++) { const t = (i / 16) * TAU; const [x, z] = at(r, t, r.core - 0.05); g.tube([[x, r.y, z], [x, r.y + 0.58, z]], 0.025, 3, { kind: "wood", col: rgb("#8a7048") }); }
          // the core's rim: the cut face of the gallery floor
          g.sheet(N, 1, (u, v) => { const t = u * TAU; return [r.mx + Math.sin(t) * r.core, r.y - v * 0.14, r.mz + Math.cos(t) * r.core]; }, { kind: "worn", round: true, col: tone(rgb("#6a4228"), 0.9) });
        }
        if (!roofed) dome(g, r, k, r.y + r.h, 0.9, "shaft");
        break;
      case "burl":
        wall(g, r, k, holes, r.y, r.y + r.h, "burl");
        if (r.core > 0) g.sheet(N, 1, (u, v) => { const t = u * TAU; return [r.mx + Math.sin(t) * r.core, r.y - v * 0.14, r.mz + Math.cos(t) * r.core]; }, { kind: "worn", round: true, col: rgb("#5a3820") });
        if (!roofed) dome(g, r, k, r.y + r.h, 1.1, "burl");
        break;
      case "stalk":
        wall(g, r, k, holes, r.y, r.y + r.h, "stalk");
        break;
      case "gillhall":
        ribs(g, r, k, holes);
        // (with all floors open the hat itself is drawn over the hall, gills and all: see its terrace; a great cap's
        // top is the city's, and its hat goes with its hall)
        if (!next) cover(together, r);
        gills(hats.length ? alone : g, r, k, r.y + r.h);
        break;
      case "hull":
        wall(g, r, k, holes, r.y, r.y + r.h, "hull");
        // ribs across the hull, like the inside of a boat that was a seed
        for (let i = 0; i < 9; i++) {
          const t = (i / 9) * TAU + 0.35;
          g.tube(Array.from({ length: 6 }, (_, j): V3 => { const v = j / 5; const R = (wallAt(r, t) - 0.04) * lean(r, v); return [r.mx + Math.sin(t) * R, r.y + v * r.h, r.mz + Math.cos(t) * R]; }), 0.05, 4, { kind: "wood", col: tone(look.col, 0.55) });
        }
        if (!roofed) dome(g, r, k, r.y + r.h, 0.7, "hull");
        break;
      case "bud":
        wall(g, r, k, holes, r.y, r.y + r.h, "bud");
        if (!roofed) dome(g, r, k, r.y + r.h, 0.9, "bud");
        break;
      case "bowl":
        wall(g, r, k, holes, r.y, r.y + r.h * 0.75, "bowl");
        wall(g, r, k, holes, r.y + r.h * 0.75, r.y + r.h, "tent");
        if (!roofed) dome(g, r, k, r.y + r.h, 1.4, "tent");
        break;
      case "tent":
        wall(g, r, k, holes, r.y, r.y + r.h, "tent");
        if (!roofed) dome(g, r, k, r.y + r.h, 1.6, "tent");
        break;
      case "hall":
        wall(g, r, k, holes, r.y, r.y + r.h, "hall");
        if (!roofed) dome(g, r, k, r.y + r.h, Math.min(3, Math.max(...r.R) * 0.3), "hall");
        break;
      case "terrace":
        // The top of the hat, cut through as the hall under it is. Its outside is away while all floors are open, and
        // those who sit up there sat on nothing, with their stools and baskets in the air.
        cover(together, inside.rooms[r.i - 1]);
        break;
      case "open":
        break;
    }
    // a newel stands free in the room like its things, and is cut as they are (the wall's cut would eat its middle);
    // a column against the wall of a stalk, a rope or a ladder go with the wall
    for (const st of inside.stairs.filter((x) => x.from === r.i)) stairOf(st.kind === "post" || st.kind === "column" ? s : g, st, r, inside.rooms[st.to], k);
    // A trodden way: one soft band between the rows, palest where most feet go and fading into the floor at its sides,
    // wandering a little; it parts round whatever stands in it.
    for (const [pi, [x1, z1, x2, z2, w]] of r.paths.entries()) {
      const L = Math.hypot(x2 - x1, z2 - z1);
      const [ax, az] = [(x2 - x1) / L, (z2 - z1) / L];
      const n = Math.ceil(L / 0.3);
      const S = FLOOR[fk] ?? FLOOR.hall;
      const mid = (f: number) => Math.sin(f * 7 + pi * 1.3) * w * 0.12 + Math.sin(f * 17 + pi) * w * 0.05;
      const wide = (f: number) => w * (0.5 + 0.08 * Math.sin(f * 11 + pi * 2.1));
      const inside = (f: number) => {
        const [cx, cz] = [x1 + (x2 - x1) * f, z1 + (z2 - z1) * f];
        const { d, t } = polarOf(r, cx, cz);
        return wallAt(r, t) - d > w * 0.5 + 0.2 && (r.core <= 0 || d - r.core > w * 0.5 + 0.1);
      };
      let run: number[] = [];
      const lay = () => {
        if (run.length > 1) {
          const [f0, f1] = [run[0] / n, run[run.length - 1] / n];
          g.sheet(run.length - 1, 6, (u, v) => {
            const f = f0 + (f1 - f0) * u;
            const off = mid(f) + (v - 0.5) * 2 * wide(f);
            return [x1 + (x2 - x1) * f - az * off, r.y + 0.006, z1 + (z2 - z1) * f + ax * off];
          }, {
            kind: S.kind, nor: [0, 1, 0], flip: true,
            col: (_u, v, q) => {
              const base = S.col(k, Math.hypot(q[0] - r.mx, q[2] - r.mz), Math.atan2(q[0] - r.mx, q[2] - r.mz));
              const worn = (1 - Math.abs(v - 0.5) * 2) ** 1.6;
              return blend(base, tone(blend(base, rgb("#d8c4a0"), 0.55), 1.02), worn * 0.7);
            },
          });
        }
        run = [];
      };
      for (let i = 0; i <= n; i++) {
        const f = i / n;
        const [cx, cz] = [x1 + (x2 - x1) * f - az * mid(f), z1 + (z2 - z1) * f + ax * mid(f)];
        const blocked = !inside(f) || r.things.some((o) => o.r > 0 && Math.hypot(o.x - cx, o.z - cz) < o.r + wide(f) * 0.4);
        if (blocked) lay();
        else run.push(i);
      }
      lay();
    }
    if (r.closed) {
      // the way into it has grown over: a wall of young bark across the hole, and a cup before it
      const st = inside.stairs.find((x) => x.to === r.i);
      if (st) {
        const below = inside.rooms[st.from];
        s.spun([st.x, r.y - 0.15, st.z], (v) => [(st.r + 0.1) * (1 - v), 0.04 * (1 - v)], 12, 3, { kind: "bark", col: rgb("#7a9a4a") });
        s.spun([st.x + 0.5, below.y, st.z], (v) => [0.06 * Math.sin(0.4 + v * 1.1), v * 0.07], 8, 2, { kind: "wood", col: rgb("#c9a070") });
      }
    }
    // what hangs on the wall (mats, shelves, nets, glim) goes with the wall: where the wall is cut away to look in, so
    // is what hung on it, and nothing hangs in the air before the cut
    // and what hangs from the ceiling: the ceiling is not drawn while a floor is open, so on the side cut away it would
    // hang from nothing
    for (const t of r.things) drawThing(ON_WALL.has(t.kind) || t.rest === "hang" ? g : s, t, k);
    // An open core: the floor below shows through it (a gallery round a shaft, a nest's loft), and under a cap the
    // stalk itself stands in the middle of its hall, so that no black hole opens in the middle of the picture.
    if (r.core > 0.2) {
      if (r.kind === "gillhall") {
        // (drawn with the things: the wall's cut would leave half a shell of it)
        s.sheet(N, 3, (u, v) => { const t = u * TAU; return [r.mx + Math.sin(t) * r.core, mix(r.y - 0.05, r.y + r.h + 0.3, v), r.mz + Math.cos(t) * r.core]; },
          { kind: "stalk", round: true, col: (u, v) => tone(blend(k.under, rgb("#e8dcc0"), 0.4), 0.82 + 0.12 * Math.abs(Math.sin(u * 60)) - 0.1 * v) });
        s.spun([r.mx, r.y + r.h + 0.3, r.mz], (v) => [r.core * (1 - v), 0], N, 2, { kind: "stalk", col: tone(k.under, 0.7) });
      } else {
        // (a little below this floor, not down at the floor below: what grew between would stand in front of it)
        const below = inside.rooms[r.i - 1];
        const y = r.y - 0.45;
        alone.sheet(N, 1, (u, v) => { const t = u * TAU; return [r.mx + Math.sin(t) * r.core * 1.01, mix(r.y - 0.14, y, v), r.mz + Math.cos(t) * r.core * 1.01]; },
          { kind: "worn", round: true, flip: true, col: tone(rgb("#4a2c1a"), 0.8) });
        const fk2 = below?.kind === "shaft" || !below ? "shaft" : below.kind;
        const S = FLOOR[fk2] ?? FLOOR.hall;
        // (only while this floor is shown alone: with all floors the floor below is there itself)
        alone.spun([r.mx, y, r.mz], (v) => [r.core * 1.02 * (1 - v), 0], N, 4, { kind: S.kind, col: (u, v) => tone(S.col(k, v * r.core, u * TAU), 0.7) });
      }
    }
    const group = new THREE.Group();
    for (const [grow, mat, solid] of [[g, wallMat, true], [s, stuffMat, false], [alone, wallMat, true], [together, wallMat, true]] as const)
      for (const c of grow.chunks.values()) {
        if (!c.count) continue;
        const m = new THREE.Mesh(geometryOf(c, grow === together ? outer : lamps), mat);
        m.receiveShadow = false;
        m.castShadow = false;
        m.userData.solid = solid;
        m.userData.alone = grow === alone;
        m.userData.together = grow === together;
        group.add(m);
      }
    group.visible = false;
    group.userData.room = r.i;
    out.push({ room: r, group, pivot: inside.form === "nest" || inside.form === "tent" ? inside.shape.p.slice() as V3 : null });
  }
  return out;
};
void dice;

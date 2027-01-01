/**
 * Where the Guest's loose and lived-in bones lie, in numbers: the wing bone and the lower jaw on their bearings, the
 * hollow bones on and against their rocks with their rows of windows, and the small bones stuck in the rock, at least a
 * third of each inside it. Drawing (`bones.ts`) and the checks ask these.
 */
import { add, clamp, cos, cross, dice, far, lerp3, mix, sin, sub, TAU, unit, type P3 } from "./base";
import { HOLLOWS, JAW, LOOSE, WING, type Hollow, type Loose } from "./guest";
import { near, ROCKS, type Rock } from "./plan";
import { BAKED, rocksKey } from "./bake";
import { at, crownAt, gap, home, MIDNIGHT, place, rock, type Body } from "./stone";

const crownOf = (k: Rock) => k.bodies[k.crown];
/** ropes.ts `walkable`, here because ropes.ts reads this file */
const walkable0 = (b: Body) => !b.aside && b.r > 3 && (b.crown?.slope ?? 0) < 0.8 && b.top > 10;
/** The top of a body at a point seen from above, if the point is over it. */
export const topAt = (b: Body, x: number, z: number) => {
  const q = home(b, [x, b.top, z]);
  const R = rock(b, q.a, Math.min(b.top, crownAt(b, q.a, 1)));
  if (q.r > R) return -Infinity;
  return place(b, [0, crownAt(b, q.a, q.r / R), 0])[1];
};
/** How far a point is from the rock of one tower. */
const inside = (k: Rock, p: P3) => Math.min(...k.bodies.map((b) => gap(b, p)));

// ── the wing bone and the jaw ────────────────────────────────────────
export interface Span {
  id: string;
  /** its two ends, each resting in a seat carved in a crown */
  a: P3;
  b: P3;
  r: number;
  rocks: [string, string];
  /** its two ends are the bone's own knobs, rounded */
  ends: "knob";
  /** how far over the axis people walk at its two ends */
  walk: [number, number];
}
/**
 * `walk`: how far over the bone's axis people walk at each end (the boards or planks). The ends lie in seats carved in
 * the crowns, deep enough that the walking surface meets the crown 0.45 over it: one steps off the terrace onto the
 * bone. (Before, 27 Dec: the axis lay r × 0.55 over the crown and the boards 5 to 6 over it, with no way up; audit A3.)
 */
const span = (id: string, why: string, r: number, walk: [number, number]): Span => {
  const [ka, kb] = ROCKS.filter((k) => k.why === why);
  const [ca, cb] = [crownOf(ka), crownOf(kb)];
  // Each end lies a little in from the rim of its crown, towards the other.
  const end = (c: Body, o: Body, up: number): P3 => {
    const w = Math.atan2(o.x - c.x, o.z - c.z);
    const R = rock(c, w, c.top - 0.5) * 0.72;
    const p: P3 = [c.x + sin(w) * R, 0, c.z + cos(w) * R];
    p[1] = topAt(c, p[0], p[2]) + WALK_OVER - up;
    return p;
  };
  return { id, a: end(ca, cb, walk[0]), b: end(cb, ca, walk[1]), r, rocks: [ka.id, kb.id], ends: "knob" as const, walk };
};
/** where people walk over the crown at a bone bridge's ends */
export const WALK_OVER = 0.45;
// the wing bone's boards lie r × 0.97 over its axis and are 0.25 thick (bones.ts spanBone)
export const WING_BONE = span("the wing bone", "carries the wing bone", 3.6, [3.6 * 0.97 + 0.25, 3.6 * 0.97 + 0.25]);
// the jaw's planks: on beams on the top edges of the jaw halves, deep at the hinge (JAW_HALVES, JAW_DECK)
export const JAW_BONE = span("the lower jaw", "carries the lower jaw", 3, [4.38, 1.5]);

// ── what people walk on: planks on beams on bone ─────────────────────
export interface Deck {
  /** the bones' lines along their top edges, which carry the beams */
  edges: P3[][];
  /** beams across, each resting on an edge at both ends */
  beams: [P3, P3][];
  /** planks along, each from one beam to the next, at the height of the beams' tops */
  planks: { a: P3; b: P3; wide: number }[];
  /** posts of the railing: here the teeth */
  posts: { foot: P3; top: P3 }[];
}
/**
 * The lower jaw as it lies: two deep jaw bones from the hinges on one tower to the chin on the other, high at the back
 * and low at the chin, joined there; teeth along their tops are the railing's posts; beams across rest on the two top
 * edges, and planks run from beam to beam.
 */
export const JAW_HALVES = (() => {
  const s = JAW_BONE;
  const d = unit(sub(s.b, s.a));
  const side: P3 = [-d[2], 0, d[0]];
  const n = 24;
  const half = (sd: number) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      const p = add(lerp3(s.a, s.b, t), side, sd * 9 * (1 - t) ** 1.2);
      // Deep at the back, where the hinge and the tall hook of bone are, shallow at the chin.
      const deep = mix(8.5, 3.2, t) + (t < 0.12 ? 3 * (1 - t / 0.12) : 0);
      return { at: p, top: p[1] + deep * 0.35, bottom: p[1] - deep * 0.65 };
    });
  return [half(1), half(-1)];
})();
export const JAW_DECK: Deck = (() => {
  const [l, r] = JAW_HALVES;
  const edges = [l, r].map((h) => h.map((q): P3 => [q.at[0], q.top, q.at[2]]));
  const beams: [P3, P3][] = [];
  const posts: Deck["posts"] = [];
  // from the hinges themselves, over the crown (i = 0), not a step out over the drop
  for (let i = 0; i < l.length - 3; i += 2) {
    const [a, b] = [edges[0][i], edges[1][i]];
    if (far(a, b) < 2.2) continue;
    beams.push([a, b]);
  }
  // At the chin, where the two bones have grown together, a last short beam on the joined bone, so the planks run on to
  // the crown the chin rests on (audit A3: they ended 12 short of it).
  const n = l.length - 1;
  beams.push([edges[0][n], edges[1][n]]);
  const planks: Deck["planks"] = [];
  for (let i = 0; i < beams.length - 1; i++) {
    const [p, q] = [beams[i], beams[i + 1]];
    const a = lerp3(p[0], p[1], 0.5);
    const b = lerp3(q[0], q[1], 0.5);
    const wide = Math.max(1.4, Math.min(2.8, far(q[0], q[1]) - 0.8, far(p[0], p[1]) - 0.8));
    planks.push({ a: add(a, [0, 0.35, 0]), b: add(b, [0, 0.35, 0]), wide });
  }
  for (const e of edges)
    for (let i = 1; i < e.length - 1; i += 2) posts.push({ foot: e[i], top: add(e[i], [0, 2.6 + (i % 4 ? 0 : 0.9), 0]) });
  return { edges, beams, planks, posts };
})();
/** Does every plank rest on beams at both ends, and every beam on bone at both ends? The answer lists what hangs. */
export const hanging = (d: Deck, room = 0.7) => {
  const out: string[] = [];
  const onSegment = (p: P3, a: P3, b: P3) => {
    const ab = sub(b, a);
    const t = clamp(((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1));
    return far(p, lerp3(a, b, t));
  };
  d.planks.forEach((p, i) => {
    for (const end of [p.a, p.b]) {
      const under = Math.min(...d.beams.map(([a, b]) => onSegment(add(end, [0, -0.35, 0]), a, b)));
      if (under > room) out.push(`plank ${i}`);
    }
  });
  d.beams.forEach(([a, b], i) => {
    for (const end of [a, b]) {
      const under = Math.min(...d.edges.map((e) => Math.min(...e.slice(0, -1).map((q, k) => onSegment(end, q, e[k + 1])))));
      if (under > room) out.push(`beam ${i}`);
    }
  });
  return out;
};
void WING;
void JAW;

// ── hollow bones ─────────────────────────────────────────────────────
export interface Window {
  at: P3;
  /** out of the bone */
  out: P3;
  w: number;
  h: number;
  lit: boolean;
  glazed: "shell" | "skin" | "open";
}
export interface Lived {
  id: string;
  kind: Hollow["kind"];
  rock: string;
  /** its line, from end to end, and how thick it is along it */
  pts: P3[];
  r: number[];
  windows: Window[];
  doors: { at: P3; out: P3 }[];
  /** open at both ends, with a jagged rim and the bone's wall showing */
  ends: "open";
  wall: number;
}
/** Openings along both long sides, uneven in size, some glazed, a door at the lower end. */
const openings = (pts: P3[], r: number[], seed: number) => {
  const windows: Window[] = [];
  const n = pts.length - 1;
  let gone = 0;
  const L = pts.slice(1).reduce((s, p, i) => s + far(p, pts[i]), 0);
  // One size of window for the whole bone, as a household cuts them, a little smaller where the bone is thin.
  // (Before, 27 Dec: every window had its own size from 1.8 to 2.8 across, which looked like loose squares.)
  const [W, H] = [mix(1.7, 2.3, dice(seed + 0.5)), mix(2.4, 3.0, dice(seed + 0.9))];
  const rMax = Math.max(...r);
  for (let i = 0; i < n; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const d = unit(sub(b, a));
    // A side is across the bone and as level as it can be.
    const side = unit([-d[2], 0, d[0]]);
    const up = unit([d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]]);
    const l = far(a, b);
    for (let s = 0; s < l; s += 1) {
      const t = (gone + s) / L;
      const k = Math.floor((gone + s) / 4.6);
      if (Math.abs((gone + s) / 4.6 - k - 0.5) > 0.11 || t < 0.12 || t > 0.9) continue;
      const rr = mix(r[i], r[i + 1], s / l);
      for (const sd of [1, -1]) {
        const q = seed + k * 3.7 + sd;
        // in one row along each side, nearly level
        const tilt = (dice(q) - 0.5) * 0.08;
        const out = unit(add(add([0, 0, 0], side, sd), up, 0.25 + tilt));
        const p = add(add(a, d, s), out, rr);
        const thin = Math.max(0.6, Math.min(1, rr / rMax + 0.25));
        windows.push({ at: p, out, w: W * thin, h: H * thin, lit: dice(q + 3) < 0.7, glazed: dice(q + 4) < 0.35 ? "shell" : dice(q + 4) < 0.6 ? "skin" : "open" });
      }
    }
    gone += l;
  }
  return windows;
};
const tube = (a: P3, b: P3, n: number, bow: P3 = [0, 0, 0]) =>
  Array.from({ length: n + 1 }, (_, i) => add(lerp3(a, b, i / n), bow, sin((Math.PI * i) / n)));
const shank = (n: number, r: number, knob = 1.6) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return r * (1 + (knob - 1) * Math.max(clamp((0.16 - t) / 0.16), clamp((t - 0.84) / 0.16)) ** 1.5);
  });
export const LIVED: Lived[] = HOLLOWS.map((h, i) => {
  // A crown broad enough to carry it and low enough not to set it on a pole over the city.
  const fits = (r: Rock) => {
    const c = crownOf(r);
    if (r.top > 150) return false;
    if (h.kind === "thigh") return c.r >= h.long * 0.3;
    if (h.kind === "vertebra") return c.r >= h.r * 1.2;
    // above the night's tide, so the door is reached at high tide (section 18.4): an arm's foot on a dry crown, a horn
    // springing from low on a mass that stands on a dry terrace
    if (h.kind === "arm") return r.bodies.length > 2 && r.bodies[0].top > MIDNIGHT + 1 && walkable0(r.bodies[0]);
    return r.bodies.some((b) => b.lo > MIDNIGHT + 1 && b.r > 6);
  };
  // not on a rock that carries a bone already, nor the one the claw grips (a thighbone lay through the claw, 27 Dec)
  const ok = (r: Rock) => !r.why.startsWith("carries") && r.why !== "what the claw grips" && r.fam !== "nod" && r.fam !== "broken";
  const nearest = (l: Rock[]) => l.sort((p, q) => Math.hypot(p.x - h.at[0], p.z - h.at[1]) - Math.hypot(q.x - h.at[0], q.z - h.at[1]))[0];
  // where none fits above the tide, the nearest that fits at all (its door may then be under the night's fog)
  const k =
    nearest(ROCKS.filter((r) => ok(r) && fits(r))) ??
    // an arm: a foot on a crown above the night's fog at least, walkable or not
    (h.kind === "arm" ? nearest(ROCKS.filter((r) => ok(r) && r.bodies.length > 2 && r.bodies[0].top > MIDNIGHT + 1)) : undefined) ??
    nearest(ROCKS.filter((r) => ok(r) && r.bodies.length > 2 && crownOf(r).r >= h.r * 1.2));
  const c = crownOf(k);
  const seed = 7000 + i * 13;
  let pts: P3[];
  let r: number[];
  const d: P3 = [sin(h.turn), 0, cos(h.turn)];
  if (h.kind === "thigh" || h.kind === "vertebra") {
    // Across the crown, in carved seats, its weight over the rock.
    const mid: P3 = [c.x, 0, c.z];
    const half = h.kind === "vertebra" ? h.long / 2 : h.long / 2;
    const a = add(mid, d, -half);
    const b = add(mid, d, half);
    const lowest = Math.max(topAt(c, a[0], a[2]), topAt(c, mid[0], mid[2]) - 3, topAt(c, b[0], b[2]));
    const y = (Number.isFinite(lowest) ? lowest : c.top) + h.r * 0.75;
    a[1] = b[1] = y;
    pts = tube(a, b, h.kind === "vertebra" ? 2 : 10, [0, h.kind === "thigh" ? 1.2 : 0, 0]);
    r = h.kind === "vertebra" ? [h.r, h.r * 1.05, h.r] : shank(10, h.r);
  } else if (h.kind === "arm") {
    // Its foot on the crown of the mass below, leaning against the one above.
    const base = k.bodies[0];
    const upper = k.bodies.find((b) => b !== base && b.lo > 0 && b.r > 6) ?? c;
    // round the lower crown from its own way, to where the crown is open (not under the mass above) near the rim
    let w = h.turn;
    let foot: P3 = [base.x, base.top + 1, base.z];
    for (let j = 0; j < 16; j++) {
      const ww = h.turn + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * (TAU / 16);
      const R0 = rock(base, ww, Math.min(base.top, crownAt(base, ww, 1))) * 0.84;
      const p: P3 = [base.x + sin(ww) * R0, 0, base.z + cos(ww) * R0];
      const fy = topAt(base, p[0], p[2]);
      if (!Number.isFinite(fy)) continue;
      p[1] = fy + 1;
      if (k.bodies.some((b) => b !== base && !b.aside && gap(b, [p[0], p[1] + 1.5, p[2]]) < 1)) continue;
      [w, foot] = [ww, p];
      break;
    }
    const lean = h.lean;
    let tip = add(foot, [-sin(w) * sin(lean) * h.long, cos(lean) * h.long, -cos(w) * sin(lean) * h.long]);
    // Shorten or lean it until the top end rests on the rock.
    for (let s = 0; s < 20 && inside(k, tip) > 1.5; s++) tip = lerp3(tip, add(foot, unit(sub([upper.x, tip[1], upper.z], foot)), h.long), 0.2);
    pts = tube(foot, tip, 10, [0, 0, 0]);
    r = shank(10, h.r, 1.7);
  } else {
    // A horn out of the side of a mass, curving up and out.
    const dry = k.bodies.filter((b) => b.lo > MIDNIGHT + 1 && b.r > 6);
    const m = (dry.length ? dry : k.bodies.filter((b) => b.lo > 0)).reduce((p, q) => (q.r > p.r ? q : p), c);
    const y = m.lo + h.r + 0.6;
    const root = at(m, h.turn, y, rock(m, h.turn, y) - h.r);
    const out: P3 = [sin(h.turn), 0, cos(h.turn)];
    pts = Array.from({ length: 11 }, (_, j) => {
      const t = j / 10;
      return add(add(root, out, h.long * (0.55 * t - 0.25 * t * t)), [0, 1, 0], h.long * (0.15 * t + 0.75 * t * t));
    });
    r = pts.map((_, j) => h.r * (1 - 0.82 * (j / 10) ** 1.4));
  }
  const windows = openings(pts, r, seed);
  // The door is in the side of the bone where its wall comes nearest a crown of its tower: one steps in off the rock.
  // (Before, 27 Dec: at the bone's end, which on a thighbone across a crown hangs out over the drop.)
  const doors = (() => {
    let best: { at: P3; out: P3; gap: number } | null = null;
    pts.forEach((p, i) => {
      const d = unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
      for (const sd of [1, -1]) {
        const out = unit([-d[2] * sd, 0, d[0] * sd]);
        const w = add(p, out, r[i] + 0.9);
        const ground = Math.max(...k.bodies.map((b) => topAt(b, w[0], w[2])).filter(Number.isFinite), -Infinity);
        if (!Number.isFinite(ground) || ground > p[1]) continue;
        // above the high tide if it can be (section 18: reached at high tide as well as low)
        const gap = p[1] - r[i] * 0.85 - ground + (ground < MIDNIGHT - 0.5 ? 1000 : 0);
        if (!best || Math.abs(gap) < Math.abs(best.gap)) best = { at: [p[0] + out[0] * r[i] * 0.92, ground + 1.3, p[2] + out[2] * r[i] * 0.92], out, gap };
      }
    });
    const b = best as { at: P3; out: P3; gap: number } | null;
    return b ? [{ at: b.at, out: b.out }] : [{ at: add(pts[0], unit(sub(pts[0], pts[1])), r[0] * 0.2), out: unit(sub(pts[0], pts[1])) }];
  })();
  return { id: h.id, kind: h.kind, rock: k.id, pts, r, windows, doors, ends: "open" as const, wall: Math.max(0.9, r[0] * 0.18) };
});

// ── strewn about ─────────────────────────────────────────────────────
export interface Stuck {
  kind: Loose["kind"];
  rock: string;
  pts: P3[];
  r: number[];
  /** how much of it is in the rock, measured */
  inRock: number;
  /** how its end out of the rock is finished: tapering to a point, or a rounded knob (never one flat face) */
  end: "point" | "knob";
}
const reach = (pts: P3[]) => pts.slice(1).reduce((s, p, i) => s + far(p, pts[i]), 0);
/** The share of a bone's length inside a tower's rock. */
export const buried = (k: Rock, pts: P3[]) => {
  let [inn, all] = [0, 0];
  for (let i = 0; i < pts.length - 1; i++) {
    const l = far(pts[i], pts[i + 1]);
    for (let s = 0; s < 6; s++) {
      if (inside(k, lerp3(pts[i], pts[i + 1], (s + 0.5) / 6)) < 0) inn += l / 6;
      all += l / 6;
    }
  }
  return inn / all;
};
const shapeOf = (l: Loose, base: P3, d: P3, side: P3): { pts: P3[]; r: number[] } => {
  const n = 6;
  const bend = l.kind === "rib" ? 0.22 : l.kind === "claw" || l.kind === "horn tip" || l.kind === "tooth" ? 0.3 : 0.04;
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return add(add(base, d, l.long * t), side, l.long * bend * sin(Math.PI * t * 0.8) * t);
  });
  const sharp = l.kind === "claw" || l.kind === "horn tip" || l.kind === "tooth";
  const r = pts.map((_, i) => {
    const t = i / n;
    if (sharp) return l.r * (1 - 0.85 * t ** 1.2);
    if (l.kind === "knuckle" || l.kind === "tail bone") return l.r * (0.85 + 0.25 * sin(Math.PI * t));
    return l.r * (1 + 0.4 * Math.max(clamp((0.15 - t) / 0.15), clamp((t - 0.85) / 0.15)));
  });
  return { pts, r };
};
// From the bake when it was made from these rocks (bake.ts; 28 Dec: 2 s of the page's start), else worked out here.
const STUCK_BAKED = BAKED && BAKED.key === rocksKey(ROCKS) ? BAKED.stuck : undefined;
export const STUCK: Stuck[] = STUCK_BAKED ?? (() => {
  const out: Stuck[] = [];
  const rocks = ROCKS.filter((k) => k.why !== "carries the Skull");
  for (const l of LOOSE) {
    for (let tries = 0; tries < 40; tries++) {
      const q = l.seed + tries * 1.91;
      const k = rocks[Math.floor(dice(q) * rocks.length)];
      const big = k.bodies.filter((b) => b.r > 5 && b.top > 30);
      if (!big.length) continue;
      const b = big[Math.floor(dice(q + 1) * big.length)];
      const y = mix(Math.max(b.lo, 6), b.top - 2, dice(q + 2) ** 0.8);
      const a = dice(q + 3) * TAU;
      const surface = at(b, a, y, rock(b, a, y));
      const outward: P3 = [sin(a), 0, cos(a)];
      const tilt = (dice(q + 4) - 0.5) * 1.4;
      const turn = (dice(q + 5) - 0.5) * 0.9;
      const side: P3 = [cos(a), 0, -sin(a)];
      const d = unit(add(add(outward, [0, 1, 0], tilt), side, turn));
      // Slide it along itself until the right share is in the rock.
      let [lo, hi] = [0, 1];
      let best: { pts: P3[]; r: number[]; f: number } | null = null;
      for (let s = 0; s < 9; s++) {
        const f = (lo + hi) / 2;
        const sh = shapeOf(l, add(surface, d, -l.long * f), d, side);
        const m = buried(k, sh.pts);
        best = { ...sh, f: m };
        if (m < l.inRock) lo = f;
        else hi = f;
      }
      if (!best || best.f < 1 / 3 || best.f > 0.9) continue;
      // Nothing else of the city's bone in the way.
      if (out.some((o) => far(o.pts[0], best!.pts[0]) < 8)) continue;
      const sharp = l.kind === "claw" || l.kind === "tooth" || l.kind === "horn tip";
      out.push({ kind: l.kind, rock: k.id, pts: best.pts, r: best.r, inRock: best.f, end: sharp ? "point" : "knob" });
      break;
    }
  }
  return out;
})();
/**
 * The bones no rope or tower knows of, as thick lines: the hollow bones people live in, the loose bones stuck in the
 * rock, the wing bone and the lower jaw. For whoever flies (life/flight.ts) and for a picked home's view (clearview.ts).
 * The first two are 15% thicker than drawn; the wing bone and the jaw have room for a flyer round them on top.
 */
export const BONE_LINES: { id: string; a: P3; b: P3; r: number }[] = [
  ...LIVED.flatMap((l) => l.pts.slice(0, -1).map((p, i) => ({ id: `bone:${l.id}`, a: p, b: l.pts[i + 1], r: Math.max(l.r[i], l.r[i + 1]) * 1.15 }))),
  ...STUCK.flatMap((s, n) => s.pts.slice(0, -1).map((p, i) => ({ id: `stuck ${n}`, a: p, b: s.pts[i + 1], r: Math.max(s.r[i], s.r[i + 1]) * 1.15 }))),
  { id: "the wing bone", a: WING_BONE.a, b: WING_BONE.b, r: WING_BONE.r * 1.7 + 1.6 },
  ...JAW_HALVES.flatMap((h) => h.slice(0, -1).map((q, i) => ({ id: "the lower jaw", a: q.at, b: h[i + 1].at, r: (q.top - q.bottom) * 0.6 + 2.6 }))),
];
/** The great vertebra's blade and wings: tubes out of its middle, as bones.ts draws them. */
export const spursOf = (l: Lived): { a: P3; b: P3; r: [number, number] }[] => {
  if (l.kind !== "vertebra") return [];
  const [a, b] = [l.pts[0], l.pts[l.pts.length - 1]];
  const mid = lerp3(a, b, 0.5);
  const r = l.r[1];
  const side = unit(cross(sub(b, a), [0, 1, 0]));
  return [
    { a: add(mid, [0, 1, 0], r * 0.7), b: add(add(mid, [0, 1, 0], r * 2.3), unit(sub(a, b)), r * 0.5), r: [r * 0.4, r * 0.15] },
    ...[1, -1].map((sd): { a: P3; b: P3; r: [number, number] } => ({ a: mid, b: add(add(mid, side, sd * r * 1.9), [0, -1, 0], r * 0.3), r: [r * 0.38, r * 0.16] })),
  ];
};
export { reach as lengthOf, near };

/**
 * The life lane's checks as plain sums, so that a test can hand each one a planted fault as well as the city.
 *
 *   footing   every walker outdoors stands on a road that is open at that hour, or on a cap's top
 *   flight    no flyer passes through wood, cap, road or home
 *   driven    whatever moves traces back to what drives it; glim machines stand still without glim
 *   errands   everybody outdoors has an errand with a beginning, an end and a reason
 */
import { add, clamp, curve, far, flat, lengthOf, lerp, mix, mul, polar, smooth, type V3 } from "../base";
import { ANWE, BOUGHS, crownOf, ELDERS, elderMid, GREAT_CAPS, LIMBS } from "../plan";
import { boughLine } from "../tree";
import { LIANAS } from "../vines";
import { airFree, footing } from "../reach";
import { capTop, clearOf, openAt, WAYS } from "../net";
import { HOMES } from "../homes";
import { groundReady, groundUnder } from "./ground";
import type { Flight } from "./beasts";
import { gillsAt, type Driver } from "./machines";
import type { Now } from "./day";
import { topOf } from "./sites";

export interface Fault {
  who: string;
  at: number;
  why: string;
}
/** A walker's feet: on an open road within a hand's height, or on a cap's top. */
export const footingFault = (who: string, hour: number, now: Pick<Now, "p" | "on" | "act">): Fault | null => {
  const p = now.p;
  const on = now.on;
  // on a stool of the long table or of the lake: a hand under the seat
  if ((on as { seat?: boolean }).seat) return null;
  if ("cap" in on && on.cap) {
    const id = on.cap;
    const c = topOf(id);
    if (!c) return { who, at: hour, why: `on a cap that isn't there (${id})` };
    const d = Math.hypot(p[0] - c.x, p[2] - c.z);
    const top = c.top(d, Math.atan2(p[0] - c.x, p[2] - c.z));
    if (d > c.r * 0.98) return { who, at: hour, why: `off the edge of ${c.name}` };
    // the Drumcap throws players up; they come down where they went up
    // on the drawn top where it is built, else on the cap's own top
    const drawn = groundReady() ? groundUnder(p[0], p[2], p[1], 1, 0.05) : NaN;
    if (!Number.isNaN(drawn)) return Math.abs(drawn - p[1]) > 0.05 ? { who, at: hour, why: `${(p[1] - drawn).toFixed(2)} off the drawn top of ${c.name}` } : null;
    if (Math.abs(p[1] - top) > 0.3) return { who, at: hour, why: `${(p[1] - top).toFixed(2)} off the top of ${c.name}` };
    return null;
  }
  // on the ground as drawn, where it has been built: feet within a hand's breadth of it
  if (groundReady() && "way" in on && on.way >= 0) {
    // a drawn surface right at the feet (or none drawn there at all), and none just over them
    const at = groundUnder(p[0], p[2], p[1], 1, 0.05);
    const over = groundUnder(p[0], p[2], p[1] + 0.05, 0, 0.55);
    if (!Number.isNaN(over)) return { who, at: hour, why: `${(over - p[1]).toFixed(2)} into the ground as drawn` };
    if (!Number.isNaN(at) && p[1] - at > 0.05) return { who, at: hour, why: `${(p[1] - at).toFixed(2)} over the ground as drawn` };
  }
  // on the way it walks: within its width, at its height, and the way open
  if ("way" in on && on.way >= 0) {
    // seen from above, among the stretches of its way at about its height: a coil passes over itself, and a root
    // has kinks
    const w = WAYS[on.way];
    const L = lengthOf(w.pts) || 1;
    let run = 0;
    let fits = false;
    for (let i = 1; i < w.pts.length && !fits; i++) {
      const [a, b] = [w.pts[i - 1], w.pts[i]];
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const l2 = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / l2));
      const q: V3 = [a[0] + dx * t, a[1] + (b[1] - a[1]) * t, a[2] + dz * t];
      const seg = far(a, b);
      const half = mix(w.w[0], w.w[1], (run + seg * t) / L) / 2;
      run += seg;
      // the drawn ground may lie a little under the line or up to 1.9 over it
      fits = flat(q, p) <= half + 0.05 && p[1] - q[1] > (groundReady() ? -1.0 : -0.6) && p[1] - q[1] < (groundReady() ? 1.95 : 0.6);
    }
    if (fits) return openAt(w, hour) >= 1 ? null : { who, at: hour, why: `on ${w.hours}-way ${w.id}, which is folded at ${hour.toFixed(2)}` };
  }
  const f = footing(p, { drop: 0.35, hour });
  if (!f) {
    const any = footing(p, { drop: 0.35 });
    return { who, at: hour, why: any ? `on ${any.way.hours}-way ${any.way.id}, which is folded at ${hour.toFixed(2)}` : `nothing under the feet at ${p.map((x) => x.toFixed(1)).join(",")}` };
  }
  if (Math.abs(f.y - p[1]) > 0.35) return { who, at: hour, why: `${(p[1] - f.y).toFixed(2)} above the road` };
  return null;
};

/**
 * The wood of the crown as it is drawn (tree.ts limbBody): along each bough's and limb's drawn line, a tube whose middle
 * hangs 0.62 of its half width below the line and whose ridges reach 1.14 of it. Made once, as short pieces.
 */
interface Piece { a: V3; b: V3; ra: number; rb: number; lo: V3; hi: V3 }
let tubes: Piece[] | null = null;
const drawnWood = () => {
  if (tubes) return tubes;
  const out: Piece[] = [];
  const add = (pts: readonly V3[], half: (t: number) => number) => {
    const n = pts.length - 1;
    const mid = pts.map((q, i): V3 => [q[0], q[1] - half(i / n) * 0.62, q[2]]);
    for (let i = 1; i <= n; i++) {
      const [a, b] = [mid[i - 1], mid[i]];
      const [ra, rb] = [half((i - 1) / n) * 1.14, half(i / n) * 1.14];
      const r = Math.max(ra, rb);
      out.push({ a, b, ra, rb, lo: [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r], hi: [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r] });
    }
  };
  for (const b of BOUGHS) {
    const l = boughLine(b);
    add(l.pts, l.half);
  }
  for (const l of LIMBS) {
    const pts = curve([polar(l.turn, 12, ANWE.split - 14), polar(l.turn, 20, ANWE.split - 5), ...l.pts.slice(3).filter((_, i, a) => i % 4 === 0 || i === a.length - 1)], 4);
    add(pts, (t) => l.half(clamp(t * 1.12 - 0.12)) * (1 + 0.7 * smooth(0.22, 0, t)));
  }
  return (tubes = out);
};
/** How near a point comes to a bough or limb of the crown, from the surface of its wood as drawn. */
const woodGap = (p: V3) => {
  let least = Infinity;
  for (const t of drawnWood()) {
    if (p[0] < t.lo[0] - 30 || p[0] > t.hi[0] + 30 || p[1] < t.lo[1] - 30 || p[1] > t.hi[1] + 30 || p[2] < t.lo[2] - 30 || p[2] > t.hi[2] + 30) continue;
    const d: V3 = [t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2]];
    const u = Math.max(0, Math.min(1, ((p[0] - t.a[0]) * d[0] + (p[1] - t.a[1]) * d[1] + (p[2] - t.a[2]) * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1)));
    const gap = Math.hypot(t.a[0] + d[0] * u - p[0], t.a[1] + d[1] * u - p[1], t.a[2] + d[2] * u - p[2]) - (t.ra + (t.rb - t.ra) * u);
    if (gap < least) least = gap;
  }
  return least;
};
/** How near a point comes to a hanging liana, from its surface. */
const lianaGap = (p: V3) => {
  let least = Infinity;
  for (const l of LIANAS)
    for (const q of l.pts) {
      if (Math.abs(q[0] - p[0]) > 12 || Math.abs(q[2] - p[2]) > 12 || Math.abs(q[1] - p[1]) > 12) continue;
      least = Math.min(least, far(q, p) - l.r);
    }
  return least;
};
/** Whether a point is inside an Elder's crown, where its branches are. */
const inCrown = (p: V3) =>
  ELDERS.some((e) => {
    const C = crownOf(e);
    const m = elderMid(e, e.h + C * 0.45);
    const [dx, dy, dz] = [(p[0] - m[0]) / (C * 0.95), (p[1] - m[1]) / (C * 0.55), (p[2] - m[2]) / (C * 0.95)];
    return dx * dx + dy * dy + dz * dz < 1;
  });
/** Points along a flight that touch something; near a perch a folded flyer may come closer. */
export { woodGap, lianaGap, inCrown };
void 0;
export const flightFaults = (f: Pick<Flight, "id" | "pts" | "r" | "perches">, step = 2): Fault[] => {
  const out: Fault[] = [];
  let run = 0;
  for (let i = 0; i < f.pts.length; i++) {
    if (i) run += far(f.pts[i - 1], f.pts[i]);
    if (i && run < step && i < f.pts.length - 1) continue;
    run = 0;
    const p = f.pts[i];
    const perch = Math.min(...f.perches.map((q) => far(q, p)));
    // the whole of its size kept clear, but folded at a perch
    const r = perch < 14 ? 1 : f.r;
    if (!airFree(p, r)) out.push({ who: f.id, at: i, why: `touches wood, a cap, a road or a home at ${p.map((x) => x.toFixed(0)).join(",")}` });
    else if (woodGap(p) < r) out.push({ who: f.id, at: i, why: `passes through a bough or limb at ${p.map((x) => x.toFixed(0)).join(",")}` });
    else if (lianaGap(p) < r) out.push({ who: f.id, at: i, why: `passes through a liana at ${p.map((x) => x.toFixed(0)).join(",")}` });
    else if (perch > 14 && inCrown(p)) out.push({ who: f.id, at: i, why: `passes through an Elder's crown at ${p.map((x) => x.toFixed(0)).join(",")}` });
  }
  return out;
};

export interface Mover {
  id: string;
  driver: Driver;
  /** a point that shows where it is at an hour */
  at: (hour: number) => V3;
  /** its strength of glim, 0 when none comes */
  glim?: () => number;
  /** for weight: where it starts and ends */
  from?: V3;
  to?: V3;
}
/** Everything that moves has something that drives it, and a glim machine without glim does not move. */
export const drivenFaults = (list: readonly Mover[]): Fault[] => {
  const out: Fault[] = [];
  for (const m of list) {
    const d = m.driver;
    if (!d || !d.shows) {
      out.push({ who: m.id, at: 0, why: "nothing one can see drives it" });
      continue;
    }
    const usesGlim = d.engine === "tendon" || d.engine === "bladder" || d.engine === "paddle";
    const ps = Array.from({ length: 48 }, (_, i) => m.at(i * 0.5 + 0.013));
    const moves = ps.some((p) => far(p, ps[0]) > 0.05);
    if (usesGlim && (m.glim?.() ?? 0) <= 0 && moves) out.push({ who: m.id, at: 0, why: `moves without glim (${d.feed ?? "no feed"})` });
    if (usesGlim && !d.feed) out.push({ who: m.id, at: 0, why: "a glim engine with no channel feeding it" });
    if (d.engine === "gravity" && m.from && m.to && !(m.from[1] > m.to[1])) out.push({ who: m.id, at: 0, why: "runs by weight but goes up" });
  }
  return out;
};

export interface Seen {
  who: string;
  why: string | undefined;
  from: string | undefined;
  to: string | undefined;
  t0?: number;
  until?: number;
}
/** Everybody outdoors has an errand one can name, from somewhere to somewhere, and is within its hours. */
export const errandFaults = (hour: number, list: readonly Seen[]): Fault[] => {
  const out: Fault[] = [];
  for (const s of list) {
    if (!s.why || s.why.length < 6) out.push({ who: s.who, at: hour, why: "outdoors without a reason" });
    else if (!s.from || !s.to) out.push({ who: s.who, at: hour, why: "an errand without a beginning or an end" });
    else if (s.t0 !== undefined && s.until !== undefined) {
      const h = hour < s.t0 - 1e-6 ? hour + 24 : hour;
      if (h < s.t0 - 1e-6 || h > s.until + 1e-6) out.push({ who: s.who, at: hour, why: `out of its errand's hours (${s.t0.toFixed(2)} to ${s.until.toFixed(2)})` });
    }
  }
  return out;
};
/** A ride's eye passes through no trunk, cap, bough, limb or home; it may ride over a road, as a rider does. */
/** Why an eye may not be at a point, or null. */
export const eyeWhy = (p: V3): string | null => {
  const inCap = GREAT_CAPS.some((c) => {
    const d = Math.hypot(p[0] - c.x, p[2] - c.z);
    if (d < c.stalk * 1.5 + 0.6 && p[1] < c.y) return true;
    return d < c.r + 0.6 && p[1] > gillsAt(c, d) - 0.6 && p[1] < capTop(c, Math.min(d, c.r), Math.atan2(p[0] - c.x, p[2] - c.z)) + 0.6;
  });
  if (inCap || clearOf([p], 1.2, GREAT_CAPS.map((c) => c.id)) < 0) return "inside a trunk or cap";
  if (woodGap(p) < 0.5) return "inside a bough or limb";
  if (HOMES.some((h) => flat(h.p, p) < h.r * 0.85 && p[1] > h.p[1] + 0.3 && p[1] < h.p[1] + h.h * 0.85)) return "inside a home";
  return null;
};
export const rideFaults = (id: string, at: (f: number) => { eye: V3 }, n = 600): Fault[] => {
  const out: Fault[] = [];
  for (let i = 0; i <= n; i++) {
    const p = at(i / n).eye;
    const why = eyeWhy(p);
    if (why) out.push({ who: id, at: i / n, why: `the eye is ${why} at ${p.map((x) => x.toFixed(0)).join(",")}` });
  }
  return out;
};
const rideFaultsOld = (id: string, at: (f: number) => { eye: V3 }, n = 600): Fault[] => {
  const out: Fault[] = [];
  for (let i = 0; i <= n; i++) {
    const p = at(i / n).eye;
    // caps by their real shape: the hall under the gills is air, the hat from the gills to its top is not
    const inCap = GREAT_CAPS.some((c) => {
      const d = Math.hypot(p[0] - c.x, p[2] - c.z);
      if (d < c.stalk * 1.5 + 0.6 && p[1] < c.y) return true;
      return d < c.r + 0.6 && p[1] > gillsAt(c, d) - 0.6 && p[1] < capTop(c, Math.min(d, c.r), Math.atan2(p[0] - c.x, p[2] - c.z)) + 0.6;
    });
    if (inCap || clearOf([p], 1.2, GREAT_CAPS.map((c) => c.id)) < 0) out.push({ who: id, at: i / n, why: `the eye is inside a trunk or cap at ${p.map((x) => x.toFixed(0)).join(",")}` });
    else if (woodGap(p) < 0.5) out.push({ who: id, at: i / n, why: `the eye is inside a bough or limb at ${p.map((x) => x.toFixed(0)).join(",")}` });
    else if (HOMES.some((h) => flat(h.p, p) < h.r * 0.85 && p[1] > h.p[1] + 0.3 && p[1] < h.p[1] + h.h * 0.85)) out.push({ who: id, at: i / n, why: `the eye is inside a home at ${p.map((x) => x.toFixed(0)).join(",")}` });
  }
  return out;
};
void openAt;
void WAYS;

void rideFaultsOld;

/** An errand's sentence names where it starts before where it goes, on the way there and on the way back. */
export const sentenceFaults = (legs: readonly { why: string; from: { name: string }; site: { name: string }; kind?: string }[]): Fault[] =>
  legs.flatMap((l, i) => {
    if (!l.kind) return [];
    const [a, b] = [l.why.indexOf(l.from.name), l.why.indexOf(l.site.name)];
    return a < 0 || b < 0 || a >= b ? [{ who: `leg ${i}`, at: 0, why: `"${l.why}" does not go from ${l.from.name} to ${l.site.name}` }] : [];
  });

/** A runner's line keeps clear of wood, roads, homes, lianas and crowns, but where it is tied at its two ends. */
export const runnerFaults = (r: { id: string; a: V3; b: V3; long: number }): Fault[] => {
  const out: Fault[] = [];
  const n = Math.ceil(r.long / 1.5);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (t * r.long < 8 || (1 - t) * r.long < 8) continue;
    const p: V3 = [r.a[0] + (r.b[0] - r.a[0]) * t, r.a[1] + (r.b[1] - r.a[1]) * t - Math.sin(t * Math.PI) * r.long * 0.012 - 0.9, r.a[2] + (r.b[2] - r.a[2]) * t];
    if (!airFree(p, 1.1) || woodGap(p) < 1.1 || lianaGap(p) < 1.1 || inCrown(p)) out.push({ who: r.id, at: t, why: `the pod's way meets something at ${p.map((x) => x.toFixed(0)).join(",")}` });
  }
  return out;
};
/** A gondola's loop on the water keeps clear of trunks, stalks and roots that lie in the water. */
export const boatFaults = (id: string, pts: readonly V3[]): Fault[] => {
  const out: Fault[] = [];
  for (const p of pts) {
    if (clearOf([[p[0], 1, p[2]]], 2, []) < 0) out.push({ who: id, at: 0, why: `runs into a trunk or stalk at ${p.map((x) => x.toFixed(0)).join(",")}` });
    else
      for (const w of WAYS)
        if (w.kind === "root" && w.form !== "ring" && w.pts.some((q) => q[1] - (Math.max(w.w[0], w.w[1]) / 2) * 1.9 < 3.2 && Math.hypot(q[0] - p[0], q[2] - p[2]) < Math.max(w.w[0], w.w[1]) / 2)) {
          out.push({ who: id, at: 0, why: `runs into a root in the water at ${p.map((x) => x.toFixed(0)).join(",")}` });
          break;
        }
  }
  return out;
};

/**
 * The Moonmarket at night is pools of lamp-light with dusk between them, never one flat tone: every person there and
 * every stall's counter within reach of a lamp is lit by it; across the market the light differs (the brightest tenth
 * at least half again what the darkest tenth gets); and of the cap's top between the stalls some lies in dusk.
 */
export const marketLightFaults = (
  light: { at(x: number, y: number, z: number, out: Float32Array): Float32Array },
  people: readonly (readonly number[])[],
  counters: readonly (readonly number[])[],
  ground: readonly (readonly number[])[],
) => {
  const out: string[] = [];
  const o = new Float32Array(7);
  const level = (q: readonly number[], up: number) => {
    light.at(q[0], q[1] + up, q[2], o);
    return Math.max(o[0], o[1], o[2]);
  };
  const levels: number[] = [];
  for (const [what, list, up] of [["a person", people, 0.6], ["a stall's counter", counters, 0.05]] as const)
    for (const q of list) {
      const v = level(q, up);
      levels.push(v);
      if (v < 0.08) out.push(`${what} at ${q.map((x) => x.toFixed(1)).join(",")} is in the dark (${v.toFixed(2)})`);
    }
  levels.sort((a, b) => a - b);
  if (levels.length) {
    const lo = levels[Math.floor(levels.length * 0.1)];
    const hi = levels[Math.floor(levels.length * 0.9)];
    if (hi < lo * 1.5) out.push(`one tone over the market: the brightest tenth ${hi.toFixed(2)}, the darkest ${lo.toFixed(2)}`);
  }
  if (ground.length) {
    const g = ground.map((q) => level(q, 0.1)).sort((a, b) => a - b);
    const top = g[Math.floor(g.length * 0.95)];
    const dusk = g.filter((v) => v < top * 0.35).length / g.length;
    if (dusk < 0.1) out.push(`no dusk between the lamps: only ${(dusk * 100).toFixed(0)} % of the cap is under a third of the brightest`);
  }
  return out;
};

/**
 * At the Kindling the crowd is lit by what it carries: each of the nearest twenty to the eye gets enough light from
 * the hands, emberwings and wicks round them that the colour of a coat and a face can be read, and the light comes
 * from one side (it has a way), not from all round.
 */
export const carriedLightFaults = (
  light: { at(x: number, y: number, z: number, out: Float32Array): Float32Array },
  nearest: readonly (readonly number[])[],
) => {
  const out: string[] = [];
  const o = new Float32Array(7);
  for (const q of nearest) {
    // at the chest, as it is drawn: a child's is lower
    light.at(q[0], q[1] + 0.6 * (q[3] ?? 1), q[2], o);
    const v = Math.max(o[0], o[1], o[2]);
    const way = Math.hypot(o[3], o[4], o[5]);
    if (v < 0.25) out.push(`a person at ${q.map((x) => x.toFixed(1)).join(",")} gets ${v.toFixed(2)} from what is carried round them: a dark shape`);
    else if (way < 0.2) out.push(`a person at ${q.map((x) => x.toFixed(1)).join(",")} is lit from all round alike`);
  }
  return out;
};

/**
 * A creeper's belt is one vine: no step of its line longer than the ways' own (the widest is 6.4, round the coil), and
 * no joint where it turns back on itself. Ways put end to end in the wrong order leap and fold at every joint, which
 * hangs leaves and riders in the air beside the bough, though each leaf keeps its pace along the line.
 */
export const beltFaults = (creepers: readonly { id: string; pts: readonly (readonly number[])[] }[], longest = 7) => {
  const out: string[] = [];
  for (const { id, pts } of creepers) {
    for (let i = 1; i < pts.length; i++) {
      const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
      const step = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (step > longest) out.push(`${id} leaps ${step.toFixed(1)} at point ${i}`);
      if (c && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) + (b[2] - a[2]) * (c[2] - b[2]) < 0) out.push(`${id} turns back at point ${i}`);
    }
  }
  return out;
};

/**
 * The home that a person at `p`, `beside` broad to each side, would be in. A mushroom's hat falls away to its rim, and on
 * top of it is only the terrace; any other home is as broad all the way up.
 */
export const homeOver = (p: V3, beside: number) =>
  HOMES.find((h) => {
    const d = flat(h.p, p) - beside;
    if (d > h.r || p[1] + 1.7 < h.p[1] || p[1] > h.p[1] + h.h) return false;
    if (h.form !== "shelf" && h.form !== "parasol") return true;
    const deck = h.floors[h.floors.length - 1];
    return d < deck.r(0) + 0.3 || p[1] < mix(deck.y, h.p[1], (d / h.r) ** 2);
  });
/** Points along a line, no two further apart than `step`. */
const walk = function* (pts: readonly V3[], step = 0.5): Generator<V3> {
  for (let i = 1; i < pts.length; i++) {
    const many = Math.max(1, Math.ceil(far(pts[i - 1], pts[i]) / step));
    for (let k = 0; k < many; k++) yield lerp(pts[i - 1], pts[i], k / many);
  }
};
/**
 * Whoever rides a creeper along a bough rides beside the channel at its edge, not in it: no part of a leaf, anywhere on the
 * belt, lies over a channel that runs at its height. `half`: of a channel with its walls; `leaf`: half a leaf's width.
 */
export const beltInChannel = (creepers: readonly { id: string; pts: readonly V3[] }[], channels: readonly { id: string; pts: readonly V3[]; half: number }[], leaf: number) => {
  const out: string[] = [];
  for (const c of creepers)
    for (const [x, y, z] of walk(c.pts))
      for (const r of channels)
        for (let k = 1; k < r.pts.length; k++) {
          const [a, b] = [r.pts[k - 1], r.pts[k]];
          const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
          const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1));
          const up = a[1] + (b[1] - a[1]) * t - y;
          const gap = Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z) - r.half;
          if (up > -1 && up < 2.5 && gap < leaf) out.push(`${c.id} at ${[x, y, z].map((v) => v.toFixed(0))} is ${gap.toFixed(2)} from ${r.id}`);
        }
  return out;
};
/**
 * A belt lies on the street it runs beside: the inner half of each leaf has ground under it, no more than a step down (`under`:
 * how high that is, NaN for none), if only for gaps shorter than the leaf; its outer half may hang over the edge. And nobody on
 * it is taken through a home.
 */
export const beltOffStreet = (creepers: readonly { id: string; pts: readonly V3[]; out: readonly V3[] }[], under: (x: number, z: number, y: number) => number, leaf: number) => {
  const out: string[] = [];
  for (const c of creepers) {
    let bare = 0;
    for (const p of walk(c.pts.map((q, i) => add(q, mul(c.out[i], -leaf * 0.6))))) {
      bare = Math.abs(under(p[0], p[2], p[1]) - p[1]) <= 1 ? 0 : bare + 1;
      if (bare > 1) out.push(`${c.id} at ${p.map((v) => v.toFixed(0))}: nothing under it`);
    }
    for (const p of walk(c.pts)) {
      const home = homeOver(p, leaf * 0.7);
      if (home) out.push(`${c.id} at ${p.map((v) => v.toFixed(0))}: in ${home.id}`);
    }
  }
  return out;
};

/**
 * Follows every machine and everybody on one through a whole day as a page shows it (`fps` pictures a second, an hour
 * lasting `secondsPerHour`), through midnight: nobody may move further in one picture than their machine's pace, and
 * riders get on and off only at a stop. `events` close or open glim at given hours (flow.ts closeRuns), as the rules do.
 * What machines are asked: lifts' liftAt and liftRiders, creepers' creeperLeaves, pods' podCourse, boats' boatCourse,
 * and the Laugh's sliders through `slider` (distance down, or null).
 */
export interface MachineCourses {
  lifts: readonly { id: string; low: number; high: number }[];
  creepers: readonly { id: string; cum: Float32Array }[];
  runners: readonly { id: string; long: number }[];
  gondolas: readonly { id: string }[];
  tick(hour: number): void;
  liftAt(l: never, hour: number): { y: number; trip: number; riding: boolean };
  liftRiders(l: never, trip: number): number;
  liftRound(l: never, s: number): { rise: number };
  creeperLeaves(c: never, hour: number): { j: number; d: number; rider: number }[];
  creeperSpeed(c: never, s: number): number;
  podCourse(r: never, hour: number, k: number): { u: number; num: number } | null;
  podTime(r: never): number;
  boatCourse(g: never, hour: number): { d: number; L: number; out: boolean; pace: number };
}
export const machineFaults = (
  m: MachineCourses,
  o: {
    fps?: number;
    secondsPerHour?: number;
    events?: { at: number; close: ReadonlySet<string> }[];
    close?: (ids: ReadonlySet<string>) => void;
    slider?: { n: number; at: (k: number, hour: number) => number | null; pace: number; long: number };
    strength?: (feed: string) => number;
  } = {},
) => {
  const fps = o.fps ?? 30;
  const sph = o.secondsPerHour ?? 240;
  const frames = Math.round(24 * sph * fps);
  const dt = 24 / frames;
  const out: string[] = [];
  // at most ten of each kind of machine, so that one kind doesn't hide another
  const told = new Map<string, number>();
  let first = true;
  const say = (s: string) => {
    if (first) return;
    const kind = s.split(/[-\s]/)[0];
    const n = told.get(kind) ?? 0;
    if (n < 10) (told.set(kind, n + 1), out.push(s));
  };
  const slack = (pace: number) => pace * dt * 1.25 + 1e-6;
  // what each was in the last picture
  const liftY = m.lifts.map(() => NaN);
  const liftN = m.lifts.map(() => -1);
  const leafD = m.creepers.map(() => new Map<number, { d: number; rider: number }>());
  const pods = m.runners.map(() => new Map<number, number>());
  const boatD = m.gondolas.map(() => NaN);
  const slid = o.slider ? new Float64Array(o.slider.n).fill(NaN) : null;
  const events = [...(o.events ?? [])].sort((a, b) => a.at - b.at);
  let next = 0;
  const hourOf = (i: number) => (i * dt) % 24;
  for (let i = 0; i <= frames; i++) {
    const hour = hourOf(i);
    while (next < events.length && events[next].at <= i * dt) o.close?.(events[next++].close);
    m.tick(hour);
    const when = `at ${hour.toFixed(4)}`;
    m.lifts.forEach((l, k) => {
      const a = m.liftAt(l as never, hour);
      // eased: at most one and a half times its mean speed, at the fastest glim
      const pace = (1.6 * (l.high - l.low)) / Math.max(1e-6, m.liftRound(l as never, 1).rise);
      if (!Number.isNaN(liftY[k]) && Math.abs(a.y - liftY[k]) > slack(pace)) say(`${l.id} leaps ${(a.y - liftY[k]).toFixed(2)} ${when}`);
      const n = a.riding ? m.liftRiders(l as never, a.trip) : 0;
      if (liftN[k] >= 0 && n !== liftN[k] && Math.abs(a.y - l.low) > 0.01 && Math.abs(liftY[k] - l.low) > 0.01) say(`${l.id}: riders ${liftN[k]} to ${n} in mid-air ${when}`);
      liftY[k] = a.y;
      liftN[k] = n;
    });
    m.creepers.forEach((c, k) => {
      const L = c.cum[c.cum.length - 1];
      const pace = m.creeperSpeed(c as never, 1) * 2;
      const now = new Map<number, { d: number; rider: number }>();
      for (const leaf of m.creeperLeaves(c as never, hour)) {
        if (leaf.j % 4) continue;
        const was = leafD[k].get(leaf.j);
        now.set(leaf.j, { d: leaf.d, rider: leaf.rider });
        if (!was) continue;
        // the belt's return, from the top back to the bottom unseen, is not a leap
        const back = was.d > L - 3 && leaf.d < 3 + slack(pace) * 2;
        if (!back && Math.abs(leaf.d - was.d) > slack(pace)) say(`${c.id} leaf ${leaf.j} leaps ${(leaf.d - was.d).toFixed(2)} ${when}`);
        if (was.rider >= 0 && leaf.rider !== was.rider && leaf.rider >= 0) say(`${c.id} leaf ${leaf.j}: its rider turns into another ${when}`);
        if (was.rider >= 0 && leaf.rider < 0 && leaf.d > 3 && leaf.d < L - 3) say(`${c.id} leaf ${leaf.j}: its rider vanishes on the way ${when}`);
        if (was.rider < 0 && leaf.rider >= 0 && leaf.d > 3 + slack(pace) && leaf.d < L - 3) say(`${c.id} leaf ${leaf.j}: a rider appears on the way ${when}`);
      }
      leafD[k] = now;
    });
    m.runners.forEach((r, k) => {
      const T = m.podTime(r as never);
      const pace = (1.35 * r.long) / T;
      const now = new Map<number, number>();
      for (let q = 0; q < 6; q++) {
        const c = m.podCourse(r as never, hour, q);
        if (!c) continue;
        const d = c.u * r.long;
        const was = pods[k].get(c.num);
        if (was === undefined && d > slack(pace) * 2 + 0.5) say(`${r.id}: pod ${c.num} appears halfway ${when}`);
        if (was !== undefined && Math.abs(d - was) > slack(pace)) say(`${r.id}: pod ${c.num} leaps ${(d - was).toFixed(2)} ${when}`);
        now.set(c.num, d);
      }
      for (const [num, d] of pods[k]) if (!now.has(num) && d < r.long - slack(pace) * 2 - 0.5) say(`${r.id}: pod ${num} vanishes halfway ${when}`);
      pods[k] = now;
    });
    m.gondolas.forEach((g, k) => {
      const c = m.boatCourse(g as never, hour);
      const at = ((c.d % c.L) + c.L) % c.L;
      if (!Number.isNaN(boatD[k])) {
        const step = Math.abs(at - boatD[k]);
        if (Math.min(step, c.L - step) > slack(c.pace)) say(`${g.id} leaps ${Math.min(step, c.L - step).toFixed(2)} ${when}`);
      }
      boatD[k] = at;
    });
    if (o.slider && slid)
      for (let k = 0; k < o.slider.n; k++) {
        const d = o.slider.at(k, hour);
        const was = slid[k];
        if (d !== null && Number.isNaN(was) && d > slack(o.slider.pace) * 2 + 0.5) say(`slider ${k} appears on the way down ${when}`);
        if (d === null && !Number.isNaN(was) && was < o.slider.long - slack(o.slider.pace) * 2 - 0.5) say(`slider ${k} vanishes on the way down ${when}`);
        if (d !== null && !Number.isNaN(was) && Math.abs(d - was) > slack(o.slider.pace)) say(`slider ${k} leaps ${(d - was).toFixed(2)} ${when}`);
        slid[k] = d === null ? NaN : d;
      }
    first = false;
  }
  return out;
};

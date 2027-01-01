/**
 * The checks of the people outdoors, as functions that give back what is wrong: the tests run each on the city
 * as it is (nothing may be wrong) and on a copy with a fault planted in it (the fault must be found).
 *
 * What they measure against is drawn again here from the city's own triangles, not taken from the map the ways
 * were found on: what stands, what one can stand on, and what is in the air.
 */
import { LAMPS } from "../src/sky/city";
import { CASTLE, edge, ground, LANDMARKS, LOTS, RAIL, RAIL_N, reach, riverNear, SPOT } from "../src/sky/plan";
import { BUILDING } from "../src/sky/register";
import { floorAt, zoneAt } from "../src/sky/folk/errands-floor";
import { fits, prepare, type Walker } from "../src/sky/folk/errands";
import { KINDS, type Now } from "../src/sky/folk/errands-kinds";
import { BALLOON_R, WASHING } from "../src/sky/folk/flight";
import { outAt, stepAt, type Out } from "../src/sky/stroll";
import { streetPose, unitOf } from "../src/sky/folk/bodies";
import { lookOf } from "../src/sky/folk/look";
import { STREET } from "../src/sky/folk/types";
import { limbs } from "../src/sky/folk/body";

const CELL = 0.25;
const HALF = 112;
const WIDE = Math.round((HALF * 2) / CELL);
const cell = (x: number, z: number) => Math.floor((z + HALF) / CELL) * WIDE + Math.floor((x + HALF) / CELL);

/** What is drawn, seen again for the checks: floors to stand on, solids at knee to chest, and filled air. */
export class Drawn {
  /** up to eight heights of floors in each square (a round stair has many over one another) */
  readonly floors = new Float32Array(WIDE * WIDE * 8).fill(NaN);
  /** something solid between half a unit and a unit and a half over the floor of the street */
  readonly solid = new Uint8Array(WIDE * WIDE);
  /** the air, in boxes a quarter high from two under the ground to 24 over it: one bit each */
  readonly air = new Uint8Array(WIDE * WIDE * 12);
  constructor(soups: readonly ArrayLike<number>[]) {
    for (const pos of soups)
      for (let i = 0; i + 8 < pos.length; i += 9) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = Array.from({ length: 9 }, (_, k) => pos[i + k]);
        if (Math.abs(ax) > HALF - 1 || Math.abs(az) > HALF - 1) continue;
        const g = ground(ax, az);
        if (Math.min(ay, by, cy) > g + 40 || Math.max(ay, by, cy) < g - 6) continue;
        const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az];
        const ny = uz * vx - ux * vz;
        const len = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx) || 1;
        const up = ny / len > 0.3;
        const long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(cx - bx, cy - by, cz - bz));
        const n = Math.max(1, Math.ceil(long / 0.11));
        for (let p = 0; p <= n; p++)
          for (let q = 0; q <= n - p; q++) {
            const [x, y, z] = [ax + (ux * p + vx * q) / n, ay + (uy * p + vy * q) / n, az + (uz * p + vz * q) / n];
            const c = cell(x, z);
            if (c < 0 || c >= WIDE * WIDE) continue;
            if (up) this.addFloor(c, y);
            const f = floorAt(x, z);
            const base = Number.isNaN(f) ? ground(x, z) : f;
            const h = y - base;
            if (h > 0.5 && h < 1.5 && !Number.isNaN(f)) this.solid[c] = 1;
            const k = Math.floor((y - ground(x, z) + 2) / 0.25);
            if (k >= 0 && k < 96) this.air[c * 12 + (k >> 3)] |= 1 << (k & 7);
          }
      }
  }
  private addFloor(c: number, y: number) {
    for (let k = 0; k < 8; k++) {
      const v = this.floors[c * 8 + k];
      if (Math.abs(v - y) < 0.05) return;
      if (Number.isNaN(v)) {
        this.floors[c * 8 + k] = y;
        return;
      }
    }
  }
  /** How far the feet are from the nearest floor drawn there, or from the land where there is no water and no rock. */
  off(x: number, y: number, z: number) {
    let best = Infinity;
    const c0 = cell(x, z);
    for (const c of [c0, c0 - 1, c0 + 1, c0 - WIDE, c0 + WIDE])
      for (let k = 0; k < 8; k++) {
        const v = this.floors[c * 8 + k];
        if (!Number.isNaN(v)) best = Math.min(best, Math.abs(v - y));
      }
    const [cx, cz] = CASTLE;
    const d = Math.hypot(x - cx, z - cz);
    const land = riverNear(x, z) > 1.8 && d < edge(Math.atan2(x - cx, z - cz)) - 0.3 && d > 21.5;
    if (land) best = Math.min(best, Math.abs(ground(x, z) - y));
    return best;
  }
  /** Whether anything drawn is in a ball round a point: a box of the air map counts when its middle is in the ball. */
  filled(x: number, y: number, z: number, r: number) {
    const k = Math.ceil(r / CELL) + 1;
    const [i0, j0] = [Math.floor((x + HALF) / CELL), Math.floor((z + HALF) / CELL)];
    for (let q = -k; q <= k; q++)
      for (let p = -k; p <= k; p++) {
        const [mx, mz] = [(i0 + p + 0.5) * CELL - HALF, (j0 + q + 0.5) * CELL - HALF];
        const flat = (mx - x) ** 2 + (mz - z) ** 2;
        if (flat > r * r) continue;
        const c = (j0 + q) * WIDE + i0 + p;
        const g = ground(mx, mz);
        const [b0, b1] = [Math.floor((y - r - g + 2) / 0.25), Math.floor((y + r - g + 2) / 0.25)];
        for (let b = Math.max(0, b0); b <= Math.min(95, b1); b++) {
          const my = g - 2 + (b + 0.5) * 0.25;
          if (flat + (my - y) ** 2 > r * r) continue;
          if (this.air[c * 12 + (b >> 3)] & (1 << (b & 7))) return true;
        }
      }
    return false;
  }
}

const TIMES = (w: Walker, many = 60) => Array.from({ length: many }, (_, i) => (i / many) * w.round + 0.13);
const label = (w: Walker) => `${w.id} ${w.kind}`;

/** Ground under each step: the feet on a floor that is drawn, at every moment of the round. */
export function groundFaults(d: Drawn, all: Walker[]): string[] {
  const out: string[] = [];
  for (const w of all) {
    if (w.flies) continue;
    for (const t of TIMES(w)) {
      const p = outAt(w, t);
      if (p.shown <= 0) continue;
      const zone = zoneAt(p.x, p.z);
      // A step's height on stairs and in a gateway, and over the low rim round the court.
      const tol = zone === "stair" || zone === "gate" ? 0.62 : zone === "court" ? 0.4 : 0.25;
      const off = d.off(p.x, p.y, p.z);
      if (!(off <= tol)) {
        out.push(`${label(w)}: ${off.toFixed(2)} off the floor at ${p.x.toFixed(1)},${p.z.toFixed(1)} (${zone})`);
        break;
      }
    }
  }
  return out;
}
// A noble house's lot holds its low terrace and garden too: its walls are in what is drawn.
const HOUSES = [...LOTS, ...LANDMARKS];
/** Through nothing: no house, nothing solid between knee and chest, at any moment. */
export function wallFaults(d: Drawn, all: Walker[]): string[] {
  const out: string[] = [];
  for (const w of all) {
    if (w.flies) continue;
    for (const t of TIMES(w)) {
      const p = outAt(w, t);
      if (p.shown <= 0) continue;
      const house = HOUSES.find((l) => Math.abs(l.x - p.x) < 7 && Math.abs(l.z - p.z) < 7 && reach(l, p.x, p.z) < 0.02);
      // Who stands on something over the street (the station's steps and platforms) has the street's solids at
      // their knees by right: tests/sky-life-deck.test.ts holds their bodies against what is drawn there.
      const raised = p.y > floorAt(p.x, p.z) + 0.1;
      if (house || (!raised && d.solid[cell(p.x, p.z)])) {
        out.push(`${label(w)}: in ${house ? "a house" : "something drawn"} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
        break;
      }
    }
  }
  return out;
}
/** A flyer touches nothing: no wall, roof, lamp or line; not the train's rails, not the balloon's round; no other flyer. */
export function airFaults(d: Drawn, flyers: Walker[], times = 40): string[] {
  const out: string[] = [];
  const bad = new Set<string>();
  for (const w of flyers)
    for (const t of TIMES(w, times)) {
      const p = outAt(w, t);
      if (p.shown <= 0 || bad.has(w.id)) continue;
      // A fairy is some 0.3 round its middle with its wings; sitting, only its seat touches.
      const r = p.move === "perch" ? 0.18 : 0.3;
      const say = (what: string) => {
        bad.add(w.id);
        out.push(`${label(w)}: ${what} at ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)} (${p.move})`);
      };
      if (d.filled(p.x, p.y, p.z, r)) say("touches something drawn");
      else if (Math.hypot(p.x, p.z) > BALLOON_R + 1 && p.y > 7.6) say("is where the balloon goes");
      else if (WASHING.some(({ a, b, y }) => {
        const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
        const f = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / (dx * dx + dz * dz)));
        const yy = y - Math.sin(f * Math.PI) * 0.6;
        return Math.hypot(a[0] + dx * f - p.x, a[1] + dz * f - p.z) < 0.4 && p.y > yy - 0.8 && p.y < yy + 0.4;
      }))
        say("is in a line of washing");
      else
        for (let i = 0; i < RAIL_N; i += 4) {
          const q = RAIL[i];
          if (Math.abs(q.x - p.x) < 2.6 && Math.abs(q.z - p.z) < 2.6 && Math.hypot(q.x - p.x, q.z - p.z) < 2.4 && p.y > q.y - 1.5 && p.y < q.y + 4.2) {
            say("is where the train goes");
            break;
          }
        }
    }
  // And not in each other, at the same moments.
  for (let k = 0; k < 24; k++) {
    const t = k * 7.3 + 0.4;
    const ps = flyers.map((w) => ({ w, p: outAt(w, t) })).filter(({ p }) => p.shown > 0);
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++) {
        const [a, b] = [ps[i].p, ps[j].p];
        if (Math.abs(a.x - b.x) > 0.5 || Math.abs(a.z - b.z) > 0.5) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.42 && !bad.has(ps[i].w.id)) {
          bad.add(ps[i].w.id);
          out.push(`${label(ps[i].w)}: in ${ps[j].w.id} at ${t.toFixed(1)} s`);
        }
      }
  }
  return out;
}
/** Nobody walks through whoever they go with, nor stands in another of their group. */
export function companionFaults(all: Walker[]): string[] {
  const out: string[] = [];
  const by = new Map(all.map((w) => [w.id, w]));
  for (const w of all) {
    const g = w.together;
    if (!g || g.lead === w.id) continue;
    const lead = by.get(g.lead);
    if (!lead) continue;
    for (let t = 0; t < w.round; t += 0.37) {
      const [p, q] = [outAt(w, t), outAt(lead, t)];
      if (p.shown <= 0 || q.shown <= 0) continue;
      // Those who meet at a door are together there; on their ways there they are strangers to each other.
      if (!g.moving && (stepAt(w, t)[0] !== 2 || stepAt(lead, t)[0] !== 2)) continue;
      const gap = Math.hypot(p.x - q.x, p.z - q.z, w.flies !== lead.flies ? 0 : p.y - q.y);
      const need = w.flies !== lead.flies ? (Math.abs(p.y - q.y) > 0.9 ? 0 : 0.45) : 0.32;
      if (gap < need) {
        out.push(`${label(w)} (${g.doing}): ${gap.toFixed(2)} from ${lead.id} at ${t.toFixed(1)} s`);
        break;
      }
    }
  }
  return out;
}
/** Both ends are there, the way begins and ends at them, and what is said is true on the way there and on the way back. */
export function sayFaults(all: Walker[], now: Now, name: (id: string) => string | undefined = () => undefined): string[] {
  const out: string[] = [];
  for (const w of all) {
    for (const [i, e] of w.ends.entries()) {
      const there =
        e.kind === "lamp" ? !!LAMPS[+e.id.replace("lamp ", "")] : !!BUILDING[e.id] || !!SPOT[e.id] || e.id === "castle";
      const n = i ? w.pts.length - 3 : 0;
      const far = Math.hypot(w.pts[n] - e.x, w.pts[n + 1] - e.z);
      // The first point is the door; the last may be one's own place by it, or the edge of a wide place.
      const most = i ? (e.kind === "building" ? 3.1 : 6) : 1.8;
      if (!there || far > most) out.push(`${label(w)}: end ${e.id} ${there ? `is ${far.toFixed(1)} off` : "isn't there"}`);
    }
    const k = KINDS.find((x) => x.id === w.kind);
    if (k && !fits(k, now)) out.push(`${label(w)}: not a kind for ${now.hour} o'clock in ${now.weather}`);
    // There, and back: the words of each half of the round.
    const home = w.on?.back ?? 3;
    const halves = [0, 1].map((h) => {
      let t = (1 - w.phase) * w.round + 0.01;
      for (let j = 0; j < (h ? home : 1); j++) t += w.steps[j].secs;
      return outAt(w, t);
    });
    const [go, back] = halves.map((p) => p.say(name));
    for (const s of [go, back])
      if (/[{}]|undefined|NaN/.test(s) || s.length > 170 || s.length < 12) out.push(`${label(w)}: "${s}"`);
    if (w.steps.length >= 4 && !(w.steps[0] as { shown?: unknown }).shown && go === back && !w.together) out.push(`${label(w)}: says the same both ways: "${go}"`);
    // The names of the ends are the register's: told apart here by marks round them.
    const marked = [outAt(w, (1 - w.phase) * w.round + 0.01 + w.steps[0].secs).say((id) => `<${id}>`)];
    if (!w.together && w.kind !== "books" && !w.ends.some((e) => marked[0].includes(`<${e.id}>`))) out.push(`${label(w)}: "${go}" names neither end`);
  }
  return out;
}
/** No jump, no turn at a blow, when a step ends or a round begins again. */
export function jumpFaults(all: Walker[]): string[] {
  const out: string[] = [];
  for (const w of all) {
    let at = (1 - w.phase) * w.round;
    const ends = [at, ...w.steps.map((s) => (at += s.secs))];
    for (const [n, e] of ends.entries()) {
      const [p, q] = [outAt(w, e - 0.003), outAt(w, e + 0.003)];
      if (p.shown <= 0.02 || q.shown <= 0.02) continue;
      const jump = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      const turn = Math.abs(Math.atan2(Math.sin(p.face - q.face), Math.cos(p.face - q.face)));
      if (jump > 0.05 || turn > 0.35) {
        out.push(`${label(w)}: ${jump > 0.05 ? `jumps ${jump.toFixed(2)}` : `turns ${turn.toFixed(2)}`} at the end of step ${n}`);
        break;
      }
    }
  }
  return out;
}
/** The most a foot that is flat on the floor moves in 0.012 s, in the middle of somebody's first way. */
function slideOf(w: Walker, at: (w: Walker, t: number) => Out, many = 24): number {
  const look = lookOf({ id: w.book, people: w.people });
  const u = unitOf(look, STREET);
  const step = w.steps.findIndex((s) => s.go);
  let t = (1 - w.phase) * w.round;
  for (let j = 0; j < step; j++) t += w.steps[j].secs;
  const secs = w.steps[step].secs;
  if (secs < 3) return 0;
  let worst = 0;
  for (let k = 0; k < many; k++) {
    const t0 = t + secs * (0.25 + (k * 0.48) / many);
    // Only where the way goes straight on and the body faces the way it goes: on a bend a foot turns where it
    // stands, as real ones do.
    const [p0, p1] = [at(w, t0), at(w, t0 + 0.012)];
    const goes = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    if (Math.abs(Math.atan2(Math.sin(p1.face - p0.face), Math.cos(p1.face - p0.face))) > 0.002) continue;
    if (Math.abs(Math.atan2(Math.sin(goes - p0.face), Math.cos(goes - p0.face))) > 0.004) continue;
    const feet = [p0, p1].map((p) => {
      const pose = p.pose(look);
      const [s, c] = [Math.sin(p.face), Math.cos(p.face)];
      return [0, 1].map((i) => {
        const f = limbs(look.build, pose, i as 0 | 1).leg;
        const [fw, rt, upv] = f[f.length - 1];
        return { x: p.x + (fw * s - rt * c) * u, z: p.z + (fw * c + rt * s) * u, up: upv * u, tip: pose.tip[i] };
      });
    });
    for (const i of [0, 1]) {
      const [a, b] = [feet[0][i], feet[1][i]];
      // Flat on the floor: the ankle as high as standing, and the foot not rolling over its heel or toes.
      const low = (look.build.ankle + 0.003) * u;
      if (a.up > low || b.up > low || Math.abs(a.tip) > 1e-4 || Math.abs(b.tip) > 1e-4) continue;
      worst = Math.max(worst, Math.hypot(a.x - b.x, a.z - b.z));
    }
  }
  return worst;
}
/** Somebody of the same people walking dead straight at the same pace: how much the body's own step lets a foot go. */
const straight = new Map<string, number>();
function bodyOwn(w: Walker): number {
  const key = `${w.people} ${w.speed.toFixed(2)} ${w.book} ${w.steps.find((x) => x.go)?.prop}`;
  let v = straight.get(key);
  if (v === undefined) {
    const pts = Float32Array.from(Array.from({ length: 21 }, (_, i) => [i * 2, 0, 5]).flat());
    const gone = Float32Array.from({ length: 21 }, (_, i) => i * 2);
    const go = 40 / w.speed;
    const s: Walker = prepare({
      ...w,
      ...{ pts, gone, long: 40, lag: 0, side: 0, phase: 0, round: 8 + 2 * go, together: undefined },
      steps: [
        { go: false, s: 0, secs: 4, act: "wait", prop: null, face: 0 },
        { go: true, a: 0, b: 40, secs: go, prop: (w.steps.find((x) => x.go)?.prop ?? null) },
        { go: false, s: 40, secs: 4, act: "wait", prop: null, face: 0 },
        { go: true, a: 40, b: 0, secs: go, prop: null },
      ],
    });
    // Every moment of several steps: the most the body's own step lets a foot go, wherever in the step.
    v = slideOf(s, outAt, 400);
    straight.set(key, v);
  }
  return v;
}
/**
 * Feet don't slide: a foot flat on the floor stays where it is while the body walks on over it. The body's own
 * step is measured on a dead straight walk of the same one at the same pace; the way may add nothing to it.
 */
export function slideFaults(all: Walker[], at: (w: Walker, t: number) => Out = outAt, many = 60): string[] {
  const out: string[] = [];
  for (const w of all.filter((x) => !x.flies && !x.pair).slice(0, many)) {
    const [mine, own] = [slideOf(w, at), bodyOwn(w)];
    if (mine > own + 0.0004) out.push(`${label(w)}: a foot on the floor slides ${mine.toFixed(4)} in 0.012 s, its body alone ${own.toFixed(4)} (side ${w.side}, ${w.steps.find((x) => x.go)?.prop}, ${w.together?.doing ?? ""})`);
  }
  return out;
}
/** How many of them are outdoors at a moment, and how many of those fly. */
export function counted(all: Walker[], t = 31.7) {
  let [walk, fly] = [0, 0];
  for (const w of all) {
    const p = outAt(w, t);
    if (p.shown <= 0) continue;
    if (w.flies) fly++;
    else walk++;
  }
  return { walk, fly, all: walk + fly };
}
export { stepAt, streetPose };

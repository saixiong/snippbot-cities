/**
 * Follow the lava: one long way for the eye, from the fall through every contraption of the right arm to the bed.
 * It is worked out from `RUNS`, the one list of where the lava goes, so a trough that is moved takes the ride with it.
 * Then it is bent until nothing solid is near it, and made round. Numbers only: `mount.ts` holds the camera.
 */
import { clamp, curve, mix, type P3 } from "./base";
import { room } from "./camera";
import { HEART, RUNS, SPOUTS } from "./lava";
import { BED, on, SPOT } from "./stone";

/** Where the ride goes slowly, in turn. The last one is no place: it is where the lava ends. */
export const STOPS = [
  ...["dippers", "highpot", "hammers", "crusher", "smelter", "cutter"],
  ...["engine", "sluice", "bed"],
] as const;
export type Stop = (typeof STOPS)[number];
export interface Way {
  /** a point for every `EVEN` units */
  eye: P3[];
  look: P3[];
  long: number;
  stops: { id: Stop; s: number }[];
}
const EVEN = 1;
/** Nothing solid comes nearer to the eye than this. */
export const CLEAR = 1.7;
const run = (id: string) => {
  const r = RUNS.find((q) => q.id === id);
  if (!r) throw new Error(`No run ${id}`);
  return r.pts;
};

interface Mark {
  eye: P3;
  look: P3;
  stop?: Stop;
}
/** The points the ride is hung on: over each trough, and round the front of each contraption. */
const marks = (): Mark[] => {
  const out: Mark[] = [
    { eye: [17, 152, 26], look: [0, 122, 0] },
    { eye: [24, 128, 33], look: [0, 94, 0] },
    { eye: [25, 105, 33], look: [0, 72, 0], stop: "dippers" },
    { eye: [17, 94, 20], look: [0, 74, -4] },
    { eye: [9.5, 86, 4], look: [0, 71, -20] },
  ];
  const chain = STOPS.slice(1, 8);
  let last = "lip";
  for (const id of chain) {
    const s = SPOT[id];
    const h = HEART[id];
    const pts = run(`${last} to ${id}`);
    // Over the trough and a little to the side of the hole, so that one sees the lava and not only its lid.
    const many = Math.max(1, Math.round(pts.length / 13));
    for (let i = 1; i <= many; i++) {
      const p = pts[Math.floor((i / (many + 1)) * (pts.length - 1))];
      const q =
        pts[
          Math.min(
            pts.length - 1,
            Math.floor((i / (many + 1)) * (pts.length - 1)) + 14,
          )
        ];
      if (Math.hypot(p[0] - s.x, p[2] - s.z) < s.room + 5) continue;
      // From the big engine it goes on from where one stood back to see it, and not back in under its beam.
      const e = SPOT.engine;
      if (last === "engine" && Math.hypot(p[0] - e.x, p[2] - e.z) < 27)
        continue;
      out.push({
        eye: [p[0], p[1] + 5.2, p[2]],
        look: [q[0], q[1] - 0.6, q[2]],
      });
    }
    const off = s.room + (id === "sluice" ? 15 : 12);
    const up = h.hi - s.y + (id === "sluice" ? 6 : 6.5);
    // The engine is the widest of them, and its lava comes in from both sides.
    const wide = id === "engine";
    out.push({
      eye: wide ? on(s, 9, 23, 25) : on(s, 0, up, off),
      look: wide ? on(s, 0, 13, 2) : [h.x, mix(h.lo, h.hi, 0.6), h.z],
      stop: id,
    });
    last = id;
  }
  // Over the edge, and down before the spouts to where it all ends.
  const m = SPOUTS[3];
  out.push(
    { eye: [m[0] + 7, m[1] + 2, m[2] + 27], look: [m[0], m[1] - 6, m[2]] },
    { eye: [m[0] + 12, m[1] - 26, m[2] + 30], look: [m[0], m[1] - 36, m[2]] },
    {
      eye: [m[0] + 13, m[1] - 52, m[2] + 27],
      look: [m[0], m[1] - 62, m[2] - 4],
    },
    {
      ...{
        eye: [m[0] + 12, BED + 15, m[2] + 21],
        look: [m[0] - 2, BED + 5, m[2] - 9],
      },
      stop: "bed",
    },
  );
  return out;
};
const away = (p: P3): P3 => {
  const e = 0.35;
  const g = [0, 1, 2].map((k) => {
    const [a, b] = [[...p], [...p]] as [P3, P3];
    a[k] += e;
    b[k] -= e;
    return room(...a).off - room(...b).off;
  });
  const l = Math.hypot(...g);
  return l > 1e-6 ? (g.map((v) => v / l) as P3) : [0, 1, 0];
};
/** Each point goes halfway to the middle of its neighbours. The ends stay. */
const rounder = (pts: P3[], times: number) => {
  for (let n = 0; n < times; n++) {
    const was = pts.map((p) => [...p]);
    for (let i = 1; i < pts.length - 1; i++)
      for (let k = 0; k < 3; k++)
        pts[i][k] = was[i][k] / 2 + (was[i - 1][k] + was[i + 1][k]) / 4;
  }
};
/** The same line, with its points `EVEN` apart, and what else goes with each of them. */
const evenly = (pts: P3[], more: P3[]) => {
  const long = [0];
  for (let i = 1; i < pts.length; i++)
    long.push(
      long[i - 1] + Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k])),
    );
  const all = long[long.length - 1];
  const many = Math.round(all / EVEN);
  const at = (list: P3[], i: number, f: number) =>
    list[i].map((v, k) => mix(v, list[i + 1][k], f)) as P3;
  const [a, b]: [P3[], P3[]] = [[], []];
  let i = 0;
  for (let n = 0; n <= many; n++) {
    const want = (n / many) * all;
    while (i < long.length - 2 && long[i + 1] < want) i++;
    const f = clamp((want - long[i]) / (long[i + 1] - long[i] || 1));
    a.push(at(pts, i, f));
    b.push(at(more, i, f));
  }
  return { a, b };
};
function* plan(): Generator<undefined, Way> {
  const m = marks();
  const line = curve(
    m.map((q) => [...q.eye, ...q.look]),
    12,
  );
  let { a: eye, b: look } = evenly(
    line.map((q) => q.slice(0, 3) as P3),
    line.map((q) => q.slice(3) as P3),
  );
  // Pushed out of what is solid, then made round again, many times: it settles like a rope laid between the houses.
  for (let n = 0; n < 90; n++) {
    for (const p of eye.slice(1, -1)) {
      const need = CLEAR + 1.3 - room(...p).off;
      if (need <= 0) continue;
      const g = away(p);
      for (let k = 0; k < 3; k++) p[k] += g[k] * Math.min(need, 1.2);
    }
    rounder(eye, n < 80 ? 6 : 2);
    if (n % 15 === 14) ({ a: eye, b: look } = evenly(eye, look));
    yield;
  }
  ({ a: eye, b: look } = evenly(eye, look));
  rounder(look, 60);
  let s = 0;
  const stops = m
    .filter((q) => q.stop)
    .map((q) => {
      // Where it comes nearest to the point it was hung on, going forward only.
      let best = { d: Infinity, i: s };
      for (let i = s; i < eye.length; i++) {
        const d = Math.hypot(...eye[i].map((v, k) => v - q.eye[k]));
        if (d < best.d) best = { d, i };
      }
      s = best.i;
      return { id: q.stop!, s: best.i };
    });
  return { eye, look, long: eye.length - 1, stops };
}
let made: Way | null = null;
let work: Generator<undefined, Way> | null = null;
/** Works the way out a piece at a time, between two pictures, before anybody asks. Tells whether all of it is there. */
export const prepareWay = (): boolean => {
  if (made) return true;
  const step = (work ??= plan()).next();
  if (step.done) made = step.value;
  return !!made;
};
/** Worked out once. Whoever asks before it is ready waits for the rest: a quarter of a second at most. */
export const lavaWay = (): Way => {
  while (!prepareWay());
  return made!;
};

const [CRUISE, CREEP, RUSH] = [15, 1.25, 74];
/** One ride: how far it is, how fast it goes, and where it is asked to go. */
export class LavaRide {
  readonly way = lavaWay();
  s = 0;
  v = 0;
  private a = 0;
  paused = false;
  /** it goes there without looking round, then on as before */
  private to: number | null = null;

  /** Which contraption one is at, or on the way to. */
  get stop(): number {
    const { stops } = this.way;
    const s = this.to ?? this.s;
    const i = stops.findIndex((q, n) => {
      const next = stops[n + 1];
      return !next || s < q.s + Math.min(26, (next.s - q.s) * 0.45);
    });
    return i < 0 ? stops.length - 1 : i;
  }
  /** Whether it is there, and not still on the way to it. */
  get here() {
    return Math.abs(this.s - this.way.stops[this.stop].s) < 24;
  }
  get done() {
    return this.s >= this.way.long - 0.05;
  }
  skip(by: number) {
    const { stops } = this.way;
    let n = this.stop + by;
    // Back, when one is well past it, is back to this one first.
    if (by < 0 && this.to === null && this.s > stops[this.stop].s + 8) n++;
    this.to = stops[clamp(n, 0, stops.length - 1)].s;
  }
  private want() {
    if (this.to !== null) {
      const d = this.to - this.s;
      if (Math.abs(d) > 0.6) return clamp(d * 1.15, -RUSH, RUSH);
      this.to = null;
    }
    if (this.paused) return 0;
    let v = CRUISE;
    for (const q of this.way.stops) {
      const d = Math.abs(q.s - this.s) / 15;
      if (d < 1) v = Math.min(v, mix(CREEP, CRUISE, d * d * (3 - 2 * d)));
    }
    return Math.min(v, Math.max(0, (this.way.long - this.s) * 0.7));
  }
  step(dt: number) {
    // Two soft steps, so that neither its speed nor its change of speed ever jumps.
    const many = Math.max(1, Math.ceil(dt / 0.017));
    const h = dt / many;
    for (let i = 0; i < many; i++) {
      this.a += (this.want() - this.v - this.a) * (1 - Math.exp(-h * 7));
      this.v += this.a * (1 - Math.exp(-h * 3.4));
      this.s = clamp(this.s + this.v * h, 0, this.way.long);
    }
  }
  /** Straight there, for whoever wants less motion. */
  jump() {
    if (this.to === null) return;
    this.s = this.to;
    this.v = this.a = 0;
    this.to = null;
  }
  at(s = this.s): { eye: P3; look: P3 } {
    const { eye, look, long } = this.way;
    // Four points round it: a straight line between two would show as a tick at each of them.
    const soft = (list: P3[]) => {
      const x = clamp(s, 0, long);
      const i = Math.min(long - 1, Math.floor(x));
      const t = x - i;
      const P = (k: number) => list[clamp(i + k, 0, long)];
      const w = [
        (1 - t) ** 3 / 6,
        (3 * t ** 3 - 6 * t * t + 4) / 6,
        (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6,
        t ** 3 / 6,
      ];
      return [0, 1, 2].map((k) =>
        w.reduce((n, q, j) => n + q * P(j - 1)[k], 0),
      ) as P3;
    };
    return { eye: soft(eye), look: soft(look) };
  }
}

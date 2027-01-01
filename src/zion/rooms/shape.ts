/**
 * The true shape of a home: its floors, doors and windows, from the rock, bone or cloth it is made of. One pure
 * function, `shapeOf`; the outside draws the fronts from the same doors and windows, the inside its rooms from the floors.
 */
import { clamp, cos, dice, mix, sin, TAU, type P3 } from "../base";
import { ARENA, BOWL_BOX, inHollow, SEAT, SKULL } from "../dragon";
import { dipOf, fromSkin, onSkin, rimOf, ROCK, SKINS } from "../plan";
import { TENT } from "../ropes";
import { bandY, home, LAYERS, layerAt, place, rock, type Body } from "../stone";
import { crownY } from "./ground";
import { LIVED } from "../strewn";
import { great, type Floor, type HomeShape, type HomeSpec, type Opening, type Stuff, type XZ } from "./kinds";

/** How thick a floor is, and the least room a person needs over one. */
export const THICK = 0.36;
export const LEAST = 1.35;
/** Floors of a bone deck sit so far apart. */
const DECK = 2.05;

export const frameOf = (s: HomeSpec) => ({ at: [...s.sill] as P3, yaw: s.face });
/** From the home's frame to the canyon, and back. */
export const toWorld = (f: { at: P3; yaw: number }, [x, y, z]: P3): P3 => {
  const [c, s] = [cos(f.yaw), sin(f.yaw)];
  return [f.at[0] + x * c + z * s, f.at[1] + y, f.at[2] - x * s + z * c];
};
export const toLocal = (f: { at: P3; yaw: number }, p: P3): P3 => {
  const [c, s] = [cos(f.yaw), sin(f.yaw)];
  const [x, y, z] = [p[0] - f.at[0], p[1] - f.at[1], p[2] - f.at[2]];
  return [x * c - z * s, y, x * s + z * c];
};
export const dirToLocal = (f: { yaw: number }, d: P3): P3 => {
  const [c, s] = [cos(f.yaw), sin(f.yaw)];
  return [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c];
};

/** The convex hull of points, against the clock seen from above (x right, z towards the eye: so turning +x to -z). */
export const hull = (pts: XZ[]): XZ[] => {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cr = (o: XZ, a: XZ, b: XZ) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: XZ[] = [];
  for (const q of p) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-9) lo.pop();
    lo.push(q);
  }
  const hi: XZ[] = [];
  for (const q of [...p].reverse()) {
    while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 1e-9) hi.pop();
    hi.push(q);
  }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
};
/** Area of an outline, and how far a point is inside it (under 0: outside). */
export const area = (pts: XZ[]) => {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
};
export const depth = (pts: XZ[], x: number, z: number) => {
  // Works for either turning: the sign of the area says which side is in.
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
    s += a[0] * b[1] - b[0] * a[1];
  }
  const k = s > 0 ? 1 : -1;
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
    const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(ex, ez) || 1;
    // distance to the left of a→b (inside, for an outline turning with positive area)
    d = Math.min(d, (k * (ex * (z - a[1]) - ez * (x - a[0]))) / l);
  }
  return d;
};
export const middle = (pts: XZ[]): XZ => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
/** An outline grown or shrunk by so much on all sides (good enough for the convex ones here). */
export const grow = (pts: XZ[], by: number): XZ[] => {
  const [mx, mz] = middle(pts);
  return pts.map(([x, z]) => {
    const l = Math.hypot(x - mx, z - mz) || 1;
    return [x + ((x - mx) / l) * by, z + ((z - mz) / l) * by];
  });
};
const ring = (n: number, rx: number, rz: number, cx = 0, cz = 0, turn = 0): XZ[] =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * TAU;
    return [cx + cos(a) * rx, cz - sin(a) * rz];
  });

/** The beds of a body that cross the heights of a home, in its frame. */
const bedsOf = (b: Body, s: HomeSpec, lo: number, hi: number) => {
  const out: Floor["beds"] = [];
  let was = -1;
  for (let y = lo; y <= hi; y += 0.08) {
    const k = layerAt(bandY(b, s.sill[1] + y));
    if (k !== was && was >= 0) out.push({ y, tone: b.bands?.tone ?? LAYERS[k].tone, hard: LAYERS[k].hard });
    was = k;
  }
  return out;
};
const hardAt = (b: Body | undefined, s: HomeSpec, y: number) => (b ? LAYERS[layerAt(bandY(b, s.sill[1] + y))].hard : 0.5);

/**
 * Storeys: over the street from 0 up, under it down, each as high as the household can afford, snapped onto a bed of the
 * rock where one is near, so the floors follow the strata.
 */
const storeys = (s: Spec, beds: Floor["beds"], seed: number) => {
  const tall = (i: number) => mix(1.5, 1.95, dice(seed + i * 1.7) * 0.6 + s.wealth * 0.2);
  const snap = (y: number, from: number) => {
    const b = beds.find((q) => Math.abs(q.y - y) < 0.45 && Math.abs(q.y - from) - THICK >= LEAST + 0.12 && Math.abs(q.y - from) - THICK <= 2.2);
    return b ? b.y : y;
  };
  const ys: number[] = [0];
  for (let i = 1; i <= s.up - 1; i++) ys.push(snap(ys[i - 1] + tall(i) + THICK, ys[i - 1]));
  const top = ys[ys.length - 1] + tall(s.up);
  const under: number[] = [];
  for (let i = 0, y = 0; i < s.down; i++) under.unshift((y = snap(y - tall(-i - 1) - THICK, y)));
  const all = [...under, ...ys];
  return all.map((y, i) => ({ y, h: (i < all.length - 1 ? all[i + 1] - THICK : top) - y, under: y < -0.01 }));
};

/** A room cut in rock: a straight front, a back worn round, wider where the bed is soft. */
const carvedOutline = (w: number, d: number, front: number, soft: number, seed: number, even: number): XZ[] => {
  const pts: XZ[] = [];
  const W = w * (0.88 + 0.24 * soft);
  const D = d * (0.9 + 0.18 * soft);
  pts.push([-W / 2, front], [W / 2, front]);
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * Math.PI;
    const j = 1 + (dice(seed + i * 2.3) - 0.5) * 0.14 * (1 - even);
    pts.push([(W / 2) * cos(a) * j, front - D * Math.pow(sin(a), 0.45) * j - (t > 0 && t < 1 ? 0 : 0)]);
  }
  return hull(pts);
};

const bodyOf = (s: HomeSpec) => (s.rock && s.body !== undefined ? ROCK[s.rock]?.bodies[s.body] : undefined);
/** How far the cliff of a body stands out at a height, from where it is at the door: + is further out. */
const cliff = (b: Body, s: HomeSpec, y: number) => {
  const q = home(b, s.sill);
  const at = rock(b, q.a, s.sill[1] + y);
  const was = rock(b, q.a, s.sill[1]);
  return clamp(at - was, -2.2, 2.2);
};

function carved(s: Spec, seed: number): HomeShape {
  const b = bodyOf(s);
  const lo = -s.down * 2.6 - 1;
  const hi = s.up * 2.6 + 1;
  const beds = b ? bedsOf(b, s, lo, hi) : [];
  const ys = storeys(s, beds, seed);
  const frame = frameOf(s);
  // A Leaner's walls lean with the fallen tower; its floors were cut nearly level, and furniture stands on wedges.
  let lean: XZ = [0, 0];
  let slope: XZ = [0, 0];
  if (s.build === "leaner" && b?.tilt) {
    const d: P3 = [sin(b.tilt.a), 0, cos(b.tilt.a)];
    const l = [d[0] * cos(frame.yaw) - d[2] * sin(frame.yaw), d[0] * sin(frame.yaw) + d[2] * cos(frame.yaw)];
    const t = sin(b.tilt.by) / cos(b.tilt.by);
    lean = [l[0] * t, l[1] * t];
    const f = sin(Math.min(b.tilt.by, 0.13)) / cos(Math.min(b.tilt.by, 0.13));
    slope = [l[0] * f, l[1] * f];
  } else {
    // The beds wander up and down a little: so does a floor cut along one.
    slope = [(dice(seed + 4.1) - 0.5) * 0.06, (dice(seed + 4.3) - 0.5) * 0.05];
  }
  const t = 0.75 + 0.25 * s.wealth;
  const back = s.back ?? 1.4;
  // The front follows the cliff, but a floor stands at most so far out or in from the one below it, so a stair fits.
  let was = 0;
  const fronts = ys.map((q) => (b ? cliff(b, s, q.y + q.h / 2) : 0));
  const first = ys.findIndex((q) => !q.under);
  const steady = fronts.map(() => 0);
  for (let i = first; i < ys.length; i++) steady[i] = was = i === first ? fronts[i] : Math.max(was - 0.7, Math.min(was + 0.7, fronts[i]));
  was = fronts[first] ?? 0;
  for (let i = first - 1; i >= 0; i--) steady[i] = was = Math.max(was - 0.7, Math.min(was + 0.7, fronts[i]));
  const floors: Floor[] = ys.map((q, n) => {
    const mid = q.y + q.h / 2;
    const front = steady[n] - back - t;
    const soft = 1 - hardAt(b, s, mid);
    const pts = carvedOutline(s.wide, s.deep, front, soft, seed + n * 7.7, s.wealth / 2);
    // Each floor stands where its walls lean to.
    const off: XZ = [lean[0] * q.y, lean[1] * q.y];
    return {
      ...{ n, y: q.y, h: q.h, pts: pts.map(([x, z]) => [x + off[0], z + off[1]] as XZ), slope, lean, wall: t },
      ...{ stuff: "rock" as Stuff, under: q.under, open: false, round: false, beds },
    };
  });
  const windows: Opening[] = [];
  const doors: Opening[] = [];
  for (const f of floors) {
    const front = Math.max(...f.pts.map((p) => p[1]));
    const W = Math.max(...f.pts.map((p) => p[0])) - Math.min(...f.pts.map((p) => p[0]));
    const off = f.pts.reduce((a, p) => a + p[0], 0) / f.pts.length;
    const fy = f.y + f.slope[1] * front;
    if (f.under) continue;
    const many = Math.max(1, Math.min(4, Math.floor(W / 2.4) + (s.wealth > 1 ? 1 : 0) - (f.n === floors.findIndex((x) => !x.under) ? 1 : 0)));
    for (let i = 0; i < many; i++) {
      const u = many === 1 ? (dice(seed + f.n) < 0.5 ? -0.28 : 0.28) : mix(-0.36, 0.36, i / (many - 1));
      let x = off + u * W;
      if (f.n === floors.findIndex((q) => !q.under) && Math.abs(x) < 1.2) x = x < 0 ? -1.4 : 1.4;
      windows.push({ at: [x, fy + 0.55 + f.h * 0.12, front + f.wall], w: mix(0.7, 1.15, dice(seed + i * 3 + f.n)), h: mix(0.75, 1.05, dice(seed + i * 5 + f.n)), out: [0, 0, 1], floor: f.n, glazed: dice(seed + i * 9 + f.n) < 0.45 ? "shell" : dice(seed + i + f.n) < 0.7 ? "shutter" : "open" });
    }
  }
  const street = floors.find((f) => !f.under)!;
  const sf = Math.max(...street.pts.map((p) => p[1]));
  doors.push({ at: [0, 0, sf + street.wall], w: mix(0.85, 1.25, s.wealth / 2), h: Math.min(street.h - 0.1, 1.25 + 0.2 * s.wealth), out: [0, 0, 1], floor: street.n, glazed: "open" });
  return { id: s.id, build: s.build, frame, floors, doors, windows, plumb: false, roost: [s.wide * 0.3, floors[floors.length - 1].y + floors[floors.length - 1].h + 0.4, -s.deep * 0.6] };
}

/**
 * Entered from a crown, going down: a Nod (a plumb line in every room), a needle's one family, a Leaner (its walls lean
 * with the fallen tower, its floors cut nearly level). Each floor is the block's own section at its height, the share of
 * it round the door's side (the sector `wide` takes at the door's distance from the axis; the whole of it if that is
 * half the block or more), less the thickness of the walls. It goes down as long as there is room to live.
 */
function fromCrown(s: Spec, seed: number): HomeShape {
  const b = bodyOf(s)!;
  const frame = frameOf(s);
  const q = home(b, s.sill);
  const wall = 0.85;
  const rimR = rock(b, q.a, s.sill[1] - 1);
  const half = Math.min(Math.PI, s.wide / 2 / Math.max(1, rimR));
  const whole = half >= Math.PI * 0.75;
  // A Leaner: lean and a gentle slope along the way it fell.
  let lean: XZ = [0, 0];
  let slope: XZ = [0, 0];
  if (s.build === "leaner" && b.tilt) {
    const d: P3 = [sin(b.tilt.a), 0, cos(b.tilt.a)];
    const l = dirToLocal(frame, d);
    const t = sin(b.tilt.by) / cos(b.tilt.by);
    lean = [l[0] * t, l[2] * t];
    const f = sin(Math.min(b.tilt.by, 0.13)) / cos(Math.min(b.tilt.by, 0.13));
    slope = [l[0] * f, l[2] * f];
  }
  // The crown over the door's side: the top floor's ceiling stays under its lowest point.
  let crown = 0;
  for (let i = 0; i <= 8; i++) {
    const a = q.a + (whole ? (i / 8) * TAU : mix(-half, half, i / 8));
    for (const f of [0.2, 0.6, 0.9]) {
      const R = rock(b, a, Math.min(b.top, s.sill[1]));
      const p = place(b, [sin(a) * R * f, 0, cos(a) * R * f]);
      const y = crownY(b, p[0], p[2]);
      if (Number.isFinite(y)) crown = Math.min(crown, y - s.sill[1]);
    }
  }
  const beds = bedsOf(b, s, crown - s.down * 2.6 - 3, 1);
  const floors: Floor[] = [];
  let y = crown - 0.35;
  for (let i = 0; i < s.down; i++) {
    const h = mix(1.5, 1.85, dice(seed + i));
    const fy = y - THICK - h;
    const at = s.sill[1] + fy + h / 2;
    if (at < b.lo + 1.5) break;
    // The section at this height, in the home's frame.
    // Out to the rim less the wall, in from it as deep as the home goes (the core stays solid), its share of the round.
    const pts: XZ[] = [];
    const n = whole ? 16 : 9;
    for (let k = 0; k < n; k++) {
      const a = q.a + (whole ? (k / n) * TAU : mix(-half, half, k / (n - 1)));
      const R = rock(b, a, at) - wall;
      if (R < 0.6) continue;
      pts.push(toXZ(toLocal(frame, place(b, [sin(a) * R, at, cos(a) * R]))));
      const r0 = Math.max(0, R - s.deep);
      if (!whole && (k === 0 || k === n - 1)) pts.push(toXZ(toLocal(frame, place(b, [sin(a) * r0, at, cos(a) * r0]))));
    }
    const out = hull(pts).map(([x, z]) => [x - lean[0] * (fy + h / 2), z - lean[1] * (fy + h / 2)] as XZ);
    if (out.length < 3 || area(out) < 4.5) break;
    floors.unshift({ n: 0, y: fy, h, pts: out, slope, lean, wall, stuff: "rock", under: true, open: false, round: false, beds });
    y = fy;
  }
  floors.forEach((f, i) => (f.n = i));
  // Windows on the block's face, out the way the rooms lie.
  const windows: Opening[] = floors.flatMap((f) =>
    (whole ? [0, 2.1, 4.2] : [-half * 0.5, half * 0.5]).map((da, k) => {
      const a = q.a + da;
      const at = s.sill[1] + f.y + f.h * 0.55;
      const R = rock(b, a, at);
      const p = toLocal(frame, place(b, [sin(a) * R, at, cos(a) * R]));
      const o = dirToLocal(frame, [sin(a), 0, cos(a)]);
      return { at: [p[0] - lean[0] * 0, f.y + f.h * 0.55, p[2]] as P3, w: 0.8, h: 0.9, out: o, floor: f.n, glazed: (dice(seed + f.n * 3 + k) < 0.5 ? "shell" : "shutter") as Opening["glazed"] };
    }),
  );
  const top = floors[floors.length - 1];
  // A hatch with a little stair house over it: the door on the crown.
  const doors: Opening[] = [{ at: [0, 0, 0.3], w: 0.9, h: 1.3, out: [0, 0, 1], floor: top?.n ?? 0, glazed: "open" }];
  return { id: s.id, build: s.build, frame, floors, doors, windows, plumb: s.build === "nod", roost: [0.8, 1.6, -0.5] };
}
const toXZ = (p: P3): XZ => [p[0], p[2]];

/** A cabin slung off the rim: a ladder down from the street to its upper floor, the rest hanging under it. */
function hung(s: Spec, seed: number): HomeShape {
  const frame = frameOf(s);
  const gapZ = 1.1;
  const [W, D] = [s.wide, s.deep];
  const pts: XZ[] = [[-W / 2, -gapZ], [W / 2, -gapZ], [W / 2, -gapZ - D], [-W / 2, -gapZ - D]];
  const floors: Floor[] = [];
  let y = -0.5;
  for (let i = 0; i < s.down; i++) {
    const h = mix(1.4, 1.65, dice(seed + i));
    y -= h + THICK;
    floors.unshift({ n: 0, y, h, pts: pts.map((p) => [...p] as XZ), slope: [0, 0], lean: [0, 0], wall: 0.12, stuff: dice(seed + 3) < 0.5 ? "plank" : "hide", under: true, open: false, round: false, beds: [] });
  }
  floors.forEach((f, i) => (f.n = i));
  const windows: Opening[] = floors.flatMap((f) => [
    { at: [-W * 0.25, f.y + 0.75, -gapZ - D - 0.06] as P3, w: 0.8, h: 0.7, out: [0, 0, -1] as P3, floor: f.n, glazed: "skin" as const },
    { at: [W * 0.25, f.y + 0.75, -gapZ - D - 0.06] as P3, w: 0.8, h: 0.7, out: [0, 0, -1] as P3, floor: f.n, glazed: "shutter" as const },
    { at: [W / 2 + 0.06, f.y + 0.75, -gapZ - D / 2] as P3, w: 0.7, h: 0.6, out: [1, 0, 0] as P3, floor: f.n, glazed: "open" as const },
    { at: [-W / 2 - 0.06, f.y + 0.75, -gapZ - D / 2] as P3, w: 0.7, h: 0.6, out: [-1, 0, 0] as P3, floor: f.n, glazed: "skin" as const },
  ]);
  const top = floors[floors.length - 1];
  const doors: Opening[] = [{ at: [0, top.y, -gapZ + 0.06], w: 0.8, h: 1.2, out: [0, 0, 1], floor: top.n, glazed: "open" }];
  return { id: s.id, build: "hung", frame, floors, doors, windows, plumb: false, sway: { pivot: [0, 2.4, -gapZ - D / 2], amp: 0.018 + dice(seed) * 0.012, period: 4.5 + dice(seed + 1) * 2 } };
}

/** A small peaked tent on a crown: one round floor of cloth on poles. */
function tent(s: Spec, seed: number): HomeShape {
  const frame = frameOf(s);
  const r = s.wide / 2;
  const pts = ring(8, r, r * 0.92, 0, -r - 0.2, dice(seed) * 0.4);
  const floors: Floor[] = [{ n: 0, y: 0.1, h: 1.7 + r * 0.35, pts, slope: [0, 0], lean: [0, 0], wall: 0.05, stuff: "cloth", under: false, open: false, round: true, beds: [] }];
  const doors: Opening[] = [{ at: [0, 0.1, -0.2 - r * 0.08], w: 1, h: 1.3, out: [0, 0, 1], floor: 0, glazed: "open" }];
  const windows: Opening[] = [0.9, 2.2, 4.1].map((a, i) => ({ at: [sin(a) * r, 1.1, -r - 0.2 + cos(a) * r] as P3, w: 0.6, h: 0.45, out: [sin(a), 0, cos(a)] as P3, floor: 0, glazed: (i % 2 ? "skin" : "open") as Opening["glazed"] }));
  return { id: s.id, build: "tent", frame, floors, doors, windows, plumb: false, billow: 0.6 + dice(seed) * 0.5 };
}

/** Round walls of clay or hide: a kettle kitchen bulging from the rock, or a bell house at the tide line. */
function roundHouse(s: Spec, seed: number): HomeShape {
  const frame = frameOf(s);
  const bell = s.build === "bell";
  const r = s.wide / 2;
  const ys = storeys({ ...s, up: s.up, down: s.down }, [], seed);
  const floors: Floor[] = ys.map((q, n) => {
    // A bell narrows as it rises; a kettle is fattest in its middle floor.
    const k = bell ? (q.under ? 1.05 : 1 - 0.16 * (q.y / 2)) : n === Math.floor(ys.length / 2) ? 1.06 : 0.94;
    const R = Math.max(1.6, r * k);
    return { n, y: q.y, h: q.h, pts: ring(12, R, R, 0, -r, dice(seed + n) * 0.5), slope: [0, 0], lean: [0, 0], wall: bell ? 0.4 : 0.5, stuff: (bell ? "shell" : "clay") as Stuff, under: q.under, open: false, round: true, beds: [] };
  });
  const windows: Opening[] = floors
    .filter((f) => !f.under)
    .flatMap((f) =>
      [-0.75, 0.75, 1.25, -1.25].slice(0, bell ? 2 : 4).map((a, i) => {
        const R = Math.max(...f.pts.map((p) => Math.hypot(p[0], p[1] + r))) + f.wall;
        return { at: [sin(a) * R, f.y + 0.7, -r + cos(a) * R] as P3, w: bell ? 0.55 : 0.8, h: bell ? 0.55 : 0.75, out: [sin(a), 0, cos(a)] as P3, floor: f.n, glazed: (bell ? "shell" : i % 2 ? "shutter" : "open") as Opening["glazed"] };
      }),
    );
  const street = floors.find((f) => !f.under)!;
  // A bell's door is sealed against the fog: a hatch with a wheel; a kettle's is wide for barrels.
  const doors: Opening[] = [{ at: [0, street.y, 0], w: bell ? 0.8 : 1.3, h: bell ? 1.15 : 1.35, out: [0, 0, 1], floor: street.n, glazed: bell ? "shutter" : "open" }];
  return { id: s.id, build: s.build, frame, floors, doors, windows, plumb: false, roost: [r * 0.4, floors[floors.length - 1].y + floors[floors.length - 1].h + 0.5, -r] };
}

/** A rookery on a crown: broad, wide sliding doors on the side over the drop, a perch open to the sky on top. */
function rookery(s: Spec, seed: number, perch = true): HomeShape {
  const frame = frameOf(s);
  const [W, D] = [s.wide, s.deep];
  const pts: XZ[] = [[-W / 2, 0], [W / 2, 0], [W / 2, -D], [-W / 2, -D]];
  const ys = storeys({ ...s, up: s.up, down: 0 }, [], seed);
  const floors: Floor[] = ys.map((q, n) => ({ n, y: q.y, h: q.h, pts: pts.map((p) => [p[0], p[1] - 0.3] as XZ), slope: [0, 0], lean: [0, 0], wall: 0.3, stuff: "plank" as Stuff, under: false, open: false, round: false, beds: [] }));
  const last = floors[floors.length - 1];
  if (perch) floors.push({ n: floors.length, y: last.y + last.h + THICK, h: 2.4, pts: pts.map((p) => [p[0], p[1] - 0.3] as XZ), slope: [0, 0], lean: [0, 0], wall: 0.15, stuff: "plank", under: false, open: true, round: false, beds: [] });
  const windows: Opening[] = floors
    .filter((f) => !f.open)
    .flatMap((f) => [
      // the sliding doors for flyers, over the drop
      { at: [0, f.y, -D - 0.3 - f.wall] as P3, w: Math.min(W * 0.55, 3.6), h: Math.min(f.h - 0.1, 1.6), out: [0, 0, -1] as P3, floor: f.n, glazed: "open" as const },
      { at: [-W * 0.3, f.y + 0.7, -0.3 + f.wall] as P3, w: 0.8, h: 0.8, out: [0, 0, 1] as P3, floor: f.n, glazed: "shutter" as const },
      { at: [W * 0.3, f.y + 0.7, -0.3 + f.wall] as P3, w: 0.8, h: 0.8, out: [0, 0, 1] as P3, floor: f.n, glazed: dice(seed + f.n) < 0.5 ? ("skin" as const) : ("open" as const) },
    ]);
  const doors: Opening[] = [{ at: [0, 0, 0], w: 1.1, h: 1.35, out: [0, 0, 1], floor: 0, glazed: "open" }];
  return { id: s.id, build: "rookery", frame, floors, doors, windows, plumb: false, roost: [W * 0.35, last.y + last.h + 0.4, -D * 0.7] };
}

/** Rooms in a hollow bone: level decks along a lying bone, or one over another up a leaning one. */
function bone(s: Spec): HomeShape {
  const b = LIVED.find((l) => l.id === s.bone)!;
  const frame = frameOf(s);
  const L = b.pts.map((p) => toLocal(frame, p));
  const inner = (i: number) => b.r[i] - b.wall;
  const floors: Floor[] = [];
  const lying = b.kind === "thigh" || b.kind === "vertebra";
  if (lying) {
    // Level decks across the tube; each as wide as the bone is at its floor or ceiling, whichever is narrower.
    const [a, z] = [L[0], L[L.length - 1]];
    const ri = Math.min(...b.r.slice(2, -2).map((_, i) => inner(i + 2)).concat(b.kind === "vertebra" ? [inner(1)] : []));
    const ax = (a[1] + z[1]) / 2;
    for (let y = ax - ri * 0.78; y + LEAST < ax + ri * 0.82; y += DECK) {
      const h = Math.min(DECK - THICK, ax + ri * 0.9 - y);
      if (h < LEAST) break;
      const c = (v: number) => 2 * Math.sqrt(Math.max(0, ri * ri - (v - ax) ** 2));
      const wide = Math.min(c(y), c(y + h)) - 0.3;
      if (wide < 2.4) continue;
      const len = Math.hypot(z[0] - a[0], z[2] - a[2]);
      const d: XZ = [(z[0] - a[0]) / len, (z[2] - a[2]) / len];
      const side: XZ = [-d[1], d[0]];
      const [e0, e1] = [b.kind === "vertebra" ? 0.6 : 1.4, len - (b.kind === "vertebra" ? 0.6 : 1.4)];
      const pts = hull([
        [a[0] + d[0] * e0 + side[0] * wide / 2, a[2] + d[1] * e0 + side[1] * wide / 2],
        [a[0] + d[0] * e0 - side[0] * wide / 2, a[2] + d[1] * e0 - side[1] * wide / 2],
        [a[0] + d[0] * e1 + side[0] * wide / 2, a[2] + d[1] * e1 + side[1] * wide / 2],
        [a[0] + d[0] * e1 - side[0] * wide / 2, a[2] + d[1] * e1 - side[1] * wide / 2],
      ]);
      const tube = { a: [a[0], a[2]] as XZ, b: [z[0], z[2]] as XZ, y: ax, r: ri };
      floors.push({ n: floors.length, y, h, pts, slope: [0, 0], lean: [0, 0], wall: b.wall, stuff: "bone", under: y < -0.01, open: false, round: true, beds: [], tube });
    }
  } else {
    // Up a leaning bone: each floor is an ellipse where a level cut meets the tube.
    const lo = L[0][1] + inner(0) * 0.4;
    for (let y = lo; floors.length < s.up; y += DECK) {
      let i = 0;
      while (i < L.length - 2 && L[i + 1][1] < y + 0.9) i++;
      const [p, q] = [L[i], L[i + 1]];
      const t = clamp((y + 0.9 - p[1]) / Math.max(1e-3, q[1] - p[1]));
      const c = [mix(p[0], q[0], t), mix(p[2], q[2], t)];
      const ri = mix(inner(i), inner(i + 1), t) - 0.15;
      if (ri < 1.5 || q[1] < y + 0.9) break;
      const run = Math.hypot(q[0] - p[0], q[2] - p[2]);
      const up = q[1] - p[1];
      const along = ri / Math.max(0.35, up / Math.hypot(run, up));
      const turn = Math.atan2(-(q[2] - p[2]), q[0] - p[0]);
      const pts = ring(12, Math.min(along, ri * 2.2) * 0.92, ri * 0.92, c[0], c[1], turn);
      // The walls follow the bone up: they lean the way its axis runs, so far for each unit of height.
      const k = run / Math.max(0.3, up);
      const lean: XZ = [((q[0] - p[0]) / Math.max(1e-3, run)) * k, ((q[2] - p[2]) / Math.max(1e-3, run)) * k];
      const foot = pts.map(([x, z]) => [x - lean[0] * 0.9, z - lean[1] * 0.9] as XZ);
      floors.push({ n: floors.length, y, h: DECK - THICK, pts: foot, slope: [0, 0], lean, wall: b.wall, stuff: "bone", under: y < -0.01, open: false, round: true, beds: [] });
    }
  }
  const windows: Opening[] = b.windows.map((w) => {
    const at = toLocal(frame, w.at);
    const f = floors.reduce((best, f) => (Math.abs(f.y + f.h / 2 - at[1]) < Math.abs(best.y + best.h / 2 - at[1]) ? f : best), floors[0]);
    return { at, w: w.w * 0.5, h: w.h * 0.5, out: dirToLocal(frame, w.out), floor: f.n, glazed: w.glazed };
  });
  const doors: Opening[] = b.doors.map((d) => {
    const at = toLocal(frame, d.at);
    const f = floors.reduce((best, f) => (Math.abs(f.y - at[1]) < Math.abs(best.y - at[1]) ? f : best), floors[0]);
    return { at, w: 1.2, h: 1.5, out: dirToLocal(frame, d.out), floor: f.n, glazed: "open" as const };
  });
  return { id: s.id, build: "bone", frame, floors, doors, windows, plumb: false };
}

/**
 * A great tent over its skin: the hide is the floor (it dips in the middle, see `skinY`), the cloth the roof. The
 * frame is at the sill on the rim; the floor's outline is the hide's, a little inside its lacing.
 */
function greatTent(s: Spec): HomeShape {
  const sk = SKINS.find((k) => k.id === s.skin)!;
  const t = TENT[sk.id];
  const frame = frameOf(s);
  const pts: XZ[] = Array.from({ length: 28 }, (_, i) => {
    const q = (i / 28) * TAU;
    const p = onSkin(sk, q, 0.93);
    const l = toLocal(frame, p);
    return [l[0], l[2]];
  });
  const y = sk.y - s.sill[1];
  const c = toLocal(frame, [sk.x, 0, sk.z]);
  const ax = dirToLocal(frame, [cos(sk.face), 0, sin(sk.face)]);
  const dip = { at: [c[0], c[2]] as XZ, turn: Math.atan2(ax[2], ax[0]), a: rimOf(sk, 0), b: rimOf(sk, Math.PI / 2), depth: dipOf(sk) };
  // Open at the sides under the cloth: no walls, the hide itself the floor (the city draws it).
  const floors: Floor[] = [{ n: 0, y, h: t ? t.eave + 4 : 8, pts: hull(pts), slope: [0, 0], lean: [0, 0], wall: 0.2, stuff: "hide", under: false, open: true, round: true, beds: [], dip }];
  const doors: Opening[] = [{ at: [0, y, 0], w: 2.4, h: 2, out: [0, 0, 1], floor: 0, glazed: "open" }];
  return { id: s.id, build: "tent", frame, floors, doors, windows: [], plumb: false, billow: 1 };
}
/** A stall on a great skin: its floor is the hide where it stands, dipping as the hide does. */
function onHide(t: HomeShape, s: Spec): HomeShape {
  const sk = SKINS.find((k) => k.id === s.skin);
  if (!sk) return t;
  const frame = t.frame;
  const c = toLocal(frame, [sk.x, 0, sk.z]);
  const ax = dirToLocal(frame, [cos(sk.face), 0, sin(sk.face)]);
  const dip = { at: [c[0], c[2]] as XZ, turn: Math.atan2(ax[2], ax[0]), a: rimOf(sk, 0), b: rimOf(sk, Math.PI / 2), depth: dipOf(sk) };
  const y = sk.y - s.sill[1];
  const floors = t.floors.map((f) => ({ ...f, y: y + (f.y - 0.1), dip, stuff: "hide" as Stuff }));
  // its door on the hide at the sill
  const lift = floorY(floors[0], 0, 0);
  return { ...t, floors, doors: t.doors.map((d) => ({ ...d, at: [d.at[0], lift, d.at[2]] as P3 })), windows: t.windows.map((w) => ({ ...w, at: [w.at[0], w.at[1] + lift - 0.1, w.at[2]] as P3 })) };
}
/** Where the hide of a great tent is, at a point of the home's frame: it dips under its own weight. */
export const skinY = (shape: HomeShape, s: HomeSpec, x: number, z: number) => {
  const sk = SKINS.find((k) => k.id === s.skin);
  if (!sk) return shape.floors[0].y;
  const w = toWorld(shape.frame, [x, 0, z]);
  return fromSkin(sk, w[0], w[2]).y - shape.frame.at[1];
};

/**
 * The skull's arena, in levels: the way in under the lowest tier, the fighting skin, the lower and the upper tiers, and
 * the boxes in the teeth along the rim. Its frame is the skull's own, turned upright (the arena's Y is up); outlines are
 * the bowl's hollow cut at each level's height, read from `dragon.ts inHollow`.
 */
function skull(s: Spec): HomeShape {
  // dragon.ts turns the other way round (its z is our -z): our frame is its yaw less a quarter turn, z mirrored.
  const frame = { at: [...SKULL.at] as P3, yaw: SKULL.yaw - Math.PI / 2 };
  const levels: { y: number; h: number; name: string }[] = [
    { y: ARENA.floor - 7, h: 5.5, name: "way in" },
    { y: ARENA.floor, h: 6, name: "floor" },
    { y: ARENA.floor + ARENA.step * 6, h: 6, name: "lower tiers" },
    { y: ARENA.floor + ARENA.step * 12, h: 6, name: "upper tiers" },
    { y: ARENA.top - 1, h: 4, name: "boxes" },
  ];
  const floors: Floor[] = levels.map((l, n) => {
    // The hollow at this height, seen from above, as its hull: sampled across the bowl.
    const pts: XZ[] = [];
    for (let x = BOWL_BOX[0][0]; x <= BOWL_BOX[1][0]; x += 4)
      for (let z = -60; z <= 60; z += 3) if (inHollow(x, l.y + 0.5, z)) pts.push([x, -z]);
    const out = pts.length >= 3 ? hull(pts) : ring(12, 30, 20);
    return { n, y: l.y, h: l.h, pts: out, slope: [0, 0], lean: [0, 0], wall: 4.6, stuff: "bone", under: n === 0, open: n > 0, round: true, beds: [] };
  });
  return { id: s.id, build: "skull", frame, floors, doors: [{ at: [SEAT.x, levels[0].y, SEAT.z], w: 4, h: 4, out: [0, -1, 0], floor: 0, glazed: "open" }], windows: [], plumb: false };
}

interface Spec extends HomeSpec {
  up: number;
  down: number;
}
/** How a home's floors lie about its sill: carved homes may have a cellar, Nods and hung cabins are all under it. */
const split = (s: HomeSpec): Spec => {
  const n = Math.max(1, s.floors);
  const [up, down] =
    s.build === "nod" || s.build === "hung" || s.build === "leaner"
      ? [0, n]
      : s.build === "bell"
        ? [Math.max(1, n - 1), n > 1 ? 1 : 0]
        : s.build === "carved"
          ? [n >= 3 ? n - 1 : n, n >= 3 ? 1 : 0]
          : s.build === "rookery"
            ? [Math.max(1, n - 1), 0]
            : [n, 0];
  return { ...s, up, down };
};
const cache = new Map<string, HomeShape>();
/** The true shape of a home. The same spec always gives the same shape. */
export function shapeOf(spec: HomeSpec): HomeShape {
  const was = cache.get(spec.id);
  if (was) return was;
  const s = split(spec);
  const seedSill = s.seedSill ?? s.sill;
  const seed = 31 + seedSill[0] * 0.13 + seedSill[2] * 0.29 + seedSill[1] * 0.07;
  // A sill on the crown of its own mass (a place on a crown, a home on a Nod's or a Leaner's top): lived in downwards.
  // A sill on a terrace in front of the mass: carved up into its face, a Nod's and a Leaner's too.
  const b = bodyOf(s);
  const onTop = !!b && Math.abs(crownY(b, s.sill[0], s.sill[2]) - s.sill[1]) < 1.2;
  const rock = s.build === "carved" || s.build === "nod" || s.build === "leaner";
  const below = rock && onTop ? fromCrown({ ...s, up: 0, down: Math.max(1, s.floors) }, seed) : null;
  const out = below && below.floors.length
    ? below
    : rock
      ? { ...carved({ ...s, ...(s.build !== "carved" ? { up: Math.max(1, s.floors - (s.floors >= 3 ? 1 : 0)), down: s.floors >= 3 ? 1 : 0 } : {}) }, seed), build: s.build, plumb: s.build === "nod" }
    : s.build === "hung" && s.place
      ? rookery({ ...s, up: Math.max(1, s.floors), down: 0 }, seed, false)
        : s.build === "hung"
          ? hung(s, seed)
          : s.build === "tent"
            ? great(s)
              ? greatTent(s)
              : s.skin
                ? onHide(tent(s, seed), s)
                : tent(s, seed)
            : s.build === "kettle" || s.build === "bell"
              ? roundHouse(s, seed)
              : s.build === "rookery"
                ? rookery(s.place ? { ...s, up: Math.max(1, s.floors - (s.floors > 1 ? 1 : 0)) } : s, seed, !s.place || s.floors > 1)
                : s.build === "skull"
                  ? skull(s)
                  : bone(s);
  cache.set(spec.id, out);
  return out;
}
/** Where a floor's surface is at a point of the home's frame: on its slope, or on a great tent's dipping hide. */
export const floorY = (f: Floor, x: number, z: number) => {
  if (f.dip) {
    const [dx, dz] = [x - f.dip.at[0], z - f.dip.at[1]];
    const [c, s] = [cos(f.dip.turn), sin(f.dip.turn)];
    const [u, v] = [dx * c + dz * s, -dx * s + dz * c];
    const k2 = Math.min(1, (u / f.dip.a) ** 2 + (v / f.dip.b) ** 2);
    return f.y - f.dip.depth * (1 - k2);
  }
  return f.y + f.slope[0] * x + f.slope[1] * z;
};

/**
 * A tower is a stack: two to seven separate masses (slab, block, boulder, drum, wedge, fin, cone, neck, spire), each
 * with its own width, height, turn, tilt, roundness, beds and colour, each set off the middle of the one below. From
 * one to the next is a neck, a gap or an overhang, never a smooth blend. And the weight of all that stands on a mass is
 * over the spot where it touches.
 */
import { cos, dice, mix, sin, TAU, type P3 } from "./base";
import { crownAt, DEEP, home, LAYERS, place, rock, type Body } from "./stone";

export type MassKind =
  | "slab"
  | "block"
  | "boulder"
  | "drum"
  | "wedge"
  | "fin"
  | "cone"
  | "neck"
  | "spire"
  | "top"
  | "bulge";

/** The picture of beds covers this much height: a mass's own beds are kept inside it. */
const B0 = LAYERS[0].y + 2,
  B1 = LAYERS[0].y + 588;
const bandsFor = (d: (n: number) => number, lo: number, top: number, kmin: number, kmax: number) => {
  const span = Math.max(1, top - lo);
  const most = Math.min(kmax, (B1 - B0) / span);
  const k = mix(Math.min(kmin, most), most, d(40));
  const room = B1 - B0 - span * k;
  // Its own colour: mostly rust and blood orange, rose and pale tan now and then, cream rarely. The beds show through.
  const q = d(42);
  // Rust, orange, rose, cream, grey-brown, tan, dusty rose, grey tan: less orange than before, as in the pictures.
  const tone = q < 0.2 ? 0 : q < 0.33 ? 1 : q < 0.45 ? 2 : q < 0.49 ? 3 : q < 0.63 ? 4 : q < 0.76 ? 5 : q < 0.9 ? 6 : 7;
  return { k, at: B0 + room * d(41) - lo * k, tone, show: mix(0.25, 0.6, d(43)) };
};
/** A plan of flat faces, `n` of them, as round as `even` (1 is a regular polygon). */
const facets = (d: (n: number) => number, n: number, even: number, k: number, twist = 0): Body["facets"] => ({
  r: Array.from({ length: n }, (_, i) => mix(0.64 + d(50 + i) * 0.44, 1, even * 0.7)),
  at: d(49) * TAU,
  twist: (d(48) - 0.5) * twist,
  k: Math.min(0.9, k + 0.15),
});
const lobes = (d: (n: number) => number, amp: number): Body["lobes"] =>
  [2, 3, 5, 7].map((n, i) => [n, (amp * (0.4 + d(60 + i))) / (1 + i * 0.6), d(64 + i) * TAU]);

/**
 * One mass. `lo` is where it stands; a mass with `lo` at the bottom of the canyon rises out of the fog, and its profile
 * counts from the fog up.
 */
export const mass = (kind: MassKind, seed: number, x: number, z: number, r: number, lo: number, high: number): Body => {
  const d = (n: number) => dice(seed * 1.37 + n * 7.31);
  const ground = lo <= DEEP;
  const from = ground ? 0 : lo;
  const top = from + high;
  const b: Body = {
    ...{ x, z, r, lo, from, top, seed, box: 0, rough: 0.5 + Math.min(2, r * 0.045) },
    prof: [[0, 1], [1, 1]],
    lobes: lobes(d, 0.06),
  };
  const bands = (kmin: number, kmax: number) => (b.bands = bandsFor(d, ground ? -40 : lo, top + r, kmin, kmax));
  const turn = d(70) * TAU;
  switch (kind) {
    case "slab": {
      b.prof = [[0, 0.82 + d(1) * 0.1], [0.3, 0.97], [0.7, 1.02], [1, 0.9 + d(2) * 0.08]];
      b.box = 0.3 + d(3) * 0.45;
      b.facets = facets(d, 6 + Math.floor(d(4) * 4), 0.15, 0.75);
      b.crown = { dome: 0.02 + d(5) * 0.04, slope: d(6) * 0.16, to: turn, rag: 0.08 + d(7) * 0.1 };
      b.rough = 0.45 + Math.min(1.4, r * 0.03);
      b.sole = 0.04;
      bands(0.9, 1.7);
      break;
    }
    case "block":
    case "wedge": {
      const belly = d(1) * 0.1;
      b.prof = [[0, 0.88 + d(2) * 0.08], [0.18, 0.98], [0.5, 1 + belly], [0.84, 0.99], [1, 0.9]];
      b.box = 0.5 + d(3) * 0.4;
      b.facets = facets(d, 4 + Math.floor(d(4) * 3), 0.35, 0.55);
      b.crown =
        kind === "wedge"
          ? { dome: 0, slope: 1.0 + d(5) * 0.5, to: turn, rag: 0.05 }
          : { dome: 0.05 + d(5) * 0.08, slope: d(6) * 0.25, to: turn, rag: 0.08 + d(7) * 0.08 };
      if (kind === "wedge") b.prof = [[0, 1], [0.4, 0.88], [0.8, 0.66], [1, 0.52]];
      b.sole = 0.05;
      bands(0.7, 1.5);
      break;
    }
    case "boulder": {
      b.prof = [[0, 0.32 + d(1) * 0.15], [0.12, 0.74], [0.36, 0.97], [0.62, 1], [0.86, 0.84], [1, 0.42 + d(2) * 0.15]];
      b.box = 0.1 + d(3) * 0.25;
      b.facets = facets(d, 7, 0.35, 0.35);
      b.lobes = lobes(d, 0.09);
      b.crown = { dome: 0.2 + d(5) * 0.12, slope: d(6) * 0.12, to: turn, rag: 0.03 };
      b.sole = 0.18;
      b.rough = 0.4 + Math.min(1.5, r * 0.03);
      bands(0.7, 1.8);
      break;
    }
    case "drum": {
      b.prof = [[0, 1], [0.25 + d(1) * 0.2, 0.9 + d(2) * 0.08], [0.7, 0.97], [1, 0.92 + d(3) * 0.06]];
      b.box = d(4) < 0.4 ? 0.2 + d(5) * 0.4 : 0;
      b.facets = facets(d, 6 + Math.floor(d(6) * 4), 0.3, 0.45);
      b.lobes = lobes(d, 0.07 + d(8) * 0.06);
      b.crown = { dome: 0.03 + d(7) * 0.06, slope: d(9) * 0.2, to: turn, rag: 0.1 };
      b.sole = 0.04;
      bands(0.7, 1.6);
      break;
    }
    case "bulge": {
      // The massive base that swells out over its foot, split by cracks from top to bottom.
      b.prof = [[0, 0.92], [0.25, 1.06 + d(1) * 0.08], [0.55, 1.0], [0.85, 0.82], [1, 0.7 + d(2) * 0.1]];
      b.box = 0.15 + d(3) * 0.2;
      b.facets = facets(d, 7 + Math.floor(d(4) * 3), 0.25, 0.4);
      b.lobes = lobes(d, 0.12);
      b.crown = { dome: 0.08 + d(5) * 0.06, slope: d(6) * 0.2, to: turn, rag: 0.12 };
      b.splits = [0, 1, 2].map((i) => ({
        ...{ a: turn + i * 2.1 + d(80 + i), wide: 1.2 + r * 0.05, deep: 0.16 + d(83 + i) * 0.14 },
        ...{ lo: from + high * d(86 + i) * 0.3, hi: top - high * d(89 + i) * 0.2 },
      }));
      b.rough = 0.8 + Math.min(2.4, r * 0.06);
      bands(0.7, 1.4);
      break;
    }
    case "fin": {
      b.prof = [[0, 1], [0.35, 0.9 + d(1) * 0.1], [0.75, 0.8], [0.93, 0.66], [1, 0.42 + d(2) * 0.2]];
      b.lobes = [[2, 0.3 + d(3) * 0.15, turn], [3, 0.05, d(4) * TAU], [5, 0.04, d(5) * TAU]];
      b.facets = facets(d, 5, 0.2, 0.55, 0.004);
      b.box = 0.3;
      b.crown = { dome: 0.12, slope: 0.4 + d(6) * 0.4, to: turn + 1.2, rag: 0.25 };
      b.sole = 0.05;
      b.rough = 0.45 + Math.min(1.6, r * 0.06);
      bands(0.8, 1.6);
      break;
    }
    case "cone": {
      // Rubble and soft beds, spreading at the foot.
      b.prof = [[0, 1], [0.3, 0.7 + d(1) * 0.08], [0.65, 0.45 + d(2) * 0.08], [1, 0.26 + d(3) * 0.1]];
      b.facets = facets(d, 8 + Math.floor(d(4) * 4), 0.3, 0.3);
      b.lobes = lobes(d, 0.1);
      b.crown = { dome: 0.06, slope: d(6) * 0.3, to: turn, rag: 0.15 };
      b.rough = 1 + Math.min(2.6, r * 0.06);
      bands(0.6, 1.3);
      break;
    }
    case "neck": {
      b.prof = [[0, 1.05], [0.45, 0.82 + d(1) * 0.1], [1, 1.02]];
      b.facets = facets(d, 6, 0.3, 0.4);
      b.lobes = lobes(d, 0.1);
      b.crown = { dome: 0.06, slope: 0, to: turn, rag: 0.05 };
      b.sole = 0.03;
      b.rough = 0.35 + Math.min(1, r * 0.05);
      bands(0.9, 1.8);
      break;
    }
    case "spire": {
      b.prof = [[0, 1], [0.25, 0.82 + d(1) * 0.1], [0.62, 0.7 + d(2) * 0.12], [0.9, 0.58], [1, 0.36 + d(3) * 0.2]];
      b.facets = facets(d, 5 + Math.floor(d(4) * 2), 0.25, 0.55, 0.003);
      b.lobes = lobes(d, 0.1);
      b.box = 0.25;
      b.crown = { dome: 0.15, slope: 0.2 + d(6) * 0.4, to: turn, rag: 0.2 };
      b.sole = 0.05;
      b.rough = 0.35 + Math.min(1.4, r * 0.08);
      bands(0.9, 1.7);
      break;
    }
    case "top": {
      // Straight, bedded sides that taper fast to almost a point at the foot: the block on a point, the Nods.
      b.prof = [[0, 0.06], [0.05, 0.2], [0.2, 0.74], [0.33, 0.97], [0.6, 1], [0.92, 1.02], [1, 0.98]];
      b.box = 0.7 + d(3) * 0.25;
      b.facets = facets(d, 5 + Math.floor(d(4) * 3), 0.35, 0.6);
      b.crown = { dome: 0.05, slope: d(6) * 0.12, to: turn, rag: 0.1 };
      b.sole = 0.02;
      bands(0.8, 1.5);
      break;
    }
  }
  // Soft waves only a little: the outline is made by faces, shelves and breaks, not by lumps all of one size.
  const LUMPS: Record<MassKind, number> = { slab: 0.06, block: 0.06, wedge: 0.05, boulder: 0.1, drum: 0.08, bulge: 0.12, fin: 0.06, cone: 0.12, neck: 0.08, spire: 0.07, top: 0.05 };
  b.lumps = { amp: LUMPS[kind] * mix(0.6, 1.1, d(90)), size: Math.min(22, Math.max(4, r * mix(0.5, 0.85, d(91)))) };
  b.rough *= 1.3;
  // The beds themselves are a texture; a few of them stand out as shelves of their own depth.
  b.ledges = mix(0.3, 0.6, d(94));
  b.cracks = kind === "bulge" || kind === "cone" ? mix(0.6, 1.1, d(95)) : mix(0.15, 0.6, d(95));
  if (b.facets && (kind === "block" || kind === "wedge" || kind === "top" || kind === "slab")) b.facets.k = Math.min(0.85, b.facets.k + 0.2);
  const h0 = Math.max(lo, from - 30);
  const span = top - Math.max(from, lo);
  {
    const many = Math.min(5, 1 + Math.floor(d(300) * 2.4 + span / 45));
    const ys: number[] = [];
    for (let i = 0; i < many * 3 && ys.length < many; i++) {
      const y = mix(Math.max(from, lo) + span * 0.1, top - span * 0.08, d(301 + i));
      if (ys.every((o) => Math.abs(o - y) > span * mix(0.04, 0.2, d(330 + i)))) ys.push(y);
    }
    b.shelves = ys.map((y, i) => ({
      y,
      thick: mix(1.2, 3.4, d(340 + i) ** 1.4),
      out: mix(0.4, 3.4, d(350 + i) ** 1.6) * (0.6 + Math.min(1.4, r / 35)),
    }));
    const notches = Math.floor(d(360) * 2.6);
    b.notches = Array.from({ length: notches }, (_, i) => ({
      y: mix(Math.max(from, lo) + span * 0.15, top - span * 0.15, d(361 + i)),
      thick: mix(1.5, 6, d(363 + i)),
      deep: mix(0.6, 2.8, d(365 + i)) * (0.6 + Math.min(1, r / 40)),
    }));
  }
  // Flat faces with sharp corners: some the whole height, some only a corner that broke away.
  {
    const n = 1 + Math.floor(d(370) * (kind === "block" || kind === "top" || kind === "wedge" || kind === "bulge" ? 3 : 2.2));
    b.planes = Array.from({ length: n }, (_, i) => {
      const whole = d(371 + i) < 0.45 || kind === "boulder";
      const at = d(372 + i) < 0.5;
      const cut = mix(0.25, 0.6, d(373 + i));
      return {
        a: d(374 + i) * TAU,
        at: kind === "boulder" ? mix(0.82, 0.94, d(375 + i)) : mix(0.62, 0.88, d(375 + i)),
        lo: whole || at ? h0 : top - span * cut,
        hi: whole || !at ? top + 5 : Math.max(from, lo) + span * cut,
      };
    });
  }
  // One side unlike the other: it bulges out, or it broke away and drops straight.
  {
    const n = 2 + Math.floor(d(380) * 2);
    b.skews = Array.from({ length: n }, (_, i) => {
      const t1 = mix(0.2, 0.7, d(381 + i));
      const bulge = d(382 + i) < 0.5;
      return {
        a: d(383 + i) * TAU,
        wide: mix(0.9, 1.7, d(384 + i)),
        by: bulge
          ? ([[0, 1], [Math.max(0.05, t1 - 0.2), 1], [t1, mix(1.22, 1.48, d(385 + i))], [Math.min(0.98, t1 + 0.25), 1.08], [1, 1]] as [number, number][])
          : ([[0, 1], [t1, mix(0.6, 0.8, d(386 + i))], [1, mix(0.62, 0.82, d(387 + i))]] as [number, number][]),
      };
    });
  }
  // Cracks that split a mass into blocks.
  if (kind !== "slab" && kind !== "neck" && span > r * 0.7) {
    const n = 1 + Math.floor(d(390) * 2);
    b.splits = [
      ...(b.splits ?? []),
      ...Array.from({ length: n }, (_, i) => ({
        a: d(391 + i) * TAU,
        wide: 0.8 + r * 0.04,
        deep: mix(0.12, 0.26, d(393 + i)),
        lo: d(395 + i) < 0.5 ? h0 : mix(Math.max(from, lo), top, 0.3),
        hi: d(396 + i) < 0.6 ? top + 2 : mix(Math.max(from, lo), top, 0.75),
      })),
    ];
  }
  // A boulder is lumpy and lopsided, flattened on a side or two; a fin is a slab with two broad flat faces; a neck is
  // pinched more on one side than the other.
  if (kind === "boulder") {
    b.lumps = { amp: mix(0.15, 0.22, d(401)), size: Math.max(3, r * mix(0.45, 0.7, d(402))) };
    b.skews!.push({ a: d(403) * TAU, wide: 1.3, by: [[0, 1], [0.55, mix(1.15, 1.3, d(404))], [0.85, 1.2], [1, 1]] });
  }
  if (kind === "fin") {
    const f = d(405) * TAU;
    const thin = mix(0.42, 0.58, d(406));
    b.planes!.push({ a: f, at: thin, lo: h0, hi: top + 5 }, { a: f + Math.PI, at: thin * mix(0.8, 1.1, d(407)), lo: h0, hi: top + 5 });
    b.lobes[0] = [2, 0.18, -2 * (f + Math.PI / 2)];
    b.crown = { dome: 0.05, slope: mix(0.5, 1.1, d(408)), to: f + Math.PI / 2, rag: 0.35 };
  }
  if (kind === "neck") {
    b.lumps = { amp: 0.14, size: Math.max(2.5, r * 0.5) };
    b.skews!.push({ a: d(409) * TAU, wide: 1.2, by: [[0, 1], [0.5, mix(0.7, 0.82, d(410))], [1, 1]] });
  }
  // Tall ones lean in a curve, so one side overhangs and the other falls back.
  if (kind !== "slab" && kind !== "cone" && span > r * 1.1 && d(397) < 0.8)
    b.bend = { a: d(398) * TAU, by: Math.min(span * 0.12, r * mix(0.2, 0.5, d(399))), pow: mix(1.3, 2.4, d(400)) };
  // Seen from above nothing is round: longer one way than the other.
  if (kind !== "fin") b.lobes[0] = [2, mix(0.05, 0.2, d(92)), d(93) * TAU];
  // No two profiles alike: every point moves a little, and one more waist or bulge goes in somewhere.
  const wob = kind === "top" || kind === "block" || kind === "wedge" ? 0.07 : 0.2;
  const p = b.prof.map(([t, k], i) => [t, i && i < b.prof.length - 1 ? k * (1 + (d(200 + i) - 0.5) * wob) : k] as [number, number]);
  if (p.length > 2 && high > r * 0.8 && kind !== "top") {
    const t = mix(0.2, 0.8, d(210));
    let i = 0;
    while (p[i + 1][0] < t) i++;
    const k = mix(p[i][1], p[i + 1][1], (t - p[i][0]) / (p[i + 1][0] - p[i][0]));
    p.splice(i + 1, 0, [t, k * (d(211) < 0.5 ? mix(0.82, 0.9, d(212)) : mix(1.08, 1.16, d(212)))]);
  }
  b.prof = p;
  return b;
};

/** The radius of a mass's crown at an angle, `f` of the way out. */
const crownR = (b: Body, a: number) => rock(b, a, Math.min(b.top, crownAt(b, a, 1)));
/** A place on the crown of a mass: `off` from its middle as a share of its crown radius, towards `turn`. */
export const onCrown = (b: Body, turn: number, off: number, sink = 0): P3 => {
  const R = crownR(b, turn);
  return place(b, [sin(turn) * R * off, crownAt(b, turn, off) - sink, cos(turn) * R * off]);
};
/** Set a mass on another, off its middle; it may lean. */
export const on = (
  lower: Body,
  kind: MassKind,
  seed: number,
  r: number,
  high: number,
  turn: number,
  off: number,
  tilt = 0,
  sink = 0.6,
): Body => {
  const p = onCrown(lower, turn, off, sink);
  const m = mass(kind, seed, p[0], p[2], r, p[1], high);
  // Its sole rests on the crown all round, wherever the crown is low under it, so no daylight shows under a seat that
  // looks broad; what hangs out past the rim is an overhang, and the contact shows from the side.
  // A sole just a little broader than the crown would show a thin line of light all round, as if it floated: it sinks
  // until the lower mass is as broad as it. A sole much broader than the crown is a brow, and stays.
  let least = p[1];
  let solo = 0;
  for (let j = 0; j < 10; j++) solo += rock(m, (j / 10) * TAU, m.lo) / 10;
  const under = home(lower, p);
  const brow = solo > crownR(lower, under.a) * 1.25;
  for (let j = 0; j < 10; j++) {
    const a = (j / 10) * TAU;
    const s = rock(m, a, m.lo) * 0.85;
    const q = home(lower, [p[0] + sin(a) * s, p[1], p[2] + cos(a) * s]);
    const f = q.r / Math.max(0.5, crownR(lower, q.a));
    if (f <= 1) least = Math.min(least, place(lower, [0, crownAt(lower, q.a, f) - sink, 0])[1]);
    else if (!brow) {
      let y = Math.min(lower.top, crownAt(lower, q.a, 1));
      const most = Math.min(high * 0.3, 8);
      for (let k = 0; k < 16 && rock(lower, q.a, y) < q.r; k++) y -= most / 16;
      least = Math.min(least, place(lower, [0, y - sink, 0])[1]);
    }
  }
  lift(m, least - p[1]);
  if (tilt) m.tilt = { a: dice(seed + 3.3) * TAU, by: tilt, y: m.lo };
  return m;
};
/** Move a mass up or down, with all that belongs to it. */
const lift = (b: Body, dy: number) => {
  b.lo += dy;
  b.from += dy;
  b.top += dy;
  if (b.bands) b.bands.at -= dy * b.bands.k;
  if (b.tilt) b.tilt.y += dy;
  for (const s of b.splits ?? []) (s.lo += dy), (s.hi += dy);
  for (const s of b.shelves ?? []) s.y += dy;
  for (const s of b.notches ?? []) s.y += dy;
  for (const p of b.planes ?? []) (p.lo += dy), (p.hi += dy);
};

/** How heavy a mass is, and where that weight is, seen from above. */
const heft = (b: Body): { m: number; x: number; z: number } => {
  let [m, x, z] = [0, 0, 0];
  const lo = Math.max(b.lo, b.from - 10);
  for (let i = 0; i < 6; i++) {
    const h = mix(lo, b.top, (i + 0.5) / 6);
    let rr = 0;
    for (let j = 0; j < 8; j++) rr += rock(b, (j / 8) * TAU, h) ** 2 / 8;
    const p = place(b, [0, h, 0]);
    m += rr;
    x += rr * p[0];
    z += rr * p[2];
  }
  return { m: (m * (b.top - lo)) / 6, x: x / m, z: z / m };
};
/** Where a mass touches the one under it, and how wide that spot is. */
export const contact = (b: Body): { at: P3; r: number } => {
  let r = 0;
  for (let j = 0; j < 8; j++) r += rock(b, (j / 8) * TAU, b.lo) / 8;
  return { at: place(b, [0, b.lo, 0]), r };
};
/**
 * The weight of all that stands on each mass must be over where it touches. From the top down: where it isn't, what
 * stands above is moved back over the spot, and its lean is taken back a little.
 */
export const balance = (masses: Body[], rooted: Set<Body>) => {
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (let i = masses.length - 1; i >= 0; i--) {
      const b = masses[i];
      if (rooted.has(b)) continue;
      const above = masses.filter((m) => rests(m, b));
      const hs = above.map(heft);
      const M = hs.reduce((s, h) => s + h.m, 0);
      const cx = hs.reduce((s, h) => s + h.m * h.x, 0) / M;
      const cz = hs.reduce((s, h) => s + h.m * h.z, 0) / M;
      const c = contact(b);
      const off = Math.hypot(cx - c.at[0], cz - c.at[2]);
      const most = Math.max(0.3, c.r) * 0.5;
      if (off <= most) continue;
      moved = true;
      const k = (off - most) / off;
      if (b.tilt) b.tilt.by *= 0.7;
      if (b.bend) b.bend.by *= 0.6;
      // Everything above this one moves back towards the spot; this one keeps its foot.
      for (const m of above)
        if (m !== b) {
          m.x += (c.at[0] - cx) * k * 1.1;
          m.z += (c.at[2] - cz) * k * 1.1;
        }
    }
    if (!moved) break;
  }
};
/** Does `m` stand on `b`, or on something that does? Masses list what they stand on in `under`. */
const UNDER = new WeakMap<Body, Body>();
const rests = (m: Body, b: Body): boolean => {
  for (let x: Body | undefined = m; x; x = UNDER.get(x)) if (x === b) return true;
  return false;
};
export const underOf = (m: Body) => UNDER.get(m);
/** For a plan loaded from the bake (plan.ts): which mass a mass stands on, as stacking recorded it. */
export const setUnder = (m: Body, lower: Body) => void UNDER.set(m, lower);

// ── the kinds of tower ─────────────────────────────────────────────────
export type Recipe =
  | "castle"
  | "fin"
  | "capped"
  | "balanced"
  | "point"
  | "wedge"
  | "hoodoo"
  | "mushroom"
  | "wall"
  | "stubs"
  | "ball"
  | "terraced";
export const RECIPES: Recipe[] =["castle", "fin", "capped", "balanced", "point", "wedge", "hoodoo", "mushroom", "wall", "stubs", "ball", "terraced"];
export interface Stack {
  masses: Body[];
  /** the mass that carries the crown people live on */
  crown: Body;
}
/**
 * A tower of a kind, `r` about as wide as its body, `top` its height over the fog. No two get the same numbers. `long`
 * is the way a wall runs, if it must run one way.
 */
export const stack = (recipe: Recipe, seed: number, x: number, z: number, r: number, top: number, long?: number): Stack => {
  const d = (n: number) => dice(seed * 2.17 + n * 3.73);
  const out: Body[] = [];
  const rooted = new Set<Body>();
  const ground = (kind: MassKind, rr: number, high: number, ox = 0, oz = 0) => {
    const b = mass(kind, seed + out.length * 11.1, x + ox, z + oz, rr, DEEP, high);
    out.push(b);
    rooted.add(b);
    return b;
  };
  let way = d(0) * TAU;
  /** The next one, set off towards a side that turns on round the tower, so the weight doesn't wander off one way. */
  const up = (lower: Body, kind: MassKind, rr: number, high: number, off: number, tilt = 0, sink = 0.6) => {
    way += Math.PI * (0.55 + d(out.length + 20) * 0.9);
    // Hardly anything stands quite straight.
    const lean = tilt || (kind === "top" ? 0 : mix(0.01, 0.08, d(out.length + 60)));
    const m = on(lower, kind, seed + out.length * 11.1, rr, high, way, off + 0.16, lean, sink);
    UNDER.set(m, lower);
    out.push(m);
    return m;
  };
  /** Fallen blocks on a ledge: small boulders near the rim of a mass, leaning. */
  const fallen = (lower: Body, n: number, size: number) => {
    for (let i = 0; i < n; i++) {
      const rr = size * mix(0.5, 1.1, d(100 + i));
      const m = on(lower, d(110 + i) < 0.6 ? "boulder" : "block", seed + 500 + i * 7, rr, rr * mix(1.1, 1.8, d(120 + i)), d(130 + i) * TAU, mix(0.55, 0.8, d(140 + i)), mix(0.05, 0.35, d(150 + i)), rr * 0.25);
      // A block that fell lies on a broad side, not on a point.
      m.prof[0][1] = Math.max(m.prof[0][1], 0.75);
      m.aside = true;
      UNDER.set(m, lower);
      out.push(m);
    }
  };
  const left = (used: number) => Math.max(top * 0.12, top - used);
  let crown: Body;
  switch (recipe) {
    case "castle": {
      // A wide cone of rubble and soft beds, a block, and a thin tower standing off its middle.
      const base = ground("cone", r * mix(1.5, 1.9, d(1)), top * mix(0.38, 0.5, d(2)));
      const blk = up(base, "block", r * mix(0.6, 0.8, d(3)), top * mix(0.14, 0.2, d(4)), 0.18);
      fallen(base, 2 + Math.floor(d(5) * 3), r * 0.16);
      crown = up(blk, "spire", r * mix(0.42, 0.55, d(6)), left(blk.top), 0.2, 0.02);
      break;
    }
    case "fin": {
      const base = ground("cone", r * mix(1.2, 1.5, d(1)), top * mix(0.25, 0.36, d(2)));
      fallen(base, 2 + Math.floor(d(5) * 2), r * 0.2);
      crown = up(base, "fin", r * mix(0.7, 0.85, d(3)), left(base.top), 0.12, mix(0.02, 0.06, d(4)));
      break;
    }
    case "capped": {
      // A broad, thin, ragged cap on a narrow waist, on rounded lumps, on a massive base split by cracks.
      const base = ground("bulge", r, top * mix(0.42, 0.5, d(1)));
      const lump = up(base, "boulder", r * mix(0.55, 0.65, d(2)), top * 0.13, 0.05, 0, 1.4);
      // A lump broad enough on top to carry the waist.
      lump.prof = [[0, 0.45], [0.18, 0.85], [0.45, 1], [0.8, 0.95], [1, 0.78]];
      lump.crown = { dome: 0.12, slope: 0.05, to: 0, rag: 0.05 };
      // More rounded lumps grown against it on the base.
      fallen(base, 3, r * 0.34);
      const waist = up(lump, "neck", r * mix(0.32, 0.4, d(3)), top * mix(0.16, 0.2, d(4)), 0.06, 0, 1.2);
      waist.prof = [[0, 0.92], [0.5, 0.84], [0.85, 0.95], [1, 1.12]];
      // Rings that widen up to the cap, each a little off the one below.
      const ring1 = up(waist, "slab", r * mix(0.44, 0.5, d(5)), Math.max(3, r * 0.16), 0.04, 0.02);
      const ring2 = up(ring1, "slab", r * mix(0.56, 0.64, d(7)), Math.max(3, r * 0.14), 0.04, 0.02);
      crown = up(ring2, "slab", r * mix(0.85, 1.0, d(6)), Math.max(3, r * 0.15), 0.06, 0.05);
      crown.crown = { dome: 0.02, slope: 0.12, to: d(8) * TAU, rag: 0.22 };
      break;
    }
    case "balanced": {
      // One huge rounded boulder on a pinched neck, on a rough cone that spreads at its foot.
      const base = ground("cone", r * mix(1.05, 1.25, d(1)), top * mix(0.5, 0.58, d(2)));
      const neck = up(base, "neck", r * mix(0.3, 0.4, d(3)), top * mix(0.06, 0.09, d(4)), 0.08, 0, 0.8);
      fallen(base, 3, r * 0.14);
      crown = up(neck, "boulder", r * mix(0.85, 1.0, d(5)), left(neck.top), 0.05, 0, 1.5);
      break;
    }
    case "point": {
      // A layered block tapering to almost a point, on another block, with light on both sides.
      const base = ground("block", r, top * mix(0.52, 0.6, d(1)));
      fallen(base, 1, r * 0.25);
      crown = up(base, "top", r * mix(0.95, 1.1, d(2)), left(base.top), 0.1, 0, 0.3);
      break;
    }
    case "wedge": {
      // A tall, rounded, thinly bedded block on a slanted wedge, touching at one small spot off the middle.
      const base = ground("wedge", r, top * mix(0.3, 0.4, d(1)));
      // It touches near the high side of the slope, and only there: under the low side is light.
      const m = on(base, "top", seed + 77, r * mix(0.85, 0.95, d(2)), left(base.top), base.crown!.to, 0.3, 0, 0.3);
      UNDER.set(m, base);
      out.push(m);
      m.prof = [[0, 0.2], [0.06, 0.52], [0.2, 0.9], [0.55, 1], [0.86, 0.94], [1, 0.7]];
      m.crown = { dome: 0.28, slope: 0.05, to: 0, rag: 0.03 };
      m.box = 0.25;
      crown = m;
      break;
    }
    case "hoodoo": {
      // Drums and brows of every width in turn, each off the one below.
      const n = 4 + Math.floor(d(1) * 3);
      let below = ground("drum", r, top * mix(0.3, 0.38, d(2)));
      const rest = top - below.top;
      for (let i = 1; i < n; i++) {
        const wide = i % 2 ? mix(0.64, 0.8, d(10 + i)) : mix(0.85, 1.05, d(10 + i));
        const kind: MassKind = i === n - 1 ? (d(30) < 0.5 ? "boulder" : "slab") : i % 2 ? "neck" : d(20 + i) < 0.5 ? "drum" : "slab";
        const high = kind === "slab" ? Math.max(3, r * 0.22) : (rest / (n - 1)) * mix(0.7, 1.3, d(40 + i));
        below = up(below, kind, r * wide * (1 - i * 0.06), high, 0.14, d(50 + i) < 0.3 ? 0.04 : 0);
      }
      crown = below;
      break;
    }
    case "mushroom": {
      // A table: a narrow pedestal under a broad flat crown with a ragged rim.
      const base = ground("cone", r * mix(0.85, 1.05, d(1)), top * mix(0.45, 0.55, d(2)));
      const ped = up(base, "neck", r * mix(0.52, 0.64, d(3)), left(base.top) - r * 0.4, 0.1, 0, 0.8);
      ped.prof = [[0, 1.1], [0.4, 0.78], [0.8, 0.88], [1, 1.2]];
      const cap = up(ped, "slab", r * mix(1.05, 1.25, d(4)), Math.max(4, r * mix(0.3, 0.42, d(5))), 0.08);
      cap.crown = { dome: 0.015, slope: d(6) * 0.05, to: 0, rag: 0.18 };
      cap.prof = [[0, 0.7], [0.25, 0.94], [0.6, 1.03], [1, 1.0]];
      crown = cap;
      break;
    }
    case "wall": {
      // A wall split by a deep crack: two fins on one line, of other heights, the one leaning a little to the other.
      const a = long ?? d(1) * TAU;
      const o = r * 1.12;
      const f1 = ground("fin", r * 0.75, top, sin(a) * o, cos(a) * o);
      const f2 = ground("fin", r * 0.68, top * mix(0.62, 0.82, d(2)), -sin(a) * o, -cos(a) * o);
      for (const f of [f1, f2]) {
        f.lobes[0] = [2, 0.42, -2 * a];
        f.splits = [{ a: a + Math.PI / 2, wide: 1.6, deep: 0.3, lo: f.top * 0.2, hi: f.top * 0.9 }];
      }
      f2.tilt = { a: Math.atan2(f1.x - f2.x, f1.z - f2.z), by: 0.015, y: -40 };
      crown = up(f1, "boulder", r * 0.3, r * 0.34, 0.2, 0.1, 0.4);
      break;
    }
    case "stubs": {
      // Leaning stubs and a chimney on one cone, as if the rest had weathered away.
      const base = ground("cone", r * mix(1.3, 1.5, d(1)), top * mix(0.3, 0.38, d(2)));
      base.crown = { dome: 0.1, slope: 0.1, to: 0, rag: 0.1 };
      const a = d(9) * TAU;
      const s1 = on(base, "drum", seed + 81, r * mix(0.58, 0.68, d(3)), left(base.top) * 0.62, a, 0.42, mix(0.12, 0.18, d(4)));
      const s2 = on(base, "spire", seed + 83, r * mix(0.4, 0.48, d(5)), left(base.top), a + Math.PI, 0.4, mix(0.05, 0.1, d(6)));
      // They lean away from each other.
      s1.tilt!.a = a;
      s2.tilt!.a = a + Math.PI;
      for (const m of [s1, s2]) UNDER.set(m, base), out.push(m);
      fallen(base, 3, r * 0.18);
      crown = up(s1, "slab", r * 0.62, r * 0.2, 0.1, 0.03);
      break;
    }
    case "ball": {
      // A flat slab on a ball on a dome.
      const base = ground("cone", r * mix(1.1, 1.3, d(1)), top * mix(0.55, 0.65, d(2)));
      base.crown = { dome: 0.25, slope: 0.05, to: 0, rag: 0.05 };
      const ball = up(base, "boulder", r * mix(0.55, 0.65, d(3)), r * mix(0.9, 1.05, d(4)), 0.05, 0, 1);
      ball.prof = [[0, 0.35], [0.15, 0.8], [0.5, 1], [0.85, 0.8], [1, 0.4]];
      crown = up(ball, "slab", r * mix(0.8, 0.95, d(5)), Math.max(3, r * 0.2), 0.05, 0.04, 0.8);
      break;
    }
    case "terraced": {
      // The great drums where most of the city lives: drums, brows and blocks, broader shoulders low down.
      const base = ground("bulge", r, top * mix(0.34, 0.42, d(1)));
      const m2 = up(base, "drum", r * mix(0.72, 0.82, d(2)), top * mix(0.18, 0.24, d(3)), 0.16);
      fallen(base, 3, r * 0.12);
      const brow = up(m2, "slab", r * mix(0.8, 0.9, d(4)), Math.max(4, r * 0.2), 0.1);
      const m4 = up(brow, "block", r * mix(0.5, 0.6, d(5)), left(brow.top + r * 0.4), 0.18);
      crown = up(m4, d(6) < 0.5 ? "boulder" : "drum", r * mix(0.34, 0.44, d(7)), r * 0.45, 0.12, 0.03);
      break;
    }
  }
  balance(out, rooted);
  company(out, rooted, seed);
  return { masses: out, crown };
};
/**
 * Nothing stands alone: most towers get an apron of rubble round the foot, and boulders and split blocks leaning
 * against the base, as in the first drafts.
 */
const company = (out: Body[], rooted: Set<Body>, seed: number) => {
  const d = (n: number) => dice(seed * 1.91 + n * 5.17);
  const base = out.filter((b) => rooted.has(b)).sort((p, q) => q.r - p.r)[0];
  if (!base || base.r < 5) return;
  let apron: Body | null = null;
  if (d(1) < 0.65) {
    const high = Math.min(base.top * 0.35, mix(14, 44, d(2)));
    apron = mass("cone", seed + 700, base.x + (d(3) - 0.5) * base.r * 0.3, base.z + (d(4) - 0.5) * base.r * 0.3, base.r * mix(1.4, 1.75, d(5)), DEEP, high);
    apron.prof = [[0, 1], [0.5, 0.78], [1, 0.55]];
    apron.crown = { dome: 0.05, slope: 0.1, to: d(6) * TAU, rag: 0.2 };
    apron.lumps = { amp: 0.16, size: Math.max(3, base.r * 0.22) };
    apron.planes = undefined;
    apron.skews = undefined;
    apron.aside = true;
    out.push(apron);
    rooted.add(apron);
  }
  // Where the ground round the base is: the apron's slope, or below the fog.
  const groundAt = (a: number, dist: number) => {
    if (!apron) return -8;
    let [lo, hi] = [-8, apron.top];
    for (let i = 0; i < 14; i++) {
      const y = (lo + hi) / 2;
      if (rock(apron, a, y) >= dist) lo = y;
      else hi = y;
    }
    return lo;
  };
  const n = Math.floor(mix(1, 4.6, d(10)));
  for (let i = 0; i < n; i++) {
    const a = d(11 + i) * TAU;
    const size = base.r * mix(0.18, 0.42, d(20 + i) ** 1.3);
    const high = size * mix(1.1, 2.2, d(30 + i));
    let y0 = groundAt(a, rock(base, a, 0) + size * 0.4);
    const R = rock(base, a, Math.max(y0, 0) + high * 0.5);
    const dist = R + size * 0.5;
    y0 = groundAt(a, dist);
    const p = place(base, [sin(a) * dist, 0, cos(a) * dist]);
    const b = mass(d(40 + i) < 0.5 ? "block" : "boulder", seed + 720 + i * 7, p[0], p[2], size, y0 - size * 0.15, high);
    // It leans in against the base.
    b.tilt = { a: a + Math.PI, by: mix(0.06, 0.22, d(50 + i)), y: b.lo };
    b.aside = true;
    out.push(b);
    rooted.add(b);
  }
};
/** How far the weight over each mass that stands on another is from the middle of its foot, as a share of the foot. */
export const offWeight = (masses: Body[]) =>
  masses
    .filter((b) => UNDER.has(b))
    .map((b) => {
      const hs = masses.filter((m) => rests(m, b)).map(heft);
      const M = hs.reduce((s, h) => s + h.m, 0);
      const c = contact(b);
      const off = Math.hypot(hs.reduce((s, h) => s + h.m * h.x, 0) / M - c.at[0], hs.reduce((s, h) => s + h.m * h.z, 0) / M - c.at[2]);
      return off / Math.max(0.3, c.r);
    });

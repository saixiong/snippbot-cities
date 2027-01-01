/**
 * The burls in which channels begin and end. A groove cut off square is a plank in the air: where a fall comes down onto
 * a channel, where a channel goes over an edge and where one turns into the next, the bark has grown a small bowl. The
 * channels run through dips in its rim, and what falls on leaves it by a spout.
 */
import { add, clamp, mix, mul, smooth, turnGap, type V3 } from "./base";
import { BASIN, CUPS, JOINTS, RUNS, type Run } from "./glim";
import { tone, type Grow, type RGB } from "./mesh";
import { SLIDE_RUN } from "./spill";

/** Half as wide as the groove a channel of this width lies in. */
export const troughHalf = (w: number) => w * 0.66 + 0.1;
/** The Tree's own channels and falls are broad: they carry the whole city's light, and read as rivers of it (only high up,
 *  where it is fresh and gold: the spent violet lower down stays a thin line in the dark). */
export const widthOf = (r: Run) => (r.on === "anwe" || r.on === "leader") && r.pts.reduce((a, p) => a + p[1], 0) / r.pts.length > 170 ? r.w * 1.7 : r.w;

/** One way out of a burl: which way it lies, half how wide, and how high its floor is at the rim. */
interface Gap {
  /** the channel that runs through it */
  run: string;
  turn: number;
  half: number;
  y: number;
}
export interface Burl {
  id: string;
  p: V3;
  r: number;
  water: boolean;
  gaps: Gap[];
  /** where what falls on goes over the rim */
  spouts: number[];
}
/** Down the bark rather than away over it. */
const steep = (o: V3, q: V3) => Math.abs(q[1] - o[1]) > Math.hypot(q[0] - o[0], q[2] - o[2]);
/** From its end at a joint a channel lies this way: a turn, whether straight down, and how high it is where it crosses the rim. */
const away = (r: Run, id: string, d: number) => {
  const pts = r.from === id ? r.pts : [...r.pts].reverse();
  const o = pts[0];
  let k = 1;
  while (k < pts.length - 1 && Math.hypot(pts[k][0] - o[0], pts[k][2] - o[2]) < d) k++;
  const [a, b] = [pts[k - 1], pts[k]];
  const [da, db] = [a, b].map((q) => Math.hypot(q[0] - o[0], q[2] - o[2]));
  const t = db > da ? clamp((d - da) / (db - da)) : 1;
  const q: V3 = [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  return { turn: Math.atan2(q[0] - o[0], q[2] - o[2]), steep: steep(o, q), y: q[1] - o[1] };
};
/** Water of a pool, a cup's basin and the dark water at the foot take a channel in as they are. */
const taken = (id: string, p: V3) => CUPS.some((c) => c.id === id) || id === "bowl" || id === "heart" || id === "underglow" || p[1] < 1 || /^w-spill/.test(id);

/** The burls of these runs; `most` keeps them from growing wider than so many times their channel's groove. */
export const burlsOf = (runs: readonly Run[] = RUNS, joints: ReadonlyMap<string, { p: V3 }> = JOINTS, most = Infinity): Burl[] => {
  const at = new Map<string, { own: Run[]; onto: Run[]; off: Run[] }>();
  const of = (id: string) => at.get(id) ?? (at.set(id, { own: [], onto: [], off: [] }), at.get(id)!);
  for (const r of runs)
    if (r.kind === "channel") of(r.from).own.push(r), of(r.to).own.push(r);
    else if (r.kind === "fall") of(r.to).onto.push(r), of(r.from).off.push(r);
  const out: Burl[] = [];
  for (const [id, { own, onto, off }] of at) {
    const p = joints.get(id)!.p;
    if (taken(id, p) || own.some((r) => SLIDE_RUN.test(r.id))) continue;
    if (!own.length && !/-basin$/.test(id)) continue;
    const half = Math.max(0.5, ...own.map((r) => troughHalf(widthOf(r))));
    const r = own.length ? half * Math.min(most, onto.length ? 1.95 : 1.4) + 0.12 : BASIN;
    const lie = own.map((x) => ({ run: x.id, ...away(x, id, r), half: troughHalf(widthOf(x)) }));
    // where each goes straight on in another there is none, unless something falls onto it
    const on = lie.every((a, i) => lie.some((b, j) => j !== i && (a.steep ? b.steep : !b.steep && Math.abs(turnGap(a.turn, b.turn)) > 2.4)));
    if (on && own.length && !onto.length && !/-(tip|lip)$/.test(id)) continue;
    out.push({
      ...{ id, p, r, water: [...own, ...onto, ...off].every((x) => x.water) },
      // (a groove that goes straight down the bark leaves by the bottom)
      gaps: lie.filter((x) => !x.steep),
      spouts: off.map((x) => {
        const e = x.pts[x.pts.length - 1];
        const lev = Math.hypot(e[0] - p[0], e[2] - p[2]);
        return lev > 0.6 ? Math.atan2(e[0] - p[0], e[2] - p[2]) : (lie[0]?.turn ?? 0) + Math.PI;
      }),
    });
  }
  return out;
};
const FLAT = 0.05;
/** The height of its rim over its water, all round. */
export const rimAt = (b: Burl, turn: number) => {
  let y = 0.2 + 0.05 * Math.sin(turn * 3 + b.p[0]) + 0.03 * Math.sin(turn * 5 + b.p[2]);
  for (const g of b.gaps) {
    const wide = Math.asin(clamp(g.half / b.r, 0, 0.95));
    y = mix(Math.min(y, g.y - 0.12), y, smooth(wide * 0.85, wide * 1.3, Math.abs(turnGap(turn, g.turn))));
  }
  for (const s of b.spouts) y = mix(Math.min(y, -FLAT), y, smooth(0.25, 0.6, Math.abs(turnGap(turn, s))));
  return y;
};
/** How far out its rim stands: a spout reaches over the edge. */
const outAt = (b: Burl, turn: number) => b.r * (1 + 0.04 * Math.sin(turn * 4 + b.p[2]) + 0.3 * b.spouts.reduce((a, s) => Math.max(a, 1 - smooth(0.05, 0.6, Math.abs(turnGap(turn, s)))), 0));

export const growBurls = (g: Grow, list: readonly Burl[], bark: RGB) => {
  for (const b of list) {
    const wide = b.r > 1;
    g.spun(
      b.p,
      (v, a) => {
        const [R, top] = [outAt(b, a), rimAt(b, a)];
        const deep = b.r * 0.5;
        // the inside up to the rim, over it, and down outside to a knot underneath
        if (v < 0.4) return [(v / 0.4) * R * 0.94, mix(-deep, top, (v / 0.4) ** 2.6)];
        if (v < 0.62) return [R * mix(0.94, 1.14, (v - 0.4) / 0.22), top + 0.05 * Math.sin(((v - 0.4) / 0.22) * Math.PI) - 0.04 * ((v - 0.4) / 0.22)];
        const w = (v - 0.62) / 0.38;
        return [b.r * 1.14 * Math.cos(w * Math.PI * 0.5) + (R - b.r) * 1.14 * (1 - w) ** 2, mix(top - 0.04, -b.r * 0.95, Math.sin(w * Math.PI * 0.5))];
      },
      wide ? 26 : 18,
      wide ? 11 : 8,
      { kind: "bark", flip: true, col: (_, v) => tone(bark, v < 0.4 ? 0.7 : v < 0.7 ? 1.35 : 1), far: [3, 2] },
    );
  }
};
/** How far its water reaches, all round: not out over a dip that lies lower. */
export const fillAt = (b: Burl, turn: number) => b.gaps.reduce((r, g) => (g.y < -FLAT && Math.abs(turnGap(turn, g.turn)) < 0.6 ? Math.min(r, b.r * 0.75) : r), outAt(b, turn) * (b.spouts.some((s) => Math.abs(turnGap(turn, s)) < 0.4) ? 1.08 : 0.9));

/** So much of a line from its beginning on is left away, measured level. */
const from = (pts: readonly V3[], d: number): V3[] => {
  const o = pts[0];
  let k = 1;
  const lev = (q: V3) => Math.hypot(q[0] - o[0], q[2] - o[2]);
  while (k < pts.length - 1 && lev(pts[k]) <= d) k++;
  const [da, db] = [lev(pts[k - 1]), lev(pts[k])];
  // (one that goes straight down has nothing to leave away)
  if (db <= d) return [...pts];
  const t = clamp((d - da) / (db - da));
  const q: V3 = [mix(pts[k - 1][0], pts[k][0], t), mix(pts[k - 1][1], pts[k][1], t), mix(pts[k - 1][2], pts[k][2], t)];
  return [q, ...pts.slice(k)];
};
/** A channel between its burls: the groove ends inside their rims, and what runs in it dips into their water. */
export const between = (r: Run, a: Burl | undefined, b: Burl | undefined): { groove: V3[]; runs: V3[] } => {
  let [groove, runs]: V3[][] = [[...r.pts], [...r.pts]];
  for (const x of [a, b]) {
    // (one that goes straight down the bark leaves by the bottom, whole)
    if (x?.gaps.some((g) => g.run === r.id)) {
      groove = from(groove, x.r * 0.86);
      const cut = from(runs, x.r * 0.9);
      const q = cut[0];
      const [dx, dz] = [q[0] - x.p[0], q[2] - x.p[2]];
      runs = [[x.p[0] + dx * 0.55, x.p[1] - FLAT, x.p[2] + dz * 0.55], [x.p[0] + dx * 0.8, x.p[1] + Math.min(0.02, (q[1] - x.p[1]) * 0.5), x.p[2] + dz * 0.8], ...cut];
    }
    groove.reverse();
    runs.reverse();
  }
  return { groove, runs };
};
/** A fall out of a burl leaves by its spout, and is on its own way some units further down. */
export const offRim = (pts: readonly V3[], b: Burl | undefined, k = 0): V3[] => {
  const s = b?.spouts[k];
  if (!b || s === undefined) return [...pts];
  const out: V3 = [Math.sin(s), 0, Math.cos(s)];
  const R = outAt(b, s);
  const o = b.p;
  const rest = pts.slice(1).map((p): V3 => {
    const down = o[1] - p[1];
    const lev = (p[0] - o[0]) * out[0] + (p[2] - o[2]) * out[2];
    // (never back through the bowl)
    return add(p, mul(out, Math.max(0, R * 1.35 - Math.max(0, lev)) * (1 - smooth(2, 14, down))));
  });
  const first = [add(o, mul(out, b.r * 0.7)), add(o, [out[0] * R * 1.02, -0.01, out[2] * R * 1.02]), add(o, [out[0] * R * 1.26, -b.r * 0.35, out[2] * R * 1.26])];
  return [...first, ...rest.filter((p) => o[1] - p[1] > b.r * 0.4)];
};

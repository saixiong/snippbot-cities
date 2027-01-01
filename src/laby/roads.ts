/** The living roads: limbs worn flat, braided vines, arched roots. What one walks on is what has grown. */
import { add, along, clamp, curve, dice, lerp, mix, mul, noise, smooth, sub, TAU, type V3 } from "./base";
import { GREENS, type Leaves } from "./leaves";
import { blend, frames, type Grow, type Lamps, rgb, tone } from "./mesh";
import { NODES, WAYS, type Way, waysNear } from "./net";
import { bed, BOUGHS, DISTRICTS, districtAt, ELDERS, elderMid, elderMost, girth, LIMBS } from "./plan";
import { limbBody, twig } from "./tree";
import { groundBeside } from "./street";
import { hollowsOn } from "./hollow";
import { atLanding } from "./swings";

const VINE = ["#6f7f3e", "#7f7440", "#5d7446", "#8a7a4c", "#66693a"].map(rgb);
const WORN = rgb("#c09a68");
const ROOT = rgb("#6a5140");
export const mossOf = (p: V3) => rgb(DISTRICTS.find((d) => d.id === districtAt(p))!.moss);
export const widthAt = (w: Way, t: number) => mix(w.w[0], w.w[1], t);

/** The tint that tells the skin that a strip is dusk moss all over, and no trodden bark (skin.ts, kind 8). */
export const MOSS = rgb("#4fe08a");
/**
 * What feet have worn into the bark: the bark itself, its ridges trodden low, palest in the middle. Its edge carries
 * how near it is (Sheet.sub 5 to 9), and the skin frays it there into the moss of the bark beneath (skin.ts kind 8), so
 * no board with a border lies on the road. Lane rules (stage 2) keeps this function.
 */
const tread = (g: Grow, w: Way, lift: number, share: number) => {
  const f = frames(w.pts);
  const n = w.pts.length - 1;
  g.sheet(
    6,
    n,
    (u, v) => {
      const i = Math.round(v * n);
      const x = (u - 0.5) * widthAt(w, v) * share;
      return add(w.pts[i], add(mul(f[i].side, x), [0, lift - Math.abs(u - 0.5) * 0.08, 0]));
    },
    {
      kind: "worn",
      flip: true,
      // the colour of the root's own bark where it is on top (roads below), so that the frayed edge meets it unseen
      col: (_, __, p) => tone(ROOT, 0.95 + noise(p[0] * 0.09, 2, p[2] * 0.09) * 0.2),
      sub: (u) => 5 + Math.abs(u - 0.5) * 2 * 4,
    },
  );
};
/**
 * How far a root road's skin is from its middle line at the turn `a` (0 to the side, a quarter turn up): its upper half
 * a flattened round (a superellipse), worn flat where feet go and turning round into the flanks with no edge for the
 * moss to stop at; its lower half round and knotted as before. The middle line lies ROOT_TOP times half the width below
 * the walked line.
 */
export const ROOT_TOP = 0.85;
export const rootSection = (half: number, a: number, t: number, id: number) => {
  const knots = 1 + (0.1 * Math.sin(a * 3 + id) + 0.06 * Math.sin(a * 7 + t * 5)) / 1.05;
  const up = Math.sin(a);
  if (up <= 0) return half * 1.05 * knots;
  const [A, B, P] = [1.05 * half, ROOT_TOP * half, 2.6];
  const r = ((Math.abs(Math.cos(a)) / A) ** P + (up / B) ** P) ** (-1 / P);
  return r * (1 + (knots - 1) * (1 - up) ** 3);
};
/**
 * Whether the ground goes on beside an edge, so that no rail belongs there: another street (or a bough's broad top) lies
 * at about the same height within a step of it. A rail across such a place would lie on the ground like fallen twigs.
 */
export const covered = (p: V3, self: number) => groundBeside(p, self);
/**
 * Whether a rail along these points would lie across a street (its own too, in a tight bend): over the middle half of
 * it, between its ground and a person's waist. Where two streets meet at a slant, the one's edge runs on over the
 * other's walked middle.
 */
export const across = (line: readonly V3[]) => {
  // (nor across the landing of a swingvine)
  if (line.some((p) => atLanding(p))) return true;
  middles ??= walked();
  const { at, cells } = middles;
  for (const [x, y, z] of line)
    for (const k of cells.get(midKey(x, z)) ?? []) {
      const [dx, dz] = [at[k + 3] - at[k], at[k + 5] - at[k + 2]];
      const t = clamp(((x - at[k]) * dx + (z - at[k + 2]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const over = y - mix(at[k + 1], at[k + 4], t);
      if (over > -0.05 && over < 1.2 && Math.hypot(x - at[k] - dx * t, z - at[k + 2] - dz * t) < at[k + 6]) return true;
    }
  return false;
};
/** The middle halves of all streets that are always there, piece by piece, by the square of the ground they lie over. */
const MID = 3;
const midKey = (x: number, z: number) => (Math.floor(x / MID) + 1024) * 4096 + Math.floor(z / MID) + 1024;
let middles: { at: number[]; cells: Map<number, number[]> } | null = null;
const walked = () => {
  const at: number[] = [];
  const cells = new Map<number, number[]>();
  for (const w of WAYS) {
    if (w.hours !== "always") continue;
    const n = w.pts.length - 1;
    for (let i = 0; i < n; i++) {
      const [a, b, r] = [w.pts[i], w.pts[i + 1], widthAt(w, (i + 0.5) / n) / 4];
      const k = at.push(...a, ...b, r) - 7;
      for (let x = Math.floor((Math.min(a[0], b[0]) - r) / MID); x <= Math.floor((Math.max(a[0], b[0]) + r) / MID); x++)
        for (let z = Math.floor((Math.min(a[2], b[2]) - r) / MID); z <= Math.floor((Math.max(a[2], b[2]) + r) / MID); z++) {
          const key = midKey(x * MID, z * MID);
          const c = cells.get(key);
          if (c) c.push(k);
          else cells.set(key, [k]);
        }
    }
  }
  return { at, cells };
};
/** For the check of high edges: per way, how many stretches of its edges have a rail or net, and how many are bare. */
export const RAILED = new Map<number, { railed: number; bare: number }>();
const note = (id: number, railed: boolean) => {
  const r = RAILED.get(id) ?? { railed: 0, bare: 0 };
  if (railed) r.railed++;
  else r.bare++;
  RAILED.set(id, r);
};
/** Vines braided three, five or seven thick. */
const braid = (g: Grow, w: Way, sag = 0) => {
  const f = frames(w.pts);
  const n = w.pts.length - 1;
  const wide = Math.max(w.w[0], w.w[1]);
  const many = wide > 4.4 ? 7 : wide > 2.7 ? 5 : 3;
  const col = VINE[w.id % VINE.length];
  const turns = Math.max(1, Math.round(w.long / (wide * 3.4)));
  // where it ends in the air at a fork of streets, its strands draw together and thin, never a blunt bundle (FINISH 7c)
  const [a0, a1] = [grown(w.pts[0]), grown(w.pts[n])];
  const e = Math.min(0.35, 2.6 / Math.max(1, w.long));
  const end = (t: number) => (a0 ? 1 : 0.25 + 0.75 * smooth(0, e, t)) * (a1 ? 1 : 0.25 + 0.75 * smooth(1, 1 - e, t));
  for (let k = 0; k < many; k++) {
    const line = w.pts.map((p, i): V3 => {
      const t = i / n;
      const half = (widthAt(w, t) / 2) * end(t);
      const a = (k / many) * TAU + t * turns * TAU;
      const r = (half * 1.15) / Math.sqrt(many) / 1.05;
      const thick = (half * 1.1) / Math.sqrt(many);
      const side = Math.cos(a) * (half - r * 0.7);
      // where feet go (within a person's width of the middle, and over the whole tread) a strand's top stays just
      // under the walking line: braided, but walkable, nobody stands sunk in a strand
      let up = Math.sin(a) * r * 0.55 - r * 0.95 - sag;
      if (Math.abs(side) < half * 0.8) up = Math.min(up, -thick - 0.03);
      return add(p, add(mul(f[i].side, side), [0, up, 0]));
    });
    g.tube(line, (t) => ((widthAt(w, t) / 2) * end(t) * 1.1) / Math.sqrt(many), wide < 3 ? 5 : 6, { kind: "wood", col: tone(col, 0.72 + (k % 3) * 0.16), far: [2, 2], dim: k % 2 ? [0, 0] : [2, 6] });
  }
};
/**
 * The line of a living rail on one side of a way: it grows out of the road's edge, rises to hand height and goes back
 * into the edge at the other end, never ends in the air. `up` says how far up it is at each point, 0 to 1.
 */
export const railLine = (w: Way, s: number, high = 0.62) => {
  const f = frames(w.pts);
  const n = w.pts.length - 1;
  const run: number[] = [0];
  for (let i = 1; i <= n; i++) run.push(run[i - 1] + Math.hypot(w.pts[i][0] - w.pts[i - 1][0], w.pts[i][1] - w.pts[i - 1][1], w.pts[i][2] - w.pts[i - 1][2]));
  const L = run[n] || 1;
  const rise = Math.min(2.2, L * 0.3);
  const up = (i: number) => smooth(0, rise, run[i]) * smooth(0, rise, L - run[i]);
  const line = w.pts.map((p, i): V3 => add(p, add(mul(f[i].side, s * (widthAt(w, i / n) / 2) * 0.97), [0, -0.15 + (high + 0.15 + Math.sin(i * 1.3 + w.id) * 0.05) * up(i), 0])));
  return { line, up, f };
};
/**
 * Tendrils for a handrail: a thin one grows out of the road's edge, rises to the hand and goes back (railLine), and here
 * and there one curls off it down to the vine it came from. No posts.
 */
const tendrils = (g: Grow, w: Way, sides: readonly number[]) => {
  const col = tone(VINE[(w.id + 3) % VINE.length], 0.9);
  const n = w.pts.length - 1;
  const f0 = frames(w.pts);
  for (const s of sides) {
    // only along the stretch where the ground does not go on beside the edge: it grows out of the edge where that
    // stretch begins and goes back into it where it ends
    const open = w.pts.map((p, i) => {
      const half = widthAt(w, i / n) / 2;
      return !covered(add(p, mul(f0[i].side, s * (half + 0.5))), w.id);
    });
    if (!open.includes(true)) continue;
    // a short open stretch still gets its handrail, a step longer at both ends
    const i0 = Math.max(0, open.indexOf(true) - 1);
    const i1 = Math.min(n, open.lastIndexOf(true) + 1);
    if (i1 - i0 < 1) continue;
    // it goes back into the edge before a street that crosses there, and grows out again behind it
    const spot = (t: number): V3 => lerp(w.pts[Math.floor(t)], w.pts[Math.min(n, Math.floor(t) + 1)], t % 1);
    const shut = (t: number) => {
      const out = mul(lerp(f0[Math.floor(t)].side, f0[Math.min(n, Math.floor(t) + 1)].side, t % 1), s * (widthAt(w, t / n) / 2) * 0.97);
      return across([-0.15, 0.1, 0.4, 0.7].map((y) => add(spot(t), add(out, [0, y, 0]))));
    };
    for (let a = i0; a <= i1; a++) {
      if (shut(a)) continue;
      let b = a;
      while (b < i1 && !shut(b + 1)) b++;
      // as near to the crossing street as it is clear, in quarters of a step
      const near = (from: number, to: number) => [0.75, 0.5, 0.25].map((k) => from + (to - from) * k).find((t) => !shut(t)) ?? from;
      const [ta, tb] = [a > i0 ? near(a, a - 1) : a, b < i1 ? near(b, b + 1) : b];
      const pts = [...(ta < a ? [spot(ta)] : []), ...w.pts.slice(a, b + 1), ...(tb > b ? [spot(tb)] : [])];
      if (pts.length > 1) handrail(g, { ...w, pts, w: [widthAt(w, ta / n), widthAt(w, tb / n)] }, s, col);
      a = b;
    }
  }
};
/** One stretch of handrail along a side of `part`, with a curl now and then down to the strand at the edge. */
const handrail = (g: Grow, part: Way, s: number, col: V3) => {
  const { line, up, f } = railLine(part, s, 0.7);
  note(part.id, true);
  g.tube(line, (t) => 0.05 + 0.02 * Math.sin(Math.PI * t), 3, { kind: "wood", col, far: [0, 0], dim: [0, 0] });
  const m = part.pts.length - 1;
  for (let i = 2; i < m - 1; i += 3 + (part.id % 2)) {
    if (up(i) < 0.7) continue;
    const foot = add(part.pts[i], add(mul(f[i].side, s * (widthAt(part, i / m) / 2) * 0.85), [0, -0.25, 0]));
    const mid = add(lerp(foot, line[i], 0.5), mul(f[i].side, s * 0.35));
    const curl = curve([line[i], mid, foot], 0.3);
    if (!across(curl)) g.tube(curl, (t) => 0.035 * (1 - t * 0.5), 3, { kind: "wood", col, far: [0, 0], dim: [0, 0] });
  }
};
/** Living rails: young twigs trained in arches from one to the next, knotted where they cross, never posts and a line. */
const loops = (g: Grow, w: Way, sides: readonly number[], light = false) => {
  const f = frames(w.pts);
  const n = w.pts.length - 1;
  const col = tone(VINE[(w.id + 1) % VINE.length], 0.75);
  for (const s of sides) {
    const edge = (i: number, y: number): V3 => add(w.pts[i], add(mul(f[i].side, s * (widthAt(w, i / n) / 2) * 0.95), [0, y, 0]));
    const step = Math.max(2, Math.round(2.4 / (w.long / n)));
    for (let i = 0; i + step <= n; i += step) {
      const j = i + step;
      const high = 0.55 + dice(w.id + i) * 0.35;
      const mid = Math.round((i + j) / 2);
      // where the ground goes on beside the edge (another street, a bough's top) no rail: it would lie there like twigs
      if (light && covered(add(w.pts[mid], mul(f[mid].side, s * (widthAt(w, mid / n) / 2 + 0.5))), w.id)) continue;
      // where another street crosses its foot, a shorter one beside it, or none
      const arch = (a: number, b: number, low: number, top: number) =>
        curve([edge(a, low), b - a > 1 ? edge(Math.round((a + b) / 2), top) : add(lerp(edge(a, 0), edge(b, 0), 0.5), [0, top * 0.8, 0]), edge(b, low)], light ? 1.2 : 0.7);
      const arc = [[i, j], [i + 1, j], [i, j - 1], [i + 1, j - 1], [i + 2, j], [i, j - 2]]
        .filter(([a, b]) => b > a)
        .map(([a, b]) => arch(a, b, -0.15, high + 0.1 * Math.sin(i + w.id)))
        .find((x) => !across(x));
      if (!arc) continue;
      note(w.id, true);
      g.tube(arc, (t) => 0.06 + 0.03 * Math.sin(t * Math.PI), 3, { kind: "wood", col: tone(col, 0.85 + dice(i * 3 + w.id) * 0.3) });
      // a second arch, offset by half, so that they cross
      if (j + step / 2 <= n && dice(w.id * 7 + i) < (light ? 0.2 : 0.4)) {
        const [a, b] = [i + Math.floor(step / 2), Math.min(n, j + Math.floor(step / 2))];
        const second = arch(a, b, -0.1, high * 0.8);
        if (!across(second)) g.tube(second, 0.05, 3, { kind: "wood", col });
      }
    }
  }
};
/** Whether a point lies in living wood a branch street can grow out of: Anwe, an Elder's trunk, a bough or limb. */
const grown = (p: V3) => {
  if (p[1] < 300 && Math.hypot(p[0], p[2]) < girth(p[1]) + 3) return true;
  for (const e of ELDERS) {
    if (Math.abs(e.x - p[0]) > 40 || Math.abs(e.z - p[2]) > 40 || p[1] > e.h) continue;
    const m = elderMid(e, p[1]);
    if (Math.hypot(p[0] - m[0], p[2] - m[2]) < elderMost(e, Math.max(0, p[1])) + 2.5) return true;
  }
  for (const b of [...BOUGHS, ...LIMBS]) for (let i = 0; i < b.pts.length; i += 2) if (Math.hypot(p[0] - b.pts[i][0], p[1] - b.pts[i][1], p[2] - b.pts[i][2]) < b.half(i / (b.pts.length - 1)) + 2.5) return true;
  return false;
};
/** Catch-nets along both edges of a high bridge: knotted cord slung out and down from the edge, its outer cord up again. */
const nets = (g: Grow, w: Way) => {
  note(w.id, true);
  const f = frames(w.pts);
  const n = w.pts.length - 1;
  const col = tone(rgb("#9a8a5e"), 0.85);
  for (const s of [-1, 1]) {
    /** a point of the net `u` across it, 0 at the bridge to 1 at its outer cord, slung out by `slack` (0 to 1) */
    const knot = (u: number, i: number, slack: number): V3 => {
      const half = widthAt(w, i / n) / 2;
      // hangs lowest a little out from the edge, deeper towards the middle of the bridge
      const down = (1.2 + 1.1 * Math.sin((Math.PI * i) / n)) * Math.sin(Math.PI * Math.min(1, u * 1.15));
      return add(w.pts[i], add(mul(f[i].side, s * half * (1.02 + u * 0.75 * slack)), [0, -0.45 - down * slack + u * 0.25, 0]));
    };
    // where another street joins on beside the bridge's end it has not begun yet: no cord over that street
    // (the longest stretch between two such streets)
    let [i0, i1] = [0, -1];
    for (let i = 0, from = 0; i <= n; i++) {
      if (across([knot(1, i, 1), knot(1, i, 0.4), knot(1, i, 0)])) from = i + 1;
      else if (i - from > i1 - i0) [i0, i1] = [from, i];
    }
    if (i1 - i0 < 3) continue;
    // drawn together at both ends, tied to the bridge's edge there
    const at = (u: number, v: number) => knot(u, i0 + Math.round(v * (i1 - i0)), smooth(0, 0.14, v) * smooth(1, 0.86, v));
    g.sheet(4, i1 - i0, at, { kind: "net", both: true, col, far: [0, 0], dim: [0, 0] });
    g.tube(Array.from({ length: i1 - i0 + 1 }, (_, i) => at(1, i / (i1 - i0))), 0.05, 3, { kind: "wood", col, far: [0, 0], dim: [0, 0] });
  }
};
/** Stems of leaves grown into steps. */
const steps = (g: Grow, w: Way) => {
  const many = Math.floor(w.long / 0.85);
  for (let i = 0; i < many; i++) {
    const { p, dir } = along(w.pts, (i + 0.5) * 0.85);
    const l = Math.hypot(dir[0], dir[2]) || 1;
    const side: V3 = [dir[2] / l, 0, -dir[0] / l];
    const half = (widthAt(w, i / many) / 2) * 0.86;
    const ahead: V3 = [dir[0] / l, 0, dir[2] / l];
    // a leaf stem lying across the way: a slab, a little bowed, no more
    g.sheet(2, 1, (u, v) => add(p, add(mul(side, (u - 0.5) * 2 * half), add(mul(ahead, (v - 0.5) * 0.3), [0, 0.12 - Math.abs(u - 0.5) * 0.1, 0]))), { kind: "wood", flip: true, col: tone(WORN, 0.7 + dice(i) * 0.3), far: [0, 0], dim: [0, 0] });
  }
};
/** The same line with fewer points: a way is measured finely, but drawn in steps of about `step`. */
export const thinned = (pts: readonly V3[], step: number): V3[] => {
  const out: V3[] = [pts[0]];
  let run = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    if (run >= step) {
      out.push(pts[i]);
      run = 0;
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
};
/** The same way with `a` units cut off its start and `b` off its end (no more than `most` of it in all). */
const cut = (w: Way, a: number, b: number, most = 0.8): Way => {
  const run: number[] = [0];
  for (let i = 1; i < w.pts.length; i++) run.push(run[i - 1] + Math.hypot(w.pts[i][0] - w.pts[i - 1][0], w.pts[i][1] - w.pts[i - 1][1], w.pts[i][2] - w.pts[i - 1][2]));
  const L = run[run.length - 1];
  if (a + b > L * most) {
    const k = (L * most) / (a + b || 1);
    a *= k;
    b *= k;
  }
  const at = (d: number) => along(w.pts, d).p;
  const pts: V3[] = [at(a), ...w.pts.filter((_, i) => run[i] > a + 0.3 && run[i] < L - b - 0.3), at(L - b)];
  return { ...w, pts, w: [widthAt(w, a / (L || 1)), widthAt(w, 1 - b / (L || 1))], long: L - a - b };
};
const inHollow = (w: Way, d: number) => hollowsOn(w.id).some((h) => d > h.from - 1.5 && d < h.to + 1.5);
/** The stretches of a street that lie under the open sky: in a hollow its floor and its edges are the hollow's own (hollow-grown.ts). */
const openParts = (w: Way): Way[] => {
  const list = hollowsOn(w.id);
  if (!list.length) return [w];
  const out: Way[] = [];
  let d = 0;
  for (const h of [...list, null]) {
    const end = h ? h.from + 0.3 : w.long;
    if (end - d > 1.2) out.push(cut(w, d, w.long - end, 1));
    if (h) d = h.to - 0.3;
  }
  return out;
};
/**
 * The broad boughs have their own edges, beyond the streets on them: side twigs trained into a woven railing along both,
 * from beyond the plaza to near the tip, open wherever a way leaves the bough there.
 */
export const boughRails = (g: Grow) => {
  for (const [k, b] of BOUGHS.entries()) {
    const f = frames(b.pts);
    const n = b.pts.length - 1;
    const col = tone(VINE[k % VINE.length], 0.75);
    for (const s of [-1, 1]) {
      const edge = (i: number, y: number): V3 => add(b.pts[i], add(mul(f[i].side, s * b.half(i / n) * 0.8), [0, y, 0]));
      for (let i = Math.round(n * 0.1); i + 2 <= Math.round(n * 0.94); i += 2) {
        const [j, mid] = [i + 2, i + 1];
        const m = edge(mid, 0);
        // a way that leaves the bough here keeps its gap
        if (waysNear(m[0], m[2], 6).some((w) => w.hours === "always" && w.on !== b.id && w.pts.some((q) => Math.abs(q[1] - m[1]) < 2 && Math.hypot(q[0] - m[0], q[2] - m[2]) < 2.6))) continue;
        const high = 0.6 + dice(k * 31 + i) * 0.3;
        const arc = curve([edge(i, -0.1), edge(mid, high), edge(j, -0.1)], 1.1);
        if (across(arc)) continue;
        g.tube(arc, (t) => 0.07 + 0.03 * Math.sin(t * Math.PI), 3, { kind: "wood", col: tone(col, 0.85 + dice(i * 3 + k) * 0.3), far: [0, 0], dim: [0, 0] });
        const second = curve([edge(mid, -0.1), edge(j, high * 0.8), edge(Math.min(n, j + 1), -0.1)], 1.1);
        if (dice(k * 7 + i) < 0.3 && !across(second)) g.tube(second, 0.05, 3, { kind: "wood", col, far: [0, 0], dim: [0, 0] });
      }
    }
  }
};
export const roads = (g: Grow, fine: Grow, leaves: Leaves, all: readonly Way[] = WAYS) => {
  RAILED.clear();
  // What draws only into `fine` (rails, tendrils, nets, steps) is, on the page, grown whole after the first picture:
  // its questions too (where the ground goes on beside an edge), not only its sheets (Grow.later).
  const soon = (f: () => void) => (fine.later ? fine.later.push(f) : f());
  soon(() => boughRails(fine));
  // Where streets meet, each one's worn middle and rails stop at the edge of the others, and the meeting place is one
  // worn round of its own: no worn strips lying across each other like torn paper, no rail across a street.
  const meet = new Map<number, number[]>();
  const arms = new Map<number, { w: Way; k: 0 | 1 }[]>();
  for (const w of all)
    if (w.hours === "always" && w.kind !== "root" && !(w.form === "ring" && w.on?.startsWith("elder")))
      for (const [n, k] of [[w.a, 0], [w.b, 1]] as const) {
        meet.set(n, [...(meet.get(n) ?? []), w.w[k] / 2]);
        arms.set(n, [...(arms.get(n) ?? []), { w, k }]);
      }
  // a worn round only where small streets meet; on a broad bough the street is one surface already
  const pad = (here: readonly number[] | undefined) => !!here && here.length >= 3 && Math.max(...here) < 4.5;
  const room = (w: Way, end: 0 | 1) => {
    const here = meet.get(end ? w.b : w.a) ?? [];
    if (!pad(here)) return 0;
    // the widest other street there, less a little so the worn ways still touch
    const mine = w.w[end] / 2;
    let other = 0;
    let skipped = false;
    for (const h of here) {
      if (!skipped && Math.abs(h - mine) < 1e-9) skipped = true;
      else other = Math.max(other, h);
    }
    return Math.max(0, other * 0.85);
  };
  for (const [n, here] of meet) {
    if (!pad(here)) continue;
    const c = NODES[n].p;
    const r = Math.max(...here) * 1.05;
    const m = mossOf(c);
    // it lies in the slope of the two broadest streets there: a level round would stand out over the one that falls
    const lean = [...arms.get(n)!].sort((a, b) => b.w.w[b.k] - a.w.w[a.k]).slice(0, 2).map(({ w, k }) => {
      const q = along(w.pts, k ? Math.max(0, w.long - r) : Math.min(w.long, r)).p;
      const [x, y, z] = sub(q, c);
      const l = Math.hypot(x, z) || 1;
      return { x: x / l, z: z / l, up: clamp(y / l, -0.6, 0.6) };
    });
    const slope = (x: number, z: number) => {
      const t = lean.map((a) => Math.max(0, a.x * x + a.z * z));
      const all = t.reduce((a, b) => a + b, 0);
      return all < 1e-6 ? 0 : lean.reduce((y, a, i) => y + (a.up * t[i] * t[i]) / all, 0);
    };
    g.sheet(
      18,
      3,
      (u, v) => {
        const a = u * TAU;
        const rr = r * v * (1 + 0.08 * Math.sin(a * 3 + n));
        const [x, z] = [Math.sin(a) * rr, Math.cos(a) * rr];
        return [c[0] + x, c[1] + 0.1 - v * v * 0.04 + slope(x, z), c[2] + z];
      },
      { kind: "worn", flip: true, round: true, nor: [0, 1, 0], col: (_, v, p) => blend(tone(WORN, 0.85 + noise(p[0] * 0.3, p[1], p[2] * 0.3) * 0.15), tone(m, 0.75), smooth(0.55, 1, v + noise(p[0] * 0.4, 3, p[2] * 0.4) * 0.2)) },
    );
  }
  for (const whole of all) {
    if (whole.hours !== "always") continue;
    const wide = Math.max(whole.w[0], whole.w[1]);
    const w: Way = { ...whole, pts: thinned(whole.pts, whole.form === "coil" || whole.form === "ring" ? clamp(wide * 0.5, 1.6, 2.8) : clamp(wide * 0.45, 1.6, 3.2)) };
    const n = w.pts.length - 1;
    const half = (t: number) => widthAt(w, t) / 2;
    if (w.kind === "root" && w.form !== "ring") {
      const mids = w.pts.map((p, i): V3 => [p[0], p[1] - half(i / n) * ROOT_TOP, p[2]]);
      g.tube(
        mids,
        (t, a) => rootSection(half(t), a, t, w.id),
        w.lane ? 10 : 16,
        { kind: "bark", col: (u, _, p) => tone(ROOT, 0.55 + 0.4 * Math.max(0, Math.sin(u * TAU)) + noise(p[0] * 0.09, 2, p[2] * 0.09) * 0.2) },
      );
      for (const part of openParts(w)) tread(g, part, 0.05, 0.78);
      // a root that climbs has knotted into steps
      if (w.steps) soon(() => steps(fine, w));
      // Legs go down into the dark on both sides: the arches of the Underglow.
      const every = w.lane ? 17 : 21;
      for (let d = every / 2; d < w.long; d += every) {
        const { p, dir } = along(w.pts, d);
        const s = Math.round(d / every) % 2 ? 1 : -1;
        const side: V3 = [dir[2] * s, 0, -dir[0] * s];
        const h = half(d / w.long);
        const out = h + 3.5 + dice(d + w.id) * 5;
        const foot = add(p, mul(side, out));
        foot[1] = bed(foot[0], foot[2]) - 1;
        if (p[1] - foot[1] > 3) twig(g, add(p, [side[0] * h * 0.5, -h * 0.7, side[2] * h * 0.5]), foot, Math.min(2.6, h * 0.42), Math.min(1.5, h * 0.24), 2.6, w.id + d, 7, ROOT);
      }
      if (!w.lane)
        for (let i = 2; i < n; i += 3) {
          const s = dice(i + w.id) > 0.5 ? 1 : -1;
          if (inHollow(w, (i / n) * w.long)) continue;
          const f = frames(w.pts)[i];
          const at = add(w.pts[i], add(mul(f.side, s * half(i / n) * 0.82), [0, 0.1, 0]));
          leaves.put({ p: at, r: 1.1 + dice(i * 3 + w.id) * 1.3, n: [0, 1, 0], up: [0, 1, 0], col: tone(GREENS[(w.id + i) % GREENS.length], 0.8), form: dice(i + 3) < 0.25 ? 5 : 3 + (i % 2), seed: w.id * 9 + i, sway: 0.15 });
        }
      continue;
    }
    if (w.kind === "branch") {
      // A street round an Elder lies on its gallery (tree.ts): no limb is drawn under it.
      const gallery = w.form === "ring" && w.on?.startsWith("elder");
      if (w.form !== "along" && !gallery) {
        // A span swells where it grows out of a trunk or bough; where it ends in the air at a fork of streets it draws in
        // instead, a branch running on into the next one, never a broad blunt end (FINISH 7c)
        const [a0, a1] = [grown(w.pts[0]), grown(w.pts[w.pts.length - 1])];
        const e = Math.min(0.35, 2.6 / Math.max(1, w.long));
        const end = (t: number) => (a0 ? 1 : 0.2 + 0.8 * smooth(0, e, t)) * (a1 ? 1 : 0.2 + 0.8 * smooth(1, 1 - e, t));
        const flare = (t: number) => (w.form === "span" ? 1 + 0.35 * ((t < 0.5 ? +a0 : +a1) * (2 * t - 1) ** 4) : 1);
        limbBody(g, w.pts, (t) => half(t) * flare(t) * end(t), { seed: w.id, sides: w.lane ? 9 : 14 });
      }
      const inner = gallery ? w : cut(w, room(whole, 0), room(whole, 1));
      // a street round an Elder is the moss and bark of its gallery, not a worn plank
      if (!gallery) tread(g, inner, 0.07, w.form === "along" ? 0.62 : 0.72);
      // where a limb climbs, its bark has been worn into steps
      if (w.steps) soon(() => steps(fine, w));
      // side twigs trained into railings, on every branchway as on the galleries
      if (gallery) soon(() => loops(fine, w, [outside(w)]));
      else for (const part of openParts(inner)) soon(() => loops(fine, part, [-1, 1], true));
      // a bridge high over the air has nets along its edges
      if (w.form === "span" && w.long > 16 && w.pts[n >> 1][1] > 50) soon(() => nets(fine, inner));
      if (w.form === "span")
        for (let i = 1; i < n; i += 3) {
          const f = frames(w.pts)[i];
          const s = i % 2 ? 1 : -1;
          const at = add(w.pts[i], add(mul(f.side, s * (half(i / n) + 1.2)), [0, 0.2 + dice(i) * 0.8, 0]));
          leaves.put({ p: at, r: 1.6 + dice(i * 7 + w.id) * 1.4, n: [f.side[0] * s, 0.6, f.side[2] * s], col: tone(GREENS[(w.id * 3) % GREENS.length], 0.8 + dice(i) * 0.3), form: w.id % 3 === 0 ? 5 : 0, seed: w.id * 13 + i, sway: 0.3 });
        }
      continue;
    }
    if (w.form === "coil" && Math.max(w.w[0], w.w[1]) < 3.4) {
      // A ramp round a trunk is one great vine, flattened on top by feet, with a twist one can see in its skin.
      const mids = w.pts.map((p, i): V3 => [p[0], p[1] - half(i / n) * 0.5, p[2]]);
      // and at both ends it draws in, a vine running on into what it meets, never a disc where it stops (FINISH 7c)
      const e = Math.min(0.35, 2.6 / Math.max(1, w.long));
      const end = (t: number) => 0.18 + 0.82 * smooth(0, e, t) * smooth(1, 1 - e, t);
      g.tube(mids, (t, a) => half(t) * end(t) * (1.02 + 0.08 * Math.sin(a * 3 + t * w.long * 0.7)), 6, { kind: "wood", col: tone(VINE[w.id % VINE.length], 0.85), far: [2, 2], dim: [3, 4] }, { flatTop: (t) => half(t) * end(t) * 0.5 });
      // Moss and fern hang from it all the way round: where the ramp turns away from the eye it is a bundle of green,
      // never a bare round end in the air (FINISH 7c)
      const fv = frames(w.pts);
      for (let i = 1; i < n; i += 2) {
        const s2 = dice(w.id * 3 + i) < 0.5 ? 1 : -1;
        const at = add(w.pts[i], add(mul(fv[i].side, s2 * half(i / n) * 0.9), [0, -half(i / n) * 0.9 - 0.3, 0]));
        leaves.put({ p: at, r: 0.9 + dice(i + w.id) * 0.8, n: [fv[i].side[0] * s2, -0.2, fv[i].side[2] * s2], up: [0, 1, 0], col: tone(GREENS[(w.id + i) % GREENS.length], 0.7 + dice(i * 7 + w.id) * 0.25), form: 1, seed: w.id * 31 + i, sway: 0.4 });
      }
    } else braid(g, w);
    const inner = cut(w, room(whole, 0), room(whole, 1));
    tread(g, inner, 0.02, 0.74);
    if (w.steps) soon(() => steps(fine, w));
    // tendrils for handrails on the vineways
    soon(() => tendrils(fine, inner, w.form === "coil" ? [outside(w)] : [-1, 1]));
    if (w.form === "span" && w.long > 16 && w.pts[n >> 1][1] > 50) soon(() => nets(fine, inner));
    if (w.form === "span")
      // A vine that hangs has others that hang from it.
      for (let i = 2; i < n - 1; i += 2) {
        const f = frames(w.pts)[i];
        const s = i % 4 ? 1 : -1;
        leaves.put({ p: add(w.pts[i], add(mul(f.side, s * half(0.5)), [0, -0.7, 0])), r: 1.2 + dice(i + w.id * 2) * 1.5, n: [f.side[0] * s, 0.4, f.side[2] * s], up: [0, 1, 0], col: tone(GREENS[(w.id * 7 + 2) % GREENS.length], 0.75), form: 1, seed: w.id * 11 + i, sway: 0.35 });
      }
  }
};
/** Which side of a coil looks away from its trunk. */
export const outside = (w: Way) => {
  const i = w.pts.length >> 1;
  const f = frames(w.pts)[i];
  const host = centreOf(w, i);
  const d = (w.pts[i][0] - host[0]) * f.side[0] + (w.pts[i][2] - host[1]) * f.side[2];
  return d > 0 ? 1 : -1;
};
/** A trunk's middle, from the bend of what goes round it. */
const centreOf = (w: Way, i: number): [number, number] => {
  const step = Math.min(4, i, w.pts.length - 1 - i) || 1;
  const [a, b, c] = [w.pts[Math.max(0, i - step)], w.pts[i], w.pts[Math.min(w.pts.length - 1, i + step)]];
  const m: V3 = [(a[0] + c[0]) / 2, 0, (a[2] + c[2]) / 2];
  const [dx, dz] = [m[0] - b[0], m[2] - b[2]];
  return [b[0] + dx * 50, b[2] + dz * 50];
};
void NODES;
void clamp;

/**
 * The ways that keep hours. A day-way is a leaf bridge: one great leaf, its midrib the path, its edges curled up into
 * rails; it furls into both ends at dusk. A night-way is a vine that uncoils after dark, with dusk moss
 * shining along it: a safe path. Both are drawn into a Grow of their own whose points know where they fold to (skin.ts FOLD).
 */
export const hourWays = (g: Grow, lamps: Lamps | null, all: readonly Way[] = WAYS) => {
  for (const whole of all) {
    if (whole.hours === "always") continue;
    const w: Way = { ...whole, pts: thinned(whole.pts, 1.4) };
    const [a, b] = [w.pts[0], w.pts[w.pts.length - 1]];
    const code = (whole.hours === "day" ? 1 : 2) + whole.shift;
    // each point folds to the nearer end
    g.foldOf = (p) => {
      const near = (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2 + (p[2] - a[2]) ** 2 < (p[0] - b[0]) ** 2 + (p[1] - b[1]) ** 2 + (p[2] - b[2]) ** 2 ? a : b;
      return [near[0], near[1], near[2], code];
    };
    const f = frames(w.pts);
    const n = w.pts.length - 1;
    if (whole.hours === "day") {
      const leaf = GREENS[(w.id * 3) % GREENS.length];
      const L = whole.long;
      // A great leaf laid across: flat where one walks, its edges curled up and rippled, a little pointed at both ends.
      // (Not the "leaf" skin: that one thins out near the eye, and nobody's bridge may vanish under their feet.)
      const at = (u: number, v: number): V3 => {
        const i = Math.round(v * n);
        const x = (u - 0.5) * 2;
        const half = widthAt(w, v) / 2 + 0.6;
        const taper = 1 - 0.25 * Math.abs(v - 0.5) * 2;
        const curl = Math.max(0, Math.abs(x) - 0.55) ** 2 * 2.4 + Math.abs(x) ** 3 * 0.18 * Math.sin(v * L * 0.7 + w.id);
        return add(w.pts[i], add(mul(f[i].side, x * half * taper), [0, curl - 0.05, 0]));
      };
      g.sheet(12, n, at, {
        kind: "petal",
        both: true,
        col: (u, v) => {
          const x = Math.abs(u - 0.5) * 2;
          // lighter along the midrib and towards the curled edge, which the light comes through
          return tone(blend(leaf, rgb("#c8d86a"), x < 0.1 ? 0.5 : smooth(0.7, 1, x) * 0.3), 0.82 + 0.12 * Math.sin(v * L * 0.9 + x * 4));
        },
        far: [2, 2],
        dim: [4, 4],
      });
      // the midrib, worn pale by feet
      g.tube(w.pts.map((p): V3 => [p[0], p[1] - 0.18, p[2]]), 0.3, 5, { kind: "wood", col: tone(WORN, 0.85), far: [0, 0], dim: [0, 0] });
      // high over the air a leaf bridge has nets along its edges, and they fold with it
      if (w.pts[n >> 1][1] > 8) nets(g, w);
      // veins from the midrib out to the edges, slanting forward, raised a little: one sees the leaf in them
      for (let d = 1.6, k = 0; d < L - 1.6; d += 2.1 + dice(w.id * 5 + k++) * 1.4)
        for (const s of [-1, 1]) {
          const v0 = d / L;
          const vein: V3[] = [0.08, 0.35, 0.62, 0.9].map((x) => {
            // slanting forward and bending as it goes out, as a leaf's veins do
            const q = at(0.5 + (s * x) / 2, Math.min(1, v0 + ((x * 0.7 + x * x * 0.5) * widthAt(w, v0) * 0.55) / L));
            return [q[0], q[1] + 0.05, q[2]];
          });
          g.tube(vein, (t) => 0.065 * (1 - t * 0.6), 3, { kind: "petal", col: tone(blend(leaf, rgb("#d6e48a"), 0.45), 0.95), far: [0, 0], dim: [0, 0] });
        }
    } else {
      const col = VINE[w.id % VINE.length];
      // two vines side by side, their tops just under the walking line
      const vine = (s: number, i: number): V3 => add(w.pts[i], add(mul(f[i].side, s * widthAt(w, i / n) * 0.3), [0, Math.min(-0.3 + Math.sin(i * 0.9 + s) * 0.12, -widthAt(w, i / n) * 0.24 - 0.03), 0]));
      for (const s of [-1, 1]) g.tube(w.pts.map((_, i) => vine(s, i)), (t) => widthAt(w, t) * 0.24, 6, { kind: "wood", col: tone(col, 0.85) });
      tread(g, w, 0.02, 0.7);
      // tendrils for handrails, as on every vineway
      if (w.pts[n >> 1][1] > 8) tendrils(g, w, [-1, 1]);
      // dusk moss over the shoulder of each vine: after dark it shines green, a safe path, in clumps with bare bark between
      // (skin.ts, the tread in MOSS). Never a tube of light: that looked like neon.
      for (const s of [-1, 1])
        g.sheet(
          4,
          n,
          (u, v) => {
            const i = Math.round(v * n);
            // from just beside the tread, over the top, and down the outside
            const turn = 1.95 - u * 1.9;
            const r = widthAt(w, i / n) * 0.24 * 1.06;
            return add(vine(s, i), add(mul(f[i].side, s * Math.cos(turn) * r), [0, Math.sin(turn) * r, 0]));
          },
          { kind: "worn", both: true, col: MOSS, sub: (u) => 5 + Math.abs(u - 0.5) * 2 * 4 },
        );
      for (let d = 4; d < whole.long - 2 && lamps; d += 11) lamps.put({ p: add(along(whole.pts, d).p, [0, 0.6, 0]), r: 6, col: rgb("#4fe08a"), power: 0.4, when: clamp(0.2 + (1 - along(whole.pts, d).p[1] / 290) * 0.72, 0, 0.98), by: `way-${whole.id}`, means: "path" });
    }
    g.foldOf = null;
  }
};

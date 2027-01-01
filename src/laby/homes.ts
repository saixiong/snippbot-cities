/**
 * Who lives where. Each home has a door on the living roads with two ways out, floors in the shape of what grew, and
 * something that holds it up. Numbers only: the drawing outside, the rooms inside and the checks read the same ones.
 */
import { add, along, clamp, cross, dice, far, last, mix, mul, nearest, polar, sub, TAU, turnOf, unit, type V3 } from "./base";
import {
  bed,
  capMid,
  CAPS,
  type District,
  districtAt,
  ELDERS,
  elderMid,
  elderMost,
  elderR,
  type Kindred,
  SLOTS,
  trunkAt,
  WATER,
} from "./plan";
import { clearOf, grow } from "./net";
import { nameFor } from "./names";
import { clearOfWays, doorBy, free, type Level, nodes, taken, type Use, ways } from "./room";
import { SPOTS } from "./spots";
import GATES from "./homes-gates.json";

export type { Level, Use };

export interface Home {
  id: string;
  n: number;
  name: string;
  line: string;
  kindred: Kindred;
  /** how it has grown */
  form: "hollow" | "burl" | "parasol" | "shelf" | "pod" | "raft" | "nest" | "tent";
  district: District;
  /** its middle, and how much room it takes */
  p: V3;
  r: number;
  h: number;
  /** where one stands before the door, and the turn it looks to */
  door: { node: number; p: V3; turn: number };
  floors: Level[];
  /** what bears it: the living thing, and the points where it is joined to it */
  held: { by: string; at: V3 }[];
  host: string;
  seed: number;
  col: string;
  under: string;
  /** for forms that lean or hang: the point it hangs from or grows out of */
  root: V3;
  /** generations that have added to it: a green room is new, a dark one old */
  age: number;
}
export const HOMES: Home[] = [];
void SPOTS;
/**
 * Every yes or no that decides where a home may stand, baked (homes-gates.json, written by dev/laby-homes-bake.ts).
 * The browser's Math.sin and Math.cos differ from node's in the last bit for a few numbers in a hundred, the dice
 * multiply that by forty thousand, and a home near the edge of "free" then stood in one and not the other: 37 to 53
 * homes of the page were other homes than the rules know (rooms' tour, 28 Dec; proof in dev/laby-homes-check.mjs).
 * Read from the file, both grow the same homes; the answers worked out here are only compared with it.
 */
const RECORD = (globalThis as { __HOMES_RECORD?: boolean }).__HOMES_RECORD === true;
const BITS: string = RECORD ? "" : GATES.bits;
const asked: number[] = [];
/** how many answers worked out here differ from the baked ones (0 in node; a few in a browser) */
export const HOMES_GATES = { asked, picked: [] as number[], differ: 0 };
const PICKS: number[] = RECORD ? [] : ((GATES as { picks?: number[] }).picks ?? []);
const picked = HOMES_GATES.picked;
/** A whole number worked out from the dice or a length (which of a list, how many rooms), baked as well: a number near
 * the edge between two went either way. */
const num = (worked: number) => {
  const i = picked.length;
  picked.push(worked);
  if (i >= PICKS.length) return worked;
  if (PICKS[i] !== worked) HOMES_GATES.differ++;
  return PICKS[i];
};
/** One of a list by the dice, as `choose` does, through `num`. */
const pick = <T>(list: readonly T[], n: number): T => list[num(Math.floor(dice(n) * list.length) % list.length)];
const gate = (worked: boolean) => {
  const i = asked.length;
  asked.push(worked ? 1 : 0);
  if (i >= BITS.length) return worked;
  const baked = BITS.charCodeAt(i) === 49;
  if (baked !== worked) HOMES_GATES.differ++;
  return baked;
};
/** What was already taken and grown when the homes began (a check compares the page and the rules by it). */
export const HOMES_BEGAN = { taken: taken.length, ways: ways.length, nodes: nodes.length };
const USES: Record<Kindred, Use[][]> = {
  bole: [["hall", "sleep"], ["hall", "work", "sleep"], ["kitchen", "study", "sleep"], ["work", "nursery", "sleep"], ["hall", "store", "sleep"], ["study", "sleep", "loft"]],
  cap: [["kitchen", "hall", "terrace"], ["store", "kitchen", "terrace"], ["bath", "hall", "terrace"], ["work", "kitchen", "terrace"], ["kitchen", "nursery", "terrace"]],
  reed: [["deck", "sleep"], ["work", "sleep"], ["kitchen", "loft"], ["deck", "loft"], ["store", "sleep"]],
  skein: [["work", "loft"], ["hall", "sleep"], ["work", "sleep"], ["nursery", "loft"]],
};
type Draft = Omit<Home, "id" | "n" | "name" | "line" | "district" | "seed" | "age"> & { at?: V3 };
const put = (d: Draft) => {
  const n = HOMES.length;
  const { at, ...rest } = d;
  const district = districtAt(at ?? d.p);
  HOMES.push({ ...rest, id: `home-${n}`, n, seed: n * 17 + 5, age: num(Math.floor(dice(n * 3.3) * 5)), district, ...nameFor(n, d.kindred, district) });
  taken.push({ p: d.p, r: d.r });
  return HOMES[n];
};
// ── up the Elders ────────────────────────────────────────────────────
const CAP_COLS: [string, string][] = [
  ["#e0644e", "#f7d3b4"], ["#eaa62f", "#fbe6b0"], ["#2ea69f", "#c8eadd"], ["#7c4390", "#dcbfe6"],
  ["#efe8d6", "#d8c9b4"], ["#c8456a", "#f5c3c6"], ["#d9803a", "#f6dcb8"], ["#4c7fb0", "#d3e3ea"],
];
const SILKS: [string, string][] = [["#e9e2cc", "#c9b88e"], ["#d8e6dc", "#9fb8a0"], ["#f0d2b6", "#c78f6a"], ["#cfd2ea", "#8f95c0"], ["#eed9e2", "#b98aa0"]];
const capLevels = (m: V3, r: number, y: number, dome: number, deep: number, stalk: number, low: number, uses: Use[]): Level[] => {
  // rooms in the stalk, the hall under the gills, the terrace on top
  const out: Level[] = [];
  const mid: [number, number] = [m[0], m[2]];
  const hall = y - deep - 1.9;
  const rooms = num(clamp(Math.floor((hall - low - 0.4) / 2.5), 0, 3));
  for (let i = 0; i < rooms; i++) out.push({ y: hall - (rooms - i) * 2.5, m: mid, r: () => stalk - 0.22, h: 2.3, core: 0, use: i ? "store" : uses[0] });
  out.push({ y: hall, m: mid, r: (t) => r * 0.72 * (1 + 0.03 * Math.sin(t * 5)), h: deep * 0.4 + 1.9, core: 0, use: uses[1] });
  out.push({ y: y + dome * 0.93 + 0.08, m: mid, r: () => r * 0.5, h: 2.6, core: 0, use: "terrace" });
  return out;
};
for (const e of ELDERS) {
  const slots = [...SLOTS[e.n]];
  for (const s of slots) {
    // The way that winds past this height; earlier doors have cut it into pieces.
    const passes = ways.filter((w) => w.on === e.id && w.form === "coil" && Math.min(w.pts[0][1], last(w.pts)[1]) < s.y - 1 && Math.max(w.pts[0][1], last(w.pts)[1]) > s.y + 1);
    const w = passes[0];
    if (gate(!w)) continue;
    let run = 0;
    let at = 0;
    for (let i = 1; i < w.pts.length; i++) {
      const [a, b] = [w.pts[i - 1], w.pts[i]];
      const l = far(a, b);
      if ((a[1] - s.y) * (b[1] - s.y) <= 0) {
        at = run + l * ((s.y - a[1]) / (b[1] - a[1] || 1));
        break;
      }
      run += l;
    }
    if (gate(at < 3 || at > w.long - 3)) continue;
    const step = along(w.pts, at).p;
    const m = elderMid(e, s.y);
    const turn = Math.atan2(step[0] - m[0], step[2] - m[2]);
    const uses = pick(USES[s.kindred], e.n * 7 + s.y);
    if (s.kindred === "bole") {
      const node = grow.cut(w.id, at);
      const floors: Level[] = Array.from({ length: s.floors }, (_, i) => {
        const y = s.y + i * 2.9;
        const c = elderMid(e, y + 1);
        return { y, m: [c[0], c[2]], r: (t: number) => elderR(e, t, y + 1.2) - 0.62, h: 2.8, core: i ? e.r * 0.34 : 0, use: uses[Math.min(i, uses.length - 1)] };
      });
      const c = elderMid(e, s.y + s.h / 2);
      put({
        ...{ kindred: "bole", form: "hollow", p: c, r: elderMost(e, s.y + s.h / 2) + 0.6, h: s.h, host: e.id },
        ...{ door: { node, p: nodes[node].p, turn }, floors, held: [{ by: e.id, at: [c[0], s.y - 1, c[2]] }] },
        ...{ col: "#8a6a4a", under: "#d9b27c", root: [c[0], s.y, c[2]] },
      });
    } else if (s.kindred === "cap") {
      // A hat on a bent stalk that grows out of the bark under the street.
      const r = 3.5 + dice(e.n * 3 + s.y) * 2.1;
      const edge = elderMost(e, s.y) + 3.1;
      const stalk = r * 0.3 + 0.5;
      const d = edge + stalk + 0.35;
      const c: V3 = [m[0] + Math.sin(turn) * d, s.y, m[2] + Math.cos(turn) * d];
      const deep = r * 0.24;
      const y = s.y + 2.5 + 1.9 + deep + 0.3;
      if (gate(!free([c[0], y, c[2]], r + 0.2) || !clearOfWays([c[0], s.y + 3.2, c[2]], r * 0.8, 3, ways.filter((x) => x.on === e.id).map((x) => x.id)))) continue;
      const node = grow.cut(w.id, at);
      const [col, under] = pick(CAP_COLS, e.n * 11 + s.y);
      const root: V3 = [m[0] + Math.sin(turn) * (elderR(e, turn, s.y - 5) - 0.6), s.y - 5, m[2] + Math.cos(turn) * (elderR(e, turn, s.y - 5) - 0.6)];
      put({
        ...{ kindred: "cap", form: "shelf", p: [c[0], y, c[2]], r, h: y + r * 0.5 - s.y, host: e.id },
        door: { node, p: nodes[node].p, turn: turn + Math.PI },
        floors: capLevels(c, r, y, r * 0.5, deep, stalk, s.y - 0.1, uses),
        ...{ held: [{ by: e.id, at: root }], col, under, root },
      });
    } else {
      // A nest slung from a crook of the Elder's own wood.
      const r = 2.5 + dice(e.n * 5 + s.y) * 0.9;
      const d = elderMost(e, s.y) + 3.3 + r;
      const c: V3 = [m[0] + Math.sin(turn) * d, s.y, m[2] + Math.cos(turn) * d];
      if (gate(!free(c, r + 1) || !clearOfWays([c[0], s.y + 2, c[2]], r, 2.4, ways.filter((x) => x.on === e.id).map((x) => x.id)))) continue;
      const node = grow.cut(w.id, at);
      const top: V3 = [c[0], s.y + 7.4, c[2]];
      const grip: V3 = [m[0] + Math.sin(turn) * (elderR(e, turn, s.y + 4) - 0.5), s.y + 4, m[2] + Math.cos(turn) * (elderR(e, turn, s.y + 4) - 0.5)];
      nest(c, r, turn + Math.PI, node, e.id, grip, top, uses, e.n * 5 + s.y, m);
    }
  }
}
// ── on Anwe herself: burls, hanging caps and nests along the three vines that wind round her ──
{
  const vines = () => ways.filter((w) => w.on === "anwe" && w.form === "coil" && w.hours === "always" && w.long > 16);
  let count = 0;
  for (let k = 0; k < 3000 && count < 96; k++) {
    const list = vines();
    const w = list[num(Math.floor(dice(k * 1.73 + 0.4) * list.length))];
    const d = mix(7, w.long - 7, dice(k + 0.29));
    const { p, dir } = along(w.pts, d);
    if (gate(p[1] < 20 || p[1] > 282)) continue;
    const turn = turnOf(p);
    const l = Math.hypot(dir[0], dir[2]) || 1;
    // which side of the vine looks away from the trunk
    let out: V3 = [dir[2] / l, 0, -dir[0] / l];
    if (out[0] * p[0] + out[2] * p[2] < 0) out = mul(out, -1);
    const half = mix(w.w[0], w.w[1], d / w.long) / 2;
    const q = dice(k + 0.83);
    const kindred: Kindred = q < 0.42 ? "bole" : q < 0.72 ? "cap" : "skein";
    const uses = pick(USES[kindred], k + 31);
    if (kindred === "bole") {
      // a burl the trunk has grown round a family: it stands on the inner edge of the vine and swells out of the bark
      const r = 3.3 + dice(k + 0.5) * 1.6;
      const back = mul(out, -(half + r * 0.55));
      const c = add(p, back);
      const bark = trunkAt(turn, p[1] + 2.5);
      const inner = Math.hypot(c[0], c[2]);
      if (gate(inner < bark - r * 0.55)) continue;
      if (gate(!free([c[0], p[1] + 2.6, c[2]], r + 1.4) || !clearOfWays([c[0], p[1] + 3.2, c[2]], r * 0.8, 2.8, [w.id]))) continue;
      const door = add(p, mul(out, -half * 0.55));
      door[1] = p[1];
      const node = doorBy(w, d, door, { but: ["anwe"], kind: "vine", reach: 3 });
      if (gate(node === null) || node === null) continue;
      const y = p[1];
      const body = (t: number, h: number) => r * (0.98 - 0.12 * ((h - 2.2) / 3) ** 2 + 0.05 * Math.sin(t * 4 + k)) - 0.4;
      const root = polar(turn, bark - 1, y + 2.6);
      put({
        ...{ kindred: "bole", form: "burl", p: [c[0], y + 2.6, c[2]], r, h: 6.2, host: "anwe" },
        door: { node, p: door, turn: Math.atan2(out[0], out[2]) },
        floors: [
          { y, m: [c[0], c[2]], r: (t) => body(t, 1.2), h: 2.6, core: 0, use: uses[0] },
          { y: y + 2.75, m: [c[0], c[2]], r: (t) => body(t, 3.9), h: 2.4, core: r * 0.32, use: uses[1] },
        ],
        ...{ held: [{ by: "anwe", at: root }], col: "#7f6247", under: "#d9b27c", root },
      });
    } else {
      const r = kindred === "cap" ? 3.3 + dice(k + 0.9) * 1.8 : 2.4 + dice(k + 0.9) * 1;
      const c = add(p, mul(out, half + r + (kindred === "cap" ? 0.5 : 2)));
      const door = add(p, mul(out, half * 0.6));
      door[1] = p[1] - 0.1;
      if (gate(!free([c[0], c[1] + 2, c[2]], r + 1.6) || !clearOfWays([c[0], c[1] + 2.4, c[2]], r * 0.85, 2.8, [w.id]))) continue;
      if (gate(clearOf([c, add(c, [0, 4, 0]), add(c, [0, -6, 0])], r * 2, ["anwe"]) < 0.4)) continue;
      const node = doorBy(w, d, door, { but: ["anwe"], kind: "vine", reach: 3 });
      if (gate(node === null) || node === null) continue;
      const root = add(p, add(mul(out, half * 0.5), [0, -0.6, 0]));
      if (kindred === "cap") {
        const deep = r * 0.24;
        const stalk = r * 0.3 + 0.5;
        const y = door[1] + 2.5 + 1.9 + deep + 0.3;
        const [col, under] = pick(CAP_COLS, k * 7 + 2);
        put({
          ...{ kindred: "cap", form: "shelf", p: [c[0], y, c[2]], r, h: y + r * 0.5 - door[1], host: "anwe" },
          door: { node, p: door, turn: Math.atan2(-out[0], -out[2]) },
          floors: capLevels(c, r, y, r * 0.5, deep, stalk, door[1] - 0.1, uses),
          ...{ held: [{ by: "anwe-street", at: root }], col, under, root },
        });
      } else {
        c[1] = door[1];
        nest(c, r, Math.atan2(-out[0], -out[2]), node, "anwe", root, add(c, [0, 7.2, 0]), uses, k * 3 + 1);
        // it hangs from the street of the coil, not from the bark
        last(HOMES).held[0].by = "anwe-street";
      }
    }
    count++;
  }
}
function nest(c: V3, r: number, turn: number, node: number, host: string, grip: V3, top: V3, uses: Use[], seed: number, at?: V3) {
  const [col, under] = pick(SILKS, seed);
  const tent = dice(seed + 0.7) < 0.4;
  put({
    ...{ kindred: "skein", form: tent ? "tent" : "nest", p: [c[0], c[1] + 1.4, c[2]], r, h: 5, host },
    ...(at && { at: [at[0], c[1], at[2]] as V3 }),
    door: { node, p: nodes[node].p, turn },
    floors: [
      { y: c[1], m: [c[0], c[2]], r: (t) => r * (0.86 + 0.03 * Math.sin(t * 3 + seed)), h: 2.4, core: 0, use: uses[0] },
      { y: c[1] + 2.5, m: [c[0], c[2]], r: () => r * 0.72, h: 2.0, core: r * 0.28, use: uses[1] },
    ],
    ...{ held: [{ by: host, at: grip }], col, under, root: top },
  });
}

// ── caps that stand on islands, among the great roots ────────────────
for (const c of CAPS) {
  if (gate(c.r < 4.4)) continue;
  const roots = ways.filter((w) => w.kind === "root" && (w.form === "root" || w.form === "ring") && w.long > 12);
  const near = roots
    .map((w) => ({ w, n: nearest(w.pts, [c.x, 8, c.z], true) }))
    .filter((x) => x.n.off < 30 && x.n.off > c.stalk + 1)
    .sort((a, b) => a.n.off - b.n.off);
  for (const { w, n } of near.slice(0, 6)) {
    const turn = Math.atan2(n.p[0] - c.x, n.p[2] - c.z);
    const y = clamp(n.p[1] - 0.6 - n.off * 0.12, 3, Math.min(9, c.y - 7));
    if (y < c.foot + 0.5) break;
    const m = capMid(c, y);
    const d = c.stalk * 1.25 + 0.8;
    const door: V3 = [m[0] + Math.sin(turn) * d, y, m[2] + Math.cos(turn) * d];
    const node = doorBy(w, n.d, door, { but: [], kind: "root", reach: Math.min(5, w.long / 2 - 3.2), w: 1.5 });
    if (gate(node === null) || node === null) continue;
    const h = capMid(c, c.y);
    put({
      ...{ kindred: "cap", form: "parasol", p: [h[0], c.y, h[2]], r: c.r, h: c.y + c.dome - y, host: c.id },
      door: { node, p: door, turn },
      floors: capLevels(h, c.r, c.y, Math.max(0.2, c.dome), c.r * (c.habit === 3 ? 0.62 : c.habit === 1 ? 0.16 : 0.27), c.stalk, y - 0.1, pick(USES.cap, c.n)),
      ...{ held: [{ by: c.id, at: [c.x, c.foot, c.z] }], col: c.col, under: c.under, root: [c.x, c.foot, c.z] },
    });
    break;
  }
}

// ── pods and lily rafts on the dark water ────────────────────────────
{
  const roots = ways.filter((w) => w.kind === "root" && w.form === "root").map((w) => w.id);
  let count = 0;
  for (let k = 0; k < 2600 && count < 118; k++) {
    const w = ways[roots[num(Math.floor(dice(k * 1.9 + 3) * roots.length))]];
    if (gate(w.long < 13)) continue;
    const d = mix(6, w.long - 6, dice(k + 0.31));
    const { p, dir } = along(w.pts, d);
    const s = dice(k + 0.77) < 0.5 ? -1 : 1;
    const l = Math.hypot(dir[0], dir[2]) || 1;
    const r = 2.9 + dice(k + 0.13) * 1.9;
    const half = Math.max(w.w[0], w.w[1]) / 2;
    const off = half + r + 5.5 + dice(k + 0.5) * 4;
    const c: V3 = [p[0] + (dir[2] / l) * s * off, WATER, p[2] - (dir[0] / l) * s * off];
    const wet = [0, 1, 2, 3, 4, 5].every((i) => bed(c[0] + Math.sin(i * 1.05) * (r + 0.6), c[2] + Math.cos(i * 1.05) * (r + 0.6)) < -1.5);
    if (gate(!wet || !free([c[0], 1.4, c[2]], r + 1.4) || !clearOfWays([c[0], 1.6, c[2]], r, 2.2, []))) continue;
    if (gate(!CAPS.every((q) => Math.hypot(q.x - c[0], q.z - c[2]) > r + q.stalk * 1.8 + 1))) continue;
    if (gate(clearOf([c], r * 2, []) < 0.5)) continue;
    const turn = Math.atan2(p[0] - c[0], p[2] - c[2]);
    const door: V3 = [c[0] + Math.sin(turn) * (r + 0.7), 0.85, c[2] + Math.cos(turn) * (r + 0.7)];
    const node = doorBy(w, d, door, { but: [], kind: "root", reach: Math.min(5, w.long / 2 - 3), w: 1.3 });
    if (gate(node === null) || node === null) continue;
    const raft = count % 3 === 2;
    const uses = pick(USES.reed, k);
    put({
      ...{ kindred: "reed", form: raft ? "raft" : "pod", p: [c[0], 1.5, c[2]], r, h: 4.4, host: "water" },
      door: { node, p: door, turn },
      floors: raft
        ? [{ y: 0.55, m: [c[0], c[2]], r: () => r * 0.8, h: 2.6, core: 0, use: uses[0] }, { y: 3.1, m: [c[0], c[2]], r: () => r * 0.5, h: 1.9, core: 0, use: uses[1] }]
        : [{ y: 0.35, m: [c[0], c[2]], r: (t) => podR(r, t - turn, 0.3), h: 2.2, core: 0, use: uses[0] }, { y: 2.6, m: [c[0], c[2]], r: (t) => podR(r, t - turn, 0.62) * 0.9, h: 1.7, core: r * 0.25, use: uses[1] }],
      held: [{ by: "water", at: c }, { by: "root-road", at: along(w.pts, Math.min(w.long, d)).p }],
      ...{ col: pick(["#b98a4a", "#8fa04a", "#c7a45a", "#9a6a4a", "#7f9a6a"], k + 5), under: "#e8d7a0", root: p },
    });
    count++;
  }
}
/** A pod is longer than wide, and pointed at both ends. */
export function podR(r: number, turn: number, v: number) {
  const long = Math.abs(Math.sin(turn));
  return r * (0.72 + 0.28 * long ** 2) * Math.sqrt(Math.max(0.05, 1 - (v - 0.45) ** 2 * 1.5));
}

// ── the crown, and along the boughs: nests, burls and caps on limbs ──
{
  let count = 0;
  const limbs = () => ways.filter((w) => w.kind === "branch" && !w.lane && (w.form === "along" || w.form === "span") && w.long > 14);
  for (let k = 0; k < 2400 && count < 150; k++) {
    const list = limbs();
    const crown = count < 92;
    const w = list[num(Math.floor(dice(k * 2.3 + 1) * list.length))];
    if (gate(crown !== w.pts[0][1] > 268)) continue;
    const d = mix(6.5, w.long - 6.5, dice(k + 0.61));
    const { p, dir } = along(w.pts, d);
    const s = dice(k + 0.17) < 0.5 ? -1 : 1;
    const l = Math.hypot(dir[0], dir[2]) || 1;
    const half = mix(w.w[0], w.w[1], d / w.long) / 2;
    const q = dice(k + 0.43);
    const kindred: Kindred = crown ? (q < 0.76 ? "skein" : q < 0.88 ? "cap" : "bole") : q < 0.5 ? "skein" : q < 0.75 ? "cap" : "bole";
    const r = kindred === "skein" ? 2.5 + dice(k + 0.9) * 1.1 : kindred === "cap" ? 3.2 + dice(k + 0.9) * 1.6 : 3 + dice(k + 0.9) * 1.2;
    const off = half + r + (kindred === "skein" ? 2.1 : kindred === "cap" ? 0.4 : -0.6);
    const out: V3 = [(dir[2] / l) * s, 0, (-dir[0] / l) * s];
    const c = add(p, mul(out, off));
    if (kindred !== "skein") c[1] -= 0.2;
    if (gate(!free([c[0], c[1] + 2, c[2]], r + 1.8) || !clearOfWays([c[0], c[1] + 2.4, c[2]], r * 0.85, 2.6, [w.id]))) continue;
    if (gate(clearOf([c, add(c, [0, 4, 0])], r * 2, [w.on ?? ""]) < 0.4)) continue;
    const turn = Math.atan2(-out[0], -out[2]);
    const stand = kindred === "cap" ? r * 0.3 + 1.1 : r * (kindred === "bole" ? 1.02 : 0.95) + 0.35;
    const door = add(c, mul(out, -stand));
    door[1] = p[1] - (kindred === "skein" ? 0.25 : 0.1);
    const uses = pick(USES[kindred], k);
    const node = doorBy(w, d, door, { but: [w.on ?? ""], kind: "vine", reach: 3 });
    if (gate(node === null) || node === null) continue;
    const host = w.on ?? `way-branch`;
    // what bears it: the limb or bough itself, or on Anwe's head ring the street there
    const bearer = host === "anwe" ? "anwe-street" : host;
    if (kindred === "skein") {
      c[1] = door[1];
      const grip = add(p, mul(out, half * 0.7));
      grip[1] -= half * 0.35;
      nest(c, r, turn, node, host, grip, add(c, [0, 7.2, 0]), uses, k);
      last(HOMES).held[0].by = bearer;
    } else {
      const root = add(p, mul(out, half * 0.55));
      root[1] -= half * 0.7;
      if (kindred === "cap") {
        const deep = r * 0.24;
        const stalk = r * 0.3 + 0.5;
        const y = door[1] + 2.5 + 1.9 + deep + 0.3;
        const [col, under] = pick(CAP_COLS, k * 3);
        put({
          ...{ kindred: "cap", form: "shelf", p: [c[0], y, c[2]], r, h: y + r * 0.5 - door[1], host },
          door: { node, p: door, turn },
          floors: capLevels(c, r, y, r * 0.5, deep, stalk, door[1] - 0.1, uses),
          ...{ held: [{ by: bearer, at: root }], col, under, root },
        });
      } else {
        const y = door[1];
        const body = (t: number, h: number) => r * (0.98 - 0.12 * ((h - 2.2) / 3) ** 2 + 0.05 * Math.sin(t * 4 + k)) - 0.4;
        put({
          ...{ kindred: "bole", form: "burl", p: [c[0], y + 2.6, c[2]], r, h: 6.2, host },
          door: { node, p: door, turn },
          floors: [
            { y, m: [c[0], c[2]], r: (t) => body(t, 1.2), h: 2.6, core: 0, use: uses[0] },
            { y: y + 2.75, m: [c[0], c[2]], r: (t) => body(t, 3.9), h: 2.4, core: r * 0.32, use: uses[1] },
          ],
          ...{ held: [{ by: bearer, at: root }], col: "#7f6247", under: "#d9b27c", root },
        });
      }
    }
    count++;
  }
}
export const HOME = Object.fromEntries(HOMES.map((h) => [h.id, h]));
void unit;
void cross;
void sub;
void TAU;

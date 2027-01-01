/**
 * Thrums, the mammoths of Northhold: tall in front, low behind, wool to the knees, four tusks and a comb of bristles that
 * freezes to ice in the open. They carry what people can't. Each caravan goes round a circuit of its own and never back the
 * way it came; the moments they set out are chosen so that no two are ever in one place. And the small ones of the snow.
 */
import * as THREE from "three";
import { clamp, dice, mix, reach, toLine, type P3 } from "./base";
import { Batch } from "./crowd";
import { lineOf, MOUTHS } from "./errands";
import { DRAWN } from "./beasts.data";
import { hinged, type Look } from "./figure";
import { Kit } from "./kit";
import { at, mountain, on, SPOT, type Folk } from "./land";
import { FORK, LOTS, ROADS, SNOWWAY } from "./plan";
import { shade } from "./rock";
import type { Weather } from "./stuff";
import { AMPLE, BROAD, FOOTS, NODES, route } from "./ways";

export type Pack = "none" | "sacks" | "ore" | "logs" | "crates" | "wool" | "wild" | "calf" | "fox" | "hare" | "snowback";
export const PACKS: readonly Pack[] = ["none", "sacks", "ore", "logs", "crates", "wool", "wild", "calf", "fox", "hare", "snowback"];
/** How long and how high a thrum is, with its load. */
export const THRUM = { size: 0.82, long: 3.4, wide: 1.45, high: 2.1 } as const;

const WOOL = ["#6a4530", "#7c5236", "#5a3a2a"];
const HORN = "#e8dcc0";
const ROPE = "#c8a870";
type Mark = (limb: number, y: number, z: number) => void;
/** A thrum that looks along +z. */
function thrum(k: Kit, pack: Pack, mark: Mark, sides: number) {
  const wild = pack === "wild" || pack === "calf";
  const [dark, mid, light] = wild ? ["#8a8c98", "#b4b8c4", "#dfe4ec"] : WOOL;
  // Its legs, thick as posts, with toenails.
  for (const [limb, x, z, y] of [[1, -0.4, 0.72, 1.15], [4, 0.36, -0.82, 0.95], [2, 0.4, 0.72, 1.15], [3, -0.36, -0.82, 0.95]] as const) {
    mark(limb, y, z);
    k.tube("plain", [[x, y + 0.1, z], [x, y * 0.5, z + 0.03], [x, 0.02, z]], [0.29, 0.2, 0.23], shade(dark, 0.85), sides);
    for (const e of [-0.12, 0, 0.12]) k.ball("plain", x + e, 0.06, z + 0.2, 0.06, HORN, 4);
  }
  mark(0, 0, 0);
  // Along its back from the rump to the hump over its shoulders.
  k.tube("plain", [[0, 1.3, -1.35], [0, 1.42, -1.05], [0, 1.5, -0.35], [0, 1.62, 0.35], [0, 1.66, 0.85], [0, 1.6, 1.2]], [0.2, 0.55, 0.66, 0.76, 0.72, 0.42], mid, sides + 3);
  k.ball("plain", 0, 2.12, 0.62, 0.44, light, sides + 1, 0.7);
  // Its wool hangs down in locks, two rows of them.
  for (const s of [-1, 1])
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 9; i++) {
        const z = -1.2 + i * 0.29;
        const w = 0.5 + 0.2 * Math.sin(((i + 1) / 10) * Math.PI);
        const drop = (row ? 0.92 : 0.62) + dice(i * 3 + row + s) * 0.16;
        const y = row ? 1.5 : 1.12;
        k.tri("plain", [[s * w, y, z - 0.2], [s * w, y, z + 0.2], [s * (w + 0.05), y - drop * (row ? 0.62 : 1), z + 0.02]], (i + row) % 2 ? dark : mid);
      }
  // Bristles along the comb: brown in the warm, ice in the snow.
  for (let i = 0; i < 6; i++) {
    const z = 0.95 - i * 0.24;
    const y = 2.42 - Math.abs(i - 1.2) * 0.12;
    k.tri("plain", [[-0.07, y - 0.18, z + 0.1], [0.07, y - 0.18, z + 0.1], [0, y + (wild ? 0.32 : 0.16), z - 0.12]], wild ? "#a8e4ff" : light);
    k.tri("plain", [[0.07, y - 0.18, z + 0.1], [-0.07, y - 0.18, z - 0.1], [0, y + (wild ? 0.32 : 0.16), z - 0.12]], wild ? "#d0f4ff" : light);
  }
  // Tail.
  mark(8, 1.4, -1.35);
  k.tube("plain", [[0, 1.42, -1.38], [0, 1.0, -1.56], [0, 0.7, -1.54]], [0.07, 0.05, 0.1], dark, 4);
  // Head: a high dome, small ears, wise eyes.
  mark(5, 1.6, 1.15);
  k.ball("plain", 0, 1.78, 1.5, 0.42, mid, sides + 2, 1.12);
  k.ball("plain", 0, 2.14, 1.42, 0.27, light, sides, 1);
  for (const s of [-1, 1]) {
    k.tri("plain", [[s * 0.34, 1.96, 1.38], [s * 0.66, 1.72, 1.2], [s * 0.36, 1.52, 1.3]], dark);
    k.ball("plain", s * 0.33, 1.83, 1.77, 0.05, "#1a1410", 4);
    // Four tusks: two that sweep out and up, two short ones that dig under snow.
    k.tube("plain", [[s * 0.24, 1.5, 1.74], [s * 0.42, 1.05, 2.12], [s * 0.46, 0.86, 2.56], [s * 0.26, 1.08, 2.94]], [0.1, 0.085, 0.065, 0.02], HORN, 5);
    k.tube("plain", [[s * 0.16, 1.4, 1.74], [s * 0.2, 1.05, 1.94], [s * 0.16, 0.84, 2.1]], [0.06, 0.045, 0.012], shade(HORN, 0.9), 4);
  }
  mark(7, 1.6, 1.8);
  k.tube("plain", [[0, 1.68, 1.8], [0, 1.2, 2.0], [0, 0.66, 1.98], [0, 0.4, 2.14]], [0.18, 0.14, 0.1, 0.07], shade(mid, 0.9), sides);
  mark(0, 0, 0);
  if (wild) return;
  // Its harness: a cloth, a belly band, a bell.
  k.box("plain", 0, 2.02, -0.32, 0.96, 0.2, 1.5, "#8a3036", 0, 0.86);
  for (const z of [-0.8, 0.12]) for (const s of [-1, 1]) k.beam("plain", [s * 0.46, 2.12, z], [s * 0.74, 1.1, z], 0.035, ROPE, 3);
  k.ball("plain", 0, 1.16, 1.5, 0.11, "#e0b050", 5);
  if (pack === "none") return;
  // The frame on its back, and what hangs on it at both sides.
  for (const z of [-0.85, 0.15]) k.beam("plain", [-0.78, 2.06, z], [0.78, 2.06, z], 0.045, "#7a5a3a", 4);
  for (const s of [-1, 1]) {
    k.beam("plain", [s * 0.76, 2.06, -1], [s * 0.76, 2.06, 0.3], 0.04, "#7a5a3a", 4);
    if (pack === "logs") {
      for (const [x, y] of [[0.74, 1.8], [0.74, 1.56], [0.62, 2.22], [0.36, 2.28]]) k.tube("plain", [[s * x, y, -1.7], [s * x, y, 1.05]], 0.125, y > 2 ? "#8a6238" : "#6e4c30", 6);
      for (const z of [-0.85, 0.15]) k.beam("plain", [s * 0.92, 2.1, z], [s * 0.86, 1.42, z], 0.03, ROPE, 3);
    }
    if (pack === "sacks")
      for (const [z, y] of [[-0.8, 1.62], [-0.28, 1.6], [0.2, 1.66], [-0.55, 2.24], [0.02, 2.26]] as const) k.ball("plain", s * (y > 2 ? 0.32 : 0.68), y, z, 0.25, dice(z * 9 + s) > 0.5 ? "#c8b48c" : "#a88a5c", 6, 1.1);
    if (pack === "crates")
      for (const [z, y, w] of [[-0.62, 1.4, 0.62], [0.06, 1.4, 0.6], [-0.3, 2.12, 0.6]] as const) {
        const x = s * (y > 2 ? 0.32 : 0.7);
        k.box("plain", x, y, z, y > 2 ? 0.58 : 0.32, 0.5, w, y > 2 ? "#b08a58" : "#94703f");
        k.box("plain", x, y + 0.2, z, y > 2 ? 0.62 : 0.4, 0.07, w + 0.04, "#5a4028");
      }
    if (pack === "wool")
      for (const [z, y] of [[-0.62, 1.68], [0.06, 1.7], [-0.3, 2.3]] as const) {
        const x = s * (y > 2 ? 0.32 : 0.66);
        k.tube("plain", [[x, y, z - 0.3], [x, y, z + 0.3]], 0.3, "#ded2ba", 7);
        k.tube("plain", [[x, y, z - 0.05], [x, y, z + 0.05]], 0.315, "#8a3036", 7);
      }
    if (pack === "ore") {
      // Baskets, heaped with rock that shines here and there.
      k.lathe("plain", s * 0.64, 1.3, -0.35, [[0.2, 0], [0.31, 0.62], [0.26, 0.66], [0, 0.66]], 8, "#7a5a3a");
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const r = 0.24 * Math.sqrt(i / 9);
        k.ball("plain", s * 0.64 + Math.cos(a) * r, 2.02 - r * 0.3, -0.35 + Math.sin(a) * r, 0.11, ["#5a5e6a", "#4a4a52", "#e0b84a", "#6a6e7a", "#7fd0f0"][i % 5], 4);
      }
      for (const z of [-0.6, -0.1]) k.beam("plain", [s * 0.64, 2.06, z], [s * 0.64, 1.6, z * 0.6 - 0.14], 0.025, ROPE, 3);
    }
  }
}
/** A fox as white as the snow, and a hare with feet like snowshoes. */
function small(k: Kit, pack: Pack, mark: Mark, sides: number) {
  const hare = pack === "hare";
  const c = hare ? "#d8dce4" : "#e6e2dc";
  for (const [limb, x, z] of [[1, -0.06, 0.18], [4, 0.06, -0.18], [2, 0.06, 0.18], [3, -0.06, -0.18]] as const) {
    mark(limb, 0.22, z);
    k.tube("plain", [[x, 0.24, z], [x, 0, z + 0.02]], [0.04, hare ? 0.05 : 0.025], shade(c, 0.8), 4);
  }
  mark(0, 0, 0);
  k.tube("plain", [[0, 0.3, -0.26], [0, 0.32, 0], [0, 0.32, 0.22]], hare ? [0.1, 0.13, 0.08] : [0.07, 0.1, 0.09], c, sides);
  mark(5, 0.36, 0.26);
  k.ball("plain", 0, 0.42, 0.32, 0.085, c, sides);
  if (!hare) k.tube("plain", [[0, 0.41, 0.36], [0, 0.38, 0.48]], [0.05, 0.012], c, 4);
  for (const s of [-1, 1]) k.tri("plain", [[s * 0.02, 0.48, 0.3], [s * 0.08, 0.48, 0.3], [s * 0.06, hare ? 0.72 : 0.6, 0.26]], hare ? "#b8bcc8" : "#c8b8b0");
  mark(8, 0.32, -0.26);
  if (hare) k.ball("plain", 0, 0.34, -0.3, 0.05, "#fff", 4);
  else k.tube("plain", [[0, 0.32, -0.26], [0, 0.34, -0.5], [0, 0.4, -0.72]], [0.03, 0.09, 0.015], c, 5);
}
/** One takes it for a hill: it sleeps under the snow with pines on its back, and breathes. */
function snowback(k: Kit, mark: Mark, sides: number) {
  mark(0, 0, 0);
  k.lathe("plain", 0, -0.6, 0, [[6.4, 0], [6, 1.2], [4.6, 2.8], [2.4, 3.8], [0, 4.1]], sides + 8, "#eef3fa");
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 2;
    const r = 1.4 + dice(i) * 2.6;
    k.lathe("plain", Math.cos(a) * r, 3.4 - r * 0.42, Math.sin(a) * r, [[0.8, 0], [0.55, 0.7], [0.5, 0.7], [0.25, 1.5], [0, 2.1]], 6, i % 2 ? "#4a6a58" : "#dfe8ec");
  }
  // A nose, shut eyes and two paws show, for whoever comes near.
  k.lathe("plain", 0, -0.4, 6.4, [[2.1, 0], [1.9, 1.1], [1.1, 1.9], [0, 2.1]], sides + 5, "#cfd6e2");
  k.ball("plain", 0, 0.7, 8.3, 0.5, "#4a4650", 7, 0.7);
  for (const s of [-1, 1]) {
    k.tube("plain", [[s * 0.7, 1.24, 7.86], [s * 1, 1.1, 7.75], [s * 1.3, 1.24, 7.4]], 0.07, "#4a4650", 4);
    k.ball("plain", s * 2.8, 0, 7, 1.1, "#dfe6f0", 8, 0.6);
    for (let i = -1; i < 2; i++) k.tube("plain", [[s * 2.8 + i * 0.4, 0.1, 7.9], [s * 2.8 + i * 0.44, -0.1, 8.5]], [0.14, 0.03], "#7a7480", 4);
    k.lathe("plain", s * 1.5, 1.3, 5.9, [[0.6, 0], [0.4, 0.6], [0, 0.9]], 6, "#cfd6e2");
  }
}
export function beastGeometry(pack: Pack, coarse = false): THREE.BufferGeometry {
  const k = new Kit();
  const p = k.part("plain");
  const runs: { from: number; limb: number; y: number; z: number }[] = [];
  const mark: Mark = (limb, y, z) => runs.push({ from: p.pos.length / 3, limb, y, z });
  const sides = coarse ? 4 : 7;
  if (pack === "snowback") snowback(k, mark, sides);
  else if (pack === "fox" || pack === "hare") small(k, pack, mark, sides);
  else thrum(k, pack, mark, sides);
  return hinged(p, runs);
}

// ── the circuits ─────────────────────────────────────────────────────
interface Stop {
  /** how far along, how long they stand there, and what they carry from there on */
  at: number;
  stay: number;
  pack: Pack;
  what: string;
}
export interface Circuit {
  id: string;
  does: string;
  pts: P3[];
  at: number[];
  long: number;
  many: number;
  stops: Stop[];
  /** seconds for one round, and by how much of it they are late */
  round: number;
  late: number;
  folk: Folk;
}
export const PACE = 0.55;
/** After this long everything is again where it was. */
// Long enough for the longest circuit to walk round once: a round never ends before its way does.
export const GREAT = 2160;
interface Plan {
  id: string;
  does: string;
  many: number;
  folk: Folk;
  /** a place, a mine mouth, or an outer gate; and what they carry from there on */
  by: readonly { to: string; pack?: Pack; stay?: number; what?: string }[];
}
const PLANS: readonly Plan[] = [
  { id: "caravan", does: "brings goods over the snow and takes others away", many: 4, folk: "human", by: [
    { to: "market", pack: "none", stay: 26, what: "is unloaded at the market" },
    { to: "yard", pack: "wool", stay: 30, what: "takes wool on at Tusk Yard" }, { to: "mammothgate" }, { to: "maingate" },
  ] },
  { id: "ore", does: "carries ore from Deeplode to the Sorting House", many: 3, folk: "dwarf", by: [
    { to: "deeplode", pack: "ore", stay: 24, what: "has its baskets filled at the mine" }, { to: "sorting", pack: "none", stay: 20, what: "is unloaded at the Sorting House" },
  ] },
  { id: "forge", does: "carries ore from Starshaft to the smithy", many: 3, folk: "dwarf", by: [
    { to: "starshaft", pack: "ore", stay: 24, what: "has its baskets filled at the mine" }, { to: "smithy", pack: "none", stay: 20, what: "is unloaded at the smithy" },
  ] },
  { id: "leg", does: "carries crates up to Northleg", many: 3, folk: "gnome", by: [
    { to: "goods", pack: "crates", stay: 24, what: "is loaded at the goods station" }, { to: "exchange", pack: "none", stay: 26, what: "is unloaded at the Exchange" },
  ] },
  { id: "bod", does: "carries wine and firewood up to Northbod", many: 3, folk: "elf", by: [
    { to: "barracks", pack: "logs", stay: 22, what: "takes firewood on at the barracks" }, { to: "baths", pack: "none", stay: 24, what: "brings firewood to the Steaming Halls" },
  ] },
];
const nodeAt = (p: readonly number[]) => NODES.findIndex((q) => q.kind === "road" && Math.hypot(q.p[0] - p[0], q.p[2] - p[2]) < 0.1);
/** The wide net a loaded beast can go all over: the greatest piece of it. A stop in a pocket of its own is no stop. */
const MAIN: ReadonlySet<number> = (() => {
  const ok = (id: number) => BROAD.has(id) && !FOOTS.has(id);
  const done = new Set<number>();
  let most = new Set<number>();
  for (const n of NODES) {
    if (!ok(n.id) || done.has(n.id)) continue;
    const part = new Set([n.id]);
    for (const id of part) for (const t of NODES[id].to) if (ok(t.id)) part.add(t.id);
    for (const id of part) done.add(id);
    if (part.size > most.size) most = part;
  }
  return most;
})();
const best = (x: number, z: number, tier: number, shut: ReadonlyMap<number, number>): number | null => {
  let [n, far]: [number | null, number] = [null, 16];
  for (const q of NODES) {
    const d = Math.hypot(q.p[0] - x, q.p[2] - z);
    // A stop is where it stands a while and turns on the spot: no house within a body's half length.
    const room = () => LOTS.every((l) => l.tier !== tier || Math.abs(l.x - q.p[0]) > 9 || Math.abs(l.z - q.p[2]) > 9 || reach(l, q.p[0], q.p[2]) > 1.9);
    if (q.tier === tier && d < far && AMPLE.has(q.id) && MAIN.has(q.id) && !shut.has(q.id) && room()) [n, far] = [q.id, d];
  }
  return n;
};
const nodeFor = (to: string, shut: ReadonlyMap<number, number>): number | null => {
  const m = MOUTHS.find((q) => q.id === to);
  if (m) {
    const [x, z] = at(0, m.turn - Math.sign(m.turn) * 5, m.off);
    return best(x, z, 0, shut);
  }
  const s = SPOT[to];
  return best(...(([p]) => p)([[s.x + Math.sin(s.face) * (s.room - 0.5), s.z + Math.cos(s.face) * (s.room - 0.5)] as const]), s.tier, shut);
};
const gateNode = (id: string): number | null => {
  const r = ROADS.find((q) => q.gate === id)!;
  return nodeAt(r.pts[id === "maingate" ? FORK : r.pts.length - 1]);
};
/** The line made soft between its ends, a point every half unit, so that something three units long can turn in it. */
const soft = (pts: readonly P3[]): P3[] => {
  const even: P3[] = [];
  let left = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (!l) continue;
    let s = left;
    for (; s < l; s += 0.5) even.push([mix(a[0], b[0], s / l), mix(a[1], b[1], s / l), mix(a[2], b[2], s / l)]);
    left = s - l;
  }
  even.push([...pts[pts.length - 1]]);
  const n = even.length;
  return even.map((_, i) => {
    const p: P3 = [0, 0, 0];
    const r = Math.min(3, i, n - 1 - i);
    let all = 0;
    for (let j = -r; j <= r; j++) {
      const w = r + 1 - Math.abs(j);
      all += w;
      for (let c = 0; c < 3; c++) p[c] += even[i + j][c] * w;
    }
    return p.map((q) => q / all) as P3;
  });
};
/** What the baking writes down: every circuit from stop to stop. */
export interface Drawn {
  id: string;
  legs: P3[][];
}
/** Plans the ways: `shut` says how dear points of the net are that turned out to be too tight. Only the baking calls this. */
export const planned = (shut: ReadonlyMap<number, number> = new Map()): { id: string; legs: P3[][] | null }[] => {
  const used = new Set<number>();
  return PLANS.map((plan) => {
    const own = new Set<number>();
    const ends = plan.by.map((b) => (b.to.endsWith("gate") ? gateNode(b.to) : nodeFor(b.to, shut)));
    const legs: P3[][] = [[]];
    for (let i = 0; i < ends.length; i++) {
      const [a, b] = [ends[i], ends[(i + 1) % ends.length]];
      if (plan.by[i].stay && legs[legs.length - 1].length) legs.push([]);
      const leg = legs[legs.length - 1];
      if (plan.by[i].to === "mammothgate") {
        leg.push(...SNOWWAY);
        continue;
      }
      if (a === null || b === null) return { id: plan.id, legs: null };
      const w = route(a, b, (q) => BROAD.has(q.id) && !FOOTS.has(q.id), (q) => (AMPLE.has(q.id) ? 1 : 2.5) * (shut.get(q.id) ?? 1) + (used.has(q.id) ? 2 : 0) + (own.has(q.id) ? 40 : 0));
      if (!w) return { id: plan.id, legs: null };
      // The next leg leaves by another way: what lies within a body's width of this one costs dear.
      for (const id of w.ids) for (const q of NODES) if (q.tier === NODES[id].tier && Math.abs(q.p[0] - NODES[id].p[0]) < 1.9 && Math.abs(q.p[2] - NODES[id].p[2]) < 1.9) own.add(q.id);
      leg.push(...lineOf(w.ids).pts);
    }
    for (const id of own) used.add(id);
    return { id: plan.id, legs: legs.map(soft) };
  });
};
export const circuits = (drawn: readonly Drawn[] = DRAWN): Circuit[] =>
  apart(
    drawn.map(({ id, legs }): Circuit => {
      const plan = PLANS.find((q) => q.id === id)!;
      const points: P3[] = [];
      const first: number[] = [];
      for (const l of legs) first.push(points.length), points.push(...l.slice(0, -1));
      const at = [0];
      for (let i = 1; i <= points.length; i++) {
        const [a, b] = [points[i - 1], points[i % points.length]];
        at.push(at[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
      }
      const long = at[points.length];
      const stops = plan.by.filter((b) => b.stay).map((b, i): Stop => ({ at: at[first[i]], stay: b.stay!, pack: b.pack!, what: b.what! }));
      const need = long / PACE + stops.reduce((s, q) => s + q.stay, 0);
      // Every round fits a whole number of times into the great round, so what is clear once stays clear.
      const round = GREAT / Math.max(1, Math.floor(GREAT / need));
      const slack = Math.max(0, round - need);
      stops.forEach((s) => (s.stay += slack / stops.length));
      // Nobody may still stand at a stop when the next one comes.
      const least = Math.max(...stops.map((s) => s.stay)) + 9;
      const many = Math.max(1, Math.min(plan.many, Math.floor(round / least)));
      return { ...{ id, does: plan.does, folk: plan.folk, pts: points, at, long, many, stops, round }, late: 0 };
    }),
  );
export interface Stand {
  p: P3;
  yaw: number;
  pitch: number;
  gone: number;
  going: number;
  pack: Pack;
  what: string;
}
const along = (c: Circuit, d: number, out: P3): P3 => {
  const s = ((d % c.long) + c.long) % c.long;
  let i = Math.min(c.pts.length - 1, Math.floor((s / c.long) * c.pts.length));
  while (i > 0 && c.at[i] > s) i--;
  while (i < c.pts.length - 1 && c.at[i + 1] <= s) i++;
  const [a, b] = [c.pts[i], c.pts[(i + 1) % c.pts.length]];
  const f = clamp((s - c.at[i]) / (c.at[i + 1] - c.at[i] || 1));
  for (let j = 0; j < 3; j++) out[j] = mix(a[j], b[j], f);
  return out;
};
/** How far round the n-th beast of a circuit is at a moment, and where it stands still. */
export const roundAt = (c: Circuit, n: number, t: number) => {
  let s = (((t + ((n + c.late) * c.round) / c.many) % c.round) + c.round) % c.round;
  let was = 0;
  let pack = c.stops[c.stops.length - 1].pack;
  for (const q of c.stops) {
    const walk = (q.at - was) / PACE;
    if (s < walk) return { d: was + s * PACE, going: 1, pack, what: "", share: 0 };
    s -= walk;
    // Half way through the stop the load has changed.
    if (s < q.stay) return { d: q.at, going: 0, pack: s > q.stay / 2 ? q.pack : pack, what: q.what, share: s / q.stay };
    s -= q.stay;
    was = q.at;
    pack = q.pack;
  }
  return { d: Math.min(c.long, was + s * PACE), going: 1, pack, what: "", share: 0 };
};
const [A, B, D]: P3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
/** Which way one looks so far round: never over a stop, where one may turn on the spot. */
const headed = (c: Circuit, d: number, after: boolean) => {
  let [lo, hi] = [-Infinity, Infinity];
  for (const s of c.stops)
    for (const a of [s.at - c.long, s.at, s.at + c.long]) {
      if (after ? a <= d + 1e-6 : a < d - 1e-6) lo = Math.max(lo, a);
      else hi = Math.min(hi, a);
    }
  // Its way is where its front and its back feet are: a thrum is about three units long.
  along(c, Math.min(hi - 0.01, d + 1.5), A);
  along(c, Math.max(lo + 0.01, d - 1.5), B);
  return Math.atan2(A[0] - B[0], A[2] - B[2]);
};
export const standAt = (c: Circuit, n: number, t: number): Stand => {
  const r = roundAt(c, n, t);
  let yaw = headed(c, r.d, !!r.going);
  if (!r.going) {
    const by = headed(c, r.d, true) - yaw;
    const f = clamp(r.share * 1.6 - 0.5);
    yaw += Math.atan2(Math.sin(by), Math.cos(by)) * f * f * (3 - 2 * f);
  }
  along(c, r.d, D);
  const flat = Math.hypot(A[0] - B[0], A[2] - B[2]) || 1;
  return { p: [D[0], (A[1] + B[1]) / 2, D[2]], yaw, pitch: -Math.atan((A[1] - B[1]) / flat), gone: r.d, going: r.going, pack: r.pack, what: r.what };
};
/** Its driver walks at its shoulder, a little ahead. */
export const driverAt = (c: Circuit, n: number, t: number): { p: P3; yaw: number; gone: number; going: number } => {
  const r = roundAt(c, n, t);
  const p = along(c, r.d + 3.3, [0, 0, 0]);
  const b = along(c, r.d + 2.7, [0, 0, 0]);
  return { p, yaw: Math.atan2(p[0] - b[0], p[2] - b[2]) + (r.going ? 0 : Math.PI), gone: r.d, going: r.going };
};
/** Chooses when each circuit sets out, so that no two beasts ever come nearer than their length. */
function apart(all: Circuit[]): Circuit[] {
  const seen: Map<number, [number, number, number][]> = new Map();
  const P: P3 = [0, 0, 0];
  const out: Circuit[] = [];
  for (const c of all) {
    let good: { late: number; worst: number } | null = null;
    for (let many = c.many; many > 0 && (!good || good.worst < NEAR); many--) {
      c.many = many;
      good = null;
      for (let i = 0; i < 48; i++) {
        c.late = i / 48;
        let worst = Infinity;
        for (let t = 0; t < GREAT && worst > (good?.worst ?? 0); t += 1.5) {
          const now: [number, number, number][] = [];
          for (let n = 0; n < many; n++) {
            along(c, roundAt(c, n, t).d, P);
            for (const o of [...(seen.get(t) ?? []), ...now]) if (Math.abs(o[1] - P[1]) < 3) worst = Math.min(worst, Math.hypot(o[0] - P[0], o[2] - P[2]));
            now.push([...P]);
          }
        }
        if (!good || worst > good.worst) good = { late: c.late, worst };
        if (worst > NEAR + 2) break;
      }
    }
    if (!good || good.worst < NEAR) continue;
    c.late = good.late;
    for (let t = 0; t < GREAT; t += 1.5) {
      const l = seen.get(t) ?? [];
      for (let n = 0; n < c.many; n++) l.push([...along(c, roundAt(c, n, t).d, P)] as P3);
      seen.set(t, l);
    }
    out.push(c);
  }
  return out;
}
export const NEAR = 3.6;

// ── those that stay in one place, and the wild ones ──────────────────
/** In Tusk Yard: eating, being brushed, drinking. */
export const RESTING: readonly { id: string; p: P3; yaw: number; pack: Pack; does: string }[] = (
  [
    [6.1, -1.4, 90, "none", "eats hay"],
    [-5.9, -1.4, -90, "wool", "eats hay before a long way"],
    [-2.4, 7, 200, "none", "drinks melt water"],
  ] as const
).map(([r, o, face, pack, does], i) => ({ id: `rest-${i}`, p: on(SPOT.yard, r, 0, o), yaw: SPOT.yard.face + (face * Math.PI) / 180, pack, does }));
interface Wild {
  pack: Pack;
  size: number;
  c: [number, number];
  r: number;
  pace: number;
  off: number;
}
/**
 * A herd on the snow before the river, foxes and hares, each round its own patch. A patch keeps off the caravans' track,
 * the roads and every other patch, so nothing that goes round it ever meets anything else: it is moved further out until
 * that holds.
 */
const WILD: readonly Wild[] = (() => {
  const wanted: Wild[] = [
    ...Array.from({ length: 6 }, (_, i): Wild => ({ pack: i > 3 ? "calf" : "wild", size: i > 3 ? 0.5 : 0.95 + dice(i) * 0.2, c: [-70 + (i % 3) * 14, 150 + Math.floor(i / 3) * 14], r: 3.2, pace: 0.3, off: i * 0.5 })),
    ...Array.from({ length: 5 }, (_, i): Wild => ({ pack: "fox", size: 1, c: [-40 + i * 34, 128 + dice(i * 3) * 16], r: 3 + dice(i) * 2, pace: 1.1, off: i * 2 })),
    ...Array.from({ length: 9 }, (_, i): Wild => ({ pack: "hare", size: 0.9, c: [-90 + i * 24, 124 + dice(i * 7) * 22], r: 2 + dice(i) * 2, pace: 1.3, off: i * 1.7 })),
  ];
  // How far from its middle it ever goes, and how much room its body needs besides.
  const reach = (w: Wild) => w.r * 1.4 + (w.pack === "wild" ? 2.2 : w.pack === "calf" ? 1.3 : 0.7);
  const placed: Wild[] = [];
  for (const w of wanted) {
    let c: [number, number] = [...w.c];
    const clear = () =>
      toLine(SNOWWAY, c[0], c[1]) > reach(w) + 3 &&
      ROADS.every((r) => toLine(r.pts, c[0], c[1]) > reach(w) + r.wide / 2 + 2) &&
      placed.every((o) => Math.hypot(o.c[0] - c[0], o.c[1] - c[1]) > reach(w) + reach(o) + 0.6);
    for (let i = 0; i < 60 && !clear(); i++) c = [c[0] + (i % 2 ? 3 : -2), c[1] + 3];
    placed.push({ ...w, c });
  }
  return placed;
})();
export const SNOWBACK: P3 = ((x: number, z: number): P3 => [x, mountain(x, z), z])(52, 134);
export interface Seen {
  id: string;
  p: P3;
  does: string;
}
export class Beasts {
  readonly batch: Batch;
  readonly circuits = circuits();
  readonly drivers: { look: Look; c: Circuit; n: number }[] = [];
  private ids: number[] = [];
  /** where each one is now, for whoever has to step aside, and for the pointer */
  now: (Seen & { yaw: number; half: number })[] = [];
  constructor(w: Weather, small: boolean) {
    const shapes = PACKS.map((p) => ({ near: beastGeometry(p, small), far: beastGeometry(p, true) }));
    const walkers = this.circuits.reduce((n, c) => n + c.many, 0);
    const all = walkers + RESTING.length + 1 + WILD.length + 1;
    this.batch = new Batch(shapes, all, w, "beasts", small ? 40 : 90);
    for (let i = 0; i < all; i++) this.ids.push(this.batch.join());
    for (const c of this.circuits) for (let n = 0; n < c.many; n++) this.drivers.push({ c, n, look: { folk: c.folk, dress: "work", load: "pole", tone: n % 2 } });
  }
  move(t: number, capstan: number, eye: THREE.Vector3 | null) {
    const b = this.batch;
    let i = 0;
    this.now = [];
    const put = (id: string, does: string, pack: Pack, p: P3, yaw: number, phase: number, step: number, size = 1, pitch = 0, work = 0.12) => {
      b.put(this.ids[i++], PACKS.indexOf(pack), p[0], p[1], p[2], yaw, phase, step, work, 0, eye, size, pitch);
      this.now.push({ id, does, p, yaw, half: size > 0.4 && pack !== "fox" && pack !== "hare" ? 1.5 * size : 0 });
    };
    for (const c of this.circuits)
      for (let n = 0; n < c.many; n++) {
        const s = standAt(c, n, t);
        put(`${c.id}-${n}`, s.what || c.does, s.pack, s.p, s.yaw, s.going ? s.gone * 2.5 : t * 0.8 + n, s.going * 0.5, THRUM.size, s.pitch);
      }
    for (const r of RESTING) put(r.id, r.does, r.pack, r.p, r.yaw, t * 0.9 + i, 0, THRUM.size);
    // The one that walks round and turns the hoist.
    const y = SPOT.yard;
    // Its chest against the end of a bar, which lies at (cos, -sin) of the capstan's turn; it walks the way the bar goes.
    const [ex, ez] = [Math.cos(capstan) * 2.4, -Math.sin(capstan) * 2.4];
    const [fx, fz] = [-Math.sin(capstan), -Math.cos(capstan)];
    const p = on(y, 2.4 + ex - fx * 0.9, 0, 1.2 + ez - fz * 0.9);
    put("hoist", "walks round and turns the hoist", "none", p, y.face + capstan + Math.PI, capstan * 2.4 * 2.6, 0.5, 0.8);
    for (const [n, w] of WILD.entries()) {
      // Round a patch that is no circle, now and then slower.
      const a = (t * w.pace) / w.r + w.off;
      const q = (d: number): P3 => {
        const [x, z] = [w.c[0] + Math.sin(a + d) * w.r * 1.4, w.c[1] + Math.cos((a + d) * 1) * w.r * (1 + 0.3 * Math.sin(2 * (a + d)))];
        return [x, mountain(x, z), z];
      };
      const [m, o] = [q(0), q(0.12)];
      const big = w.pack === "wild" || w.pack === "calf";
      put(`wild-${n}`, big ? "looks for moss under the snow" : w.pack === "fox" ? "listens for mice under the snow" : "looks out for foxes", w.pack, m, Math.atan2(o[0] - m[0], o[2] - m[2]), (a * w.r * (big ? 2.2 : 9)) / w.size, big ? 0.45 : 1, w.size, -Math.atan2(o[1] - m[1], Math.hypot(o[0] - m[0], o[2] - m[2])));
    }
    put("snowback", "sleeps, and has done so since before the city", "snowback", SNOWBACK, 0.5, 0, 0, 1 + Math.sin(t * 0.5) * 0.008);
  }
  /** Pushes a walker out of the way of a beast. Gives how far to go aside, in x and z. */
  aside(p: readonly number[]): [number, number] | null {
    for (const b of this.now) {
      if (!b.half) continue;
      const [dx, dz] = [p[0] - b.p[0], p[2] - b.p[2]];
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4 || Math.abs(p[1] - b.p[1]) > 1.6) continue;
      const [s, c] = [Math.sin(b.yaw), Math.cos(b.yaw)];
      const far = dx * s + dz * c;
      const side = dx * c - dz * s;
      const near = 1 - clamp((Math.abs(far) - b.half - 0.4) / 1.2);
      const go = (Math.max(Math.abs(side), 0.98) - Math.abs(side)) * near * (side < 0 ? -1 : 1);
      if (Math.abs(go) > 0.001) return [c * go, -s * go];
    }
    return null;
  }
}

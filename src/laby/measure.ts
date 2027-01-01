/** The city's own numbers, put in the shape the checks (checks.ts) take. */
import { turnOf, type V3 } from "./base";
import type { Body, Dress, Tree } from "./checks";
import { BOWL, cupStalk, CUPS as CUP_SPOTS, STATIONS } from "./glim";
import { HOMES } from "./homes";
import { capTop, NODES, WAYS, waysNear } from "./net";
import { bed, BOUGHS, CAPS, crownOf, crownSort, ELDERS, elderMid, elderMost, elderR, girth, GREAT_CAPS, LIMBS, trunkAt, type Elder } from "./plan";
import { SPOTS } from "./spots";
import { DECKS } from "./decks";
import { GARDENS, LIANAS } from "./vines";

/** What dresses Anwe's trunk: homes on her, hanging gardens, stations, the plazas where boughs leave her. */
export const trunkDress = (o: { homes?: boolean; gardens?: boolean } = {}): Dress[] => [
  ...(o.homes === false ? [] : HOMES.filter((h) => h.host === "anwe").map((h) => ({ turn: turnOf(h.p), y: h.p[1], h: h.h + 2 }))),
  ...(o.gardens === false ? [] : GARDENS.map((g) => ({ turn: g.t, y: g.y, h: g.r * 1.4 }))),
  ...STATIONS.map((s) => ({ turn: s.turn, y: s.y, h: s.r * 1.2 })),
  // the decks that open off the great coil
  ...DECKS.filter((d) => d.on === "anwe").map((d) => ({ turn: turnOf(d.p), y: d.p[1], h: 4 })),
  ...BOUGHS.map((b) => ({ turn: b.turn, y: b.y - 6, h: 22 })),
  ...SPOTS.filter((s) => Math.hypot(s.p[0], s.p[2]) < girth(s.p[1]) + 30 && s.p[1] > 15).map((s) => ({ turn: turnOf(s.p), y: s.p[1], h: s.h ?? 6 })),
];

/** Where an Elder's leaves are, roughly: an egg about the top of it. */
export const headOf = (e: Elder) => {
  const top = e.h * 0.93;
  const c = crownOf(e);
  return { egg: elderMid(e, top * 0.86), wide: c * (e.h > 165 ? 0.85 : 0.6), high: Math.max(c * 0.4, e.h * 0.1) };
};

/** All that fills the space round the Tree. Parts may be left out to see what the rest does. */
export const bodies = (o: { without?: (e: Elder) => boolean; spans?: boolean; lianas?: boolean } = {}): Body[] => {
  const elders = ELDERS.filter((e) => !o.without?.(e));
  const out: Body[] = [];
  for (let y = 0; y < 300; y += 6) out.push({ at: [0, y, 0], r: girth(y) + 2 });
  for (const b of [...BOUGHS, ...LIMBS]) out.push({ line: b.pts, r: 8 });
  // Anwe's crown about her limbs
  for (const l of LIMBS) out.push({ line: l.pts.slice(Math.floor(l.pts.length * 0.15)), r: 20 });
  for (const e of elders) {
    const pts: V3[] = [];
    for (let y = 0; y <= e.h * 0.93; y += 6) pts.push(elderMid(e, y));
    out.push({ line: pts, r: elderMost(e, e.h * 0.4) });
    const h = headOf(e);
    out.push({ egg: h.egg, wide: h.wide, high: h.high });
  }
  const gone = new Set(ELDERS.filter((e) => o.without?.(e)).map((e) => e.id));
  for (const w of WAYS) {
    if (o.spans === false && w.form === "span") continue;
    if ([NODES[w.a].on, NODES[w.b].on, w.on].some((x) => x && gone.has(x))) continue;
    out.push({ line: w.pts, r: Math.max(w.w[0], w.w[1]) / 2 });
  }
  if (o.lianas !== false) for (const l of LIANAS) if (!gone.has(l.a) && !gone.has(l.b)) out.push({ line: l.pts, r: l.r + 0.5 });
  for (const h of HOMES) if (!gone.has(h.host)) out.push({ at: h.p, r: h.r });
  return out;
};

export const trees = (): Tree[] =>
  ELDERS.map((e) => ({ id: e.id, x: e.x, z: e.z, h: e.h, habit: e.habit, crown: crownSort(e), wide: crownOf(e), lean: Math.hypot(e.lean[0], e.lean[1]) }));

/** Every door's node, of homes and of places. */
export const doors = () => [...HOMES.map((h) => h.door.node), ...SPOTS.filter((s) => s.door).map((s) => s.door.node)];
/** The Tree, as a node: the foot of the great coil. */
export const treeNode = () => NODES.findIndex((n) => n.name === "The Foot of the Coil");

/** How far a point that bears something lies from the living thing it says bears it: below 0 it is inside it. */
export const supportGap = (by: string, at: V3): number => {
  const y = at[1];
  const e = ELDER_BY_ID.get(by);
  if (e) {
    const m = elderMid(e, y);
    return Math.hypot(at[0] - m[0], at[2] - m[2]) - elderR(e, Math.atan2(at[0] - m[0], at[2] - m[2]), Math.max(-1, y));
  }
  // on Anwe a channel or a root may lie across a fold, from ridge to ridge: it rests on the highest bark near it
  if (by === "anwe") {
    const r = Math.hypot(at[0], at[2]);
    const t = turnOf(at);
    let most = -Infinity;
    for (const dt of [-3.5, -1.75, 0, 1.75, 3.5]) for (const dy of [-2, 0, 2]) most = Math.max(most, trunkAt(t + dt / Math.max(r, 1), y + dy));
    return r - most;
  }
  const b = [...BOUGHS, ...LIMBS].find((x) => x.id === by);
  if (b) {
    let d = Infinity;
    b.pts.forEach((p, i) => {
      const half = b.half(i / (b.pts.length - 1));
      d = Math.min(d, Math.hypot(at[0] - p[0], at[1] - (p[1] - half * 0.62), at[2] - p[2]) - half * 1.05);
    });
    return d;
  }
  const c = CAPS.find((x) => x.id === by) ?? GREAT_CAPS.find((x) => x.id === by);
  // a cap bears from its stalk: up the stalk within its width, or at the foot on the bed
  if (c) {
    const d = Math.hypot(at[0] - c.x, at[2] - c.z);
    const stalk = Math.min(d - c.stalk * 1.6 - 0.8, Math.max(d - c.stalk * 2, y - bed(at[0], at[2])));
    // or on its hat: a Great Cap's top is walked and holds pools and channels
    const g = GREAT_CAPS.find((x) => x.id === by);
    const top = g && d < g.r * 1.02 ? Math.abs(y - capTop(g, d, Math.atan2(at[0] - g.x, at[2] - g.z))) - 1 : Infinity;
    return Math.min(stalk, top);
  }
  if (by === "leader") return Math.hypot(at[0], at[2]) - 4 - 11 * (1 - Math.min(1, Math.max(0, (y - 284) / 114)) ** 0.7) - 5;
  if (by === "water") return Math.abs(y - 1.5) - 1.5 + Math.max(0, bed(at[0], at[2]) + 1);
  if (by === "stilt-roots") return y - bed(at[0], at[2]);
  // a road, or what grows on a prop: the nearest walked surface
  let d = Infinity;
  for (const w of waysNear(at[0], at[2], 12)) for (const p of w.pts) d = Math.min(d, Math.hypot(at[0] - p[0], at[1] - p[1], at[2] - p[2]) - Math.max(w.w[0], w.w[1]) / 2);
  return d;
};
const ELDER_BY_ID = new Map(ELDERS.map((e) => [e.id, e]));
/** Homes and places of which some bearing point is further than `most` from what should bear it. */
export const unheld = (list: readonly { id: string; held: readonly { by: string; at: V3 }[] }[], most = 1.6) =>
  list.filter((x) => x.held.length === 0 || x.held.some((h) => supportGap(h.by, h.at) > most)).map((x) => x.id);

/**
 * Open channels that have nothing under them: every point of a channel (not a fall, which falls through air, nor a
 * pool) lies on bark, a bough or limb, a cap, a station's floor, or a flume of cane hung from a vine. Gives
 * the runs and how far their worst point is from what should carry it.
 */
type RunLike = { id: string; kind: string; on: string; pts: readonly V3[]; w: number };
/** How far one point of a run lies from what should carry it. */
export const runGap = (r: RunLike, p: V3): number => {
  const st = SPOTS.find((s) => s.id === r.on && s.sort === "station");
  if (st) return Math.max(Math.hypot(p[0] - st.p[0], p[2] - st.p[2]) - st.r - 3, Math.abs(p[1] - st.p[1]) - 9);
  // the leader: the spine up to the highest cup (tree.ts), 15 thick at its foot and 4 at its top
  if (r.on === "leader") return p[1] < 292 ? supportGap("anwe", p) : supportGap("leader", p);
  // a cup of the crown and the Listening Bowl stand on stalks of their own (flow.ts, places.ts): they carry their spouts
  const onStalk = (c: (typeof CUP_SPOTS)[number]) => {
    const s = cupStalk(c);
    if (!s) return false;
    return s.slice(1).some((b, i) => {
      const a = s[i];
      const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1)));
      return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t) < 2.2;
    });
  };
  if (CUP_SPOTS.some((c) => (Math.hypot(p[0] - c.p[0], p[2] - c.p[2]) < c.r + 0.5 && Math.abs(p[1] - c.p[1]) < 3) || onStalk(c)) || Math.hypot(p[0] - BOWL.p[0], p[2] - BOWL.p[2]) < BOWL.r + 0.5) return 0;
  // the rising sap runs inside the wood: of the trunk or of the limb it climbs into
  if (r.kind === "rise") return Math.min(supportGap("anwe", p), r.on === "anwe" ? Infinity : supportGap(r.on, p), p[1] > 270 ? supportGap("leader", p) : Infinity);
  return supportGap(r.on, [p[0], p[1] - r.w * 0.5, p[2]]);
};
/**
 * Open channels that have nothing under them: every point of a channel (not a fall, which falls through air, nor a
 * pool) lies on bark, a bough or limb, a cap, a station's floor, or a flume of cane hung from a vine. Gives
 * the runs and how far their worst point is from what should carry it.
 */
export const unsupportedRuns = (runs: readonly RunLike[], most = 1.5) => {
  const out: { id: string; gap: number; at: number }[] = [];
  for (const r of runs) {
    if (r.kind !== "channel" && r.kind !== "rise") continue;
    // a flume is a trough of cane slung from a vine (flow.ts), an arch is a bough of bark grown under it: both carry it
    if (r.on.startsWith("flume") || r.on.startsWith("arch")) continue;
    let worst = { gap: -Infinity, at: 0 };
    r.pts.forEach((p, i) => {
      const g = runGap(r, p);
      if (g > worst.gap) worst = { gap: g, at: i };
    });
    if (worst.gap > most) out.push({ id: r.id, ...worst });
  }
  return out;
};


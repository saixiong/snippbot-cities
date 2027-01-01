/**
 * Where people go and what one sees them do there. Indoor places (stations, venues, the nine, homes) swallow whoever
 * arrives; outdoor ones keep them in sight at a task: binding a young vine across a gap, skimming petals from a
 * channel, fishing over the Underglow, a palm on the roots that drink, pointing a stranger the right way, skirl on the
 * Drumcap, baths, the Moonmarket's stalls.
 */
import { dice, flat, nearest, TAU, type V3 } from "../base";
import { FLOAT, fishing, saucerTop, SEAT } from "../angler";
import { RUNS } from "../glim";
import { HOMES } from "../homes";
import { capTop, NODE, NODES, WAYS, type Way } from "../net";
import { BOUGHS, GREAT_CAPS, type GreatCap } from "../plan";
import { SPOTS } from "../spots";
import { nearestOn } from "./near";
import { SUPPER } from "../green/supper";
import { besides, inPlace, playing, roundLong } from "../play";
import { DEEP, type Going, goingRound, LIP, POOLS, ROUND, SLIDES } from "../spill";
import { STALLS } from "./market";
/** A stand number from this on is a keeper behind the counter of stall (number - KEEPER_AT). */
export const KEEPER_AT = 1_000_000;
import { drawnGround, setFurniture } from "./ground";
import { setKeepOut } from "./paths";
import { onWay, sideStep, wayLength, type Spot } from "./paths";

export type Act =
  | "walk"
  | "train" // binding a young vine across a gap
  | "skim" // petals from a channel
  | "fish"
  | "tend" // a palm on the roots that drink
  | "guide" // a keeper of the maze, showing the way
  | "coax" // a moth, with a flower
  | "wash" // a Mossback
  | "skirl"
  | "bathe"
  | "swim"
  | "water" // the knee-high houses of the Seedling Ward
  | "sell"
  | "shop"
  | "watch" // waiting for the Kindling
  | "hum"
  | "knot" // a favour tied into two cords
  | "lost"
  | "play"
  | "pole" // a ferrier
  | "eat" // sitting at a table on Supper
  | "sing"
  | "dance"
  | "carve"
  | "dine" // on a stool at the long table
  | "slide"; // sitting in the Long Laugh's trough, arms up
export interface Stand {
  p: V3;
  /** the turn one faces */
  face: number;
  /** what one stands on */
  on: { way: number; d: number; side: number; seat?: boolean } | { cap: string; d: number; turn: number; seat?: boolean; via?: V3[] };
  /** on a seat: how far the floor is under the sit point */
  drop?: number;
  /** what one does here, where it isn't what everybody at the site does */
  act?: Act;
  /** where one is who keeps going round from here, so many seconds on (drawn from near; from afar one is at `p`) */
  round?: (seconds: number) => Pick<Going, "p" | "face" | "act" | "moving" | "walked">;
}
export type Tag = "eat" | "work" | "bath" | "play" | "market" | "watch" | "fun" | "guest" | "still" | "home" | "heal" | "learn";
export interface Site {
  id: string;
  name: string;
  node: number;
  outdoor: boolean;
  act: Act;
  tags: Tag[];
  /** what kind of worker it takes */
  craft?: string;
  /** hours it is open, may run past midnight */
  hours?: [number, number];
  /** where its k-th visitor stands */
  stand?: (k: number) => Stand;
  /** a short line for the errand: "to the Kitchen of a Hundred Hands" */
  to: string;
}
export const SITES: Site[] = [];
export const SITE: Record<string, Site> = {};
const put = (s: Site) => {
  SITES.push(s);
  SITE[s.id] = s;
  return s;
};

/** A place on a way: `d` from its end a, across it by `side`, facing `face` against its run (0 along, ±1 to a side). */
const onTheWay = (id: number, d: number, side: number, face: number): Stand => {
  const s: Spot = onWay(id, d, { p: [0, 0, 0], dx: 0, dz: 1, way: id, half: 1 });
  sideStep(s, side);
  const along = Math.atan2(s.dx, s.dz);
  return { p: s.p, face: along + face * (Math.PI / 2), on: { way: id, d: Math.max(0, Math.min(wayLength(id), d)), side } };
};
/** Where the k-th lies in a stretch and across it, from 0 to 1: spread evenly, and never twice the same. */
const lay = (k: number) => (k * 0.6180339) % 1;
const athwart = (k: number) => (k * 0.7548777) % 1;
/** The k-th place in a stretch of a way so long, round `mid`: moved along where the way ends sooner. */
const stretch = (id: number, mid: number, long: number, k: number) => {
  const L = wayLength(id);
  const l = Math.min(long, L);
  return Math.max(l / 2, Math.min(L - l / 2, mid)) + (lay(k) - 0.5) * l;
};
/** What `on: { cap }` names: a great cap's top, or the floor of a place in the open. */
export const topOf = (id: string): { name: string; x: number; z: number; r: number; top: (d: number, turn: number) => number } | null => {
  const c = GREAT_CAPS.find((x) => x.id === id);
  if (c) return { name: c.name, x: c.x, z: c.z, r: c.r, top: c.form === "saucer" ? saucerTop : (d, turn) => capTop(c, d, turn) };
  const s = SPOTS.find((x) => x.id === id && x.play);
  // (its door stands a little outside its floor)
  return s ? { name: s.name, x: s.p[0], z: s.p[2], r: s.r + 0.6, top: () => s.p[1] + 0.05 } : null;
};
/** In a play place of Tumble: of every four, three go round (play.ts) and one looks on. */
const atPlay = (s: (typeof SPOTS)[number], k: number): Stand => {
  const [turn, d] = besides(s, k);
  const q = inPlace(s, turn, d, 0.05);
  const face = s.door.turn + turn + Math.PI + (s.play === "maze" ? 0 : (dice(k + 9) - 0.5) * 1.2);
  const st: Stand = { p: [q[0], drawnGround(q[0], q[2], q[1], 0.3), q[2]], face, on: { cap: s.id, d, turn: s.door.turn + turn } };
  if (k % 4 === 2) return { ...st, act: "watch" };
  const after = lay(k) * roundLong(s, k);
  return {
    ...st,
    round: (t) => {
      const { floor, ...w } = playing(s, k, t + after);
      if (floor) w.p[1] = drawnGround(w.p[0], w.p[2], w.p[1], 0.3);
      return w;
    },
  };
};
/** A place on a cap's top, `d` from its middle. */
export const onCap = (c: GreatCap, d: number, turn: number, face: number): Stand => {
  const [x, z] = [c.x + Math.sin(turn) * d, c.z + Math.cos(turn) * d];
  // on the cap's top as drawn
  return { p: [x, drawnGround(x, z, capTop(c, d, turn), 0.6), z], face, on: { cap: c.id, d, turn } };
};

/**
 * On the Spill: of every eight, three go round (down both slides and up over the crown again), three splash in a pool,
 * one bathes at its side and one sits on a lip with the feet in. All in the water stand on its bottom.
 */
const onSpill = (c: GreatCap, k: number): Stand => {
  const what = k % 8;
  const p = POOLS[Math.floor(k / 8 + what) % POOLS.length];
  const put = (x: number, y: number, z: number, face: number, more: Partial<Stand> = {}): Stand => ({
    ...{ p: [c.x + x, drawnGround(c.x + x, c.z + z, c.y + y, 0.15), c.z + z] as V3, face, on: { cap: c.id, d: Math.hypot(x, z), turn: Math.atan2(x, z) } },
    ...more,
  });
  if (what === 0 || what === 3 || what === 6) {
    // evenly after one another, however many they are
    const after = ((k * 0.618034) % 1) * ROUND;
    // seen from afar they stand about on the ledge by the first slide, each in a place of its own
    const [top, one] = [SLIDES[0][0], POOLS[0]];
    const a = Math.atan2(top[0] - one.x, top[2] - one.z) + 0.4 + lay(k) * 3;
    const d = one.r + 0.55 + 0.5 * (Math.floor(k / 8) % 2);
    return put(one.x + Math.sin(a) * d, one.y, one.z + Math.cos(a) * d, a + Math.PI, {
      round: (t) => {
        const w = goingRound(t + after);
        const g: V3 = [c.x + w.p[0], c.y + w.p[1], c.z + w.p[2]];
        if (w.act !== "slide") g[1] = drawnGround(g[0], g[2], g[1], 0.3);
        return { ...w, p: g };
      },
    });
  }
  // round the pool, but not where they land or leave
  const land = SLIDES.map((l) => l[l.length - 1]);
  let [a, d] = [0, 0];
  for (let i = 0; i < 12; i++) {
    a = dice(k * 1.37 + i * 5.1) * TAU;
    d = what === 7 ? p.r + 0.12 : what === 4 ? p.r - 0.75 : p.r * (0.2 + 0.55 * Math.sqrt(dice(k * 3.7 + i)));
    const [x, z] = [p.x + Math.sin(a) * d, p.z + Math.cos(a) * d];
    if ([...land, ...SLIDES.map((l) => l[0])].every((q) => Math.hypot(q[0] - x, q[2] - z) > 1.7)) break;
  }
  const [x, z] = [p.x + Math.sin(a) * d, p.z + Math.cos(a) * d];
  // on the lip one looks over the water, at its side as well
  if (what === 7) return put(x, p.y + LIP, z, a + Math.PI, { act: "dine", drop: LIP + DEEP });
  return put(x, p.y - DEEP, z, a + Math.PI + (dice(k + 9) - 0.5) * 1.2, what === 4 ? { act: "bathe" } : {});
};

// ── the city's own places: in through the door ───────────────────────
const SPOT_TAGS: Record<string, Tag[]> = {
  kitchen: ["eat", "work"], choir: ["work", "fun"], laddering: ["work"], looms: ["work"], laugh: ["play", "work"], stage: ["fun", "work"],
  steeps: ["bath", "work"], seedhouse: ["learn", "work"], heart: ["still"], bowl: ["work"],
  wrong: ["guest"], noodles: ["eat", "work"], post: ["work"], court: ["still"], mending: ["heal", "work"], museum: ["fun"], rain: ["fun"], stair: ["fun"], upside: ["work"],
};
const USE_TAGS: Record<string, Tag[]> = {
  table: ["eat", "work"], kitchen: ["eat", "work"], work: ["work"], shop: ["market", "work"], show: ["fun", "work"], stage: ["fun", "work"], seats: ["fun"],
  pool: ["play", "bath"], bath: ["bath", "play"], store: ["work"], hall: ["guest", "work"], study: ["work", "guest"], sleep: ["guest"], deck: ["play"],
};
const CRAFT_OF: Record<string, string> = {
  kitchen: "cook", noodles: "cook", choir: "keeper", laddering: "keeper", looms: "weaver", laugh: "keeper", stage: "player", steeps: "bathkeeper",
  seedhouse: "teacher", bowl: "keeper", post: "messenger", mending: "healer", upside: "grower",
};
for (const s of SPOTS) {
  if (s.sort === "cap") continue;
  const use = s.floors[0]?.use ?? "hall";
  const tags = SPOT_TAGS[s.id] ?? USE_TAGS[use] ?? ["work"];
  const craft =
    CRAFT_OF[s.id] ??
    (s.sort === "venue"
      ? use === "table" || use === "kitchen"
        ? "cook"
        : use === "shop"
          ? "trader"
          : use === "work"
            ? s.of === "hands" ? "carver" : "trader"
            : use === "stage" || use === "show" || use === "seats"
              ? "player"
              : use === "pool" || use === "bath"
                ? "bathkeeper"
                : "host"
      : undefined);
  // the play places of Tumble lie open: one sees everybody who is there
  if (s.play) put({ id: s.id, name: s.name, node: s.door.node, outdoor: true, act: "play", tags: ["play"], hours: [7, 19], to: `to ${s.name}`, stand: (k) => atPlay(s, Math.abs(Math.floor(k))) });
  else put({ id: s.id, name: s.name, node: s.door.node, outdoor: false, act: "walk", tags, craft, to: `to ${s.name}` });
}

// ── the Great Caps: one stays in sight on them ───────────────────────
const CAP_ACT: Record<string, [Act, Tag[], string | undefined, [number, number] | undefined]> = {
  mirror: ["swim", ["play", "bath"], "bathkeeper", [7, 22]],
  drumcap: ["skirl", ["play", "fun"], undefined, [7.5, 18.2]],
  gills: ["watch", ["still"], undefined, undefined],
  spill: ["play", ["play"], "bathkeeper", [7, 19]],
  steeping: ["bathe", ["bath"], "bathkeeper", [6, 24]],
  saucer: ["fish", ["play", "work"], "fisher", [5, 21]],
  ward: ["water", ["work", "learn"], "grower", [6.5, 18]],
  moonmarket: ["shop", ["market", "eat"], "trader", [20.3, 28]],
};
for (const c of GREAT_CAPS) {
  const [act, tags, craft, hours] = CAP_ACT[c.id] ?? ["watch", ["fun"], undefined, undefined];
  const spot = SPOTS.find((s) => s.id === c.id)!;
  // The Quiet Gills hang beneath their cap: its visitors go in, like into a hall.
  const outdoor = c.id !== "gills";
  put({
    id: c.id,
    name: c.name,
    node: spot.door.node,
    outdoor,
    act,
    tags,
    craft,
    hours,
    to: `to ${c.name}`,
    stand: outdoor
      ? (k) => {
          // the Moonmarket: its keepers behind their counters (k from KEEPER_AT on), its buyers before them
          if (c.id === "moonmarket" && STALLS.length) {
            const keeper = k >= KEEPER_AT;
            const st = STALLS[((keeper ? k - KEEPER_AT : k * 7) % STALLS.length + STALLS.length) % STALLS.length];
            const q = keeper ? st.keeper : st.front;
            const sx = Math.cos(st.face) * (keeper ? 0 : ((k % 3) - 1) * 0.45);
            const sz = -Math.sin(st.face) * (keeper ? 0 : ((k % 3) - 1) * 0.45);
            const [x, z] = [q[0] + sx, q[2] + sz];
            return onCap(c, Math.hypot(x - c.x, z - c.z), Math.atan2(x - c.x, z - c.z), keeper ? st.face : st.face + Math.PI);
          }
          if (c.id === "spill") return onSpill(c, Math.abs(Math.floor(k)));
          if (c.id === "saucer") {
            const f = fishing(Math.abs(Math.floor(k)), NODES[spot.door.node].p);
            const on = { cap: c.id, d: Math.hypot(f.p[0] - c.x, f.p[2] - c.z), turn: Math.atan2(f.p[0] - c.x, f.p[2] - c.z), via: f.via };
            if (f.seat) return { p: f.p, face: f.face, on: { ...on, seat: true }, drop: SEAT - FLOAT };
            return { p: [f.p[0], drawnGround(f.p[0], f.p[2], f.p[1], 0.3), f.p[2]], face: f.face, on };
          }
          const turn = dice(k * 1.37 + c.x) * TAU;
          const d = c.r * (c.id === "moonmarket" ? 0.3 + 0.5 * dice(k * 2.1 + 3) : 0.22 + 0.6 * Math.sqrt(dice(k * 3.7 + c.z)));
          return onCap(c, d, turn, turn + Math.PI + (dice(k + 9) - 0.5) * 1.6);
        }
      : undefined,
  });
}

// ── out on the roads ─────────────────────────────────────────────────
const always = WAYS.filter((w) => w.hours === "always");
/** Growers bind young vines across gaps from the bridges that are there already. */
{
  const spans = always.filter((w) => (w.kind === "vine" || w.kind === "branch") && w.form === "span" && !w.lane && wayLength(w.id) > 12 && w.w[0] >= 2.4);
  const used = new Set<string>();
  for (let i = 0, n = 0; i < spans.length && n < 64; i++) {
    const w = spans[Math.floor(dice(i * 7.3 + 1) * spans.length)];
    const key = `${Math.round(w.pts[0][0] / 30)}/${Math.round(w.pts[0][1] / 30)}/${Math.round(w.pts[0][2] / 30)}`;
    if (used.has(key)) continue;
    used.add(key);
    const side = dice(w.id) < 0.5 ? -0.65 : 0.65;
    const d = Math.min(3 + dice(w.id + 2) * 2.5, wayLength(w.id) * 0.3);
    put({
      id: `grow-${n}`,
      name: "a young vine being trained",
      node: w.a,
      outdoor: true,
      act: "train",
      tags: ["work"],
      craft: "grower",
      to: "to bind a young vine across a gap",
      stand: (k) => onTheWay(w.id, stretch(w.id, d + 2.7, 5.4, k), side * (k % 2 ? 0.55 : 1), side),
    });
    n++;
  }
}
/** Keepers of the maze stand where many ways meet. */
{
  const deg = new Map<number, number>();
  for (const w of always) for (const n of [w.a, w.b]) deg.set(n, (deg.get(n) ?? 0) + 1);
  const forks = [...deg.entries()].filter(([n, d]) => d >= 4 && NODES[n].p[1] > 20).map(([n]) => n);
  const taken: V3[] = [];
  for (let i = 0, k = 0; i < forks.length && k < 22; i++) {
    const n = forks[Math.floor(dice(i * 3.1 + 5) * forks.length)];
    const p = NODES[n].p;
    if (taken.some((q) => flat(q, p) < 40)) continue;
    taken.push(p);
    const w = always.find((x) => x.a === n || x.b === n)!;
    const fromA = w.a === n;
    put({
      id: `maze-${k}`,
      name: "a fork of the maze",
      node: n,
      outdoor: true,
      act: "guide",
      tags: ["work"],
      craft: "mazekeeper",
      to: "to keep a fork of the maze",
      stand: (j) => onTheWay(w.id, fromA ? 1.2 + lay(j) * 4 : wayLength(w.id) - 1.2 - lay(j) * 4, 0.35 + 0.3 * athwart(j), 1),
    });
    k++;
  }
}
/** Skimmers keep the boughs' channels clear of petals. */
for (const b of BOUGHS) {
  const run = RUNS.find((r) => r.id === `${b.id}-head>${b.id}-tip`);
  const along = WAYS.filter((w) => w.on === b.id && w.form === "along");
  if (!run || !along.length) continue;
  for (const f of [0.35, 0.7]) {
    const c = run.pts[Math.floor(run.pts.length * f)];
    const hit = nearestOn(along, c);
    if (!hit) continue;
    const w = hit.w;
    const s = onWay(w.id, hit.d, { p: [0, 0, 0], dx: 0, dz: 1, way: w.id, half: 1 });
    // which side the channel is on
    const side = Math.sign((c[0] - s.p[0]) * s.dz - (c[2] - s.p[2]) * s.dx) || 1;
    const lat = Math.min(0.62, Math.max(0.3, (flat(c, s.p) - 0.9) / Math.max(0.5, s.half - 0.42)));
    const node = hit.d < wayLength(w.id) / 2 ? w.a : w.b;
    put({
      id: `skim-${b.id}-${f}`,
      name: `the glim channel of ${b.name}`,
      node,
      outdoor: true,
      act: "skim",
      tags: ["work"],
      craft: "skimmer",
      to: `to skim petals from the channel on ${b.name}`,
      stand: (k) => onTheWay(w.id, stretch(w.id, hit.d, 6.4, k), side * lat, side),
    });
  }
}
/** Over the Underglow: fishers at the edge of the great roots, and tenders at the roots that drink. */
{
  const roots = always.filter((w) => w.kind === "root" && w.form === "root" && !w.lane && wayLength(w.id) > 16);
  let fish = 0;
  let tend = 0;
  for (const [i, w] of roots.entries()) {
    const mid = w.pts[w.pts.length >> 1];
    const r = Math.hypot(mid[0], mid[2]);
    const isTend = w.on === "anwe" && tend < 10;
    if (!isTend && (fish >= 18 || dice(i * 5.7) > 0.35)) continue;
    const side = dice(i + 0.3) < 0.5 ? -1 : 1;
    const L = wayLength(w.id);
    put({
      id: isTend ? `thirst-${tend}` : `fish-${fish}`,
      name: isTend ? "the roots that drink" : "the edge of a great root",
      node: w.a,
      outdoor: true,
      act: isTend ? "tend" : "fish",
      tags: ["work"],
      craft: isTend ? "tender" : "fisher",
      to: isTend ? "to tend the Thirst at the root mouths" : "to fish over the Underglow",
      stand: (k) => onTheWay(w.id, L * 0.3 + lay(k) * Math.min(8.5, L * 0.7 - 1), side * 0.62, side),
    });
    void r;
    if (isTend) tend++;
    else fish++;
  }
}
/** Where one waits for the Kindling: the plazas where the boughs meet the trunk. */
for (const b of BOUGHS) {
  const n = NODE[b.id];
  const w = WAYS.find((x) => x.on === b.id && x.form === "along" && (x.a === n || x.b === n));
  if (n === undefined || !w) continue;
  const fromA = w.a === n;
  put({
    id: `plaza-${b.id}`,
    name: `${b.name} Plaza`,
    node: n,
    outdoor: true,
    act: "watch",
    tags: ["watch", "fun"],
    to: `to ${b.name} Plaza, to wait for the light`,
    stand: (k) => onTheWay(w.id, stretch(w.id, fromA ? 9.3 : wayLength(w.id) - 9.3, 12.6, k), athwart(k) * 1.8 - 0.9, ((k * 0.37) % 1) - 0.5),
  });
}
/** What each bough has outdoors by day: stalls on Barter, tables on Supper, singing and dancing on Song, carvers on
 * Hands, children in the mist of Firstwater, swings on Tumble. Stands keep to the edges; the middle is for walking. */
const BOUGH_LIFE: Record<string, { act: Act; tags: Tag[]; craft?: string; name: string; to: string; n: number; hours?: [number, number] }> = {
  barter: { act: "shop", tags: ["market", "work"], craft: "trader", name: "a stall that moves with the shade on Barter", to: "to a stall on Barter", n: 8, hours: [7, 18.2] },
  song: { act: "dance", tags: ["fun", "work"], craft: "player", name: "the drumskin floor on Song", to: "to dance on Song", n: 5 },
  hands: { act: "carve", tags: ["work"], craft: "carver", name: "a workbench in the open on Hands", to: "to a workbench on Hands", n: 6, hours: [7, 18] },
  firstwater: { act: "play", tags: ["play"], name: "the mist on Firstwater", to: "to run in the mist on Firstwater", n: 4, hours: [7, 19] },
  tumble: { act: "play", tags: ["play"], name: "the swings on Tumble", to: "to the swings on Tumble", n: 4, hours: [7, 19] },
};
for (const b of BOUGHS) {
  const life = BOUGH_LIFE[b.id];
  const along = WAYS.filter((w) => w.on === b.id && w.form === "along");
  if (!life || !along.length) continue;
  const total = along.reduce((s, w) => s + wayLength(w.id), 0);
  for (let k = 0; k < life.n; k++) {
    // spread along the bough, beyond the plaza
    let d = total * (0.12 + (0.78 * (k + 0.5)) / life.n);
    let w = along[0];
    for (const x of along) {
      if (d <= wayLength(x.id)) {
        w = x;
        break;
      }
      d -= wayLength(x.id);
    }
    const side = k % 2 ? 0.6 : -0.6;
    const L = wayLength(w.id);
    const node = d < L / 2 ? w.a : w.b;
    put({
      id: `bough-${b.id}-${k}`,
      name: life.name,
      node,
      outdoor: true,
      act: life.act,
      tags: life.tags,
      craft: life.craft,
      hours: life.hours,
      to: life.to,
      // in a small group: round a table, behind a stall, in a ring on the floor
      stand: (j) => onTheWay(w.id, stretch(w.id, d, 6.4, j), side * (j % 3 === 2 ? 0.55 : 1), j % 2 ? -side : side * 0.3),
    });
  }
}
/** Supper bough's long table (the rules lane's green/supper.ts): a diner on each seat, facing the table; cooks,
 * fire tenders, servers and players at their work places. The table, its seats, the kitchen and the dais are
 * furniture, not ground, and walkers keep out of them. */
{
  const along = WAYS.filter((w) => w.on === SUPPER.bough && w.form === "along" && w.hours === "always");
  const seats = SUPPER.seats;
  if (seats.length && along.length) {
    setFurniture(SUPPER.keep.map((k) => ({ pts: [k.a, k.b], r: k.r, over: 0.12 })));
    setKeepOut((x, z) =>
      SUPPER.keep.some((k) => {
        const dx = k.b[0] - k.a[0];
        const dz = k.b[2] - k.a[2];
        const t = Math.max(0, Math.min(1, ((x - k.a[0]) * dx + (z - k.a[2]) * dz) / (dx * dx + dz * dz || 1)));
        return Math.hypot(k.a[0] + dx * t - x, k.a[2] + dz * t - z) < k.r + 0.3;
      }),
    );
    const nodeNear = (q: V3) => {
      const hit = nearestOn(along, q)!;
      return { hit, node: hit.d < wayLength(hit.w.id) / 2 ? hit.w.a : hit.w.b };
    };
    put({
      id: "long-table",
      name: "the long table of Supper",
      node: nodeNear(seats[0].p).node,
      outdoor: true,
      act: "dine",
      // not among the places to eat that anybody may pick: who sits here is chosen, so that noon seats about twenty
      tags: [],
      to: "to the long table of Supper",
      stand: (k) => {
        const q = seats[((k % seats.length) + seats.length) % seats.length];
        const { hit } = nodeNear(q.p);
        return { p: [...q.p] as V3, face: q.face, on: { way: hit.w.id, d: hit.d, side: 0, seat: true }, drop: q.p[1] - q.foot[1] };
      },
    });
    const ACT: Record<string, Act> = { cook: "sell", fire: "carve", heat: "carve", serve: "sell", play: "sing" };
    for (const what of [...new Set(SUPPER.work.map((w) => w.what as string))]) {
      const places = SUPPER.work.filter((w) => w.what === what);
      if (!places.length) continue;
      put({
        id: `supper-${what}`,
        name: what === "play" ? "the dais of Supper" : "the kitchen of Supper's long table",
        node: nodeNear(places[0].p).node,
        outdoor: true,
        act: ACT[what] ?? "carve",
        tags: ["work"],
        craft: what === "play" ? "player" : "cook",
        to: what === "play" ? "to play on the dais of Supper" : what === "serve" ? "to serve at the long table of Supper" : "to cook for the long table of Supper",
        stand: (k) => {
          const q = places[k % places.length];
          const { hit } = nodeNear(q.p);
          return { p: [q.p[0], drawnGround(q.p[0], q.p[2], q.p[1], 0.6), q.p[2]], face: q.face, on: { way: hit.w.id, d: hit.d, side: 0, seat: what === "play" } };
        },
      });
    }
  }
}
/** Every home: one goes in, or ties a knot at the door. Kept out of SITES, so that a list of places never depends on
 * which homes somebody has asked for first. */
export const homeSite = (i: number): Site => {
  const h = HOMES[i];
  const id = `home-${i}`;
  return SITE[id] ?? (SITE[id] = { id, name: h.name, node: h.door.node, outdoor: false, act: "knot", tags: ["home"], to: `to ${h.name}` });
};
export const sitesWith = (tag: Tag, o: { outdoor?: boolean } = {}) => SITES.filter((s) => s.tags.includes(tag) && (o.outdoor === undefined || s.outdoor === o.outdoor));
export const nearestSite = (list: readonly Site[], p: V3, skip = 0) => {
  const by = list.map((s) => ({ s, d: flat(NODES[s.node].p, p) + Math.abs(NODES[s.node].p[1] - p[1]) * 1.5 })).sort((a, b) => a.d - b.d);
  return by[Math.min(skip, by.length - 1)]?.s;
};
export const wayOf = (id: number): Way => WAYS[id];
void nearest;

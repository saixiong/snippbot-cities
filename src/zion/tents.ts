/**
 * The tent towns on the hides (stage 3, rules lane): every skin under its great tent holds a town of its own, by what the
 * skin is for (section 4): streets and small squares of tents in several sizes and outlines, workshops open to the
 * street, kitchens, smiths, dye yards, hatcheries, water skins, stages, schools, sleeping nets, stacks of goods, pens,
 * lamps, rugs and wash lines.
 *
 * Numbers only, no drawing (that is `tents-draw.ts`), the same every time from `dice`. Per skin, on a grid of half a
 * unit over the hide:
 *
 * 1. What is kept free: the rim walk (k over 0.89, where the Tuners go), the poles of the great tent, the stall homes of
 *    the register (`stall:<skin>/<n>`, rooms has their insides) with the ground before their doors, and the market of
 *    life (`errands.ts` LANE: a ring round the middle and four lanes of stalls) on the trade and food skins. Every other
 *    skin has a square in its middle for what it is for: a court, a stage, a landing ground, a bouncing ground.
 * 2. Lanes from every gate (where a gangway or a stair reaches the hide) to the market ring or the middle square, at
 *    least three bodies wide (3.2 units), found by A* over a field of soft noise so that each winds its own way, and
 *    later lanes join earlier ones. Then streets out to small squares, each made for something, and to every stall home's
 *    door.
 * 3. Tents along the lanes and streets, doors to them; then the blocks behind filled with more, doors to the nearest way.
 *    In front of a workshop its yard thing (kettles, forge, dye frames, nests, water skins, a pen, stacks).
 * 4. Seen from eye height (1.7 m) nobody looks over more than 12 body heights of empty hide in the middle two
 *    thirds of a skin (k up to the square root of 2/3, the middle two thirds of its area). Empty hide is hide nobody
 *    built on or made a way of: the lanes, streets, squares and the market are the town's own ground, the way a street
 *    is not a desert (decided 28 Dec; the lanes wind so that no look runs far down one either). A look is a unit wide
 *    (two metres): a slit between two tents is no view. Where one would look over more, a stack of goods, water skins,
 *    kettles or a dye frame goes in the way.
 *
 * A body is 0.85 high (`life/folk.ts` UNIT: 1.7 m to 0.85). `TOWNS` holds it all; `TOWN_PLACES` is the list life reads:
 * lanes, doors and places of work, so that errands on a skin begin and end there.
 */
import { clamp, cos, dice, mix, noise, sin, TAU, type P3, type XZ } from "./base";
import { HOMES } from "./homes";
import { dipOf, onSkin, rimOf, ROCKS, SKINS, toRock, type Skin, type Use } from "./plan";
import { rocksKey } from "./bake";
// Read as text and parsed, as bake.ts does: far quicker than a module of the same object.
import bakedTowns from "./baked-towns.json?raw";
import { TENT, tentAt, toWire } from "./ropes";
import { WALKS } from "./ways";

/** A grown-up's height, and the eye's over the hide: 1.7 m (review 13, "eye height (1.7 m)"). */
export const BODY = 0.85;
export const EYE = BODY;
/** The most empty hide one may look over, a lane's least width, how far tents are built out (k), the middle two thirds. */
export const OPEN_MOST = 12 * BODY;
export const LANE_LEAST = 3 * BODY;
export const LANE_WIDE = 3.4;
export const STREET_WIDE = 2.9;
export const BUILT_TO = 0.89;
export const MIDDLE = Math.sqrt(2 / 3);
const C = 0.5;
// The engine's own sine (base.ts) is the same on every engine but slow; tests and pages both run on V8, whose sine is
// one and the same, and the towns are laid out from tens of thousands of turns.

// ── the hide as drawn ────────────────────────────────────────────────
/**
 * How high the hide is where it is drawn: `cloth.ts` makes it of rings (8, or 5 on a phone) of 84 (48) points from
 * `onSkin`, two triangles to a cell, the diagonal from (ring, j) to (ring + 1, j + 1). Between the points it is flat,
 * so it stands a little off the true curve; tents stand on what is drawn.
 */
const DRAWN = new Map<string, P3[][]>();
export const hideAt = (s: Skin, x: number, z: number, small = false): number => {
  const [hr, ha] = small ? [5, 48] : [8, 84];
  const key = `${s.id} ${small}`;
  let V = DRAWN.get(key);
  if (!V) DRAWN.set(key, (V = Array.from({ length: hr + 1 }, (_, i) => Array.from({ length: ha + 1 }, (_, jj) => onSkin(s, ((jj % ha) / ha) * TAU, i / hr)))));
  const w = Math.atan2(z - s.z, x - s.x) - s.face;
  const a = ((w % TAU) + TAU) % TAU;
  const j = Math.min(ha - 1, Math.floor((a / TAU) * ha));
  const P = (i: number, jj: number) => V![i][jj];
  const inTri = (p: P3, q: P3, r: P3): number | null => {
    const d = (q[2] - r[2]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[2] - r[2]);
    if (Math.abs(d) < 1e-12) return null;
    const l1 = ((q[2] - r[2]) * (x - r[0]) + (r[0] - q[0]) * (z - r[2])) / d;
    const l2 = ((r[2] - p[2]) * (x - r[0]) + (p[0] - r[0]) * (z - r[2])) / d;
    const l3 = 1 - l1 - l2;
    const e = -1e-6;
    return l1 >= e && l2 >= e && l3 >= e ? l1 * p[1] + l2 * q[1] + l3 * r[1] : null;
  };
  for (const jj of [j, (j + ha - 1) % ha, (j + 1) % ha])
    for (let i = 0; i < hr; i++) {
      const [a0, b0, a1, b1] = [P(i, jj), P(i, jj + 1), P(i + 1, jj), P(i + 1, jj + 1)];
      const y = (i ? inTri(a0, b0, b1) : null) ?? inTri(a0, b1, a1);
      if (y !== null) return y;
    }
  // off the hide: its rim
  return onSkin(s, a, 1)[1];
};
/** k of a point on a skin: 0 in the middle, 1 at the rim. */
export const kOf = (s: Skin, x: number, z: number) => Math.hypot(x - s.x, z - s.z) / rimOf(s, Math.atan2(z - s.z, x - s.x) - s.face);

// ── what stands ──────────────────────────────────────────────────────
/** The tents' outlines. */
export type TentKind = "peak" | "ridge" | "vault" | "pavilion" | "lean" | "dome" | "tower" | "hall";
export const TENT_KINDS: TentKind[] = ["peak", "ridge", "vault", "pavilion", "lean", "dome", "tower", "hall"];
/** The yards' things. `tall` ones block the eye. */
export type PropKind = "kettles" | "forge" | "dyeframe" | "nests" | "well" | "pen" | "stack" | "wash" | "rug" | "nets" | "lamp" | "banner" | "stage" | "school" | "perch";
export const PROP_KINDS: PropKind[] = ["kettles", "forge", "dyeframe", "nests", "well", "pen", "stack", "wash", "rug", "nets", "lamp", "banner", "stage", "school", "perch"];
/** Which yard things stop the eye: those that stand higher than it (a lamp's post is too thin, washing hangs above it). */
export const TALL = {} as Record<PropKind, boolean>;
export type Trade = "home" | "cook" | "smith" | "dyer" | "hatcher" | "water" | "drover" | "keeper" | "weaver" | "healer" | "scribe" | "player" | "teacher" | "saddler" | "potter" | "lamplighter";
/** What a trade does, in words for life's errands, and what stands in its yard. */
export const TRADES: Record<Trade, { work: string; yard: PropKind | null }> = {
  home: { work: "hangs out the washing", yard: "wash" },
  cook: { work: "stirs the kettles hanging over the coals", yard: "kettles" },
  smith: { work: "beats a hook on the anvil by the forge", yard: "forge" },
  dyer: { work: "hangs dyed cloth on the frames to dry", yard: "dyeframe" },
  hatcher: { work: "turns the eggs in the warm nests", yard: "nests" },
  water: { work: "fills jugs from the water skins", yard: "well" },
  drover: { work: "feeds the kettle-drakes in the pen", yard: "pen" },
  keeper: { work: "stacks bales and baskets of goods", yard: "stack" },
  weaver: { work: "stretches sailcloth on a frame", yard: "dyeframe" },
  healer: { work: "airs the sleeping nets", yard: "nets" },
  scribe: { work: "reads out a ruling to whoever stops", yard: "rug" },
  player: { work: "rehearses lines in front of the tent", yard: "rug" },
  teacher: { work: "teaches knots under the awning", yard: null },
  saddler: { work: "stitches a saddle for a cliff dragon", yard: "stack" },
  potter: { work: "sets pots out on the rug", yard: "rug" },
  lamplighter: { work: "trims and fills the hanging lamps", yard: "lamp" },
};
export interface TownTent {
  id: string;
  skin: string;
  kind: TentKind;
  trade: Trade;
  x: number;
  z: number;
  /** its floor: the lowest of the hide as drawn under its corners and middle */
  y: number;
  /** the way its door looks */
  face: number;
  /** across the door, from the door back, high */
  w: number;
  d: number;
  h: number;
  /** wall cloth, roof cloth */
  colours: [string, string];
  /** on the hide just outside the door */
  door: P3;
  /** 1 - k at its middle, for the hide's wind (cloth.ts) */
  soft: number;
  /** shut in by other tents all round: a store, whose door life is not given */
  store?: boolean;
}
export interface TownProp {
  id: string;
  skin: string;
  kind: PropKind;
  x: number;
  z: number;
  y: number;
  face: number;
  w: number;
  d: number;
  h: number;
  colours: [string, string];
  soft: number;
}
export interface TownSquare {
  skin: string;
  x: number;
  z: number;
  r: number;
  what: string;
}
export interface TownLane {
  id: string;
  skin: string;
  /** on the hide as drawn, a point about every unit */
  pts: P3[];
  wide: number;
  /** a gate's id, or the street's purpose */
  from: string;
}
export interface Gate {
  id: string;
  skin: string;
  at: P3;
  /** the walk that comes in here */
  walk: string;
}
export interface Work {
  skin: string;
  at: P3;
  face: number;
  what: string;
  /** whose yard it is, if a tent's */
  tent?: string;
}
export interface Town {
  skin: Skin;
  gates: Gate[];
  lanes: TownLane[];
  squares: TownSquare[];
  tents: TownTent[];
  props: TownProp[];
  works: Work[];
  /** the middle the lanes lead to: the market ring or the middle square */
  ring: { x: number; z: number; r: number };
  grid: Grid;
}

// ── the grid ─────────────────────────────────────────────────────────
export const FREE = 0,
  RIM = 1,
  OUT = 2,
  MARKET = 3,
  SQUARE = 4,
  LANE = 5,
  POLE = 6,
  HOME = 7,
  TENTED = 8,
  LOW = 9,
  TALLED = 10,
  APRON = 11,
  ROCKY = 12;
const WALK = new Set([FREE, RIM, MARKET, SQUARE, LANE, APRON]);
/** what stands: nothing else may come within reach of it */
const BUILT = new Set([TENTED, TALLED, LOW, HOME, POLE, ROCKY]);
export const walkableLabel = (l: number) => WALK.has(l);
export class Grid {
  n: number;
  x0: number;
  z0: number;
  l: Uint8Array;
  /** a line of washing hangs over this cell: the eye is stopped, the feet are not */
  sight: Uint8Array;
  /** k of each cell's middle */
  k: Float32Array;
  constructor(public s: Skin) {
    const R = Math.max(s.a, s.b) * 1.06 + 3;
    this.n = Math.ceil((2 * R) / C);
    this.x0 = s.x - R;
    this.z0 = s.z - R;
    this.l = new Uint8Array(this.n * this.n);
    this.sight = new Uint8Array(this.n * this.n);
    this.k = new Float32Array(this.n * this.n);
    for (let j = 0; j < this.n; j++)
      for (let i = 0; i < this.n; i++) {
        const [x, z] = this.xz(i, j);
        const k = (this.k[j * this.n + i] = kOf(s, x, z));
        this.l[j * this.n + i] = k > 0.97 ? OUT : k > BUILT_TO ? RIM : FREE;
      }
    // Where a tower comes up through the hide (or leans over it below the eye): rock, which stops feet and eyes.
    const B = 4;
    for (let j0 = 0; j0 < this.n; j0 += B)
      for (let i0 = 0; i0 < this.n; i0 += B) {
        const [x, z] = this.xz(i0 + B / 2, j0 + B / 2);
        if (this.l[Math.min(this.n - 1, j0 + B / 2) * this.n + Math.min(this.n - 1, i0 + B / 2)] === OUT && kOf(s, x, z) > 1.1) continue;
        const y = onSkin(s, 0, 0)[1] - dipOf(s) * 0;
        if (toRock([x, y + EYE, z], 6).off > 2.2 && toRock([x, y, z], 6).off > 2.2) continue;
        for (let j = j0; j < Math.min(this.n, j0 + B); j++)
          for (let i = i0; i < Math.min(this.n, i0 + B); i++) {
            const [cx, cz] = this.xz(i, j);
            const c = j * this.n + i;
            if (this.l[c] === OUT) continue;
            const h = hideAt(s, cx, cz);
            if (toRock([cx, h + 0.1, cz], 2).off < 0.1 || toRock([cx, h + EYE, cz], 2).off < 0.1) this.l[c] = ROCKY;
          }
      }
  }
  xz(i: number, j: number): XZ {
    return [this.x0 + (i + 0.5) * C, this.z0 + (j + 0.5) * C];
  }
  ij(x: number, z: number): [number, number] {
    return [Math.floor((x - this.x0) / C), Math.floor((z - this.z0) / C)];
  }
  at(x: number, z: number) {
    const [i, j] = this.ij(x, z);
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? OUT : this.l[j * this.n + i];
  }
  /** every cell of a disc */
  disc(x: number, z: number, r: number, f: (c: number) => void) {
    const [i0, j0] = this.ij(x - r, z - r);
    const [i1, j1] = this.ij(x + r, z + r);
    for (let j = Math.max(0, j0); j <= Math.min(this.n - 1, j1); j++)
      for (let i = Math.max(0, i0); i <= Math.min(this.n - 1, i1); i++) {
        const [cx, cz] = this.xz(i, j);
        if ((cx - x) ** 2 + (cz - z) ** 2 <= r * r) f(j * this.n + i);
      }
  }
  /** every cell of a turned box (`face` the way its depth looks), grown by `more` all round */
  box(x: number, z: number, face: number, w: number, d: number, more: number, f: (c: number) => boolean | void) {
    const r = Math.hypot(w, d) / 2 + more + C;
    const [fx, fz] = [sin(face), cos(face)];
    // its middle and corners first: most tries that fail, fail there
    for (const [u, v] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const [cx, cz] = [x + fz * u * (w / 2 + more - 0.01) + fx * v * (d / 2 + more - 0.01), z - fx * u * (w / 2 + more - 0.01) + fz * v * (d / 2 + more - 0.01)];
      const [i, j] = this.ij(cx, cz);
      if (i < 0 || j < 0 || i >= this.n || j >= this.n) continue;
      const [px, pz] = this.xz(i, j);
      const [dx, dz] = [px - x, pz - z];
      if (Math.abs(dx * fx + dz * fz) <= d / 2 + more && Math.abs(dx * fz - dz * fx) <= w / 2 + more && f(j * this.n + i) === false) return false;
    }
    const [i0, j0] = this.ij(x - r, z - r);
    const [i1, j1] = this.ij(x + r, z + r);
    for (let j = Math.max(0, j0); j <= Math.min(this.n - 1, j1); j++)
      for (let i = Math.max(0, i0); i <= Math.min(this.n - 1, i1); i++) {
        const [cx, cz] = this.xz(i, j);
        const [dx, dz] = [cx - x, cz - z];
        const along = dx * fx + dz * fz;
        const across = dx * fz - dz * fx;
        if (Math.abs(along) <= d / 2 + more && Math.abs(across) <= w / 2 + more && f(j * this.n + i) === false) return false;
      }
    return true;
  }
}

// ── what each skin is for ────────────────────────────────────────────
type Style = { kinds: [TentKind, number][]; trades: [Trade, number][]; middle: string; squares: string[]; cloth: string[]; dense: number };
const STYLE: Record<Use, Style> = {
  trade: {
    kinds: [["pavilion", 4], ["peak", 3], ["ridge", 3], ["vault", 2], ["tower", 2], ["lean", 2], ["dome", 1], ["hall", 1]],
    trades: [["keeper", 4], ["potter", 2], ["weaver", 1], ["dyer", 1], ["smith", 1], ["cook", 2], ["home", 3], ["water", 1], ["drover", 1], ["saddler", 1], ["lamplighter", 1]],
    middle: "the market", squares: ["well", "dye yard", "smithy", "pens", "school", "kitchen court", "stage"], cloth: ["#e8a33a", "#b8323a", "#efe2c4", "#2f6fa8", "#7a2f6f", "#d86a3a", "#3f8f6a", "#c9a24a"], dense: 1,
  },
  food: {
    kinds: [["lean", 4], ["pavilion", 3], ["dome", 3], ["peak", 2], ["vault", 2], ["tower", 1], ["hall", 2]],
    trades: [["cook", 8], ["keeper", 2], ["water", 2], ["drover", 2], ["potter", 1], ["home", 2], ["lamplighter", 1]],
    middle: "the market", squares: ["kitchen court", "well", "pens", "kitchen court", "stage"], cloth: ["#c0392b", "#f0b23a", "#efe2c4", "#8c4a2a", "#e07a3a", "#6b7d3a"], dense: 1,
  },
  theatre: {
    kinds: [["peak", 4], ["hall", 2], ["tower", 3], ["dome", 2], ["ridge", 2], ["pavilion", 2]],
    trades: [["player", 6], ["weaver", 2], ["cook", 2], ["home", 3], ["dyer", 1], ["lamplighter", 2]],
    middle: "the stage", squares: ["stage", "kitchen court", "dye yard", "well"], cloth: ["#5a2a7a", "#e2b04a", "#7c1f3b", "#efe2c4", "#2c3c8c", "#d8743a"], dense: 0.9,
  },
  law: {
    kinds: [["hall", 3], ["pavilion", 4], ["ridge", 3], ["tower", 2], ["vault", 1]],
    trades: [["scribe", 6], ["home", 2], ["keeper", 1], ["cook", 1], ["water", 1], ["lamplighter", 1]],
    middle: "the court", squares: ["well", "school", "kitchen court"], cloth: ["#1b1722", "#e2b04a", "#3a3340", "#efe2c4", "#8a6a2a"], dense: 0.85,
  },
  healing: {
    kinds: [["vault", 4], ["dome", 4], ["ridge", 3], ["pavilion", 2], ["hall", 1], ["tower", 1]],
    trades: [["healer", 5], ["hatcher", 5], ["water", 2], ["cook", 1], ["home", 2]],
    middle: "the hatchery yard", squares: ["hatchery", "well", "school"], cloth: ["#efe6d6", "#dfe9df", "#cfe2ea", "#e9d9c4", "#f3e6cd"], dense: 0.85,
  },
  flyers: {
    kinds: [["ridge", 3], ["hall", 2], ["pavilion", 3], ["tower", 3], ["lean", 2], ["vault", 2]],
    trades: [["saddler", 5], ["keeper", 3], ["drover", 2], ["smith", 1], ["cook", 1], ["home", 2], ["water", 1]],
    middle: "the landing ground", squares: ["perches", "smithy", "well"], cloth: ["#2f9e8f", "#efe2c4", "#e8a33a", "#3a5f8a", "#8a5a3a"], dense: 0.8,
  },
  children: {
    kinds: [["peak", 4], ["dome", 3], ["tower", 2], ["lean", 2]],
    trades: [["teacher", 3], ["home", 3], ["cook", 2], ["water", 1], ["player", 1]],
    middle: "the bouncing ground", squares: ["school", "well"], cloth: ["#6fb3d9", "#e07a72", "#f0c23a", "#7fbf6a", "#efe2c4"], dense: 0.75,
  },
  work: {
    kinds: [["ridge", 4], ["hall", 3], ["lean", 3], ["pavilion", 2], ["vault", 2], ["tower", 1]],
    trades: [["smith", 3], ["weaver", 3], ["dyer", 2], ["keeper", 3], ["potter", 2], ["saddler", 1], ["cook", 1], ["home", 2], ["water", 1]],
    middle: "the work yard", squares: ["smithy", "dye yard", "well", "pens"], cloth: ["#8a5a36", "#c9a56a", "#5a6a4a", "#a64a30", "#efe2c4", "#3a4a6a"], dense: 1,
  },
  rest: {
    kinds: [["dome", 4], ["peak", 3], ["vault", 3], ["tower", 2], ["ridge", 2]],
    trades: [["home", 8], ["cook", 2], ["water", 2], ["healer", 1], ["drover", 1]],
    middle: "the well square", squares: ["well", "kitchen court", "pens"], cloth: ["#7a8fb0", "#c98a6a", "#a8b88a", "#d9c4a0", "#6d5a7a", "#efe2c4"], dense: 0.9,
  },
};
const weighted = <T>(list: [T, number][], n: number): T => {
  const sum = list.reduce((a, [, w]) => a + w, 0);
  let r = dice(n) * sum;
  for (const [t, w] of list) if ((r -= w) <= 0) return t;
  return list[list.length - 1][0];
};
/** Sizes of each outline: across, deep, high (each varies a fifth either way). */
export const SIZE: Record<TentKind, [number, number, number]> = {
  peak: [3.2, 3.2, 2.9],
  ridge: [2.8, 4.4, 2.5],
  vault: [3, 4.2, 2.3],
  pavilion: [3.6, 3.6, 3.2],
  lean: [4, 2.6, 2.5],
  dome: [3.8, 3.8, 2.5],
  tower: [3.1, 3.1, 5.2],
  hall: [6.2, 4, 3.5],
};
/** The yard things are drawn at PROP_SIZE and then made this much smaller, to the size of people (a body is 0.85). */
export const PROP_SCALE: Record<PropKind, number> = {
  kettles: 0.6, forge: 0.6, dyeframe: 0.6, nests: 0.6, well: 0.6, pen: 0.7, stack: 0.6, wash: 0.6, rug: 0.7, nets: 0.7, lamp: 0.75, banner: 0.6, stage: 0.75, school: 0.7, perch: 0.8,
};
/** A yard thing's size as it stands: across, deep, high. */
export const propSize = (k: PropKind): [number, number, number] => PROP_SIZE[k].map((v) => v * PROP_SCALE[k]) as [number, number, number];
export const PROP_SIZE: Record<PropKind, [number, number, number]> = {
  kettles: [2.2, 1.6, 2.3],
  forge: [2.2, 1.8, 2.4],
  dyeframe: [3.2, 1.2, 2.6],
  nests: [2.4, 2.4, 0.8],
  well: [1.8, 1.8, 2.4],
  pen: [3.2, 2.6, 0.9],
  stack: [1.5, 1.3, 1.9],
  wash: [4, 0.5, 2.7],
  rug: [2, 1.4, 0.4],
  nets: [3.4, 1.4, 1.3],
  lamp: [0.5, 0.5, 2.6],
  banner: [1, 0.3, 2.8],
  stage: [6, 4, 3.6],
  school: [5, 3.4, 2.7],
  perch: [1.2, 1.2, 1.4],
};
for (const k of PROP_KINDS) TALL[k] = k !== "lamp" && k !== "wash" && k !== "banner" && propSize(k)[2] > EYE + 0.1;

// ── making a town ────────────────────────────────────────────────────
/** Life's market (errands.ts LANE): a ring round the middle to 10, four lanes from 12 between rows of stalls 2.1 off. */
export const MARKET_LANES = (s: Skin) => Math.max(6, Math.min(44, Math.min(s.a, s.b) * 0.8 - 12));
const isMarket = (s: Skin) => s.use === "trade" || s.use === "food";

// ── the market's stalls in groups ────────────────────────────────────
/**
 * Where the sellers of a market skin stand (rules lane, 28 Dec, from the overall lead: "stalls in small groups at angles
 * with gaps and goods on the ground instead of two straight rows"): in life's market (a ring round the middle pole and
 * four lanes out from it, errands.ts LANE), groups of three or four stalls set in a fan round a point, each group turned
 * its own way, an aisle between them, goods laid out on the ground beside each. A seller's place and the way they face
 * (their table half a step ahead of them, stalls.ts), and for each a buyer's place before the table, looking back.
 */
export interface MarketGroup {
  at: XZ;
  stalls: { at: P3; face: number }[];
  buyers: { at: P3; face: number }[];
  /** goods on the ground: a rug's middle and its turn */
  goods: { at: XZ; face: number };
}
const GROUPS = new Map<string, MarketGroup[]>();
export const marketGroups = (s: Skin): MarketGroup[] => {
  let out = GROUPS.get(s.id);
  if (out) return out;
  out = [];
  const on = (x: number, z: number): P3 => [x, hideAt(s, x, z), z];
  const d = (n: number) => dice(s.seed * 5.3 + n * 0.731);
  const group = (cx: number, cz: number, toAisle: number, n: number, m: number) => {
    const stalls: MarketGroup["stalls"] = [];
    const buyers: MarketGroup["buyers"] = [];
    const spread = 0.75 + d(n + 0.3) * 0.25;
    for (let i = 0; i < m; i++) {
      const a = toAisle + (i - (m - 1) / 2) * spread + (d(n + i * 1.7) - 0.5) * 0.25;
      const [fx, fz] = [sin(a), cos(a)];
      stalls.push({ at: on(cx + fx * 0.55, cz + fz * 0.55), face: a });
      buyers.push({ at: on(cx + fx * 1.75, cz + fz * 1.75), face: a + Math.PI });
    }
    // the goods beside the group, along its back
    const g = toAisle + Math.PI + (d(n + 0.9) < 0.5 ? 1 : -1) * 0.9;
    out!.push({ at: [cx, cz], stalls, buyers, goods: { at: [cx + sin(g) * 1.35, cz + cos(g) * 1.35], face: g + d(n + 1.1) } });
  };
  // round the ring: groups on a circle of 8, their fans to the ring street outside and in
  const ringN = Math.floor((TAU * 8) / 4.6);
  for (let i = 0; i < ringN; i++) {
    const a = (i / ringN) * TAU + d(i + 50) * 0.3;
    // the angle from the middle, in the engine's sense of x = sin, z = cos
    const [cx, cz] = [s.x + sin(a) * 8, s.z + cos(a) * 8];
    group(cx, cz, a + (i % 2 ? 0 : Math.PI) + (d(i + 60) - 0.5) * 0.8, 100 + i * 7, 3 + (i % 2));
  }
  // along each of the four lanes, groups on alternate sides, turned each their own way
  const len = MARKET_LANES(s);
  for (let k = 0; k < 4; k++) {
    const dirA = s.face + Math.PI / 4 + (k * Math.PI) / 2;
    const [ux, uz] = [cos(dirA), sin(dirA)];
    for (let g = 0, u = 13.2; u < 12 + len - 1; g++, u += 3.9 + d(k * 40 + g) * 1.2) {
      const side = (g + k) % 2 ? 1 : -1;
      const v = side * (1.7 + d(k * 40 + g + 0.5) * 0.4);
      const [cx, cz] = [s.x + ux * u - uz * v, s.z + uz * u + ux * v];
      // facing back across the lane, give or take
      const toAisle = Math.atan2(uz * side, -ux * side) + (d(k * 40 + g + 0.8) - 0.5) * 0.9;
      group(cx, cz, toAisle, 400 + k * 97 + g * 5, 3 + ((g + k) % 2));
    }
  }
  GROUPS.set(s.id, out);
  return out;
};
/** The `j`th seller's place on a market skin (all groups in turn), or null when there are no more. */
export const marketStall = (s: Skin, j: number) => marketGroups(s).flatMap((g) => g.stalls)[j] ?? null;
/** A buyer's place before one of the stalls, chosen by `n`. */
export const marketBuyer = (s: Skin, n: number) => {
  const all = marketGroups(s).flatMap((g) => g.buyers);
  const b = all[Math.floor(dice(n * 1.37 + 0.5) * all.length) % all.length];
  // one of five places before the table, side by side half a unit apart, so that those who come together stand apart
  const u = (Math.floor(dice(n * 2.71 + 0.3) * 5) - 2) * 0.5;
  const [x, z] = [b.at[0] + cos(b.face) * u, b.at[2] - sin(b.face) * u];
  return { at: [x, hideAt(s, x, z), z] as P3, face: b.face };
};
/** The pole of the great tent nearest a point, and how far. */
const POLE_ROOM = 1.5;

class Heap {
  k: number[] = [];
  v: number[] = [];
  push(key: number, val: number) {
    const { k, v } = this;
    k.push(key);
    v.push(val);
    let i = k.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (v[p] <= v[i]) break;
      [k[p], k[i]] = [k[i], k[p]];
      [v[p], v[i]] = [v[i], v[p]];
      i = p;
    }
  }
  pop(): number {
    const { k, v } = this;
    const top = k[0];
    const lk = k.pop()!;
    const lv = v.pop()!;
    if (k.length) {
      k[0] = lk;
      v[0] = lv;
      let i = 0;
      for (;;) {
        const [a, b] = [i * 2 + 1, i * 2 + 2];
        let m = i;
        if (a < k.length && v[a] < v[m]) m = a;
        if (b < k.length && v[b] < v[m]) m = b;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]];
        [v[m], v[i]] = [v[i], v[m]];
        i = m;
      }
    }
    return top;
  }
  get size() {
    return this.k.length;
  }
}

/** From a cell to the nearest cell of `goal`, by the cheapest way: a list of cells, or null. */
const astar = (g: Grid, from: number, goal: (c: number) => boolean, cost: (c: number) => number, guess: (c: number) => number = () => 0): number[] | null => {
  const N = g.n * g.n;
  const best = new Float32Array(N).fill(Infinity);
  const prev = new Int32Array(N).fill(-1);
  const h = new Heap();
  best[from] = 0;
  h.push(from, 0);
  const steps = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  let seen = 0;
  while (h.size) {
    const c = h.pop();
    if (goal(c)) {
      const out = [c];
      for (let p = prev[c]; p >= 0; p = prev[p]) out.unshift(p);
      return out;
    }
    if (++seen > N * 2) break;
    const [i, j] = [c % g.n, Math.floor(c / g.n)];
    for (const [di, dj, l] of steps) {
      const [a, b] = [i + di, j + dj];
      if (a < 0 || b < 0 || a >= g.n || b >= g.n) continue;
      const d = b * g.n + a;
      const w = cost(d);
      if (!isFinite(w)) continue;
      const nb = best[c] + l * w;
      if (nb < best[d]) {
        best[d] = nb;
        prev[d] = c;
        h.push(d, nb + guess(d));
      }
    }
  }
  return null;
};
/** Cells to a smooth line of points on the hide, about a unit apart. */
const toLine = (g: Grid, cells: number[]): XZ[] => {
  const raw = cells.map((c) => g.xz(c % g.n, Math.floor(c / g.n)));
  const soft = raw.map((_, i) => {
    let [x, z, n] = [0, 0, 0];
    for (let k = Math.max(0, i - 3); k <= Math.min(raw.length - 1, i + 3); k++) {
      x += raw[k][0];
      z += raw[k][1];
      n++;
    }
    return [x / n, z / n] as XZ;
  });
  soft[0] = raw[0];
  soft[soft.length - 1] = raw[raw.length - 1];
  const out: XZ[] = [soft[0]];
  for (const p of soft) if (Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) >= 1) out.push(p);
  const last = soft[soft.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
};
/** Which way along a line at a point, and the nearest point's index. */
const along = (line: XZ[], i: number): XZ => {
  const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};

/** Gates: where a walk of `ways.ts` comes down on the hide. */
const gatesOf = (s: Skin): Gate[] => {
  const out: Gate[] = [];
  for (const w of WALKS)
    for (const p of [w.pts[0], w.pts[w.pts.length - 1]]) {
      const k = kOf(s, p[0], p[2]);
      if (k > 1.06 || Math.abs(p[1] - hideAt(s, p[0], p[2])) > 2.5) continue;
      // in from the rim, on the hide
      const q = Math.atan2(p[2] - s.z, p[0] - s.x) - s.face;
      const at = onSkin(s, q, Math.min(0.95, k));
      if (out.some((g) => Math.hypot(g.at[0] - at[0], g.at[2] - at[2]) < 5)) continue;
      out.push({ id: `${s.id} gate ${out.length + 1}`, skin: s.id, at, walk: w.id });
    }
  if (out.length < 2) {
    // A skin nobody walks onto yet still has its rim walk: lanes come in from the rim towards the nearest rocks.
    const base = out.length ? Math.atan2(out[0].at[2] - s.z, out[0].at[0] - s.x) - s.face : dice(s.seed + 0.71) * TAU;
    for (let i = out.length; i < 3; i++) {
      const at = onSkin(s, base + (i * TAU) / 3, 0.95);
      out.push({ id: `${s.id} gate ${i + 1}`, skin: s.id, at, walk: "the rim walk" });
    }
  }
  return out;
};

/**
 * How high one may build at a point over the hide before a rope, a bone or rock comes within reach, or the great tent's
 * cloth: worked out once for each square of 2 units, up its column by as far as the nearest rope or rock allows.
 */
const ROOM = new Map<string, number>();
const SQ = 2;
const roomAt = (s: Skin, x: number, z: number) => {
  const [i, j] = [Math.floor(x / SQ), Math.floor(z / SQ)];
  const key = `${s.id} ${i} ${j}`;
  let r = ROOM.get(key);
  if (r === undefined) {
    const [cx, cz] = [(i + 0.5) * SQ, (j + 0.5) * SQ];
    const y0 = hideAt(s, cx, cz);
    // the square's corners are 1.42 from its middle: keep that much more away
    const top = tentAt(TENT[s.id], cx, cz).y - y0 - 0.6;
    r = top;
    for (let h = 0.2; h < top; ) {
      const p: P3 = [cx, y0 + h, cz];
      const room = Math.min(toWire(p).off - 1.9, toRock(p, 14).off - 2);
      if (room < 0) {
        r = h - 0.6;
        break;
      }
      h += Math.max(0.6, room);
    }
    ROOM.set(key, r);
  }
  return r;
};
/** Is a box of this height clear of ropes, bones, rock and the great tent's cloth? */
const clearAbove = (s: Skin, x: number, z: number, face: number, w: number, d: number, _y: number, h: number) => {
  const [fx, fz] = [sin(face), cos(face)];
  for (const [u, v] of [[0, 0], [-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0, 0.5], [0, -0.5], [0.5, 0], [-0.5, 0]]) {
    const px = x + fz * u * w + fx * v * d;
    const pz = z - fx * u * w + fz * v * d;
    if (roomAt(s, px, pz) < h) return false;
  }
  return true;
};

const footY = (s: Skin, x: number, z: number, face: number, w: number, d: number) => {
  const [fx, fz] = [sin(face), cos(face)];
  let y = Infinity;
  for (const [u, v] of [[0, 0], [-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
    const px = x + fz * u * w + fx * v * d;
    const pz = z - fx * u * w + fz * v * d;
    y = Math.min(y, hideAt(s, px, pz), hideAt(s, px, pz, true));
  }
  return y;
};

type Box = { x: number; z: number; face: number; w: number; d: number };
/** Do two turned boxes overlap, seen from above, by more than `give` (separating axes)? */
export const boxesClash = (a: Box, b: Box, give = 0.02) => {
  const corners = (o: Box) => {
    const [fx, fz] = [sin(o.face), cos(o.face)];
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [o.x + fz * u * (o.w / 2) + fx * v * (o.d / 2), o.z - fx * u * (o.w / 2) + fz * v * (o.d / 2)]);
  };
  const [ca, cb] = [corners(a), corners(b)];
  for (const f of [a.face, a.face + Math.PI / 2, b.face, b.face + Math.PI / 2]) {
    const [x, z] = [sin(f), cos(f)];
    const pa = ca.map((p) => p[0] * x + p[1] * z);
    const pb = cb.map((p) => p[0] * x + p[1] * z);
    if (Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) <= give) return false;
  }
  return true;
};
/** What is kept free on a skin's grid (step 1): poles, stall homes and their doors, life's market or the middle square. */
function reserve(g: Grid, s: Skin, squares: TownSquare[]): { x: number; z: number; r: number } {
  const N = g.n;
  const L = g.l;
  const st = STYLE[s.use];
  const mark = (c: number, l: number, over: number[] = [FREE, RIM]) => over.includes(L[c]) && (L[c] = l);
  for (const p of TENT[s.id].poles) g.disc(p.foot[0], p.foot[2], POLE_ROOM, (c) => mark(c, POLE, [FREE, RIM]));
  for (const h of HOMES) {
    if (!h.id.startsWith(`stall:${s.id}/`)) continue;
    const r = h.wide / 2;
    const [fx, fz] = [sin(h.face), cos(h.face)];
    const [cx, cz] = [h.sill[0] - fx * (r + 0.8), h.sill[2] - fz * (r + 0.8)];
    g.disc(cx, cz, r + 0.5, (c) => mark(c, HOME, [FREE, RIM, POLE]));
    g.box(h.sill[0] + fx * 1.1, h.sill[2] + fz * 1.1, h.face, 2.4, 2.4, 0, (c) => void mark(c, APRON));
  }
  const ring = { x: s.x, z: s.z, r: 11.5 };
  if (isMarket(s)) {
    const len = MARKET_LANES(s);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const c = j * N + i;
        if (L[c] !== FREE && L[c] !== APRON) continue;
        const [x, z] = g.xz(i, j);
        const [dx, dz] = [x - s.x, z - s.z];
        let m = Math.hypot(dx, dz) <= ring.r;
        for (let k = 0; k < 4 && !m; k++) {
          const a = s.face + Math.PI / 4 + (k * Math.PI) / 2;
          const u = dx * cos(a) + dz * sin(a);
          const v = -dx * sin(a) + dz * cos(a);
          m = u >= 10 && u <= 12 + len + 1.5 && Math.abs(v) <= 3.7;
        }
        if (m) L[c] = MARKET;
      }
    squares.push({ skin: s.id, x: s.x, z: s.z, r: ring.r, what: "the market" });
    if (s.id === "vermeil") {
      // the juggler of Old Vermeil and those who watch (errands.ts JUGGLER)
      const [jx, jz] = [s.x + cos(s.face) * 17, s.z + sin(s.face) * 17];
      g.disc(jx, jz, 4.6, (c) => mark(c, SQUARE, [FREE, APRON]));
      squares.push({ skin: s.id, x: jx, z: jz, r: 4.6, what: "the juggler's ring" });
    }
  } else {
    const m = Math.min(s.a, s.b);
    const r = s.use === "children" ? m * 0.42 : s.use === "flyers" ? m * 0.4 : s.use === "law" || s.use === "theatre" ? Math.min(11, m * 0.3) : Math.min(8, m * 0.24);
    ring.r = r;
    g.disc(s.x, s.z, r, (c) => mark(c, SQUARE, [FREE, APRON]));
    squares.push({ skin: s.id, x: s.x, z: s.z, r, what: st.middle });
  }

  return ring;
}

export function makeTown(s: Skin): Town {
  let was = performance.now();
  const lap = (what: string) => {
    TOOK[what] = (TOOK[what] ?? 0) + performance.now() - was;
    was = performance.now();
  };
  const g = new Grid(s);
  const st = STYLE[s.use];
  const seed = s.seed * 7.31 + 3.7;
  const d = (n: number) => dice(seed + n * 1.618);
  const N = g.n;
  const L = g.l;
  const squares: TownSquare[] = [];
  const lanes: TownLane[] = [];
  const tents: TownTent[] = [];
  const props: TownProp[] = [];
  const works: Work[] = [];
  const toP3 = (p: XZ): P3 => [p[0], hideAt(s, p[0], p[1]), p[1]];
  const mark = (c: number, l: number, over: number[] = [FREE, RIM]) => over.includes(L[c]) && (L[c] = l);

  // 1. What is kept free.
  const ring = reserve(g, s, squares);
  // the market's goods on the ground, beside each group of stalls
  if (isMarket(s))
    marketGroups(s).forEach((m, n) => {
      const [x, z] = m.goods.at;
      if (g.at(x, z) !== MARKET) return;
      const w = 0.9 + dice(s.seed + n * 0.37) * 0.4;
      // (left out of the grid: the market is ground to walk on, and people step round a rug)
      props.push({ id: `${s.id} goods ${props.length + 1}`, skin: s.id, kind: "rug", x, z, y: footY(s, x, z, m.goods.face, w, 0.7), face: m.goods.face, w, d: 0.7, h: 0.3, colours: [STYLE[s.use].cloth[n % STYLE[s.use].cloth.length], STYLE[s.use].cloth[(n + 2) % STYLE[s.use].cloth.length]], soft: 1 - clamp(kOf(s, x, z)) });
    });

  lap("free");
  // 2. Lanes from every gate to the ring, each its own winding way; later lanes join earlier ones.
  const gates = gatesOf(s);
  const wob = (c: number) => {
    const [x, z] = g.xz(c % N, Math.floor(c / N));
    return 1.6 * (noise(x * 0.07 + seed, z * 0.07 - seed, 1.3) + 1) + 0.8 * (noise(x * 0.21, z * 0.21 + seed, 2.1) + 1);
  };
  const near = new Float32Array(N * N);
  for (let c = 0; c < N * N; c++) near[c] = wob(c);
  const shut = new Uint8Array(N * N);
  const costOf = (c: number) => {
    const l = L[c];
    if (l === OUT || l === POLE || l === HOME || shut[c]) return Infinity;
    if (l === LANE || l === MARKET || l === SQUARE) return 0.35;
    return 1 + near[c];
  };
  // keep the lanes off the poles and the homes by a little more than half a lane
  for (let c = 0; c < N * N; c++)
    if (L[c] === POLE || L[c] === HOME) {
      const [x, z] = g.xz(c % N, Math.floor(c / N));
      g.disc(x, z, LANE_WIDE / 2 + 0.6, (e) => (near[e] = Math.max(near[e], 6)));
      // a lane's middle keeps at least half the least width from them, so it is never narrower than that
      g.disc(x, z, LANE_LEAST / 2 + 0.15, (e) => (shut[e] = 1));
    }
  /**
   * A lane winds: its middle swings from side to side by more than half its width every few lengths, so that no straight
   * look runs far down it, wherever the ground beside it is free to swing into.
   */
  const jog = (line: XZ[], wide: number, n: number): XZ[] => {
    const amp = wide / 2 + 0.8;
    const wave = 9 + d(n) * 3;
    // where it runs on a way already made it keeps that way's line, and it calms down towards it and at its ends
    const on = line.map((p) => isWayAt(p[0], p[1]));
    const at: number[] = [];
    line.forEach((p, i) => at.push(i ? at[i - 1] + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0));
    const total = at[at.length - 1];
    return line.map((p, i) => {
      if (on[i]) return p;
      let calm = Math.min(at[i], total - at[i]);
      for (let k = 0; k < line.length; k++) if (on[k]) calm = Math.min(calm, Math.abs(at[k] - at[i]));
      const [ax, az] = along(line, i);
      const o = amp * sin((at[i] / wave) * TAU + d(n + 1) * TAU) * Math.min(1, calm / 5);
      const q: XZ = [p[0] - az * o, p[1] + ax * o];
      const [i0, j0] = g.ij(q[0], q[1]);
      const c = j0 * N + i0;
      return i0 >= 0 && j0 >= 0 && i0 < N && j0 < N && !shut[c] && costOf(c) < Infinity ? q : p;
    });
  };
  const isWayAt = (x: number, z: number) => {
    const l = g.at(x, z);
    return l === LANE || l === MARKET || l === SQUARE;
  };
  /** Only the new part of a way is cut: where it runs on one already made, that one stays as it is. */
  const carve = (line: XZ[], wide: number) => {
    const fresh = line.filter((p) => !isWayAt(p[0], p[1]));
    for (const p of fresh) g.disc(p[0], p[1], wide / 2, (c) => mark(c, LANE, [FREE, RIM, APRON]));
  };
  const goalRing = (c: number) => L[c] === MARKET || (L[c] === SQUARE && Math.hypot(...((p) => [p[0] - s.x, p[1] - s.z])(g.xz(c % N, Math.floor(c / N)))) <= ring.r + 0.6);
  for (const gt of gates) {
    const [i, j] = g.ij(gt.at[0], gt.at[2]);
    const from = j * N + i;
    if (L[from] === OUT) continue;
    // towards the ring as the crow flies, in cells: the lanes still wind by the noise, the search ends sooner
    const path = astar(g, from, goalRing, costOf, (c) => {
      const [x, z] = g.xz(c % N, Math.floor(c / N));
      return Math.max(0, Math.hypot(x - s.x, z - s.z) - ring.r) / C;
    });
    if (!path) continue;
    const line = jog(toLine(g, path), LANE_WIDE, lanes.length * 3.7);
    carve(line, LANE_WIDE);
    lanes.push({ id: `${s.id} lane ${lanes.length + 1}`, skin: s.id, pts: line.map(toP3), wide: LANE_WIDE, from: gt.id });
  }
  // Small squares between the lanes, each made for something, and a street to each from the nearest lane.
  const want = Math.max(1, Math.min(st.squares.length, Math.round((s.a * s.b) / 900)));
  const isWay = (c: number) => L[c] === LANE || L[c] === MARKET || L[c] === SQUARE;
  for (let n = 0, tries = 0; n < want && tries < 60; tries++) {
    const q = d(10 + tries) * TAU;
    const k = mix(0.42, 0.7, d(30 + tries));
    const [x, , z] = onSkin(s, q, k);
    const r = mix(3.6, 5.4, d(50 + tries));
    let ok = true;
    g.disc(x, z, r + 1, (c) => (ok &&= L[c] === FREE));
    if (!ok || squares.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 8)) continue;
    g.disc(x, z, r, (c) => mark(c, SQUARE));
    const what = st.squares[n % st.squares.length];
    squares.push({ skin: s.id, x, z, r, what });
    const [i, j] = g.ij(x, z);
    const path = astar(g, j * N + i, (c) => isWay(c) && Math.hypot(...((p) => [p[0] - x, p[1] - z])(g.xz(c % N, Math.floor(c / N)))) > r + 0.6, costOf);
    if (path) {
      const line = jog(toLine(g, path), STREET_WIDE, lanes.length * 3.7);
      carve(line, STREET_WIDE);
      lanes.push({ id: `${s.id} street ${lanes.length + 1}`, skin: s.id, pts: line.map(toP3), wide: STREET_WIDE, from: what });
    }
    n++;
  }
  // A street to every stall home's door.
  for (const h of HOMES) {
    if (!h.id.startsWith(`stall:${s.id}/`)) continue;
    const [fx, fz] = [sin(h.face), cos(h.face)];
    const [i, j] = g.ij(h.sill[0] + fx * 1.4, h.sill[2] + fz * 1.4);
    const from = j * N + i;
    if (isWay(from)) continue;
    const path = astar(g, from, (c) => isWay(c), costOf);
    if (!path) continue;
    const line = toLine(g, path);
    carve(line, STREET_WIDE);
    lanes.push({ id: `${s.id} street ${lanes.length + 1}`, skin: s.id, pts: line.map(toP3), wide: STREET_WIDE, from: h.id });
  }

  lap("lanes");
  // 3. Tents along the lanes and streets, then the blocks behind them.
  let made = 0;
  const colour = (n: number) => st.cloth[Math.floor(dice(n) * st.cloth.length) % st.cloth.length];
  // what stands, by squares of 8, for the exact test that no two shapes overlap where the cells can't tell
  const placed = new Map<string, Box[]>();
  const keyOf = (x: number, z: number) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
  const clash = (b: Box) => {
    const [i, j] = [Math.floor(b.x / 8), Math.floor(b.z / 8)];
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const o of placed.get(`${i + a},${j + c}`) ?? []) if (boxesClash(b, o, -0.04)) return true;
    return false;
  };
  const place = (b: Box) => {
    const k = keyOf(b.x, b.z);
    placed.set(k, [...(placed.get(k) ?? []), b]);
  };
  const tryTent = (x: number, z: number, face: number, n: number, kind: TentKind, trade: Trade, setBack = 0, scale = 1): TownTent | null => {
    const [w0, d0, h0] = SIZE[kind];
    const k = (i: number) => mix(0.82, 1.18, d(n * 3.3 + i)) * (i < 3 ? scale : 1);
    const [w, dd, h] = [w0 * k(1), d0 * k(2), h0 * k(3)];
    // the box's middle is behind its front
    const [fx, fz] = [sin(face), cos(face)];
    const [cx, cz] = [x - fx * (dd / 2 + setBack), z - fz * (dd / 2 + setBack)];
    // the tent on free hide; round it an alley to the next tent or yard thing, but it may stand right at a lane's edge
    // (round it too, by more than half a cell's diagonal, so that no two shapes overlap where the cells don't show it)
    const ok = g.box(cx, cz, face, w, dd, 0, (c) => L[c] === FREE) && g.box(cx, cz, face, w, dd, 0.26, (c) => L[c] === FREE || L[c] === LANE || L[c] === APRON || L[c] === SQUARE || L[c] === MARKET) && g.box(cx, cz, face, w, dd, 0.4, (c) => !BUILT.has(L[c]));
    if (!ok || kOf(s, cx, cz) > BUILT_TO - 0.02 || clash({ x: cx, z: cz, face, w, d: dd })) return null;
    const y = footY(s, cx, cz, face, w, dd);
    if (!clearAbove(s, cx, cz, face, w, dd, y, h)) return null;
    place({ x: cx, z: cz, face, w, d: dd });
    g.box(cx, cz, face, w, dd, 0, (c) => void (L[c] = TENTED));
    // the ground before its door is kept free: nothing is built or set down there
    g.box(cx + fx * (dd / 2 + 0.5), cz + fz * (dd / 2 + 0.5), face, 1.0, 1.0, 0, (c) => void (L[c] === FREE && (L[c] = APRON)));
    const door: P3 = [cx + fx * (dd / 2 + 0.6), 0, cz + fz * (dd / 2 + 0.6)];
    door[1] = hideAt(s, door[0], door[2]);
    const a = colour(n * 2.1 + 0.3);
    let b = colour(n * 2.1 + 1.7);
    if (b === a) b = st.cloth[(st.cloth.indexOf(a) + 1) % st.cloth.length];
    const t: TownTent = { id: `${s.id} tent ${++made}`, skin: s.id, kind, trade, x: cx, z: cz, y, face, w, d: dd, h, colours: [a, b], door, soft: 1 - clamp(kOf(s, cx, cz)) };
    tents.push(t);
    return t;
  };
  const yard = (t: TownTent, n: number) => {
    const what = TRADES[t.trade];
    const [fx, fz] = [sin(t.face), cos(t.face)];
    // beside the door, on the side that is free, half a step out
    for (const side of d(n + 0.5) < 0.5 ? [1, -1] : [-1, 1]) {
      if (!what.yard) break;
      const [pw, pd, ph] = propSize(what.yard);
      const off = t.w / 2 - pw / 2;
      const [px, pz] = [t.x + fz * side * off + fx * (t.d / 2 + pd / 2 + 0.25), t.z - fx * side * off + fz * (t.d / 2 + pd / 2 + 0.25)];
      if (putProp(what.yard, px, pz, t.face, n, pw, pd, ph)) {
        works.push({ skin: s.id, at: [px + fx * (pd / 2 + 0.5), hideAt(s, px, pz), pz + fz * (pd / 2 + 0.5)], face: t.face + Math.PI, what: what.work, tent: t.id });
        // and goods set out on a rug on the door's other side, so the yard is no strip of bare hide
        const rw = Math.max(0.6, t.w / 2 - 0.55);
        const [qx, qz] = [t.x - fz * side * (t.w / 2 - rw / 2) + fx * (t.d / 2 + pd / 2 + 0.25), t.z + fx * side * (t.w / 2 - rw / 2) + fz * (t.d / 2 + pd / 2 + 0.25)];
        putProp("rug", qx, qz, t.face, n + 0.5, rw, Math.min(pd, 1.2), 0.3);
        return;
      }
    }
    works.push({ skin: s.id, at: t.door, face: t.face, what: what.work, tent: t.id });
  };
  const putProp = (kind: PropKind, x: number, z: number, face: number, n: number, w = propSize(kind)[0], dd = propSize(kind)[1], h = propSize(kind)[2], over = [FREE]): TownProp | null => {
    if (kOf(s, x, z) > (over.includes(RIM) ? 0.965 : BUILT_TO + 0.02)) return null;
    // (the exact test below keeps it off its neighbours; the cells only see to the rest)
    if (!g.box(x, z, face, w, dd, 0, (c) => over.includes(L[c])) || !g.box(x, z, face, w, dd, 0.1, (c) => !BUILT.has(L[c]))) return null;
    if (clash({ x, z, face, w, d: dd })) return null;
    const y = footY(s, x, z, face, w, dd);
    if (TALL[kind] && !clearAbove(s, x, z, face, w, dd, y, h)) return null;
    place({ x, z, face, w, d: dd });
    g.box(x, z, face, w, dd, 0, (c) => void (L[c] = TALL[kind] ? TALLED : LOW));
    const p: TownProp = { id: `${s.id} ${kind} ${props.length + 1}`, skin: s.id, kind, x, z, y, face, w, d: dd, h, colours: [colour(n * 1.9 + 0.2), colour(n * 1.9 + 0.9)], soft: 1 - clamp(kOf(s, x, z)) };
    props.push(p);
    return p;
  };
  // the squares' own things first
  squares.forEach((q, n) => {
    const at = (a: number, r: number): XZ => [q.x + cos(a) * r, q.z + sin(a) * r];
    const o = d(n + 70) * TAU;
    const put = (kind: PropKind, a: number, r: number, what: string, face = a + Math.PI) => {
      const [x, z] = at(a, r);
      if (putProp(kind, x, z, face, n * 5 + a, undefined, undefined, undefined, [SQUARE, FREE]))
        works.push({ skin: s.id, at: [x + cos(a) * 1.4, hideAt(s, x, z), z + sin(a) * 1.4], face: face + Math.PI, what });
    };
    if (q.what === "well") {
      put("well", o, 0, "draws water from the skins at the well");
      put("lamp", o + 1, q.r - 0.6, "lights the lamp over the well");
    } else if (q.what === "stage" || q.what === "the stage" || q.what === "the court") {
      const [sx, sz] = at(o, q.r * 0.45);
      if (putProp("stage", sx, sz, o + Math.PI, n, undefined, undefined, undefined, [SQUARE, FREE]))
        works.push({ skin: s.id, at: toP3(at(o, q.r * 0.45 - 2.8)), face: o + Math.PI, what: q.what === "the court" ? "sits in judgement on the bench" : "plays on the stage" });
    } else if (q.what === "smithy") {
      put("forge", o, q.r * 0.4, "beats iron at the forge");
      put("forge", o + 2.4, q.r * 0.4, "works the bellows of the forge");
      put("stack", o + 4.2, q.r * 0.55, "carries in charcoal and iron");
    } else if (q.what === "dye yard") {
      for (let i = 0; i < 3; i++) put("dyeframe", o + i * 2.1, q.r * 0.45, "hangs dyed lengths on the frame");
    } else if (q.what === "pens") {
      put("pen", o, q.r * 0.3, "feeds the kettle-drakes in the pen");
      put("stack", o + 3, q.r * 0.6, "forks straw for the pens");
    } else if (q.what === "school") {
      put("school", o, 0, "teaches knots and drum-talk under the awning", o + Math.PI);
    } else if (q.what === "kitchen court") {
      for (let i = 0; i < 3; i++) put("kettles", o + i * 2.1, q.r * 0.5, "stirs the kettles of the court");
      put("rug", o + 1, 0, "sits on the rug to eat");
    } else if (q.what === "hatchery" || q.what === "the hatchery yard") {
      for (let i = 0; i < 3; i++) put("nests", o + i * 2.1, q.r * 0.5, "turns the eggs in the warm nests");
      put("lamp", o + 1, q.r - 0.6, "keeps the lamp of the nests lit");
    } else if (q.what === "perches" || q.what === "the landing ground") {
      for (let i = 0; i < 6; i++) put("perch", o + i * 1.05, q.r * 0.82, "waits at a perch with breakfast for a dragon that ignores them");
    } else if (q.what === "the bouncing ground") {
      for (let i = 0; i < 4; i++) put("rug", o + i * 1.57, q.r * 0.86, "watches the children bounce");
    }
  });
  // frontage: both sides of every lane and street, doors to it
  lanes.forEach((ln, li) => {
    const line = ln.pts.map((p): XZ => [p[0], p[2]]);
    for (const side of [1, -1]) {
      let i = 1;
      while (i < line.length - 1) {
        const [ax, az] = along(line, i);
        // the normal on this side; the tent looks back at the lane
        const [nx, nz] = [-az * side, ax * side];
        const n = li * 977 + i * 13 + (side > 0 ? 0 : 500);
        const kind = weighted(st.kinds, seed + n * 0.37);
        const trade = weighted(st.trades, seed + n * 0.53);
        const yd = TRADES[trade].yard;
        const back = yd ? propSize(yd)[1] + 0.5 : 0.25;
        const off = ln.wide / 2 + 0.05;
        const [x, z] = [line[i][0] + nx * off, line[i][1] + nz * off];
        const t = tryTent(x, z, Math.atan2(-nx, -nz), n, kind, trade, back);
        if (t) {
          if (TRADES[trade].yard) yard(t, n);
          // on to where the next tent's corner meets this one's, with an alley of half a unit now and then
          const want = t.w + (d(n) < 0.3 ? 0.6 : 0.3);
          let gone = 0;
          const i0 = i;
          while (i < line.length - 1 && gone < want) (gone += Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1])), i++;
          if (i === i0) i++;
        } else i += 1;
      }
    }
  });
  // the blocks behind: anywhere free, doors to the nearest way
  const dist = new Float32Array(N * N).fill(Infinity);
  const toWay = new Int32Array(N * N).fill(-1);
  const flood = () => {
    dist.fill(Infinity);
    const q: number[] = [];
    for (let c = 0; c < N * N; c++) if (isWay(c) || L[c] === APRON) (dist[c] = 0), (toWay[c] = c), q.push(c);
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      const [i, j] = [c % N, Math.floor(c / N)];
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const e = b * N + a;
        if (dist[e] !== Infinity || !(L[e] === FREE || L[e] === RIM)) continue;
        dist[e] = dist[c] + 1;
        toWay[e] = toWay[c];
        q.push(e);
      }
    }
  };
  lap("frontage");
  flood();
  // Every free cell in turn (in an order of its own for each skin), as the front of a tent looking at the nearest way:
  // the outline the skin likes best there, else a smaller one, packed with alleys of half a unit or more between.
  const order: number[] = [];
  for (let c = 0; c < N * N; c++) if (L[c] === FREE && g.k[c] < BUILT_TO) order.push(c);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(dice(seed + i * 0.731) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const small: TentKind[] = ["peak", "dome", "vault", "ridge"];
  const roomy = (c: number) => {
    const [i, j] = [c % N, Math.floor(c / N)];
    if (i < 1 || j < 1 || i >= N - 1 || j >= N - 1) return false;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (L[(j + b) * N + i + a] !== FREE) return false;
    return true;
  };
  order.forEach((c, m) => {
    if (L[c] !== FREE || dist[c] === Infinity || !roomy(c)) return;
    const [x, z] = g.xz(c % N, Math.floor(c / N));
    const w = toWay[c];
    const [wx, wz] = g.xz(w % N, Math.floor(w / N));
    const face = Math.atan2(wx - x, wz - z);
    const n = 3000 + m;
    const trade = weighted(st.trades, seed + n * 0.53);
    for (const kind of [weighted(st.kinds, seed + n * 0.37), ...small.filter((k) => st.kinds.some(([q]) => q === k))]) {
      const t = tryTent(x, z, face, n, kind, trade, 0, small.includes(kind) && kind !== st.kinds[0][0] ? 0.8 : 1);
      if (t) {
        if (TRADES[trade].yard) yard(t, n);
        break;
      }
    }
    if (m % 3000 === 2999) flood();
  });
  lap("blocks");
  // What is left between them, where a hole is wider than an alley: stacks of goods, water skins, kettles, sleeping
  // nets, pens, rugs, each skin by what it is for.
  const fill: [PropKind, number][] = s.use === "food" ? [["kettles", 4], ["stack", 1], ["well", 1], ["rug", 2], ["pen", 1]]
    : s.use === "healing" ? [["nets", 2], ["nests", 1], ["well", 2], ["stack", 1]]
    : s.use === "rest" ? [["nets", 2], ["stack", 2], ["well", 2], ["kettles", 1], ["pen", 1]]
    : s.use === "work" ? [["stack", 2], ["dyeframe", 2], ["forge", 1], ["rug", 1]]
    : s.use === "theatre" ? [["dyeframe", 2], ["rug", 2], ["kettles", 1], ["stack", 1], ["wash", 1]]
    : s.use === "law" ? [["rug", 2], ["stack", 1], ["well", 1]]
    : s.use === "flyers" ? [["perch", 3], ["stack", 2], ["pen", 1], ["well", 1]]
    : s.use === "children" ? [["rug", 3], ["nets", 2], ["well", 1]]
    : [["stack", 2], ["well", 1], ["kettles", 1], ["pen", 1], ["rug", 2], ["dyeframe", 1]];
  const hole = (x: number, z: number) => {
    let ok = true;
    g.disc(x, z, 0.95, (c) => (ok &&= L[c] === FREE));
    return ok;
  };
  order.forEach((c, m) => {
    if (L[c] !== FREE) return;
    const [x, z] = g.xz(c % N, Math.floor(c / N));
    if (!hole(x, z)) return;
    const kind = weighted(fill, seed + m * 0.29 + 0.5);
    putProp(kind, x, z, d(m + 0.77) * TAU, 7000 + m) ?? putProp(weighted(fill, seed + m * 0.41), x, z, d(m + 0.13) * TAU, 7500 + m);
  });

  // The rim (review, 28 Dec: "bare for 40 m"): along the laced edge, outside the Tuners' walk, what a town keeps at its
  // edge: drying racks, bales and baskets, nets, a pen, water skins, now and then a small tent; with gaps between.
  const edge: [PropKind, number][] = s.use === "food" ? [["stack", 3], ["kettles", 1], ["pen", 2], ["well", 1]]
    : s.use === "work" || s.use === "trade" ? [["dyeframe", 3], ["stack", 3], ["nets", 1], ["pen", 1]]
    : s.use === "flyers" ? [["perch", 3], ["stack", 2], ["pen", 1]]
    : [["stack", 2], ["nets", 2], ["dyeframe", 1], ["pen", 1], ["well", 1]];
  for (let q = d(900) * TAU, n = 0; q < d(900) * TAU + TAU; n++) {
    // against the lacing, so that the walk inside them stays three bodies and more wide
    const rr = rimOf(s, q);
    const k = 0.966 - 0.55 / rr;
    if ((k - 0.5 / rr - BUILT_TO) * rr < LANE_LEAST + 0.2) {
      q += 6 / rr;
      continue;
    }
    const [x, , z] = onSkin(s, q, k);
    const face = Math.atan2(s.x - x, s.z - z);
    // never at a gate: that ground is the way in
    const kind = d(920 + n) < 0.12 || gates.some((gt) => Math.hypot(gt.at[0] - x, gt.at[2] - z) < 5) ? null : weighted(edge, seed + n * 0.61);
    const put = kind && putProp(kind, x, z, face + (d(930 + n) - 0.5) * 0.6, 8000 + n, undefined, undefined, undefined, [RIM]);
    // on to the next, a body or three of gap between
    const step = ((put ? Math.max(put.w, put.d) : 1) + 1.2 + d(940 + n) * 2.5) / Math.max(4, rimOf(s, q) * k);
    q += step;
  }
  lap("fill");
  // 4. The eye: wherever one would look over more than twelve bodies of empty hide, something goes in the way.
  for (let round = 0; round < 10; round++) {
    const misses = viewMisses({ skin: s, grid: g } as Town, 3, 32);
    if (!misses.length) break;
    let fixed = 0;
    const used = new Set<number>();
    for (const m of misses) {
      const key = Math.floor(m.at[0] / 6) * 1000 + Math.floor(m.at[1] / 6);
      if (used.has(key)) continue;
      used.add(key);
      // a stack of goods, a water skin, kettles or a dye frame off the lanes; the lanes themselves wind (`jog`)
      for (const f of [0.62, 0.45, 0.8, 0.3, 0.95]) {
      const [x, z] = [m.from[0] + sin(m.dir) * OPEN_MOST * f, m.from[1] + cos(m.dir) * OPEN_MOST * f];
      const n = 9000 + round * 97 + fixed;
      let done = false;
      for (const [ox, oz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1.5, 1.5], [-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5]]) {
        const [px, pz] = [x + ox, z + oz];
        // a low thing (a rug, a pen, nets) there gives way to a higher one
        if (g.at(px, pz) === LOW) {
          const i = props.findIndex((o) => {
            const [fx, fz] = [sin(o.face), cos(o.face)];
            const [dx, dz] = [px - o.x, pz - o.z];
            return !TALL[o.kind] && Math.abs(dx * fx + dz * fz) <= o.d / 2 + 0.3 && Math.abs(dx * fz - dz * fx) <= o.w / 2 + 0.3;
          });
          if (i >= 0) {
            const o = props[i];
            g.box(o.x, o.z, o.face, o.w, o.d, 0, (c) => void (L[c] === LOW && (L[c] = FREE)));
            props.splice(i, 1);
            if (putProp(weighted([["stack", 4], ["well", 1], ["kettles", 1], ["dyeframe", 1]], n), px, pz, m.dir + Math.PI / 2, n)) {
              done = true;
              break;
            }
            // it stays where it was
            props.splice(i, 0, o);
            g.box(o.x, o.z, o.face, o.w, o.d, 0, (c) => void (L[c] === FREE && (L[c] = LOW)));
          }
        }
        if (g.at(px, pz) === FREE && putProp(weighted([["stack", 4], ["well", 1], ["kettles", 1], ["dyeframe", 1]], n), px, pz, m.dir + Math.PI / 2, n)) {
          done = true;
          break;
        }
      }
      // else a small pile of baskets, where there is room for little more
      if (!done)
        for (const [ox, oz] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7], [1.2, 1.2], [-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2]])
          if (g.at(x + ox, z + oz) === FREE && putProp("stack", x + ox, z + oz, m.dir, n + 0.5, 0.75, 0.65, 1.0)) {
            done = true;
            break;
          }
      // else, where nothing high may stand (under a low rope, by rock), goods laid out on a rug: no longer bare hide
      if (!done)
        for (const [ox, oz] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]])
          if (g.at(x + ox, z + oz) === FREE && putProp("rug", x + ox, z + oz, m.dir, n + 0.7, 1.2, 0.9, 0.3)) {
            done = true;
            break;
          }
      if (done) {
        fixed++;
        break;
      }
      }
    }
    if (!fixed) break;
  }
  lap("eye");
  // lamps along the lanes, one every so often at an edge
  lanes.forEach((ln, li) => {
    for (let i = 4; i < ln.pts.length - 2; i += 9) {
      const line = ln.pts.map((p): XZ => [p[0], p[2]]);
      const [ax, az] = along(line, i);
      const side = (i + li) % 2 ? 1 : -1;
      const [x, z] = [line[i][0] - az * side * (ln.wide / 2 + 0.4), line[i][1] + ax * side * (ln.wide / 2 + 0.4)];
      putProp("lamp", x, z, 0, li * 31 + i);
    }
  });
  // every place of work on open ground: moved to the nearest that is, or left out
  for (let i = works.length - 1; i >= 0; i--) {
    const w = works[i];
    if (WALK.has(g.at(w.at[0], w.at[2]))) continue;
    let best: XZ | null = null;
    for (let r = 0.5; r <= 2.5 && !best; r += 0.5)
      for (let a = 0; a < 16 && !best; a++) {
        const [x, z] = [w.at[0] + sin((a / 16) * TAU) * r, w.at[2] + cos((a / 16) * TAU) * r];
        if (WALK.has(g.at(x, z)) && g.at(x, z) !== RIM) best = [x, z];
      }
    if (best) w.at = [best[0], hideAt(s, best[0], best[1]), best[1]];
    else works.splice(i, 1);
  }
  const town: Town = { skin: s, gates, lanes, squares, tents, props, works, ring, grid: g };
  // Where a lane still comes out narrower than three bodies (two lanes meeting at a slant, a bend by a pole), whatever
  // stands in its way is taken away again.
  for (const gt of shutGates(town)) {
    const ln = lanes.find((l) => l.from === gt.id);
    if (!ln) continue;
    const room = LANE_LEAST / 2 + 0.35;
    const inWay = (o: { x: number; z: number; w: number; d: number }) => ln.pts.some((p) => Math.hypot(p[0] - o.x, p[2] - o.z) < Math.hypot(o.w, o.d) / 2 + room);
    for (const list of [tents, props] as (TownTent | TownProp)[][])
      for (let i = list.length - 1; i >= 0; i--) {
        const o = list[i];
        if (!inWay(o)) continue;
        g.box(o.x, o.z, o.face, o.w, o.d, 0, (c) => void ((L[c] === TENTED || L[c] === TALLED || L[c] === LOW) && (L[c] = FREE)));
        list.splice(i, 1);
        for (let j = works.length - 1; j >= 0; j--) if (works[j].tent === o.id) works.splice(j, 1);
      }
  }
  // Every door opens onto ground that leads to a lane (life, 28 Dec: one door in seven on Old Vermeil was closed in by
  // its own yard's things): where it doesn't, the yard things in the way are taken away again.
  const reached = new Uint8Array(N * N);
  const spread = (from: number[]) => {
    for (let h = 0; h < from.length; h++) {
      const c = from[h];
      const [i, j] = [c % N, Math.floor(c / N)];
      for (const [a2, b2] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        if (a2 < 0 || b2 < 0 || a2 >= N || b2 >= N) continue;
        const e = b2 * N + a2;
        if (reached[e] || !WALK.has(L[e])) continue;
        reached[e] = 1;
        from.push(e);
      }
    }
  };
  const ways: number[] = [];
  for (let c = 0; c < N * N; c++) if (L[c] === LANE || L[c] === SQUARE || L[c] === MARKET || L[c] === RIM) (reached[c] = 1), ways.push(c);
  spread(ways);
  const propAt = (c: number) => {
    const [x, z] = g.xz(c % N, Math.floor(c / N));
    return props.findIndex((o) => {
      const [fx, fz] = [sin(o.face), cos(o.face)];
      const [dx, dz] = [x - o.x, z - o.z];
      // the cell is the thing's when its middle lies in the thing's box (as Grid.box marks it)
      return Math.abs(dx * fx + dz * fz) <= o.d / 2 + 0.01 && Math.abs(dx * fz - dz * fx) <= o.w / 2 + 0.01;
    });
  };
  const shutIn = new Set<string>();
  for (const t of tents) {
    const [i, j] = g.ij(t.door[0], t.door[2]);
    const c = j * N + i;
    if (i < 0 || j < 0 || i >= N || j >= N || reached[c]) continue;
    const path = astar(g, c, (e) => reached[e] === 1, (e) => (WALK.has(L[e]) ? 1 : L[e] === LOW ? 6 : L[e] === TALLED ? 14 : Infinity));
    if (!path) {
      // shut in by other tents all round: no door anybody could use, so it is a store, and life is not given its door
      shutIn.add(t.id);
      continue;
    }
    for (const e of path) {
      while (L[e] === LOW || L[e] === TALLED) {
        const k = propAt(e);
        if (k < 0) break;
        const o = props[k];
        g.box(o.x, o.z, o.face, o.w, o.d, 0, (q) => void ((L[q] === LOW || L[q] === TALLED) && (L[q] = FREE)));
        props.splice(k, 1);
      }
    }
    // does it reach now? flood from the door over open ground until it meets ground that does
    const pocket = [c];
    const inPocket = new Set([c]);
    let out = false;
    for (let h = 0; h < pocket.length && !out && WALK.has(L[c]); h++) {
      const [pi, pj] = [pocket[h] % N, Math.floor(pocket[h] / N)];
      for (const [a2, b2] of [[pi + 1, pj], [pi - 1, pj], [pi, pj + 1], [pi, pj - 1]]) {
        if (a2 < 0 || b2 < 0 || a2 >= N || b2 >= N) continue;
        const e = b2 * N + a2;
        if (reached[e]) out = true;
        if (inPocket.has(e) || !WALK.has(L[e])) continue;
        inPocket.add(e);
        pocket.push(e);
      }
    }
    if (out) {
      for (const e of pocket) reached[e] = 1;
      spread(pocket);
    } else shutIn.add(t.id);
  }
  for (const t of tents) if (shutIn.has(t.id)) t.store = true;
  return town;
}

/** Where a line of washing can hang across a lane through a point: from the free ground on one side to the other. */
export const lineAcross = (g: Grid, x: number, z: number, dir: number): [XZ, XZ] | null => {
  const [nx, nz] = [cos(dir), -sin(dir)];
  const end = (sgn: number): XZ | null => {
    for (let t = 0.5; t < 4.5; t += 0.5) {
      const [px, pz] = [x + nx * t * sgn, z + nz * t * sgn];
      const l = g.at(px, pz);
      if (l === TENTED || l === TALLED || l === HOME) return [px - nx * 0.4 * sgn, pz - nz * 0.4 * sgn];
      if (l === OUT || l === POLE) return null;
    }
    return null;
  };
  const [a, b] = [end(1), end(-1)];
  return a && b ? [a, b] : null;
};

/** How wide a look is (two metres): a gap narrower than this between tents shows no hide worth the name. */
export const LOOK = 1;
/**
 * From eye height, every `every` cells on the open ground of the middle two thirds (not on a square or the market), in
 * `dirs` directions: where one looks over more than OPEN_MOST of empty hide before something taller than the eye. Each
 * miss gives a point about two thirds along the empty run and the way one looked.
 */
export function viewMisses(t: Pick<Town, "skin" | "grid">, every = 3, dirs = 32): { from: XZ; at: XZ; dir: number; run: number }[] {
  const { grid: g } = t;
  const N = g.n;
  const out: { from: XZ; at: XZ; dir: number; run: number }[] = [];
  const inMiddle = new Uint8Array(N * N);
  for (let c = 0; c < N * N; c++) inMiddle[c] = g.k[c] <= MIDDLE ? 1 : 0;
  for (let j = 0; j < N; j += every)
    for (let i = 0; i < N; i += every) {
      const c = j * N + i;
      const l = g.l[c];
      if (!inMiddle[c] || !(l === FREE || l === LANE || l === APRON)) continue;
      const [x, z] = g.xz(i, j);
      for (let k = 0; k < dirs; k++) {
        const a = (k / dirs) * TAU;
        const [dx, dz] = [sin(a), cos(a)];
        let run = 0;
        let at: XZ | null = null;
        for (let r = C; r < 40; r += C) {
          const [px, pz] = [x + dx * r, z + dz * r];
          const [pi, pj] = g.ij(px, pz);
          if (pi < 0 || pj < 0 || pi >= N || pj >= N) break;
          const e = pj * N + pi;
          if (!inMiddle[e]) break;
          const m = g.l[e];
          if (m === TENTED || m === TALLED || m === HOME || m === ROCKY || g.sight[e]) break;
          // a look is a unit wide (two metres): a slit between two tents is no view over the hide
          let shut = false;
          for (const side of [-LOOK / 2, LOOK / 2]) {
            const [si, sj] = g.ij(px + dz * side, pz - dx * side);
            const q = si < 0 || sj < 0 || si >= N || sj >= N ? OUT : g.l[sj * N + si];
            if (q === TENTED || q === TALLED || q === HOME || q === ROCKY) shut = true;
          }
          if (shut) break;
          // empty hide is hide nobody built on or made a way of: lanes, streets and squares are the town's own ground
          if (m === FREE) run += C;
          if (!at && run > OPEN_MOST * 0.62) at = [px, pz];
          if (run > OPEN_MOST) break;
        }
        if (run > OPEN_MOST && at) out.push({ from: [x, z], at, dir: a, run });
      }
    }
  return out;
}

/** Is the way from each gate to the ring open, at least LANE_LEAST wide? The gates it can't reach. */
export function shutGates(t: Town): Gate[] {
  const g = t.grid;
  const N = g.n;
  // cells whose disc of half the least width is all walkable: a cell's middle within half the width less half a cell
  const r = (LANE_LEAST / 2 - C / 2) / C;
  const R = Math.ceil(r);
  const open = new Uint8Array(N * N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      let ok = true;
      for (let b = -R; b <= R && ok; b++)
        for (let a = -R; a <= R && ok; a++) {
          if (a * a + b * b > r * r) continue;
          const [x, y] = [i + a, j + b];
          if (x < 0 || y < 0 || x >= N || y >= N) ok = false;
          else ok = walkableLabel(g.l[y * N + x]);
        }
      open[j * N + i] = ok ? 1 : 0;
    }
  const goal = (c: number) => {
    const [x, z] = g.xz(c % N, Math.floor(c / N));
    return Math.hypot(x - t.ring.x, z - t.ring.z) <= t.ring.r + 0.6;
  };
  return t.gates.filter((gt) => {
    // from the lane's first open cell near the gate
    const [gi, gj] = g.ij(gt.at[0], gt.at[2]);
    const start: number[] = [];
    for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) if (gi + a >= 0 && gj + b >= 0 && gi + a < N && gj + b < N && open[(gj + b) * N + gi + a]) start.push((gj + b) * N + gi + a);
    const seen = new Uint8Array(N * N);
    const q = [...start];
    for (const c of q) seen[c] = 1;
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      if (goal(c)) return false;
      const [i, j] = [c % N, Math.floor(c / N)];
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const e = b * N + a;
        if (seen[e] || !open[e]) continue;
        seen[e] = 1;
        q.push(e);
      }
    }
    return true;
  });
}

// ── baked ────────────────────────────────────────────────────────────
/**
 * The towns take some ten seconds to lay out, so they are baked to `baked-towns.json` (dev/zionnel-tentbake.ts) and
 * read from there while the file was made from the same rocks, walks, stall homes and layout (`townsKey`); otherwise
 * they are laid out afresh. tests/zionnel-tents.test.ts lays them out afresh and fails when the file says otherwise.
 * `globalThis.ZION_NO_TOWN_BAKE = true` (or the plan's ZION_NO_BAKE) before the first import ignores the file.
 */
/** Raise when the layout's rules change, so that an old bake is not read. */
const LAYOUT = 10;
export const townsKey = () => {
  let h = 2166136261;
  const mixIn = (t: string) => {
    for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619) >>> 0;
  };
  mixIn(rocksKey(ROCKS));
  for (const w of WALKS) mixIn(`${w.id}:${w.pts[0].map((v) => v.toFixed(2))}:${w.pts[w.pts.length - 1].map((v) => v.toFixed(2))}`);
  for (const x of HOMES) if (x.id.startsWith("stall:")) mixIn(`${x.id}:${x.sill.map((v) => v.toFixed(2))}:${x.wide.toFixed(2)}:${x.face.toFixed(3)}`);
  return `${LAYOUT}:${h.toString(16)}`;
};
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r3s = (p: readonly number[]) => p.map(r3);
type BakedTown = {
  skin: string;
  ring: [number, number, number];
  gates: [P3, string][];
  lanes: [number[], number, string][];
  squares: [number, number, number, string][];
  tents: (string | number)[][];
  props: (string | number)[][];
  works: [P3, number, string, string | null][];
};
/** A town as numbers for the file: rounded to a thousandth. */
export const bakeTown = (t: Town): BakedTown => ({
  skin: t.skin.id,
  ring: [r3(t.ring.x), r3(t.ring.z), r3(t.ring.r)],
  gates: t.gates.map((g) => [r3s(g.at) as P3, g.walk]),
  lanes: t.lanes.map((l) => [l.pts.flatMap(r3s), l.wide, l.from]),
  squares: t.squares.map((q) => [r3(q.x), r3(q.z), r3(q.r), q.what]),
  tents: t.tents.map((x) => [x.kind, x.trade, ...r3s([x.x, x.z, x.y, x.face, x.w, x.d, x.h, x.soft]), x.colours[0], x.colours[1], ...r3s(x.door), x.store ? 1 : 0]),
  props: t.props.map((x) => [x.kind, ...r3s([x.x, x.z, x.y, x.face, x.w, x.d, x.h, x.soft]), x.colours[0], x.colours[1]]),
  works: t.works.map((w) => [r3s(w.at) as P3, r3(w.face), w.what, w.tent ?? null]),
});
const unbake = (b: BakedTown): Town => {
  const s = SKINS.find((k) => k.id === b.skin)!;
  const town = {
    skin: s,
    ring: { x: b.ring[0], z: b.ring[1], r: b.ring[2] },
    gates: b.gates.map(([at, walk], i) => ({ id: `${s.id} gate ${i + 1}`, skin: s.id, at, walk })),
    lanes: b.lanes.map(([f, wide, from], i) => ({ id: `${s.id} ${wide === LANE_WIDE ? "lane" : "street"} ${i + 1}`, skin: s.id, pts: Array.from({ length: f.length / 3 }, (_, k) => [f[k * 3], f[k * 3 + 1], f[k * 3 + 2]] as P3), wide, from })),
    squares: b.squares.map(([x, z, r, what]) => ({ skin: s.id, x, z, r, what })),
    tents: b.tents.map((a, i) => {
      const [kind, trade, x, z, y, face, w, d, h, soft, c0, c1, dx, dy, dz, store] = a as [TentKind, Trade, ...number[], string, string, number, number, number, number];
      return { id: `${s.id} tent ${i + 1}`, skin: s.id, kind, trade, x, z, y, face, w, d, h, soft, colours: [c0, c1], door: [dx, dy, dz], ...(store ? { store: true } : {}) } as TownTent;
    }),
    props: b.props.map((a, i) => {
      const [kind, x, z, y, face, w, d, h, soft, c0, c1] = a as [PropKind, number, number, number, number, number, number, number, number, string, string];
      return { id: `${s.id} ${kind} ${i + 1}`, skin: s.id, kind, x, z, y, face, w, d, h, soft, colours: [c0, c1] } as TownProp;
    }),
    works: b.works.map(([at, face, what, tent]) => ({ skin: s.id, at, face, what, ...(tent ? { tent } : {}) })),
  } as Omit<Town, "grid"> as Town;
  // the grid is drawn again from what stands, only when somebody asks for it (life's walks, the checks)
  let grid: Grid | null = null;
  Object.defineProperty(town, "grid", { get: () => (grid ??= rasterize(town)), enumerable: false });
  return town;
};
/** A town's grid from what stands in it: what is kept free, the squares, the ways, the tents and the yards. */
const rasterize = (t: Town): Grid => {
  const g = new Grid(t.skin);
  reserve(g, t.skin, []);
  const L = g.l;
  for (const q of t.squares) g.disc(q.x, q.z, q.r, (c) => void ((L[c] === FREE || L[c] === APRON) && (L[c] = SQUARE)));
  for (const l of t.lanes) for (const p of l.pts) g.disc(p[0], p[2], l.wide / 2, (c) => void ((L[c] === FREE || L[c] === RIM || L[c] === APRON) && (L[c] = LANE)));
  for (const x of t.tents) {
    g.box(x.x, x.z, x.face, x.w, x.d, 0, (c) => void (L[c] = TENTED));
    const [fx, fz] = [sin(x.face), cos(x.face)];
    g.box(x.x + fx * (x.d / 2 + 0.5), x.z + fz * (x.d / 2 + 0.5), x.face, 1.0, 1.0, 0, (c) => void (L[c] === FREE && (L[c] = APRON)));
  }
  for (const x of t.props) if (!x.id.includes(" goods ")) g.box(x.x, x.z, x.face, x.w, x.d, 0, (c) => void (L[c] = TALL[x.kind] ? TALLED : LOW));
  return g;
};

/** milliseconds the towns took to lay out, by step (for the page's log and the speed check) */
export const TOOK: Record<string, number> = {};
const t0 = performance.now();
const noBake = (globalThis as { ZION_NO_BAKE?: boolean; ZION_NO_TOWN_BAKE?: boolean });
const BAKE: { key: string; towns: BakedTown[] } | null = noBake.ZION_NO_BAKE === true || noBake.ZION_NO_TOWN_BAKE === true ? null : (() => {
  const raw = JSON.parse(bakedTowns) as { key?: string; towns?: BakedTown[] };
  return raw.key && raw.towns && raw.key === townsKey() ? (raw as { key: string; towns: BakedTown[] }) : null;
})();
export const TOWNS_BAKED = !!BAKE;
export const TOWNS: Town[] = BAKE ? BAKE.towns.map(unbake) : SKINS.map(makeTown);
TOOK.all = Math.round(performance.now() - t0);
export const TOWN = Object.fromEntries(TOWNS.map((t) => [t.skin.id, t]));

/**
 * What life reads (one list): per skin its gates, lanes (points on the hide and width), squares, every tent's door
 * (with its trade) and every place of work (where to stand, which way to look, what is done), so that errands on a
 * skin begin and end at a door or a work place and walk the lanes.
 */
export const TOWN_PLACES = TOWNS.map((t) => ({
  skin: t.skin.id,
  ring: t.ring,
  gates: t.gates.map((g) => ({ id: g.id, at: g.at, walk: g.walk })),
  lanes: t.lanes.map((l) => ({ id: l.id, pts: l.pts, wide: l.wide, from: l.from })),
  squares: t.squares.map((q) => ({ at: [q.x, hideAt(t.skin, q.x, q.z), q.z] as P3, r: q.r, what: q.what })),
  doors: t.tents.filter((x) => !x.store).map((x) => ({ tent: x.id, at: x.door, face: x.face + Math.PI, trade: x.trade, kind: x.kind })),
  works: t.works,
}));
/** Can one stand here on a skin's hide (not inside a tent or a yard thing)? Off every skin: true. */
export const freeOnHide = (skin: string, x: number, z: number) => {
  const t = TOWN[skin];
  return !t || walkableLabel(t.grid.at(x, z));
};
/** A walk over a skin from one point to another along the open ground (lanes preferred), on the hide as drawn. */
export const townRoute = (skin: string, a: XZ, b: XZ): P3[] | null => {
  const t = TOWN[skin];
  if (!t) return null;
  const g = t.grid;
  const [ai, aj] = g.ij(a[0], a[1]);
  const [bi, bj] = g.ij(b[0], b[1]);
  const goal = bj * g.n + bi;
  const path = astar(g, aj * g.n + ai, (c) => c === goal, (c) => {
    const l = g.l[c];
    return l === LANE || l === SQUARE || l === MARKET ? 1 : l === FREE || l === APRON || l === RIM ? 2.5 : c === goal ? 1 : Infinity;
  });
  return path ? straight(g, path).map((p): P3 => [p[0], hideAt(t.skin, p[0], p[1]), p[1]]) : null;
};
/** A path of cells pulled straight (life, 28 Dec: averaged corners cut through tents): from each point on to the farthest
 * cell of the path seen over open ground only, every quarter unit looked at. */
export const straight = (g: Grid, cells: number[]): XZ[] => {
  const at = (c: number) => g.xz(c % g.n, Math.floor(c / g.n));
  const open = (p: XZ, q: XZ) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let t = 0; t <= l; t += 0.25) if (!WALK.has(g.at(p[0] + ((q[0] - p[0]) * t) / l, p[1] + ((q[1] - p[1]) * t) / l))) return false;
    return true;
  };
  const out: XZ[] = [at(cells[0])];
  let i = 0;
  while (i < cells.length - 1) {
    let j = cells.length - 1;
    while (j > i + 1 && !open(at(cells[i]), at(cells[j]))) j--;
    out.push(at(cells[j]));
    i = j;
  }
  return out;
};

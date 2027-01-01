/**
 * What a room gets besides its plan, so that what is done there has a thing to do it at: scales where loads are
 * weighed, clockwork where clocks are wound, a sewing table where gloves are sewn, a high desk where an elf copies,
 * a harp where music is made. And on every floor a fairy's own shelf high on a wall, and over the beds of a lived-in
 * floor a nest hanging from the ceiling. All is found from the trade, the kind of floor and the house's people, so
 * a house is always furnished the same. Places are found on the floor's own grid: nothing stands in the stairs,
 * in another thing or in a wall.
 */
import type { FloorKind } from "../floors";
import * as f from "../furniture";
import type { Kit, Thing } from "../kit";
import type { Grid } from "../layout";
import { dice } from "../plan";
import type { P2 } from "../shape";
import type { Folk } from "./uses";

/** Something to put on a floor: how wide it is round its middle, and how it is drawn there. */
export interface Extra {
  name: string;
  r: number;
  draw(k: Kit, seed: number): void;
}
const OVEN: Extra = { name: "oven", r: 0.85, draw: (k) => f.oven(k) };
const KNEAD: Extra = { name: "kneading table", r: 1.0, draw: (k, n) => f.kneading(k, n) };
const URN: Extra = { name: "tea urn", r: 0.65, draw: (k) => f.urn(k) };
const HIGH_DESK: Extra = { name: "high desk", r: 0.68, draw: (k) => f.highDesk(k) };
const LECTERN: Extra = { name: "lectern", r: 0.45, draw: (k) => f.lectern(k) };
const BOOKCASE: Extra = { name: "bookcase", r: 0.9, draw: (k, n) => f.bookcase(k, 1.6, n) };
const SCALES: Extra = { name: "scales", r: 0.7, draw: (k) => f.scales(k) };
const SEWING: Extra = { name: "sewing table", r: 0.8, draw: (k) => f.sewing(k) };
const CLOCKWORK: Extra = { name: "clockwork", r: 0.7, draw: (k, n) => f.clockwork(k, n) };
const HARP: Extra = { name: "harp", r: 0.5, draw: (k) => f.harp(k) };
const WASH: Extra = { name: "wash tub", r: 0.68, draw: (k) => f.washtub(k) };
const CRATES: Extra = { name: "crates", r: 0.8, draw: (k, n) => f.crates(k, n, 2) };
const SACKS: Extra = { name: "sack", r: 0.45, draw: (k) => f.sack(k) };
const SORTING: Extra = {
  name: "table",
  r: 1.05,
  draw: (k, n) => {
    f.table(k, 1.8, 0.9, 0.86, "#8d6238");
    for (let i = 0; i < 3; i++) f.jar(["#d9667a", "#e0a13f", "#5a9a78"])(k, -0.6 + i * 0.6, 0.86, (i % 2) * 0.2 - 0.1, n + i);
  },
};
const BARREL: Extra = { name: "barrel", r: 0.5, draw: (k) => f.barrel(k, "#8d6238") };
/**
 * What a big floor gets besides, so that it isn't bare: about one thing for every ten square units, of what its
 * trade handles, up to six more. A tea room or a kitchen keeps its urn hot and its stores weighed and sorted.
 */
export function fillOf(o: { kind: FloorKind; role: string; words: string; area: number; things: number }): Extra[] {
  const want = Math.min(6, Math.floor(o.area / 10) - o.things);
  if (want <= 0) return [];
  const list = /meal|teapot|kitchen/.test(o.role)
    ? [URN, SORTING, SACKS, SCALES, CRATES, BARREL]
    : /ware|store|catch|mill|make|fix|station|landing|oddments/.test(o.role)
      ? [CRATES, SORTING, SACKS, SCALES, CRATES, BARREL]
      : o.kind === "main" || o.kind === "stock" || o.kind === "pantry"
        ? [SORTING, CRATES, SACKS, BARREL, CRATES, SACKS]
        : [];
  return list.slice(0, want);
}

/** For the room a trade is known for, by its role and its words: the first rows that fit. */
const MAIN: [role: RegExp, words: RegExp, extras: Extra[]][] = [
  [/meal/, /bak|pie|pastr|biscuit|bread|bun|cake/i, [OVEN, KNEAD]],
  [/meal/, /tea|caf|coffee|cordial/i, [URN]],
  [/meal/, /grocer|fruit|honey|jam|pickle|sweet|spice/i, [SCALES]],
  [/meal/, /./, [KNEAD]],
  [/ware/, /clock|watch|music box|metronome/i, [CLOCKWORK]],
  [/ware/, /glove|hat|pocket|wool|button|umbrella|shoe|boot|cushion|ribbon|cloth|stocking/i, [SEWING]],
  [/ware/, /map|letter|paper|book|card/i, [HIGH_DESK]],
  [/ware/, /./, [SCALES]],
  [/care/, /laundry/i, [WASH, WASH]],
  [/care/, /barber|hair/i, [WASH]],
  [/fun/, /music|sing|band|rehears|concert|theatre|play/i, [HARP]],
  [/fun/, /stor|read|museum|curios|fortune/i, [LECTERN]],
  [/learn/, /librar|reading|archive/i, [HIGH_DESK, HIGH_DESK, BOOKCASE]],
  [/learn/, /./, [LECTERN, BOOKCASE]],
  [/office/, /weigh/i, [SCALES, SCALES]],
  [/office/, /bank|notary|city|survey/i, [HIGH_DESK, SCALES]],
  [/call/, /clock|bell/i, [CLOCKWORK]],
  [/call/, /post|parcel|pigeon|bird/i, [SCALES]],
  [/store|catch|mill/, /./, [SCALES]],
  [/fix|make/, /./, [SCALES]],
  [/noble/, /./, [HARP, HIGH_DESK]],
  [/orrery|windhouse|engine|cogworks|chandelier|ninefold/, /./, [CLOCKWORK]],
  [/kitchen|teapot|seedhouse/, /./, [KNEAD, URN]],
  [/baths|steamhouse/, /./, [WASH]],
  [/station|landing/, /./, [SCALES]],
  [/castle|court/, /./, [HARP, HIGH_DESK]],
  [/tree/, /./, [HARP]],
];
const UPPER: Partial<Record<FloorKind, Extra[]>> = {
  library: [HIGH_DESK, BOOKCASE],
  music: [HARP],
  class: [LECTERN],
  dressing: [SEWING],
  linen: [WASH],
  washroom: [WASH],
  kitchen: [KNEAD],
  office: [HIGH_DESK],
  map: [HIGH_DESK],
  stock: [SCALES],
  pantry: [SCALES],
  hobby: [SEWING],
};
/** Floors where somebody sleeps, as the rules have them (`skerry_folk.has_bed`): a bed or a nest for each there. */
const BEDS: ReadonlySet<FloorKind> = new Set<FloorKind>(["bedrooms", "dorm", "bunks", "nursery", "attic"]);
const HOME_BEDS: ReadonlySet<FloorKind> = new Set<FloorKind>(["kitchen", "sitting", "study"]);
const BED_MAIN = new Set(["home", "bed", "aid", "steps"]);
export const sleptIn = (kind: FloorKind, role: string) =>
  BEDS.has(kind) || (HOME_BEDS.has(kind) && role === "home") || (kind === "main" && BED_MAIN.has(role));
/** Floors where somebody lives by day, besides. A fairy has a nest there too. */
const NESTED: ReadonlySet<FloorKind> = new Set<FloorKind>(["rooms", "sitting", "study"]);

/** What one floor gets. */
export function extrasOf(o: {
  kind: FloorKind;
  role: string;
  words: string;
  folk: Folk;
}): Extra[] {
  const out: Extra[] = [];
  if (o.kind === "main") {
    const row = MAIN.find(([r, w]) => r.test(o.role) && w.test(o.words));
    if (row) out.push(...row[2]);
  } else out.push(...(UPPER[o.kind] ?? []));
  // In an elf's house who writes stands at a high desk.
  if (o.folk === "elf" && (o.kind === "study" || o.kind === "sitting") && !out.includes(HIGH_DESK))
    out.push(HIGH_DESK);
  return out;
}
/**
 * How many nests hang on a floor, and how many shelves of their own fairies have on it. Where the rules let people
 * sleep, a nest for each fairy of the house and one to spare; a shelf takes one more.
 */
export function fairiesOf(o: { kind: FloorKind; role: string; folk: Folk; seed: number; fairies: number; floors: number; area: number }) {
  const theirs = o.folk === "fairy";
  // The rules may put all the fairies of a house on any one of those floors, so there is a bed for each of them;
  // but a room under sixteen hanging baskets is no room to look into. At most one basket for every forty square
  // units hangs over the floor; the others sleep on shelves of their own high on the walls.
  const slept = sleptIn(o.kind, o.role);
  const all = slept ? Math.max(o.fairies + 1, theirs ? 4 : 2) : 0;
  const hung = slept ? Math.min(all, Math.max(theirs ? 4 : 2, Math.floor(o.area / 40))) : 0;
  return {
    nests: slept ? hung : NESTED.has(o.kind) ? 1 + (dice(o.seed) > 0.5 ? 1 : 0) : theirs ? 1 : 0,
    shelves: (theirs ? 3 : 1 + (dice(o.seed + 3) > 0.55 ? 1 : 0)) + (all - hung),
    /** how many of those shelves are beds instead of baskets */
    spare: all - hung,
  };
}

/** The nearest wall of a floor to a point: how far, and which way is into the room. */
export function wallOf(outline: readonly P2[][], x: number, z: number) {
  let best = { d: Infinity, nx: 0, nz: 1 };
  let inside = -Infinity;
  for (const pts of outline) {
    let least = Infinity;
    let n = { nx: 0, nz: 1 };
    for (let i = 0; i < pts.length; i++) {
      const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const d = (dx * (z - a[1]) - dz * (x - a[0])) / l;
      if (d < least) [least, n] = [d, { nx: -dz / l, nz: dx / l }];
    }
    // The outline it is in, or the one it is least far out of.
    if (least > inside) [inside, best] = [least, { d: least, ...n }];
  }
  return best;
}

/** A spot for something that stands on the floor: near a wall, its back to it, free all round. */
export function standSpot(free: Grid, outline: readonly P2[][], r: number, seed: number) {
  const g = free.copy().shrink(r);
  const all: { at: P2; d: number; face: number }[] = [];
  g.each((x, z, n) => {
    if (!g.ok[n]) return;
    const w = wallOf(outline, x, z);
    all.push({ at: [x, z], d: w.d, face: Math.atan2(w.nx, w.nz) });
  });
  if (!all.length) return null;
  // Close to a wall, and then spread over the floor by the house's own number.
  const least = Math.min(...all.map((a) => a.d));
  const near = all.filter((a) => a.d < least + 0.4);
  return near[Math.floor(dice(seed) * near.length) % near.length];
}

/** A spot high on a wall for a fairy's shelf, over nothing taller than it, with room over it for a fairy. */
export function shelfSpot(
  grid: Grid,
  outline: readonly P2[][],
  things: readonly Thing[],
  h: number,
  seed: number,
  away: readonly P2[],
): { at: P2; face: number; y: number } | null {
  const y = Math.min(2.4, h - 1.05);
  if (y < 1.9) return null;
  const all: { at: P2; face: number }[] = [];
  grid.each((x, z, n) => {
    if (!grid.ok[n]) return;
    const w = wallOf(outline, x, z);
    if (w.d < 0.2 || w.d > 0.5) return;
    // Its back on the wall.
    const at: P2 = [x - w.nx * (w.d - 0.17), z - w.nz * (w.d - 0.17)];
    if (away.some((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < 2.2)) return;
    const over = things.some(
      (t) =>
        t.box[1][1] > y - 0.35 &&
        t.box[0][1] < y + 1 &&
        t.box[0][0] < at[0] + 0.55 &&
        t.box[1][0] > at[0] - 0.55 &&
        t.box[0][2] < at[1] + 0.55 &&
        t.box[1][2] > at[1] - 0.55,
    );
    if (!over) all.push({ at, face: Math.atan2(w.nx, w.nz) });
  });
  if (!all.length) return null;
  const one = all[Math.floor(dice(seed) * all.length) % all.length];
  return { ...one, y };
}

/** A spot under the ceiling for a nest: over free floor, away from the walls and the others. */
export function nestSpot(
  free: Grid,
  outline: readonly P2[][],
  seed: number,
  away: readonly P2[],
): P2 | null {
  const all: P2[] = [];
  free.each((x, z, n) => {
    if (!free.ok[n]) return;
    if (wallOf(outline, x, z).d < 0.6) return;
    // As wide as they are and a hand between: a dormitory of fairies hangs close.
    if (away.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.0)) return;
    all.push([x, z]);
  });
  return all.length ? all[Math.floor(dice(seed) * all.length) % all.length] : null;
}

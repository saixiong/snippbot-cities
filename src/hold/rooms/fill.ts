/**
 * What fills the rest of a floor once its rooms are furnished: things a household or a trade keeps along its walls, put
 * where the floor is really free (clear of furniture, stairs and doors, a step from the wall), facing into the room.
 * Which things depends on what the floor is used for, the terrace and the people. A room is empty only for a reason.
 */
import type { Kit } from "../kit";
import type { Grid } from "../layout";
import { depth, type P2 } from "../shape";
import * as f from "./furnish";
import type { Hand } from "./furnish";
import type { FloorKind, Role } from "./roles";

type Prop = (k: Kit, h: Hand, x: number, z: number, face: number) => void;
const GOODS = ["#a87850", "#c8b088", "#8a6a4a", "#6a8a9a", "#e8e0cc"];
const P: Record<string, Prop> = {
  chest: (k, h, x, z, a) => f.chest(k, h, x, z, a),
  crate: (k, _h, x, z, a) => f.crate(k, x, z, a),
  barrel: (k, _h, x, z) => f.barrel(k, x, z, 0.85),
  sacks: (k, h, x, z) => f.sacks(k, h, x, z, 2),
  wardrobe: (k, h, x, z, a) => f.wardrobe(k, h, x, z, a),
  wash: (k, h, x, z, a) => f.wash(k, h, x, z, a),
  shelf: (k, h, x, z, a) => f.shelves(k, h, x, z, a, 1.0, 1.6, GOODS),
  books: (k, h, x, z, a) => f.bookcase(k, h, x, z, a, 1.0, 1.9),
  chair: (k, h, x, z, a) => f.chair(k, h, x, z, a),
  wheel: (k, h, x, z, a) => f.wheel(k, h, x, z, a),
  toy: (k, _h, x, z) => f.toyThrum(k, x, z),
  crystal: (k, h, x, z) => f.crystal(k, h, x, z, 0.9),
  herbs: (k, h, x, z, a) => f.herbs(k, h, x, z, a, 0.9, 1.9),
  clock: (k, h, x, z, a) => f.clock(k, h, x, z, a, 1.7),
  armour: (k, h, x, z, a) => f.armourStand(k, h, x, z, a),
  rack: (k, h, x, z, a) => f.rack(k, h, x, z, a, "spears"),
  statue: (k, h, x, z, a) => f.statue(k, h, x, z, a),
  easel: (k, h, x, z, a) => f.easel(k, h, x, z, a),
};
/** What a floor keeps along its walls, by what it is used for; wealth and people add their own. */
const BY: Partial<Record<FloorKind, readonly string[]>> = {
  kitchen: ["barrel", "sacks", "shelf", "crate", "herbs", "chest"],
  beds: ["wardrobe", "chest", "wash", "chair", "toy"],
  nursery: ["toy", "chest", "chair", "wardrobe"],
  guests: ["chest", "wash", "chair", "wardrobe"],
  bunks: ["chest", "rack", "barrel", "chest"],
  loft: ["crate", "sacks", "barrel", "chest", "toy", "wheel"],
  parlour: ["books", "chair", "clock", "crystal", "statue"],
  store: ["crate", "barrel", "sacks", "shelf", "crate"],
  work: ["crate", "shelf", "barrel", "chest"],
  study: ["books", "chest", "chair", "clock"],
  hall: ["statue", "crystal", "chair", "easel", "clock"],
  library: ["books", "books", "chair", "crystal"],
  dining: ["shelf", "chair", "clock", "crystal"],
  dressing: ["wardrobe", "wash", "chest", "chair"],
  watch: ["chest", "chair", "rack"],
  main: ["crate", "barrel", "chair", "shelf"],
};
const RICH = ["crystal", "statue", "clock", "easel"];
const FOLK: Record<string, string> = { human: "chest", dwarf: "barrel", gnome: "clock", elf: "crystal" };

/** Places along the walls where something more can stand: free, a step from the wall, apart from each other. */
export function wallSpots(
  grid: Grid,
  solid: Grid,
  outline: readonly P2[][],
  keep: readonly P2[],
  many: number,
  seed: number,
): { x: number; z: number; face: number }[] {
  const inner = (x: number, z: number) => Math.max(...outline.map((pts) => depth(pts, x, z)));
  const clear = (x: number, z: number, r: number) => {
    for (let a = -r; a <= r + 1e-6; a += 0.25)
      for (let b = -r; b <= r + 1e-6; b += 0.25) {
        const n = solid.index(x + a, z + b);
        if (n >= 0 && !solid.ok[n]) return false;
      }
    return true;
  };
  const all: { x: number; z: number; face: number; w: number }[] = [];
  grid.each((x, z, n) => {
    if (!grid.ok[n]) return;
    const d = inner(x, z);
    if (d < 0.4 || d > 0.75 || !clear(x, z, 0.5)) return;
    if (keep.some(([a, b]) => Math.hypot(a - x, b - z) < 1.6)) return;
    // Facing away from the nearest wall: down the slope of the distance to it.
    const e = 0.2;
    const gx = inner(x + e, z) - inner(x - e, z);
    const gz = inner(x, z + e) - inner(x, z - e);
    all.push({ x, z, face: Math.atan2(gx, gz), w: Math.sin(seed * 12.9898 + x * 78.233 + z * 37.719) * 43758.5453 % 1 });
  });
  all.sort((a, b) => Math.abs(a.w) - Math.abs(b.w));
  const out: { x: number; z: number; face: number }[] = [];
  for (const s of all) {
    if (out.length >= many) break;
    if (out.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < 1.3)) continue;
    out.push({ x: s.x, z: s.z, face: s.face });
  }
  return out;
}
/** Draws what fills a floor at those places. */
export function fill(k: Kit, h: Hand, kind: FloorKind, role: Role, spots: readonly { x: number; z: number; face: number }[]) {
  const list = [...(BY[kind] ?? BY.main!), FOLK[h.folk], ...(h.tier >= 2 ? RICH : [])];
  if (role === "guard" || role === "arena") list.push("armour", "rack");
  spots.forEach((s, i) => {
    const name = list[Math.floor(f.q(h, 200 + i * 7) * list.length) % list.length];
    P[name]?.(k, h, s.x, s.z, s.face);
  });
}

/**
 * The inside of a building: all its floors within its own walls, joined by stairs, furnished for what is done there.
 * The method is Lavahold's (`deep/inside.ts`, `docs/world/tech-rooms.md` sections 7 to 9); the rooms are Northhold's.
 * In room units (a metre); `k` world units make one. The group stands at the building's foot, turned with it.
 */
import * as THREE from "three";
import { dice } from "../base";
import { Kit, type Thing } from "../kit";
import type { Folk } from "../land";
import { BASALT, COPPER, IRON, LARCH, shade } from "../rock";
import type { Building } from "../register";
import { areaOf, clip, depth, type P2 } from "../shape";
import type { Stuffs } from "../stuff";
import { NTH } from "../town";
import { wood, type Hand } from "./furnish";
import { fill, wallSpots } from "./fill";
import { emptiest, filler, MOST_EMPTY } from "./gaps";
import { fit, Grid, gridOf, space, type Spot } from "../layout";
import type { Level } from "./levels";
import { MAIN, smallMain, UPSTAIRS, type About, type Plan, type Stand } from "./plans";
import { FLOOR_NAMES, floorName, MAIN_NAMES, seedOf, type FloorKind, type Role } from "./roles";

/** Room units in a world unit: a world unit is two metres. */
export const K = 0.5;
export const THICK = 0.36;
const FINISH = 0.04;
/** Heights are in room units. Open decks have no floor finish. Furniture heights include their supports. */
export const supportHeight = (open: boolean, furniture?: number) => furniture ?? (open ? 0 : FINISH);
const TAU = Math.PI * 2;

export interface Room extends Spot {
  kind: FloorKind;
  use: string;
  plan: Plan;
}
export interface Storey {
  kind: FloorKind;
  /** "2nd floor" */
  name: string;
  /** what it is for */
  use: string;
  /** in room units, from the building's foot */
  y: number;
  h: number;
  group: THREE.Group;
  rooms: Room[];
  outline: P2[][];
  open: boolean;
  /** what stands there, and where one can walk between it */
  things: Thing[];
  grid: Grid;
  /** every spot of the floor where somebody can be, in room units on it */
  spots: Stand[];
  /** where furniture stands, between the ankles and the head, before anything is taken off round it */
  solid: Grid;
}
/** The peoples who come in on each terrace, the house's own people first. */
const SHARE: readonly (readonly Folk[])[] = [
  ["human", "dwarf", "human", "gnome", "elf"],
  ["human", "dwarf", "gnome", "elf", "human"],
  ["elf", "human", "gnome", "dwarf", "elf"],
  ["elf", "human", "dwarf", "gnome"],
];
export const guestsOf = (folk: Folk, tier: number): Folk[] => [folk, ...SHARE[Math.min(3, tier)].filter((f, i, a) => f !== folk && a.indexOf(f) === i)];

/** What floors are laid with: boards below, slate in the middle, polished stone and inlay above; rock where cut. */
const FLOORS: readonly [string, string, number][] = [
  ["#8a6342", "#79543a", 0.4],
  ["#4d5a66", "#566480", 1.1],
  ["#b8b0a4", "#a8a094", 1.4],
  ["#c8c4bc", "#b0aca4", 1.6],
];

export class Inside {
  readonly group = new THREE.Group();
  readonly storeys: Storey[];
  /** world units in a room unit */
  readonly k: number;
  readonly stairs: P2[][];
  private built = 0;
  readonly hand: Hand;
  readonly rock: boolean;
  /** half as wide as its winding stair: narrow houses have a tight one */
  readonly sr: number;

  constructor(
    readonly b: Building,
    readonly role: Role,
    kinds: readonly FloorKind[],
    levels: readonly Level[],
    private stuffs: Stuffs,
    /** what each floor is called, where a place says it */
    names?: readonly string[],
  ) {
    const seed = seedOf(b.id);
    const q = (n: number) => dice(seed * 1.7 + n);
    this.hand = { folk: b.folk, tier: b.tier, seed };
    this.rock = b.house?.form === "rockface";
    const about: About = { hand: this.hand, role, guests: guestsOf(b.folk, b.tier), s: q(1) > 0.5 ? 1 : -1 };
    const main = MAIN[role](about);
    const mainAt = kinds.indexOf("main");
    const k = K;
    const narrow = Math.min(...levels.map((l) => Math.max(...l.loops.map((o) => broad(o.pts))))) / k;
    const sr = (this.sr = Math.max(0.55, Math.min(1.0, narrow * 0.36)));
    const plan = (k: number) => {
      const u = (all: Level["loops"]) => all.map((l) => l.pts.map(([x, z]): P2 => [x / k, z / k]));
      const outlines = levels.map((l) => u(l.loops));
      const all = outlines.flat(2);
      const box = [
        Math.min(...all.map((p) => p[0])),
        Math.min(...all.map((p) => p[1])),
        Math.max(...all.map((p) => p[0])),
        Math.max(...all.map((p) => p[1])),
      ] as const;
      const grids = levels.map((l, i) => gridOf(outlines[i], l.heads === l.loops ? outlines[i] : u(l.heads), box));
      const stairs = stairsOf(grids, mainAt, sr + 0.2);
      const free = grids.map((g, i) => {
        const f = g.copy().shrink(0.3);
        for (const at of [...(stairs[i] ?? []), ...(stairs[i - 1] ?? [])]) f.without(at[0], at[1], sr + 0.55);
        return f;
      });
      const at = mainAt < 0 ? null : fit(free[mainAt], main.w, main.d, !!main.round);
      return { outlines, grids, stairs, free, at };
    };
    const now = plan(k);
    this.k = k;
    this.stairs = now.stairs;
    const many = levels.length;
    this.storeys = levels.map((l, i): Storey => {
      const kind = kinds[i] ?? "store";
      const rooms: Room[] = [];
      const free = now.free[i];
      const put = (kind: FloorKind, s: Spot | null, own?: Plan) => {
        if (!s) return;
        const size = own ? s.size : 1;
        const p = own ?? UPSTAIRS[kind === "main" ? "store" : kind]({ ...about, hand: { ...this.hand, seed: seed + i * 13 + rooms.length * 101 }, s: q(30 + i + rooms.length * 7) > 0.5 ? 1 : -1 }, s.w, s.d);
        rooms.push({ ...s, size, kind, plan: p, use: own ? MAIN_NAMES[role] : FLOOR_NAMES[kind] });
        const [w, d] = s.turn % 2 ? [s.d, s.w] : [s.w, s.d];
        free.each((x, z, n) => {
          if (Math.abs(x - s.x) < (w * size) / 2 + 0.35 && Math.abs(z - s.z) < (d * size) / 2 + 0.35) free.ok[n] = 0;
        });
      };
      // The room it is known for, life size; where that doesn't fit, the same trade in what room there is.
      if (kind === "main" && now.at && now.at.size > 0.86) put(kind, now.at, main);
      else if (kind === "main") {
        const s = space(free, [9, 7.5]);
        if (s) put(kind, s, smallMain(about, s.w, s.d));
      } else put(kind, space(free, [9, 7.5]));
      // A wide floor has a second room of another use; a big one is filled: more of what it is for (tables in a dining
      // hall, pools in a bath, lookouts on a roof) between rooms of other uses, so no great floor stays bare (audit).
      const other: FloorKind[] = kind === "beds" || kind === "nursery" || kind === "guests" ? ["dressing", "parlour"] : kind === "kitchen" ? ["store", "parlour"] : kind === "hall" || kind === "main" ? ["dining", "parlour"] : ["store", "study"];
      const again = new Set<FloorKind>(["dining", "bath", "bunks", "guests", "library", "watch", "work", "beds", "parlour"]);
      const more: FloorKind[] = again.has(kind) ? [other[0], kind, other[1], kind] : kind === "hall" ? ["dining", "parlour", "dining", "library"] : other;
      for (let n = 0; n < 10 && rooms.length; n++) {
        // The biggest room that still fits, down to a small one: an odd-shaped great floor has room in its corners too.
        const s = space(free, [8, 6.5]) ?? space(free, [5.5, 4.5]) ?? space(free, [3.8, 3.2]);
        if (!s || Math.min(s.w, s.d) < 2.4 || s.w * s.d < 7) break;
        put(more[n % more.length], s);
      }
      return {
        ...{ kind, rooms, open: !!l.open, y: l.y / k, h: l.h / k - THICK },
        group: new THREE.Group(),
        name: names?.[i] ?? floorName(i, many),
        use: kind === "main" ? MAIN_NAMES[role] : (rooms[0]?.use ?? FLOOR_NAMES[kind]),
        outline: now.outlines[i],
        things: [],
        grid: now.grids[i],
        spots: [],
        solid: now.grids[i],
      };
    });
    for (const s of this.storeys) {
      s.group.position.y = s.y;
      this.group.add(s.group);
    }
    this.group.scale.setScalar(k);
  }
  get ready() {
    return this.built === this.storeys.length;
  }
  /** Makes the next floor; a tall tower comes one floor at a time. */
  build(): boolean {
    if (!this.ready) this.make(this.built++);
    return this.ready;
  }
  /** Where a spot of a room is on its floor. */
  place(r: Room, x: number, z: number): P2 {
    const t = (r.turn * Math.PI) / 2;
    const [c, s] = [Math.cos(t), Math.sin(t)];
    return [r.x + (x * c + z * s) * r.size, r.z + (-x * s + z * c) * r.size];
  }
  private make(i: number) {
    const it = this.storeys[i];
    const slab = new Kit();
    this.ground(slab, i);
    const under = slab.meshes(this.stuffs);
    under.traverse((o) => (o.castShadow = false));
    it.group.add(under);
    const k = new Within((x, z) => Math.max(...it.outline.map((pts) => depth(pts, x, z))) > 0.05);
    k.seed = this.hand.seed + i;
    k.folk = NTH[this.b.folk];
    k.things = [];
    it.rooms.forEach((r, n) => {
      k.room = String(n);
      k.at(r.x, 0, r.z, (r.turn * Math.PI) / 2, () => r.plan.draw(k), r.size);
    });
    // What a household or a trade keeps along the walls where the floor is still free: a room is empty only for a reason.
    if (!it.open) {
      const occ = it.grid.copy();
      for (const p of k.parts.values()) block(occ, p.pos);
      const keep: P2[] = [...(this.stairs[i] ?? []), ...(this.stairs[i - 1] ?? []), ...(i === 0 ? this.doorsIn() : [])];
      let free = 0;
      for (const v of occ.ok) free += v;
      const many = Math.min(5, Math.floor((free * 0.0625) / 7));
      if (many > 0) {
        k.room = "fill";
        fill(k, { ...this.hand, seed: this.hand.seed + i * 31 }, it.kind, this.role, wallSpots(it.grid, occ, it.outline, keep, many, this.hand.seed + i));
      }
    }
    // No great floor stays bare: while the largest empty circle is wider than six metres, something of the floor's use
    // goes in at its middle (review 15).
    if (!it.open)
      for (let n = 0; n < 80; n++) {
        const occ = it.grid.copy();
        for (const p of k.parts.values()) block(occ, p.pos);
        for (const [x, z] of [...(this.stairs[i] ?? []), ...(this.stairs[i - 1] ?? []), ...(i === 0 ? this.doorsIn() : [])]) occ.without(x, z, this.sr + 0.6);
        const g = emptiest(occ);
        if (!g || g.r * 2 <= MOST_EMPTY) break;
        k.room = `gap${n}`;
        filler(k, { ...this.hand, seed: this.hand.seed + i * 17 + n }, it.kind, this.role, g.x, g.z, n);
      }
    // Whatever is too tall for this floor is made less tall, but not the seats and tables.
    for (const { pos } of k.parts.values()) {
      let top = 0;
      for (let n = 1; n < pos.length; n += 3) top = Math.max(top, pos[n]);
      const most = it.open ? 99 : it.h - 0.06;
      if (top <= most) continue;
      const low = Math.min(1.7, most * 0.6);
      const by = (most - low) / (top - low);
      for (let n = 1; n < pos.length; n += 3) if (pos[n] > low) pos[n] = low + (pos[n] - low) * by;
    }
    it.things = k.things.filter((t) => !t.gone);
    const grid = it.grid.copy();
    for (const p of k.parts.values()) block(grid, p.pos);
    it.solid = grid.copy();
    grid.shrink(0.18);
    const ups = [...(this.stairs[i] ?? []), ...(this.stairs[i - 1] ?? [])];
    for (const [x, z] of ups) grid.without(x, z, this.sr + 0.2);
    // What nobody could get to from a stair, or on the ground floor from the door, is no place to stand.
    // Under the sky (the sand of the Pit) one gets in by the ways outside, not by a door of its own.
    const ways = it.open ? [] : i === 0 ? [...ups, ...this.doorsIn()] : ups;
    if (ways.length) {
      const gap = ([x, z]: P2, n: number) => {
        const [a, b] = grid.at(n % grid.nx, Math.floor(n / grid.nx));
        return Math.hypot(a - x, b - z);
      };
      for (const part of piecesOf(grid)) if (!ways.some((d) => [...part].some((n) => gap(d, n) < 2))) for (const n of part) grid.ok[n] = 0;
    }
    it.grid = grid;
    // Where people go: on their feet only where one can stand and get to; on a seat or a bed only inside the walls.
    const inner = (x: number, z: number) => Math.max(...it.outline.map((pts) => depth(pts, x, z)));
    const on = (re: RegExp, x: number, z: number, by: number) =>
      it.things.some((t) => re.test(t.name) && x > t.box[0][0] - by && x < t.box[1][0] + by && z > t.box[0][2] - by && z < t.box[1][2] + by);
    const solid = it.solid;
    const clear = (x: number, z: number) =>
      [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]].every(([u, v]) => {
        const n = solid.index(x + u, z + v);
        return n < 0 || solid.ok[n] === 1;
      });
    /** Room for somebody on their feet: on the walking floor, clear of furniture by a hand and of the walls by more. */
    const roomy = (x: number, z: number) => grid.free(x, z) && inner(x, z) > 0.2 && clear(x, z);
    const taken: P2[] = [];
    const nearest = (a: number, b: number, most: number): P2 | null => {
      let best: P2 | null = null;
      let least = most;
      grid.each((x, z) => {
        const d = Math.hypot(x - a, z - b);
        if (d < least && roomy(x, z) && !taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < 0.55)) [least, best] = [d, [x, z]];
      });
      return best;
    };
    it.spots = it.rooms.flatMap((r) =>
      [...r.plan.posts, ...r.plan.seats, ...r.plan.beds].flatMap((s): Stand[] => {
        const [a, b] = this.place(r, s.x, s.z);
        const one: Stand = { ...s, x: a, z: b, face: s.face + (r.turn * Math.PI) / 2, up: (s.up ?? 0) * r.size };
        if (s.act === "sit") return inner(a, b) > 0.12 && on(/^(chair|stool|bench|bath|platform|throne)$/, a, b, 0.12) ? [one] : [];
        if (s.act === "lie") return inner(a, b) > 0.02 && on(/^(bed|bunk|pallet)$/, a, b, 0.15) ? [one] : [];
        const best: P2 | null = roomy(a, b) && !taken.some((t) => Math.hypot(t[0] - a, t[1] - b) < 0.55) ? [a, b] : nearest(a, b, 1.0);
        if (!best) return [];
        taken.push(best);
        return [{ ...one, x: best[0], z: best[1] }];
      }),
    );
    // Before each thing one can use, a spot to stand and use it, facing it.
    for (const t of it.things) {
      const use = USES[t.name] ?? (/^(boots|loaves|candles|meat|cloth|furs|bottles|casks|harness|iron|junk|pies)$/.test(t.name) ? `sets out the ${t.name}` : null);
      if (!use) continue;
      const [sx, sz] = [Math.sin(t.face), Math.cos(t.face)];
      const half = (Math.abs(sx) * (t.box[1][0] - t.box[0][0]) + Math.abs(sz) * (t.box[1][2] - t.box[0][2])) / 2;
      const [cx, cz] = [(t.box[0][0] + t.box[1][0]) / 2, (t.box[0][2] + t.box[1][2]) / 2];
      const at = nearest(cx + sx * (half + 0.45), cz + sz * (half + 0.45), 0.7);
      if (!at) continue;
      taken.push(at);
      it.spots.push({ x: at[0], z: at[1], face: Math.atan2(cx - at[0], cz - at[1]), act: "work", use });
    }
    // Somebody can always be on a floor: at least one spot to stand, near the middle of its first room.
    for (let n = it.spots.filter((s) => s.act === "stand" || s.act === "work").length; n < 2; n++) {
      const r = it.rooms[0];
      const at = nearest(r?.x ?? 0, r?.z ?? 0, 99);
      if (!at) break;
      taken.push(at);
      it.spots.push({ x: at[0], z: at[1], face: Math.atan2((r?.x ?? 0) - at[0], (r?.z ?? 0) - at[1]), act: "stand" });
    }
    for (const at of this.stairs[i] ?? []) this.stair(k, i, at);
    k.things = null;
    k.meshes(this.stuffs, it.group);
  }
  /** The longest stretch of bare floor on a floor, in metres (the diameter of its largest empty circle); 0 under the sky. */
  gap(i: number): number {
    const it = this.storeys[i];
    if (it.open || !it.solid) return 0;
    const occ = it.solid.copy();
    for (const [x, z] of [...(this.stairs[i] ?? []), ...(this.stairs[i - 1] ?? []), ...(i === 0 ? this.doorsIn() : [])]) occ.without(x, z, this.sr + 0.6);
    return (emptiest(occ)?.r ?? 0) * 2;
  }
  /** The doors of the ground floor, in room units: where one comes in from the street. */
  doorsIn(): P2[] {
    return this.doors.map((d) => [d.x / this.k - Math.sin(d.face) * 0.6, d.z / this.k - Math.cos(d.face) * 0.6]);
  }
  doors: { x: number; z: number; face: number }[] = [];
  /** The floor itself, as wide as the walls round it, with a hole where the stairs come up. */
  private ground(k: Kit, i: number) {
    const it = this.storeys[i];
    if (it.open) return;
    const { seed } = this.hand;
    const [a, b, wide] = this.rock && i === 0 ? ["#3d4350", "#343a47", 0.9] as const : FLOORS[Math.min(3, this.b.tier)];
    const holes = (this.stairs[i - 1] ?? []).map(([x, z]) =>
      Array.from({ length: 18 }, (_, n): P2 => {
        const t = (n / 18) * TAU;
        return [x + Math.cos(t) * this.sr, z + Math.sin(t) * this.sr];
      }),
    );
    const tiled = this.b.tier > 0 || this.rock;
    const flat = (pts: P2[], y: number, col: string, down = false) => {
      const up: [number, number, number] = [0, down ? -1 : 1, 0];
      for (let n = 1; n < pts.length - 1; n++) {
        const t = [pts[0], pts[n], pts[n + 1]].map(([x, z]) => [x, y, z] as [number, number, number]);
        k.tri("plain", down ? t : [t[0], t[2], t[1]], col, [up, up, up]);
      }
    };
    const under = shade(b, 0.5);
    for (const pts of it.outline) {
      const xs = pts.map((p) => p[0]);
      const zs = pts.map((p) => p[1]);
      for (let n = Math.floor(Math.min(...xs) / wide); n * wide < Math.max(...xs); n++) {
        const strip = band(pts, 0, n * wide + 0.012, (n + 1) * wide - 0.012);
        if (!strip.length) continue;
        const cells = tiled
          ? Array.from({ length: Math.ceil(Math.max(...zs) / wide) - Math.floor(Math.min(...zs) / wide) }, (_, j) => j + Math.floor(Math.min(...zs) / wide)).map(
              (j) => [j, band(strip, 1, j * wide + 0.012, (j + 1) * wide - 0.012)] as const,
            )
          : [[0, strip] as const];
        for (const [j, cell] of cells) {
          const col = shade((tiled ? dice(seed + n * 5.3 + j * 9.1) > 0.5 : n & 1) ? a : b, 0.9 + dice(seed + n * 3 + j * 7) * 0.2);
          // A little over the plinth, whose top lies just where the floor does and carries the snow of the outdoors.
          for (const piece of less(cell, holes)) flat(piece, FINISH, col);
        }
      }
      for (const piece of less(pts, holes)) {
        flat(piece, -0.025, under);
        flat(piece, -THICK + 0.02, under, true);
      }
      this.edge(k, pts, -THICK + 0.02, 0, shade(b, 0.62));
    }
    for (const pts of holes) this.edge(k, pts, -THICK + 0.02, 0, shade(b, 0.5));
    for (const [x, z] of this.stairs[i - 1] ?? []) {
      const out = this.exit(i, [x, z]);
      const at = (t: number, y: number): [number, number, number] => [x + Math.sin(out + t) * (this.sr + 0.06), y, z + Math.cos(out + t) * (this.sr + 0.06)];
      const ts = Array.from({ length: 17 }, (_, n) => 0.62 + ((TAU - 1.24) * n) / 16);
      const rail = this.b.tier >= 1 ? COPPER : this.b.folk === "dwarf" ? IRON : LARCH;
      k.tube(this.b.tier >= 1 ? "gold" : "plain", ts.map((t) => at(t, 0.95)), 0.035, rail, 5);
      for (const [n, t] of ts.entries()) if (n % 2 === 0) k.beam("plain", at(t, 0), at(t, 0.95), 0.025, rail, 4);
    }
  }
  private edge(k: Kit, pts: P2[], y0: number, y1: number, col: string) {
    for (let n = 0; n < pts.length; n++) {
      const [a, b] = [pts[(n + 1) % pts.length], pts[n]];
      k.quad("plain", [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], col);
    }
  }
  /** The way one steps off a stair that comes up to floor `i`: to the middle of its room. */
  private exit(i: number, [x, z]: P2) {
    const r = this.storeys[i].rooms[0];
    return r ? Math.atan2(r.x - x, r.z - z) : 0;
  }
  /** A winding stair: dwarves cut it from one stone, gnomes bend it of copper, elves of pale wood, humans of larch. */
  private stair(k: Kit, i: number, at: P2) {
    const rise = this.storeys[i + 1].y - this.storeys[i].y;
    const steps = Math.max(8, Math.round(rise / 0.3));
    const out = this.exit(i + 1, at);
    const turns = Math.max(1, Math.round(rise / 4.2)) * TAU * 0.94;
    const folk = this.b.folk;
    const solid = folk === "dwarf" || this.rock;
    k.thing("stair", () => {
      if (solid) k.drum("stone", at[0], 0, at[1], 0.32, rise, 7, shade(BASALT[2], 1.4));
      else k.drum(folk === "gnome" ? "gold" : "metal", at[0], 0, at[1], 0.08, rise + 0.95, 8, folk === "gnome" ? COPPER : IRON);
      const c = solid ? shade(BASALT[1], 1.6) : wood(this.hand);
      const high = solid ? 0.22 : 0.07;
      for (let n = 0; n < steps; n++) {
        const t = out - ((steps - 1 - n) / steps) * turns;
        k.at(at[0], ((n + 1) / steps) * rise - high - 0.01, at[1], t - Math.PI / 2, () =>
          k.box(solid ? "stone" : folk === "gnome" ? "metal" : "plain", this.sr * 0.52, 0, 0, this.sr * 0.86, high, Math.min(0.42, this.sr * 0.42), n % 2 ? c : shade(c, 0.9)),
        );
      }
    });
  }
  destroy() {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.group.clear();
    this.group.removeFromParent();
  }
}
/** What one does with a thing, standing before it. */
const USES: Record<string, string> = {
  shelves: "takes a crock off the shelves", chest: "looks for something in the chest", barrel: "draws water from the barrel",
  crate: "unpacks a crate", sacks: "fills a scoop from the sacks", hearth: "stirs the pot on the fire", workbench: "works at the bench",
  wardrobe: "sorts the clothes", books: "reads by the shelves", desk: "writes at the desk", washstand: "washes at the stand",
  cradle: "rocks the cradle", loom: "weaves", "spinning wheel": "spins wool", forge: "tends the fire", anvil: "hammers",
  oven: "takes bread from the oven", counter: "serves at the counter", display: "sets out the goods", table: "lays the table",
  rack: "takes down a tool", "armour stand": "polishes the armour", bath: "tests the water", lift: "works the crank",
  telescope: "looks out", clock: "winds the clock", easel: "paints", statue: "dusts the statue", crystal: "warms hands at the crystal",
  herbs: "hangs herbs to dry", vat: "stirs the vat", washtub: "scrubs the washing", still: "watches the still",
  "grinding wheel": "grinds", map: "studies the map", harp: "plays the harp", drum: "beats the drum", "bell rope": "rings the bell",
  cauldron: "ladles out stew", trough: "quenches a blade", dumbwaiter: "sends dishes up", platform: "works the lever",
  "hide frame": "scrapes a hide", dummy: "strikes the straw man", throne: "stands before the throne", "toy thrum": "plays on the floor",
  stage: "rehearses", scales: "weighs out", bunk: "makes up a bunk", bed: "makes the bed", pallet: "rolls up the pallet",
};
/** A kit that leaves out whatever piece of furniture would stand with its middle outside the walls. */
class Within extends Kit {
  constructor(private inside: (x: number, z: number) => boolean) {
    super();
  }
  override thing(name: string, draw: () => void) {
    const list = this.things;
    if (!list) return super.thing(name, draw);
    const was = new Map([...this.parts].map(([s, p]) => [s, p.pos.length]));
    const n = list.length;
    super.thing(name, draw);
    const t = list[n];
    if (!t || list.length === n) return;
    if (this.inside((t.box[0][0] + t.box[1][0]) / 2, (t.box[0][2] + t.box[1][2]) / 2)) return;
    for (const [s, p] of this.parts) {
      const from = was.get(s) ?? 0;
      p.pos.length = p.nor.length = p.col.length = from;
      p.win.length = (from / 3) * 4;
    }
    list.length = n;
  }
}
/** How far it is from the middle of an outline to its nearest wall. */
const broad = (pts: readonly P2[]) => {
  const [x, z] = [0, 1].map((i) => pts.reduce((a, p) => a + p[i], 0) / pts.length);
  return depth(pts, x, z);
};
const mixed = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const band = (pts: readonly P2[], axis: 0 | 1, from: number, to: number) =>
  clip(clip(pts, (p) => p[axis] - from, mixed), (p) => to - p[axis], mixed);
const less = (pts: readonly P2[], holes: readonly P2[][]): P2[][] => {
  let out: P2[][] = pts.length ? [[...pts]] : [];
  for (const hole of holes) {
    const [xs, zs] = [0, 1].map((a) => [Math.min(...hole.map((p) => p[a])), Math.max(...hole.map((p) => p[a]))]);
    out = out.flatMap((one) => {
      const apart = ([lo, hi]: number[], a: 0 | 1) => one.every((p) => p[a] <= lo) || one.every((p) => p[a] >= hi);
      if (apart(xs, 0) || apart(zs, 1)) return [one];
      const kept: P2[][] = [];
      let rest = one;
      for (let i = 0; i < hole.length && rest.length; i++) {
        const [a, b] = [hole[i], hole[(i + 1) % hole.length]];
        const side = (p: P2) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
        const cut = clip(rest, (p) => -side(p), mixed);
        if (cut.length && Math.abs(areaOf(cut)) > 1e-4) kept.push(cut);
        rest = clip(rest, side, mixed);
      }
      return kept;
    });
  }
  return out;
};
/** Takes the squares of a floor on which something stands, between the ankles and the head. */
export const block = (g: Grid, pos: readonly number[]) => {
  for (let i = 0; i < pos.length; i += 9) {
    const ys = [pos[i + 1], pos[i + 4], pos[i + 7]];
    if (Math.max(...ys) < 0.14 || Math.min(...ys) > 1.75) continue;
    const [ax, az, bx, bz, cx, cz] = [pos[i], pos[i + 2], pos[i + 3], pos[i + 5], pos[i + 6], pos[i + 8]];
    const long = Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz));
    const n = Math.ceil(long / 0.2) + 1;
    for (let p = 0; p <= n; p++)
      for (let q = 0; q <= n - p; q++) {
        const at = g.index(ax + ((bx - ax) * p + (cx - ax) * q) / n, az + ((bz - az) * p + (cz - az) * q) / n);
        if (at >= 0) g.ok[at] = 0;
      }
  }
};
/** Where the stairs go up from each floor: on one spot for as many floors as they can, by the back wall. */
function stairsOf(grids: Grid[], main: number, round: number): P2[][] {
  const out: P2[][] = [];
  const both = grids.slice(1).map((g, i) => {
    const m = g.copy();
    for (let n = 0; n < m.ok.length; n++) m.ok[n] &= grids[i].ok[n];
    return m.shrink(round);
  });
  both.forEach((g, i) => {
    const parts = piecesOf(g);
    const was = out[i - 1] ?? [];
    out.push(
      parts.slice(0, 2).map((part) => {
        const kept = was.find(([x, z]) => part.has(g.index(x, z)));
        if (kept) return kept;
        let best: P2 = [0, 0];
        let most = -Infinity;
        for (const n of part) {
          const [x, z] = g.at(n % g.nx, Math.floor(n / g.nx));
          let runs = 0;
          while (runs < 30 && both[i + runs]?.free(x, z)) runs++;
          const worth = Math.min(runs, 12) * 2.2 - x * 0.9 - z * 1.1 + (main === i || main === i + 1 ? Math.hypot(x, z) * 0.3 : 0);
          if (worth > most) [most, best] = [worth, [x, z]];
        }
        return best;
      }),
    );
  });
  return out;
}
/** The parts of a floor that don't hang together, the biggest first. */
export function piecesOf(g: Grid): Set<number>[] {
  const seen = new Uint8Array(g.ok.length);
  const out: Set<number>[] = [];
  for (let a = 0; a < g.ok.length; a++) {
    if (!g.ok[a] || seen[a]) continue;
    const part = new Set<number>();
    const heap = [a];
    seen[a] = 1;
    while (heap.length) {
      const n = heap.pop()!;
      part.add(n);
      const i = n % g.nx;
      for (const m of [i ? n - 1 : -1, i < g.nx - 1 ? n + 1 : -1, n - g.nx, n + g.nx])
        if (m >= 0 && m < g.ok.length && g.ok[m] && !seen[m]) {
          seen[m] = 1;
          heap.push(m);
        }
    }
    out.push(part);
  }
  return out.sort((p, q) => q.size - p.size);
}
export { depth };

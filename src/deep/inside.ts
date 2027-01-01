/**
 * The inside of every building and place: all its floors within its own walls, joined by stairs, furnished
 * for what is done there, with everybody the city's books tie to it on the floor where they belong.
 * Who that is comes from the city. The rooms themselves are elsewhere: `rooms.ts` has one for every trade,
 * `dens.ts` one for every place, `upstairs.ts` whatever is over and under them.
 * A house is as big inside as its people need it: a troll's chair is a big one, and a gnome sits on it like a child.
 */
import * as THREE from "three";
import { clamp, dice } from "./base";
import { DENS } from "./dens";
import {
  FLOOR_NAMES,
  floorName,
  floorsOf,
  LIVED,
  mainName,
  PLACE_FLOORS,
  WORKED,
  type FloorKind,
} from "./floors";
import { ADDED, some } from "./gear";
import { Kit, type Thing } from "./kit";
import { fit, Grid, gridOf, space, type Spot } from "./layout";
import type { Level } from "./levels";
import { BUILDING } from "./register";
import { coloursOf, laidWith, paving } from "./paving";
import { shade } from "./rock";
import { ROOMS } from "./rooms";
import { areaOf, clip, depth, type P2 } from "./shape";
import { SPOT, type Folk } from "./stone";
import type { Stuffs } from "./stuff";
import { NTH } from "./town";
import type { DeepInside, DeepTied, People } from "./types";
import { FLOOR, UPSTAIRS } from "./upstairs";
import { BRASS, IRON } from "./works";

/** Where somebody stands: right, out, which way they look, and how high the floor is there. */
export type Stand = [x: number, z: number, face: number, up?: number];
export type Base = "planks" | "slabs" | "plates" | "hides";
export interface Plan {
  w: number;
  d: number;
  /** a round room has many walls */
  round?: boolean;
  wall?: string;
  floor?: Base;
  floors?: [string, string];
  /** behind counters and at work, the first for whoever keeps it */
  posts: Stand[];
  /** for guests, lodgers and the family */
  seats: Stand[];
  draw(k: Kit): void;
}
export interface About {
  seed: number;
  /** its kind, its goods and its name, for what it sells */
  words: string;
  kind: string;
  /** whose house it is: `k.folk` says it too, as a number, to whatever draws */
  folk: Folk;
  q: (n: number) => number;
  /** 1 or -1: which way round the room is */
  s: number;
  many: number;
}
const TAU = Math.PI * 2;
/** How big each people is, next to a human. */
export const BODY: Record<People, number> = {
  ...{ goblin: 0.82, gnome: 0.74, troll: 1.34, orc: 1.12 },
  ...{ human: 1, dwarf: 0.84 },
};
/** And how big their houses' furniture is. */
export const FIT: Record<Folk, number> = {
  ...{ goblin: 0.86, gnome: 0.8, troll: 1.28, orc: 1.1 },
};
/** What a floor is laid with, where nobody said. */
const BASES: Record<Folk, readonly Base[]> = {
  goblin: ["planks", "plates", "planks"],
  gnome: ["planks", "slabs", "slabs"],
  troll: ["slabs", "hides", "slabs"],
  orc: ["plates", "slabs", "planks"],
};
const WALLS: Record<Folk, readonly string[]> = {
  goblin: ["#8f7a52", "#7d8a5a", "#9a6b4a", "#a08a4a", "#6f7f66"],
  gnome: ["#a4846a", "#7f8f8a", "#9c7f8c", "#8c9a72", "#b09468"],
  troll: ["#7d7a78", "#8a8478", "#747f80", "#8d7c70"],
  orc: ["#7c5248", "#6a5a5c", "#84624a", "#70605a"],
};
const hash = (s: string) => {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 99991;
  return h;
};
export interface Seated extends DeepTied {
  /** where they belong, in the building's own size and directions, in room units */
  at: THREE.Vector3;
  face: number;
  floor: number;
  /** whether they are there to work */
  works: boolean;
}
/** One furnished part of a floor. */
export interface Room extends Spot {
  kind: FloorKind;
  use: string;
  plan: Plan;
}
export interface Storey {
  kind: FloorKind;
  /** "2nd floor", and what it is for */
  name: string;
  use: string;
  y: number;
  h: number;
  group: THREE.Group;
  rooms: Room[];
  /** its walls at the foot, in room units */
  outline: P2[][];
  open: boolean;
  wall: string;
  /** how light it is: 1 is as the city left it */
  light: number;
  /** what stands there, and where one can walk between it */
  things: Thing[];
  grid: Grid;
  /** which added room this is, or "" */
  added: string;
  /** where most of what glows red in it is, and how much */
  heat: Heat | null;
}
export interface Heat {
  at: [number, number, number];
  much: number;
}
/** How thick a floor is with the beams under it. */
export const THICK = 0.42;
const STAIR = 1.05; // half as wide as a winding stair
const ROUND_STAIR = STAIR + 0.2;
/** Next to these is room for one of those, where a floor is wide. */
const MORE_LIVED: FloorKind[] = [
  ...(["tinker", "den", "scrub", "nest", "larder"] as const),
];
const MORE_WORK: FloorKind[] = [
  ...(["stock", "bench", "gears", "ledger", "plans"] as const),
];

/** Lava, embers and what is red hot, but no lamp: the biggest patch of it, and what lies near that. */
export function heatOf(k: Kit): Heat | null {
  const p = k.parts.get("glow");
  if (!p) return null;
  const all: { at: [number, number, number]; much: number }[] = [];
  const cells = new Map<string, number>();
  const cell = (at: number[]) => at.map((v) => Math.round(v / 3)).join();
  for (let i = 0; i < p.pos.length; i += 9) {
    const [r, , b] = p.col.slice(i, i + 3);
    if (r < 0.45 || b > r * 0.09) continue;
    const [a, c, d] = [0, 3, 6].map((n) => p.pos.slice(i + n, i + n + 3));
    const [u, v] = [c, d].map((q) => q.map((x, n) => x - a[n]));
    const much =
      Math.hypot(
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ) / 2;
    const at = [0, 1, 2].map((n) => (a[n] + c[n] + d[n]) / 3);
    all.push({ at: at as [number, number, number], much });
    cells.set(cell(at), (cells.get(cell(at)) ?? 0) + much);
  }
  const best = [...cells].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (best === undefined) return null;
  const mid = best.split(",").map((v) => +v * 3);
  const near = all.filter((x) =>
    x.at.every((v, n) => Math.abs(v - mid[n]) < 3),
  );
  const much = near.reduce((n, x) => n + x.much, 0);
  if (much < 0.08) return null;
  return {
    much,
    at: [0, 1, 2].map(
      (n) => near.reduce((s, x) => s + x.at[n] * x.much, 0) / much,
    ) as [number, number, number],
  };
}

/** The rooms of a building within its own walls. `levels` is what `levelsOf` read from its drawing. */
export class Inside {
  readonly id: string;
  readonly group = new THREE.Group();
  readonly storeys: Storey[];
  /** how big one of the rooms' units is in the city */
  readonly k: number;
  /** the stairs from each floor to the next: one, or one in each part that has its own */
  readonly stairs: P2[][];
  folk: Seated[] = [];
  private seed: number;
  readonly people: Folk;
  private built = 0;
  /** the floor its trade is on, also when somebody had it furnished as another room */
  private known: number;
  private seated = "";
  /** who sleeps now, by id */
  readonly asleep = new Set<string>();
  /** The city's hour, set by whoever shows it: at night people are where the beds are. */
  static hour = 12;
  static get night() {
    return Inside.hour < 6 || Inside.hour >= 22;
  }

  constructor(
    private data: DeepInside,
    private stuffs: Stuffs,
    levels: readonly Level[],
  ) {
    this.id = data.id;
    const seed = (this.seed = hash(data.id));
    const folk = (this.people =
      SPOT[data.id]?.folk ?? BUILDING[data.id]?.folk ?? "goblin");
    const q = (n: number) => dice(seed * 1.7 + n);
    const b = BUILDING[data.id];
    const made = data.made;
    const born: readonly FloorKind[] =
      PLACE_FLOORS[data.id] ?? floorsOf(b?.floors ?? 1, data.role);
    this.known = born.indexOf("main");
    const added = levels.length - born.length;
    const kinds: FloorKind[] = [
      ...born.map((x, i) => made?.floors[i]?.kind ?? x),
      // The drawing may be a moment ahead of what is known of it.
      ...Array.from(
        { length: Math.max(0, added) },
        (_, i): FloorKind => made?.rooms[i]?.kind ?? "landing",
      ),
    ];
    const many = kinds.length;
    const words = `${data.kind} ${data.what} ${data.name}`;
    const about: About = {
      ...{ seed, q, words, kind: data.kind, folk },
      // In a house of many floors its lodgers don't all sleep in one room.
      many: many > 1 ? Math.min(5, data.people.length) : data.people.length,
      s: q(1) > 0.5 ? 1 : -1,
    };
    const main = (DENS[data.id] ?? ROOMS[data.role] ?? ROOMS.home)(about);
    const wall = main.wall ?? some(WALLS[folk], seed + 5);

    // As big as fits: a floor is not quite four units high in most houses, and more where the walls are close.
    const least = Math.min(...levels.map((l) => l.h));
    const tight = Math.min(
      ...levels.map((l) =>
        Math.max(...l.heads.map((o) => broad(o.pts)), broad(l.loops[0].pts)),
      ),
    );
    const mainAt = kinds.indexOf("main");
    let k = Math.min(
      (least * FIT[folk]) / 3.9,
      Math.max((tight * FIT[folk]) / 3.1, least / 9),
    );
    const plan = (k: number) => {
      const u = (all: Level["loops"]) =>
        all.map((l) => l.pts.map(([x, z]): P2 => [x / k, z / k]));
      const outlines = levels.map((l) => u(l.loops));
      const all = outlines.flat(2);
      const box = [
        Math.min(...all.map((p) => p[0])),
        Math.min(...all.map((p) => p[1])),
        Math.max(...all.map((p) => p[0])),
        Math.max(...all.map((p) => p[1])),
      ] as const;
      const grids = levels.map((l, i) =>
        gridOf(
          outlines[i],
          l.heads === l.loops ? outlines[i] : u(l.heads),
          box,
        ),
      );
      const stairs = stairsOf(grids, mainAt, this.id === "dangle");
      const free = grids.map((g, i) => {
        const f = g.copy().shrink(0.3);
        for (const at of [...(stairs[i] ?? []), ...(stairs[i - 1] ?? [])])
          f.without(at[0], at[1], STAIR + 0.62);
        return f;
      });
      const at =
        mainAt < 0 ? null : fit(free[mainAt], main.w, main.d, !!main.round);
      return { outlines, grids, stairs, free, at };
    };
    let now = plan(k);
    // A little smaller still, when the room it is known for would be too cramped otherwise.
    for (let n = 0; n < 4 && now.at && now.at.size < 0.9; n++) {
      const next = plan((k *= 0.88));
      now = next;
    }
    this.k = k;
    this.stairs = now.stairs;
    const used = new Map<FloorKind, number>();
    this.storeys = levels.map((l, i): Storey => {
      const kind = kinds[i];
      used.set(kind, (used.get(kind) ?? 0) + 1);
      const mine = made?.floors[i];
      const extra = i >= born.length ? made?.rooms[i - born.length] : null;
      const rooms: Room[] = [];
      const free = now.free[i];
      const put = (kind: FloorKind, s: Spot | null, own?: Plan) => {
        if (!s) return;
        const size = own
          ? s.size
          : Math.max(0.5, Math.min(1, s.w / 8.4, s.d / 6.6));
        const u = { w: s.w / size, d: s.d / size };
        const up =
          own ??
          ({
            ...u,
            ...UPSTAIRS[kind as Exclude<FloorKind, "main">]({
              ...{
                ...u,
                words,
                folk,
                seed: seed + i * 13 + rooms.length * 101,
              },
              s: q(30 + i + rooms.length * 7) > 0.5 ? 1 : -1,
            }),
            floor: FLOOR[kind],
          } as Plan);
        rooms.push({
          ...{ ...s, size, kind, plan: up },
          use: own ? mainName(data.role, data.kind) : FLOOR_NAMES[kind],
        });
        // Where it stands, nothing else will.
        const [w, d] = s.turn % 2 ? [s.d, s.w] : [s.w, s.d];
        const part = own ? size : 1;
        free.each((x, z, n) => {
          if (
            Math.abs(x - s.x) < (w * part) / 2 + 0.35 &&
            Math.abs(z - s.z) < (d * part) / 2 + 0.35
          )
            free.ok[n] = 0;
        });
      };
      if (kind === "main" && now.at) put(kind, now.at, main);
      else {
        // In a turret there is no space for a whole workshop: a smaller room does the same.
        const less = data.role === "home" ? "den" : "bench";
        const small = kind === "main" ? less : kind;
        put(small, space(free, kind === "main" ? [9.5, 8] : [12.5, 9.5]));
      }
      const list = LIVED.has(kind) ? MORE_LIVED : MORE_WORK;
      const most = 3;
      for (let n = 0, m = i; n < most && rooms.length; n++) {
        const s = space(free, [9.5, 8]);
        if (!s || Math.min(s.w, s.d) < 3.1 || s.w * s.d < 13) break;
        while (rooms.some((r) => r.kind === list[m % list.length]) && m < i + 9)
          m++;
        put(list[m++ % list.length], s);
      }
      const uses = [...new Set(rooms.map((r) => r.use))];
      return {
        ...{ kind, rooms, open: !!l.open, y: l.y / k, h: l.h / k - THICK },
        group: new THREE.Group(),
        name: extra ? "Added room" : floorName(i, born.length, data.id),
        use:
          extra?.name ??
          (kind === "main"
            ? mainName(data.role, data.kind)
            : (uses[0] ?? FLOOR_NAMES[kind])),
        outline: now.outlines[i],
        wall:
          mine?.wall ??
          (i && !main.wall && q(50 + i) > 0.6
            ? some(WALLS[folk], seed + i)
            : wall),
        light: mine?.light ?? 1,
        ...{
          things: [],
          grid: now.grids[i],
          added: extra?.id ?? "",
          heat: null,
        },
      };
    });
    for (const s of this.storeys) {
      s.group.position.y = s.y;
      this.group.add(s.group);
    }
  }
  get ready() {
    return this.built === this.storeys.length;
  }
  /** Makes the next floor. A tower has many, so they come one at a time. */
  build(): boolean {
    if (!this.ready) this.make(this.built++);
    if (this.ready) this.seat(this.data);
    return this.ready;
  }
  /** Where something in a room is on its floor. */
  place(r: Room, x: number, z: number): P2 {
    const [c, s] = [Math.cos(turned(r)), Math.sin(turned(r))];
    return [r.x + (x * c + z * s) * r.size, r.z + (-x * s + z * c) * r.size];
  }
  private make(i: number) {
    const it = this.storeys[i];
    const made = this.data.made?.floors[i];
    const slab = new Kit();
    this.ground(slab, i);
    const under = slab.meshes(this.stuffs);
    // Light comes down through the house, or every floor but the highest would lie in the dark.
    under.traverse((o) => (o.castShadow = false));
    it.group.add(under);
    const k = new Kit();
    k.seed = this.seed + i;
    k.folk = NTH[this.people];
    k.things = [];
    k.gone = made?.gone ?? [];
    it.rooms.forEach((r, n) => {
      k.room = String(n);
      if (k.gone.includes("*")) return; // also what has no name of its own
      k.at(r.x, 0, r.z, turned(r), () => r.plan.draw(k), r.size);
    });
    for (const m of made?.more ?? []) {
      k.room = `+${m.id}`;
      const at = this.spare(it, k, m);
      if (at)
        k.at(at[0], 0, at[1], at[2], () =>
          ADDED[m.what]?.(k, m.colour, hash(m.id)),
        );
    }
    // Whatever is too tall for this floor is made less tall, but not the seats and tables.
    for (const { pos } of k.parts.values()) {
      let top = 0;
      for (let n = 1; n < pos.length; n += 3) top = Math.max(top, pos[n]);
      const most = it.open ? 99 : it.h - 0.06;
      if (top <= most) continue;
      const low = Math.min(1.7, most * 0.6);
      const by = (most - low) / (top - low);
      for (let n = 1; n < pos.length; n += 3)
        if (pos[n] > low) pos[n] = low + (pos[n] - low) * by;
    }
    it.heat = heatOf(k);
    it.things = k.things.filter((t) => !t.gone);
    // What stands in the way of somebody on foot: whatever is between the ankles and the head.
    const grid = it.grid.copy();
    for (const p of k.parts.values()) block(grid, p.pos);
    grid.shrink(0.18);
    for (const [x, z] of [
      ...(this.stairs[i] ?? []),
      ...(this.stairs[i - 1] ?? []),
    ])
      grid.without(x, z, ROUND_STAIR);
    // Behind a table in a turret nobody could have got.
    const doors = [...(this.stairs[i] ?? []), ...(this.stairs[i - 1] ?? [])];
    if (doors.length) {
      const gap = ([x, z]: P2, n: number) => {
        const [a, b] = grid.at(n % grid.nx, Math.floor(n / grid.nx));
        return Math.hypot(a - x, b - z);
      };
      for (const part of piecesOf(grid))
        if (!doors.some((d) => [...part].some((n) => gap(d, n) < 2)))
          for (const n of part) grid.ok[n] = 0;
    }
    it.grid = grid;
    for (const at of this.stairs[i] ?? []) this.stair(k, i, at);
    k.things = null;
    k.meshes(this.stuffs, it.group);
  }
  /** A free spot for something that was asked for: near where it was wanted, or along a wall. */
  private spare(
    it: Storey,
    k: Kit,
    m: { x?: number; z?: number; what: string },
  ): [number, number, number] | null {
    // As much room as it needs, and less if there is no such spot: what somebody was promised is there.
    const own = new Kit();
    ADDED[m.what]?.(own, undefined, 1);
    let far = 0;
    for (const { pos } of own.parts.values())
      for (let n = 0; n < pos.length; n += 3)
        far = Math.max(far, Math.hypot(pos[n], pos[n + 2]));
    const r = it.rooms[0];
    const [wx, wz] = [m.x ?? r?.x ?? 0, m.z ?? (r?.z ?? 0) + 1];
    let best: [number, number, number] | null = null;
    for (const need of [Math.max(0.55, far + 0.1), 0.55, 0.3, 0]) {
      const g = it.grid.copy();
      if (need) for (const p of k.parts.values()) block(g, p.pos);
      g.shrink(Math.max(need, 0.3));
      for (const at of this.stairs.flat())
        g.without(at[0], at[1], STAIR + Math.max(need, 0.3) + 0.15);
      let least = Infinity;
      g.each((x, z, n) => {
        const d = Math.hypot(x - wx, z - wz);
        if (g.ok[n] && d < least) {
          least = d;
          best = [x, z, 0];
        }
      });
      if (best) break;
    }
    return best;
  }
  /** The floor itself, as wide as the walls round it, with a hole where the stairs come up. */
  private ground(k: Kit, i: number) {
    const it = this.storeys[i];
    if (it.open) return; // one walks on what the city has there
    const plan = it.rooms[0]?.plan;
    const { seed } = this;
    const own = this.data.made?.floors[i]?.base;
    const bases = BASES[this.people];
    const look: Base =
      own ??
      plan?.floor ??
      bases[Math.floor(dice(seed * 1.7 + 2 + i) * bases.length)];
    const laid = laidWith(look, this.people, !!own, !!BUILDING[this.id]?.house);
    const [a, b] = (own ? null : plan?.floors) ?? coloursOf(laid, this.people);
    const holes = (this.stairs[i - 1] ?? []).map(([x, z]) =>
      Array.from({ length: 18 }, (_, n): P2 => {
        const t = (n / 18) * TAU;
        return [x + Math.cos(t) * STAIR, z + Math.sin(t) * STAIR];
      }),
    );
    const flat = (pts: P2[], y: number, col: string, down = false) => {
      const up: [number, number, number] = [0, down ? -1 : 1, 0];
      for (let n = 1; n < pts.length - 1; n++) {
        const t = [pts[0], pts[n], pts[n + 1]].map(
          ([x, z]) => [x, y, z] as [number, number, number],
        );
        k.tri("plain", down ? t : [t[0], t[2], t[1]], col, [up, up, up]);
      }
    };
    const under = shade(b, 0.5);
    const all = it.outline.flat();
    const mid: P2 = [0, 1].map(
      (c) =>
        (Math.min(...all.map((p) => p[c])) +
          Math.max(...all.map((p) => p[c]))) /
        2,
    ) as P2;
    for (const pts of it.outline) {
      for (const s of paving(laid, pts, mid, seed + i * 13)) {
        // No two slabs were cut from the same rock.
        const col = shade(s.tone ? b : a, s.light);
        for (const piece of less(s.pts, holes)) flat(piece, 0, col);
        for (const [x, z] of s.rivets) {
          if (depth(s.pts, x, z) < 0.05 || holes.some((h) => depth(h, x, z) > 0)) continue; // prettier-ignore
          const r = 0.032;
          flat([[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]], 0.006, shade(col, 0.6)); // prettier-ignore
        }
      }
      for (const piece of less(pts, holes)) {
        flat(piece, -0.025, under);
        flat(piece, -THICK + 0.02, under, true);
      }
      this.edge(k, pts, -THICK + 0.02, 0, shade(b, 0.62));
    }
    for (const pts of holes) this.edge(k, pts, -THICK + 0.02, 0, shade(b, 0.5));
    // A rail round the hole, open where one steps out.
    for (const [x, z] of this.stairs[i - 1] ?? []) {
      const out = this.exit(i, [x, z]);
      const at = (t: number, y: number): [number, number, number] => [
        x + Math.sin(out + t) * (STAIR + 0.06),
        y,
        z + Math.cos(out + t) * (STAIR + 0.06),
      ];
      const ends = [0.62, TAU - 0.62];
      const ts = Array.from(
        { length: 17 },
        (_, n) => ends[0] + ((ends[1] - ends[0]) * n) / 16,
      );
      k.tube(
        "metal",
        ts.map((t) => at(t, 0.95)),
        0.035,
        IRON,
        5,
      );
      for (const [n, t] of ts.entries())
        if (n % 2 === 0) k.beam("metal", at(t, 0), at(t, 0.95), 0.03, IRON, 4);
    }
  }
  private edge(k: Kit, pts: P2[], y0: number, y1: number, col: string) {
    for (let n = 0; n < pts.length; n++) {
      const [a, b] = [pts[(n + 1) % pts.length], pts[n]];
      k.quad(
        "plain",
        [
          [a[0], y0, a[1]],
          [b[0], y0, b[1]],
          [b[0], y1, b[1]],
          [a[0], y1, a[1]],
        ],
        col,
      );
    }
  }
  /** The way one steps off a stair that comes up to floor `i`: to the middle of its room. */
  private exit(i: number, [x, z]: P2) {
    const r = this.storeys[i].rooms[0];
    return r ? Math.atan2(r.x - x, r.z - z) : 0;
  }
  private stair(k: Kit, i: number, at: P2) {
    const rise = this.storeys[i + 1].y - this.storeys[i].y;
    const steps = Math.max(8, Math.round(rise / 0.34));
    const out = this.exit(i + 1, at);
    const turns = Math.max(1, Math.round(rise / 4.8)) * TAU * 0.94;
    // Trolls stack stones, orcs and goblins nail up what there is, gnomes cast theirs in brass.
    const troll = this.people === "troll";
    if (troll) k.drum("plain", at[0], 0, at[1], 0.3, rise, 7, "#77706c");
    else k.drum("metal", at[0], 0, at[1], 0.09, rise + 0.95, 8, IRON);
    const [c0, c1] = {
      goblin: ["#7a5a4c", "#6f7f66"],
      gnome: [BRASS, "#b98a4a"],
      troll: ["#8a8478", "#77706c"],
      orc: ["#6a5a5c", "#5a4a48"],
    }[this.people];
    const high = troll ? 0.26 : 0.08;
    for (let n = 0; n < steps; n++) {
      const t = out - ((steps - 1 - n) / steps) * turns;
      const skew =
        this.people === "goblin" ? (dice(this.seed + n * 3.1) - 0.5) * 0.16 : 0;
      k.at(
        at[0],
        ((n + 1) / steps) * rise - high - 0.01,
        at[1],
        t - Math.PI / 2 + skew,
        () =>
          k.box(
            this.people === "gnome" ? "metal" : "plain",
            ...([0.53, 0, 0, 0.88, high, 0.46] as const),
            n % 2 ? c0 : c1,
          ),
      );
    }
  }
  /** Which floor each of them is on: at work where the trade is, at home where one lives, at night mostly where the beds are. */
  private spreadOut(all: DeepTied[]): number[] {
    const { storeys, known: main } = this;
    const room = storeys.map(({ rooms }) =>
      rooms.reduce(
        (n, { plan }) => n + plan.posts.length + plan.seats.length,
        0,
      ),
    );
    const of = (set: ReadonlySet<FloorKind>) =>
      storeys.flatMap((x, i) => (set.has(x.kind) ? [i] : []));
    const live = of(LIVED);
    const work =
      main < 0 ? of(WORKED) : [main, ...of(WORKED).filter((i) => i !== main)];
    this.asleep.clear();
    const out: number[] = all.map(() => -1);
    const put = (n: number, floor: number) => {
      out[n] = floor;
      room[floor]--;
    };
    const works = (p: DeepTied) => p.tie === "works" || p.tie === "keeps";
    // Those who are always in have the floors to themselves, two on each, whoever else comes and goes.
    let left = new Set(storeys.keys());
    const kin = all.flatMap((p, n) =>
      p.here && /^kin\./.test(p.id) ? [n] : [],
    );
    for (const same of Array.from({ length: 8 }, (_, n) => n % 2 === 0))
      for (const n of kin) {
        if (out[n] >= 0) continue;
        if (!left.size) left = new Set(storeys.keys());
        const mine = works(all[n]) ? work : live;
        const to = (same ? mine : [...left]).find((i) => left.has(i));
        if (to === undefined) continue;
        left.delete(to);
        put(n, to);
      }
    if (Inside.night) {
      const beds = storeys.map(
        (s) => s.things.filter((t) => RESTS.has(t.name)).length,
      );
      // Where there is no bed at all one sleeps on the floor.
      const some = beds.flatMap((n, i) => (n ? [i] : []));
      const rest = some.length ? some : live.length ? live : [storeys.length - 1]; // prettier-ignore
      const there = storeys.map(() => 0);
      // Down here it is always dark, and some are up at any hour: on a floor without beds its two go on with what they do.
      for (const n of kin)
        if (rest.includes(out[n])) {
          this.asleep.add(all[n].id);
          there[out[n]]++;
        }
      const kept = kin.some((n) => out[n] === main && !rest.includes(main));
      // Somebody minds the machine, but nobody's bed stays empty for that.
      const tired = all.filter((p) => p.here && p.tie !== "visits").length;
      let awake =
        !kept && (UP_AT_NIGHT.has(this.data.role) || this.data.role === this.id)
          ? clamp(tired - rest.length, 0, 2)
          : 0; // prettier-ignore
      all.forEach((p, n) => {
        if (!p.here || p.tie === "visits" || out[n] >= 0) return;
        if (awake && works(p) && main >= 0) {
          awake--;
          return put(n, main);
        }
        // An empty room first, and then the one with the most free beds.
        const free = (i: number) => (there[i] ? beds[i] - there[i] : 99);
        const to = rest.reduce((a, i) => (free(i) > free(a) ? i : a));
        there[to]++;
        this.asleep.add(p.id);
        put(n, to);
      });
    }
    let next = 0;
    all.forEach((p, n) => {
      if (out[n] >= 0) return;
      const home = p.tie === "lives" ? live : work;
      const list = home.length
        ? home
        : live.length
          ? live
          : [Math.max(0, main)];
      // At home one after the other goes up a floor; at work the known room fills first.
      const from = p.tie === "lives" ? next++ : 0;
      const to = list.map((_, i) => list[(from + i) % list.length]);
      put(n, to.find((i) => room[i] > 0) ?? list[0]);
    });
    return out;
  }
  /** Everybody tied to it. Asked again as the city lives on, which changes nothing when nobody moved. */
  seat(data: DeepInside): boolean {
    this.data = data;
    const key = JSON.stringify([
      Inside.night,
      ...data.people.map((p) => [p.id, p.tie, p.here, p.name, p.folk]),
    ]);
    if (!this.ready || key === this.seated) return false;
    this.seated = key;
    // The one who keeps it takes the first post, whoever else comes.
    const all = [...data.people].sort((x, y) => RANK[x.tie] - RANK[y.tie]);
    const floors = this.spreadOut(all);
    this.folk = [];
    this.storeys.forEach((it, floor) => {
      const real = (list: (p: Plan) => Stand[]) =>
        it.rooms.flatMap((r) =>
          list(r.plan).map(([x, z, face, up = 0]): Stand => {
            const [a, b] = this.place(r, x, z);
            return [a, b, face + turned(r), up * r.size];
          }),
        );
      const posts = real((p) => p.posts);
      const seats = real((p) => p.seats);
      const taken: Stand[] = [];
      const near = (a: Stand, by = 0.75) =>
        taken.some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < by);
      all.forEach((p, i) => {
        if (floors[i] !== floor) return;
        const works = p.tie === "keeps" || p.tie === "works";
        const next = () =>
          works
            ? (posts.shift() ?? seats.shift())
            : (seats.shift() ?? posts.shift());
        let stand = next();
        while (stand && near(stand)) stand = next();
        // Nobody stands in a cupboard, in somebody else or in the wall.
        const s = this.free(it, stand ?? null, near);
        taken.push(s);
        this.folk.push({
          ...{ ...p, floor, works, face: s[2] },
          at: new THREE.Vector3(s[0], it.y + (s[3] ?? 0), s[1]),
        });
      });
    });
    return true;
  }
  /** The nearest spot to that one where somebody can stand. */
  private free(
    it: Storey,
    want: Stand | null,
    near: (s: Stand, by?: number) => boolean,
  ): Stand {
    const { grid, rooms } = it;
    const r = rooms[0] ?? { x: 0, z: 0 };
    const [x, z, face, up] = want ?? [r.x, r.z + 0.8, 0, 0];
    if (want && up) return want; // in the bath, or in a big cup
    if (want && grid.free(x, z)) return want;
    let best: Stand | null = null;
    for (const by of [0.75, 0.4]) {
      let least = Infinity;
      grid.each((a, b, n) => {
        const d = Math.hypot(a - x, b - z);
        if (grid.ok[n] && d < least && !near([a, b, 0], by)) {
          least = d;
          best = [a, b, face, 0];
        }
      });
      if (best) return best;
    }
    return [x, z, face, 0];
  }
  destroy() {
    empty(this.group);
    this.group.removeFromParent();
  }
}
const empty = (g: THREE.Object3D) => {
  g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  g.clear();
};
const turned = (r: Spot) => (r.turn * Math.PI) / 2;
/** How far it is from the middle of an outline to its nearest wall. */
const broad = (pts: readonly P2[]) => {
  const [x, z] = [0, 1].map(
    (i) => pts.reduce((a, p) => a + p[i], 0) / pts.length,
  );
  return depth(pts, x, z);
};
const mixed = (a: P2, b: P2, t: number): P2 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
/** An outline without some holes, in pieces without dents. */
const less = (pts: readonly P2[], holes: readonly P2[][]): P2[][] => {
  let out: P2[][] = pts.length ? [[...pts]] : [];
  for (const hole of holes) {
    const [xs, zs] = [0, 1].map((a) => [
      Math.min(...hole.map((p) => p[a])),
      Math.max(...hole.map((p) => p[a])),
    ]);
    out = out.flatMap((one) => {
      const apart = ([lo, hi]: number[], a: 0 | 1) =>
        one.every((p) => p[a] <= lo) || one.every((p) => p[a] >= hi);
      if (apart(xs, 0) || apart(zs, 1)) return [one];
      const kept: P2[][] = [];
      let rest = one;
      for (let i = 0; i < hole.length && rest.length; i++) {
        const [a, b] = [hole[i], hole[(i + 1) % hole.length]];
        const side = (p: P2) =>
          (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
        const cut = clip(rest, (p) => -side(p), mixed);
        if (cut.length && Math.abs(areaOf(cut)) > 1e-4) kept.push(cut);
        rest = clip(rest, side, mixed);
      }
      return kept;
    });
  }
  return out;
};
/** Takes the squares of a floor on which something stands. */
const block = (g: Grid, pos: readonly number[]) => {
  for (let i = 0; i < pos.length; i += 9) {
    const ys = [pos[i + 1], pos[i + 4], pos[i + 7]];
    if (Math.max(...ys) < 0.14 || Math.min(...ys) > 1.75) continue;
    const [ax, az, bx, bz, cx, cz] = [
      pos[i],
      pos[i + 2],
      pos[i + 3],
      pos[i + 5],
      pos[i + 6],
      pos[i + 8],
    ];
    const long = Math.max(
      Math.hypot(bx - ax, bz - az),
      Math.hypot(cx - ax, cz - az),
      Math.hypot(cx - bx, cz - bz),
    );
    const n = Math.ceil(long / 0.2) + 1;
    for (let p = 0; p <= n; p++)
      for (let q = 0; q <= n - p; q++) {
        const at = g.index(
          ax + ((bx - ax) * p + (cx - ax) * q) / n,
          az + ((bz - az) * p + (cz - az) * q) / n,
        );
        if (at >= 0) g.ok[at] = 0;
      }
  }
};
/**
 * Where the stairs go up from each floor. They stay on the same spot for as many floors as they can,
 * by the wall at the back, and leave the known room its space. A part of the building with no other
 * way up, such as the second tower of a gate, has its own.
 */
function stairsOf(grids: Grid[], main: number, broken: boolean): P2[][] {
  const out: P2[][] = [];
  const both = grids.slice(1).map((g, i) => {
    const m = g.copy();
    for (let n = 0; n < m.ok.length; n++) m.ok[n] &= grids[i].ok[n];
    return m.shrink(ROUND_STAIR);
  });
  both.forEach((g, i) => {
    // The supper house hangs from a crane: nobody climbs from its highest room to the way in.
    const parts = broken && i === both.length - 1 ? [] : piecesOf(g);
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
          // Far from the middle, to the left and to the back.
          const worth =
            Math.min(runs, 12) * 2.2 -
            x * 0.9 -
            z * 1.1 +
            (main === i || main === i + 1 ? Math.hypot(x, z) * 0.3 : 0);
          if (worth > most) [most, best] = [worth, [x, z]];
        }
        return best;
      }),
    );
  });
  return out;
}
/** The parts of a floor that don't hang together, the biggest first. */
function piecesOf(g: Grid): Set<number>[] {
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
      for (const m of [
        i ? n - 1 : -1,
        i < g.nx - 1 ? n + 1 : -1,
        n - g.nx,
        n + g.nx,
      ])
        if (m >= 0 && m < g.ok.length && g.ok[m] && !seen[m]) {
          seen[m] = 1;
          heap.push(m);
        }
    }
    out.push(part);
  }
  return out.sort((p, q) => q.size - p.size);
}
/** What one sleeps in, or on. */
const RESTS: ReadonlySet<string> = new Set([
  ...["bed", "hammock", "sleeping heap", "bunk bed", "cupboard bed"],
  ...["box bed", "stone bed"],
]);
/** Where somebody is up at night. The machines of the places never stop, either. */
const UP_AT_NIGHT: ReadonlySet<string> = new Set([
  ...["watch", "port", "pump", "bed", "heal"],
]);
const RANK: Record<DeepTied["tie"], number> = {
  keeps: 0,
  owns: 1,
  works: 2,
  lives: 3,
  visits: 4,
};

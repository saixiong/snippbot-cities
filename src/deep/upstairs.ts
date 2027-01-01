/**
 * The rooms over and under the one a building is known for: cook pits, sleeping rooms, stockrooms, lofts.
 * Each fits the floor it is given, `w` wide and `d` deep, and differs with the people, the house and the floor.
 *
 * A turret and a hall get the same recipe, so nothing here has a fixed spot. A recipe says what goes where, the most
 * important first ("a pit in the middle, shelves at the back"); `Setter` measures each piece as it is drawn, puts it
 * where it fits, keeps a way free in front of it, and leaves it out when there is no space.
 */
import { clamp, dice } from "./base";
import type { FloorKind } from "./floors";
import * as g from "./gear";
import * as h from "./gear2";
import type { Base, Stand } from "./inside";
import { Kit, type Stuff, type V3 } from "./kit";
import type { Folk } from "./stone";

export interface Upper {
  w: number;
  d: number;
  /** 1 or -1: which way round the room is */
  s: number;
  seed: number;
  folk: Folk;
  /** the trade and the name of the house, for what it stores and makes */
  words: string;
}
export interface Furnished {
  posts: Stand[];
  seats: Stand[];
  draw(k: Kit): void;
}
type Upstairs = Exclude<FloorKind, "main">;
/** What one walks on, where it isn't left to the house. */
export const FLOOR: Partial<Record<FloorKind, Base>> = {
  // Where something drips, burns or falls down.
  ...{ cookpit: "slabs", boiler: "plates", gears: "plates", scrub: "slabs" },
  ...{ casks: "slabs", larder: "slabs", drying: "slabs", vault: "plates" },
  ...{ fungus: "slabs", sick: "slabs", stock: "planks", bench: "plates" },
  // Where one takes off one's boots, or could.
  ...{ den: "hides", nest: "hides", lodge: "planks", bunks: "planks" },
  ...{ loft: "planks", landing: "planks", mess: "planks", lesson: "planks" },
  ...{ scrolls: "planks", plans: "planks", trophy: "hides", drums: "hides" },
  ...{ armoury: "plates", lookout: "plates" },
};

// ── setting things down ──────────────────────────────────────────────
const PI = Math.PI;
const FOLK: readonly Folk[] = ["goblin", "gnome", "troll", "orc"];
/** How wide a way has to be, and how high things are that nobody bumps into. */
const WAY = 0.9;
const HEAD = 1.7;
type Piece = (k: Kit, n: number) => void;
type Side = "back" | "left" | "right" | "front";
interface Block {
  lo: V3;
  hi: V3;
}
type Rect = [x0: number, z0: number, x1: number, z1: number];
interface Item {
  x: number;
  z: number;
  yaw: number;
  n: number;
  draw: Piece;
  boxes: Block[];
  /** what stays free in front of it, and all round it */
  zone: Rect | null;
  ring: number;
  /** somebody works at it */
  work: boolean;
}
/** Draws nothing and remembers how much space it would have taken. */
class Tape extends Kit {
  boxes: Block[] = [];
  private one: Block | null = null;
  override tri(_: Stuff, pts: V3[]) {
    if (!this.one) return this.thing("", () => this.tri(_, pts));
    const { lo, hi } = this.one;
    for (const v of pts) {
      const p = this.to(v);
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], p[i]);
        hi[i] = Math.max(hi[i], p[i]);
      }
    }
  }
  override thing(_: string, draw: () => void) {
    if (this.one) return draw();
    this.one = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
    draw();
    this.boxes.push(this.one);
    this.one = null;
  }
}
const meets = (a: Rect, b: Rect, gap: number) =>
  a[0] < b[2] + gap &&
  b[0] < a[2] + gap &&
  a[1] < b[3] + gap &&
  b[1] < a[3] + gap;
const under = (b: Block): Rect => [b.lo[0], b.lo[2], b.hi[0], b.hi[2]];
const YAW: Record<Side, number> = {
  ...{ back: 0, left: PI / 2, right: -PI / 2, front: PI },
};

class Setter {
  readonly w: number;
  readonly d: number;
  readonly folk: Folk;
  readonly area: number;
  /** what the house makes or sells */
  readonly ware: g.Ware;
  private items: Item[] = [];
  private rugs: Item[] = [];
  private lamps: Item[] = [];
  /** the last thing that went into the middle */
  private last: Item | null = null;
  constructor(readonly u: Upper) {
    ({ w: this.w, d: this.d, folk: this.folk } = u);
    this.area = u.w * u.d;
    this.ware = g.wareOf(u.words);
  }
  q(n: number) {
    return dice(this.u.seed * 0.37 + n * 3.3 + 0.7);
  }
  is(...folk: Folk[]) {
    return folk.includes(this.folk);
  }
  /** One of several, the same one every time. */
  one<T>(list: readonly T[], n: number): T {
    return list[Math.floor(this.q(n) * list.length) % list.length];
  }
  get big() {
    return this.area > 40;
  }
  private measure(draw: Piece, yaw: number, n: number): Block[] {
    const t = new Tape();
    t.folk = FOLK.indexOf(this.folk) + 1;
    t.seed = this.u.seed + n * 0.618;
    t.at(0, 0, 0, yaw, () => draw(t, t.seed));
    return t.boxes.filter((b) => b.hi[0] > b.lo[0] - 1);
  }
  private moved(boxes: Block[], x: number, z: number): Block[] {
    return boxes.map(({ lo, hi }) => ({
      lo: [lo[0] + x, lo[1], lo[2] + z],
      hi: [hi[0] + x, hi[1], hi[2] + z],
    }));
  }
  /** Whether it can stand there without being in anybody's way. */
  private fits(boxes: Block[], zone: Rect | null, ring: number) {
    const [a, b] = [this.w / 2 + 0.02, this.d / 2 + 0.02];
    for (const x of boxes) {
      const r = under(x);
      if (r[0] < -a || r[2] > a || r[1] < -b || r[3] > b) return false;
      // One looks in from above and in front: nothing tall there.
      if (x.hi[1] > 1.3 && x.lo[1] < HEAD && r[3] > b - Math.min(1, b * 0.36))
        return false;
    }
    if (zone && (zone[0] < -a || zone[2] > a || zone[1] < -b || zone[3] > b))
      return false;
    for (const o of this.items) {
      const gap = Math.max(ring, o.ring);
      for (const p of o.boxes) {
        const low = p.lo[1] < HEAD;
        const r = under(p);
        if (zone && low && meets(zone, r, 0)) return false;
        for (const x of boxes) {
          if (low && x.lo[1] < HEAD) {
            if (meets(under(x), r, gap || 0.05)) return false;
          } else if (
            x.lo[1] < p.hi[1] &&
            p.lo[1] < x.hi[1] &&
            meets(under(x), r, 0.05)
          )
            return false;
        }
      }
      if (o.zone)
        for (const x of boxes)
          if (x.lo[1] < HEAD && meets(under(x), o.zone, 0)) return false;
    }
    return true;
  }
  /** With its back to a wall: near `t`, from -1 to 1 along it, or close to what stands there already. */
  wall(
    side: Side,
    draw: Piece,
    t?: number,
    o: { gap?: number; work?: boolean } = {},
  ) {
    if (this.u.s < 0 && (side === "left" || side === "right"))
      side = side === "left" ? "right" : "left";
    const at = t !== undefined && side !== "left" && side !== "right";
    const want = at ? t! * this.u.s : t;
    const n = this.items.length + 1;
    const yaw = YAW[side];
    const size = this.measure(draw, yaw, n);
    if (!size.length) return false;
    const all: Rect = [
      Math.min(...size.map((b) => b.lo[0])),
      Math.min(...size.map((b) => b.lo[2])),
      Math.max(...size.map((b) => b.hi[0])),
      Math.max(...size.map((b) => b.hi[2])),
    ];
    if (side === "front" && size.some((b) => b.hi[1] > 1.05)) return false;
    const [a, b] = [this.w / 2, this.d / 2];
    const along = side === "back" || side === "front" ? 0 : 1;
    const half = along ? b : a;
    const [from, to] = [-half - all[along], half - all[along + 2]];
    if (to < from) return false;
    const fixed = {
      ...{ back: -b - all[1], front: b - all[3] },
      ...{ left: -a - all[0], right: a - all[2] },
    }[side];
    const spots: [number, number][] = [];
    const steps = Math.ceil((to - from) / 0.12) + 1;
    for (let i = 0; i < steps; i++) {
      const p = steps > 1 ? from + ((to - from) * i) / (steps - 1) : from;
      const mid = p + (all[along] + all[along + 2]) / 2;
      spots.push([
        p,
        want !== undefined
          ? Math.abs(mid - want * (half - 0.4))
          : this.close(p + all[along], p + all[along + 2], along, side),
      ]);
    }
    spots.sort((p, q) => p[1] - q[1]);
    for (const [p] of spots) {
      const [x, z] = along ? [fixed, p] : [p, fixed];
      const boxes = this.moved(size, x, z);
      const r: Rect = [all[0] + x, all[1] + z, all[2] + x, all[3] + z];
      const zone: Rect =
        side === "back"
          ? [r[0] + 0.05, r[3], r[2] - 0.05, r[3] + WAY]
          : side === "front"
            ? [r[0] + 0.05, r[1] - WAY, r[2] - 0.05, r[1]]
            : side === "left"
              ? [r[2], r[1] + 0.05, r[2] + WAY, r[3] - 0.05]
              : [r[0] - WAY, r[1] + 0.05, r[0], r[3] - 0.05];
      // A second bed stands a little away from the first.
      const wide = o.gap ?? 0;
      const test = wide
        ? boxes.map(
            ({ lo, hi }): Block => ({
              lo: along
                ? [lo[0], lo[1], Math.max(-half, lo[2] - wide)]
                : [Math.max(-half, lo[0] - wide), lo[1], lo[2]],
              hi: along
                ? [hi[0], hi[1], Math.min(half, hi[2] + wide)]
                : [Math.min(half, hi[0] + wide), hi[1], hi[2]],
            }),
          )
        : boxes;
      if (!this.fits(test, zone, 0)) continue;
      this.items.push({
        ...{ x, z, yaw, n, draw, boxes, zone, ring: 0 },
        work: !!o.work,
      });
      return true;
    }
    return false;
  }
  /** From there to the next thing on the same wall, or to its corner. */
  private close(from: number, to: number, along: number, side: Side) {
    const [a, b] = [this.w / 2, this.d / 2];
    const half = along ? b : a;
    let best = Math.min(from + half, half - to);
    for (const o of this.items)
      for (const p of o.boxes) {
        const near = {
          ...{ back: p.lo[2] < -b + 0.3, front: p.hi[2] > b - 0.3 },
          ...{ left: p.lo[0] < -a + 0.3, right: p.hi[0] > a - 0.3 },
        }[side];
        if (!near || p.lo[1] > HEAD) continue;
        const i = along ? 2 : 0;
        for (const gap of [from - p.hi[i], p.lo[i] - to])
          if (gap >= 0) best = Math.min(best, gap);
      }
    return best;
  }
  back(draw: Piece, t?: number, work = false) {
    return this.wall("back", draw, t, { work });
  }
  /** On both side walls. */
  sides(draw: Piece, t?: number, work = false) {
    const a = this.wall("left", draw, t, { work });
    return this.wall("right", draw, t, { work }) || a;
  }
  /** Free in the room, with a way all round it. `x` and `z` go from -1 to 1. */
  mid(
    draw: Piece,
    x = 0,
    z = 0,
    o: { yaw?: number; far?: number; work?: boolean; ring?: number } = {},
  ) {
    const yaw = o.yaw ?? 0;
    const n = this.items.length + 1;
    const size = this.measure(draw, yaw, n);
    if (!size.length) return false;
    const ring = o.ring ?? WAY;
    const [cx, cz] = [
      Math.min(...size.map((b) => b.lo[0])) +
        Math.max(...size.map((b) => b.hi[0])),
      Math.min(...size.map((b) => b.lo[2])) +
        Math.max(...size.map((b) => b.hi[2])),
    ];
    // In a small room the middle is all there is, so it goes to the front and leaves the wall at the back free.
    const small = this.area < 19;
    const [wx, wz] = [
      ((small ? x + 0.7 : x) * this.u.s * this.w) / 2 - cx / 2,
      ((small ? 1 : z) * this.d) / 2 - cz / 2,
    ];
    const far = small ? 2.6 : (o.far ?? 1.3);
    const spots: V3[] = [];
    for (let i = -8; i <= 8; i++)
      for (let j = -8; j <= 8; j++) {
        const e = Math.hypot(i, j) / 8;
        if (e <= 1) spots.push([wx + i * 0.125 * far, wz + j * 0.125 * far, e]);
      }
    spots.sort((p, q) => p[2] - q[2]);
    // The open side is where people look in, so nothing tall stands there.
    const tall = !small && Math.max(...size.map((b) => b.hi[1])) > 1.95;
    for (const [px, pz] of spots) {
      if (tall && pz > this.d * 0.24) continue;
      const boxes = this.moved(size, px, pz);
      if (!this.fits(boxes, null, ring)) continue;
      this.last = {
        ...{ x: px, z: pz, yaw, n, draw, boxes, zone: null, ring },
        work: !!o.work,
      };
      this.items.push(this.last);
      return true;
    }
    return false;
  }
  /** Hangs over the last thing in the middle, or where it's told. */
  over(draw: Piece, x?: number, z?: number, yaw = 0) {
    const n = 60 + this.items.length;
    const size = this.measure(draw, yaw, n);
    const l = this.last;
    const [px, pz] =
      x === undefined && l
        ? [l.x, l.z]
        : [((x ?? 0) * this.u.s * this.w) / 2, ((z ?? 0) * this.d) / 2];
    for (const [i, j] of [
      [0, 0],
      [0, -0.5],
      [0.5, 0],
      [-0.5, 0],
      [0, 0.5],
      [0, -1],
    ]) {
      const boxes = this.moved(size, px + i, pz + j);
      if (!this.fits(boxes, null, 0)) continue;
      this.items.push({
        ...{ x: px + i, z: pz + j, yaw, n, draw, boxes, zone: null, ring: 0 },
        work: false,
      });
      return true;
    }
    return false;
  }
  /** Under the last thing in the middle, or in the middle of the room; no bigger than there is floor. */
  rug(w = 3, d = 2.2, x?: number, z?: number) {
    const l = x === undefined ? this.last : null;
    const [px, pz] = l
      ? [l.x, l.z]
      : [((x ?? 0) * this.u.s * this.w) / 2, ((z ?? 0) * this.d) / 2];
    const [a, b] = [
      Math.min(w, (this.w / 2 - Math.abs(px)) * 2 - 0.1),
      Math.min(d, (this.d / 2 - Math.abs(pz)) * 2 - 0.1),
    ];
    if (Math.min(a, b) < 0.9) return;
    // Nobody has met an animal three times as long as it is wide.
    const most = this.is("troll") ? Math.min(a, b) * 1.6 : 99;
    const draw: Piece = (k) =>
      g.rug(k, Math.min(a, most) * 0.94, Math.min(b, most) * 0.94);
    const boxes = this.moved(this.measure(draw, 0, 0), px, pz);
    if (
      this.rugs.some((r) =>
        r.boxes.some((p) => boxes.some((q) => meets(under(p), under(q), 0))),
      )
    )
      return;
    this.rugs.push({
      ...{ x: px, z: pz, yaw: 0, n: this.rugs.length, draw, boxes },
      ...{ zone: null, ring: 0, work: false },
    });
  }
  /** More groups for the middle, for as long as there is floor to walk on. */
  more(list: Piece[], most = 3) {
    if (this.area < 26 || !list.length) return;
    // A hall gets a second row, or everybody would stand at the back of it.
    const all = most + (this.area > 60 ? 2 : 0) + (this.area > 90 ? 3 : 0);
    const wide = this.w > 10 ? 0.62 : 0.52;
    let i = 0;
    for (const [x, z] of [
      ...[
        [-wide, 0],
        [wide, 0],
        [-wide, 0.68],
        [wide, 0.68],
      ],
      ...[
        [0, 0.72],
        [-0.3, 0.7],
        [0.3, 0.7],
        [0, -0.3],
      ],
      ...[
        [-wide, -0.35],
        [wide, -0.35],
      ],
    ]) {
      if (i >= all) return;
      for (let n = 0; n < list.length; n++)
        if (this.mid(list[(i + n) % list.length], x, z, { far: 0.9 })) {
          i++;
          break;
        }
    }
  }
  /** Along whatever is still bare: tall things at the back and the sides, low ones in front. */
  fill(list: Piece[]) {
    const most = Math.round(7 + this.area * 0.23);
    const share = { back: 0.94, left: 0.8, right: 0.8, front: 0.5 };
    const used = new Map<Piece, number>();
    let i = Math.floor(this.q(91) * list.length);
    for (const side of ["back", "right", "left", "front"] as const) {
      let miss = 0;
      const here = new Set<Piece>();
      while (
        miss < list.length &&
        this.items.length < most &&
        this.taken(side) < share[side]
      ) {
        const p = list[i++ % list.length];
        if (!here.has(p) && (used.get(p) ?? 0) < 2 && this.wall(side, p)) {
          here.add(p);
          used.set(p, (used.get(p) ?? 0) + 1);
          miss = 0;
        } else miss++;
      }
    }
  }
  /** How much of a wall has something before it. */
  private taken(side: Side) {
    const real =
      this.u.s < 0 && side === "left"
        ? "right"
        : this.u.s < 0 && side === "right"
          ? "left"
          : side;
    const [a, b] = [this.w / 2, this.d / 2];
    let sum = 0;
    for (const { boxes } of this.items)
      for (const { lo, hi } of boxes) {
        if (lo[1] > HEAD) continue;
        if (real === "back" && lo[2] < -b + 0.3) sum += hi[0] - lo[0];
        if (real === "front" && hi[2] > b - 0.3) sum += hi[0] - lo[0];
        if (real === "left" && lo[0] < -a + 0.3) sum += hi[2] - lo[2];
        if (real === "right" && hi[0] > a - 0.3) sum += hi[2] - lo[2];
      }
    return sum / (real === "back" || real === "front" ? this.w : this.d);
  }
  private light() {
    const lamp: Piece = (k) => g.hanging(k, 2.98, 0.34);
    const size = this.measure(lamp, 0, 0);
    const all = [...this.items, ...this.lamps];
    const at = this.big
      ? [
          [-0.45, 0],
          [0.45, 0],
        ]
      : [[0, 0]];
    for (const [fx, fz] of at)
      for (const [i, j] of [
        [0, 0],
        [0, 0.7],
        [0.6, 0],
        [-0.6, 0],
        [0, -0.7],
        [0.8, 0.8],
        [-0.8, 0.8],
      ]) {
        const [x, z] = [(fx * this.w) / 2 + i, (fz * this.d) / 2 + j];
        const boxes = this.moved(size, x, z);
        if (
          Math.abs(x) > this.w / 2 - 0.5 ||
          Math.abs(z) > this.d / 2 - 0.5 ||
          all.some((o) =>
            o.boxes.some((p) =>
              boxes.some(
                (b) => b.lo[1] < p.hi[1] && meets(under(b), under(p), 0.1),
              ),
            ),
          )
        )
          continue;
        this.lamps.push({
          ...{ x, z, yaw: 0, n: 0, draw: lamp, boxes },
          ...{ zone: null, ring: 0, work: false },
        });
        break;
      }
  }
  /** Where one can stand and also get to, as squares of the floor. */
  private free() {
    const step = 0.2;
    const [nx, nz] = [Math.floor(this.w / step), Math.floor(this.d / step)];
    const at = (n: number): [number, number] => [
      ((n % nx) + 0.5) * step - (nx * step) / 2,
      (Math.floor(n / nx) + 0.5) * step - (nz * step) / 2,
    ];
    const ok = Array.from({ length: nx * nz }, (_, n) => {
      const [x, z] = at(n);
      if (Math.abs(x) > this.w / 2 - 0.36 || Math.abs(z) > this.d / 2 - 0.36)
        return false;
      return !this.items.some((o) =>
        o.boxes.some(
          (b) =>
            b.lo[1] < 1.6 &&
            b.hi[1] > 0.13 &&
            meets([x, z, x, z], under(b), 0.34),
        ),
      );
    });
    let most: number[] = [];
    const seen = new Set<number>();
    for (let n = 0; n < ok.length; n++) {
      if (!ok[n] || seen.has(n)) continue;
      const part = [n];
      seen.add(n);
      for (const m of part)
        for (const e of [
          m % nx ? m - 1 : -1,
          (m + 1) % nx ? m + 1 : -1,
          m - nx,
          m + nx,
        ])
          if (ok[e] && !seen.has(e)) {
            seen.add(e);
            part.push(e);
          }
      if (part.length > most.length) most = part;
    }
    return most.map(at);
  }
  done(workers: number): Furnished {
    this.light();
    const free = this.free();
    const taken: [number, number][] = [];
    /** Near there, where nobody else is, looking at `to`. */
    const stand = (
      x: number,
      z: number,
      to: [number, number],
      far = 0.6,
      apart = 0.95,
    ): Stand | null => {
      let best: [number, number] | null = null;
      let least = far;
      for (const p of free) {
        const e = Math.hypot(p[0] - x, p[1] - z);
        if (
          e < least &&
          !taken.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < apart)
        )
          [best, least] = [p, e];
      }
      if (!best) return null;
      taken.push(best);
      return [best[0], best[1], Math.atan2(to[0] - best[0], to[1] - best[1])];
    };
    const middle = (i: Item): Rect => {
      const low = i.boxes.filter((b) => b.lo[1] < HEAD).map(under);
      return [
        Math.min(...low.map((r) => r[0])),
        Math.min(...low.map((r) => r[1])),
        Math.max(...low.map((r) => r[2])),
        Math.max(...low.map((r) => r[3])),
      ];
    };
    const low = this.items.filter((i) => i.boxes.some((b) => b.lo[1] < HEAD));
    const byIt = (i: Item): Stand | null => {
      const r = middle(i);
      const c: [number, number] = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
      const spots: [number, number][] = i.zone
        ? [[(i.zone[0] + i.zone[2]) / 2, (i.zone[1] + i.zone[3]) / 2]]
        : [
            [c[0], r[1] - 0.5],
            [r[0] - 0.5, c[1]],
            [r[2] + 0.5, c[1]],
            [c[0], r[3] + 0.5],
          ];
      for (const [x, z] of spots) {
        const s = stand(x, z, c);
        if (s) return s;
      }
      return null;
    };
    const posts: Stand[] = [];
    for (const i of [
      ...low.filter((i) => i.work),
      ...low.filter((i) => !i.work),
    ])
      if (posts.length < workers) {
        const s = byIt(i);
        if (s) posts.push(s);
      }
    const seats: Stand[] = [];
    const many = clamp(Math.round(this.area / 7.5), 2, 10);
    for (const round of [0, 1])
      for (const i of [
        ...low.filter((i) => !i.zone),
        ...low.filter((i) => i.zone),
      ])
        if (seats.length < many - 1 && (!round || !i.zone)) {
          const s = byIt(i);
          if (s) seats.push(s);
        }
    // The rest stand about, as far from each other as they can.
    while (seats.length < many && free.length) {
      const far = (p: [number, number]) =>
        Math.min(9, ...taken.map((t) => Math.hypot(t[0] - p[0], t[1] - p[1])));
      const p = free.reduce((a, b) => (far(b) > far(a) ? b : a));
      const s = far(p) > 0.8 ? stand(p[0], p[1], [0, 0], 0.1, 0.79) : null;
      if (!s) break;
      seats.push(s);
    }
    const all = [...this.rugs, ...this.items, ...this.lamps];
    const seed = this.u.seed;
    return {
      ...{ posts, seats },
      draw(k) {
        const was = k.seed;
        for (const i of all) {
          k.seed = seed + i.n * 0.618;
          k.at(i.x, 0, i.z, i.yaw, () => i.draw(k, k.seed));
        }
        k.seed = was;
      },
    };
  }
}

// ── things that go together ──────────────────────────────────────────
const troll = (k: Kit) => k.folk === 3;
type Seat = (k: Kit) => void;
/** A table with seats on both long sides, and something on it. */
const tableSet =
  (w: number, n: number, seat: Seat, on: g.Ware = g.loaf): Piece =>
  (k, m) => {
    g.table(k, w, 0.95);
    k.thing("table", () => {
      for (let i = 0; i < Math.floor(w / 0.5); i++) {
        const x = -w / 2 + 0.3 + i * 0.5;
        if (i % 2) g.mug(k, x, 0.84, dice(m + i) > 0.5 ? 0.24 : -0.24);
        else on(k, x, 0.84, 0, m + i);
      }
    });
    const out = troll(k) ? 0.95 : 0.86;
    for (let i = 0; i < n; i++)
      for (const z of [-1, 1])
        k.at(-w / 2 + ((i + 0.5) * w) / n, 0, z * out, z < 0 ? 0 : PI, () =>
          seat(k),
        );
  };
/** Something round with seats to the left, the right, behind it and before it. */
const ringSet =
  (what: Piece, r: number, n: number, seat: Seat): Piece =>
  (k, m) => {
    what(k, m);
    for (const a of [PI / 2, -PI / 2, PI, 0].slice(0, n))
      k.at(Math.sin(a) * r, 0, Math.cos(a) * r, a + PI, () => seat(k));
  };
const roundTable =
  (r: number, on: g.Ware): Piece =>
  (k, m) => {
    g.round(k, r);
    k.thing("small table", () => {
      on(k, 0, 0.8, 0, m);
      g.mug(k, r * 0.55, 0.8, 0.1);
      g.mug(k, -r * 0.5, 0.8, 0.16);
    });
  };
/** Two benches and two stools round the pit. */
const firePlace =
  (r = 0.72, stools = true): Piece =>
  (k) => {
    g.hearth(k, r);
    for (const z of [-1, 1])
      k.at(0, 0, z * (r + 0.72), z < 0 ? 0 : PI, () => g.bench(k, r * 2.3));
    if (stools)
      for (const x of [-1, 1])
        k.at(x * (r * 1.2 + 0.62), 0, 0, 0, () => g.stool(k));
  };
const beside =
  (a: Piece, b: Piece, x: number, z = 0): Piece =>
  (k, n) => {
    a(k, n);
    k.at(x, 0, z, 0, () => b(k, n + 1));
  };
const stool: Seat = (k) => g.stool(k);
const chair: Seat = (k) => g.chair(k);
const soft: Seat = (k) => g.armchair(k);
const pads: Seat = (k) => h.cushions(k, 0.5);
const NONE: g.Ware = () => {};
/** A workbench whose tool board has legs, for where the wall is round. */
const bench = (k: Kit, w: number, ware: g.Ware, n: number) =>
  k.thing("workbench", () => {
    g.workbench(k, w, ware, n);
    const { dark } = g.styleOf(k);
    for (const x of [-0.42, 0.42])
      k.box("plain", x * w, 0, -0.44, 0.08, 1.98, 0.07, dark);
  });
/** The shaft from the street with a machine on every second wheel. */
const shaftWork =
  (w: number, many: number): Piece =>
  (k) => {
    h.lineShaft(k, w);
    for (let i = 0; i < many; i++)
      k.at(((i + 0.5) / many - 0.5) * (w - 0.4), 0, 0, 0, () =>
        h.beltWheel(k, i),
      );
  };

// What is in every other house, so that a list below stays short.
const lamp: Piece = (k) => g.lamp(k);
const barrel: Piece = (k) => g.barrel(k);
const sack: Piece = (k) => g.sack(k);
const chest: Piece = (k) => g.chest(k);
const locker: Piece = (k) => g.locker(k);
const benchy: Piece = (k) => g.bench(k, 1.5);
const cap: Piece = (k, n) => g.potted(k, 0.98, n);
const crates: Piece = (k, n) => g.crates(k, n, 3);
const twoCrates: Piece = (k, n) => g.crates(k, n, 2);
const crystal: Piece = (k, n) => g.crystal(k, 0.95, n);
const chairs: Piece = (k) => g.chair(k);
const shelf =
  (ware: g.Ware, w = 1.6, high = 2.1): Piece =>
  (k, n) =>
    g.shelves(k, w, high, ware, n);

// ── the rooms ────────────────────────────────────────────────────────
type Recipe = (r: Setter) => void;
/** A bed after the custom of the house, and what else they sleep in there. */
const bedOf = (r: Setter): [Piece, Piece] =>
  ({
    goblin: [(k) => h.heap(k, 0.85), (k) => g.hammock(k)] as [Piece, Piece],
    gnome: [(k) => h.bunk(k), (k) => h.cupboardBed(k)] as [Piece, Piece],
    troll: [(k) => h.bunk(k), (k) => g.bed(k)] as [Piece, Piece],
    orc: [(k) => g.bed(k), (k) => h.bunk(k)] as [Piece, Piece],
  })[r.folk];
/** What stands by the bed of a goblin, a gnome, a troll or an orc. */
const byBed = (r: Setter): Piece[] =>
  ({
    goblin: [chest, crates, sack, (k: Kit) => h.towels(k), lamp],
    gnome: [
      locker,
      shelf(g.book, 1.2),
      chest,
      lamp,
      (k: Kit) => h.pegs(k, 1.3),
    ],
    troll: [chest, crystal, locker, (k: Kit) => g.stool(k), lamp],
    orc: [
      (k: Kit, n: number) => g.rack(k, 1.5, n),
      (k: Kit) => g.armour(k),
      chest,
      locker,
      lamp,
    ],
  })[r.folk] as Piece[];

const RECIPES: Record<Upstairs, readonly Recipe[]> = {
  hall: [
    (r) => {
      r.back((k) => h.pegs(k, r.w > 5 ? 2.1 : 1.5), 0);
      r.mid(roundTable(0.5, g.lampling), 0, 0.15);
      r.rug(3.2, 2.4);
      r.sides(benchy, 0);
      r.back((k, n) => h.posted(k, 1.4, n), 1);
      r.back((k, n) => h.standard(k, n), -1);
      r.more(
        [(k, n) => ringSet(roundTable(0.45, g.book), 0.85, 2, stool)(k, n)],
        2,
      );
      r.fill([(k, n) => h.brollies(k, n), cap, locker, lamp, chest]);
    },
    (r) => {
      // Somebody sits here who wants to know where you are going.
      r.back((k) => h.highDesk(k), 0.1, true);
      r.wall("left", (k) => h.pegs(k, 1.5), 0);
      r.back((k) => h.tubes(k, 1.1), -0.8);
      r.wall("right", benchy, 0.2);
      r.rug(1.5, r.d * 0.7, 0.05, 0.25);
      r.more([(k) => g.bench(k, 1.8)], 2);
      r.fill([
        lamp,
        (k, n) => h.brollies(k, n),
        trunksOf,
        cap,
        (k, n) => h.posted(k, 1.3, n),
      ]);
    },
    (r) => {
      r.back((k, n) => h.standard(k, n), -0.45);
      r.back((k, n) => h.standard(k, n), 0.45);
      r.back((k) => g.gong(k, 0.5), 0);
      r.mid((k) => h.warmPipe(k, 0.24), 0, 0.1);
      r.sides((k) => h.pegs(k, 1.5), 0);
      r.more([(k) => g.bench(k, 1.7)], 3);
      r.fill([
        (k) => g.armour(k),
        chest,
        (k, n) => h.brollies(k, n),
        lamp,
        barrel,
      ]);
    },
  ],
  cookpit: [
    (r) => {
      // The pit is in the middle, everybody round it, and dinner over their heads.
      r.mid(firePlace(r.area > 24 ? 0.75 : 0.55, r.area > 24), 0, 0.1, {
        work: true,
      });
      r.over((k) => h.overfire(k, 0.72));
      r.back(shelf(g.jar, 1.7), -0.5);
      r.back((k) => h.lavaRun(k, 1.8), 0.5, true);
      r.more(
        [(k, n) => ringSet(roundTable(0.55, g.loaf), 0.95, 3, stool)(k, n)],
        2,
      );
      r.fill([
        barrel,
        sack,
        (k, n) => h.cheeses(k, 1.2, n),
        (k) => h.vat(k, 0.5),
        (k) => h.mugRack(k),
        crates,
      ]);
    },
    (r) => {
      r.mid((k) => h.cauldron(k, r.big ? 0.72 : 0.56), -0.2, 0, { work: true });
      r.over((k, n) => h.hams(k, 1.6, n), 0.4, -0.35);
      r.back((k) => g.stove(k, 1.6), 0.4, true);
      r.back((k) => h.foodLift(k), -1);
      r.wall("right", (k) => g.counter(k, 1.7, g.loaf), 0);
      r.more([tableSet(1.8, 2, stool)], 2);
      r.fill([
        shelf(g.bottle, 1.4),
        sack,
        barrel,
        (k) => h.mugRack(k),
        (k) => h.vat(k, 0.5),
        twoCrates,
      ]);
    },
    (r) => {
      // One long run of lava to cook on, and one long table to wait at.
      r.back((k) => h.lavaRun(k, Math.min(3.4, r.w * 0.45)), -0.2, true);
      r.mid(
        tableSet(
          clamp(r.w * 0.36, 1.4, 3),
          r.w > 7 ? 3 : 2,
          r.is("troll") ? stool : chair,
        ),
        0,
        0.3,
      );
      r.over((k, n) => h.hams(k, 2, n));
      r.wall("left", (k, n) => h.cheeses(k, 1.3, n), 0);
      r.wall("right", shelf(g.jar, 1.5), 0);
      r.more([(k) => h.cauldron(k, 0.55), (k) => g.hearth(k, 0.55)], 2);
      r.fill([
        (k) => h.vat(k, 0.48),
        sack,
        (k) => g.basin(k),
        barrel,
        (k) => h.mugRack(k),
        crates,
      ]);
    },
  ],
  den: [
    (r) => {
      // The pipe is warm day and night, so that is where the chairs are.
      r.mid(
        ringSet(
          (k) => h.warmPipe(k, 0.3),
          r.is("troll") ? 1.25 : 1.15,
          r.area > 22 ? 4 : 2,
          r.is("goblin") ? pads : soft,
        ),
        0,
        0.05,
      );
      r.rug(3.8, 3.4);
      r.back(
        shelf(r.is("gnome") ? g.book : r.is("orc") ? g.blade : g.jar, 1.8),
        -0.6,
      );
      r.back((k) => h.windowSeat(k, 1.9), 0.5);
      r.more([(k, n) => ringSet((k) => h.game(k), 0.92, 2, stool)(k, n)], 2);
      r.fill([
        cap,
        chest,
        lamp,
        (k) => h.mugRack(k),
        (k, n) => g.trophy(k, n),
        crystal,
      ]);
    },
    (r) => {
      // A fire, and things to lie on round it.
      r.mid(
        ringSet(
          (k) => g.hearth(k, 0.55),
          1.4,
          4,
          r.is("troll", "goblin") ? pads : stool,
        ),
        -0.1,
        0.1,
      );
      r.rug(4, 3.6);
      r.back((k) => h.cupboardBed(k), 0.7);
      r.wall("left", (k) => g.bench(k, 1.7), 0);
      r.back((k) => g.cask(k, 0.42), -0.8);
      r.more(
        [(k, n) => ringSet(roundTable(0.45, g.bottle), 0.95, 2, soft)(k, n)],
        2,
      );
      r.fill([
        shelf(g.bottle, 1.3),
        (k, n) => g.trophy(k, n),
        lamp,
        (k) => h.mugRack(k),
        chest,
        cap,
      ]);
    },
    (r) => {
      r.back((k) => h.windowSeat(k, clamp(r.w * 0.4, 1.7, 2.8)), 0);
      r.mid(
        ringSet((k) => h.game(k), 1.05, 2, soft),
        0,
        0.3,
      );
      r.rug(3.4, 2);
      r.sides(shelf(r.is("gnome", "goblin") ? g.book : g.lampling, 1.4), 0);
      r.back((k) => h.horn(k), 1);
      r.more(
        [
          ringSet((k) => h.game(k), 0.92, 2, stool),
          (k, n) =>
            beside((k) => g.armchair(k), roundTable(0.32, g.book), 1)(k, n),
        ],
        3,
      );
      r.fill([
        cap,
        lamp,
        (k) => h.coil(k, 1.3),
        chest,
        (k) => g.drums(k),
        crystal,
      ]);
    },
  ],
  bunks: [
    (r) => {
      // Side by side along the back.
      const [one, two] = bedOf(r);
      const many = clamp(Math.floor(r.w / 2.3), 1, 4);
      for (let i = 0; i < many; i++)
        r.wall(
          "back",
          i % 2 && r.big ? two : one,
          many > 1 ? -1 + (i * 2) / (many - 1) : -0.6,
          { gap: r.w > 5 ? 0.4 : 0 },
        );
      r.rug(r.w * 0.5, 1.6, 0, 0.5);
      if (r.big)
        r.mid(ringSet(roundTable(0.42, g.lampling), 0.85, 2, stool), 0.2, 0.5);
      r.more(
        [(k, n) => ringSet((k) => h.game(k), 0.92, 2, stool)(k, n), two],
        1,
      );
      r.fill(byBed(r));
    },
    (r) => {
      // Heads to the side walls, and the way between their feet.
      const [one, two] = bedOf(r);
      const n = clamp(Math.floor(r.d / 2.2), 1, 3);
      for (let i = 0; i < n; i++)
        for (const [side, bed] of [
          ["left", two],
          ["right", one],
        ] as const)
          r.wall(side, bed, n > 1 ? -1 + (i * 2) / (n - 1) : -0.4, {
            gap: 0.3,
          });
      r.back(byBed(r)[0], 0);
      r.back(shelf(r.is("orc") ? g.boot : g.book, 1.2), -0.4);
      r.mid((k) => h.warmPipe(k, 0.24), 0, 0.3, { far: 0.8 });
      r.rug(1.5, r.d * 0.6, 0, 0.3);
      r.more(
        [(k, n) => ringSet((k) => h.game(k), 0.92, 2, stool)(k, n), chest],
        1,
      );
      r.fill(byBed(r));
    },
    (r) => {
      const [one] = bedOf(r);
      if (r.is("goblin")) {
        // One heap for all, and pipes for whoever kicks.
        r.mid(
          (k) => h.heap(k, clamp(Math.min(r.w, r.d) * 0.26, 0.8, 1.6)),
          0,
          0.1,
        );
        r.back((k) => h.cupboardBed(k), -0.5);
        r.back((k) => h.cupboardBed(k), 0.6);
        r.more([(k) => h.heap(k, 0.9), (k) => g.hammock(k)], 3);
      } else {
        r.back((k) => h.cupboardBed(k), -0.7);
        r.back((k) => h.cupboardBed(k), 0.7);
        r.sides((k) => h.cupboardBed(k), 0.2);
        r.mid(
          ringSet((k) => h.coil(k, 0.9), 0.95, r.is("troll") ? 2 : 4, stool),
          0,
          0.2,
        );
        r.rug(2.8, 2.2);
        r.more(
          [
            (k, n) => ringSet(roundTable(0.42, g.book), 0.88, 2, stool)(k, n),
            one,
          ],
          1,
        );
      }
      r.fill(byBed(r));
    },
  ],
  nest: [
    (r) => {
      r.wall("back", (k) => h.cradle(k), -0.8, { gap: 0.2 });
      r.wall("back", (k) => h.cradle(k), -0.25, { gap: 0.2 });
      r.over((k) => h.mobile(k), -0.5, -0.45);
      r.rug(Math.min(4.4, r.w * 0.62), 2.4, 0, 0.2);
      r.mid((k) => h.cogTrain(k), 0, 0.3);
      r.back(
        r.is("goblin") ? (k) => h.heap(k, 0.75) : (k, n) => g.toybox(k, n),
        0.7,
      );
      r.more([(k) => h.cogTower(k), (k) => h.beetle(k), (k) => h.chute(k)], 4);
      r.fill([
        (k, n) => g.toybox(k, n),
        shelf(g.cog, 1.3, 1.4),
        chest,
        (k) => h.beetle(k),
        pad,
        locker,
      ]);
    },
    (r) => {
      // The slide ends on something soft.
      r.mid(
        (k) => {
          h.chute(k);
          k.at(0, 0, 1.32, 0, () => h.cushions(k, 0.46));
        },
        -0.35,
        0,
      );
      r.back((k) => g.bed(k, undefined, 0.8, 1.4), 0.9);
      r.back((k) => g.bed(k, undefined, 0.8, 1.4), 0.4);
      r.mid((k) => h.beetle(k), 0.45, 0.45);
      r.rug(1.8, 1.5);
      r.more([(k) => h.cogTrain(k), (k) => h.cogTower(k), pad], 3);
      r.fill([
        (k, n) => g.toybox(k, n),
        (k) => h.cradle(k),
        shelf(g.book, 1.2, 1.4),
        (k) => h.cogTower(k),
        chest,
      ]);
    },
    (r) => {
      // Sums with cogs, at a table that is low enough.
      r.mid(
        (k, n) => {
          g.round(k, 0.62, 0.46);
          k.thing("small table", () => {
            g.cog(k, 0.1, 0.46, 0.1, n);
            g.cog(k, -0.25, 0.46, -0.1, n + 1);
          });
          for (const a of [0, 1, 2, 3])
            k.at(
              Math.sin((a * PI) / 2) * 0.98,
              0,
              Math.cos((a * PI) / 2) * 0.98,
              0,
              () => h.cushions(k, 0.3),
            );
        },
        0,
        0.1,
      );
      r.over((k) => h.mobile(k));
      r.back((k) => h.abacus(k, 1), 0);
      r.back((k) => h.cradle(k), -0.7);
      r.back((k) => h.cupboardBed(k), 1);
      r.more([(k) => h.beetle(k), (k) => h.cogTrain(k), (k) => h.chute(k)], 3);
      r.fill([
        (k, n) => g.toybox(k, n),
        pad,
        (k) => h.cradle(k),
        chest,
        (k) => h.cogTower(k),
        cap,
      ]);
    },
  ],
  tinker: [
    (r) => {
      r.back(
        (k, n) => bench(k, clamp(r.w * 0.36, 1.6, 2.8), g.cog, n),
        -0.3,
        true,
      );
      r.mid((k) => h.walker(k), 0.1, 0.2);
      r.rug(2.2, 1.8);
      r.back(shelf(g.cog, 1.4), 0.7);
      r.more(
        [
          (k, n) => beside((k) => h.partsTub(k, n), stool, 0.75)(k, n),
          (k, n) => h.model(k, n),
        ],
        3,
      );
      r.fill([
        (k, n) => h.partsTub(k, n),
        crates,
        (k) => g.grindstone(k, 0.4),
        locker,
        lamp,
        chest,
      ]);
    },
    (r) => {
      // Everything on one table, and the table in the way.
      r.mid(tableSet(clamp(r.w * 0.3, 1.5, 2.6), 1, stool, g.cog), 0, 0.1, {
        work: true,
      });
      r.back((k, n) => g.pigeonholes(k, 1.7, 1.9, g.cog, n), 0);
      r.back((k) => h.planLine(k, 1.5), -0.8);
      r.wall("left", (k, n) => h.beltWheel(k, n), 0);
      r.more([(k) => h.walker(k), (k) => h.turntable(k, 0.55)], 2);
      r.fill([
        (k, n) => h.partsTub(k, n),
        (k) => g.anvil(k, false),
        twoCrates,
        lamp,
        (k, n) => h.model(k, n),
        barrel,
      ]);
    },
    (r) => {
      r.sides(
        (k, n) =>
          bench(
            k,
            clamp(r.d * 0.32, 1.3, 2.2),
            n % 2 > 1 ? g.cog : g.lampling,
            n,
          ),
        0,
        true,
      );
      r.back((k) => h.gearTrain(k, clamp(r.w * 0.3, 1.4, 2.6)), 0);
      r.mid(
        (k, n) => ringSet((k) => h.model(k, n), 0.95, 2, stool)(k, n),
        0,
        0.3,
      );
      r.rug(2.4, 1.6);
      r.more([(k) => h.walker(k)], 1);
      r.fill([
        (k, n) => h.partsTub(k, n),
        shelf(g.gem, 1.2),
        crates,
        (k, n) => g.toybox(k, n),
        lamp,
      ]);
    },
  ],
  scrub: [
    (r) => {
      r.mid(
        (k) => g.tub(k, clamp(Math.min(r.w, r.d) * 0.17, 0.65, 1.1)),
        -0.1,
        0.05,
      );
      r.rug(2.6, 2.4);
      r.back((k) => h.tank(k), -0.9);
      r.back((k) => g.basin(k), 0.1);
      r.back((k) => h.towels(k), 0.7);
      r.wall("right", (k) => h.mangle(k), 0);
      r.more([(k) => h.washCan(k), (k, n) => g.line(k, 1.8, n)], 2);
      r.fill([
        shelf(g.bottle, 1.2),
        (k) => g.basin(k),
        sack,
        (k) => h.coil(k, 1.2),
        benchy,
        cap,
      ]);
    },
    (r) => {
      // In a row, with a screen for whoever is shy.
      const n = clamp(Math.floor(r.w / 3.2), 1, 3);
      for (let i = 0; i < n; i++)
        r.back((k) => g.tub(k, 0.7), n > 1 ? -1 + (i * 2) / (n - 1) : -0.5);
      if (n > 1) r.back((k) => h.screen(k, 1.1), -0.4);
      r.back((k) => h.washCan(k), 0.5);
      r.mid((k) => h.coil(k, 1.4), 0.1, 0.35);
      r.more([benchy, (k, n) => g.line(k, 1.6, n)], 3);
      r.fill([
        (k) => h.towels(k),
        (k) => g.basin(k),
        (k) => h.mangle(k),
        barrel,
        shelf(g.jar, 1.1, 1.5),
      ]);
    },
    (r) => {
      r.wall("left", (k) => h.washCan(k), -0.5);
      r.wall("left", (k) => h.washCan(k), 0.3);
      r.back((k) => g.stove(k, 1.4), 0.6, true);
      r.back((k) => h.mangle(k), 0);
      r.mid((k, n) => g.line(k, clamp(r.w * 0.3, 1.4, 2.6), n), 0.2, 0.05);
      r.more([(k) => g.tub(k, 0.75), (k, n) => g.line(k, 1.8, n + 3)], 3);
      r.fill([
        (k) => g.basin(k),
        (k) => h.towels(k),
        (k) => h.pump(k),
        sack,
        benchy,
        barrel,
      ]);
    },
  ],
  loft: [
    (r) => {
      r.mid((k, n) => h.sheeted(k, n), 0.1, 0);
      r.over((k) => h.bats(k, 1.5), -0.45, -0.3);
      r.back(trunksOf, -0.7);
      r.back(crates, 0.2);
      r.back((k) => g.locker(k), 0.9);
      r.more(
        [trunksOf, (k, n) => h.sheeted(k, n + 1.3), (k, n) => h.ropes(k, n)],
        4,
      );
      r.fill([
        (k, n) => h.ropes(k, n),
        sack,
        trunksOf,
        barrel,
        chairs,
        (k, n) => h.partsTub(k, n),
      ]);
    },
    (r) => {
      // Somebody lives up here and thinks nobody knows.
      r.back((k) => g.hammock(k), -0.6);
      r.mid(
        (k, n) => beside(roundTable(0.4, g.lampling), stool, 0.8)(k, n),
        0.2,
        0.3,
      );
      r.rug(2.2, 1.7);
      r.back((k) => h.windowSeat(k, 1.7), 0.7);
      r.over((k) => h.bats(k, 1.3), 0.3, -0.1);
      r.more([trunksOf, (k) => g.spyglass(k, 0.8)], 3);
      r.fill([
        crates,
        chest,
        (k, n) => h.sheeted(k, n),
        sack,
        cap,
        (k, n) => h.ropes(k, n),
      ]);
    },
    (r) => {
      r.mid((k, n) => g.line(k, clamp(r.w * 0.34, 1.5, 3), n), 0, -0.1);
      r.back((k, n) => h.sheeted(k, n), -0.4);
      r.back((k, n) => h.sheeted(k, n + 0.7), 0.6);
      r.mid(trunksOf, 0.4, 0.55);
      r.over((k) => h.bats(k, 1.4), 0.4, 0.3);
      r.more([(k, n) => g.line(k, 2, n + 2), (k) => h.walker(k)], 3);
      r.fill([
        trunksOf,
        (k, n) => h.ropes(k, n),
        crates,
        (k) => g.cart(k, "none"),
        barrel,
        sack,
      ]);
    },
  ],
  mess: [
    (r) => {
      // One table. Whoever is late sits by the draught.
      const w = clamp(r.w * 0.5, 1.8, 5);
      r.mid(
        (k, n) => {
          for (let i = 0; i < Math.round(w / 1.6); i++)
            k.at((i - (Math.round(w / 1.6) - 1) / 2) * 1.62, 0, 0, 0, () => {
              g.table(k, 1.56, 0.95);
              k.thing("table", () => {
                g.loaf(k, -0.4, 0.84, 0, n + i);
                g.pot(k, 0.3, 0.84, 0, 0.17);
                g.mug(k, 0, 0.84, 0.28);
                g.mug(k, -0.1, 0.84, -0.3);
              });
            });
          const m = Math.round(w / 1.6);
          for (const z of [-0.88, 0.88])
            for (let i = 0; i < m; i++)
              k.at((i - (m - 1) / 2) * 1.62, 0, z, 0, () => g.bench(k, 1.4));
        },
        0,
        0.15,
      );
      r.back((k) => h.foodLift(k), -0.7, true);
      r.back((k) => h.mugRack(k), 0);
      r.back((k) => g.cask(k, 0.45), 0.7);
      if (r.d > 7.5) r.more([tableSet(1.8, 2, stool)], 4);
      r.fill([
        barrel,
        (k, n) => h.standard(k, n),
        lamp,
        (k) => g.gong(k, 0.42),
        shelf(g.jar, 1.3),
        cap,
      ]);
    },
    (r) => {
      // Small tables, so that nobody has to sit with the night shift.
      const seat = r.is("troll") ? stool : chair;
      r.mid(
        ringSet(roundTable(0.55, g.loaf), 1, 2, seat),
        r.big ? -0.5 : 0,
        0.1,
      );
      r.back((k) => g.counter(k, clamp(r.w * 0.36, 1.6, 3), g.loaf), 0, true);
      r.more(
        [
          ringSet(roundTable(0.55, g.bottle), 1, 3, seat),
          ringSet(roundTable(0.55, g.loaf), 1, 2, seat),
        ],
        5,
      );
      r.fill([
        (k) => h.mugRack(k),
        lamp,
        (k) => g.barrel(k),
        cap,
        (k, n) => h.posted(k, 1.2, n),
        benchy,
      ]);
    },
    (r) => {
      // The pot is in the middle and one goes to it oneself.
      r.mid((k) => h.cauldron(k, 0.66), 0, -0.05, { work: true });
      r.sides((k) => {
        g.table(k, clamp(r.d * 0.34, 1.2, 2.2), 0.6);
        k.thing("table", () => {
          for (const x of [-0.4, 0, 0.4]) g.mug(k, x, 0.84, 0);
        });
        k.at(0, 0, 0.62, 0, () => g.bench(k, clamp(r.d * 0.3, 1.1, 1.8)));
      }, 0.1);
      r.back(shelf(g.loaf, 1.5), -0.5);
      r.back((k) => h.mugRack(k, 1.4), 0.5);
      r.more([tableSet(1.6, 2, stool)], 3);
      r.fill([
        (k) => g.cask(k, 0.42),
        sack,
        lamp,
        (k, n) => h.standard(k, n),
        barrel,
      ]);
    },
  ],
  larder: [
    (r) => {
      r.back(shelf(g.jar, clamp(r.w * 0.3, 1.4, 2.6)), -0.5);
      r.back(shelf(g.loaf, clamp(r.w * 0.26, 1.2, 2.2)), 0.5);
      r.mid(tableSet(1.5, 0, stool, g.loaf), 0, 0.15, { work: true });
      r.over((k, n) => h.hams(k, 1.8, n));
      r.wall("right", (k, n) => h.cheeses(k, 1.3, n), 0);
      r.wall("left", (k) => h.vat(k, 0.55), 0);
      r.more([(k) => h.vat(k, 0.6), heapOfSacks], 3);
      r.fill([
        sack,
        barrel,
        crates,
        shelf(g.cap, 1.3),
        (k, n) => h.cheeses(k, 1.1, n),
      ]);
    },
    (r) => {
      // Pickles. What of is written on the vats, on the side to the wall.
      const n = clamp(Math.floor(r.w / 2), 2, 5);
      for (let i = 0; i < n; i++)
        r.back((k) => h.vat(k, 0.62), -1 + (i * 2) / (n - 1), i === 0);
      r.mid(heapOfSacks, 0.1, 0.35);
      r.over((k, n) => h.hams(k, 2, n), 0, 0.05);
      r.sides(shelf(g.jar, 1.3), 0.1);
      r.more([(k) => h.handCart(k, g.cap), heapOfSacks], 2);
      r.fill([barrel, (k, n) => h.cheeses(k, 1.1, n), sack, twoCrates]);
    },
    (r) => {
      r.back((k) => h.foodLift(k), 0, true);
      r.back((k, n) => h.cheeses(k, 1.5, n), -0.6);
      r.back((k, n) => h.trays(k, 1.4, g.cap, n), 0.6);
      r.mid((k) => h.handCart(k, g.loaf), 0.1, 0.3, { yaw: 0.35 });
      r.over((k, n) => h.hams(k, 1.6, n), -0.4, 0.1);
      r.over((k, n) => h.hams(k, 1.6, n), 0.5, 0.1);
      r.more([heapOfSacks, (k) => h.vat(k, 0.6)], 3);
      r.fill([sack, barrel, shelf(g.jar, 1.3), crates]);
    },
  ],
  casks: [
    (r) => {
      r.back((k) => h.caskStack(k, clamp(Math.floor(r.w / 2.4), 2, 4)), 0);
      r.mid(ringSet(roundTable(0.5, g.bottle), 0.9, 2, stool), 0, 0.4, {
        work: true,
      });
      r.sides((k) => g.cask(k, 0.44), 0.2);
      r.more([(k) => h.vat(k, 0.62), (k) => h.caskStack(k, 2)], 2);
      r.fill([
        barrel,
        shelf(g.bottle, 1.4),
        (k) => h.mugRack(k),
        (k) => g.cask(k, 0.42),
        lamp,
      ]);
    },
    (r) => {
      // It has to stand for a year. It gets a week.
      r.mid((k) => h.vat(k, r.big ? 0.95 : 0.62), -0.2, 0.05, { work: true });
      r.back((k) => g.still(k), 0.4, true);
      r.back((k) => g.cask(k, 0.5), -0.9);
      r.back((k) => g.cask(k, 0.5), -0.4);
      r.more(
        [
          (k) => h.vat(k, 0.75),
          (k, n) => ringSet(roundTable(0.42, g.bottle), 0.8, 2, stool)(k, n),
        ],
        3,
      );
      r.fill([
        shelf(g.bottle, 1.5),
        barrel,
        (k) => g.cask(k, 0.42),
        sack,
        (k) => h.pump(k),
      ]);
    },
    (r) => {
      r.wall(
        "left",
        (k) => h.caskStack(k, clamp(Math.floor(r.d / 2.6), 1, 3)),
        0,
      );
      r.wall(
        "right",
        (k) => h.caskStack(k, clamp(Math.floor(r.d / 2.6), 1, 3)),
        0,
      );
      r.back(shelf(g.bottle, 1.7), 0);
      r.mid((k) => g.barrel(k), 0, 0.35, { far: 0.6 });
      r.back((k) => h.highDesk(k), 0.5, true);
      r.more([(k) => h.caskStack(k, 2), (k) => h.handCart(k, g.bottle)], 2);
      r.fill([
        (k) => h.mugRack(k),
        barrel,
        lamp,
        (k) => g.cask(k, 0.42),
        crates,
      ]);
    },
  ],
  stock: [
    (r) => {
      r.back(
        (k, n) => h.goodsRack(k, clamp(r.w * 0.36, 1.6, 3), r.ware, n),
        -0.5,
      );
      r.back(
        (k, n) => h.goodsRack(k, clamp(r.w * 0.36, 1.6, 3), r.ware, n),
        0.6,
      );
      r.mid((k) => h.hoist(k, r.ware), 0, 0, { work: true });
      r.more(
        [(k) => h.handCart(k, r.ware), (k, n) => g.crates(k, n, 3, r.ware)],
        3,
      );
      r.fill([crates, sack, barrel, (k) => h.highDesk(k), shelf(r.ware, 1.4)]);
    },
    (r) => {
      // Racks like streets. New ones have been lost in here for a day.
      const n = r.w > 7 ? 2 : 1;
      for (let i = 0; i < n; i++)
        r.mid(
          (k, m) => h.goodsRack(k, r.is("troll") ? 1.8 : 2, r.ware, m),
          n > 1 ? i * 1.1 - 0.55 : 0,
          -0.05,
          { far: 0.9 },
        );
      r.back(shelf(r.ware, clamp(r.w * 0.3, 1.5, 2.6)), -0.5);
      r.back(shelf(r.ware, clamp(r.w * 0.3, 1.5, 2.6)), 0.5);
      r.wall("right", (k) => h.highDesk(k), 0.4, { work: true });
      r.more([(k) => h.handCart(k, r.ware)], 2);
      r.fill([twoCrates, barrel, sack, (k, n) => h.ropes(k, n), chest]);
    },
    (r) => {
      // Islands of crates, and somebody who knows what is in them.
      const pile: Piece = (k, n) => {
        for (const [x, z] of [
          [-0.36, -0.36],
          [0.36, -0.36],
          [-0.36, 0.36],
          [0.36, 0.36],
        ])
          k.at(x, 0, z, 0, () => g.crate(k, 0.66));
        k.thing("crate", () => {
          k.at(0.1, 0.7, -0.05, 0.3, () => g.crate(k, 0.6));
          r.ware(k, -0.4, 0.7, 0.3, n);
        });
      };
      r.mid(pile, -0.35, 0.1);
      r.back((k, n) => g.pigeonholes(k, 1.7, 2, r.ware, n), 0);
      r.back((k) => h.highDesk(k), 0.7, true);
      r.sides(
        (k, n) => h.goodsRack(k, clamp(r.d * 0.34, 1.3, 2.4), r.ware, n),
        0,
      );
      r.more([pile, (k) => g.cart(k), (k) => h.handCart(k, r.ware)], 4);
      r.fill([crates, barrel, (k, n) => h.ropes(k, n), sack, lamp]);
    },
  ],
  bench: [
    (r) => {
      const n = clamp(Math.floor(r.w / 3), 1, 3);
      for (let i = 0; i < n; i++)
        r.back(
          (k, m) => bench(k, clamp(r.w / n - 1, 1.4, 2.4), r.ware, m),
          n > 1 ? -1 + (i * 2) / (n - 1) : 0,
          true,
        );
      r.mid(tableSet(clamp(r.w * 0.24, 1.3, 2.4), 0, stool, r.ware), 0, 0.3);
      r.wall("right", (k) => g.press(k), 0);
      r.more(
        [
          (k) => g.anvil(k),
          (k) => g.grindstone(k, 0.42),
          (k, n) => h.partsTub(k, n),
        ],
        3,
      );
      r.fill([
        shelf(r.ware, 1.5),
        locker,
        (k, n) => h.partsTub(k, n),
        crates,
        lamp,
      ]);
    },
    (r) => {
      // Back to back, so that one can hand things over and complain.
      r.mid(
        (k, n) => {
          for (const z of [-1, 1])
            k.at(0, 0, z * 0.46, z > 0 ? 0 : PI, () => {
              g.table(k, clamp(r.w * 0.28, 1.4, 2.6), 0.8);
              k.thing("table", () => {
                for (const x of [-0.5, 0, 0.5])
                  r.ware(k, x, 0.84, 0, n + x * 3 + z);
              });
            });
        },
        0,
        0.05,
        { work: true },
      );
      r.back(shelf(r.ware, clamp(r.w * 0.26, 1.3, 2.2)), -0.6);
      r.back((k, n) => g.pigeonholes(k, 1.5, 1.9, g.cog, n), 0.5);
      r.wall("left", (k, n) => h.beltWheel(k, n), 0, { work: true });
      r.more([(k) => h.turntable(k, 0.6), (k) => g.anvil(k)], 3);
      r.fill([
        (k) => g.press(k),
        crates,
        (k, n) => h.partsTub(k, n),
        barrel,
        (k) => g.grindstone(k, 0.42),
        chest,
      ]);
    },
    (r) => {
      r.sides(
        (k, n) => bench(k, clamp(r.d * 0.4, 1.4, 2.6), r.ware, n),
        0,
        true,
      );
      r.back((k) => h.planLine(k, 1.6), 0);
      r.back((k) => g.press(k), -0.7);
      r.back((k, n) => h.goodsRack(k, 1.5, r.ware, n), 0.8);
      r.mid(
        (k, n) => (r.is("orc", "troll") ? g.anvil(k) : h.model(k, n)),
        0,
        0.2,
        { work: true },
      );
      r.more(
        [
          (k) => h.handCart(k, r.ware),
          (k) => h.walker(k),
          (k) => g.grindstone(k, 0.42),
        ],
        3,
      );
      r.fill([
        (k, n) => h.partsTub(k, n),
        crates,
        (k) => g.anvil(k),
        locker,
        barrel,
      ]);
    },
  ],
  boiler: [
    (r) => {
      const n = clamp(Math.floor(r.w / 2.7), 1, 4);
      for (let i = 0; i < n; i++)
        r.back(
          (k) => g.boiler(k, 0.6, 2),
          n > 1 ? -1 + (i * 2) / (n - 1) : 0,
          i < 2,
        );
      r.mid((k) => h.lavaRun(k, clamp(r.w * 0.36, 1.6, 3.6)), 0, 0.3);
      r.sides((k) => h.gauges(k, 1.2), 0);
      r.more([(k) => h.pump(k), (k) => h.handCart(k, g.lump)], 3);
      r.fill([
        (k) => h.tank(k, 0.42),
        (k, n) => g.ore(k, 0.6, n),
        barrel,
        (k) => h.coil(k, 1.3),
        locker,
      ]);
    },
    (r) => {
      // One big one. It has a name, and one says good night to it.
      r.mid((k) => g.boiler(k, r.big ? 0.95 : 0.66, 2.1), 0, 0, { work: true });
      r.back((k) => h.gauges(k, 1.5), 0, true);
      r.back((k) => h.tank(k), -0.8);
      r.back((k) => h.tank(k), 0.9);
      r.more(
        [
          (k) => h.pump(k),
          (k, n) => g.ore(k, 0.7, n),
          (k) => h.lavaRun(k, 1.6),
        ],
        4,
      );
      r.fill([
        (k) => h.coil(k, 1.4),
        barrel,
        (k, n) => h.partsTub(k, n),
        (k) => h.fan(k, 0.5),
        benchy,
      ]);
    },
    (r) => {
      r.sides((k) => g.boiler(k, 0.56, 1.9), -0.2, true);
      r.mid((k) => h.warmPipe(k, 0.42), 0, -0.1);
      r.back((k) => h.gearTrain(k, clamp(r.w * 0.26, 1.4, 2.6)), 0);
      r.mid((k) => h.pump(k), 0.1, 0.6);
      r.more([(k) => h.tank(k), (k) => g.cart(k)], 3);
      r.fill([
        (k) => h.gauges(k, 1.1),
        (k) => h.fan(k, 0.5),
        (k, n) => g.ore(k, 0.6, n),
        (k) => h.lavaRun(k, 1.4),
        locker,
      ]);
    },
  ],
  gears: [
    (r) => {
      // The street's shaft goes through here, and the machines hang on it like washing.
      r.mid(
        shaftWork(r.w - 0.3, clamp(Math.floor(r.w / 2.5), 1, 4)),
        ...([0, 0.2, { work: true, far: 1 }] as const),
      );
      r.back((k) => h.gearTrain(k, clamp(r.w * 0.4, 1.8, 3.6)), 0);
      r.more(
        [(k, n) => h.partsTub(k, n), (k) => h.pump(k), (k, n) => h.model(k, n)],
        3,
      );
      r.fill([
        (k, n) => g.gearwork(k, 0.6, n),
        (k, n) => h.partsTub(k, n),
        (k) => h.gauges(k, 1.2),
        barrel,
        crates,
        lamp,
      ]);
    },
    (r) => {
      r.mid(
        (k) => h.turntable(k, clamp(Math.min(r.w, r.d) * 0.2, 0.7, 1.5)),
        0,
        0.1,
        { work: true },
      );
      r.back((k, n) => g.gearwork(k, 0.8, n), -0.5);
      r.back((k, n) => g.gearwork(k, 0.65, n + 1), 0.4);
      r.over((k) => h.lineShaft(k, r.w - 0.3), 0, -0.8);
      r.more(
        [
          (k) => h.turntable(k, 0.7),
          (k, n) => h.beltWheel(k, n),
          (k, n) => h.partsTub(k, n),
          (k) => h.pump(k),
        ],
        3,
      );
      r.fill([
        (k, n) => h.partsTub(k, n),
        (k) => h.pump(k),
        (k, n) => bench(k, 1.5, g.cog, n),
        barrel,
        (k) => h.gauges(k, 1.2),
      ]);
    },
    (r) => {
      r.back((k) => h.gearTrain(k, clamp(r.w * 0.34, 1.6, 3.2)), -0.7);
      r.sides((k) => h.gearTrain(k, clamp(r.d * 0.36, 1.3, 2.6)), 0);
      r.mid((k, n) => g.gearwork(k, r.big ? 0.95 : 0.7, n), 0.1, 0.05, {
        work: true,
      });
      r.back((k, n) => bench(k, 1.6, g.cog, n), 0.6, true);
      r.more(
        [
          (k, n) => h.partsTub(k, n),
          (k) => h.pump(k),
          (k, n) => h.beltWheel(k, n),
        ],
        3,
      );
      r.fill([
        shelf(g.cog, 1.4),
        (k, n) => h.partsTub(k, n),
        barrel,
        locker,
        crates,
      ]);
    },
  ],
  plans: [
    (r) => {
      r.mid((k) => h.planTable(k, clamp(r.w * 0.28, 1.6, 2.6)), 0, 0.15, {
        work: true,
      });
      r.rug(3.4, 2.4);
      r.back((k) => h.planLine(k, clamp(r.w * 0.3, 1.5, 2.8)), -0.4);
      r.back((k, n) => g.pigeonholes(k, 1.5, 1.9, g.scroll, n), 0.6);
      r.more([(k, n) => h.model(k, n), (k, n) => h.model(k, n + 1)], 2);
      r.fill([
        (k, n) => h.scrollTub(k, n),
        chairs,
        (k, n) => g.board(k, 1.4, n),
        lamp,
        chest,
        cap,
      ]);
    },
    (r) => {
      // Two boards, two opinions.
      r.back((k, n) => g.board(k, 1.6, n), -0.5);
      r.back((k, n) => g.board(k, 1.6, n + 2), 0.5);
      r.mid(
        (k, n) => {
          g.desk(k, n);
          k.at(0, 0, 0.72, PI, () => g.stool(k));
        },
        -0.35,
        0.25,
        { work: true },
      );
      r.more(
        [
          (k, n) => {
            g.desk(k, n);
            k.at(0, 0, 0.72, PI, () => g.stool(k));
          },
          (k, n) => h.model(k, n),
        ],
        4,
      );
      r.sides((k) => h.planLine(k, 1.5), 0);
      r.fill([
        (k, n) => h.scrollTub(k, n),
        shelf(g.scroll, 1.3),
        (k, n) => h.partsTub(k, n),
        lamp,
        twoCrates,
      ]);
    },
    (r) => {
      r.mid(
        (k, n) => ringSet((k) => h.mapTable(k, 0.75), 1.15, 2, stool)(k, n),
        0,
        0.1,
        { work: true },
      );
      r.rug(3.2, 2.4);
      r.back(
        (k, n) => h.ladderShelf(k, clamp(r.w * 0.36, 1.6, 3), g.scroll, n),
        0,
      );
      r.sides((k, n) => g.desk(k, n), 0, true);
      r.more([(k, n) => h.model(k, n), (k) => h.planTable(k, 1.6)], 3);
      r.fill([
        (k) => h.planLine(k, 1.4),
        (k, n) => h.scrollTub(k, n),
        lamp,
        cap,
        locker,
      ]);
    },
  ],
  ledger: [
    (r) => {
      r.back((k) => h.highDesk(k), 0, true);
      r.rug(1.4, r.d * 0.6, 0, 0.25);
      r.back(
        (k, n) => g.pigeonholes(k, clamp(r.w * 0.22, 1.2, 2), 1.9, g.scroll, n),
        -0.8,
      );
      r.back((k) => h.safe(k), 0.7);
      r.sides(benchy, 0.2);
      r.more(
        [
          (k) => h.scales(k),
          (k, n) => ringSet(roundTable(0.45, g.scroll), 0.9, 2, chair)(k, n),
        ],
        3,
      );
      r.fill([
        (k, n) => h.scrollTub(k, n),
        (k) => h.abacus(k, 1),
        chest,
        lamp,
        (k) => h.safe(k, 0.8),
        cap,
      ]);
    },
    (r) => {
      // Counted here every evening, by two who don't like each other.
      r.mid(
        (k, n) => {
          tableSet(1.7, 1, chair, NONE)(k, n);
          k.thing("table", () => {
            for (let i = 0; i < 7; i++)
              k.drum(
                "gold",
                -0.6 + i * 0.2,
                0.86,
                (dice(n + i) - 0.5) * 0.4,
                0.055,
                0.04 + dice(n * 2 + i) * 0.2,
                9,
                i % 2 ? "#f0c060" : "#c4713e",
              );
          });
        },
        0,
        0.15,
        { work: true },
      );
      r.back((k) => h.abacus(k, 1.2), 0);
      r.back((k) => h.safe(k), -0.7);
      r.back((k) => h.safe(k, 0.85), 0.6);
      r.more(
        [
          (k) => h.scales(k),
          (k, n) => {
            g.desk(k, n);
            k.at(0, 0, 0.72, PI, () => g.stool(k));
          },
        ],
        3,
      );
      r.fill([
        shelf(g.book, 1.5),
        (k, n) => h.scrollTub(k, n),
        lamp,
        chest,
        (k, n) => h.posted(k, 1.3, n),
      ]);
    },
    (r) => {
      r.sides((k) => h.highDesk(k), -0.1, true);
      r.back((k, n) => h.lockBoxes(k, clamp(r.w * 0.3, 1.4, 2.4), n), 0);
      r.back((k, n) => h.posted(k, 1.2, n), -0.8);
      r.mid((k) => h.scales(k), 0, 0.2);
      r.rug(2, 1.6);
      r.more([(k) => g.bench(k, 1.5), (k) => h.abacus(k, 1.1)], 3);
      r.fill([
        shelf(g.scroll, 1.4),
        (k, n) => h.scrollTub(k, n),
        chest,
        (k) => h.safe(k),
        lamp,
      ]);
    },
  ],
  sick: [
    (r) => {
      const bed: Piece = (k, n) =>
        beside(
          (k) => (r.is("goblin") ? g.bed(k, "#d8ccb0") : g.bed(k)),
          (k) => h.drip(k),
          ...([r.is("troll") ? 0.92 : 0.82, -0.75] as const),
        )(k, n);
      const n = clamp(Math.floor(r.w / 2.5), 1, 4);
      for (let i = 0; i < n; i++)
        r.wall("back", bed, n > 1 ? -1 + (i * 2) / (n - 1) : -0.7, {
          gap: r.w > 5 ? 0.35 : 0,
        });
      r.mid((k) => h.medCart(k), 0.1, 0.45, { work: true });
      r.more([(k) => h.screen(k, 1.3), (k) => h.medCart(k)], 3);
      r.fill([
        shelf(g.bottle, 1.4),
        (k) => g.basin(k),
        stoolP,
        (k) => h.towels(k),
        chest,
        cap,
      ]);
    },
    (r) => {
      // Those who cough to the left, those who only say they do to the right.
      const n = clamp(Math.floor(r.d / 2), 1, 3);
      for (let i = 0; i < n; i++)
        for (const side of ["left", "right"] as const)
          r.wall(side, (k) => g.bed(k), n > 1 ? -1 + (i * 2) / (n - 1) : -0.2, {
            gap: 0.3,
          });
      r.back((k) => h.screen(k, 1.3), -0.4);
      r.back(shelf(g.bottle, 1.4), 0.3, true);
      r.mid((k) => h.warmPipe(k, 0.22), 0, 0.2, { far: 0.7 });
      r.more([(k) => h.medCart(k), (k) => h.drip(k)], 3);
      r.fill([
        (k) => h.drip(k),
        (k) => g.basin(k),
        stoolP,
        (k) => h.towels(k, 1),
        lamp,
      ]);
    },
    (r) => {
      // Here one is looked at first, and it is a high table.
      r.mid(
        (k) => {
          g.table(k, 2, 0.9, 0.84);
          k.thing("table", () => {
            k.box("plain", 0, 0.84, 0, 1.7, 0.1, 0.7, "#f0e6cc", 0, 0.96);
            k.box("plain", -0.62, 0.94, 0, 0.32, 0.1, 0.5, "#d8ccb0", 0, 0.85);
          });
        },
        0,
        0.1,
        { work: true },
      );
      r.back((k) => g.still(k), -0.7, true);
      r.back(
        (k, n) => h.ladderShelf(k, clamp(r.w * 0.24, 1.3, 2.2), g.bottle, n),
        0.1,
      );
      r.back((k) => g.bed(k), 0.9);
      r.more(
        [(k) => h.medCart(k), (k) => h.drip(k), (k) => h.screen(k, 1.3)],
        3,
      );
      r.fill([
        (k) => g.basin(k),
        (k) => g.bed(k),
        benchy,
        (k) => h.vat(k, 0.45, "#7ac943"),
        (k, n) => g.pigeonholes(k, 1.3, 1.8, g.jar, n),
        cap,
      ]);
    },
  ],
  drying: [
    (r) => {
      const what = whatDries(r);
      const n = r.d > 6 ? 2 : 1;
      for (let i = 0; i < n; i++)
        r.mid(
          (k, m) => g.line(k, clamp(r.w * 0.44, 1.5, 4), m, what),
          0,
          n > 1 ? i * 0.62 - 0.2 : 0.1,
          { far: 0.5, work: !i },
        );
      r.back((k) => h.fan(k, 0.6), -0.7);
      r.back((k) => h.coil(k, clamp(r.w * 0.3, 1.3, 2.4)), 0.2);
      r.sides((k, m) => h.trays(k, 1.3, dryWare(r), m), 0);
      r.fill([
        (k) => h.fan(k, 0.5),
        sack,
        barrel,
        (k, m) => h.trays(k, 1.4, dryWare(r), m),
        chest,
        crates,
      ]);
    },
    (r) => {
      // Everything turns its good side to the pipe.
      r.mid((k) => h.warmPipe(k, 0.4), 0, 0, { work: true });
      r.back(
        (k, m) => h.trays(k, clamp(r.w * 0.28, 1.3, 2.4), dryWare(r), m),
        -0.5,
      );
      r.back(
        (k, m) => h.trays(k, clamp(r.w * 0.28, 1.3, 2.4), dryWare(r), m),
        0.5,
      );
      r.sides(
        (k, m) => g.line(k, clamp(r.d * 0.34, 1.2, 2.2), m, whatDries(r)),
        0,
      );
      r.more(
        [
          (k) => h.fan(k, 0.55),
          (k) => h.coil(k, 1.4),
          (k) => h.handCart(k, dryWare(r)),
        ],
        3,
      );
      r.fill([
        sack,
        crates,
        (k, m) => h.scrollTub(k, m),
        barrel,
        benchy,
        (k) => h.coil(k, 1.2),
      ]);
    },
    (r) => {
      r.wall("left", (k) => h.fan(k, 0.66), 0);
      r.mid(
        (k, m) => h.trays(k, 1.7, dryWare(r), m),
        r.w > 7 ? -0.25 : 0.1,
        -0.1,
        { work: true },
      );
      if (r.w > 7)
        r.mid((k, m) => h.trays(k, 1.7, dryWare(r), m + 1), 0.4, -0.1);
      r.back((k, m) => g.line(k, 1.8, m, whatDries(r)), -0.4);
      r.back((k) => h.lavaRun(k, 1.6), 0.6, true);
      r.more([(k) => h.coil(k, 1.5), (k) => h.handCart(k, dryWare(r))], 2);
      r.fill([(k) => h.towels(k), crates, sack, (k) => h.coil(k, 1.2), barrel]);
    },
  ],
  trophy: [
    (r) => {
      r.mid((k, n) => h.beast(k, n), 0, 0.05);
      r.rug(3.4, 2.6);
      r.back((k, n) => g.trophy(k, n), -0.75);
      r.back((k, n) => h.standard(k, n), -0.35);
      r.back((k, n) => h.standard(k, n), 0.35);
      r.back((k, n) => g.trophy(k, n + 1.7), 0.75);
      r.sides((k, n) => h.showcase(k, r.ware, n), 0);
      r.more([(k, n) => g.trophy(k, n), (k) => g.bench(k, 1.5)], 4);
      r.fill([
        (k) => g.armour(k),
        (k, n) => g.trophy(k, n),
        crystal,
        lamp,
        (k) => h.shieldRack(k, 1.5),
      ]);
    },
    (r) => {
      // Under glass, or somebody's uncle would have it on.
      const n = clamp(Math.floor(r.w / 2.6), 1, 3);
      for (let i = 0; i < n; i++)
        r.mid(
          (k, m) => h.showcase(k, i % 2 ? g.gem : r.ware, m),
          n > 1 ? (-1 + (i * 2) / (n - 1)) * 0.55 : 0,
          0.1,
          { far: 0.6 },
        );
      r.rug(r.w * 0.7, 1.7, 0, 0.1);
      const m = clamp(Math.floor(r.w / 1.7), 2, 6);
      for (let i = 0; i < m; i++)
        r.back((k) => g.armour(k), -1 + (i * 2) / (m - 1));
      r.more([(k, n) => g.trophy(k, n), benchy], 3);
      r.fill([
        (k, n) => g.trophy(k, n),
        (k) => h.shieldRack(k, 1.6),
        lamp,
        (k, n) => h.standard(k, n),
        chest,
      ]);
    },
    (r) => {
      // The first wheel they ever made. It turned the wrong way.
      r.mid((k, n) => g.gearwork(k, r.big ? 0.9 : 0.6, n), 0, -0.05);
      r.rug(2.8, 2);
      r.back((k) => h.shieldRack(k, clamp(r.w * 0.3, 1.4, 2.6)), 0);
      r.back((k, n) => h.beast(k, n), -0.8);
      r.back((k, n) => h.beast(k, n + 0.5), 0.9);
      r.more([(k, n) => g.trophy(k, n), (k, n) => h.showcase(k, g.gem, n)], 4);
      r.fill([
        (k, n) => g.trophy(k, n),
        benchy,
        crystal,
        (k) => g.armour(k),
        (k, n) => h.standard(k, n),
      ]);
    },
  ],
  armoury: [
    (r) => {
      const n = clamp(Math.floor(r.w / 2.4), 1, 4);
      for (let i = 0; i < n; i++)
        r.back(
          (k, m) => g.rack(k, clamp(r.w / n - 0.5, 1.3, 2.2), m),
          n > 1 ? -1 + (i * 2) / (n - 1) : 0,
        );
      r.mid((k) => h.dummy(k), 0, 0.15, { work: true });
      r.rug(2.6, 2.2);
      r.sides((k) => h.shieldRack(k, clamp(r.d * 0.32, 1.3, 2.2)), 0);
      r.more([(k) => h.dummy(k), (k) => g.grindstone(k, 0.42)], 3);
      r.fill([
        (k, n) => h.spears(k, n),
        chest,
        (k) => g.armour(k),
        barrel,
        locker,
      ]);
    },
    (r) => {
      r.mid((k) => h.bolter(k), 0, 0.05, { work: true, yaw: 0.25 });
      r.back((k) => h.shieldRack(k, clamp(r.w * 0.3, 1.4, 2.4)), 0);
      r.back((k) => g.armour(k), -0.5);
      r.back((k) => g.armour(k), 0.5);
      r.back((k, n) => h.spears(k, n), -0.9);
      r.back((k, n) => h.spears(k, n), 0.9);
      r.more([(k, n) => g.crates(k, n, 2, g.blade), (k) => h.dummy(k)], 3);
      r.fill([
        (k, n) => g.rack(k, 1.5, n),
        chest,
        crates,
        (k) => g.armour(k),
        (k, n) => h.standard(k, n),
      ]);
    },
    (r) => {
      // Sharpened here, and tried out next door.
      r.back(
        (k, n) => bench(k, clamp(r.w * 0.3, 1.5, 2.4), g.blade, n),
        -0.3,
        true,
      );
      r.mid((k) => g.grindstone(k, 0.5), 0.1, 0.2, { work: true });
      r.wall("left", (k, n) => g.rack(k, clamp(r.d * 0.36, 1.3, 2.4), n), 0);
      r.wall("right", (k, n) => g.rack(k, clamp(r.d * 0.36, 1.3, 2.4), n), 0);
      r.back((k) => h.cage(k, 1.4, g.blade), 0.7);
      r.more(
        [(k) => g.anvil(k), (k) => h.dummy(k), (k, n) => h.spears(k, n)],
        3,
      );
      r.fill([
        (k, n) => h.spears(k, n),
        (k) => g.armour(k),
        chest,
        locker,
        (k) => h.shieldRack(k, 1.4),
      ]);
    },
  ],
  fungus: [
    (r) => {
      r.back((k, n) => h.steps(k, clamp(r.w * 0.34, 1.5, 2.8), n), -0.5, true);
      r.back((k, n) => h.steps(k, clamp(r.w * 0.34, 1.5, 2.8), n), 0.6);
      const w = clamp(r.w * 0.3, 1.4, 3);
      r.mid(
        (k, n) => g.bedOfCaps(k, w, 0.7, n, true),
        r.w > 8 ? -0.42 : 0,
        0.35,
      );
      r.over((k) => h.drizzle(k, w));
      r.more([(k, n) => g.bedOfCaps(k, w, 0.7, n + 1, true)], 2);
      r.fill([
        (k) => h.tank(k, 0.42),
        (k, n) => h.logs(k, 1.4, n),
        sack,
        barrel,
        (k, n) => g.bedOfCaps(k, 1.4, 0.6, n, true),
      ]);
    },
    (r) => {
      // It was here first. The house was built round it.
      r.mid((k, n) => h.giantCap(k, 2.2, n), 0, 0, { ring: 0.7 });
      r.back((k, n) => h.logs(k, clamp(r.w * 0.3, 1.4, 2.6), n), -0.6, true);
      r.back((k, n) => h.logs(k, clamp(r.w * 0.3, 1.4, 2.6), n), 0.6);
      r.sides(
        (k, n) => g.bedOfCaps(k, clamp(r.d * 0.34, 1.2, 2.4), 0.65, n, true),
        0.1,
      );
      r.more([(k, n) => h.giantCap(k, 1.6, n), (k) => g.bench(k, 1.3)], 3);
      r.fill([
        cap,
        (k, n) => g.potted(k, 1.02, n),
        sack,
        (k) => h.pump(k),
        (k, n) => h.trays(k, 1.3, g.cap, n),
      ]);
    },
    (r) => {
      r.sides((k, n) => h.steps(k, clamp(r.d * 0.4, 1.4, 2.8), n), 0, true);
      r.back((k, n) => h.trays(k, clamp(r.w * 0.22, 1.2, 2), g.cap, n), -0.3);
      r.back((k) => h.tank(k, 0.46), 0.4);
      r.mid(tableSet(1.5, 0, stool, g.cap), 0, 0.15, { work: true });
      r.over((k) => h.drizzle(k, 1.8), 0, -0.5);
      r.more(
        [
          (k, n) => g.bedOfCaps(k, 1.8, 0.7, n, true),
          (k) => h.handCart(k, g.cap),
        ],
        3,
      );
      r.fill([sack, (k, n) => h.logs(k, 1.4, n), crates, cap, barrel]);
    },
  ],
  lodge: [
    (r) => {
      // Slung as close as the rent allows.
      const n = clamp(Math.floor(r.w / 1.7), 2, 6);
      for (let i = 0; i < n; i++)
        r.wall("back", (k) => g.hammock(k), -1 + (i * 2) / (n - 1), {
          gap: r.w > 5 ? 0.35 : 0,
        });
      if (r.d > 6.4)
        for (const x of [-0.6, -0.2, 0.2, 0.6])
          r.mid((k) => g.hammock(k), x, 0.55, { yaw: PI / 2, far: 0.6 });
      r.more([ringSet(roundTable(0.45, g.bottle), 0.88, 2, stool)], 2);
      r.fill([locker, chest, (k) => h.pegs(k, 1.4), lamp, sack, benchy]);
    },
    (r) => {
      const [bed] = bedOf(r);
      const n = clamp(Math.floor(r.d / 1.9), 1, 4);
      for (let i = 0; i < n; i++)
        for (const side of r.w > 5.2
          ? (["left", "right"] as const)
          : (["left"] as const))
          r.wall(
            side,
            side === "left"
              ? (k) => g.hammock(k)
              : r.is("goblin")
                ? (k) => g.hammock(k)
                : bed,
            n > 1 ? -1 + (i * 2) / (n - 1) : -0.3,
            { gap: 0.25 },
          );
      r.back((k) => h.pegs(k, 1.5), 0);
      r.mid(
        ringSet((k) => g.hearth(k, 0.5), 1.15, 2, stool),
        0,
        0.2,
        { far: 0.8 },
      );
      r.back((k) => h.towels(k), 0.5);
      r.fill([locker, trunksOf, lamp, (k) => g.basin(k), chest]);
    },
    (r) => {
      // The dear beds are at the back and have a door.
      r.back((k) => h.cupboardBed(k), -0.8);
      r.back((k) => h.cupboardBed(k), 0);
      r.back((k) => h.cupboardBed(k), 0.8);
      r.mid((k) => g.hammock(k), -0.4, 0.4, { yaw: PI / 2 });
      r.mid((k) => g.hammock(k), 0.4, 0.4, { yaw: PI / 2 });
      if (r.big) r.mid((k) => h.warmPipe(k, 0.24), 0, -0.05);
      r.more(
        [
          (k, n) => ringSet((k) => h.game(k), 0.95, 2, stool)(k, n),
          (k) => g.hammock(k),
        ],
        2,
      );
      r.fill([
        locker,
        chest,
        (k) => h.towels(k, 1),
        sack,
        (k) => h.pegs(k, 1.3),
        lamp,
      ]);
    },
  ],
  landing: [
    (r) => {
      r.back((k) => h.windowSeat(k, clamp(r.w * 0.44, 1.7, 3)), 0);
      r.mid(
        ringSet((k) => h.game(k), 0.92, 2, stool),
        0,
        0.35,
      );
      r.rug(3, 1.8);
      r.back((k, n) => g.potted(k, 1.5, n), -0.8);
      if (r.big) r.mid((k) => h.warmPipe(k, 0.24), 0.45, -0.05);
      r.more(
        [
          (k, n) => ringSet(roundTable(0.4, g.book), 0.95, 2, soft)(k, n),
          (k, n) => ringSet((k) => h.game(k), 0.95, 2, stool)(k, n),
        ],
        3,
      );
      r.fill([cap, lamp, shelf(g.book, 1.3), chest, benchy, crystal]);
    },
    (r) => {
      r.sides((k) => h.windowSeat(k, clamp(r.d * 0.4, 1.5, 2.4)), -0.1);
      r.mid((k) => h.warmPipe(k, 0.26), 0, 0);
      r.rug(2.2, 2);
      r.back(shelf(g.book, 1.6), 0);
      r.more(
        [
          (k, n) => ringSet((k) => h.game(k), 0.95, 2, stool)(k, n),
          (k, n) => h.giantCap(k, 1.6, n),
        ],
        3,
      );
      r.fill([
        lamp,
        cap,
        (k) => h.mugRack(k),
        chest,
        crystal,
        (k) => g.gong(k, 0.4),
      ]);
    },
    (r) => {
      // From here one has a long look down before going on up.
      r.back((k) => h.windowSeat(k, clamp(r.w * 0.34, 1.6, 2.4)), -0.6);
      r.mid((k) => g.spyglass(k, 0.85), 0.35, 0);
      r.rug(1.8, 1.6);
      r.back((k) => h.tubes(k, 1), 0.7);
      r.mid(ringSet(roundTable(0.42, g.bottle), 0.98, 2, soft), -0.3, 0.45);
      r.more([(k) => g.bench(k, 1.5), cap], 2);
      r.fill([
        cap,
        lamp,
        (k, n) => h.brollies(k, n),
        shelf(g.jar, 1.2, 1.6),
        chest,
      ]);
    },
  ],
  lesson: [
    (r) => {
      // Rows. The ones at the back can see the lift from the window.
      r.back((k, n) => h.slate(k, clamp(r.w * 0.36, 1.6, 2.8), n), 0, true);
      const m = clamp(Math.floor((r.w - 1) / 1.7), 2, 6);
      const rows = clamp(Math.floor((r.d - 2.2) / 1.5), 1, 4);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < m; i++)
          r.mid(
            (k, n) => h.pupil(k, n),
            (-1 + (i * 2) / (m - 1)) * 0.72,
            rows > 1 ? -0.2 + (j * 0.95) / (rows - 1) : 0.4,
            { far: 0.3, ring: 0.5 },
          );
      r.back((k) => h.abacus(k, 1.1), -0.8);
      r.back(shelf(g.book, 1.3), 0.8);
      r.fill([
        (k, n) => h.scrollTub(k, n),
        cap,
        chest,
        lamp,
        (k) => h.pegs(k, 1.2),
      ]);
    },
    (r) => {
      // Round the thing itself. One may touch it, once.
      r.mid(
        ringSet((k) => h.walker(k), 1.25, r.big ? 4 : 2, stool),
        0,
        0.1,
        { work: true },
      );
      r.rug(3.4, 3);
      r.back((k, n) => h.slate(k, clamp(r.w * 0.28, 1.4, 2.2), n), -0.4, true);
      r.back((k, n) => g.board(k, 1.5, n), 0.6);
      r.more(
        [
          (k, n) => h.model(k, n),
          (k, n) => h.pupil(k, n),
          (k, n) => h.pupil(k, n + 1),
        ],
        5,
      );
      r.fill([
        shelf(g.cog, 1.4),
        (k) => h.abacus(k, 1),
        (k, n) => h.partsTub(k, n),
        benchy,
        cap,
      ]);
    },
    (r) => {
      r.sides((k) => {
        g.table(k, clamp(r.d * 0.34, 1.2, 2.2), 0.6);
        k.at(0, 0, 0.62, 0, () => g.bench(k, clamp(r.d * 0.3, 1.1, 1.9)));
      }, 0.1);
      r.back((k) => h.lectern(k), 0, true);
      r.back((k, n) => h.slate(k, 1.6, n), 0.45);
      r.back((k) => h.abacus(k, 1.1), -0.55);
      r.mid((k) => h.mapTable(k, r.big ? 0.95 : 0.6), 0, 0.2);
      r.more([(k, n) => h.pupil(k, n), (k, n) => h.model(k, n)], 4);
      r.fill([
        shelf(g.book, 1.3),
        (k, n) => h.scrollTub(k, n),
        lamp,
        (k) => h.pegs(k, 1.2),
        chest,
      ]);
    },
  ],
  scrolls: [
    (r) => {
      const w = clamp(r.w * 0.36, 1.6, 3.2);
      r.back((k, n) => h.ladderShelf(k, w, g.scroll, n), -0.6);
      r.back((k, n) => h.ladderShelf(k, w, g.book, n), 0.6);
      r.mid((k) => h.lectern(k), 0, 0.2, { work: true });
      r.rug(2.4, 1.8);
      r.sides(
        (k, n) => g.pigeonholes(k, clamp(r.d * 0.32, 1.1, 2), 1.9, g.scroll, n),
        0,
      );
      r.more(
        [
          (k, n) => ringSet(roundTable(0.5, g.book), 0.95, 2, chair)(k, n),
          (k, n) => h.scrollTub(k, n),
        ],
        3,
      );
      r.fill([(k, n) => h.scrollTub(k, n), lamp, chest, chairs, cap]);
    },
    (r) => {
      // Whoever reads here has read most of it before, and disagrees.
      r.mid(
        tableSet(clamp(r.w * 0.3, 1.5, 2.8), r.w > 7 ? 2 : 1, chair, g.scroll),
        0,
        0.15,
      );
      r.back(
        (k, n) =>
          g.pigeonholes(k, clamp(r.w * 0.5, 1.7, 4.2), 2.1, g.scroll, n),
        0,
        true,
      );
      r.sides((k, n) => h.scrollTub(k, n), 0);
      r.more(
        [
          (k, n) =>
            beside((k) => g.armchair(k), roundTable(0.3, g.lampling), 1)(k, n),
          (k) => h.lectern(k),
        ],
        3,
      );
      r.fill([
        shelf(g.book, 1.5),
        (k, n) => h.scrollTub(k, n),
        lamp,
        chest,
        (k, n) => h.posted(k, 1.2, n),
      ]);
    },
    (r) => {
      r.sides(
        (k, n) =>
          h.ladderShelf(
            k,
            clamp(r.d * 0.42, 1.4, 2.8),
            n % 2 > 1 ? g.book : g.scroll,
            n,
          ),
        0,
      );
      r.back((k) => h.highDesk(k), 0, true);
      r.back((k, n) => h.lockBoxes(k, 1.4, n), -0.7);
      r.mid(
        ringSet(
          (k) => h.mapTable(k, 0.6),
          1.1,
          2,
          r.is("orc", "troll") ? stool : soft,
        ),
        0,
        0.25,
      );
      r.rug(3, 2);
      r.more([(k) => h.lectern(k), (k, n) => h.scrollTub(k, n)], 3);
      r.fill([
        shelf(g.scroll, 1.3),
        (k, n) => h.scrollTub(k, n),
        lamp,
        chest,
        crystal,
      ]);
    },
  ],
  vault: [
    (r) => {
      r.back((k) => g.vault(k, r.w > 5 ? 1 : 0.8), 0, true);
      r.mid((k) => h.coins(k, 0.7), -0.35, 0.25);
      r.sides(
        (k) =>
          h.cage(
            k,
            clamp(r.d * 0.3, 1.2, 2),
            r.ware === g.jar ? g.ingot : r.ware,
          ),
        0,
      );
      r.back((k) => h.safe(k), -0.85);
      r.back((k) => h.safe(k, 0.85), 0.85);
      r.more([(k) => h.coins(k, 0.55), (k) => h.scales(k), chest], 4);
      r.fill([
        chest,
        (k, n) => h.lockBoxes(k, 1.4, n),
        (k) => h.safe(k, 0.8),
        lamp,
        (k) => g.armour(k),
      ]);
    },
    (r) => {
      // Rent for a box is paid in advance, also by whoever forgot which it was.
      const w = clamp(r.w * 0.32, 1.4, 3);
      r.back((k, n) => h.lockBoxes(k, w, n), -0.5);
      r.back((k, n) => h.lockBoxes(k, w, n + 3), 0.5);
      r.sides((k, n) => h.lockBoxes(k, clamp(r.d * 0.32, 1.2, 2.2), n), 0);
      r.mid(
        (k, n) => ringSet(roundTable(0.5, g.ingot), 0.95, 2, stool)(k, n),
        0,
        0.2,
        { work: true },
      );
      r.more([(k) => h.scales(k), (k) => h.safe(k, 0.9)], 3);
      r.fill([
        (k) => h.safe(k, 0.8),
        chest,
        lamp,
        (k) => h.highDesk(k),
        (k) => g.armour(k),
      ]);
    },
    (r) => {
      r.mid((k) => h.cage(k, 1.7, g.gem), 0, 0.05, { work: true });
      const n = clamp(Math.floor(r.w / 1.9), 2, 6);
      for (let i = 0; i < n; i++)
        r.back(
          (k) => h.safe(k, 0.8 + (i % 3) * 0.3),
          -1 + (i * 2) / (n - 1),
          !i,
        );
      r.more([(k) => h.coins(k, 0.6), chest, (k) => h.scales(k)], 4);
      r.fill([
        (k, n) => h.showcase(k, g.gem, n),
        chest,
        (k, n) => h.lockBoxes(k, 1.3, n),
        lamp,
        benchy,
      ]);
    },
  ],
  drums: [
    (r) => {
      // They can be heard through three floors. That is what they are for.
      r.back((k) => h.greatDrum(k, r.w > 5 ? 0.85 : 0.6), 0, true);
      r.mid((k, n) => g.drums(k, n), 0, 0.25, { work: true });
      r.rug(3, 2.2);
      r.back((k) => h.horn(k), -0.8);
      r.back((k) => g.gong(k, 0.6), 0.8);
      r.more([(k, n) => g.drums(k, n + 2), pad, (k) => g.bench(k, 1.4)], 4);
      r.fill([
        (k, n) => h.standard(k, n),
        pad,
        lamp,
        chest,
        (k) => g.stool(k),
        barrel,
      ]);
    },
    (r) => {
      r.back((k) => h.organ(k, clamp(r.w * 0.3, 1.5, 2.6)), 0, true);
      const rows = r.d > 6.5 ? 2 : 1;
      for (let j = 0; j < rows; j++)
        for (const x of r.w > 6 ? [-0.4, 0.4] : [0])
          r.mid(
            (k) => g.bench(k, clamp(r.w * 0.26, 1.3, 2.2)),
            x,
            0.2 + j * 0.5,
            { far: 0.6 },
          );
      r.back((k) => g.boiler(k, 0.42, 1.4), 0.7);
      r.back((k) => h.greatDrum(k, 0.6), -0.7);
      r.fill([
        (k, n) => g.drums(k, n),
        lamp,
        (k) => h.horn(k),
        cap,
        (k, n) => h.standard(k, n),
        chest,
      ]);
    },
    (r) => {
      // All in a ring, so that nobody can say afterwards who began.
      r.mid(
        (k, n) =>
          ringSet((k) => g.gong(k, 0.5), 1.3, r.big ? 4 : 2, stool)(k, n),
        0,
        0,
        { work: true },
      );
      r.rug(3.4, 3);
      r.sides((k) => h.greatDrum(k, 0.6), 0);
      r.back((k) => g.bell(k, 0.45), -0.6);
      r.back((k) => h.organ(k, 1.5), 0.5);
      r.more([(k, n) => g.drums(k, n), (k) => h.horn(k)], 4);
      r.fill([
        (k, n) => g.drums(k, n),
        pad,
        chest,
        lamp,
        (k, n) => h.standard(k, n),
      ]);
    },
  ],
  lookout: [
    (r) => {
      r.mid((k) => g.spyglass(k, r.big ? 1.15 : 0.9), 0.2, 0.2, { work: true });
      r.rug(2.4, 2.2);
      r.back((k) => g.gong(k, 0.55), 0.7, true);
      r.back((k) => h.windowSeat(k, clamp(r.w * 0.3, 1.5, 2.4)), -0.3);
      r.back((k, n) => h.flags(k, n), 1);
      r.more(
        [
          (k, n) => ringSet((k) => h.mapTable(k, 0.6), 1.05, 2, stool)(k, n),
          (k) => h.signal(k),
        ],
        3,
      );
      r.fill([
        (k) => h.tubes(k, 1.1),
        chest,
        lamp,
        (k, n) => h.scrollTub(k, n),
        (k) => h.pegs(k, 1.2),
        barrel,
      ]);
    },
    (r) => {
      // Three short is a ship, three long is a stone, and one very long is Grubb asleep on the lever.
      r.mid((k) => h.signal(k), 0, 0.1, { work: true });
      r.back((k) => h.tubes(k, clamp(r.w * 0.2, 1, 1.8)), 0, true);
      r.back((k, n) => h.flags(k, n), -0.5);
      r.back((k, n) => h.flags(k, n + 1), 0.5);
      r.wall("left", (k, n) => g.desk(k, n), 0);
      r.more(
        [
          (k) => g.spyglass(k, 0.9),
          (k) => h.mapTable(k, 0.7),
          (k) => h.horn(k),
        ],
        4,
      );
      r.fill([
        (k, n) => h.posted(k, 1.3, n),
        (k) => g.bell(k, 0.4),
        locker,
        chest,
        cap,
        lamp,
      ]);
    },
    (r) => {
      r.mid(
        ringSet(
          (k) => h.mapTable(k, r.big ? 0.95 : 0.62),
          r.big ? 1.4 : 1.1,
          2,
          stool,
        ),
        -0.1,
        0.1,
        { work: true },
      );
      r.rug(3.4, 2.4);
      r.back((k) => g.bell(k, 0.55), -0.6, true);
      r.back((k) => h.windowSeat(k, 1.7), 0.3);
      r.wall("right", (k) => h.horn(k), 0);
      r.more([(k) => g.spyglass(k, 1), (k) => g.spyglass(k, 0.8)], 2);
      r.fill([
        (k, n) => h.flags(k, n),
        (k) => h.tubes(k, 1),
        (k, n) => g.rack(k, 1.3, n),
        chest,
        lamp,
        barrel,
      ]);
    },
  ],
};
/** What hangs on the lines, and what lies on the trays, by what the house does. */
const whatDries = (r: Setter) =>
  /cloth|weav|dye|bath|wash|heal|tailor|rag/i.test(r.u.words)
    ? "cloth"
    : /farm|mushroom|cap|fung|spore/i.test(r.u.words)
      ? "caps"
      : r.one(["meat", "caps", "cloth"] as const, 17);
const dryWare = (r: Setter) => {
  const what = whatDries(r);
  return r.ware !== g.jar
    ? r.ware
    : what === "caps"
      ? g.cap
      : what === "cloth"
        ? g.boot
        : g.jar;
};
function trunksOf(k: Kit, n: number) {
  h.trunks(k, n);
}
function pad(k: Kit) {
  h.cushions(k, 0.55);
}
function stoolP(k: Kit) {
  g.stool(k);
}
function heapOfSacks(k: Kit) {
  k.thing("sacks", () => {
    for (const [x, z, y] of [
      [-0.34, 0.14, 0],
      [0.34, 0.1, 0],
      [0, -0.36, 0],
      [0.02, 0.02, 0.42],
    ])
      k.at(x, y, z, x, () => g.sack(k));
  });
}
/** Where somebody has something to do there, and not only sits about. */
const AT_WORK: Partial<Record<Upstairs, number>> = {
  ...{ hall: 1, cookpit: 1, den: 0, bunks: 0, nest: 0, tinker: 1, scrub: 0 },
  ...{ loft: 0, lodge: 0, landing: 0 },
};
export const UPSTAIRS = Object.fromEntries(
  (Object.keys(RECIPES) as Upstairs[]).map((kind, i) => [
    kind,
    (u: Upper): Furnished => {
      const r = new Setter(u);
      const list = RECIPES[kind];
      list[Math.floor(dice(u.seed * 1.9 + i * 7.7) * list.length)](r);
      return r.done(
        AT_WORK[kind] ?? clamp(Math.round(u.w * u.d * 0.045), 1, 4),
      );
    },
  ]),
) as Record<Upstairs, (u: Upper) => Furnished>;

/**
 * The rooms themselves: the one each building is known for (`MAIN`, by role) and whatever is over and under it
 * (`UPSTAIRS`, by floor kind). Each fits any rectangle it is given, `w` across and `d` deep, its back wall at -d/2 and
 * the eye at +d/2, and says where people work, sit and sleep. In room units; drawn by `furnish.ts`.
 */
import type { Kit } from "../kit";
import type { Folk } from "../land";
import * as f from "./furnish";
import { FIT, SEAT, type Hand } from "./furnish";
import type { FloorKind, Role } from "./roles";

/** What somebody does on a spot: stand, work there, sit or lie; `up` is how high the seat or the bed is. */
export type Act = "stand" | "work" | "sit" | "lie";
export interface Stand {
  x: number;
  z: number;
  face: number;
  act: Act;
  up?: number;
  /** who it is made for */
  folk?: Folk;
  /** what one does here with the thing in front: "stirs the pot on the fire" */
  use?: string;
}
export interface Plan {
  w: number;
  d: number;
  round?: boolean;
  /** whoever keeps it and works there, the first for the one who keeps it */
  posts: Stand[];
  /** guests, the family at table, those who wait */
  seats: Stand[];
  /** where they sleep */
  beds: Stand[];
  draw(k: Kit): void;
}
export interface About {
  hand: Hand;
  role: Role;
  /** who comes in: the peoples of that terrace, the house's own first */
  guests: readonly Folk[];
  /** 1 or -1: which way round the room is */
  s: number;
}
const TAU = Math.PI * 2;
const BED_TOP: Record<Folk, number> = { human: 0.5, dwarf: 0.58, gnome: 1.02, elf: 0.4 };

/** Collects what a room draws and where its people go. */
class R {
  posts: Stand[] = [];
  seats: Stand[] = [];
  beds: Stand[] = [];
  private draws: ((k: Kit) => void)[] = [];
  readonly h: Hand;
  constructor(
    readonly a: About,
    readonly w: number,
    readonly d: number,
  ) {
    this.h = a.hand;
  }
  get back() {
    return -this.d / 2;
  }
  get front() {
    return this.d / 2;
  }
  /** x mirrored when the room is the other way round */
  x(v: number) {
    return v * this.a.s;
  }
  do(draw: (k: Kit) => void) {
    this.draws.push(draw);
    return this;
  }
  post(x: number, z: number, face: number, act: Act = "work") {
    this.posts.push({ x, z, face, act });
    return this;
  }
  seat(x: number, z: number, face: number, folk: Folk) {
    this.seats.push({ x, z, face, act: "sit", up: SEAT[folk], folk });
  }
  stand(x: number, z: number, face: number) {
    this.seats.push({ x, z, face, act: "stand" });
  }
  chair(x: number, z: number, face: number, folk: Folk = this.h.folk, guest = true) {
    this.do((k) => f.chair(k, this.h, x, z, face, folk));
    if (guest) this.seat(x, z, face, folk);
    else this.posts.push({ x, z, face, act: "sit", up: SEAT[folk], folk });
  }
  /** A table with chairs round it for the peoples that come; `n` a side. */
  dine(x: number, z: number, face: number, w: number, d: number, folks: readonly Folk[], n = Math.max(1, Math.floor(w / 0.75)), lay = true) {
    const h = this.h;
    const folk = folks[0] ?? h.folk;
    this.do((k) => {
      f.table(k, h, x, z, face, w, d, false, folk);
      if (lay) f.laid(k, h, x, z, w * 0.9, d, folk);
    });
    const [c, s] = [Math.cos(face), Math.sin(face)];
    const at = (u: number, v: number): [number, number] => [x + (u * c + v * s) * FIT[folk], z + (-u * s + v * c) * FIT[folk]];
    let i = 0;
    for (const side of [-1, 1])
      for (let j = 0; j < n; j++) {
        const u = (j - (n - 1) / 2) * (w / n);
        const [px, pz] = at(u, side * (d / 2 + 0.38));
        this.chair(px, pz, face + (side < 0 ? 0 : Math.PI), folks[i++ % folks.length] ?? folk);
      }
  }
  round(x: number, z: number, r: number, folks: readonly Folk[], n = 4) {
    const h = this.h;
    this.do((k) => f.table(k, h, x, z, 0, r * 2, r * 2, true, folks[0]));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.3;
      this.chair(x + Math.sin(a) * (r + 0.4), z + Math.cos(a) * (r + 0.4), a + Math.PI, folks[i % folks.length]);
    }
  }
  bed(x: number, z: number, face: number, folk: Folk = this.h.folk, two = false) {
    this.do((k) => f.bed(k, this.h, x, z, face, folk, two));
    const s = FIT[folk];
    const foot = (2.05 / 2 - 0.12) * s;
    for (const off of two ? [-0.34, 0.34] : [0]) {
      const [u, v] = [off * s, foot];
      this.beds.push({
        x: x + u * Math.cos(face) + v * Math.sin(face),
        z: z - u * Math.sin(face) + v * Math.cos(face),
        face,
        act: "lie",
        up: BED_TOP[folk] * s + 0.08,
        folk,
      });
    }
  }
  bunk(x: number, z: number, face: number, folk: Folk = this.h.folk) {
    this.do((k) => f.bunk(k, this.h, x, z, face, folk));
    const s = FIT[folk];
    for (const y of [0.48, 1.38]) {
      const v = 0.88 * s;
      this.beds.push({ x: x + v * Math.sin(face), z: z + v * Math.cos(face), face, act: "lie", up: y * s, folk });
    }
  }
  bench(x: number, z: number, face: number, long: number) {
    const folk = this.a.guests[0] ?? this.h.folk;
    this.do((k) => f.bench(k, this.h, x, z, face, long, folk));
    for (const u of along(long, 0.6)) this.seat(x + u * Math.cos(face) * FIT[folk], z - u * Math.sin(face) * FIT[folk], face, folk);
  }
  /** Small things of the household's own, chosen and placed by its seed along the wall before the eye, so no two homes alike. */
  extras(n: number) {
    const h = this.h;
    const slots = along(Math.max(1, this.w - 1.2), 0.9);
    const pieces = [
      (k: Kit, x: number, z: number) => f.chest(k, h, x, z, Math.PI),
      (k: Kit, x: number, z: number) => f.crate(k, x, z, f.q(h, 91) * 2),
      (k: Kit, x: number, z: number) => f.barrel(k, x, z, 0.8),
      (k: Kit, x: number, z: number) => f.toyThrum(k, x, z),
      (k: Kit, x: number, z: number) => f.sacks(k, h, x, z, 2),
      (k: Kit, x: number, z: number) => f.wash(k, h, x, z, Math.PI),
    ];
    for (let i = 0; i < n; i++) {
      const x = slots[Math.floor(f.q(h, 80 + i) * slots.length) % slots.length] + (f.q(h, 85 + i) - 0.5) * 0.4;
      const piece = pieces[Math.floor(f.q(h, 90 + i) * pieces.length) % pieces.length];
      this.do((k) => piece(k, x, this.front - 0.45));
    }
  }
  plan(round = false): Plan {
    const draws = this.draws;
    return { w: this.w, d: this.d, round, posts: this.posts, seats: this.seats, beds: this.beds, draw: (k) => draws.forEach((d) => d(k)) };
  }
}
const along = (w: number, step: number) => {
  const n = Math.max(1, Math.floor(w / step));
  return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * (w / n));
};
/** Goods by trade: the colours on shelves and tables. */
const GOODS: Partial<Record<Role, readonly string[]>> = {
  baker: ["#d8a05a", "#c88a48", "#e8c890", "#b8783a"],
  chandler: ["#f0e8d0", "#e8d8a0", "#d8c070", "#c8a050"],
  junk: ["#8a7a6a", "#6a8a9a", "#a86a4a", "#c8b088", "#5a5a5e"],
  herbs: ["#6a8a4a", "#a8784a", "#7a6a9a", "#c8c070"],
  apothecary: ["#e0a0c0", "#a0d0a0", "#f0d080", "#a0c0f0", "#c8c8c8"],
  perfume: ["#f0b0c8", "#c8b0f0", "#f0e0a0", "#b0e0e0"],
  cobbler: ["#7a4a30", "#5a3a28", "#8a5a3a", "#3a2a24"],
  tailor: ["#a8323a", "#2f6a8a", "#d0a040", "#4a7a5a", "#7a4a8a"],
  furrier: ["#e8e4dc", "#a8885a", "#6a5a4a", "#c8c0b0"],
  books: ["#7a2a2a", "#2a4a6a", "#4a5a2a", "#6a4a2a", "#a8843a"],
  cookshop: ["#c8743a", "#e0c070", "#8a4a3a"],
  butcher: ["#a83a3a", "#c85a4a", "#e8c8b0"],
  maps: ["#e0d2a8", "#c8b88a", "#a89868"],
  dyer: ["#a8323a", "#2f4a9a", "#d0a040", "#3a8a5a", "#7a3a8a"],
  clocks: ["#c8983c", "#a8a8b0", "#e0b060"],
  glass: ["#bfe8ff", "#a0e0d0", "#e0c8ff", "#ffe0a0"],
  jeweller: ["#bfe8ff", "#e0a0c0", "#a0e0b0", "#f0d080"],
  gems: ["#bfe8ff", "#e0a0c0", "#a0e0b0", "#f0d080", "#ff9a7a"],
  lenses: ["#dff4ff", "#cfe8f0", "#e8f8ff"],
  harness: ["#7a4a30", "#a87a50", "#5a3a28"],
  cooper: ["#8a6038", "#a07850"],
  armourer: ["#a8b0ba", "#8a929e", "#c0c8d2"],
};
const goods = (r: Role) => GOODS[r] ?? ["#a87850", "#8a6a4a", "#c8b088", "#6a8a9a"];

/** What each trade shows, so a stranger names it at a glance. */
const WARE: Partial<Record<Role, f.Ware>> = {
  baker: "loaves", cookshop: "pies", cobbler: "boots", chandler: "candles", butcher: "meat", harness: "harness", junk: "junk",
  tailor: "cloth", weaver: "cloth", dyer: "cloth", furrier: "furs", apothecary: "bottles", perfume: "bottles", herbs: "bottles",
  cooper: "casks", tanner: "furs", smithy: "iron", armourer: "iron", alehouse: "casks", tavern: "casks",
};
/** Puts the trade's wares on a spot of the room: along the side wall near the front, where the eye looks in. */
const showWares = (r: R, x: number, z: number, face: number, w = 1.4) => {
  const ware = WARE[r.a.role];
  if (ware) r.do((k) => f.wares(k, r.h, x, z, face, w, ware));
};
// ── the room each is known for ────────────────────────────────────────────
/** A shop: a counter across, shelves behind it, the trade's own piece, and room before it for who buys. */
const shop = (piece: (r: R) => void, w = 7, d = 5.5) => (a: About): Plan => {
  const r = new R(a, w, d);
  const h = r.h;
  const b = r.back;
  r.do((k) => f.shelves(k, h, 0, b + 0.25, 0, w * 0.8, 2.1, goods(a.role)));
  r.do((k) => f.counter(k, h, r.x(-0.6), b + 1.6, 0, w * 0.45));
  r.post(r.x(-0.6), b + 1.05, 0);
  r.do((k) => f.till(k, h, r.x(-1.1), b + 1.6, 0));
  piece(r);
  showWares(r, r.x(-w / 2 + 0.45), 1.0, r.a.s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.min(1.6, d * 0.35));
  for (const u of along(w * 0.5, 1.1)) r.stand(u + r.x(-0.6), b + 2.6, Math.PI);
  r.do((k) => f.lamp(k, h, 0, 0, 3.2));
  return r.plan();
};
/** A workshop: benches against the walls, the trade's piece in the middle. */
const work = (piece: (r: R) => void, w = 7, d = 5.5, tools: "wood" | "fine" | "leather" = "wood") => (a: About): Plan => {
  const r = new R(a, w, d);
  const h = r.h;
  r.do((k) => f.workbench(k, h, r.x(-w / 4), r.back + 0.45, 0, w * 0.4, tools));
  r.post(r.x(-w / 4), r.back + 1.2, Math.PI);
  piece(r);
  showWares(r, r.x(-w / 2 + 0.45), r.front - 1.2, r.a.s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.min(1.6, d * 0.35));
  r.do((k) => f.lamp(k, h, 0, 0.5, 3.2));
  return r.plan();
};
const tavern = (big: boolean) => (a: About): Plan => {
  const [w, d] = big ? [9.5, 8] : [8, 6.5];
  const r = new R(a, w, d);
  const h = r.h;
  const b = r.back;
  // The bar: barrels behind it, the keeper and a server at it.
  r.do((k) => {
    f.counter(k, h, r.x(-w / 2 + 1.9), b + 1.5, 0, 3);
    for (const [i, u] of along(2.6, 0.7).entries()) f.barrel(k, r.x(-w / 2 + 1.9) + u, b + 0.45, 1, i % 2 ? "#8a6038" : "#7a5030");
  });
  r.post(r.x(-w / 2 + 1.6), b + 0.95, 0);
  r.post(r.x(-w / 2 + 2.6), b + 1, 0);
  r.do((k) => f.hearth(k, h, r.x(w / 2 - 1.6), b + 0.3, 0, 1.6));
  // Tables for all the peoples of the terrace, each with chairs of its size.
  const g = a.guests;
  r.dine(r.x(-1), 0.6, 0, 2, 0.8, [g[0], g[1] ?? g[0]], 2);
  r.dine(r.x(2.4), 0.9, Math.PI / 2, 1.6, 0.8, [g[2] ?? g[0], g[3] ?? g[0]], 2);
  if (big) r.round(r.x(-2.6), 2.6, 0.55, [g[3] ?? g[0], g[1] ?? g[0], g[0]], 3);
  for (const u of [-1.2, 0.2]) r.stand(r.x(-w / 2 + 1.9 + u), b + 2.4, Math.PI);
  r.do((k) => {
    f.lamp(k, h, r.x(-1), 0.6, 3.2);
    f.lamp(k, h, r.x(2.4), 0.9, 3.2);
  });
  return r.plan();
};
export const MAIN: Record<Role, (a: About) => Plan> = {
  home: (a) => kitchen(a, 6.5, 5),
  bunkhouse: (a) => {
    const r = new R(a, 8.5, 6.5);
    for (const u of along(7, 1.5)) r.bunk(u, r.back + 1.15, 0, a.guests[Math.abs(Math.round(u)) % a.guests.length]);
    r.dine(0, 1.6, 0, 3, 0.85, a.guests, 3);
    r.do((k) => f.hearth(k, r.h, r.x(3.6), 2.6, -Math.PI / 2, 1.2));
    return r.plan();
  },
  tavern: tavern(false),
  alehouse: tavern(true),
  inn: (a) => {
    const r = new R(a, 9, 7);
    const h = r.h;
    r.do((k) => f.hearth(k, h, 0, r.back + 0.3, 0, 2));
    r.dine(r.x(-1.6), 0.6, 0, 3.2, 0.9, a.guests, 3);
    r.do((k) => f.counter(k, h, r.x(3.2), 0.4, -Math.PI / 2, 2.4));
    r.post(r.x(3.8), 0.4, -Math.PI / 2);
    r.chair(r.x(1.4), r.back + 1.2, Math.PI * 0.85, a.guests[1] ?? a.guests[0]);
    r.chair(r.x(-1.4), r.back + 1.2, -Math.PI * 0.85, a.guests[2] ?? a.guests[0]);
    r.do((k) => f.rug(k, h, 0, r.back + 1.4, 0, 3, 1.4));
    return r.plan();
  },
  smithy: (a) => {
    const r = new R(a, 7.5, 6);
    const h = r.h;
    r.do((k) => f.forge(k, h, r.x(-1.2), r.back + 0.7, 0));
    r.post(r.x(-1.2), r.back + 2.5, Math.PI);
    r.post(r.x(-0.25), r.back + 1.6, -Math.PI / 2);
    r.do((k) => f.rack(k, h, r.x(2.4), r.back + 0.3, 0, "tools"));
    r.do((k) => f.wares(k, h, r.x(2.6), 1.2, -Math.PI / 2, 1.6, "iron"));
    r.do((k) => f.crate(k, r.x(-3.0), 1.8, 0.3));
    r.stand(r.x(1.4), 2.2, Math.PI * 1.2);
    return r.plan();
  },
  baker: shop((r) => {
    r.do((k) => f.oven(k, r.h, r.x(2.2), r.back + 0.9, 0));
    r.post(r.x(2.2), r.back + 2.4, Math.PI);
    r.do((k) => f.sacks(k, r.h, r.x(3), 1.6, 3));
  }),
  cookshop: (a) => {
    const r = new R(a, 7.5, 6);
    r.do((k) => f.cauldron(k, r.h, r.x(-2.2), r.back + 1.2));
    r.post(r.x(-1.4), r.back + 1.4, -Math.PI / 2);
    r.do((k) => f.counter(k, r.h, r.x(0.6), r.back + 1.4, 0, 2.6));
    r.post(r.x(0.6), r.back + 0.85, 0);
    r.dine(r.x(1.2), 1.5, 0, 2.2, 0.75, a.guests, 2);
    r.do((k) => f.shelves(k, r.h, r.x(0.6), r.back + 0.25, 0, 2.6, 1.8, goods("cookshop")));
    return r.plan();
  },
  chophouse: (a) => {
    const r = new R(a, 8.5, 7);
    r.dine(r.x(-2), -0.6, 0, 2, 0.85, a.guests, 2);
    r.dine(r.x(1.8), -0.6, 0, 2, 0.85, [...a.guests].reverse(), 2);
    r.dine(0, 2.0, 0, 2.4, 0.85, a.guests, 2);
    r.do((k) => f.hearth(k, r.h, 0, r.back + 0.3, 0, 1.4));
    r.post(r.x(3.6), 1, -Math.PI / 2, "stand");
    r.do((k) => f.rug(k, r.h, 0, 0.5, 0, 6, 4));
    return r.plan();
  },
  cobbler: shop((r) => {
    r.do((k) => f.workbench(k, r.h, r.x(2.2), r.back + 0.45, 0, 1.8, "leather"));
    r.post(r.x(2.2), r.back + 1.25, Math.PI);
  }),
  weaver: work((r) => {
    r.do((k) => f.loom(k, r.h, r.x(1.4), -0.2, 0));
    r.post(r.x(1.4), 0.7, Math.PI, "work");
    r.do((k) => f.wheel(k, r.h, r.x(-1.6), 1.2, Math.PI / 2));
    r.post(r.x(-2.3), 1.2, Math.PI / 2, "work");
  }),
  tanner: work((r) => {
    r.do((k) => f.vat(k, r.x(1.6), -0.6, "#6a4a2a"));
    r.do((k) => f.vat(k, r.x(2.8), 1.0, "#5a3a20"));
    r.do((k) => f.hides(k, r.h, r.x(-1.6), 1.2, Math.PI / 2));
    r.post(r.x(1.6), 0.4, Math.PI);
  }, 7, 5.5, "leather"),
  cooper: work((r) => {
    r.do((k) => {
      f.barrel(k, r.x(1.4), 0.2);
      f.barrel(k, r.x(2.2), 0.4);
      f.barrel(k, r.x(1.8), 1.3);
    });
    r.post(r.x(0.6), 0.9, Math.PI / 2);
  }),
  chandler: shop((r) => {
    r.do((k) => f.vat(k, r.x(2.4), r.back + 1.2, "#e8d8a0"));
    r.post(r.x(2.4), r.back + 2.1, Math.PI);
  }),
  butcher: shop((r) => {
    r.do((k) => f.table(k, r.h, r.x(2.2), r.back + 1.2, 0, 1.4, 0.8, false, "human"));
    r.post(r.x(2.2), r.back + 0.5, 0);
    r.do((k) => f.herbs(k, r.h, r.x(2.2), r.back + 0.3, 0, 1.6, 2.4));
  }),
  harness: work((r) => {
    r.do((k) => f.hides(k, r.h, r.x(1.8), -0.4, 0));
    r.do((k) => f.rack(k, r.h, r.x(1.8), r.back + 0.3, 0, "tools"));
    r.post(r.x(1.0), 0.8, Math.PI * 0.8);
  }, 7, 5.5, "leather"),
  junk: shop((r) => {
    r.do((k) => {
      f.crate(k, r.x(2.4), 0.6, 0.4);
      f.crate(k, r.x(2.9), 1.3, 0.9);
      f.barrel(k, r.x(1.9), 1.5);
      f.chest(k, r.h, r.x(2.6), r.back + 1.0, 0);
    });
  }),
  herbs: shop((r) => {
    r.do((k) => f.herbs(k, r.h, r.x(2.2), r.back + 1.3, 0, 2, 2.3));
    r.do((k) => f.table(k, r.h, r.x(2.2), r.back + 1.4, 0, 1.4, 0.7));
    r.post(r.x(2.2), r.back + 2.1, Math.PI);
  }),
  miners: (a) => {
    const r = new R(a, 8.5, 7);
    r.dine(0, 0.4, 0, 3.6, 0.9, a.guests, 4);
    r.do((k) => f.rack(k, r.h, r.x(-2.8), r.back + 0.3, 0, "tools"));
    r.do((k) => f.hearth(k, r.h, r.x(2.6), r.back + 0.3, 0, 1.6, true));
    r.do((k) => f.crystal(k, r.h, r.x(-3.4), 2.4, 0.9));
    return r.plan();
  },
  laundry: work((r) => {
    r.do((k) => {
      f.tub(k, r.h, r.x(1.2), -0.4, 0);
      f.tub(k, r.h, r.x(2.6), -0.2, 0);
      f.line(k, r.h, r.x(-3), 1.8, r.x(3), 1.8, 2.4);
    });
    r.post(r.x(1.2), 0.4, Math.PI);
    r.post(r.x(2.6), 0.6, Math.PI);
  }),
  guard: (a) => {
    const r = new R(a, 8, 6.5);
    r.do((k) => {
      f.rack(k, r.h, r.x(-2.4), r.back + 0.3, 0, "spears");
      f.armourStand(k, r.h, r.x(-0.6), r.back + 0.5, 0);
      f.armourStand(k, r.h, r.x(0.3), r.back + 0.5, 0);
      f.hearth(k, r.h, r.x(2.6), r.back + 0.3, 0, 1.2);
    });
    r.dine(r.x(0.5), 1.2, 0, 1.8, 0.8, a.guests, 2, false);
    r.post(r.x(-3.2), 2.2, Math.PI, "stand");
    r.do((k) => f.chest(k, r.h, r.x(3.3), 1.8, -Math.PI / 2));
    return r.plan();
  },
  merchant: (a) => {
    const r = new R(a, 8, 6.5);
    r.do((k) => {
      f.desk(k, r.h, r.x(-1), r.back + 1.5, 0, 1.6);
      f.mapWall(k, r.h, r.x(-1), r.back + 0.05, 0, 2.6);
      f.bookcase(k, r.h, r.x(2.6), r.back + 0.25, 0, 1.8);
      f.chest(k, r.h, r.x(-3.2), r.back + 0.6, 0);
      f.rug(k, r.h, 0, 1, 0, 4, 3);
    });
    r.chair(r.x(-1), r.back + 0.85, 0, a.hand.folk, false);
    r.chair(r.x(-1.6), r.back + 2.4, Math.PI, a.guests[1] ?? a.guests[0]);
    r.chair(r.x(-0.4), r.back + 2.4, Math.PI, a.guests[2] ?? a.guests[0]);
    r.do((k) => f.desk(k, r.h, r.x(2.4), 1.4, -Math.PI / 2, 1.2));
    r.chair(r.x(3.1), 1.4, -Math.PI / 2, a.hand.folk, false);
    return r.plan();
  },
  jeweller: shop((r) => {
    r.do((k) => f.cases(k, r.h, r.x(2.2), 0.8, Math.PI / 2, 2));
    r.do((k) => f.treadleWheel(k, r.h, r.x(2.4), r.back + 0.8, 0, "#d8d8e0"));
    r.post(r.x(2.4), r.back + 1.5, Math.PI);
  }),
  glass: shop((r) => {
    r.do((k) => f.cases(k, r.h, r.x(2.2), 0.8, Math.PI / 2, 2.2));
    r.do((k) => f.crystal(k, r.h, r.x(2.6), r.back + 0.8, 1.4));
  }),
  tailor: shop((r) => {
    r.do((k) => f.table(k, r.h, r.x(2.2), r.back + 1.4, 0, 1.6, 0.9));
    r.post(r.x(2.2), r.back + 2.2, Math.PI);
    r.do((k) => f.armourStand(k, r.h, r.x(3), 1.4, Math.PI));
  }),
  books: shop((r) => {
    r.do((k) => f.bookcase(k, r.h, r.x(2.6), r.back + 0.25, 0, 1.6));
    r.chair(r.x(2.6), 1.2, Math.PI, r.a.guests[1] ?? r.a.guests[0]);
  }),
  apothecary: shop((r) => {
    r.do((k) => f.still(k, r.h, r.x(2.2), r.back + 0.9, 0));
    r.post(r.x(2.2), r.back + 1.7, Math.PI);
  }),
  clocks: work((r) => {
    r.do((k) => {
      for (const [i, u] of along(4, 0.8).entries()) f.clock(k, r.h, r.x(u + 0.5), r.back + 0.05, 0, 1.4 + (i % 2) * 0.5);
      f.cases(k, r.h, r.x(1.8), 1.4, Math.PI / 2, 1.8);
    });
    r.stand(r.x(0.6), 1.4, -Math.PI / 2);
  }, 7, 5.5, "fine"),
  armourer: work((r) => {
    r.do((k) => {
      f.forge(k, r.h, r.x(1.6), r.back + 0.7, 0);
      f.armourStand(k, r.h, r.x(-1.4), 1.2, Math.PI);
      f.rack(k, r.h, r.x(-2.8), 1.6, Math.PI / 2, "swords");
    });
    r.post(r.x(1.6), r.back + 2.5, Math.PI);
  }),
  music: (a) => {
    const r = new R(a, 9, 7.5);
    r.do((k) => f.stage(k, r.h, 0, r.back + 1.0, 0, 4));
    r.post(r.x(-0.8), r.back + 1.0, 0, "stand");
    r.post(r.x(0.8), r.back + 1.0, 0, "stand");
    r.do((k) => f.music(k, r.h, r.x(-1.4), r.back + 0.6, 0));
    r.dine(r.x(-2), 1.6, 0, 1.6, 0.75, a.guests, 2);
    r.dine(r.x(2), 1.6, 0, 1.6, 0.75, [...a.guests].reverse(), 2);
    return r.plan();
  },
  furrier: shop((r) => {
    r.do((k) => f.hides(k, r.h, r.x(2.4), r.back + 0.6, 0));
    r.do((k) => f.armourStand(k, r.h, r.x(2.8), 1.4, Math.PI));
  }),
  maps: work((r) => {
    r.do((k) => {
      f.mapWall(k, r.h, r.x(1.4), r.back + 0.05, 0, 3);
      f.table(k, r.h, r.x(1.4), 0.6, 0, 1.8, 1.1);
    });
    r.stand(r.x(1.4), 1.6, Math.PI);
  }, 7, 5.5, "fine"),
  dyer: work((r) => {
    r.do((k) => {
      f.vat(k, r.x(1.0), -0.5, "#a8323a");
      f.vat(k, r.x(2.4), -0.5, "#2f4a9a");
      f.vat(k, r.x(1.7), 1.0, "#d0a040");
      f.line(k, r.h, r.x(-3), 2, r.x(-0.5), 2, 2.4);
    });
    r.post(r.x(1.7), 0.1, Math.PI);
  }),
  artisan: work((r) => {
    r.do((k) => f.treadleWheel(k, r.h, r.x(1.6), 0.2, 0));
    r.post(r.x(1.6), 0.95, Math.PI);
  }),
  manor: (a) => {
    const r = new R(a, 9.5, 8);
    const h = r.h;
    r.do((k) => {
      f.hearth(k, h, 0, r.back + 0.3, 0, 2);
      f.rug(k, h, 0, 0.6, 0, 5, 4);
      f.statue(k, h, r.x(-3.8), r.back + 0.6, 0);
      f.statue(k, h, r.x(3.8), r.back + 0.6, 0);
      f.easel(k, h, r.x(-3.6), 2.4, Math.PI / 2);
      f.lamp(k, h, 0, 0.6, 3.6);
    });
    for (const [i, u] of [-1.4, 0, 1.4].entries()) r.chair(u, r.back + 2.4 + Math.abs(u) * 0.3, Math.PI + u * 0.25, a.guests[i % a.guests.length]);
    r.post(r.x(3.4), 2.6, -Math.PI * 0.75, "stand");
    return r.plan();
  },
  bank: (a) => {
    const r = new R(a, 9, 7);
    r.do((k) => {
      f.counter(k, r.h, 0, r.back + 1.8, 0, 6);
      f.chest(k, r.h, r.x(-2.6), r.back + 0.5, 0);
      f.chest(k, r.h, r.x(-1.4), r.back + 0.5, 0);
      f.till(k, r.h, r.x(1), r.back + 1.8, 0);
      f.rug(k, r.h, 0, 1.4, 0, 5, 2.4);
    });
    for (const u of [-2, 0, 2]) r.post(r.x(u), r.back + 1.2, 0);
    for (const u of [-2, 0, 2]) r.stand(r.x(u), r.back + 2.8, Math.PI);
    return r.plan();
  },
  restaurant: (a) => {
    const r = new R(a, 10, 8.5);
    const h = r.h;
    // Tables on platforms that rise on screws, each with its lever; dishes come up from the kitchen in a box on a rope.
    const tops: [number, number, number][] = [
      [r.x(-2.6), -1.2, 0.9],
      [r.x(2.4), -1.4, 1.4],
      [r.x(0), 1.8, 0.6],
    ];
    for (const [i, [x, z, up]] of tops.entries()) {
      r.do((k) => {
        f.platform(k, h, x, z, 1.25, up);
        k.at(0, up + 0.08, 0, 0, () => f.table(k, h, x, z, 0, 0.9, 0.9, true, a.guests[i % a.guests.length]));
      });
      for (let j = 0; j < 3; j++) {
        const t = (j / 3) * TAU + i;
        const folk = a.guests[(i + j) % a.guests.length];
        const [cx, cz] = [x + Math.sin(t) * 0.78, z + Math.cos(t) * 0.78];
        r.do((k) => k.at(0, up + 0.08, 0, 0, () => f.chair(k, h, cx, cz, t + Math.PI, folk)));
        r.seats.push({ x: cx, z: cz, face: t + Math.PI, act: "sit", up: up + 0.08 + SEAT[folk], folk });
      }
      r.post(x + 1.55, z + 0.25, -Math.PI / 2, "work");
    }
    r.do((k) => f.dumbwaiter(k, h, r.x(4.4), r.back + 0.4, 0, 3.4));
    r.post(r.x(4.4), r.back + 1.2, Math.PI);
    r.do((k) => f.lamp(k, h, 0, 0, 3.8));
    return r.plan();
  },
  grandinn: (a) => {
    const r = new R(a, 9.5, 7.5);
    const h = r.h;
    r.do((k) => {
      f.lift(k, h, r.x(3.4), r.back + 1.1, 0, 3.6);
      f.counter(k, h, r.x(-1.6), r.back + 1.5, 0, 3);
      f.crystal(k, h, r.x(0.8), 0.6, 1.4);
      f.rug(k, h, 0, 1.2, 0, 5, 3);
    });
    r.post(r.x(-1.6), r.back + 0.95, 0);
    r.post(r.x(4.3), r.back + 0.6, -Math.PI / 2);
    r.chair(r.x(-2.6), 2.2, Math.PI * 0.8, a.guests[1] ?? a.guests[0]);
    r.chair(r.x(-1.2), 2.6, Math.PI * 1.1, a.guests[2] ?? a.guests[0]);
    r.stand(r.x(3.4), 0.4, Math.PI);
    return r.plan();
  },
  gems: work((r) => {
    r.do((k) => {
      f.treadleWheel(k, r.h, r.x(1.2), r.back + 1.2, 0, "#d8d8e0");
      f.cases(k, r.h, r.x(2.4), 1.4, Math.PI / 2, 2);
      f.chest(k, r.h, r.x(-2.8), 1.6, Math.PI / 2);
    });
    r.post(r.x(1.2), r.back + 1.9, Math.PI);
    r.stand(r.x(1.6), 1.4, -Math.PI / 2);
  }, 7.5, 6, "fine"),
  perfume: shop((r) => {
    r.do((k) => f.still(k, r.h, r.x(2.2), r.back + 0.9, 0));
    r.do((k) => f.cases(k, r.h, r.x(2.6), 1.6, Math.PI / 2, 1.4));
    r.post(r.x(2.2), r.back + 1.7, Math.PI);
  }),
  gallery: (a) => {
    const r = new R(a, 9.5, 7.5);
    r.do((k) => {
      for (const u of [-3, 0, 3]) f.easel(k, r.h, u, r.back + 0.8, 0);
      f.statue(k, r.h, r.x(-2), 1.4, 0.4);
      f.statue(k, r.h, r.x(2), 1.6, -0.6);
      f.rug(k, r.h, 0, 0.5, 0, 6, 3);
    });
    for (const u of [-1.5, 1.5]) r.stand(u, r.back + 2.1, 0);
    r.chair(0, 2.4, Math.PI, a.guests[1] ?? a.guests[0]);
    r.post(r.x(4), 2.6, -Math.PI * 0.7, "stand");
    return r.plan();
  },
  salon: (a) => {
    const r = new R(a, 9, 7.5);
    r.do((k) => {
      f.cards(k, r.h, r.x(-2), -0.8, a.guests);
      f.cards(k, r.h, r.x(2), 0.9, [...a.guests].reverse());
      f.hearth(k, r.h, 0, r.back + 0.3, 0, 1.6);
    });
    for (let i = 0; i < 4; i++) {
      for (const [x, z, g] of [[r.x(-2), -0.8, a.guests], [r.x(2), 0.9, [...a.guests].reverse()]] as const) {
        const t = (i / 4) * TAU + 0.4;
        const folk = g[i % g.length];
        r.seats.push({ x: x + Math.sin(t) * 0.85, z: z + Math.cos(t) * 0.85, face: t + Math.PI, act: "sit", up: SEAT[folk], folk });
      }
    }
    r.post(r.x(3.8), 2.8, Math.PI, "stand");
    return r.plan();
  },
  scholar: (a) => {
    const r = new R(a, 8.5, 7);
    r.do((k) => {
      f.bookcase(k, r.h, r.x(-2), r.back + 0.25, 0, 3);
      f.bookcase(k, r.h, r.x(2), r.back + 0.25, 0, 3);
      f.desk(k, r.h, r.x(-1.5), 1, 0, 1.4);
      f.desk(k, r.h, r.x(1.5), 1, 0, 1.4);
      f.glass(k, r.h, r.x(3.6), 2.6, Math.PI);
    });
    r.chair(r.x(-1.5), 0.35, 0, a.guests[0]);
    r.chair(r.x(1.5), 0.35, 0, a.guests[1] ?? a.guests[0]);
    r.post(r.x(0), r.back + 1.3, Math.PI, "stand");
    return r.plan();
  },
  bathhouse: (a) => {
    if (a.hand.tier >= 3) return royalPools(a);
    const r = new R(a, 9, 7.5);
    r.do((k) => f.bath(k, r.h, 0, -0.4, 0, 5, 3.6));
    // In the water up to the chest; on the edge with feet in.
    for (const [i, [x, z]] of [[-1.4, -1.0], [0.8, -1.2], [1.6, 0.4], [-0.6, 0.6]].entries())
      r.seats.push({ x: r.x(x), z, face: Math.atan2(-x, -z), act: "sit", up: 0.02, folk: a.guests[i % a.guests.length] });
    r.bench(r.x(-3), 2.6, Math.PI, 2.4);
    r.post(r.x(3.4), 2.4, Math.PI * 1.2, "stand");
    return r.plan();
  },
  atelier: work((r) => {
    r.do((k) => {
      f.easel(k, r.h, r.x(1.4), 0, Math.PI * 0.9);
      f.statue(k, r.h, r.x(2.8), 1.4, 0);
    });
    r.post(r.x(1.4), 1.0, Math.PI * 0.9 + Math.PI, "stand");
  }, 7.5, 6, "fine"),
  counsel: (a) => {
    const r = new R(a, 9, 7);
    r.do((k) => {
      f.desk(k, r.h, 0, r.back + 1.4, 0, 2.6);
      f.bookcase(k, r.h, r.x(-3), r.back + 0.25, 0, 2);
    });
    r.chair(0, r.back + 0.7, 0, a.hand.folk, false);
    r.bench(r.x(-1.2), 1.6, Math.PI, 2.2);
    r.bench(r.x(1.6), 1.6, Math.PI, 2.2);
    return r.plan();
  },
  lenses: work((r) => {
    r.do((k) => {
      f.treadleWheel(k, r.h, r.x(1.4), r.back + 1.2, 0, "#cfe8f0");
      f.glass(k, r.h, r.x(2.6), 1.6, Math.PI);
      f.cases(k, r.h, r.x(-2.4), 1.6, Math.PI / 2, 1.6);
    });
    r.post(r.x(1.4), r.back + 1.9, Math.PI);
  }, 7.5, 6, "fine"),
  belltower: (a) => {
    const r = new R(a, 4.5, 4.5);
    r.do((k) => {
      f.hearth(k, r.h, 0, r.back + 0.3, 0, 1);
      k.thing("bell rope", () => k.beam("plain", [r.x(1.2), 0.9, 0.6], [r.x(1.2), 3.6, 0.6], 0.012, f.TUSK, 3));
    });
    r.post(r.x(1.4), 0.6, -Math.PI / 2, "work");
    r.chair(r.x(-1), 0.8, Math.PI * 0.7);
    return r.plan();
  },
  hallchimney: (a) => {
    const r = new R(a, 5, 5);
    r.do((k) => f.hearth(k, r.h, 0, r.back + 0.4, 0, 2, true));
    r.do((k) => f.sacks(k, r.h, r.x(1.6), 1.2, 3));
    r.post(0, r.back + 1.6, Math.PI);
    return r.plan();
  },
  clocktower: (a) => {
    const r = new R(a, 4.5, 4.5);
    r.do((k) => {
      k.thing("clockwork", () => {
        k.at(0, 1.4, r.back + 0.3, 0, () => k.gear("gold", 0.6, 0.06, 18, "#e0b060", 6));
        k.at(0.55, 0.9, r.back + 0.32, 0, () => k.gear("gold", 0.3, 0.05, 9, COPPER_, 4));
        // What drives it: a weight on a chain, wound up once a day.
        k.beam("metal", [-0.9, 1.4, r.back + 0.4], [-0.9, 0.3, r.back + 0.4], 0.006, f.IRON, 3);
        k.drum("metal", -0.9, 0.1, r.back + 0.4, 0.12, 0.3, 8, f.IRON);
        k.beam("metal", [-0.9, 1.4, r.back + 0.4], [0, 1.4, r.back + 0.3], 0.03, f.IRON, 4);
      });
    });
    r.post(r.x(0.9), 0.4, Math.PI, "work");
    return r.plan();
  },
  icespire: (a) => {
    const r = new R(a, 4, 4);
    r.do((k) => f.crystal(k, r.h, 0, -0.2, 1.6));
    r.post(r.x(0.9), 0.6, -Math.PI * 0.75, "stand");
    r.chair(r.x(-1), 0.8, Math.PI * 0.7);
    return r.plan();
  },
  market: (a) => {
    // The market hall: two rows of stalls under awnings with an aisle between, each with its goods and its seller behind
    // the counter, and buyers before them (lead's list: rows of stalls with goods and sellers).
    const r = new R(a, 13, 10);
    const h = r.h;
    const wares: [string, readonly string[]][] = [
      ["sells turnips and cabbages", ["#7aa04a", "#e8e0c0", "#a8c86a"]],
      ["weighs out salt fish", ["#c8d0d8", "#a8b0ba", "#e0d8c8"]],
      ["sells wool and yarn", ["#e8e0d0", "#a8323a", "#2f6a8a", "#d0a040"]],
      ["sells apples from the springs' orchards", ["#c8302a", "#e0b040", "#7aa04a"]],
      ["sells candles and tallow", ["#f0e8c8", "#e0d0a0", "#c8a058"]],
      ["sells bread and honey cakes", ["#c8843a", "#e0b060", "#a8683a"]],
    ];
    wares.forEach(([use, goods], i) => {
      const row = i < 3 ? -1 : 1;
      const x = (-1 + (i % 3)) * 4.0;
      const z = row * 2.4;
      const face = row < 0 ? 0 : Math.PI;
      r.do((k) => f.stall(k, h, r.x(x), z, face, goods, i));
      // The seller behind the counter, a buyer before it.
      r.posts.push({ x: r.x(x - 0.4), z: z - Math.cos(face) * 0.85, face, act: "work", use });
      r.stand(r.x(x + 0.3), z + Math.cos(face) * 1.0, face + Math.PI);
    });
    r.do((k) => {
      f.crate(k, r.x(-6.1), -4.4, 0.3, 1);
      f.crate(k, r.x(-5.4), -4.5, 0.1, 0.8);
      f.sacks(k, h, r.x(6.0), 4.3, 4);
      f.barrel(k, r.x(5.6), -4.4);
    });
    r.stand(r.x(-1.5), 0.2, 1.2);
    r.stand(r.x(1.8), -0.3, -2.0);
    return r.plan();
  },
  garden: (a) => {
    // Lemons in the snow: raised beds of greens, lemon trees in tubs down the middle, vines on wires along the back, the
    // springs' steam pipes along the floor; gardeners water, pick, tie up and carry (review 14).
    const r = new R(a, 11, 9);
    const h = r.h;
    r.do((k) => {
      for (const [i, u] of [-3.4, 0, 3.4].entries()) {
        f.bedRows(k, h, u, -1.1, 0, 2.6, 1.6);
        f.bedRows(k, h, u, 2.4, 0, 2.6, 1.4 + (i % 2) * 0.2);
      }
      for (const u of [-4.9, -1.7, 1.7, 4.9]) f.lemonTree(k, h, u, 0.75);
      f.vines(k, h, 0, r.back + 0.2, 0, 9.6);
      f.steamPipes(k, h, 0, r.front - 0.35, 0, 9.6);
      f.shelves(k, h, r.x(-4.8), r.back + 0.5, 0, 1.2, 1.6, ["#c8a058", "#6a8a4a", "#a8784a"], "pots and seed boxes");
      f.crate(k, r.x(2.0), 0.3, 0.4, 0.8, "#b08a50");
    });
    const at = (x: number, z: number, face: number, use: string) => r.posts.push({ x, z, face, act: "work", use });
    at(r.x(-1.7), 0.15, 0, "waters the lemon trees with a can");
    at(r.x(1.7), 1.35, Math.PI, "picks lemons into a basket");
    at(r.x(-3.4), -2.15, Math.PI, "ties the vines up on their wires");
    at(r.x(0), 1.45, Math.PI, "weeds a bed of greens");
    at(r.x(3.4), -0.05, Math.PI, "cuts greens for the kitchens");
    at(r.x(4.2), r.front - 0.9, Math.PI, "checks the steam pipes' valves");
    r.stand(r.x(-4.2), 0.9, 0.6);
    r.stand(r.x(-3.6), 1.5, -2.4);
    return r.plan();
  },
  throne: (a) => {
    const r = new R(a, 12, 11);
    const h = r.h;
    r.do((k) => {
      f.throne(k, h, 0, r.back + 1.6, 0);
      f.carpet(k, h, 0, r.back + 3.2, r.front - 0.3, 1.6);
      for (const [i, u] of [-4.5, -2.5, 2.5, 4.5].entries()) f.banner(k, h, u, r.back + 2 + (i % 2) * 2.4, 0, i % 2 ? "#4a3a90" : "#2f5a78");
      f.chandelier(k, h, 0, 1, 4.6, 1.4);
      f.crystal(k, h, -4.8, r.front - 1.2, 1.4);
      f.crystal(k, h, 4.8, r.front - 1.2, 1.4);
    });
    // The king or queen on the throne, two guards at its foot, those who come to be heard on the carpet.
    r.posts.push({ x: 0, z: r.back + 1.0, face: 0, act: "sit", up: 1.04, folk: "human" });
    r.post(-1.9, r.back + 2.6, 0.3, "stand");
    r.post(1.9, r.back + 2.6, -0.3, "stand");
    for (const z of [0.5, 1.6, 2.8]) r.stand(0.4 * Math.sign(z - 1.5 || 1), z, Math.PI);
    r.stand(-2.6, 2.2, Math.PI * 0.9);
    r.stand(2.8, 3.0, -Math.PI * 0.9);
    return r.plan();
  },
  ballroom: (a) => {
    const r = new R(a, 12, 10);
    const h = r.h;
    r.do((k) => {
      f.stage(k, h, 0, r.back + 1.0, 0, 5);
      f.music(k, h, -1.2, r.back + 0.7, 0);
      f.chandelier(k, h, -2.5, 0.5, 4.4, 1.1);
      f.chandelier(k, h, 2.5, 0.5, 4.4, 1.1);
    });
    // Players on the stage; dancers in pairs, facing; and those who watch along the walls.
    for (const u of [-1.6, 0, 1.6]) r.post(u, r.back + 1.1, 0, "work");
    for (const [i, [x, z]] of [[-3, -0.5], [-1, 0.6], [1.2, -0.2], [3, 0.8], [-2, 2.2], [1.8, 2.4]].entries()) {
      const a = i * 1.3;
      r.stand(x + Math.sin(a) * 0.32, z + Math.cos(a) * 0.32, a + Math.PI);
      r.stand(x - Math.sin(a) * 0.32, z - Math.cos(a) * 0.32, a);
    }
    r.bench(-5.4, 1.5, Math.PI / 2, 3);
    r.bench(5.4, 1.5, -Math.PI / 2, 3);
    return r.plan();
  },
  arena: (a) => {
    const r = new R(a, 10, 8);
    const h = r.h;
    r.do((k) => {
      f.rack(k, h, -3, r.back + 0.3, 0, "swords");
      f.rack(k, h, -1.2, r.back + 0.3, 0, "spears");
      f.armourStand(k, h, 0.6, r.back + 0.5, 0);
      f.armourStand(k, h, 1.4, r.back + 0.5, 0);
      f.dummy(k, h, 2.6, 0.4, Math.PI);
      f.dummy(k, h, -2.2, 1.6, Math.PI);
    });
    // On the sand, between bouts: two at the straw men, the rest waiting their turn on the bench.
    r.post(2.6, 1.3, Math.PI, "work");
    r.post(-2.2, 2.5, Math.PI, "work");
    r.bench(0, 2.8, Math.PI, 3);
    return r.plan();
  },
  magic: (a) => {
    const r = new R(a, 8, 8);
    const h = r.h;
    const cold = a.hand.folk === "elf";
    r.do((k) => {
      f.lensRig(k, h, 0, -0.4, cold);
      f.bookcase(k, h, -2.6, r.back + 0.25, 0, 1.8);
      f.desk(k, h, 2.4, 2.2, -Math.PI / 2, 1.3);
    });
    r.post(1.35, 0.55, Math.PI, "work");
    r.post(-1.4, 1.0, Math.PI * 0.8, "stand");
    r.chair(3.0, 2.2, -Math.PI / 2, a.hand.folk, false);
    return r.plan();
  },
  place: (a) => kitchen(a, 6, 5),
};
const COPPER_ = f.COPPER;

// ── over and under it ─────────────────────────────────────────────────────
/** A kitchen with its hearth: laid out one of four ways, with what that household does by the fire. */
function kitchen(a: About, w: number, d: number): Plan {
  const r = new R(a, w, d);
  const h = r.h;
  const v = Math.floor(f.q(h, 61) * 4);
  const crocks = ["#a87850", "#c8b088", "#8a6a4a", "#e8e0cc"];
  const table = Math.min(2.2, w * 0.36);
  if (v === 0) {
    r.do((k) => {
      f.hearth(k, h, r.x(-w / 2 + 1.3), r.back + 0.3, 0, 1.3);
      f.shelves(k, h, r.x(w / 2 - 1.2), r.back + 0.25, 0, 1.8, 1.7, crocks);
      f.barrel(k, r.x(w / 2 - 0.5), r.back + 1.4, 0.9);
    });
    r.post(r.x(-w / 2 + 1.3), r.back + 1.3, Math.PI, "work");
    r.dine(r.x(0.3), 0.7, 0, table, 0.8, [h.folk], 2);
  } else if (v === 1) {
    // The hearth in the middle of the back wall, the table along the side.
    r.do((k) => {
      f.hearth(k, h, 0, r.back + 0.3, 0, 1.4);
      f.shelves(k, h, r.x(w / 2 - 0.25), 0, -Math.PI / 2, Math.min(2, d * 0.5), 1.6, crocks);
      f.chest(k, h, r.x(-w / 2 + 0.6), r.front - 0.6, Math.PI / 2);
    });
    r.post(0, r.back + 1.3, Math.PI, "work");
    r.dine(r.x(-w / 4), 0.5, Math.PI / 2, Math.min(1.8, d * 0.4), 0.75, [h.folk], 1);
  } else if (v === 2) {
    // A round table by the fire, and the work of the house beside it.
    r.do((k) => {
      f.hearth(k, h, r.x(w / 2 - 1.3), r.back + 0.3, 0, 1.2);
      f.barrel(k, r.x(-w / 2 + 0.5), r.back + 0.5, 0.9);
      f.barrel(k, r.x(-w / 2 + 1.1), r.back + 0.45, 0.8);
    });
    r.post(r.x(w / 2 - 1.3), r.back + 1.3, Math.PI, "work");
    r.round(r.x(-0.4), 0.5, 0.5, [h.folk], 3);
    const tool = { human: f.wheel, dwarf: f.chest, gnome: f.wheel, elf: f.loom }[h.folk];
    if (w > 4.2) r.do((k) => tool(k, h, r.x(w / 2 - 0.9), r.front - 1.0, Math.PI));
  } else {
    // Hearth on the side wall, a dresser at the back, the table under the window.
    r.do((k) => {
      f.hearth(k, h, r.x(-w / 2 + 0.3), r.back + 1.4, Math.PI / 2, 1.2);
      f.shelves(k, h, r.x(0.6), r.back + 0.25, 0, Math.min(2.4, w * 0.4), 1.9, crocks);
      f.herbs(k, h, r.x(0.6), r.back + 0.45, 0, Math.min(2, w * 0.35), 2.5);
    });
    r.post(r.x(-w / 2 + 1.3), r.back + 1.4, -Math.PI / 2, "work");
    r.dine(r.x(0.6), r.front - 1.2, 0, table, 0.8, [h.folk], 2);
  }
  if (f.q(h, 62) > 0.6 && a.hand.tier < 2) r.do((k) => f.toyThrum(k, r.x(-0.9), r.front - 0.5));
  r.do((k) => f.lamp(k, h, 0, 0.5, 3.1));
  return r.plan();
}
const fitIn = (w: number, d: number, folk: Folk) => {
  const s = FIT[folk];
  return { cols: Math.max(1, Math.floor(w / (1.35 * s))), rows: Math.max(1, Math.floor(d / (2.4 * s))) };
};
export const UPSTAIRS: Record<Exclude<FloorKind, "main">, (a: About, w: number, d: number) => Plan> = {
  shopfloor: (a, w, d) => resize(MAIN.junk(a), w, d),
  kitchen,
  beds: (a, w, d) => {
    const r = new R(a, w, d);
    const folk = a.hand.folk;
    const s = FIT[folk];
    const v = Math.floor(f.q(r.h, 71) * 3);
    r.extras(1 + Math.floor(f.q(r.h, 79) * 2));
    const { cols } = fitIn(w, d, folk);
    if (v === 1 && d > 3.4 * s && w > 2.4 * s) {
      // Heads to the side walls, facing each other across a rug.
      r.bed(-w / 2 + 1.1 * s, 0, Math.PI / 2, folk, w > 4.5);
      r.bed(w / 2 - 1.1 * s, -0.2, -Math.PI / 2, folk);
      r.do((k) => f.chest(k, r.h, 0, r.back + 0.4, 0));
    } else if (v === 2 && w > 3 * s) {
      // One wide bed in the middle of the back wall, a small one in the corner.
      r.bed(0, r.back + 1.1 * s, 0, folk, true);
      if (w > 4.4 * s) r.bed(r.x(w / 2 - 0.6 * s), r.front - 1.1 * s, Math.PI, folk);
      r.do((k) => f.wardrobe(k, r.h, r.x(-w / 2 + 0.7), r.front - 0.4, Math.PI));
    } else {
      const n = Math.min(3, cols);
      along(w, w / n).forEach((x, i) => r.bed(x, r.back + 1.1 * s, 0, folk, i === 0 && w > 3.5));
      r.do((k) => f.chest(k, r.h, r.x(w / 2 - 0.7), r.front - 0.6, Math.PI));
    }
    r.do((k) => {
      if (w > 4) f.wash(k, r.h, r.x(-w / 2 + 0.5), r.front - 0.7, Math.PI / 2);
      f.rug(k, r.h, 0, 0.6, f.q(r.h, 72) * 0.4, Math.min(2.4, w * 0.5), Math.min(1.4, d * 0.3));
    });
    return r.plan();
  },
  bunks: (a, w, d) => {
    const r = new R(a, w, d);
    const xs = along(w, 1.5);
    xs.forEach((x, i) => r.bunk(x, r.back + 1.15, 0, a.guests[i % a.guests.length]));
    if (d > 4.5) r.dine(0, r.front - 0.9, 0, Math.min(2.4, w * 0.5), 0.75, a.guests, 2, false);
    return r.plan();
  },
  loft: (a, w, d) => {
    const r = new R(a, w, d);
    r.extras(1 + Math.floor(f.q(r.h, 79) * 2));
    r.do((k) => {
      f.crate(k, r.x(w / 2 - 0.6), r.back + 0.5, 0.2);
      f.crate(k, r.x(w / 2 - 0.7), r.back + 1.2, 0.6, 0.8);
      f.sacks(k, r.h, r.x(-w / 2 + 0.9), r.back + 0.5, 2);
      f.herbs(k, r.h, 0, r.back + 0.4, 0, Math.min(2, w * 0.4), 2.0);
      f.toyThrum(k, r.x(0.6), r.front - 0.8);
    });
    // A lodger or the eldest child sleeps up here, out of the way.
    r.do((k) => f.pallet(k, r.h, r.x(-0.4), 0.2, Math.PI / 2));
    r.beds.push({ x: r.x(-0.4) + 0.88 * FIT[a.hand.folk], z: 0.2, face: Math.PI / 2, act: "lie", up: 0.2, folk: a.hand.folk });
    r.stand(r.x(0.9), 0.4, -Math.PI / 2);
    return r.plan();
  },
  parlour: (a, w, d) => {
    const r = new R(a, w, d);
    r.extras(1 + Math.floor(f.q(r.h, 79) * 2));
    r.do((k) => {
      f.rug(k, r.h, 0, 0, 0, w * 0.6, d * 0.5);
      f.hearth(k, r.h, 0, r.back + 0.3, 0, 1.2);
      if (w > 4.5) f.music(k, r.h, r.x(w / 2 - 1.4), r.back + 0.6, 0);
    });
    r.chair(r.x(-0.9), 0.3, Math.PI * 0.8);
    r.chair(r.x(0.9), 0.3, -Math.PI * 0.8);
    if (w > 3.5) r.chair(0, 1.2, Math.PI, a.guests[1] ?? a.hand.folk);
    return r.plan();
  },
  store: (a, w, d) => {
    const r = new R(a, w, d);
    r.do((k) => {
      f.shelves(k, r.h, 0, r.back + 0.25, 0, Math.min(w - 0.6, 3.2), 2, goods(a.role));
      for (const [i, u] of along(w * 0.7, 0.9).entries()) (i % 2 ? f.barrel(k, u, r.front - 0.9) : f.crate(k, u, r.front - 0.9, i));
      f.sacks(k, r.h, r.x(-w / 2 + 0.9), 0, 3);
    });
    r.post(r.x(0.4), 0, Math.PI, "work");
    return r.plan();
  },
  work: (a, w, d) => {
    const r = new R(a, w, d);
    r.do((k) => f.workbench(k, r.h, r.x(-w / 4), r.back + 0.45, 0, Math.min(2, w * 0.4), a.hand.tier >= 1 ? "fine" : "wood"));
    r.post(r.x(-w / 4), r.back + 1.2, Math.PI);
    if (w > 4) {
      r.do((k) => f.treadleWheel(k, r.h, r.x(w / 4), r.back + 0.8, 0));
      r.post(r.x(w / 4), r.back + 1.55, Math.PI);
    }
    r.do((k) => f.pallet(k, r.h, r.x(w / 2 - 0.6), r.front - 1.2, 0));
    r.beds.push({ x: r.x(w / 2 - 0.6), z: r.front - 1.2 + 0.88, face: 0, act: "lie", up: 0.2, folk: a.hand.folk });
    // In a clock tower the workshop is the clock's own: a spare train of wheels on a frame, being cleaned and oiled.
    if (a.role === "clocktower")
      r.do((k) =>
        k.thing("clockwork", () => {
          k.box("plain", r.x(w / 4), 0, r.front - 1.2, 0.9, 0.7, 0.5, "#5a3e2a");
          k.at(r.x(w / 4) - 0.15, 1.05, r.front - 1.2, 0, () => k.gear("gold", 0.32, 0.05, 12, "#e0b060", 5));
          k.at(r.x(w / 4) + 0.22, 0.95, r.front - 1.15, 0, () => k.gear("gold", 0.18, 0.04, 8, "#c8783c", 4));
        }),
      );
    return r.plan();
  },
  study: (a, w, d) => {
    const r = new R(a, w, d);
    r.do((k) => {
      f.desk(k, r.h, r.x(-0.6), r.back + 1.2, 0, 1.3);
      f.bookcase(k, r.h, r.x(w / 2 - 1), r.back + 0.25, 0, Math.min(1.8, w * 0.35));
      f.chest(k, r.h, r.x(-w / 2 + 0.6), r.front - 0.6, Math.PI / 2);
    });
    r.chair(r.x(-0.6), r.back + 0.55, 0, a.hand.folk, false);
    return r.plan();
  },
  guests: (a, w, d) => {
    // Rooms to let: a bed each for whoever comes, of their own size, with a chest at its foot.
    const r = new R(a, w, d);
    r.extras(1 + Math.floor(f.q(r.h, 79) * 2));
    const xs = along(w, 1.6);
    xs.forEach((x, i) => {
      const folk = a.guests[i % a.guests.length];
      r.bed(x, r.back + 1.1 * FIT[folk], 0, folk);
      r.do((k) => f.chest(k, r.h, x, r.back + 2.35 * FIT[folk] + 0.3, Math.PI));
    });
    r.stand(0, r.front - 0.6, 0);
    return r.plan();
  },
  nursery: (a, w, d) => {
    const r = new R(a, w, d);
    r.extras(1 + Math.floor(f.q(r.h, 79) * 2));
    const folk = a.hand.folk;
    r.bed(r.x(-w / 4), r.back + 1.0 * FIT[folk], 0, folk);
    r.do((k) => {
      f.cradle(k, r.h, r.x(w / 4), r.back + 0.7, 0);
      f.toyThrum(k, 0, 0.6);
      f.rug(k, r.h, 0, 0.5, 0, Math.min(2, w * 0.5), 1.2);
    });
    r.stand(r.x(w / 4), r.back + 1.6, Math.PI);
    return r.plan();
  },
  // The castle's great hall: the lord's high table on a dais, a red runner to it with long tables either side, hearths,
  // banners, screens for side rooms, guards at the door, petitioners waiting in a line, musicians, hounds (review 15).
  hall: (a, w, d) => (a.role === "throne" ? greatHall(a, w, d) : resize(MAIN.manor(a), w, d)),
  library: (a, w, d) => {
    const r = new R(a, w, d);
    r.do((k) => {
      for (const u of along(w - 0.6, 1.8)) f.bookcase(k, r.h, u, r.back + 0.25, 0, 1.6);
      f.desk(k, r.h, 0, 0.6, Math.PI, 1.4);
    });
    r.chair(0, 1.3, Math.PI, a.guests[0]);
    r.stand(r.x(w / 2 - 1), r.back + 0.9, 0);
    return r.plan();
  },
  dining: (a, w, d) => {
    const r = new R(a, w, d);
    // A big dining room has its tables in rows, not one table at the back of a bare floor (audit).
    const cols = w > 7 ? 2 : 1;
    const rows = d > 5.5 ? 2 : 1;
    const tw = Math.min(3.6, (w - 1.6) / cols - (cols > 1 ? 0.6 : 0));
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const x = cols > 1 ? (i - 0.5) * (w / 2) : 0;
        const z = rows > 1 ? (j - 0.5) * (d / 2.2) : 0;
        r.dine(x, z, 0, tw, 0.95, a.guests, Math.max(1, Math.floor(tw / 0.8)));
      }
    r.do((k) => f.shelves(k, r.h, r.x(w / 2 - 1), r.back + 0.25, 0, 1.6, 1.1, ["#e8e4dc", "#c8983c", "#a8b0ba"]));
    r.post(r.x(-w / 2 + 0.6), r.back + 0.8, Math.PI / 4, "stand");
    return r.plan();
  },
  dressing: (a, w, d) => {
    const r = new R(a, w, d);
    r.do((k) => {
      f.wardrobe(k, r.h, r.x(-w / 2 + 0.8), r.back + 0.35, 0);
      if (w > 3) f.wardrobe(k, r.h, r.x(-w / 2 + 2.1), r.back + 0.35, 0);
      f.wash(k, r.h, r.x(w / 2 - 0.6), r.back + 0.4, 0);
      f.rug(k, r.h, 0, 0.4, 0, Math.min(2.4, w * 0.5), 1.3);
    });
    r.chair(r.x(0.8), 0.6, -Math.PI / 2);
    r.post(r.x(-0.2), 0.6, Math.PI / 2, "stand");
    return r.plan();
  },
  watch: (a, w, d) => {
    const r = new R(a, w, d);
    r.do((k) => f.glass(k, r.h, 0, r.front - 0.8, 0));
    r.post(0, r.front - 1.4, 0, "stand");
    r.chair(r.x(-w / 2 + 0.6), r.back + 0.7, Math.PI * 0.75);
    if (a.role === "belltower") r.do((k) => f.bell(k, r.h, r.x(0.8), -0.2, 3.2));
    if (a.role === "icespire") r.do((k) => f.crystal(k, r.h, r.x(0.8), -0.2, 1.1));
    return r.plan();
  },
  // In the Royal Springs every bath floor is one of its great pools, not two small tubs (audit A29).
  bath: (a, w, d) => (a.hand.tier >= 3 ? resize(royalPools(a), w, d) : plainBath(a, w, d)),
  cellar: (a, w, d) => UPSTAIRS.store(a, w, d),
  lift: (a, w, d) => {
    const r = new R(a, w, d);
    r.do((k) => f.lift(k, r.h, r.x(w / 2 - 1), r.back + 1.0, 0, 3.4));
    r.chair(r.x(-0.8), 0.6, Math.PI * 0.8);
    r.post(r.x(w / 2 - 1.8), r.back + 1.4, Math.PI / 2, "stand");
    return r.plan();
  },
};
/** A room said for one size, made for another: its spots and its drawing go with it. */
/**
 * The Royal Springs: one great warm pool with steps, mosaic, steam and columns; a cold pool; a massage bench; benches,
 * towels and lamps; bathers in the water and on the rims, attendants who bring towels, pour, trim the lamps and rub backs.
 */
/** A bath floor of an ordinary bath house: a pool, two in it, one who tends it. */
function plainBath(a: About, w: number, d: number): Plan {
  const r = new R(a, w, d);
  r.do((k) => f.bath(k, r.h, 0, -0.2, 0, Math.min(3.6, w - 1), Math.min(2.4, d - 1.4)));
  r.seats.push({ x: r.x(-0.6), z: -0.4, face: 0.5, act: "sit", up: 0.02, folk: a.guests[0] });
  r.seats.push({ x: r.x(0.7), z: 0, face: -2.2, act: "sit", up: 0.02, folk: a.guests[1] ?? a.guests[0] });
  r.post(r.x(w / 2 - 0.5), r.front - 0.5, Math.PI * 1.2, "stand");
  return r.plan();
}
function royalPools(a: About): Plan {
  const r = new R(a, 13, 11);
  const h = r.h;
  r.do((k) => {
    f.greatPool(k, h, -0.8, -0.6, 7, 4.6);
    f.bath(k, h, r.x(4.6), -1.2, 0, 2.4, 2.0);
    f.pallet(k, h, r.x(4.6), 2.8, Math.PI / 2);
    f.towels(k, h, r.x(-5.6), 3.6);
    f.towels(k, h, r.x(3.0), 4.4);
    for (const [x, z] of [[-6, -4.4], [6, -4.4], [-6, 4.6], [6, 4.6], [1.5, 4.6]]) f.standLamp(k, h, r.x(x), z);
  });
  // Bathers in the great pool, sitting on its ledge under water, and some on the rim with their feet in.
  for (const [i, [x, z]] of [[-3.6, -2.3], [-2.2, -2.4], [-0.6, -2.4], [1.0, -2.3], [2.2, -1.4], [2.2, 0.3], [1.0, 1.4], [-0.6, 1.5], [-2.2, 1.4], [-3.6, 1.2]].entries())
    r.seats.push({ x: r.x(x), z, face: Math.atan2(-0.8 - x, -0.6 - z), act: "sit", up: 0.02, folk: a.guests[i % a.guests.length] });
  for (const [i, [x, z]] of [[4.0, -1.9], [5.2, -0.6]].entries()) r.seats.push({ x: r.x(x), z, face: Math.atan2(4.6 - x, -1.2 - z), act: "sit", up: 0.02, folk: a.guests[(i + 3) % a.guests.length] });
  r.bench(r.x(-3.0), 4.2, Math.PI, 3.0);
  r.bench(r.x(-6.0), 0.0, Math.PI / 2, 2.4);
  r.beds.push({ x: r.x(4.6), z: 2.8, face: Math.PI / 2, act: "lie", up: 0.2, folk: a.guests[0] });
  const at = (x: number, z: number, face: number, use: string) => r.posts.push({ x: r.x(x), z, face, act: "work", use });
  at(4.6, 3.8, Math.PI, "rubs a bather's back with warm oil");
  at(-5.2, 3.6, Math.PI / 2, "hands out warm towels");
  at(3.2, 1.8, Math.PI, "pours hot water from a jug");
  at(5.6, 4.0, Math.PI, "trims the lamps");
  at(-4.8, -3.4, 0.6, "sweeps the wet floor");
  return r.plan();
}
function greatHall(a: About, w: number, d: number): Plan {
  const r = new R(a, w, d);
  const h = r.h;
  const W = Math.max(5, w);
  r.do((k) => {
    f.dais(k, h, 0, r.back + 0.9, Math.min(W - 1, 4.4), 1.4);
    k.at(0, 0.22, 0, 0, () => f.table(k, h, 0, r.back + 0.85, 0, Math.min(W - 1.6, 3), 0.8));
    f.carpet(k, h, 0, r.back + 1.8, r.front - 0.3, 1.2);
    f.hearth(k, h, r.x(-W / 2 + 0.4), 0, Math.PI / 2, 1.6);
    f.hound(k, h, r.x(-W / 2 + 1.3), 0.3, Math.PI / 2);
    f.hound(k, h, r.x(-W / 2 + 1.2), -0.5, Math.PI * 0.7, "#5a4a3a");
    for (const [i, u] of [-W / 2 + 0.4, W / 2 - 0.4].entries()) f.banner(k, h, u, r.back + 0.3, 0, i ? "#4a3a90" : "#8a2a30");
    f.screen(k, h, r.x(W / 2 - 0.9), r.front - 1.6, Math.PI / 2, 2.2);
    f.music(k, h, r.x(W / 2 - 1.2), r.back + 2.2, -Math.PI / 2);
  });
  // The lord and two at the high table, on the dais.
  for (const u of [-0.9, 0, 0.9]) r.posts.push({ x: u, z: r.back + 0.35, face: 0, act: "sit", up: 0.22 + SEAT.human, folk: "human" });
  r.do((k) => k.at(0, 0.22, 0, 0, () => [-0.9, 0, 0.9].forEach((u) => f.chair(k, h, u, r.back + 0.35, 0, "human"))));
  // Long tables with benches either side of the runner.
  for (const s of [-1, 1]) {
    const x = s * Math.min(W / 2 - 1.2, 2.2);
    r.dine(r.x(x), 1.0, Math.PI / 2, Math.min(3.2, d - 3.4), 0.85, a.guests, 3);
  }
  // Guards at the door, petitioners in a line on the runner, a musician at the harp.
  for (const s of [-1, 1]) r.posts.push({ x: s * 0.9, z: r.front - 0.4, face: Math.PI, act: "stand", use: "keeps the door of the hall" });
  for (const [i, z] of [r.back + 2.3, r.back + 3.0, r.back + 3.7].entries()) r.posts.push({ x: 0.1 * (i % 2 ? 1 : -1), z, face: Math.PI, act: "stand", use: i ? "waits in line to be heard" : "speaks before the lord" });
  r.posts.push({ x: r.x(W / 2 - 1.2), z: r.back + 2.7, face: Math.PI / 2, act: "stand", use: "plays the harp for the hall" });
  return r.plan();
}
function resize(p: Plan, w: number, d: number): Plan {
  const s = Math.min(1, w / p.w, d / p.d);
  const m = (l: Stand[]) => l.map((x) => ({ ...x, x: x.x * s, z: x.z * s, up: (x.up ?? 0) * s }));
  return { ...p, w: p.w * s, d: p.d * s, posts: m(p.posts), seats: m(p.seats), beds: m(p.beds), draw: (k) => k.at(0, 0, 0, 0, () => p.draw(k), s) };
}

const DRINKS = new Set<Role>(["tavern", "alehouse", "inn", "chophouse", "cookshop", "restaurant", "grandinn", "music", "salon"]);
const DESKS = new Set<Role>(["bank", "merchant", "counsel", "scholar", "maps", "books"]);
const FORGES = new Set<Role>(["smithy", "armourer"]);
/** The room a building is known for, made to fit a floor too small for the full one: the same trade, life size. */
export function smallMain(a: About, w: number, d: number): Plan {
  const role = a.role;
  if (role === "home" || role === "manor" || role === "place") return kitchen(a, w, d);
  if (role === "bunkhouse" || role === "miners") return UPSTAIRS.bunks(a, w, d);
  if (role === "bathhouse") return UPSTAIRS.bath(a, w, d);
  if (role === "throne" || role === "ballroom" || role === "arena" || role === "magic") return resize(MAIN[role](a), w, d);
  const r = new R(a, w, d);
  const h = r.h;
  const b = r.back;
  const cw = Math.max(1, w - 1.2);
  if (DRINKS.has(role)) {
    // A bar across the back with the keeper behind it, and one table for whoever comes.
    r.do((k) => {
      f.counter(k, h, r.x(-w / 2 + 0.3 + Math.min(2, cw * 0.5) / 2), b + 1.3, 0, Math.min(2, cw * 0.5));
      f.barrel(k, r.x(w / 2 - 0.5), b + 0.45, 0.9);
    });
    r.post(r.x(-w / 2 + 0.3 + Math.min(2, cw * 0.5) / 2), b + 0.7, 0);
    if (w > 3.4 && d > 3) showWares(r, r.x(w / 2 - 0.4), b + 1.8, r.a.s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.0);
    if (d > 3.6) r.dine(r.x(0.2), b + 2.6, Math.PI / 2, Math.min(1.4, d - 3), 0.7, a.guests, 1);
    else r.stand(r.x(0.4), b + 2.05, Math.PI);
  } else if (FORGES.has(role)) {
    // The forge with its bellows, anvil and trough; bar iron and what was made of it along the wall; the smith at the
    // anvil and a helper at the bellows' lever.
    r.do((k) => f.forge(k, h, r.x(-w / 2 + 1.0), b + 0.7, 0));
    r.post(r.x(-w / 2 + 1.0), b + 2.4, Math.PI);
    r.post(r.x(-w / 2 + 2.3), b + 1.5, -Math.PI / 2);
    if (w > 3.2) r.do((k) => f.wares(k, h, r.x(w / 2 - 0.45), b + 1.6, r.a.s > 0 ? -Math.PI / 2 : Math.PI / 2, Math.min(1.6, d * 0.45), "iron"));
    if (w > 3.6) r.do((k) => f.rack(k, h, r.x(w / 2 - 1.1), b + 0.3, 0, "tools"));
  } else if (DESKS.has(role)) {
    r.do((k) => {
      f.desk(k, h, r.x(-0.3), b + 1.2, 0, Math.min(1.4, cw));
      if (w > 3) f.bookcase(k, h, r.x(w / 2 - 0.8), b + 0.25, 0, 1.2);
    });
    r.chair(r.x(-0.3), b + 0.55, 0, a.hand.folk, false);
    if (d > 3) r.stand(r.x(-0.3), b + 2.2, Math.PI);
  } else if (role === "guard") {
    r.do((k) => f.rack(k, h, r.x(-w / 2 + 0.9), b + 0.3, 0, "spears"));
    r.post(r.x(0.5), b + 1.2, Math.PI, "stand");
    if (d > 3) r.chair(r.x(-0.4), b + 2.0, Math.PI, a.hand.folk, false);
  } else if (role === "weaver" || role === "tailor") {
    r.do((k) => f.loom(k, h, r.x(-0.2), b + 0.8, 0));
    r.post(r.x(-0.2), b + 1.7, Math.PI);
  } else if (role === "tanner" || role === "dyer" || role === "laundry" || role === "chandler") {
    r.do((k) => (role === "laundry" ? f.tub(k, h, r.x(-0.4), b + 0.8, 0) : f.vat(k, r.x(-0.4), b + 0.8, role === "dyer" ? "#2f4a9a" : role === "chandler" ? "#e8d8a0" : "#6a4a2a")));
    r.post(r.x(-0.4), b + 1.8, Math.PI);
  } else if (role === "baker") {
    r.do((k) => f.oven(k, h, r.x(-0.2), b + 0.9, 0));
    r.post(r.x(-0.2), b + 2.3, Math.PI);
  } else if (role === "belltower" || role === "hallchimney" || role === "clocktower" || role === "icespire") {
    r.do((k) => (role === "icespire" ? f.crystal(k, h, 0, b + 0.6, 1.2) : f.hearth(k, h, 0, b + 0.3, 0, Math.min(1.2, cw), role === "hallchimney")));
    r.post(r.x(0.6), b + 1.5, Math.PI, "stand");
  } else {
    // A shop: shelves at the back, a counter before them, the keeper between.
    r.do((k) => {
      f.shelves(k, h, 0, b + 0.25, 0, Math.min(2.6, cw), 1.9, goods(role));
      f.counter(k, h, r.x(-0.2), b + 1.6, 0, Math.min(1.8, cw * 0.7));
    });
    r.post(r.x(-0.2), b + 1.0, 0);
    if (d > 2.8) r.stand(r.x(-0.2), b + 2.45, Math.PI);
    // And what is sold here, out where whoever comes in sees it first.
    if (d > 3.2) showWares(r, r.x(w / 2 - 0.45), b + 2.4, r.a.s > 0 ? -Math.PI / 2 : Math.PI / 2, Math.min(1.4, d - 2.6));
    else if (w > 3.4) showWares(r, r.x(w / 2 - 0.75), b + 1.5, Math.PI, 1.0);
  }
  r.do((k) => f.lamp(k, h, 0, 0, 3.0));
  return r.plan();
}

/**
 * One kind of room for every trade: the room a house is known for. A trade has several layouts, chosen by what the
 * house sells, by who built it and by its number, so that two cook houses on one street aren't the same cook house.
 * A layout says what stands in the middle and who stands where. What is still free along the walls is filled from the
 * trade's own list: how big a thing is depends on who made it, so each is measured before it gets its place.
 */
import { dice } from "./base";
import * as g from "./gear";
import * as h from "./gear3";
import type { About, Base, Plan, Stand } from "./inside";
import { Kit, type V3 } from "./kit";
import type { Folk } from "./stone";

type Draw = (k: Kit) => void;
/** Right, out, which way it looks. `BACK` and `LEFT` push it against that wall. */
type Put = [x: number, z: number, face: number, draw: Draw];
const BACK = -99;
const LEFT = -99;
const TURN = Math.PI;
const IN = Math.PI / 2; // looks into the room from the left wall; -IN from the right one

interface Layout {
  w: number;
  d: number;
  floor?: Base;
  wall?: string;
  /** the first is what the room is about, and always stands where it is put */
  puts: Put[];
  posts: Stand[];
  seats: Stand[];
  /** hangs from the ceiling; two lamps when nobody says */
  hang?: Put[];
  /** more for along the walls, before what every house of the trade has */
  along?: Draw[];
}
interface Way {
  name: string;
  /** what is said about a house that must look like this */
  when?: RegExp;
  /** too much of one thing to be anybody else's: a drum maker has no wall of boots */
  only?: boolean;
  /** only these build it */
  folk?: readonly Folk[];
  make(a: About, ware: g.Ware): Layout;
}
interface Trade {
  ways: readonly Way[];
  /** what such a house has along its walls */
  along(a: About, ware: g.Ware): Draw[];
}

// ── finding a place for everything ───────────────────────────────────
type Box = [lo: V3, hi: V3];
interface Placed {
  x: number;
  z: number;
  face: number;
  draw: Draw;
  box: Box;
  /** stands at a wall, so others may stand close beside it */
  wall: boolean;
}
const FOLK: Record<Folk, number> = { goblin: 1, gnome: 2, troll: 3, orc: 4 };
/** How big something is when this people makes it. */
function measure(a: About, draw: Draw, face: number): Box {
  const k = new Kit();
  k.folk = FOLK[a.folk];
  k.seed = a.seed;
  k.at(0, 0, 0, face, () => draw(k));
  const box: Box = [
    [1e9, 1e9, 1e9],
    [-1e9, -1e9, -1e9],
  ];
  for (const { pos } of k.parts.values())
    for (let i = 0; i < pos.length; i++) {
      box[0][i % 3] = Math.min(box[0][i % 3], pos[i]);
      box[1][i % 3] = Math.max(box[1][i % 3], pos[i]);
    }
  return box;
}
const moved = ([lo, hi]: Box, x: number, z: number): Box => [
  [lo[0] + x, lo[1], lo[2] + z],
  [hi[0] + x, hi[1], hi[2] + z],
];
/** One can walk over it. */
const flat = (b: Box) => b[1][1] < 0.15;
/** How far apart two boxes are on the floor. Below 0 they overlap. */
const apart = (a: Box, b: Box) =>
  Math.max(
    a[0][0] - b[1][0],
    b[0][0] - a[1][0],
    a[0][2] - b[1][2],
    b[0][2] - a[1][2],
  );
const clear = (a: Box, b: Box) =>
  flat(a) || flat(b) || a[0][1] > b[1][1] || b[0][1] > a[1][1];
const reach = (b: Box, x: number, z: number) =>
  Math.hypot(
    Math.max(b[0][0] - x, 0, x - b[1][0]),
    Math.max(b[0][2] - z, 0, z - b[1][2]),
  );

/** Half of the narrowest way between two things: whoever lives here has elbows. */
const ELBOW = 0.43;
const CELL = 0.2;
/** Where one can walk, in one piece: the biggest there is. */
function walk(w: number, d: number, solid: readonly Box[]): Set<number> {
  const [nx, nz] = [Math.round(w / CELL), Math.round(d / CELL)];
  const free = new Uint8Array(nx * nz).fill(1);
  for (const [lo, hi] of solid)
    for (
      let i = Math.max(0, Math.floor((lo[0] - ELBOW + w / 2) / CELL));
      i < Math.min(nx, (hi[0] + ELBOW + w / 2) / CELL);
      i++
    )
      for (
        let j = Math.max(0, Math.floor((lo[2] - ELBOW + d / 2) / CELL));
        j < Math.min(nz, (hi[2] + ELBOW + d / 2) / CELL);
        j++
      )
        free[j * nx + i] = 0;
  let best = new Set<number>();
  for (let n = 0; n < free.length; n++) {
    if (free[n] !== 1) continue;
    const part = new Set<number>([n]);
    free[n] = 2;
    for (const m of part) {
      const i = m % nx;
      for (const o of [i ? m - 1 : -1, i < nx - 1 ? m + 1 : -1, m - nx, m + nx])
        if (free[o] === 1) {
          free[o] = 2;
          part.add(o);
        }
    }
    if (part.size > best.size) best = part;
  }
  return best;
}
/** Steps to all sides, the nearest first. */
const AROUND = Array.from({ length: 625 }, (_, i): [number, number] => [
  ((i % 25) - 12) * 0.15,
  (Math.floor(i / 25) - 12) * 0.15,
]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

function furnish(a: About, l: Layout, more: Draw[]): Plan {
  const { s } = a;
  const { w, d } = l;
  const [X, Z] = [w / 2 - 0.03, d / 2 - 0.03];
  const all: Placed[] = [];
  const stands: Stand[] = [];
  const solid = () =>
    all.map((p) => p.box).filter((b) => !flat(b) && b[0][1] < 1.75);
  const within = (b: Box) =>
    b[0][0] >= -X - 1e-6 &&
    b[1][0] <= X + 1e-6 &&
    b[0][2] >= -Z - 1e-6 &&
    b[1][2] <= Z + 1e-6;
  /** As near to where it was wanted as it goes. */
  const put = ([x0, z0, f0, draw]: Put) => {
    const [x, z, face] = [x0 * s, z0, f0 * s];
    const own = measure(a, draw, face);
    const mid = (v: number, i: 0 | 2, m: number) =>
      own[1][i] - own[0][i] > 2 * m
        ? -(own[0][i] + own[1][i]) / 2
        : Math.max(-m - own[0][i], Math.min(m - own[1][i], v));
    const [side, back] = [Math.abs(x0) > 50, z0 < -50];
    for (const [i, j] of all.length ? AROUND : AROUND.slice(0, 1)) {
      if ((side && i) || (back && j)) continue;
      const [px, pz] = [mid(x + i, 0, X), mid(z + j, 2, Z)];
      const box = moved(own, px, pz);
      if (all.length && !within(box)) continue;
      if (all.some((p) => !clear(p.box, box) && apart(p.box, box) < 0.05))
        continue;
      const wall =
        side || back || box[0][2] < -Z + 0.2 || Math.abs(px) > X - 0.8;
      return void all.push({ x: px, z: pz, face, draw, box, wall });
    }
  };
  l.puts.forEach(put);

  // Everybody gets a free spot which one can walk to.
  const nx = Math.round(w / CELL);
  const near = (way: Set<number>, x: number, z: number) => {
    const [i, j] = [(x + w / 2) / CELL, (z + d / 2) / CELL];
    for (let p = Math.floor(i) - 2; p <= i + 2; p++)
      for (let q = Math.floor(j) - 2; q <= j + 2; q++)
        if (p >= 0 && p < nx && way.has(q * nx + p)) return true;
    return false;
  };
  const free = walk(w, d, solid());
  const stand = (from: readonly Stand[]) =>
    from.map(([x0, z0, face, up]): Stand => {
      if (up) return [x0 * s, z0, face * s, up]; // in the water
      for (const [i, j] of AROUND) {
        const [x, z] = [x0 * s + i, z0 + j];
        if (
          Math.abs(x) > X - 0.3 ||
          Math.abs(z) > Z - 0.3 ||
          solid().some((b) => reach(b, x, z) < 0.3) ||
          stands.some((o) => Math.hypot(o[0] - x, o[1] - z) < 0.8) ||
          !near(free, x, z)
        )
          continue;
        const at: Stand = [x, z, face * s];
        stands.push(at);
        return at;
      }
      return [x0 * s, z0, face * s];
    });
  const posts = stand(l.posts);
  const seats = stand(l.seats);

  // What is left of the walls, from one corner on.
  let way = free;
  const queue = [...(l.along ?? []), ...more].map((draw) => ({
    draw,
    boxes: new Map<number, Box>(),
  }));
  const walls = [0, ...(dice(a.seed + 3) > 0.5 ? [1, -1] : [-1, 1])];
  for (const side of walls) {
    const long = side ? Z : X;
    const face = side ? -side * IN : 0;
    for (let t = -long; t < long - 0.4; ) {
      let wide = 0;
      for (const [n, it] of queue.entries()) {
        let own = it.boxes.get(side);
        if (!own) it.boxes.set(side, (own = measure(a, it.draw, face)));
        const [x, z] = side
          ? [side > 0 ? X - own[1][0] : -X - own[0][0], t - own[0][2]]
          : [t - own[0][0], -Z - own[0][2]];
        const box = moved(own, x, z);
        if (!within(box)) continue;
        // One looks in from the front, so nothing tall stands there.
        if (box[1][1] > 1.2 + Math.max(0, Z - box[1][2]) * 0.85) continue;
        if (
          all.some(
            (p) =>
              !clear(p.box, box) && apart(p.box, box) < (p.wall ? 0.07 : 0.85),
          )
        )
          continue;
        if (stands.some((o) => reach(box, o[0], o[1]) < 0.42)) continue;
        const next = walk(w, d, [...solid(), box]);
        if (!stands.every((o) => near(next, o[0], o[1]))) continue;
        // Nor does it shut off a corner.
        let shut = 0;
        for (const c of way)
          if (!next.has(c)) {
            const [cx, cz] = [
              ((c % nx) + 0.5) * CELL - w / 2,
              (Math.floor(c / nx) + 0.5) * CELL - d / 2,
            ];
            if (reach(box, cx, cz) > ELBOW * 1.6) shut++;
          }
        if (shut > 8) continue;
        way = next;
        all.push({ x, z, face, draw: it.draw, box, wall: true });
        queue.splice(n, 1);
        wide = side ? box[1][2] - box[0][2] : box[1][0] - box[0][0];
        break;
      }
      t += wide ? wide + 0.08 + dice(a.seed + all.length * 7) * 0.3 : 0.2;
    }
  }
  const lamp: Draw = (k) => g.hanging(k, 3.1, 0.36);
  (
    l.hang ?? [
      [-w * 0.24, 0.5, 0, lamp],
      [w * 0.24, 0.9, 0, lamp],
    ]
  ).forEach((p) => put(p as Put));
  return {
    ...{ w, d, floor: l.floor, wall: l.wall, posts, seats },
    draw: (k) => all.forEach((p) => k.at(p.x, 0, p.z, p.face, () => p.draw(k))),
  };
}
/**
 * What a house is called says most, so that is asked first. What is told about it comes second: a sentence about a
 * coal mine may well have a boot in it.
 */
const chosen = (t: Trade, a: About): Way => {
  const all = t.ways.filter((y) => !y.folk || y.folk.includes(a.folk));
  const open = all.filter((y) => !y.only);
  const list =
    [
      all.filter((y) => y.when?.test(a.kind)),
      open.filter((y) => y.when?.test(a.words)),
    ].find((l) => l.length) ?? open;
  return list[Math.floor(dice(a.seed * 1.9 + 4) * list.length) % list.length];
};
/** A list in another order for every house. */
const mixed = <T>(list: readonly T[], seed: number) =>
  list
    .map((v, i) => [dice(seed * 1.1 + i * 7.7), v] as const)
    .sort((x, y) => x[0] - y[0])
    .map((x) => x[1]);

// ── the trades ───────────────────────────────────────────────────────
const TRADES: Record<string, Trade> = {
  mine: {
    along: ({ seed: n }) => [
      (k) => h.tap(k),
      (k) => g.locker(k),
      (k) => h.rockface(k, 2.4, n + 4),
      (k) => h.ore(k, 0.9, n),
      (k) => g.barrel(k),
      (k) => g.crates(k, n, 3, g.lampling),
      (k) => g.shelves(k, 1.5, 1.8, g.lampling, n),
      (k) => g.sack(k),
      (k) => g.board(k, 1.7, n),
      (k) => g.chest(k),
      (k) => g.crystal(k, 1.1, n),
    ],
    ways: [
      {
        name: "pit head",
        when: /\b(pit|shaft|hole|deep)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 8, floor: "slabs" },
          puts: [
            [0.3, -0.7, 0, (k) => h.shaft(k)],
            [3.2, BACK, 0, (k) => h.rockface(k, 3, n)],
            [-3.2, -0.4, 0.3, (k) => g.cart(k)],
            [-3.1, 1.8, 0.2, (k) => g.cart(k)],
            [3.2, 1.3, 0, (k) => h.ore(k, 1.1, n)],
          ],
          posts: [
            [0.3, 1.1, TURN],
            [2.9, -1.2, TURN],
            [-1.9, -0.8, 1.4],
            [1.9, 1.6, 2],
          ],
          seats: [
            [-0.8, 2.7, 2.8],
            [1.6, 3, TURN],
            [-1.8, 1, -1.4],
            [4.2, 2.8, -2.4],
          ],
        }),
      },
      {
        name: "drill",
        when: /\b(drill|bor(e|ing)|blast)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 8, floor: "slabs" },
          puts: [
            [0.4, BACK, 0, (k) => h.rockface(k, 4.4, n)],
            [0.2, -1, TURN, (k) => h.drill(k)],
            [3.1, 0.4, -0.2, (k) => g.cart(k)],
            [-2.9, 1.2, IN, (k) => g.workbench(k, 1.8, g.cog, n)],
          ],
          posts: [
            [0.2, 1.1, TURN],
            [-1.3, -0.8, 1.2],
            [1.8, -1.3, -2.4],
            [-1.7, 1.4, -IN],
          ],
          seats: [
            [1.6, 2.4, 2.8],
            [-0.6, 2.9, TURN],
            [3.2, 2.6, -2.6],
            [-3.6, 3, 2],
          ],
        }),
      },
      {
        name: "sorting floor",
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 7.8, floor: "plates" },
          puts: [
            [-1.6, -0.4, 0, (k) => h.sieve(k, n)],
            [2, -0.4, 0, (k) => h.sieve(k, n + 7)],
            [0.2, BACK, 0, (k) => h.hopper(k, n)],
            [-1.6, 2.2, 0.1, (k) => h.ore(k, 0.9, n + 3)],
            [2.2, 2.2, IN, (k) => g.cart(k)],
          ],
          posts: [
            [-1.6, 0.8, TURN],
            [2, 0.8, TURN],
            [0.2, -1.2, TURN],
            [-3.6, 0.2, IN],
          ],
          seats: [
            [0.3, 1.6, TURN],
            [-3.4, 2.4, 1.8],
            [4, 1.4, -1.8],
            [0.3, 3, TURN],
          ],
        }),
      },
      {
        name: "lamp room",
        when: /\b(lamp|lantern|supply|outfit)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 7.6 },
          puts: [
            [1.4, -1.2, 0, (k) => g.counter(k, 3.2, g.lampling)],
            [1.4, BACK, 0, (k) => g.shelves(k, 3.4, 2.3, g.lampling, n)],
            [-3, BACK, 0, (k) => h.rockface(k, 2.6, n)],
            [-2.6, 0.2, 0, (k) => g.bench(k, 2.2)],
            [-2.4, 1.9, 0, (k) => g.table(k, 1.8, 0.9)],
            [3.4, 1.5, -0.3, (k) => g.cart(k, "none")],
          ],
          posts: [
            [1.4, -2.2, 0],
            [-2.6, -1, TURN],
            [2.4, -2.2, 0.3],
            [-0.8, 1.9, -IN],
          ],
          seats: [
            [1.2, 0.4, TURN],
            [2.4, 0.2, TURN],
            [-2.5, 2.9, TURN],
            [1.3, 2.6, 2.4],
          ],
        }),
      },
    ],
  },
  mill: {
    along: ({ seed: n }) => [
      (k) => h.tap(k),
      (k) => g.gearwork(k, 0.75, n),
      (k) => g.sack(k),
      (k) => g.sack(k, "#94805c"),
      (k) => h.bins(k, 1.6, n),
      (k) => g.barrel(k),
      (k) => h.valves(k, 1.4, n),
      (k) => g.crates(k, n, 3, g.lump),
      (k) => g.workbench(k, 1.7, g.cog, n),
      (k) => h.ore(k, 0.8, n),
      (k) => g.sack(k),
      (k) => g.lamp(k),
    ],
    ways: [
      {
        name: "stamping hammers",
        when: /\b(stamp|hammer|crush)/i,
        make: ({ seed: n, folk }) => ({
          ...{ w: 10.4, d: 8, floor: "plates" },
          puts: [
            [0, -1, 0, (k) => h.stampers(k, folk === "orc" ? 6 : 5, n)],
            [-3.4, 1.6, 0.2, (k) => g.cart(k)],
            [3.4, 1.7, 0, (k) => h.sieve(k, n)],
          ],
          posts: [
            [0, 0.5, TURN],
            [1.7, 0.6, 2.8],
            [-1.8, 0.6, -2.8],
            [3.3, 0.4, 0],
          ],
          seats: [
            [0.6, 2.2, TURN],
            [-1.4, 2.5, 2.8],
            [1.6, 3.1, TURN],
            [-4.2, 3.2, 2.4],
          ],
        }),
      },
      {
        name: "edge stones",
        when: /\b(flour|meal|grain|grind|tower)/i,
        make: ({ seed: n }) => ({
          ...{ w: 9.8, d: 8 },
          puts: [
            [-0.4, -0.5, 0, (k) => h.millstones(k, 1.25)],
            [3.2, BACK, 0, (k) => h.hopper(k, n)],
            [3.1, 1.2, 0, (k) => h.bins(k, 1.6, n)],
            [-3.3, 1.5, IN, (k) => g.bench(k, 1.6)],
          ],
          posts: [
            [-0.4, 1.4, TURN],
            [1.7, -0.6, -IN],
            [3.2, -1.4, TURN],
            [-2.4, -0.7, IN],
          ],
          seats: [
            [0.8, 2.7, 2.8],
            [-1.4, 2.9, TURN],
            [3, 2.7, TURN],
            [-2.4, 1.6, -IN],
          ],
        }),
      },
      {
        name: "two hoppers",
        when: /\b(rag|pigment|feed|nut|sand|spore|rust)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 7.8, floor: "plates" },
          puts: [
            [-2.2, -1.2, 0, (k) => h.hopper(k, n)],
            [0.9, -1.2, 0, (k) => h.hopper(k, n + 2)],
            [3.5, -0.8, 0, (k) => h.millstones(k, 0.85)],
            [-1, 1.7, 0, (k) => g.table(k, 2.4, 1)],
            [2.6, 2.2, 0, (k) => g.sack(k)],
          ],
          posts: [
            [-2.2, 0.3, TURN],
            [0.9, 0.3, TURN],
            [-0.6, -1.1, IN],
            [3.4, 0.9, TURN],
          ],
          seats: [
            [-1.2, 2.8, TURN],
            [0.8, 1.6, -IN],
            [-3.1, 1.7, IN],
            [1.4, 3.1, 2.8],
          ],
        }),
      },
    ],
  },
  smelt: {
    along: ({ seed: n }) => [
      (k) => h.tap(k),
      (k) => h.ingots(k, n),
      (k) => h.main(k, 2.4),
      (k) => h.valves(k, 1.6, n),
      (k) => g.barrel(k, undefined, true),
      (k) => h.quench(k, 1.4),
      (k) => h.ore(k, 0.9, n),
      (k) => h.ingots(k, n + 5),
      (k) => g.shelves(k, 1.7, 1.7, g.ingot, n),
      (k) => g.barrel(k, undefined, true),
      (k) => g.crates(k, n, 2),
    ],
    ways: [
      {
        name: "crucible",
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8, floor: "slabs" },
          puts: [
            [-0.6, -1.4, 0, (k) => h.crucible(k)],
            [-0.6, 1.4, 0, (k) => h.moulds(k, 5, 3)],
            [3.3, -1.1, 0, (k) => h.gutter(k, 2.8)],
            [3.5, 1.4, 0.1, (k) => h.ingots(k, n + 1)],
            [-3.8, 1.6, 0, (k) => g.cart(k)],
          ],
          posts: [
            [1.4, -0.4, -1.8],
            [-2.6, -0.2, 1.9],
            [1.4, 1.5, -IN],
            [-0.6, 2.9, TURN],
          ],
          seats: [
            [2.1, 2.8, 2.6],
            [-2.5, 2.6, 2.2],
            [4.2, 0.1, -1.8],
            [0.8, 3.4, TURN],
          ],
        }),
      },
      {
        name: "smelting stack",
        when: /\b(furnace|stack|iron|steel)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 8, floor: "slabs" },
          puts: [
            [0.2, -1.5, 0, (k) => h.stack(k, 1.05)],
            [0.2, 1.7, IN, (k) => h.gutter(k, 2.5)],
            [-1.4, 1.7, 0, (k) => h.moulds(k, 2, 4)],
            [1.8, 1.7, 0, (k) => h.moulds(k, 2, 4)],
            [-3.2, -0.6, 0, (k) => h.ore(k, 1, n)],
            [3.6, 0.2, 0, (k) => g.cart(k)],
          ],
          posts: [
            [-1.6, -0.6, 1.8],
            [2, -0.4, -2],
            [-2.9, 1.6, IN],
            [3.3, 2.2, -IN],
          ],
          seats: [
            [-0.6, 3.4, TURN],
            [1, 3.4, TURN],
            [-3.4, 3, 2.2],
            [3.5, 3.3, -2.4],
          ],
        }),
      },
      {
        name: "rolling mill",
        when: /\b(plate|sheet|wire|roll|scrap|tin|copper)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8, floor: "plates" },
          puts: [
            [-1.6, -0.8, 0, (k) => h.roller(k)],
            [2.2, BACK, 0, (k) => h.stack(k, 0.8)],
            [2.3, 0.6, 0, (k) => h.ingots(k, n)],
            [2.3, 2.1, 0, (k) => h.ingots(k, n + 3)],
            [-1.6, 2.1, 0, (k) => g.table(k, 2, 0.9, 0.6)],
          ],
          posts: [
            [-1.6, 0.9, TURN],
            [-3.4, -0.7, IN],
            [0.6, -0.7, -IN],
            [2.2, -1, TURN],
          ],
          seats: [
            [0.4, 1.8, -2],
            [-1.6, 3.2, TURN],
            [3.9, 1.4, -IN],
            [0.8, 3.2, 2.6],
          ],
        }),
      },
    ],
  },
  forge: {
    along: ({ seed: n }, ware) => [
      (k) => h.tap(k),
      (k) => h.quench(k, 1.4),
      (k) => g.workbench(k, 1.9, ware, n),
      (k) => g.barrel(k, undefined, true),
      (k) => g.rack(k, 1.5, n),
      (k) => h.ingots(k, n),
      (k) => g.grindstone(k, 0.45),
      (k) => g.shelves(k, 1.6, 1.8, g.ingot, n),
      (k) => g.crates(k, n, 3),
      (k) => g.barrel(k),
      (k) => g.lamp(k),
    ],
    ways: [
      {
        name: "two anvils",
        make: (_, ware) => ({
          ...{ w: 10, d: 8, floor: "slabs" },
          puts: [
            [-1.6, BACK, 0, (k) => g.forge(k, 2)],
            [-1.6, -0.6, 0.2, (k) => g.anvil(k)],
            [1.4, -0.7, -0.3, (k) => g.anvil(k)],
            [1.4, BACK, 0, (k) => h.quench(k, 1.5)],
            [2.6, 1.7, 0, (k) => g.counter(k, 2.6, ware)],
            [-2.9, 1.7, IN, (k) => g.grindstone(k, 0.5)],
          ],
          posts: [
            [-1.6, -1.6, 0],
            [1.4, -1.7, 0],
            [2.4, 0.8, 0],
            [-1.7, 1.7, -IN],
          ],
          seats: [
            [2.4, 2.9, TURN],
            [0.2, 1, 2.6],
            [3.6, 2.9, TURN],
            [-0.2, 2.8, 2.6],
          ],
        }),
      },
      {
        name: "trip hammer",
        when: /\b(hammer|heavy|chain|anchor|plough)/i,
        make: ({ seed: n }, ware) => ({
          ...{ w: 10, d: 8, floor: "plates" },
          puts: [
            [0, -0.8, 0, (k) => h.trip(k)],
            [-3, BACK, 0, (k) => g.forge(k, 1.9)],
            [3.1, -1.4, 0, (k) => h.quench(k, 1.5)],
            [3, 1.6, 0, (k) => h.tiers(k, 2, ware, n)],
            [-3, 1.3, 0, (k) => g.anvil(k)],
          ],
          posts: [
            [0, 1, TURN],
            [-1.4, -0.4, 1.4],
            [-3, 0.2, 0],
            [2.9, -0.2, TURN],
          ],
          seats: [
            [1.2, 2.2, 2.2],
            [3, 2.9, TURN],
            [-1.4, 2.6, 2.7],
            [0.2, 3.3, TURN],
          ],
        }),
      },
      {
        name: "ring of anvils",
        make: ({ seed: n }) => ({
          ...{ w: 9.8, d: 8, floor: "slabs" },
          puts: [
            [0, -0.7, 0, (k) => h.vent(k, 0.95)],
            [-2.3, 0.6, 1.2, (k) => g.anvil(k)],
            [2.3, 0.6, -1.2, (k) => g.anvil(k)],
            [0, 1.9, 0, (k) => g.anvil(k)],
            [-2.6, BACK, 0, (k) => g.rack(k, 1.9, n)],
            [2.4, BACK, 0, (k) => h.quench(k, 1.8)],
          ],
          posts: [
            [0, 0.8, TURN],
            [-1.4, 1.1, 0.4],
            [1.4, 1.1, -0.4],
            [2.4, -1.9, TURN],
          ],
          seats: [
            [-1.2, 2.9, 2.6],
            [1.3, 2.9, -2.6],
            [-3.4, 2.2, 2],
            [3.5, 2.2, -2],
          ],
        }),
      },
      {
        name: "chain hall",
        folk: ["orc", "goblin", "gnome"],
        make: ({ seed: n }, ware) => ({
          ...{ w: 10.4, d: 7.8, floor: "plates" },
          puts: [
            [0.2, -0.7, 0, (k) => h.crane(k, 2, n)],
            [-3.2, BACK, 0, (k) => g.forge(k, 1.8)],
            [-3, 0.3, 0.3, (k) => g.anvil(k)],
            [3.4, BACK, 0, (k) => g.press(k)],
            [1.4, 1.9, 0, (k) => g.workbench(k, 2.2, ware, n)],
          ],
          posts: [
            [0.4, 0.6, TURN],
            [-3, -0.8, 0],
            [3.3, -1.3, TURN],
            [2.2, 0.7, 0],
          ],
          seats: [
            [1.2, 3, TURN],
            [-1, 2.2, 2.4],
            [3.8, 1.4, -2],
            [-3, 2.4, 2],
          ],
        }),
      },
    ],
  },
  arms: {
    along: ({ seed: n }) => [
      (k) => h.blades(k, 2, n),
      (k) => g.rack(k, 1.6, n),
      (k) => g.armour(k),
      (k) => h.blades(k, 1.5, n + 9),
      (k) => g.chest(k),
      (k) => g.grindstone(k, 0.45),
      (k) => g.rack(k, 1.3, n + 5),
      (k) => g.crates(k, n, 3, g.blade),
      (k) => g.trophy(k, n),
      (k) => g.barrel(k),
      (k) => h.tap(k),
    ],
    ways: [
      {
        name: "practice post",
        make: ({ seed: n }) => ({
          ...{ w: 10.2, d: 8 },
          puts: [
            [2.4, -1.1, 0, (k) => g.counter(k, 2.8, g.blade)],
            [2.4, BACK, 0, (k) => h.blades(k, 3, n)],
            [-2.2, 0.4, 0.4, (k) => h.dummy(k, n)],
            [-2.2, 0.4, 0, (k) => h.ringed(k, 1.6)],
            [-2.4, BACK, 0, (k) => g.rack(k, 2.2, n)],
            [2.6, 1.8, 0, (k) => h.gemcase(k, 1.7, g.blade, n)],
          ],
          posts: [
            [2.4, -2.1, 0],
            [-1, 0.6, -IN],
            [3.4, -2.1, -0.3],
            [-3.5, 0.8, IN],
          ],
          seats: [
            [1.8, 0.2, TURN],
            [3.2, 0.2, TURN],
            [-2.2, 2.4, TURN],
            [1, 2.4, 2],
          ],
        }),
      },
      {
        name: "armour row",
        when: /\b(armou?r|shield|helm|mail|plate)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 8 },
          puts: [
            [0, 0.9, 0, (k) => h.tiers(k, 2.6, g.blade, n)],
            [0, 0.6, 0, (k) => g.rug(k, 5.4, 2.8)],
            ...[-3.4, -1.7, 0, 1.7, 3.4].map(
              (x, i): Put => [
                x,
                BACK,
                0,
                (k) => g.armour(k, ARMOUR[(n + i) % ARMOUR.length]),
              ],
            ),
            [3.4, 0.6, -IN, (k) => g.counter(k, 2, g.blade)],
          ],
          posts: [
            [0.4, -1.4, TURN],
            [-2.2, 0.8, IN],
            [2, -1.4, 2.6],
            [2.2, 0.4, IN],
          ],
          seats: [
            [0.3, 2.4, TURN],
            [-1.9, 2.4, 2.4],
            [-1.6, -1.5, TURN],
            [2.1, 2.6, -2.4],
          ],
        }),
      },
      {
        name: "shooting lane",
        when: /\b(bow|dart|arrow|siege|trap|sling)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 7.8 },
          puts: [
            [LEFT, -0.4, IN, (k) => h.target(k, n)],
            [1.7, -0.4, -IN, (k) => h.bigbow(k)],
            [-1, -0.4, 0, (k) => g.rug(k, 3.6, 0.8, "#5c5348")],
            [1.8, BACK, 0, (k) => h.blades(k, 2.6, n)],
            [2, 2.2, 0, (k) => g.workbench(k, 2.2, g.blade, n)],
          ],
          posts: [
            [3.6, -0.4, -IN],
            [1.9, 1.1, 0],
            [0.6, -1.6, -1.2],
            [3.2, 1.3, 0.2],
          ],
          seats: [
            [-1.6, 1.6, 2.6],
            [-0.3, 2.2, 2.4],
            [-3.2, 1.8, 2],
            [1.4, 3.3, TURN],
          ],
        }),
      },
      {
        name: "fighting ring",
        when: /\b(fight|duel|train|guard|fist|club|gauntlet)/i,
        only: true,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 8.2 },
          puts: [
            [0, 0.2, 0, (k) => h.ringed(k, 1.9)],
            [-3.7, -0.6, 0.7, (k) => h.dummy(k, n)],
            [3.7, -0.6, -0.7, (k) => h.dummy(k, n + 1)],
            [0, BACK, 0, (k) => h.blades(k, 3.4, n)],
            [2.9, 2.6, 0, (k) => g.bench(k, 2)],
            [-2.9, 2.6, 0, (k) => g.bench(k, 2)],
          ],
          posts: [
            [-0.8, 0.2, IN],
            [0.8, 0.2, -IN],
            [0, -1.9, 0],
            [2.4, -1.2, 0.8],
          ],
          seats: [
            [2.6, 3.4, TURN],
            [-2.6, 3.4, TURN],
            [0, 2.8, TURN],
            [-2.6, 1.4, 1.9],
          ],
        }),
      },
    ],
  },
  gizmo: {
    along: ({ seed: n }) => [
      (k) => g.workbench(k, 2, g.cog, n),
      (k) => g.pigeonholes(k, 1.8, 1.9, g.cog, n),
      (k) => g.gearwork(k, 0.7, n),
      (k) => h.walker(k, 1, n + 11, 0.8),
      (k) => g.board(k, 1.6, n),
      (k) => h.valves(k, 1.3, n),
      (k) => g.crates(k, n, 3, g.cog),
      (k) => g.shelves(k, 1.6, 1.9, g.cog, n),
      (k) => h.walker(k, 0, n + 12, 0.8),
      (k) => g.barrel(k),
      (k) => h.tap(k),
    ],
    ways: [
      {
        name: "queue of walkers",
        when: /\b(walk|pet|servant|toy|train|legs?\b)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8 },
          puts: [
            [-3, 0.2, 0, (k) => h.walker(k, 0, n)],
            [-1.3, 0.2, 0, (k) => h.walker(k, 1, n + 1)],
            [0.4, 0.2, 0, (k) => h.walker(k, 1, n + 2)],
            [2.1, 0.2, 0, (k) => h.walker(k, 2, n + 3)],
            [3.6, 2.3, -0.7, (k) => h.walker(k, 2, n + 4, 1.1)],
            [-0.8, BACK, 0, (k) => g.workbench(k, 3, g.cog, n)],
            [3.1, BACK, 0, (k) => g.pigeonholes(k, 2.2, 2.1, g.cog, n)],
            [-1.4, 1.35, 0, (k) => h.gutter(k, 3.8)],
          ],
          posts: [
            [-1.4, -1.5, 0],
            [0.6, -1.4, 0.2],
            [2.6, -1.4, TURN],
            [-3, -1.3, 0],
          ],
          seats: [
            [1, 2.4, TURN],
            [-0.8, 2.6, TURN],
            [2.2, 2.6, 1.4],
            [-2.8, 2.4, 2.8],
          ],
        }),
      },
      {
        name: "crane shop",
        when: /\b(engine|motor|machines?\b|part|repair|lifting|rocket)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8, floor: "plates" },
          puts: [
            [-1.2, -0.6, 0, (k) => h.crane(k, 2.2, n)],
            [2.6, -0.4, 0.2, (k) => h.walker(k, 1, n, 1.35)],
            [2.4, BACK, 0, (k) => g.workbench(k, 2.6, g.cog, n)],
            [-2.6, 2, 0, (k) => h.tiers(k, 2, g.cog, n)],
            [2.9, 2.2, 0, (k) => g.table(k, 1.8, 0.9)],
          ],
          posts: [
            [0.4, 0.7, 2.6],
            [2.6, -1.9, TURN],
            [-2.6, 0.7, 0],
            [2.8, 1.2, TURN],
          ],
          seats: [
            [0.4, 2.6, TURN],
            [-2.6, 3.4, TURN],
            [4.3, 1.6, -2],
            [-4.2, 0.6, IN],
          ],
        }),
      },
      {
        name: "clock wall",
        when: /\b(clock|watch|time|spring)/i,
        folk: ["gnome", "goblin", "troll"],
        make: ({ seed: n }) => ({
          ...{ w: 9.6, d: 7.8 },
          puts: [
            [0, BACK, 0, (k) => h.clocks(k, 3.6, n)],
            [0, -0.9, 0, (k) => g.counter(k, 3, g.cog)],
            [LEFT, -0.6, IN, (k) => h.clocks(k, 2, n + 9)],
            [-1.8, 1.8, 0, (k) => g.desk(k, n)],
            [2, 1.7, 0, (k) => h.lens(k, n)],
          ],
          posts: [
            [0, -2, 0],
            [1.3, -2, TURN],
            [-1.8, 0.8, 0],
            [2.2, 0.6, 0],
          ],
          seats: [
            [0.2, 0.4, TURN],
            [0.2, 2.6, TURN],
            [3.6, 1.8, -IN],
            [-3.5, 1.9, IN],
          ],
        }),
      },
      {
        name: "round bench",
        when: /\b(mend|gadget|gizmo|test|gauge|instrument|kettle)/i,
        make: ({ seed: n }) => ({
          ...{ w: 9.8, d: 8 },
          puts: [
            [0, -0.2, 0, (k) => h.gemcase(k, 1.6, g.cog, n)],
            [-1.8, 0, IN, (k) => g.workbench(k, 1.8, g.cog, n)],
            [1.8, 0, -IN, (k) => g.workbench(k, 1.8, g.cog, n + 3)],
            [-1.9, BACK, 0, (k) => g.gearwork(k, 0.95, n)],
            [1.6, BACK, 0, (k) => h.walker(k, 2, n, 1.35)],
            [0, 2.2, 0, (k) => h.beetle(k, n, 1.2)],
          ],
          posts: [
            [0, -1.3, 0],
            [-3.2, 0.9, IN],
            [3.2, 0.9, -IN],
            [-0.3, 1.1, TURN],
          ],
          seats: [
            [-1.5, 2.5, 2],
            [1.5, 2.5, -2],
            [-3.2, 3, 2.4],
            [3.2, 3, -2.4],
          ],
        }),
      },
    ],
  },
  glass: {
    along: ({ seed: n }) => [
      (k) => g.shelves(k, 1.9, 2.1, g.bottle, n),
      (k) => h.tap(k),
      (k) => h.panes(k, 1.8, n),
      (k) => h.glasstree(k, n),
      (k) => g.barrel(k),
      (k) => h.gemcase(k, 1.4, g.bottle, n),
      (k) => g.crates(k, n, 3, g.bottle),
      (k) => h.bins(k, 1.6, n),
      (k) => g.shelves(k, 1.4, 1.7, g.jar, n),
      (k) => h.panes(k, 1.4, n + 4),
      (k) => g.sack(k, "#d8c7a2"),
    ],
    ways: [
      {
        name: "glass furnace",
        when: /\b(blow(er|n)|melt|furnace|foundry|glassworks|drawer)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.2, d: 8, floor: "slabs" },
          puts: [
            [-0.6, -1.7, 0, (k) => h.glassoven(k, 1.1)],
            [-2.7, 0.9, 0.2, (k) => h.blowbench(k, n)],
            [1.4, 0.9, -0.2, (k) => h.blowbench(k, n + 1)],
            [2.8, -2, 0, (k) => h.gutter(k, 3.6)],
            [3.7, 1.7, -IN, (k) => h.tiers(k, 1.9, g.bottle, n)],
          ],
          posts: [
            [-0.6, 0.3, TURN],
            [-2.7, 1.9, TURN],
            [1.4, 1.9, TURN],
            [1.5, -1, -2],
          ],
          seats: [
            [-0.7, 2.4, TURN],
            [2.5, 2.8, IN],
            [0.6, 3.2, TURN],
            [-3.8, 2.8, 2.2],
          ],
          hang: [
            [2.4, 1.4, 0, (k) => h.bubbles(k, 7, 2.2, n)],
            [-2.6, 1.6, 0, (k) => h.bubbles(k, 5, 1.6, n + 4)],
          ],
        }),
      },
      {
        name: "glass garden",
        when: /\b(ornament|bauble|figure|flower|trinket|bead|chandelier|marble)/i,
        make: ({ seed: n }) => ({
          ...{ w: 9.8, d: 7.8 },
          puts: [
            [0, 0.2, 0, (k) => h.glasstree(k, n)],
            [-2.4, -0.3, 0, (k) => h.glasstree(k, n + 1)],
            [2.4, -0.3, 0, (k) => h.glasstree(k, n + 2)],
            [-1.4, BACK, 0, (k) => h.panes(k, 2.6, n)],
            [2.2, BACK, 0, (k) => g.counter(k, 2.4, g.bottle)],
            [-2.6, 2.1, 0, (k) => h.gemcase(k, 1.7, g.gem, n)],
            [0, 0.2, 0, (k) => g.rug(k, 7, 2.6)],
          ],
          posts: [
            [2.2, -1.7, TURN],
            [-1.2, -1.6, 0],
            [-1.1, 1.4, 0.6],
            [1.2, 1.5, -0.6],
          ],
          seats: [
            [0.2, 2.8, TURN],
            [2.2, 2.2, 2.9],
            [-1.1, 3.1, -2],
            [3.6, 1.2, -IN],
          ],
          hang: [
            [0, 0.6, 0, (k) => h.bubbles(k, 11, 5, n)],
            [0, 2.3, 0, (k) => h.bubbles(k, 5, 2.4, n + 7)],
          ],
        }),
      },
      {
        name: "window maker",
        when: /\b(window|pane|mirror|lens shop|spectacle|eyeglass|magnif|spyhole)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 7.8 },
          puts: [
            [-1.2, 0, 0, (k) => g.table(k, 2.8, 1.4, 0.8)],
            [2.6, -1.6, 0, (k) => h.glassoven(k, 0.85)],
            [-1.6, BACK, 0, (k) => h.panes(k, 3.2, n)],
            [2.6, 1.6, 0, (k) => h.lens(k, n)],
            [LEFT, -0.4, IN, (k) => h.panes(k, 2.2, n + 3)],
          ],
          posts: [
            [-1.2, -1.2, 0],
            [2.4, 0.2, TURN],
            [-1.2, 1.2, TURN],
            [2.6, 2.6, TURN],
          ],
          seats: [
            [-2.7, 1.9, 2],
            [0.8, 2.2, -1.8],
            [-0.6, 2.9, TURN],
            [3.9, 1, -IN],
          ],
          hang: [[0.8, 1, 0, (k) => h.bubbles(k, 5, 2, n)]],
        }),
      },
    ],
  },
  gem: {
    along: ({ seed: n }) => [
      (k) => h.gemcase(k, 1.6, g.gem, n),
      (k) => g.crystal(k, 1.3, n),
      (k) => g.shelves(k, 1.7, 2, g.gem, n),
      (k) => g.chest(k),
      (k) => h.gemwheel(k, n + 3),
      (k) => g.vault(k, 0.85),
      (k) => h.lens(k, n),
      (k) => g.pigeonholes(k, 1.5, 1.7, g.gem, n),
      (k) => g.crystal(k, 0.9, n + 2),
      (k) => g.lamp(k),
      (k) => h.tap(k),
    ],
    ways: [
      {
        name: "cutting wheels",
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 7.8 },
          puts: [
            [-2.8, -0.9, 0, (k) => h.gemwheel(k, n)],
            [-0.9, -0.9, 0, (k) => h.gemwheel(k, n + 1)],
            [1, -0.9, 0, (k) => h.gemwheel(k, n + 2)],
            [-1, 1.7, 0, (k) => h.gemcase(k, 2.8, g.gem, n)],
            [3.4, BACK, 0, (k) => g.vault(k, 0.95)],
            [3, 1.4, 0, (k) => h.lens(k, n)],
          ],
          posts: [
            [-2.7, 0.2, TURN],
            [-0.8, 0.2, TURN],
            [1.1, 0.2, TURN],
            [3.3, -1.6, TURN],
          ],
          seats: [
            [-1.6, 2.8, TURN],
            [0, 2.8, TURN],
            [2, 2.4, 1.8],
            [-3.4, 2.2, IN],
          ],
        }),
      },
      {
        name: "great crystal",
        make: ({ seed: n }) => ({
          ...{ w: 9.6, d: 8 },
          puts: [
            [0, -0.7, 0, (k) => h.biggem(k, n)],
            [0, -0.4, 0, (k) => g.rug(k, 4.2, 3)],
            [-2.8, 1.2, IN, (k) => h.gemcase(k, 1.8, g.gem, n)],
            [2.8, 1.2, -IN, (k) => h.gemcase(k, 1.8, g.gem, n + 4)],
            [-2.6, BACK, 0, (k) => g.shelves(k, 2, 2.2, g.gem, n)],
            [2.6, BACK, 0, (k) => g.desk(k, n)],
          ],
          posts: [
            [0, 0.6, TURN],
            [2.6, -2, TURN],
            [-1.6, -0.6, IN],
            [1.6, -0.6, -IN],
          ],
          seats: [
            [-1.4, 1.6, -IN],
            [1.4, 1.6, IN],
            [0, 2.7, TURN],
            [-2.6, 2.9, 2.6],
          ],
        }),
      },
      {
        name: "jeweller",
        when: /\b(jewel|ring|crown|necklace|trinket)/i,
        make: ({ seed: n }) => ({
          ...{ w: 9.6, d: 7.6 },
          puts: [
            [0, -0.6, 0, (k) => h.gemcase(k, 3.2, g.gem, n)],
            [0, BACK, 0, (k) => g.pigeonholes(k, 2.8, 2.2, g.gem, n)],
            [-2.7, 1.6, 0.4, (k) => g.round(k, 0.55)],
            [-3.7, 1.3, 0.7, (k) => g.armchair(k)],
            [2.6, 1.7, 0, (k) => h.lens(k, n)],
            [0.2, 1.6, 0, (k) => g.rug(k, 3, 1.8)],
          ],
          posts: [
            [0, -1.6, 0],
            [1.2, -1.6, 0.2],
            [2.6, 2.7, TURN],
            [-1.4, -1.7, 0],
          ],
          seats: [
            [0, 0.6, TURN],
            [1, 0.8, -2.8],
            [-2.6, 2.7, TURN],
            [-1.4, 0.8, 2],
          ],
        }),
      },
      {
        name: "crystal cellar",
        make: ({ seed: n }) => ({
          ...{ w: 9.8, d: 8, floor: "slabs" },
          puts: [
            [1.8, BACK, 0, (k) => h.rockface(k, 4, n)],
            [-0.4, -0.4, 0, (k) => g.crystal(k, 2.1, n)],
            [1.6, 0.4, 0, (k) => g.crystal(k, 1.5, n + 1)],
            [-2.3, 0.7, 0, (k) => g.crystal(k, 1.3, n + 2)],
            [-3, BACK, 0, (k) => h.gemwheel(k, n)],
            [2.8, 2.2, 0, (k) => h.bigscale(k, n)],
          ],
          posts: [
            [-3, -2, TURN],
            [0.6, -1.6, TURN],
            [2.9, 1.2, 0],
            [-1, 0.9, TURN],
          ],
          seats: [
            [0.4, 1.9, 2.8],
            [-1.2, 2.5, TURN],
            [1, 3.2, 1.8],
            [-3.4, 2.4, 2],
          ],
        }),
      },
    ],
  },
  kiln: {
    along: ({ seed: n }) => [
      (k) => h.urn(k, 1.5, n),
      (k) => g.shelves(k, 1.9, 2, g.jar, n),
      (k) => h.tap(k),
      (k) => h.urn(k, 1.1, n + 1),
      (k) => h.clay(k, n + 5),
      (k) => g.barrel(k),
      (k) => g.sack(k),
      (k) => g.shelves(k, 1.5, 1.7, g.jar, n + 4),
      (k) => h.urn(k, 0.9, n + 2),
      (k) => g.crates(k, n, 3, g.jar),
      (k) => g.workbench(k, 1.7, g.jar, n),
    ],
    ways: [
      {
        name: "long kiln",
        when: /\b(brick|tile|roof)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.2, d: 8, floor: "slabs" },
          puts: [
            [-0.8, BACK, 0, (k) => h.longkiln(k, 3.6)],
            [-2.4, 0.4, 0, (k) => h.clay(k, n)],
            [0.6, 0.4, 0, (k) => h.clay(k, n + 1)],
            [3.3, 1, -IN, (k) => h.tiers(k, 2.2, g.jar, n)],
            [-1, 2.6, 0, (k) => g.bench(k, 2.4)],
          ],
          posts: [
            [-0.8, -1.2, TURN],
            [-2.4, 1.5, TURN],
            [0.6, 1.5, TURN],
            [1.4, -1.6, -2.2],
          ],
          seats: [
            [2, 2.6, IN],
            [-1, 3.4, TURN],
            [1.4, 3.3, 2.4],
            [-3.8, 2.4, 2],
          ],
        }),
      },
      {
        name: "round kiln",
        make: ({ seed: n }) => ({
          ...{ w: 9.6, d: 8 },
          puts: [
            [0.2, -1.4, 0, (k) => g.kiln(k, 1.15)],
            [-2.8, -0.6, 0.6, (k) => h.clay(k, n)],
            [2.9, -0.6, -0.6, (k) => h.clay(k, n + 1)],
            [0, 1.9, 0, (k) => h.tiers(k, 2.8, g.jar, n)],
            [-3.3, 1.9, 0, (k) => h.urn(k, 1.2, n)],
          ],
          posts: [
            [0.2, 0.5, TURN],
            [-2.3, 0.4, -2.6],
            [2.4, 0.4, 2.6],
            [1.8, -1.6, -IN],
          ],
          seats: [
            [-0.6, 3.3, TURN],
            [0.9, 3.3, TURN],
            [-2.1, 2.3, 1.8],
            [2.4, 2.4, -1.8],
          ],
        }),
      },
      {
        name: "jar yard",
        when: /\b(jar|urn|pot(tery|s)|crock)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 7.8 },
          puts: [
            [-0.3, -0.7, 0, (k) => h.urn(k, 2.1, n)],
            [-1.9, 0.2, 0, (k) => h.urn(k, 1.5, n + 1)],
            [1.3, 0.1, 0, (k) => h.urn(k, 1.6, n + 2)],
            [-0.4, 1.3, 0, (k) => h.urn(k, 1, n + 3)],
            [2.9, BACK, 0, (k) => g.kiln(k, 0.85)],
            [3.4, 1.5, 0, (k) => g.table(k, 1.6, 0.9)],
            [-3, BACK, 0, (k) => h.clay(k, n)],
          ],
          posts: [
            [2.9, -0.9, TURN],
            [-3, -1.6, TURN],
            [3.2, 0.5, 0],
            [-0.6, -2.4, 0],
          ],
          seats: [
            [1, 2.3, 2.7],
            [-2, 2.2, 2.4],
            [-0.6, 2.9, TURN],
            [3.4, 2.7, TURN],
          ],
        }),
      },
    ],
  },
  craft: {
    along: ({ seed: n }, ware) => [
      (k) => g.workbench(k, 2, ware, n),
      (k) => g.shelves(k, 1.7, 2, ware, n),
      (k) => h.toys(k, n),
      (k) => g.crates(k, n, 3),
      (k) => g.board(k, 1.5, n),
      (k) => g.chest(k),
      (k) => g.barrel(k),
      (k) => g.trophy(k, n),
      (k) => g.workbench(k, 1.6, g.cog, n + 3),
      (k) => g.lamp(k),
      (k) => h.tap(k),
    ],
    ways: [
      {
        name: "wall of drawers",
        when: /\b(keys?\b|scale|writer|pens?\b|label|level|tool case|initials|needle|wig)/i,
        make: ({ seed: n }, ware) => ({
          ...{ w: 10, d: 8 },
          puts: [
            [0.4, -0.9, 0, (k) => g.counter(k, 3.6, ware)],
            [-0.9, BACK, 0, (k) => g.pigeonholes(k, 2.6, 1.9, ware, n)],
            [2, BACK, 0, (k) => g.pigeonholes(k, 2.6, 1.9, ware, n + 3)],
            [-3, 0.9, 0.5, (k) => g.workbench(k, 2, g.cog, n)],
            [3, 1.7, -0.4, (k) => h.tiers(k, 1.8, ware, n)],
            [-0.2, 2.1, 0, (k) => g.table(k, 1.5, 0.9)],
          ],
          posts: [
            [0.4, -1.8, 0],
            [-2.7, -0.2, 0.5],
            [1.6, -1.8, 0],
            [3.4, -0.3, -IN],
          ],
          seats: [
            [0.6, 0.4, TURN],
            [-0.2, 3.1, TURN],
            [-1.6, 2.1, IN],
            [1.4, 2.3, -IN],
          ],
        }),
      },
      {
        name: "paint room",
        when: /\b(paint|sign|ink|colou?r|drum)/i,
        make: ({ seed: n, kind }) => ({
          ...{ w: 9.8, d: 7.8, floor: "slabs" },
          puts: [
            [-2.2, -1, 0, (k) => h.vat(k, n, 0.6)],
            [-0.5, -1, 0, (k) => h.vat(k, n + 1, 0.6)],
            [1.2, -1, 0, (k) => h.vat(k, n + 2, 0.6)],
            [3.1, -0.4, -0.5, (k) => g.board(k, 1.7, n)],
            [-1.6, BACK, 0, (k) => h.highshelf(k, 3, g.jar, n)],
            [-2.6, 1.6, 0.3, (k) => g.workbench(k, 2, g.bottle, n)],
            [
              0.8,
              2,
              0,
              (k) =>
                /drum/i.test(kind) ? g.drums(k, n) : h.tiers(k, 1.8, g.jar, n),
            ],
          ],
          posts: [
            [-1.3, 0.1, TURN],
            [0.4, 0.1, TURN],
            [2.6, 0.7, 2.7],
            [-3.7, 0, IN],
          ],
          seats: [
            [2.4, 2.4, -2.6],
            [-0.8, 2.4, TURN],
            [0.8, 3.1, TURN],
            [-2.6, 2.9, TURN],
          ],
        }),
      },
      {
        name: "rope walk",
        when: /\b(rope|string|pulley|drip|cart|tap)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.2, d: 8 },
          puts: [
            [-0.4, -0.7, 0, (k) => h.ropewalk(k, 5.2, n)],
            [3.3, 0.4, -IN, (k) => g.workbench(k, 2, g.cog, n)],
            [-2.8, 1.9, 0.2, (k) => g.cart(k)],
            [0.6, 1.9, 0, (k) => h.coils(k, n)],
            [-1.4, BACK, 0, (k) => h.net(k, n)],
          ],
          posts: [
            [-1.6, 0.4, TURN],
            [1, 0.4, TURN],
            [2.2, 1, IN],
            [-0.4, -1.8, 0],
          ],
          seats: [
            [-0.9, 2.3, TURN],
            [2.2, 2.4, -2.4],
            [0.6, 3.1, TURN],
            [-3.9, 0.7, IN],
          ],
        }),
      },
      {
        name: "half a statue",
        when: /\b((head)?stone|(mill)stone|statue|carv|mason|sculpt|grave)/i,
        only: true,
        make: ({ seed: n }) => ({
          ...{ w: 9.8, d: 8, floor: "slabs" },
          puts: [
            [0, -0.7, 0, (k) => h.carving(k, n)],
            [-3.2, BACK, 0, (k) => h.founder(k, n)],
            [3, 0.6, -IN, (k) => g.workbench(k, 2, g.lump, n)],
            [-2.9, 1.4, 0, (k) => g.trophy(k, n + 2)],
          ],
          posts: [
            [0, 0.9, TURN],
            [1.7, -0.8, -IN],
            [-1.8, -0.8, IN],
            [1.8, 0.8, IN],
          ],
          seats: [
            [-1.2, 2.3, 2.7],
            [0.8, 2.6, TURN],
            [2.4, 2.8, -2.6],
            [-3, 2.9, 2.4],
          ],
        }),
      },
      {
        name: "turner",
        when: /\b(wood|chair|furniture|leg|turner|carpent|crate|knob|cutter|tabletop)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 7.8 },
          puts: [
            [-1.5, -0.6, 0, (k) => h.lathe(k, n)],
            [1.8, -0.6, 0, (k) => h.lathe(k, n + 2)],
            [-2.4, 1.9, 0.5, (k) => g.chair(k)],
            [-1.3, 1.9, -0.2, (k) => g.chair(k)],
            [2.4, 1.9, 0, (k) => h.unfinished(k)],
          ],
          posts: [
            [-1.5, 0.5, TURN],
            [1.8, 0.5, TURN],
            [0.2, -1.3, 0],
            [-3.3, 0.4, IN],
          ],
          seats: [
            [0.4, 1.8, TURN],
            [0.2, 3, TURN],
            [2.4, 3, TURN],
            [-3.6, 2.4, 2],
          ],
        }),
      },
      {
        name: "toy maker",
        when: /\b(toy|doll|puppet|games?\b|kite)/i,
        only: true,
        make: ({ seed: n }) => ({
          ...{ w: 9.6, d: 7.8 },
          puts: [
            [-1.7, BACK, 0, (k) => h.toys(k, n)],
            [1.3, BACK, 0, (k) => h.toys(k, n + 7)],
            [0, -0.6, 0, (k) => g.workbench(k, 2.6, g.cog, n)],
            [-2.7, 1.4, 0.4, (k) => h.beetle(k, n, 1.3)],
            [2.6, 1.2, -0.4, (k) => h.walker(k, 2, n, 0.8)],
            [0, 2.2, 0, (k) => g.toybox(k, n)],
            [0, 1.9, 0, (k) => g.rug(k, 3.6, 2)],
          ],
          posts: [
            [0.4, -1.8, 0],
            [-1, -1.8, 0],
            [2.6, -0.4, 0],
            [-2.2, -0.4, 1.4],
          ],
          seats: [
            [-1.3, 2.6, 1.6],
            [1.4, 2.7, -1.6],
            [0.4, 1.2, TURN],
            [3.6, 2.6, -2.2],
          ],
        }),
      },
      {
        name: "boot maker",
        when: /\b(boot|shoe|leather|belt|glove|saddle)/i,
        only: true,
        make: ({ seed: n }) => ({
          ...{ w: 9.6, d: 7.8 },
          puts: [
            [1.2, -0.8, 0, (k) => g.counter(k, 2.8, g.boot)],
            [1.2, BACK, 0, (k) => h.highshelf(k, 3, g.boot, n)],
            [-2.4, -0.4, IN, (k) => g.workbench(k, 2, g.boot, n)],
            [-2.9, 2, 0.3, (k) => g.armchair(k)],
            [-1.7, 2.1, 0, (k) => g.stool(k)],
            [2.8, 1.8, 0, (k) => h.tiers(k, 1.8, g.boot, n)],
          ],
          posts: [
            [1.2, -1.8, 0],
            [-1.3, -0.4, -IN],
            [2.2, -1.8, 0],
            [2.8, 0.9, 0],
          ],
          seats: [
            [0.8, 0.5, TURN],
            [-0.7, 2.2, -IN],
            [2.8, 3.1, TURN],
            [0.6, 2.4, 2.8],
          ],
        }),
      },
    ],
  },
  cloth: {
    along: ({ seed: n }) => [
      (k) => h.bolts(k, 1.7, n),
      (k) => h.coat(k, n),
      (k) => g.loom(k),
      (k) => h.coat(k, n + 1),
      (k) => g.chest(k),
      (k) => g.line(k, 2, n),
      (k) => h.vat(k, n + 6, 0.5),
      (k) => h.bolts(k, 1.3, n + 5),
      (k) => g.locker(k),
      (k) => h.laundry(k, n),
      (k) => h.tap(k),
      (k) => g.lamp(k),
    ],
    ways: [
      {
        name: "silk spinner",
        when: /\b(silk|web|threads?|net|rope|lace|trimmings)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 7.8 },
          puts: [
            [0, -1.1, 0, (k) => h.spinner(k, n)],
            [-3.1, -0.9, 0.3, (k) => h.spinner(k, n + 1)],
            [2.8, -0.4, -0.3, (k) => g.loom(k)],
            [-1.4, 1.8, 0, (k) => g.table(k, 2.4, 1)],
            [2.4, 2, 0, (k) => g.chest(k)],
          ],
          posts: [
            [0.4, 0.2, TURN],
            [-2.6, 0.4, -2.8],
            [2.6, 0.7, TURN],
            [-1.4, 2.8, TURN],
          ],
          seats: [
            [0.8, 1.8, TURN],
            [1.2, 3, 2],
            [-3.4, 2.3, IN],
            [3.8, 2, -2],
          ],
        }),
      },
      {
        name: "dye vats",
        when: /\b(dye|colou?r|paint)/i,
        only: true,
        make: ({ seed: n }) => ({
          ...{ w: 10.2, d: 8, floor: "slabs" },
          puts: [
            [-2.6, -1, 0, (k) => h.vat(k, n, 0.72)],
            [-0.6, -1, 0, (k) => h.vat(k, n + 1, 0.72)],
            [1.4, -1, 0, (k) => h.vat(k, n + 2, 0.72)],
            [3.4, -1, 0, (k) => h.vat(k, n + 3, 0.72)],
            [-1.6, BACK, 0, (k) => g.line(k, 3, n)],
            [2.2, BACK, 0, (k) => g.line(k, 3, n + 5)],
            [-2.2, 1.9, 0, (k) => h.laundry(k, n)],
            [1.8, 2, 0, (k) => g.table(k, 2.2, 1)],
          ],
          posts: [
            [-1.6, 0.3, TURN],
            [0.4, 0.3, TURN],
            [2.4, 0.3, TURN],
            [-2.2, 0.8, 0],
          ],
          seats: [
            [0, 2, IN],
            [1.8, 3.2, TURN],
            [-0.6, 3.2, 2.6],
            [3.7, 1.8, -IN],
          ],
        }),
      },
      {
        name: "tailor",
        when: /\b(tailor|coat|hat|dress|shirt|cap maker|cloak|clothes|trouser)/i,
        make: ({ seed: n }) => ({
          ...{ w: 9.8, d: 7.8 },
          puts: [
            [0, 0.6, 0, (k) => g.table(k, 2.8, 1.3)],
            [-3, -0.3, 0.6, (k) => h.coat(k, n)],
            [-3.4, 1.3, 0.8, (k) => h.coat(k, n + 1)],
            [3, -0.3, -0.6, (k) => h.coat(k, n + 2)],
            [-1.4, BACK, 0, (k) => h.bolts(k, 2.2, n)],
            [1.5, BACK, 0, (k) => h.bolts(k, 2.2, n + 5)],
            [0, 0.8, 0, (k) => g.rug(k, 5, 2.8)],
            [3.2, 1.9, -0.8, (k) => g.armchair(k)],
          ],
          posts: [
            [0, -0.6, 0],
            [-1.2, -1.6, TURN],
            [1.4, -1.6, TURN],
            [-1.9, 0.6, IN],
          ],
          seats: [
            [0.4, 1.9, TURN],
            [-1.2, 2.4, 2.6],
            [2, 1.8, IN],
            [0.6, 3, TURN],
          ],
        }),
      },
      {
        name: "loom room",
        when: /\b(weav|loom|tent|upholster|padding)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.2, d: 7.8 },
          puts: [
            [-2.7, -0.7, 0, (k) => g.loom(k)],
            [0, -0.7, 0, (k) => g.loom(k, "#c98b3a")],
            [2.7, -0.7, 0, (k) => g.loom(k)],
            [0, 1.4, 0, (k) => h.gutter(k, 6)],
            [-2.4, BACK, 0, (k) => h.bolts(k, 2.4, n)],
            [1.6, 2.6, 0, (k) => g.bench(k, 2.2)],
          ],
          posts: [
            [-2.7, 0.5, TURN],
            [0, 0.5, TURN],
            [2.7, 0.5, TURN],
            [-1.3, -1.4, 0],
          ],
          seats: [
            [-1.6, 2.4, TURN],
            [0, 3, 2],
            [-3.4, 2.6, 2.4],
            [3.8, 2, -2.2],
          ],
        }),
      },
    ],
  },
  farm: {
    along: ({ seed: n }) => [
      (k) => g.bedOfCaps(k, 1.8, 0.65, n, true),
      (k) => h.bins(k, 1.6, n, g.cap),
      (k) => g.potted(k, 1.4, n),
      (k) => g.line(k, 2, n, "caps"),
      (k) => g.barrel(k),
      (k) => h.caplog(k, 1.6, n),
      (k) => g.sack(k),
      (k) => g.shelves(k, 1.6, 1.8, g.cap, n),
      (k) => g.potted(k, 1, n + 3),
      (k) => h.tap(k),
      (k) => g.crates(k, n, 3, g.cap),
    ],
    ways: [
      {
        name: "moss and tanks",
        when: /\b(moss|shrimp|fish|lichen|fern|cress|dripstone|nettle|greens|herb|mould)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.2, d: 8, floor: "slabs" },
          puts: [
            [-2.5, -0.8, 0, (k) => h.mossframe(k, 2, n)],
            [0.1, -0.8, 0, (k) => h.mossframe(k, 2, n + 3)],
            [2.9, -1, 0, (k) => h.tank(k)],
            [2.9, 1.1, 0, (k) => h.tank(k)],
            [-2, 1.4, 0, (k) => h.gutter(k, 3)],
            [-3.1, 2.6, 0, (k) => g.potted(k, 1.1, n)],
            [0.7, 2, 0, (k) => h.bins(k, 1.6, n, g.cap)],
          ],
          posts: [
            [-2.5, 0.4, TURN],
            [0.1, 0.4, TURN],
            [2.9, 0.1, 0],
            [1.4, -1.8, 0],
          ],
          seats: [
            [-0.8, 2.4, TURN],
            [0.7, 3.2, TURN],
            [2.6, 2.6, TURN],
            [-1.8, 2.8, 2.6],
          ],
        }),
      },
      {
        name: "cap beds",
        make: ({ seed: n }) => ({
          ...{ w: 10.2, d: 8, floor: "slabs" },
          puts: [
            [-1.6, -1.5, 0, (k) => g.bedOfCaps(k, 3.4, 0.8, n, true)],
            [-1.6, 0.2, 0, (k) => g.bedOfCaps(k, 3.4, 0.8, n + 4)],
            [-1.6, 1.9, 0, (k) => g.bedOfCaps(k, 3.4, 0.8, n + 8, true)],
            [2.6, -0.4, 0, (k) => g.counter(k, 2.4, g.cap)],
            [3, 1.9, 0, (k) => h.tiers(k, 1.8, g.cap, n)],
          ],
          posts: [
            [2.6, -1.4, 0],
            [-1.6, -0.6, TURN],
            [-1.6, 1.1, 0],
            [-4, 0.2, IN],
          ],
          seats: [
            [2.6, 0.7, TURN],
            [0.9, 1, 2.2],
            [3, 3.2, TURN],
            [-1.4, 3, TURN],
          ],
        }),
      },
      {
        name: "beetle pens",
        when: /\b(beetle|snail|pen|eggs?\b|cattle|butcher|bat|goat|cricket|grub|woodworm)/i,
        only: true,
        make: ({ seed: n }) => ({
          ...{ w: 10.2, d: 8 },
          puts: [
            [-2.3, -0.9, 0, (k) => h.pen(k, 3.2, 1.9, n)],
            [2, -0.9, 0, (k) => h.pen(k, 2.6, 1.9, n + 5)],
            [3, 1.9, -0.5, (k) => h.beetle(k, n, 1.7)],
            [-2.4, 2, 0, (k) => h.bins(k, 2, n)],
          ],
          posts: [
            [-0.1, -0.6, IN],
            [-2.2, 0.7, TURN],
            [2, 0.7, TURN],
            [1.6, 2.2, IN],
          ],
          seats: [
            [0.3, 1.7, TURN],
            [-0.6, 2.8, -2],
            [-4.2, 1.2, 2],
            [1.4, 3.3, 2.2],
          ],
        }),
      },
      {
        name: "giant mushroom",
        when: /\b(giant|truffle|tower|private|fungus|helmet)/i,
        make: ({ seed: n }) => ({
          ...{ w: 9.8, d: 8, floor: "slabs" },
          puts: [
            [0, -0.9, 0, (k) => h.bigcap(k, 2.7, n)],
            [-3, 0.4, 0, (k) => h.bigcap(k, 1.7, n + 2, true)],
            [3, -1.6, 0, (k) => h.bigcap(k, 2, n + 3, true)],
            [2.6, 1.2, -0.2, (k) => h.caplog(k, 2.2, n)],
            [-1.4, 2.3, 0.1, (k) => h.caplog(k, 2, n + 3)],
          ],
          posts: [
            [0, 0.9, TURN],
            [-1.8, -1.6, 1.4],
            [2.6, 0.3, 0],
            [-1.6, 1.2, 0],
          ],
          seats: [
            [0.7, 2.2, 2.8],
            [2.6, 2.4, TURN],
            [-3.4, 2.6, 2],
            [0.6, 3.3, TURN],
          ],
        }),
      },
    ],
  },
  cook: {
    along: ({ seed: n }, ware) => [
      (k) => g.stove(k, 1.7),
      (k) => g.shelves(k, 1.8, 2, ware, n),
      (k) => g.barrel(k),
      (k) => h.bins(k, 1.5, n, g.cap),
      (k) => g.line(k, 1.9, n, "meat"),
      (k) => g.basin(k),
      (k) => g.sack(k),
      (k) => g.shelves(k, 1.4, 1.7, g.jar, n),
      (k) => h.tap(k),
      (k) => g.crates(k, n, 3, g.cap),
      (k) => g.barrel(k),
      (k) => g.potted(k, 1, n),
    ],
    ways: [
      {
        name: "long pit",
        when: /\b(roast|spit|grill|beetle|meat|ribs?\b|sausage|smoke|butcher)/i,
        make: ({ seed: n }) => ({
          ...{ w: 11, d: 8.4 },
          puts: [
            [0, -0.8, 0, (k) => h.longpit(k, 4.4, n)],
            ...[-1.7, 0, 1.7].map((x): Put => [x, 0.75, 0, (k) => g.stool(k)]),
            [-3, 2.4, 0, (k) => h.feast(k, 2.4, n)],
            [2.6, 2.4, 0, (k) => h.feast(k, 2.4, n + 2)],
            [-3.2, BACK, 0, (k) => g.counter(k, 2.4, g.loaf)],
          ],
          posts: [
            [0, -2.2, 0],
            [1.7, -2.2, 0.2],
            [-3.2, -2.1, TURN],
            [3.3, -0.8, -IN],
          ],
          seats: [
            [-0.8, 1.2, TURN],
            [0.9, 1.2, TURN],
            [-3, 3.6, TURN],
            [2.6, 3.6, TURN],
            [-3, 1.3, 0],
            [2.8, 1.3, 0],
          ],
          hang: [
            [0, -2.7, 0, (k) => h.hams(k, 3, n)],
            [-3, 2.4, 0, (k) => g.hanging(k, 3.1, 0.36)],
            [2.6, 2.4, 0, (k) => g.hanging(k, 3.1, 0.36)],
          ],
        }),
      },
      {
        name: "pie ovens",
        when: /\b(pies?\b|bak(e|er)|bread|bun|cake|pastr|biscuit|toast|dumpling)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 8 },
          puts: [
            [-2, BACK, 0, (k) => h.oven(k)],
            [0.6, BACK, 0, (k) => h.oven(k)],
            [-0.6, -0.1, 0, (k) => g.table(k, 2.6, 1, 0.84, "#d8c7a2")],
            [2.9, 0.9, 0, (k) => h.tiers(k, 2.4, h.pie, n)],
            [-3, 2.2, 0, (k) => g.round(k, 0.55)],
            [-2, 2.3, 0, (k) => g.stool(k)],
          ],
          posts: [
            [2.8, -0.2, 0],
            [-2, -1.2, TURN],
            [0.6, -1.2, TURN],
            [-0.6, 0.9, TURN],
          ],
          seats: [
            [2.6, 2.3, TURN],
            [3.6, 2.4, TURN],
            [-0.9, 2.5, -IN],
            [1, 2.4, 2.2],
          ],
        }),
      },
      {
        name: "soup kettles",
        when: /\b(soup|stew|broth|kettle|gruel|cocoa)/i,
        make: () => ({
          ...{ w: 10.4, d: 8 },
          puts: [
            [-2.3, -1.2, 0, (k) => h.kettle(k, 0.85, "#8ac943")],
            [0.2, -1.2, 0, (k) => h.kettle(k, 0.85, "#c8623a")],
            [2.7, -1.2, 0, (k) => h.kettle(k, 0.85, "#9a7ad0")],
            ...[-3, 0, 3].flatMap((x, i): Put[] => [
              [x, 1.8, 0, (k) => g.round(k, 0.55)],
              [x + 0.95, 1.9 + (i % 2) * 0.3, 0, (k) => g.stool(k)],
            ]),
          ],
          posts: [
            [-1, -1.3, -1.2],
            [1.4, -1.3, 1.2],
            [-2.2, -2.5, 0],
            [3.9, -1.2, -IN],
          ],
          seats: [
            [-1.5, 2.3, -IN],
            [1.5, 2.4, -IN],
            [-3.1, 2.9, TURN],
            [0, 2.9, TURN],
            [3, 2.9, TURN],
          ],
        }),
      },
      {
        name: "hatch and stools",
        when: /\b(counter|bar|stall|cart|fryer|noodle|sandwich)/i,
        make: ({ seed: n }, ware) => ({
          ...{ w: 10, d: 7.8 },
          puts: [
            [0.4, -0.5, 0, (k) => g.counter(k, 4.2, ware)],
            ...[-1.2, 0, 1.2, 2.3].map(
              (x): Put => [x, 0.45, 0, (k) => g.stool(k)],
            ),
            [0, BACK, 0, (k) => h.cooker(k, n)],
            [2.6, BACK, 0, (k) => g.stove(k, 2)],
            [-3.4, 2, 0, (k) => g.round(k, 0.6)],
            [-2.4, 2.2, 0, (k) => g.stool(k)],
          ],
          posts: [
            [0.4, -1.6, 0],
            [2.3, -1.6, 0.3],
            [-1, -1.6, -0.3],
            [3.5, -1.2, TURN],
          ],
          seats: [
            [-0.6, 1.1, TURN],
            [0.6, 1.1, TURN],
            [1.8, 1.2, TURN],
            [-3.4, 3, TURN],
            [-1.4, 2.4, -IN],
          ],
        }),
      },
    ],
  },
  brew: {
    along: ({ seed: n }) => [
      (k) => h.kegs(k, 2, n),
      (k) => g.barrel(k),
      (k) => g.shelves(k, 1.8, 2.1, g.bottle, n),
      (k) => g.sack(k),
      (k) => g.still(k),
      (k) => g.barrel(k),
      (k) => h.tap(k),
      (k) => g.crates(k, n, 3, g.bottle),
      (k) => g.cask(k, 0.5),
      (k) => h.valves(k, 1.3, n),
      (k) => g.lamp(k),
      (k) => g.drums(k, n),
    ],
    ways: [
      {
        name: "brewing tuns",
        when: /\b(brewer|brewery|beer|ale)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8, floor: "slabs" },
          puts: [
            [-2.6, -1.4, 0, (k) => h.tun(k, 0.85, 2)],
            [0, -1.4, 0, (k) => h.tun(k, 0.85, 2)],
            [2.8, -0.9, 0, (k) => g.counter(k, 2.4, g.bottle)],
            [-1.6, 1.8, 0, (k) => h.feast(k, 2.4, n)],
            [2.6, 2, 0, (k) => g.round(k, 0.6)],
            [3.6, 2.2, 0, (k) => g.stool(k)],
          ],
          posts: [
            [2.8, -1.9, 0],
            [-2.6, 0.2, TURN],
            [0, 0.2, TURN],
            [-1.3, -2.3, 0],
          ],
          seats: [
            [2.8, 0.2, TURN],
            [-1.8, 3, TURN],
            [-0.6, 3, TURN],
            [2.5, 3, TURN],
            [1.3, 1.6, IN],
          ],
        }),
      },
      {
        name: "tavern",
        when: /\b(tavern|inn|bar|tap ?room|pub)/i,
        make: ({ seed: n }) => ({
          ...{ w: 11, d: 8.4 },
          puts: [
            [1.6, BACK, 0, (k) => h.kegs(k, 4, n)],
            [1.6, -1, 0, (k) => g.counter(k, 3.8, g.bottle)],
            ...[0.4, 1.6, 2.8].map((x): Put => [x, -0.1, 0, (k) => g.stool(k)]),
            [-3.4, -0.4, 0, (k) => g.round(k, 0.75)],
            [-2.2, 2.2, 0, (k) => h.feast(k, 2.6, n)],
            [2.6, 2.3, 0, (k) => g.round(k, 0.75)],
            [3.8, 2.5, 0, (k) => g.stool(k)],
          ],
          posts: [
            [1.6, -1.9, 0],
            [3, -1.9, 0],
            [0.2, -1.9, 0.3],
            [-3.2, -1.7, 0],
          ],
          seats: [
            [1, 0.7, TURN],
            [2.3, 0.7, TURN],
            [-2.2, 3.4, TURN],
            [-3.4, 0.8, TURN],
            [1.4, 2.4, IN],
            [-0.9, 1, 0],
          ],
        }),
      },
      {
        name: "stills",
        when: /\b(gin|spirit|still|distil|brandy|moonshine)/i,
        make: () => ({
          ...{ w: 10, d: 7.8, floor: "slabs" },
          puts: [
            [-2.6, -0.8, 0, (k) => g.still(k)],
            [0, -0.8, 0, (k) => k.at(0, 0, 0, 0, () => g.still(k), 1.25)],
            [2.8, -0.8, 0, (k) => g.still(k)],
            [0, 1.6, 0, (k) => g.counter(k, 3.4, g.bottle)],
            [-3.4, BACK, 0, (k) => g.boiler(k, 0.6, 1.8)],
          ],
          posts: [
            [0.2, 0.7, 0],
            [-1.3, 0.2, TURN],
            [1.5, 0.2, TURN],
            [1.4, -2.2, 0],
          ],
          seats: [
            [-1, 2.7, TURN],
            [0.6, 2.7, TURN],
            [2.7, 2.2, -2],
            [-3, 2, 2],
          ],
        }),
      },
    ],
  },
  store: {
    along: ({ seed: n }, ware) => [
      (k) => h.highshelf(k, 2, ware, n),
      (k) => g.crates(k, n, 3, ware),
      (k) => g.barrel(k),
      (k) => h.bins(k, 1.6, n, ware),
      (k) => g.sack(k),
      (k) => g.shelves(k, 1.7, 2, g.jar, n),
      (k) => g.chest(k),
      (k) => h.urn(k, 1, n),
      (k) => h.luggage(k, n),
      (k) => g.barrel(k),
      (k) => g.sack(k),
      (k) => g.lamp(k),
    ],
    ways: [
      {
        name: "bins",
        when: /\b(root|turnip|grain|gravel|pickled|general)/i,
        make: ({ seed: n }, ware) => ({
          ...{ w: 10.2, d: 7.8 },
          puts: [
            [-1.6, 0.8, 0, (k) => h.bins(k, 3, n, ware)],
            [2.6, 1.4, 0, (k) => h.bins(k, 2.2, n + 5)],
            [1.4, -1, 0, (k) => g.counter(k, 2.8, ware)],
            [1.4, BACK, 0, (k) => h.highshelf(k, 3, ware, n)],
          ],
          posts: [
            [1.4, -1.9, 0],
            [-1.6, -0.4, 0],
            [2.6, -1.9, 0],
            [-3.7, 0.6, IN],
          ],
          seats: [
            [1.2, 0.2, TURN],
            [-1.6, 2.2, TURN],
            [2.6, 2.8, TURN],
            [0.5, 2.6, 2.4],
          ],
        }),
      },
      {
        name: "high shelves",
        when: /\b(storage|storehouse|dry goods|barrel|bucket|granary)/i,
        make: ({ seed: n }, ware) => ({
          ...{ w: 10, d: 8 },
          puts: [
            [-2.2, BACK, 0, (k) => h.highshelf(k, 3, ware, n)],
            [1.4, BACK, 0, (k) => h.highshelf(k, 3, g.jar, n + 2)],
            [LEFT, 0.4, IN, (k) => h.highshelf(k, 2.4, ware, n + 3)],
            [1.4, 0.2, 0, (k) => g.counter(k, 3.2, ware)],
            [-1.8, 1.8, 0.2, (k) => h.luggage(k, n)],
          ],
          posts: [
            [1.4, -0.9, 0],
            [-1.6, -1.4, TURN],
            [2.8, -0.9, 0],
            [-2.6, 0.3, -IN],
          ],
          seats: [
            [1, 1.4, TURN],
            [2.4, 1.5, TURN],
            [0.2, 2.8, TURN],
            [3.6, 2.6, -2.2],
          ],
        }),
      },
      {
        name: "junk heap",
        when: /\b(junk|scrap|second|odd|found|pawn|bits)/i,
        folk: ["goblin", "orc"],
        make: ({ seed: n }) => ({
          ...{ w: 9.8, d: 8 },
          puts: [
            [-0.6, -0.6, 0.3, (k) => h.net(k, n)],
            [-2.3, -0.8, 0, (k) => h.walker(k, 1, n, 0.9)],
            [-0.8, 1.1, 0.2, (k) => h.luggage(k, n)],
            [1.2, -0.3, 0.2, (k) => g.gearwork(k, 0.7, n)],
            [-2.6, 1, 0, (k) => g.trophy(k, n)],
            [3, 1.4, -IN, (k) => g.counter(k, 2.4, g.cog)],
          ],
          posts: [
            [4, 1.6, -IN],
            [0, -2.2, 0],
            [-3.6, -0.2, IN],
            [2.6, -1.4, -0.6],
          ],
          seats: [
            [1.6, 1.4, IN],
            [1, 2.6, 2.4],
            [-1.6, 2.6, TURN],
            [-3.4, 2.4, 2],
          ],
        }),
      },
      {
        name: "stepped market",
        when: /\b(market|grocer|provision|trad(e|ing)|cheese|ham|ice)/i,
        make: ({ seed: n }, ware) => ({
          ...{ w: 10.4, d: 8 },
          puts: [
            [-2.6, 0.6, 0, (k) => h.tiers(k, 2.2, ware, n)],
            [0.4, 0.6, 0, (k) => h.tiers(k, 2.2, g.cap, n + 2)],
            [3.4, 0.6, 0, (k) => h.tiers(k, 2, g.loaf, n + 4)],
            [0.4, BACK, 0, (k) => h.bigscale(k, n)],
            [0.4, 2.6, 0, (k) => g.rug(k, 5, 1.2)],
          ],
          posts: [
            [-2.6, -0.6, 0],
            [0.4, -0.6, 0],
            [3.4, -0.6, 0],
            [-1.2, -1.8, 0.4],
          ],
          seats: [
            [-2.6, 1.9, TURN],
            [0.4, 1.9, TURN],
            [3.2, 1.9, TURN],
            [-1, 3.1, 2.4],
          ],
        }),
      },
    ],
  },
  bed: {
    along: ({ seed: n }) => [
      (k) => h.luggage(k, n),
      (k) => g.locker(k),
      (k) => g.basin(k),
      (k) => h.keys(k, 1.2, n),
      (k) => g.chest(k),
      (k) => g.lamp(k),
      (k) => g.shelves(k, 1.4, 1.7, g.boot, n),
      (k) => g.barrel(k),
      (k) => h.luggage(k, n + 4),
      (k) => g.potted(k, 1.1, n),
      (k) => g.stove(k, 1.4),
    ],
    ways: [
      {
        name: "sleeping holes",
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8 },
          puts: [
            [-1.2, BACK, 0, (k) => h.niches(k, 3, n)],
            [3.4, -0.2, -IN, (k) => g.counter(k, 2, g.scroll)],
            [-2, 0.9, 0, (k) => g.hearth(k, 0.7)],
            [-3.7, 1, 1.4, (k) => g.armchair(k)],
            [-0.2, 1.2, -1.4, (k) => g.armchair(k)],
            [2.2, 2.6, 0.1, (k) => h.luggage(k, n)],
          ],
          posts: [
            [4.4, -0.2, -IN],
            [1.8, -1, TURN],
            [-2, -0.5, 0],
            [2.2, 1.2, IN],
          ],
          seats: [
            [2.2, 0, IN],
            [-2, 2.4, TURN],
            [0.8, 2.2, -2],
            [-3.6, 2.4, 2],
          ],
        }),
      },
      {
        name: "hammocks",
        when: /\b(hammock|cheap|miner|sailor)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8 },
          puts: [
            ...[-3.6, -2, -0.4, 1.2].map(
              (x): Put => [x, -0.9, 0, (k) => g.hammock(k)],
            ),
            [3.8, -1.2, -IN, (k) => g.desk(k, n)],
            [3.6, BACK, 0, (k) => h.keys(k, 1.5, n)],
            [-1.6, 2.3, 0, (k) => h.feast(k, 2.4, n)],
            [2.6, 1.9, 0, (k) => h.lizard(k, n)],
          ],
          posts: [
            [2.6, -1.4, IN],
            [2.6, 0, 0],
            [0.4, 1.1, TURN],
            [-2.8, 1.1, TURN],
          ],
          seats: [
            [-1.6, 3.4, TURN],
            [0.6, 2.4, -IN],
            [2.4, 3, TURN],
            [-3.8, 2.4, IN],
          ],
        }),
      },
      {
        name: "box beds",
        when: /\b(inn|hotel|guest|rest)/i,
        folk: ["gnome", "goblin", "orc"],
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8 },
          puts: [
            [-3, BACK, 0, (k) => h.boxbed(k, n)],
            [-0.5, BACK, 0, (k) => h.boxbed(k, n + 1)],
            [2, BACK, 0, (k) => h.boxbed(k, n + 2)],
            [-2.2, 1, 0, (k) => g.counter(k, 2.4, g.scroll)],
            [2, 0.9, 0, (k) => g.round(k, 0.6)],
            [3.2, 0.9, -1.2, (k) => g.armchair(k)],
            [0.9, 1.3, 1.2, (k) => g.chair(k)],
          ],
          posts: [
            [-2.2, 0, 0],
            [-3.2, 0, 0.2],
            [0.6, -1.2, TURN],
            [2.4, -1.2, TURN],
          ],
          seats: [
            [-2.2, 2.2, TURN],
            [2, 2.1, TURN],
            [-0.4, 2.6, -2.4],
            [3.4, 2.6, -2.4],
          ],
        }),
      },
      {
        name: "stone beds",
        folk: ["troll", "orc"],
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8, floor: "hides" },
          puts: [
            [-3.2, BACK, 0, (k) => h.stonebed(k, n)],
            [0, BACK, 0, (k) => h.stonebed(k, n + 1)],
            [3.2, BACK, 0, (k) => h.stonebed(k, n + 2)],
            [-0.4, 1, 0, (k) => g.hearth(k, 0.85)],
            [-2.6, 1.2, 0, (k) => g.stool(k)],
            [1.8, 1.2, 0, (k) => g.stool(k)],
            [3.8, 1.2, -IN, (k) => g.counter(k, 1.8, g.scroll)],
          ],
          posts: [
            [2.8, 0.6, 0.8],
            [-1.6, -0.8, 0],
            [1.6, -0.8, 0],
            [-3.2, -0.8, TURN],
          ],
          seats: [
            [-1.9, 1.8, 1.4],
            [1.1, 2, -1.4],
            [-0.4, 2.8, TURN],
            [2.8, 2.6, IN],
          ],
        }),
      },
    ],
  },
  heal: {
    along: ({ seed: n }) => [
      (k) => g.shelves(k, 1.8, 2.1, g.bottle, n),
      (k) => h.bones(k),
      (k) => h.drip(k, n),
      (k) => g.basin(k),
      (k) => g.locker(k),
      (k) => h.tank(k, 1.3, n),
      (k) => g.potted(k, 1.2, n),
      (k) => g.desk(k, n),
      (k) => g.shelves(k, 1.4, 1.7, g.jar, n),
      (k) => g.barrel(k),
      (k) => g.lamp(k),
      (k) => h.drip(k, n + 3),
    ],
    ways: [
      {
        name: "ward",
        when: /\b(ward|hospital|rest|clinic)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8, floor: "slabs" },
          puts: [
            [-3.4, 0, 0, (k) => g.bed(k, "#8fc7c0")],
            [-2.5, -0.9, 0, (k) => h.drip(k, n)],
            [-1.2, 0, 0, (k) => g.bed(k, "#c9a0b0")],
            [-0.3, -0.9, 0, (k) => h.drip(k, n + 1)],
            [1, 0, 0, (k) => g.bed(k, "#8fc7c0")],
            [3.3, -0.4, -0.4, (k) => g.desk(k, n)],
            [3.4, 2, 0, (k) => h.tank(k, 1.4, n)],
          ],
          posts: [
            [3.2, -1.6, 0],
            [-2.3, 0.6, -IN],
            [0, 0.6, -IN],
            [2.1, 0.7, -IN],
          ],
          seats: [
            [-1.3, 1.9, TURN],
            [1.1, 1.9, TURN],
            [-3.3, 1.9, TURN],
            [2.3, 2.9, 2.2],
          ],
        }),
      },
      {
        name: "mending chair",
        when: /\b(tooth|dent|surg|bone|saw|barber|splint|toe)/i,
        make: ({ seed: n }) => ({
          ...{ w: 9.4, d: 7.6, floor: "slabs" },
          puts: [
            [0, -0.6, 0, (k) => h.strapchair(k)],
            [0, -0.4, 0, (k) => g.rug(k, 3.2, 2.2, "#8fb8b0")],
            [-2.6, -0.7, 0.4, (k) => h.bones(k)],
            [2.6, -0.6, -IN, (k) => g.workbench(k, 1.8, g.bottle, n)],
            [0, BACK, 0, (k) => g.shelves(k, 2.6, 2.2, g.bottle, n)],
            [-2, 2.4, 0, (k) => g.bench(k, 2.4)],
          ],
          posts: [
            [1.2, -0.4, -1.2],
            [-1.2, -0.3, 1.2],
            [0.4, -1.8, 0],
            [1.5, 0.8, -2.4],
          ],
          seats: [
            [-2.4, 1.4, 0.4],
            [-0.9, 1.6, TURN],
            [0.9, 2.4, TURN],
            [2.8, 2.2, -2.2],
          ],
        }),
      },
      {
        name: "tonic kitchen",
        when: /\b(potion|tonic|remed|herb|physic|salve|apothec|medic)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 7.8 },
          puts: [
            [-2.2, -0.8, 0, (k) => h.kettle(k, 0.8, "#7ae0a0")],
            [1.6, -0.6, 0, (k) => g.counter(k, 3, g.bottle)],
            [1.6, BACK, 0, (k) => h.highshelf(k, 3.2, g.bottle, n)],
            [-3, 1.7, 0, (k) => g.bedOfCaps(k, 1.8, 0.7, n, true)],
            [2.6, 2, 0, (k) => h.tank(k, 1.6, n)],
          ],
          posts: [
            [1.6, -1.6, 0],
            [-0.9, -0.9, -IN],
            [2.7, -1.6, 0],
            [-2.4, 0.6, TURN],
          ],
          seats: [
            [1.2, 0.6, TURN],
            [2.4, 0.7, TURN],
            [0.2, 2.4, 2.6],
            [-1.4, 2.6, -2],
          ],
        }),
      },
    ],
  },
  bath: {
    along: ({ seed: n }) => [
      (k) => h.main(k, 2.4),
      (k) => g.line(k, 2, n),
      (k) => g.locker(k),
      (k) => g.basin(k),
      (k) => g.shelves(k, 1.5, 1.8, g.bottle, n),
      (k) => g.bench(k, 1.7),
      (k) => h.valves(k, 1.4, n),
      (k) => g.potted(k, 1.3, n),
      (k) => h.laundry(k, n),
      (k) => g.boiler(k, 0.55, 1.7),
      (k) => g.basin(k),
    ],
    ways: [
      {
        name: "big pool",
        when: /\b(bath house|pool)/i,
        make: ({ seed: n }) => ({
          ...{ w: 11, d: 8.4, floor: "slabs" },
          puts: [
            [-0.6, -0.6, 0, (k) => h.pool(k, 5, 3, water(n))],
            [4.1, -1.2, -IN, (k) => g.counter(k, 1.8, g.bottle)],
            [-2, BACK, 0, (k) => h.main(k, 3.6)],
            [-2.8, 2.9, 0, (k) => g.bench(k, 2.2)],
            [3.2, 2.4, 0, (k) => h.potbath(k, 0.6)],
          ],
          posts: [
            [5, -1, -IN],
            [2.9, 0, -IN],
            [2.9, -2.2, -1.2],
            [1.4, 2, TURN],
          ],
          seats: [
            [-0.8, 1.7, TURN],
            [-4, 1.6, 1.8],
            [0.4, 3.1, TURN],
            [-4, -0.4, IN],
            [-1.8, -0.4, 0.8, -0.18],
            [0.4, -0.9, -0.6, -0.18],
            [-0.4, 0.2, TURN, -0.18],
          ],
        }),
      },
      {
        name: "pot baths",
        when: /\b(pot|tub|soak|mud)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8, floor: "slabs" },
          puts: [
            [-2.6, -0.9, 0, (k) => h.potbath(k, 0.95, water(n))],
            [0.3, -0.9, 0, (k) => h.potbath(k, 0.95, water(n + 1))],
            [3.2, -0.9, 0, (k) => h.potbath(k, 0.95, "#8a5f40")],
            [0, BACK, 0, (k) => g.pipes(k, 4, 2.6, n)],
            [-1.4, 2.5, 0, (k) => g.bench(k, 2.2)],
            [2.6, 2.4, 0, (k) => g.line(k, 1.8, n)],
          ],
          posts: [
            [-1.2, -0.8, -1.4],
            [1.8, -0.8, -1.4],
            [-1.2, 0.9, TURN],
            [4.6, -0.8, -IN],
          ],
          seats: [
            [0.4, 1.5, TURN],
            [-3.2, 1.7, 2.6],
            [-1.4, 3.3, TURN],
            [1.4, 2.8, 2.4],
            [-2.6, -0.9, 0.2, 0.3],
            [0.3, -0.9, -0.2, 0.3],
          ],
        }),
      },
      {
        name: "hot and hotter",
        when: /\b(heated|steam|steps|parlour)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.6, d: 8.2, floor: "slabs" },
          puts: [
            [-2.6, -0.6, 0, (k) => h.pool(k, 2.9, 2.4, water(n))],
            [1.8, -0.6, 0, (k) => h.pool(k, 2.9, 2.4, water(n + 2))],
            [-0.4, BACK, 0, (k) => g.boiler(k, 0.7, 2)],
            [-0.4, 1.7, 0, (k) => h.gutter(k, 6)],
            [3.4, 2.7, 0, (k) => g.stool(k)],
            [-3.4, 2.7, 0, (k) => g.bench(k, 1.8)],
          ],
          posts: [
            [-0.4, -1, 0],
            [-0.4, 0.4, 0],
            [4.2, -0.4, -IN],
            [0.9, 2.6, TURN],
          ],
          seats: [
            [-2.4, 1.7, TURN],
            [2, 1.4, TURN],
            [-0.8, 2.9, TURN],
            [2.4, 2.9, TURN],
            [-2.8, -0.4, 0.4, -0.18],
            [2, -0.4, -0.4, -0.18],
          ],
        }),
      },
      {
        name: "wash house",
        when: /\b(laundr|wash(ing)? house|scrub)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8, floor: "slabs" },
          puts: [
            [-2.6, -1, 0, (k) => h.vat(k, n, 0.75)],
            [-0.4, -1, 0, (k) => g.tub(k, 0.8)],
            [1.8, -1, 0, (k) => g.tub(k, 0.8)],
            [-2.4, 1.4, 0, (k) => h.laundry(k, n)],
            [0.6, 1.6, 0, (k) => g.table(k, 2, 0.9)],
            [-1.6, BACK, 0, (k) => g.line(k, 3.2, n)],
            [2.4, BACK, 0, (k) => g.line(k, 3, n + 3)],
          ],
          posts: [
            [-1.5, 0.2, TURN],
            [0.7, 0.4, TURN],
            [2.9, 0, -2],
            [-3.6, 1.2, IN],
          ],
          seats: [
            [0.6, 2.8, TURN],
            [2.6, 1.8, -2.4],
            [-1, 2.7, 2.6],
            [3.4, 3, -2.4],
          ],
        }),
      },
    ],
  },
  pump: {
    along: ({ seed: n }) => [
      (k) => h.valves(k, 2, n),
      (k) => g.boiler(k, 0.6, 1.8),
      (k) => h.main(k, 2.6),
      (k) => g.gearwork(k, 0.75, n),
      (k) => h.pumps(k, 2),
      (k) => g.barrel(k),
      (k) => g.workbench(k, 1.7, g.cog, n),
      (k) => h.valves(k, 1.4, n + 6),
      (k) => g.locker(k),
      (k) => h.tap(k),
      (k) => g.board(k, 1.6, n),
    ],
    ways: [
      {
        name: "great bellows",
        when: /\b(air|bellow|breath|wind|lung|fan)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8, floor: "plates" },
          puts: [
            [-2.4, -0.8, 0, (k) => h.bellows(k, 1.5, n)],
            [0.4, -0.8, 0, (k) => h.bellows(k, 0.8, n)],
            [3.2, -0.8, 0, (k) => h.bellows(k, 1.2, n)],
            [-2.8, 2.2, 0, (k) => g.desk(k, n)],
            [2.4, 2.2, 0, (k) => h.pumps(k, 3)],
          ],
          posts: [
            [-1, 0.6, TURN],
            [1.8, 0.6, TURN],
            [-2.6, 1.2, 0],
            [2.4, 1.2, 0],
          ],
          seats: [
            [0, 1.8, TURN],
            [0, 3.2, TURN],
            [-1.4, 3, 2.4],
            [4, 2.8, -2.2],
          ],
        }),
      },
      {
        name: "beam engine",
        when: /\b(engine|beam|water|steam)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8, floor: "plates" },
          puts: [
            [-0.4, -0.7, 0, (k) => h.beamengine(k, n)],
            [2.8, BACK, 0, (k) => g.boiler(k, 0.85, 2.2)],
            [-3.2, BACK, 0, (k) => g.boiler(k, 0.7, 2)],
            [-0.4, 1.4, 0, (k) => h.gutter(k, 4.4)],
            [3.4, 1.4, -IN, (k) => h.pumps(k, 3)],
          ],
          posts: [
            [-1.6, 0.6, TURN],
            [0.9, 0.6, TURN],
            [2.6, -0.8, TURN],
            [2.2, 1.6, IN],
          ],
          seats: [
            [-0.4, 2.6, TURN],
            [-2.6, 2.4, 2.4],
            [1.2, 3, 2.6],
            [-3.9, 0.8, IN],
          ],
        }),
      },
      {
        name: "pipe crossing",
        when: /\b(lava|well|valve|rope)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 8, floor: "plates" },
          puts: [
            [0, -0.6, 0, (k) => h.main(k, 4)],
            [0, BACK, 0, (k) => h.valves(k, 3.4, n)],
            [-3.2, 1.6, IN, (k) => h.pumps(k, 3)],
            [2.8, 1.9, 0, (k) => g.gearwork(k, 0.5, n)],
            [0, 1.8, 0, (k) => g.table(k, 2, 0.9)],
          ],
          posts: [
            [0.6, -1.9, TURN],
            [-1, -1.9, TURN],
            [-1.9, 1.4, -IN],
            [0.4, 0.7, 0],
          ],
          seats: [
            [0, 2.9, TURN],
            [1.7, 2.8, -2.4],
            [-1.8, 2.8, 2.4],
            [3.2, 0.6, -2],
          ],
        }),
      },
    ],
  },
  port: {
    along: ({ seed: n }) => [
      (k) => h.net(k, n),
      (k) => h.luggage(k, n),
      (k) => h.times(k, 1.6, n),
      (k) => g.crates(k, n, 3),
      (k) => g.pigeonholes(k, 1.6, 1.8, g.scroll, n),
      (k) => g.barrel(k),
      (k) => h.luggage(k, n + 3),
      (k) => g.bench(k, 1.8),
      (k) => g.spyglass(k, 1),
      (k) => g.sack(k),
      (k) => g.lamp(k),
      (k) => h.notices(k, 1.4, n),
    ],
    ways: [
      {
        name: "ticket booth",
        when: /\b(ticket|passenger|station|lift|travel)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.6, d: 8 },
          puts: [
            [-2.6, -1, 0, (k) => h.booth(k, n)],
            [1.6, BACK, 0, (k) => h.times(k, 3, n)],
            [0.4, 1.3, 0, (k) => g.bench(k, 2.2)],
            [3.4, 1.3, 0, (k) => g.bench(k, 1.8)],
            [-3, 2, 0.1, (k) => h.luggage(k, n)],
            [1, -0.8, 0, (k) => g.rug(k, 3.4, 1.6)],
          ],
          posts: [
            [-2.6, -2.2, 0],
            [1.4, -1.8, 0],
            [-1.2, -1.4, 0.4],
            [3.4, -0.6, -0.6],
          ],
          seats: [
            [-2.6, 0.4, TURN],
            [0.2, 2.1, TURN],
            [1, 0.1, TURN],
            [3.2, 2.2, TURN],
            [-1.4, 1, -2.4],
          ],
          hang: [
            [1, 0.2, 0.3, (k) => h.airship(k, 2.4, n)],
            [-2.4, 2, 0, (k) => g.hanging(k, 3.1, 0.36)],
          ],
        }),
      },
      {
        name: "cargo crane",
        when: /\b(cargo|dock|load|freight|crane|ware)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.8, d: 8.2, floor: "plates" },
          puts: [
            [-1.4, -0.8, 0, (k) => h.crane(k, 2.4, n)],
            [2, -0.6, 0.2, (k) => h.net(k, n)],
            [3.8, 0.8, 0.1, (k) => h.net(k, n + 1)],
            [-3.2, 1.8, 0, (k) => g.desk(k, n)],
            [1.2, 2, 0, (k) => g.cart(k, "none")],
          ],
          posts: [
            [-3, 0.8, 0],
            [0, 0.6, TURN],
            [2.2, 0.9, 2],
            [-2.6, -1.8, 0.6],
          ],
          seats: [
            [-1.4, 2.4, -2],
            [-3, 2.9, TURN],
            [2.9, 2.6, 2.4],
            [-0.2, 3.2, 2.4],
          ],
          hang: [[2.4, 1.2, 0.2, (k) => h.airship(k, 2, n)]],
        }),
      },
      {
        name: "customs",
        when: /\b(custom|toll|tax|weigh|office|post)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8 },
          puts: [
            [-1.4, -0.4, 0, (k) => h.bigscale(k, n)],
            [2.6, -0.4, 0, (k) => g.counter(k, 2.8, g.scroll)],
            [2.6, BACK, 0, (k) => g.pigeonholes(k, 2.8, 2.1, g.scroll, n)],
            [-1.4, 1.9, 0.2, (k) => h.luggage(k, n)],
            [1.4, 2.2, -0.2, (k) => h.net(k, n)],
          ],
          posts: [
            [2.6, -1.5, 0],
            [-1.4, -1.5, 0],
            [3.6, -1.5, 0],
            [0.3, 0.5, -1.6],
          ],
          seats: [
            [2.4, 0.8, TURN],
            [-2.6, 1, 2],
            [0, 2.8, 2.4],
            [3.4, 2.4, -2.6],
          ],
          hang: [
            [0.4, 1.2, 0.3, (k) => h.airship(k, 1.9, n)],
            [3, 1.4, 0, (k) => g.hanging(k, 3.1, 0.36)],
          ],
        }),
      },
    ],
  },
  watch: {
    along: ({ seed: n }) => [
      (k) => g.rack(k, 1.7, n),
      (k) => g.locker(k),
      (k) => h.tubes(k, 4, n),
      (k) => g.armour(k),
      (k) => h.notices(k, 1.6, n),
      (k) => g.bell(k, 0.45),
      (k) => g.locker(k),
      (k) => g.bed(k),
      (k) => g.shelves(k, 1.4, 1.8, g.scroll, n),
      (k) => g.barrel(k),
      (k) => g.lamp(k),
    ],
    ways: [
      {
        name: "city table",
        when: /\b(signal|crack|lookout|tower)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 8 },
          puts: [
            [0, -0.3, 0, (k) => h.citytable(k, 1.15)],
            [0, BACK, 0, (k) => h.tubes(k, 7, n)],
            [-3.2, 1.6, 0, (k) => g.desk(k, n)],
            [3.2, 1.4, 0, (k) => g.spyglass(k, 1.1)],
          ],
          posts: [
            [0, -1.9, 0],
            [-1.7, -0.3, IN],
            [1.7, -0.3, -IN],
            [-3.1, 0.6, 0],
          ],
          seats: [
            [0, 1.4, TURN],
            [1.4, 1.7, -2.6],
            [-1.4, 2.4, 2.6],
            [1.4, 3, TURN],
          ],
        }),
      },
      {
        name: "cells",
        when: /\b(jail|cell|prison|lock|law|constab)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8, floor: "slabs" },
          puts: [
            [-2.4, BACK, 0, (k) => h.cell(k, 2.6, 1.7)],
            [0.8, BACK, 0, (k) => h.cell(k, 2.6, 1.7)],
            [2.4, 0.9, -0.2, (k) => g.desk(k, n)],
            [-2.4, 1.6, 0, (k) => g.table(k, 1.8, 0.9)],
            [3.9, BACK, 0, (k) => h.keys(k, 1.3, n)],
          ],
          posts: [
            [2.4, -0.2, 0],
            [-0.8, -1.4, TURN],
            [3.9, -2, TURN],
            [-2.4, 0.6, 0],
          ],
          seats: [
            [2, 2.1, TURN],
            [-2.4, 2.6, TURN],
            [0, 1.4, TURN],
            [-0.4, 3, 2.6],
          ],
        }),
      },
      {
        name: "alarm room",
        when: /\b(alarm|fire|bell|bridge|gate)/i,
        make: ({ seed: n }) => ({
          ...{ w: 9.8, d: 7.8, floor: "plates" },
          puts: [
            [0, -1, 0, (k) => g.bell(k, 0.8)],
            [-2.8, -0.8, 0.4, (k) => g.gong(k, 0.65)],
            [2.8, -0.8, -0.4, (k) => h.bigbow(k)],
            [0, 1.8, 0, (k) => h.feast(k, 2.4, n)],
          ],
          posts: [
            [0, 0.4, TURN],
            [-2.4, 0.4, -2.6],
            [1.4, -1.6, 0.4],
            [-1.4, -1.8, 0],
          ],
          seats: [
            [-0.8, 2.9, TURN],
            [0.8, 2.9, TURN],
            [2, 1.8, -IN],
            [-2.2, 1.8, IN],
          ],
        }),
      },
    ],
  },
  guild: {
    along: ({ seed: n }) => [
      (k) => g.shelves(k, 2, 2.2, g.book, n),
      (k) => g.pigeonholes(k, 1.8, 2, g.scroll, n),
      (k) => h.founder(k, n),
      (k) => g.vault(k, 0.8),
      (k) => h.abacus(k, 1.3, n),
      (k) => g.trophy(k, n),
      (k) => g.chest(k),
      (k) => h.notices(k, 1.5, n),
      (k) => g.trophy(k, n + 1),
      (k) => g.shelves(k, 1.5, 1.8, g.book, n + 3),
      (k) => g.lamp(k),
      (k) => g.gong(k, 0.4),
    ],
    ways: [
      {
        name: "great scale",
        when: /\b(weigh|measure|gold|bank|coin|lend|money)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.6, d: 8.2 },
          puts: [
            [0, -0.7, 0, (k) => h.bigscale(k, n)],
            [-3.2, 0.8, 0.5, (k) => g.desk(k, n)],
            [3.2, 0.8, -0.5, (k) => g.desk(k, n + 1)],
            [0, BACK, 0, (k) => g.vault(k, 1.05)],
            [0, 1.6, 0, (k) => g.rug(k, 3.4, 2.2)],
          ],
          posts: [
            [0, 0.6, TURN],
            [-3.4, -0.3, 0.4],
            [3.4, -0.3, -0.4],
            [1.6, -2, 0],
          ],
          seats: [
            [-1.8, 1.8, -1.8],
            [1.8, 1.8, 1.8],
            [0, 2.6, TURN],
            [-3, 2.8, TURN],
          ],
        }),
      },
      {
        name: "speaker's hall",
        make: ({ seed: n }) => ({
          ...{ w: 11, d: 8.6 },
          puts: [
            [0, BACK, 0, (k) => h.rostrum(k, n)],
            [-2.2, 0.4, 0, (k) => g.bench(k, 3)],
            [2.2, 0.4, 0, (k) => g.bench(k, 3)],
            [-2.2, 2.2, 0, (k) => g.bench(k, 3)],
            [2.2, 2.2, 0, (k) => g.bench(k, 3)],
            [0, -1, 0, (k) => g.rug(k, 5, 1.4)],
            [-2.8, BACK, 0, (k) => h.founder(k, n)],
            [2.8, BACK, 0, (k) => g.gong(k, 0.6)],
          ],
          posts: [
            [1.3, -2.4, 0],
            [0, -1.3, 0],
            [-1.4, -2.6, 0],
            [2.8, -2, TURN],
          ],
          seats: [
            [-1.6, 1.2, TURN],
            [1.6, 1.2, TURN],
            [-2.6, 3, TURN],
            [2.6, 3, TURN],
            [-3.2, 1.2, TURN],
          ],
        }),
      },
      {
        name: "ledgers",
        when: /\b(ledger|record|scribe|book|map|letter|law|deed|librar)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8 },
          puts: [
            [-2.2, BACK, 0, (k) => h.highshelf(k, 3.4, g.book, n)],
            [1.8, BACK, 0, (k) => h.highshelf(k, 3.4, g.scroll, n + 1)],
            [0, 0.2, 0, (k) => g.table(k, 3.6, 1.3)],
            [-3.6, 1.6, 0.4, (k) => h.abacus(k, 1.4, n)],
            [3.3, 1.9, 0, (k) => g.desk(k, n)],
          ],
          posts: [
            [-0.8, -1, 0],
            [1, -1, 0],
            [3.2, 0.9, 0],
            [-2.8, -1.4, TURN],
          ],
          seats: [
            [-0.8, 1.4, TURN],
            [1, 1.4, TURN],
            [0, 2.8, TURN],
            [-2.3, 2.4, -2],
          ],
        }),
      },
      {
        name: "long council",
        make: ({ seed: n }) => ({
          ...{ w: 11, d: 8.2 },
          puts: [
            [0, 0, 0, (k) => g.table(k, 4.4, 1.3)],
            ...[-1.6, 0, 1.6].flatMap((x): Put[] => [
              [x, -1.05, 0, (k) => g.chair(k)],
              [x, 1.05, TURN, (k) => g.chair(k)],
            ]),
            [0, 0.1, 0, (k) => g.rug(k, 6, 3.4)],
            [0, BACK, 0, (k) => h.founder(k, n)],
            [-3.4, BACK, 0, (k) => h.bigscale(k, n)],
          ],
          posts: [
            [2.9, 0, -IN],
            [-0.8, -1.9, 0],
            [0.8, -1.9, 0],
            [-2.9, 0, IN],
          ],
          seats: [
            [-0.8, 1.9, TURN],
            [0.9, 1.9, TURN],
            [2.6, 2, -2.4],
            [-2.6, 2, 2.4],
          ],
        }),
      },
    ],
  },
  school: {
    along: ({ seed: n }) => [
      (k) => h.abacus(k, 1.3, n),
      (k) => g.shelves(k, 1.7, 1.9, g.book, n),
      (k) => h.toys(k, n),
      (k) => h.bones(k),
      (k) => g.potted(k, 1.2, n),
      (k) => h.slate(k, 1.7, n + 4),
      (k) => g.shelves(k, 1.4, 1.6, g.boot, n),
      (k) => g.crystal(k, 1, n),
      (k) => h.walker(k, 1, n, 0.7),
      (k) => g.chest(k),
      (k) => g.lamp(k),
    ],
    ways: [
      {
        name: "teaching machine",
        when: /\b(numbers|sums|machine|private)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.4, d: 8.4 },
          puts: [
            [-1.7, -2.1, 0.3, (k) => h.teacher(k, n)],
            [1.3, BACK, 0, (k) => h.slate(k, 2.8, n)],
            ...[-2.6, -0.2, 2.2].flatMap((x, i): Put[] => [
              [x, 0.4, TURN, (k) => h.schoolbench(k, n + i)],
              [x, 2.4, TURN, (k) => h.schoolbench(k, n + i + 3)],
            ]),
          ],
          posts: [
            [0.2, -1.9, 0],
            [2.6, -2, 0],
            [-3.2, -1.6, 0.4],
            [3.7, -0.4, -1.2],
          ],
          seats: [
            [-2.6, 1.5, TURN],
            [-0.2, 1.5, TURN],
            [2.2, 1.5, TURN],
            [-1.4, 2.6, TURN],
            [1, 2.7, TURN],
          ],
        }),
      },
      {
        name: "ring round the city",
        when: /\b(map|city|guide|history)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 8 },
          puts: [
            [0, 0.2, 0, (k) => h.citytable(k, 1.05)],
            [0, 0.2, 0, (k) => g.rug(k, 5.4, 4.2)],
            [-2.2, 0.2, 0, (k) => g.stool(k)],
            [2.2, 0.2, 0, (k) => g.stool(k)],
            [-1.6, 1.8, 0, (k) => g.stool(k)],
            [1.6, 1.8, 0, (k) => g.stool(k)],
            [0, BACK, 0, (k) => h.slate(k, 3, n)],
            [-3.4, BACK, 0, (k) => h.teacher(k, n)],
          ],
          posts: [
            [0, -1.8, 0],
            [1.6, -1.4, -0.6],
            [-1.8, -1.6, 0.6],
            [3.2, -1, -1],
          ],
          seats: [
            [-2.9, 0.6, IN],
            [2.9, 0.6, -IN],
            [0, 2.1, TURN],
            [1.4, 2.8, -2.6],
            [-1.4, 2.8, 2.6],
          ],
        }),
      },
      {
        name: "learning by doing",
        when: /\b(apprentic|craft|work|tinker|trade|gizmo|repair|forge)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.2, d: 8 },
          puts: [
            [-2.2, -0.3, 0, (k) => g.workbench(k, 2.2, g.cog, n)],
            [1, -0.3, 0, (k) => g.workbench(k, 2.2, g.cog, n + 1)],
            [-2.2, 2.1, 0, (k) => h.schoolbench(k, n)],
            [0.4, 2.1, 0, (k) => h.schoolbench(k, n + 1)],
            [3.4, 0.2, -0.5, (k) => h.walker(k, 1, n)],
            [0.6, BACK, 0, (k) => h.slate(k, 2.4, n)],
          ],
          posts: [
            [-0.6, -1.7, 0],
            [2.4, 0.6, IN],
            [-3.7, -0.4, IN],
            [2.4, -1.4, 0],
          ],
          seats: [
            [-2.2, 0.8, TURN],
            [1, 0.8, TURN],
            [-0.9, 2.3, -IN],
            [2, 2.6, 2.2],
          ],
        }),
      },
      {
        name: "little ones",
        when: /\b(little|small|nurser|tot|kinder)/i,
        make: ({ seed: n }) => ({
          ...{ w: 9.8, d: 7.8 },
          puts: [
            [0, 0.8, 0, (k) => g.rug(k, 4.6, 3)],
            [2.6, -0.4, 0, (k) => h.slide(k, n)],
            [-0.6, BACK, 0, (k) => h.toys(k, n)],
            [-2.6, 0.4, 0.4, (k) => h.beetle(k, n, 1.3)],
            [0, 1, 0, (k) => g.toybox(k, n)],
            [-2.8, BACK, 0, (k) => h.slate(k, 1.8, n)],
          ],
          posts: [
            [0.8, -1.7, 0],
            [-1.2, -1, 0.4],
            [1.3, -0.4, IN],
            [3.8, -0.2, -IN],
          ],
          seats: [
            [-1.2, 1.7, 1.4],
            [1.4, 1.8, -1.4],
            [0.2, 2.6, TURN],
            [-2.8, 2.4, 1.8],
          ],
        }),
      },
    ],
  },
  show: {
    along: ({ seed: n }) => [
      (k) => h.fortune(k, 0.65),
      (k) => g.barrel(k),
      (k) => g.trophy(k, n),
      (k) => h.notices(k, 1.5, n),
      (k) => h.coat(k, n),
      (k) => g.drums(k, n),
      (k) => g.chest(k),
      (k) => h.kegs(k, 2, n),
      (k) => h.coat(k, n + 1),
      (k) => g.lamp(k),
      (k) => g.crates(k, n, 2),
    ],
    ways: [
      {
        name: "drum stage",
        when: /\b(music|drum|song|band|comic)/i,
        make: ({ seed: n }) => ({
          ...{ w: 11, d: 8.6 },
          puts: [
            [0, BACK, 0, (k) => h.stage(k, 4.8, 2.2, 0, n)],
            [-2.4, 1, 0, (k) => g.bench(k, 2.6)],
            [2.4, 1, 0, (k) => g.bench(k, 2.6)],
            [0, 3, 0, (k) => h.stands(k, 3.4)],
          ],
          posts: [
            [0, -1.3, 0],
            [-3.4, -1.2, 0.6],
            [3.4, -1.2, -0.6],
            [1.2, -1.2, 0],
          ],
          seats: [
            [-2.4, 1.9, TURN],
            [2.4, 1.9, TURN],
            [0, 0.4, TURN],
            [-2.9, 3.2, TURN],
            [2.9, 3.2, TURN],
          ],
        }),
      },
      {
        name: "beetle races",
        when: /\b(rac(e|ing)|beetle|bet|gambl|dice)/i,
        make: ({ seed: n }) => ({
          ...{ w: 11, d: 8.6 },
          puts: [
            [0, -0.2, 0, (k) => h.track(k, 4.6, n)],
            [0, BACK, 0, (k) => h.stands(k, 3.6)],
            [-4, -0.4, IN, (k) => g.counter(k, 1.8, g.scroll)],
            [3.6, 2.5, -0.5, (k) => h.fortune(k, 0.5)],
            [-3.2, 2.7, 0, (k) => h.beetle(k, n, 1.3)],
          ],
          posts: [
            [0, 1.6, TURN],
            [-4.9, -0.2, IN],
            [2.9, -1, -1],
            [-2.7, -1.2, 1],
          ],
          seats: [
            [1.4, 2, TURN],
            [-1.5, 2, TURN],
            [3.1, 0.6, -IN],
            [0.4, 3.2, TURN],
            [-1, 3.2, TURN],
          ],
        }),
      },
      {
        name: "luck hall",
        when: /\b(luck|fortune|games?\b|card|casino|club|arcade)/i,
        make: () => ({
          ...{ w: 10.4, d: 8.2 },
          puts: [
            [0, -1.6, 0, (k) => h.fortune(k, 0.95)],
            [-2.8, 0.3, 0.3, (k) => g.round(k, 0.8, 0.8, "#3f7d55")],
            [2.8, 0.3, -0.3, (k) => g.round(k, 0.8, 0.8, "#7d3f4a")],
            [-3.9, 0.8, 0, (k) => g.stool(k)],
            [3.9, 0.8, 0, (k) => g.stool(k)],
            [0, 2.3, 0, (k) => g.table(k, 2.4, 1.1, 0.82, "#3f5f7d")],
            [0, -0.6, 0, (k) => g.rug(k, 3.2, 1.6)],
          ],
          posts: [
            [1.3, -1.4, -0.4],
            [-2.8, -1, 0],
            [2.8, -1, 0],
            [0, 1.3, 0],
          ],
          seats: [
            [0, -0.1, TURN],
            [-2.8, 1.6, TURN],
            [2.8, 1.6, TURN],
            [-0.7, 3.4, TURN],
            [0.8, 3.4, TURN],
          ],
        }),
      },
      {
        name: "puppet show",
        when: /\b(puppet|play|story|theat)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10, d: 8 },
          puts: [
            [0, -1.9, 0, (k) => h.puppets(k, n)],
            [0, 1.4, 0, (k) => h.stands(k, 3)],
            [-1.6, 0, 0, (k) => g.stool(k)],
            [-0.5, -0.2, 0, (k) => g.stool(k)],
            [0.6, -0.2, 0, (k) => g.stool(k)],
            [1.7, 0, 0, (k) => g.stool(k)],
            [3.3, -1.8, -0.4, (k) => h.organ(k, 1.6, n)],
          ],
          posts: [
            [0, -3, 0],
            [3, -0.6, TURN],
            [-1.6, -2, 0.4],
            [1.6, -1.8, -0.4],
          ],
          seats: [
            [0, 0.5, TURN],
            [-2.6, 0.6, 2.6],
            [2.6, 0.9, -2.6],
            [0, 2.9, TURN],
            [-2.4, 2.4, 2.8],
          ],
        }),
      },
      {
        name: "magic act",
        when: /\b(magic|circus|wonder|freak|marvel|acrobat|cannon|drawing)/i,
        make: ({ seed: n }) => ({
          ...{ w: 10.6, d: 8.4 },
          puts: [
            [-1, BACK, 0, (k) => h.stage(k, 4.4, 2, 1 + (n % 2), n)],
            [3.4, BACK, 0, (k) => h.organ(k, 1.7, n)],
            [-3, 1, 0, (k) => g.round(k, 0.6)],
            [0, 1, 0, (k) => g.round(k, 0.6)],
            [3, 1, 0, (k) => g.round(k, 0.6)],
            [0, 3, 0, (k) => g.bench(k, 3)],
          ],
          posts: [
            [-1, -1.4, 0],
            [3.3, -2, TURN],
            [1.5, -1.6, -0.4],
            [-3.8, -1.2, 0.6],
          ],
          seats: [
            [-3, 2.1, TURN],
            [0, 2.1, TURN],
            [3, 2.1, TURN],
            [1.4, 0.8, -2.8],
            [-1.5, 0.8, 2.8],
          ],
        }),
      },
    ],
  },
  home: {
    along: ({ seed: n, folk }, ware) => [
      ...(
        {
          goblin: [
            (k) => h.perch(k, n),
            (k) => h.walker(k, 1, n, 0.7),
            (k) => h.luggage(k, n),
          ],
          gnome: [
            (k) => h.clocks(k, 1.5, n),
            (k) => g.pigeonholes(k, 1.4, 1.7, g.cog, n),
            (k) => h.lens(k, n),
          ],
          troll: [
            (k) => h.urn(k, 1.3, n),
            (k) => g.crystal(k, 1.2, n),
            (k) => h.petrock(k, n),
          ],
          orc: [
            (k) => g.rack(k, 1.5, n),
            (k) => g.trophy(k, n),
            (k) => g.armour(k),
          ],
        } as Record<Folk, Draw[]>
      )[folk],
      (k) => g.stove(k, 1.5),
      (k) => g.shelves(k, 1.7, 1.9, ware, n),
      (k) => g.locker(k),
      (k) => g.basin(k),
      (k) => h.cradle(k, n),
      (k) => g.lamp(k),
      (k) => g.toybox(k, n),
      (k) => g.barrel(k),
      (k) => g.potted(k, 1.1, n),
      (k) => g.chest(k),
      (k) => h.lizard(k, n),
      (k) => g.desk(k, n),
      (k) => g.shelves(k, 1.3, 1.6, g.book, n + 2),
      (k) => g.line(k, 1.6, n, n % 2 ? "caps" : "cloth"),
    ],
    ways: [
      {
        name: "lava stove",
        make: () => ({
          ...{ w: 9, d: 7.2 },
          puts: [
            [0, -0.7, 0, (k) => h.vent(k, 0.8)],
            [-2.5, 0.2, 1.2, (k) => g.armchair(k)],
            [2.5, 0.2, -1.2, (k) => g.chair(k)],
            [0, 1.8, 0, (k) => g.table(k, 2, 0.9)],
            [-1.4, 1.9, IN, (k) => g.chair(k)],
            [0, 0.6, 0, (k) => g.rug(k, 4.4, 3.4)],
          ],
          posts: [
            [1.3, -1, -1.2],
            [-1.4, -1.2, 1.2],
            [0.2, -2.1, 0],
            [2.9, -1.3, -0.5],
          ],
          seats: [
            [-1.6, 0.8, 1.6],
            [1.6, 0.6, -1.6],
            [0, 2.9, TURN],
            [1.7, 1.9, -IN],
          ],
        }),
      },
      {
        name: "breakfast machine",
        folk: ["gnome", "goblin", "orc"],
        make: ({ seed: n }) => ({
          ...{ w: 9, d: 7.2 },
          puts: [
            [-0.6, BACK, 0, (k) => h.cooker(k, n)],
            [-0.6, 0, 0, (k) => g.round(k, 0.75)],
            [-1.9, 0.1, 1.4, (k) => g.chair(k)],
            [0.7, 0.1, -1.4, (k) => g.chair(k)],
            [-0.6, 0, 0, (k) => g.rug(k, 3.4, 2.4)],
            [2.9, 1, -1.1, (k) => g.armchair(k)],
            [2.6, 2.3, 0, (k) => h.lizard(k, n)],
          ],
          posts: [
            [-0.6, -1.5, TURN],
            [0.9, -1.7, 2.6],
            [-2.2, -1.6, 2.4],
            [2.2, -1.4, 0],
          ],
          seats: [
            [-0.6, 1.3, TURN],
            [1.7, 1.5, 1],
            [-2.4, 1.4, 2],
            [0.6, 2.6, 2.6],
          ],
        }),
      },
      {
        name: "swing and fire",
        make: ({ seed: n }) => ({
          ...{ w: 9.2, d: 7.4 },
          puts: [
            [-2, -0.6, 0.5, (k) => h.swing(k, n)],
            [0.7, -0.2, 0, (k) => g.hearth(k, 0.75)],
            [2.6, 0.2, -1.3, (k) => g.armchair(k)],
            [2.4, BACK, 0, (k) => g.stove(k, 1.7)],
            [-1.8, 2, 0, (k) => g.toybox(k, n)],
            [0.6, 0, 0, (k) => g.rug(k, 3.8, 3)],
          ],
          posts: [
            [2.2, -1.6, TURN],
            [0.6, -1.7, 0],
            [-0.6, 0.8, 2.2],
            [3.6, -1.2, -0.6],
          ],
          seats: [
            [-1.6, 0.8, 1.2],
            [1.8, 1.1, -2],
            [0.6, 1.6, TURN],
            [-0.4, 2.6, -2.2],
          ],
        }),
      },
      {
        name: "bath in the kitchen",
        make: ({ seed: n }) => ({
          ...{ w: 9.2, d: 7.4 },
          puts: [
            [-2.2, -0.7, 0, (k) => h.potbath(k, 0.8, water(n))],
            [0.8, BACK, 0, (k) => g.stove(k, 1.9)],
            [1.5, 0.2, 0, (k) => g.table(k, 1.9, 0.95)],
            [1.5, 1.2, TURN, (k) => g.chair(k)],
            [2.9, 0.2, -IN, (k) => g.chair(k)],
            [-2.4, 2.2, 0, (k) => g.bench(k, 1.6)],
          ],
          posts: [
            [0.8, -1.6, TURN],
            [-0.8, -0.6, -1.3],
            [2.2, -1.4, 0.2],
            [3.6, -1.4, -0.6],
          ],
          seats: [
            [0.1, 0.7, 1.5],
            [-0.7, 1.7, -2],
            [2.4, 2, -2.6],
            [0.6, 2.8, TURN],
          ],
        }),
      },
      {
        name: "nest and slide",
        folk: ["goblin"],
        make: ({ seed: n }) => ({
          ...{ w: 9.4, d: 7.6 },
          puts: [
            [-2.2, -0.9, 0, (k) => h.nest(k, 1.25, n)],
            [2.9, -0.9, -0.1, (k) => h.slide(k, n)],
            [0.6, 0.2, 0, (k) => g.hearth(k, 0.65)],
            [-1.8, 1.9, 0.3, (k) => h.beetle(k, n, 1.1)],
            [0.8, BACK, 0, (k) => g.stove(k, 1.5)],
          ],
          posts: [
            [0.8, -1.4, TURN],
            [-0.5, -1, -1],
            [1.6, -0.6, 0.6],
            [-3.4, 0.9, 1],
          ],
          seats: [
            [-0.7, 0.8, 1.6],
            [0.7, 1.6, TURN],
            [2.4, 1.9, -2.2],
            [-0.4, 2.7, 2.6],
          ],
        }),
      },
      {
        name: "machine that ate the parlour",
        folk: ["goblin", "gnome"],
        make: ({ seed: n }) => ({
          ...{ w: 9.4, d: 7.4 },
          puts: [
            [0, -1, 0, (k) => h.walker(k, 1, n, 1.7)],
            [-2.6, 0.4, IN, (k) => g.workbench(k, 1.8, g.cog, n)],
            [2.6, -0.2, -0.9, (k) => g.armchair(k)],
            [2.2, 1.7, 0, (k) => h.lizard(k, n)],
            [2.6, BACK, 0, (k) => g.stove(k, 1.5)],
            [0.6, 1.3, 0, (k) => g.rug(k, 3, 1.8)],
          ],
          posts: [
            [0, 0.5, TURN],
            [-1.4, 0.4, -IN],
            [1.4, -1.4, -IN],
            [-1.6, -1.4, 1.2],
          ],
          seats: [
            [1.4, 0.7, 2.4],
            [0, 2, TURN],
            [-1.6, 2.4, 2.4],
            [3.4, 2.4, -2.4],
          ],
        }),
      },
      {
        name: "box bed and clocks",
        folk: ["gnome"],
        make: ({ seed: n }) => ({
          ...{ w: 9, d: 7.2 },
          puts: [
            [-2.6, BACK, 0, (k) => h.boxbed(k, n)],
            [0.6, BACK, 0, (k) => h.clocks(k, 2.2, n)],
            [0.4, -0.2, 0, (k) => g.round(k, 0.65)],
            [-0.8, 0, 1.4, (k) => g.chair(k)],
            [1.6, 0, -1.4, (k) => g.chair(k)],
            [0.4, 0, 0, (k) => g.rug(k, 3.6, 2.4)],
            [2.8, 1.7, -0.9, (k) => g.armchair(k)],
          ],
          posts: [
            [0.4, -1.5, 0],
            [-2.6, -1.2, 0],
            [2, -1.6, TURN],
            [-1.8, 0.9, 1.4],
          ],
          seats: [
            [0.4, 1.1, TURN],
            [1.6, 1.7, 1.2],
            [-0.8, 2.2, 2.6],
            [-2.8, 2, 2],
          ],
        }),
      },
      {
        name: "steam organ",
        folk: ["gnome", "orc"],
        make: ({ seed: n }) => ({
          ...{ w: 9.2, d: 7.4 },
          puts: [
            [-1.4, BACK, 0, (k) => h.organ(k, 2.2, n)],
            [-1.4, -1.5, 0, (k) => g.stool(k)],
            [2, -0.4, 0, (k) => h.vent(k, 0.65)],
            [-2.6, 1.1, 0.9, (k) => g.armchair(k)],
            [0, 1.1, 0, (k) => g.rug(k, 3.4, 2.2)],
            [2.2, 2.1, 0, (k) => g.round(k, 0.55)],
          ],
          posts: [
            [-0.7, -1, TURN],
            [3.4, -0.4, -IN],
            [0.7, -1.4, 1.2],
            [-3, -1, 1.6],
          ],
          seats: [
            [-1.4, 1.4, 1.4],
            [0.6, 0.9, 1.4],
            [1.2, 2.6, 1.6],
            [-0.4, 2.6, TURN],
          ],
        }),
      },
      {
        name: "stone bed",
        folk: ["troll"],
        make: ({ seed: n }) => ({
          ...{ w: 9.6, d: 7.6, floor: "hides" },
          puts: [
            [-2.6, BACK, 0, (k) => h.stonebed(k, n)],
            [1, -0.3, 0, (k) => g.hearth(k, 0.85)],
            [2.9, 0, -1.3, (k) => g.armchair(k)],
            [-0.9, 0.2, 1.4, (k) => g.stool(k)],
            [-2.6, 1.6, 0.2, (k) => h.petrock(k, n)],
            [1.6, 2.1, 0, (k) => g.table(k, 1.9, 0.9, 0.7)],
          ],
          posts: [
            [1, -1.8, 0],
            [-0.6, -1.2, 0.8],
            [2.8, -1.4, -0.8],
            [-2.6, -0.9, 0],
          ],
          seats: [
            [-1.2, 1, 1.2],
            [2.4, 1, -2.4],
            [0.2, 1.7, TURN],
            [1.6, 3.2, TURN],
          ],
        }),
      },
      {
        name: "crystal corner",
        folk: ["troll"],
        make: ({ seed: n }) => ({
          ...{ w: 9.6, d: 7.6, floor: "slabs" },
          puts: [
            [1.8, BACK, 0, (k) => h.rockface(k, 3.6, n)],
            [-1.9, -0.6, 0, (k) => h.kettle(k, 0.85)],
            [1.6, 0.4, 0, (k) => g.round(k, 0.8, 0.62)],
            [0.3, 0.7, 1.2, (k) => g.stool(k)],
            [2.9, 0.7, -1.2, (k) => g.stool(k)],
            [-2.8, 1.8, 0.8, (k) => g.armchair(k)],
          ],
          posts: [
            [-0.6, -0.8, -IN],
            [-1.9, -2.1, 0],
            [1.6, -1.3, TURN],
            [-3.4, -0.5, IN],
          ],
          seats: [
            [1.6, 1.8, TURN],
            [-0.6, 1.6, 1.4],
            [-1.5, 2.6, 1.6],
            [3.2, 2, -2.2],
          ],
        }),
      },
      {
        name: "skull hearth",
        folk: ["orc"],
        make: ({ seed: n }) => ({
          ...{ w: 9.6, d: 7.8, floor: "slabs" },
          puts: [
            [0, BACK, 0, (k) => h.maw(k)],
            [0, 0.6, 0, (k) => h.feast(k, 2.8, n)],
            [0, 1.6, 0, (k) => g.bench(k, 2.6)],
            [-2.7, -0.9, 0.9, (k) => g.armchair(k)],
            [2.9, BACK, 0, (k) => g.rack(k, 1.6, n)],
            [0, -1, 0, (k) => g.rug(k, 3, 1.3)],
          ],
          posts: [
            [0.2, -1.2, TURN],
            [1.7, -1.2, -2.2],
            [-1.5, -1.6, 2.2],
            [2.2, 0.6, -IN],
          ],
          seats: [
            [-0.8, 2.4, TURN],
            [0.8, 2.4, TURN],
            [-2.2, 0.8, IN],
            [2.6, 2.2, -2.2],
          ],
        }),
      },
      {
        name: "family spit",
        folk: ["orc", "troll"],
        make: ({ seed: n }) => ({
          ...{ w: 9.8, d: 7.8, floor: "slabs" },
          puts: [
            [0, -0.5, 0, (k) => h.longpit(k, 2.4, n)],
            [-0.9, 1.1, 0, (k) => g.stool(k)],
            [0.9, 1.1, 0, (k) => g.stool(k)],
            [-3.1, 0.6, IN, (k) => g.bench(k, 2)],
            [3, 1.2, -1, (k) => g.armchair(k)],
            [-1.6, BACK, 0, (k) => g.bed(k)],
          ],
          posts: [
            [0, -1.9, 0],
            [2.1, -0.7, -IN],
            [-2.1, -0.7, IN],
            [2.6, -2, 0],
          ],
          seats: [
            [0, 1.3, TURN],
            [-2, 1, 1.8],
            [1.9, 1.7, -2.4],
            [0.2, 2.8, TURN],
          ],
        }),
      },
      {
        name: "bed over the pantry",
        folk: ["goblin", "gnome", "orc"],
        make: ({ seed: n }) => ({
          ...{ w: 9.2, d: 7.4 },
          puts: [
            [-1.4, BACK, 0, (k) => h.niches(k, 2, n)],
            [2.4, BACK, 0, (k) => h.vent(k, 0.65)],
            [-1, 0.6, 0, (k) => g.table(k, 2, 0.95)],
            [-1, 1.6, TURN, (k) => g.chair(k)],
            [-2.6, 0.6, IN, (k) => g.chair(k)],
            [2.5, 1.2, -1.2, (k) => g.armchair(k)],
          ],
          posts: [
            [2.3, -0.8, TURN],
            [0.9, -1, 1.4],
            [-1, -0.7, 0],
            [3.6, -0.8, -1.2],
          ],
          seats: [
            [0.6, 1, -IN],
            [1.4, 1.9, 1],
            [-2.4, 2.4, 2.4],
            [0.2, 2.8, TURN],
          ],
        }),
      },
    ],
  },
};
const ARMOUR = ["#8f97a4", "#c4713e", "#5a5358", "#e0a24e", "#6f8a7a"];
const WATER = ["#4fb8b8", "#6fc0a8", "#5fa8d0", "#a8c070"];

const water = (n: number) => WATER[n % WATER.length];

const planOf = (role: string) => (a: About) => {
  const trade = TRADES[role];
  const ware = g.wareOf(a.words);
  return furnish(
    a,
    chosen(trade, a).make(a, ware),
    mixed(trade.along(a, ware), a.seed),
  );
};
/** Which layout a house has, by name: for whoever wants to know without drawing it. */
export const layoutOf = (role: string, a: About) =>
  chosen(TRADES[role], a).name;
/** Every layout of a trade, and how each people would build it. For tests and for looking at. */
export const ALL_LAYOUTS: Record<string, readonly string[]> =
  Object.fromEntries(
    Object.entries(TRADES).map(([r, t]) => [r, t.ways.map((y) => y.name)]),
  );
export const ROOMS: Record<string, (a: About) => Plan> = Object.fromEntries(
  Object.keys(TRADES).map((r) => [r, planOf(r)]),
);

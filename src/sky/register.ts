/**
 * The register of buildings: which name stands where, how big it is, and what a look through the
 * city meets first. The twenty places have rules of their own and aren't in it. Nothing here draws.
 */
import {
  CASTLE_HOUSES,
  CASTLE_NAMES,
  GATES,
  HOUSES,
  ISLES,
  NOBLES,
  RIM_TOWERS,
  STREETS,
  TOWERS,
  WALL_TOWERS,
  type Form,
} from "./names";
import { PLACE_FLOORS } from "./floors";
import {
  CASTLE,
  CASTLE_HOMES,
  CASTLE_TOWERS,
  COTTAGES,
  DISTRICTS,
  districtAt,
  footOf,
  from,
  GATE_TURNS,
  ground,
  courtHigh,
  houseFloors,
  houseOn,
  nobleHigh,
  rowsIn,
  towerFloors,
  ISLETS,
  LANDMARKS,
  LOTS,
  NOBLE_LOTS,
  RAIL,
  RINGS,
  rim,
  SPOTS,
  TURRETS,
  WALL,
  WALL_TURNS,
  type Box,
  type House,
  type Lot,
} from "./plan";

export interface Building extends Box {
  id: string;
  name: string;
  /** what it is: a bakery, a home, a gate */
  kind: string;
  about: string;
  /** which part of the city, one of `PARTS` */
  part: string;
  where: string;
  /** its foot, and how tall it is */
  y: number;
  tall: number;
  /** how many it has, one for every row of windows from the street up */
  floors: number;
  /** it is round, as a tower is */
  tower?: boolean;
  /** what the house looks like, for those that have a lot in the streets */
  house?: House;
}
export const PARTS: readonly { id: string; name: string }[] = [
  ...DISTRICTS.map(({ id, name }) => ({ id, name })),
  { id: "noble", name: "The noble houses" },
  { id: "castle", name: "Inside the castle" },
  { id: "wall", name: "The inner wall" },
  { id: "edge", name: "The edge" },
  { id: "isles", name: "The small rocks" },
];

const RAD = Math.PI / 180;
/** Words worth looking for, without marks or capitals. */
export const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const read = (text: string) =>
  text
    .trim()
    .split("\n")
    .map((l) => {
      const [name, kind, about] = l.split("|").map((x) => x.trim());
      return { id: plain(name).replace(/ /g, "-"), name, kind, about };
    });
/** From the front round to the right, once. */
const round = (x: number, z: number) => (from(x, z).turn + 360) % 360;

/** The street a building looks out on. */
export const streetOf = (b: Box) => {
  const { out } = from(
    b.x + (Math.sin(b.face) * b.d) / 2,
    b.z + (Math.cos(b.face) * b.d) / 2,
  );
  let best = 0;
  RINGS.forEach((r, i) => {
    if (Math.abs(r - out) < Math.abs(RINGS[best] - out)) best = i;
  });
  return STREETS[best];
};
const formOf = (l: Lot, h: House): Form =>
  h.shop
    ? l.low
      ? "shopLow"
      : h.spire
        ? "shopSpire"
        : "shop"
    : l.low
      ? "low"
      : h.spire
        ? "spire"
        : "home";

export const BUILDINGS: readonly Building[] = (() => {
  const all: Building[] = [];
  type Stand = Omit<Building, "id" | "name" | "kind" | "about">;
  const put = (names: ReturnType<typeof read>, stands: Stand[]) =>
    stands.forEach((s, i) => {
      if (!names[i])
        throw new Error(`No name left for a building of ${s.part}`);
      all.push({ ...names[i], ...s });
    });

  // A house gets a name that fits how it looks, in the order of a walk down each street.
  const waiting = new Map<string, Stand[]>();
  for (const l of [...LOTS].sort(
    (a, b) => STREETS.indexOf(streetOf(a)) - STREETS.indexOf(streetOf(b)),
  )) {
    const D = districtAt(l.turn);
    const house = houseOn(l);
    const key = `${D.id} ${formOf(l, house)}`;
    const { x, z, w, d, face } = l;
    const roof = Math.min(w, d) * 0.5;
    const s: Stand = {
      ...{ x, z, w, d, face, y: house.y, tall: house.high + roof, house },
      floors: houseFloors(house),
      part: D.id,
      where: `${streetOf(l)}, ${D.name}`,
    };
    waiting.set(key, [...(waiting.get(key) ?? []), s]);
  }
  for (const [part, forms] of Object.entries(HOUSES))
    for (const [form, text] of Object.entries(forms))
      put(read(text), waiting.get(`${part} ${form}`) ?? []);

  put(
    read(TOWERS),
    [...LANDMARKS]
      .sort((a, b) => round(a.x, a.z) - round(b.x, b.z))
      .map((l) => {
        const D = districtAt(from(l.x, l.z).turn);
        return {
          ...{ x: l.x, z: l.z, w: l.w, d: l.d, face: l.face, y: footOf(l) },
          tall: 2.7 + l.high + l.spire * 0.5,
          floors: 1 + towerFloors(l.r, l.high),
          tower: true,
          part: D.id,
          where: `${streetOf(l)}, ${D.name}`,
        };
      }),
  );
  put(
    read(NOBLES),
    NOBLE_LOTS.map(({ x, z, y, w, d, face, size, seed }) => ({
      ...{ x, z, y, w, d, face },
      tall: 9,
      floors: rowsIn(nobleHigh(seed)),
      part: "noble",
      where:
        size === 1
          ? "The outer ring, by the wall"
          : "The inner ring, by the castle",
    })),
  );
  const onWall = (
    turn: number,
    w: number,
    d: number,
    tall: number,
    floors: number,
  ): Stand => ({
    x: CASTLE[0] + Math.sin(turn * RAD) * WALL,
    z: CASTLE[1] + Math.cos(turn * RAD) * WALL,
    tower: true,
    ...{ w, d, tall, floors, y: 7, face: turn * RAD, part: "wall" },
    where: `On the inner wall, above ${districtAt(turn).name}`,
  });
  put(
    read(GATES),
    GATE_TURNS.map((t) => onWall(t, 13.6, 5.4, 25, towerFloors(2.4, 23))),
  );
  put(
    read(WALL_TOWERS),
    WALL_TURNS.map((t) => onWall(t, 4.6, 4.6, 21, towerFloors(2, 17.5))),
  );
  put(
    read(RIM_TOWERS),
    [...TURRETS]
      .sort((a, b) => round(a.x, a.z) - round(b.x, b.z))
      .map(({ x, z, face }) => ({
        ...{ x, z, face, w: 2.8, d: 2.8, y: -3, tall: 10, part: "edge" },
        floors: 4,
        tower: true,
        where: `On the edge, outside ${districtAt(from(x, z).turn).name}`,
      })),
  );
  const court = { y: 28, part: "castle", where: "Inside Cloudcrown Castle" };
  put(
    read(CASTLE_HOUSES),
    CASTLE_HOMES.map((b, i) => ({
      ...{ ...b, ...court, tall: 6, floors: rowsIn(courtHigh(i)) },
      x: CASTLE[0] + b.x,
      z: CASTLE[1] + b.z,
    })),
  );
  put(
    read(CASTLE_NAMES),
    CASTLE_TOWERS.map(([x, z, r, high, spire]) => ({
      ...{ ...court, w: r * 2, d: r * 2, face: 0, tall: high + spire * 0.5 },
      floors: towerFloors(r, high),
      tower: true,
      x: CASTLE[0] + x,
      z: CASTLE[1] + z,
    })),
  );
  const isle = (n: number, b: Box, tall: number, floors: number): Stand => {
    const { x, y, z, turn } = ISLETS[n];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return {
      ...{ w: b.w, d: b.d, tall, floors, y, part: "isles" },
      tower: floors > 1,
      x: x + b.x * c + b.z * s,
      z: z - b.x * s + b.z * c,
      face: b.face + turn,
      where: "On a rock of its own, on a golden chain",
    };
  };
  const mid = (w: number): Box => ({ x: 0, z: 0, w, d: w, face: 0 });
  put(read(ISLES), [
    isle(0, mid(4.4), 11, 5),
    isle(1, mid(4.4), 11, 5),
    isle(2, mid(3.6), 19, towerFloors(1.8, 15)),
    ...COTTAGES.map((b) => isle(2, b, 3, 1)),
    isle(3, mid(6.8), 7, 2),
  ]);
  return all;
})();
export const BUILDING: Readonly<Record<string, Building>> = Object.fromEntries(
  BUILDINGS.map((b) => [b.id, b]),
);
/** What the city's rules are told of each: `dev/houses.mjs` writes it to `skerry_houses.json`. */
export const asData = () =>
  BUILDINGS.map((b) => [
    b.id,
    b.name,
    b.kind,
    b.part,
    b.where,
    Math.round(b.x),
    Math.round(b.z),
    b.floors,
  ]);
export const spotsAsData = () =>
  Object.fromEntries(
    SPOTS.map((s) => [
      s.id,
      [Math.round(s.x), Math.round(s.z), PLACE_FLOORS[s.id].length],
    ]),
  );
/** The nearest others, for whoever is walking by. */
export const nextTo = (b: Building, many = 3) =>
  BUILDINGS.filter((o) => o !== b && o.part === b.part)
    .map((o) => ({ o, d: Math.hypot(o.x - b.x, o.z - b.z) }))
    .sort((p, q) => p.d - q.d)
    .slice(0, many)
    .map((x) => x.o);
/** Every word has to be somewhere in it. What is called just that comes first, then those with it in their name. */
export const find = (words: string): Building[] => {
  const want = plain(words).split(" ").filter(Boolean);
  if (!want.length) return [];
  const rank = (b: Building) => {
    const [name, rest] = [
      plain(b.name),
      plain(`${b.kind} ${b.where} ${b.about}`),
    ];
    if (name === want.join(" ")) return -1;
    if (!want.every((x) => name.includes(x) || rest.includes(x))) return 9;
    if (want.every((x) => name.includes(x))) return 0;
    return want.every((x) => `${name} ${plain(b.kind)}`.includes(x)) ? 1 : 2;
  };
  return BUILDINGS.map((b) => ({ b, r: rank(b) }))
    .filter((x) => x.r < 9)
    .sort((p, q) => p.r - q.r)
    .map((x) => x.b);
};

// ── looking ──────────────────────────────────────────────────────────
export type P3 = readonly [number, number, number];
/** How far along a look a building is met, or Infinity. `dir` has any length. */
export const meets = (
  b: Building,
  o: P3,
  dir: P3,
  /** a little smaller, so that a point on its own wall isn't behind it */
  less = 0,
): number => {
  const [c, s] = [Math.cos(b.face), Math.sin(b.face)];
  const [x, z] = [o[0] - b.x, o[2] - b.z];
  const from_ = [c * x - s * z, o[1] - b.y - b.tall / 2, s * x + c * z];
  const go = [c * dir[0] - s * dir[2], dir[1], s * dir[0] + c * dir[2]];
  const half = [b.w / 2 - less, b.tall / 2 - less, b.d / 2 - less];
  let [near, far] = [0, Infinity];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(go[i]) < 1e-9) {
      if (Math.abs(from_[i]) > half[i]) return Infinity;
      continue;
    }
    const [p, q] = [
      (-half[i] - from_[i]) / go[i],
      (half[i] - from_[i]) / go[i],
    ];
    near = Math.max(near, Math.min(p, q));
    far = Math.min(far, Math.max(p, q));
  }
  return near <= far ? near : Infinity;
};
/** How far along a look (of length one) the rock or the inner wall ends it, up to `most`. */
export const ends = (o: P3, dir: P3, most: number): number => {
  const step = 1;
  let was = -1;
  for (let t = 0; t < most; t += step) {
    const [x, y, z] = [o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t];
    if (y > 60 && dir[1] >= 0) return Infinity;
    if (y > 45) continue;
    if (Math.hypot(x, z) < rim(Math.atan2(x, z))) {
      if (y < ground(x, z) - 0.6) return t;
      const { d, turn } = from(x, z);
      const side = d < WALL ? 1 : 2;
      const gate = GATE_TURNS.some(
        (g) => Math.abs(((turn - g + 540) % 360) - 180) < 4,
      );
      if (was > 0 && side !== was && y < 20 && !gate) return t;
      was = side;
    } else was = -1;
  }
  return Infinity;
};
/** The others, the nearest first, with how far off they are and how far they reach. */
const beside = new Map<string, { o: Building; d: number }[]>();
const near = (b: Building) => {
  let list = beside.get(b.id);
  if (!list) {
    list = BUILDINGS.filter((o) => o !== b)
      .map((o) => ({
        o,
        d: Math.hypot(o.x - b.x, o.z - b.z) - Math.hypot(o.w, o.d) / 2,
      }))
      .sort((p, q) => p.d - q.d);
    beside.set(b.id, list);
  }
  return list;
};
/** Whether a point of a building can be seen from there. A place stands in the way as far as a pointer finds it
 * (`mount.ts`): its round, or 19 round one without room, from 4 below its floor up to its top and the floors it
 * grew (`grown`). Only the castle's own towers stand within the castle's round. */
export const seenFrom = (
  b: Building,
  eye: P3,
  point: P3,
  grown: (id: string) => number = () => 0,
) => {
  const v: P3 = [point[0] - eye[0], point[1] - eye[1], point[2] - eye[2]];
  const l = Math.hypot(...v);
  const reach = Math.hypot(eye[0] - b.x, eye[2] - b.z);
  for (const { o, d } of near(b)) {
    if (d > reach) break; // farther off than whoever looks
    if (meets(o, eye, v, 0.05) < 0.995) return false;
  }
  for (const s of SPOTS) {
    if (s.id === "castle" && b.part === "castle") continue;
    const r = s.room ? s.room * 0.85 : 19;
    // Where the look is within its round, and whether it is low enough there: a look that comes in over the
    // top and goes out through the side still meets it.
    const [x, z] = [eye[0] - s.x, eye[2] - s.z];
    const a = v[0] ** 2 + v[2] ** 2 || 1;
    const half = (x * v[0] + z * v[2]) / a;
    const det = half * half - (x * x + z * z - r * r) / a;
    if (det <= 0) continue;
    const [k0, k1] = [
      Math.max(0, -half - Math.sqrt(det)),
      Math.min(1, -half + Math.sqrt(det)),
    ];
    if (k0 >= k1) continue;
    const [y0, y1] = [eye[1] + v[1] * k0, eye[1] + v[1] * k1];
    if (
      Math.max(y0, y1) > s.y - 4 &&
      Math.min(y0, y1) < s.y + s.tall + grown(s.id)
    )
      return false;
  }
  return ends(eye, [v[0] / l, v[1] / l, v[2] / l], l - 0.7) === Infinity;
};
/** Whether no building stands between the two, for somebody in the street. */
export const inSight = (eye: P3, point: P3) => {
  const v: P3 = [point[0] - eye[0], point[1] - eye[1], point[2] - eye[2]];
  return BUILDINGS.every((b) => meets(b, eye, v) >= 1);
};
/** Whether the railway crosses in front of a point. */
const behindRails = (eye: P3, p: P3) => {
  const v = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
  const all = v[0] ** 2 + v[1] ** 2 + v[2] ** 2;
  for (let i = 0; i < RAIL.length; i += 5) {
    const r = RAIL[i];
    const [x, y, z] = [r.x - eye[0], r.y - 0.6 - eye[1], r.z - eye[2]];
    const k = (x * v[0] + y * v[1] + z * v[2]) / all;
    if (k <= 0 || k >= 1) continue;
    if (Math.hypot(v[0] * k - x, v[1] * k - y, v[2] * k - z) < 2) return true;
  }
  return false;
};
/** Whether a slim tower on the corner of a house near by stands in front of a point. */
const behindSpire = (b: Building, eye: P3, p: P3) => {
  const v = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
  const all = v[0] ** 2 + v[2] ** 2 || 1;
  return near(b).some(({ o, d }) => {
    if (d > 40) return false;
    if (!o.house?.spire) return false;
    const [x, , z] = onBuilding(
      o,
      o.house.spire * (o.w / 2 - 0.5),
      0,
      o.d / 2 - 0.5,
    );
    const k = ((x - eye[0]) * v[0] + (z - eye[2]) * v[2]) / all;
    if (k <= 0 || k >= 1) return false;
    const off = Math.hypot(eye[0] + v[0] * k - x, eye[2] + v[2] * k - z);
    return off < 1.1 && eye[1] + v[1] * k < o.y + o.house.high * 1.3 + 4;
  });
};
/** A point on it: right, up from its foot, and out, in its own directions. */
export const onBuilding = (
  b: Building,
  right: number,
  up: number,
  out: number,
): P3 => [
  b.x + Math.cos(b.face) * right + Math.sin(b.face) * out,
  b.y + up,
  b.z - Math.sin(b.face) * right + Math.cos(b.face) * out,
];
/** Whether something as big as a wall would fill the picture from there. */
const crowded = (b: Building, eye: P3) =>
  (Math.abs(from(eye[0], eye[2]).d - WALL) < 5 && eye[1] < 26) ||
  near(b).some(
    ({ o, d }) =>
      d < 60 &&
      eye[1] < o.y + o.tall + 3 &&
      Math.hypot(o.x - eye[0], o.z - eye[2]) < Math.hypot(o.w, o.d) / 2 + 2,
  ) ||
  SPOTS.some(
    (s) =>
      s.room > 0 &&
      eye[1] < s.y + s.tall + 5 &&
      Math.hypot(s.x - eye[0], s.z - eye[2]) < s.room + 5,
  );
/** From where a building shows best: how far to the side of its front, how much down, how far off.
 * On a flight it is `off` times as far, and looked at from over the roofs: at least `least` down. */
export const viewOf = (
  b: Building,
  off = 1,
  least = 0,
  grown: (id: string) => number = () => 0,
) => {
  const aim = onBuilding(b, 0, b.tall * 0.45, 0);
  const far = Math.max(24, b.tall * 2.6) * off;
  const points: [P3, number][] = [
    [onBuilding(b, 0, Math.min(2.4, b.tall * 0.3), b.d / 2 + 0.1), 3],
    [onBuilding(b, -b.w * 0.35, Math.min(2.4, b.tall * 0.3), b.d / 2 + 0.1), 1],
    [onBuilding(b, b.w * 0.35, Math.min(2.4, b.tall * 0.3), b.d / 2 + 0.1), 1],
    [onBuilding(b, 0, b.tall * 0.65, b.d / 2 + 0.1), 3],
    [onBuilding(b, 0, b.tall * 0.95, 0), 2],
  ];
  let best = { side: -0.3, down: Math.max(0.5, least), far, score: -Infinity };
  for (const down of [0.24, 0.4, 0.58, 0.78, 1, 1.2].filter((x) => x >= least))
    for (const side of [
      -0.25, 0.25, -0.6, 0.6, -0.95, 0.95, -1.7, 1.7, -2.5, 2.5, 3.1,
    ]) {
      const yaw = b.face + side;
      const eye: P3 = [
        aim[0] + Math.sin(yaw) * Math.cos(down) * far,
        aim[1] + Math.sin(down) * far,
        aim[2] + Math.cos(yaw) * Math.cos(down) * far,
      ];
      const seen = points.reduce(
        (n, [p, k]) =>
          n +
          (seenFrom(b, eye, p, grown)
            ? behindRails(eye, p) || behindSpire(b, eye, p)
              ? k * 0.4
              : k
            : 0),
        0,
      );
      // A view that shows nothing of it is never the best, however low and straight it is.
      const score =
        seen -
        (seen ? 0 : 10) -
        down * 1.5 -
        Math.abs(side) * 0.6 -
        (crowded(b, eye) ? 5 : 0);
      if (score > best.score) best = { side, down, far, score };
    }
  return { aim, ...best };
};

/**
 * The building a look (of length one) meets first, unless the rock, the wall or something at `before`
 * is nearer. The castle's own are only told apart from near by: `inside` says so.
 */
export const pick = (
  eye: P3,
  dir: P3,
  before: number,
  inside: boolean,
): Building | null => {
  let [found, at]: [Building | null, number] = [null, Infinity];
  for (const b of BUILDINGS) {
    if (b.part === "castle" && !inside) continue;
    const t = meets(b, eye, dir);
    if (t < at) [found, at] = [b, t];
  }
  // The castle's towers stand within the round of the castle itself.
  if (!found || (found.part !== "castle" && at >= before)) return null;
  return found.part === "castle" || ends(eye, dir, at - 1) === Infinity
    ? found
    : null;
};

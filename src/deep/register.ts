/**
 * Every building of the city by name: what it is, what is done there, where it stands and how big it is.
 * Where they stand comes from `plan.ts`, what they are called from `names.ts`. Nothing here draws.
 */
import type { Box } from "./base";
import { PLACE_FLOORS, ROLES, type Role } from "./floors";
import { CLIFF_HOUSES, HOUSES, TALL } from "./names";
import { TROUGHS } from "./lava";
import {
  CLIFFS,
  houseFloors,
  houseOn,
  footOf,
  LANDMARKS,
  landmarkFloors,
  LOTS,
  RINGS,
  rowsIn,
  type House,
  type Lot,
} from "./plan";
import {
  cave,
  DISTRICTS,
  districtAt,
  from,
  ground,
  rim,
  FALL_TOP,
  ROOF,
  SHAFT,
  SPOTS,
  type Folk,
} from "./stone";

export interface Building extends Box {
  id: string;
  name: string;
  /** what it is: a bakery, a home, a lodge */
  kind: string;
  role: Role;
  folk: Folk;
  about: string;
  /** which part of the city, one of `PARTS` */
  part: string;
  where: string;
  /** its foot, and how tall it is */
  y: number;
  tall: number;
  /** how many it has, one for every row of windows from the street up */
  floors: number;
  tower?: boolean;
  /** lava from the trough beside it comes in: the id of its node in `lava.ts` */
  tap?: string;
  /** what the house looks like, for those that have a lot in the streets */
  house?: House;
}
export const PART_NAMES: Record<string, string> = {
  ...{ haggle: "The Haggle", ticker: "The Ticker", anvil: "The Anvil" },
  ...{ crown: "The Crown", slab: "The Slab", rattle: "The Rattle" },
  cliffs: "The cliff ends",
};
export const PARTS: readonly { id: string; name: string }[] = [
  ...DISTRICTS.map((d) => ({ id: d.id, name: PART_NAMES[d.id] })),
  { id: "cliffs", name: PART_NAMES.cliffs },
];
/** From the hole out. */
export const STREETS = [
  ...["The Lip", "Hot Row", "Cinder Row", "Ladle Street"],
  ...["Soup Street", "Rivet Row", "Barrow Round", "Mind-the-Edge"],
] as const;
/** Words worth looking for, without marks or capitals. */
export const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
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
/** Fed with lava, a shop front on the street, or neither: that is what a passer-by can tell. */
export type Form = "works" | "shop" | "home";
export const formOf = (l: Lot, h: House): Form =>
  l.tap ? "works" : h.shop ? "shop" : "home";
interface Name {
  id: string;
  name: string;
  kind: string;
  role: Role;
  about: string;
}
const read = (text: string): Name[] =>
  text
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      const [name, kind, role, about] = l.split("|").map((x) => x.trim());
      if (!(ROLES as readonly string[]).includes(role))
        throw new Error(`${name} has no role the rules know: ${role}`);
      const id = plain(name).replace(/ /g, "-");
      return { id, name, kind, role: role as Role, about };
    });
type Stand = Omit<Building, "id" | "name" | "kind" | "role" | "about">;

/** Where every building stands, by the list its name comes from. The lists in `names.ts` have the same keys. */
export const STANDS: readonly { key: string; stands: Stand[] }[] = (() => {
  const all = new Map<string, Stand[]>();
  const put = (key: string, s: Stand) =>
    void all.set(key, [...(all.get(key) ?? []), s]);
  for (const l of [...LOTS].sort(
    (a, b) => STREETS.indexOf(streetOf(a)) - STREETS.indexOf(streetOf(b)),
  )) {
    const D = districtAt(l.turn);
    const house = houseOn(l);
    const { x, z, w, d, face, folk, tap } = l;
    put(`${D.id} ${folk} ${formOf(l, house)}`, {
      ...{ x, z, w, d, face, folk, tap, y: house.y, house },
      tall: house.high + Math.min(w, d) * 0.5,
      floors: houseFloors(house),
      part: D.id,
      where: `${streetOf(l)}, ${PART_NAMES[D.id]}`,
    });
  }
  for (const l of LANDMARKS) {
    const D = districtAt(l.turn);
    put("tall", {
      ...{ x: l.x, z: l.z, w: l.w, d: l.d, face: l.face, folk: l.folk },
      ...{ y: footOf(l), tall: l.high * 1.1, floors: landmarkFloors(l) },
      ...{ tower: true, part: D.id },
      where: `${streetOf(l)}, ${PART_NAMES[D.id]}`,
    });
  }
  for (const c of CLIFFS)
    put("cliffs", {
      ...{ x: c.x, z: c.z, w: c.w, d: c.d, face: c.face, folk: c.folk },
      ...{ y: c.y, tall: c.high + 1, floors: rowsIn(c.high - 0.3) },
      part: "cliffs",
      where: `Across bridge ${c.bridge + 1}, on the cavern wall`,
    });
  return [...all].map(([key, stands]) => ({ key, stands }));
})();
export const BUILDINGS: readonly Building[] = STANDS.flatMap(
  ({ key, stands }) => {
    const [part, folk, form] = key.split(" ");
    const names = read(
      key === "tall"
        ? TALL
        : key === "cliffs"
          ? CLIFF_HOUSES
          : (HOUSES[part]?.[`${folk} ${form}`] ?? ""),
    );
    if (names.length < stands.length && names.length)
      throw new Error(`${key}: ${names.length} names for ${stands.length}`);
    return stands.map((s, i): Building => {
      const n = names[i] ?? {
        id: `${key.replace(/ /g, "-")}-${i + 1}`,
        ...{ name: `${key} ${i + 1}`, kind: "House", about: "" },
        role: "home" as const,
      };
      return { ...n, ...s };
    });
  },
);
export const BUILDING: Readonly<Record<string, Building>> = Object.fromEntries(
  BUILDINGS.map((b) => [b.id, b]),
);
/** What the city's rules are told of each: `dev/deep-houses.mjs` writes it to `deep_houses.json`. */
export const asData = () =>
  BUILDINGS.map((b) => [
    ...[b.id, b.name, b.kind, b.role, b.folk, b.part, b.where],
    ...[Math.round(b.x), Math.round(b.z), b.floors, b.tap ?? ""],
  ]);
export const spotsAsData = () =>
  Object.fromEntries(
    SPOTS.map((s) => [
      s.id,
      [
        Math.round(s.x),
        Math.round(s.z),
        PLACE_FLOORS[s.id]?.length ?? 1,
        s.folk,
      ],
    ]),
  );
/** The nearest others, for whoever is walking by. */
export const nextTo = (b: Building, many = 3) =>
  BUILDINGS.filter((o) => o !== b && o.part === b.part)
    .map((o) => ({ o, d: Math.hypot(o.x - b.x, o.z - b.z) }))
    .sort((p, q) => p.d - q.d)
    .slice(0, many)
    .map((x) => x.o);
/** Every word has to be somewhere in it. Those with it in their name come first. */
export const find = (words: string): Building[] => {
  const want = plain(words).split(" ").filter(Boolean);
  if (!want.length) return [];
  const rank = (b: Building) => {
    const [name, rest] = [
      plain(b.name),
      plain(`${b.kind} ${b.folk} ${b.where} ${b.about}`),
    ];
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
/** How far along a look (of length one) the stone or the roof ends it, up to `most`. */
export const ends = (o: P3, dir: P3, most: number): number => {
  // The overview eye is outside the cutaway. Ignore the near wall until
  // the ray enters the cave, but keep the far wall and roof opaque.
  let entered = false;
  for (let t = 0; t < most; t += 1) {
    const [x, y, z] = [o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t];
    const radius = Math.hypot(x, z);
    const outside =
      radius <= SHAFT
        ? y > FALL_TOP + 20
        : y >= ROOF || radius >= cave(Math.atan2(x, z), y);
    if (outside) {
      if (entered) return t;
      continue;
    }
    entered = true;
    if (y > 60) continue;
    const { out, a } = from(x, z);
    if (out > 0 && Math.hypot(x, z) < rim(a) && y < ground(x, z) - 0.6)
      return t;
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
/** Whether a point of a building can be seen from there. */
export const seenFrom = (b: Building, eye: P3, point: P3) => {
  const v: P3 = [point[0] - eye[0], point[1] - eye[1], point[2] - eye[2]];
  const l = Math.hypot(...v);
  const reach = Math.hypot(eye[0] - b.x, eye[2] - b.z);
  for (const { o, d } of near(b)) {
    if (d > reach) break; // farther off than whoever looks
    if (meets(o, eye, v, 0.05) < 0.995) return false;
  }
  for (const s of SPOTS) {
    if (!s.room) continue;
    const r = s.room * 0.8;
    const [x, z] = [s.x - eye[0], s.z - eye[2]];
    const k = Math.min(
      1,
      Math.max(0, (x * v[0] + z * v[2]) / (v[0] ** 2 + v[2] ** 2 || 1)),
    );
    const y = eye[1] + v[1] * k;
    if (
      Math.hypot(v[0] * k - x, v[2] * k - z) < r &&
      y > s.y &&
      y < s.y + s.tall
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
/** Whether a trough of lava crosses in front of a point. */
const HOT = TROUGHS.flatMap((r) => r.pts.filter((_, i) => i % 2 === 0));
const behindTrough = (eye: P3, p: P3) => {
  const v = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
  const all = v[0] ** 2 + v[1] ** 2 + v[2] ** 2;
  for (const p0 of HOT) {
    const [x, y, z] = [p0[0] - eye[0], p0[1] - 0.6 - eye[1], p0[2] - eye[2]];
    const k = (x * v[0] + y * v[1] + z * v[2]) / all;
    if (k <= 0 || k >= 1) continue;
    if (Math.hypot(v[0] * k - x, v[1] * k - y, v[2] * k - z) < 1.6) return true;
  }
  return false;
};
/** Whether a stack or a turret on the corner of a house near by stands in front of a point. */
const behindStack = (b: Building, eye: P3, p: P3) => {
  const v = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
  const all = v[0] ** 2 + v[2] ** 2 || 1;
  return near(b).some(({ o, d }) => {
    if (d > 40) return false;
    if (!o.house?.stack) return false;
    const [x, , z] = onBuilding(
      o,
      o.house.stack * (o.w / 2 - 0.5),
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
  Math.hypot(eye[0], eye[2]) > cave(Math.atan2(eye[0], eye[2]), eye[1]) - 4 ||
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
export const viewOf = (b: Building, off = 1, least = 0) => {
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
      const score =
        points.reduce(
          (n, [p, k]) =>
            n +
            (seenFrom(b, eye, p)
              ? behindTrough(eye, p) || behindStack(b, eye, p)
                ? k * 0.4
                : k
              : 0),
          0,
        ) -
        down * 1.5 -
        Math.abs(side) * 0.6 -
        (crowded(b, eye) ? 5 : 0);
      if (score > best.score) best = { side, down, far, score };
    }
  return { aim, ...best };
};

/** The building a look (of length one) meets first, unless the stone or something at `before` is nearer. */
export const pick = (eye: P3, dir: P3, before: number): Building | null => {
  let [found, at]: [Building | null, number] = [null, before];
  for (const b of BUILDINGS) {
    const t = meets(b, eye, dir);
    if (t < at) [found, at] = [b, t];
  }
  return found && ends(eye, dir, at - 1) === Infinity ? found : null;
};

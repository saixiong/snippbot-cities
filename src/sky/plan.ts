/**
 * Where everything in High Skerry stands. Numbers only: nothing here draws, so it can be tested.
 * One unit is about two metres. +y is up, and the city's front looks along +z.
 *
 * The city is measured from its castle: `turn` in degrees (0 is the front, 90 the right) and `out`,
 * from 0 at the inner wall to 1 at the edge of the rock.
 */
export type XZ = [number, number];

export const CASTLE: XZ = [0, -18];
export const WALL = 43; // the inner wall, from the castle
export const CRAG = 20;
const RAD = Math.PI / 180;

/** The same number for the same question, from 0 to 1. */
export const dice = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** How far the rock reaches from the middle of the island, by angle. */
export const rim = (a: number) =>
  103 +
  5 * Math.sin(3 * a + 0.8) +
  1.9 * Math.sin(7 * a + 2) +
  Math.sin(13 * a);

const STEPS = 720;
const EDGE = Array.from({ length: STEPS }, (_, i) => {
  const a = (i / STEPS) * Math.PI * 2;
  let d = 40;
  for (; d < 170; d += 0.25) {
    const x = CASTLE[0] + Math.sin(a) * d;
    const z = CASTLE[1] + Math.cos(a) * d;
    if (Math.hypot(x, z) > rim(Math.atan2(x, z))) break;
  }
  return d;
});
/** From the castle to the edge of the rock, in radians round. */
export const edge = (a: number) => {
  const i = (((a / (Math.PI * 2)) % 1) + 1) * STEPS;
  const j = Math.floor(i);
  const f = i - j;
  return EDGE[j % STEPS] * (1 - f) + EDGE[(j + 1) % STEPS] * f;
};
export const at = (turn: number, out: number): XZ => {
  const a = turn * RAD;
  const d = WALL + out * (edge(a) - WALL);
  return [CASTLE[0] + Math.sin(a) * d, CASTLE[1] + Math.cos(a) * d];
};
export const from = (x: number, z: number) => {
  const dx = x - CASTLE[0];
  const dz = z - CASTLE[1];
  const a = Math.atan2(dx, dz);
  const d = Math.hypot(dx, dz);
  return { d, a, turn: a / RAD, out: (d - WALL) / (edge(a) - WALL) };
};
/** How high the ground is. */
export const ground = (x: number, z: number): number => high(from(x, z));
/** The same for who has measured it from the castle already. */
export const high = ({ d, a, out }: Pick<ReturnType<typeof from>, "d" | "a" | "out">): number => {
  if (d < WALL) {
    const noble = 13 + 4 * smooth(41, 25, d);
    return noble + 10 * smooth(CRAG + 1, CRAG - 2.5, d);
  }
  const hill = 11.5 * (1 - smooth(-0.15, 0.95, out));
  const lumps = Math.sin(a * 5 + 1) * Math.sin(out * 4) * 1.1;
  return hill + lumps * smooth(0, 0.2, out) * smooth(1, 0.75, out);
};

export interface District {
  id: string;
  name: string;
  /** degrees, from and to */
  span: [number, number];
  roof: string;
  /** a second roof colour */
  odd: string;
  wall: string;
  /** how tall houses are, least and most */
  high: [number, number];
}
/** Going round from the front, clockwise as seen from above. */
export const DISTRICTS: readonly District[] = [
  {
    id: "parade",
    name: "Oddments Row",
    span: [-24, 24],
    roof: "#8e9dba",
    odd: "#6f7fa6",
    wall: "#dfe4ee",
    high: [6, 12],
  },
  {
    id: "lantern",
    name: "Lantern Rise",
    span: [24, 62],
    roof: "#86688f",
    odd: "#a07a8c",
    wall: "#e8e0e4",
    high: [6, 13],
  },
  {
    id: "works",
    name: "The Works",
    span: [62, 132],
    roof: "#7d8a90",
    odd: "#a9795a",
    wall: "#c3cad4",
    high: [5, 10],
  },
  {
    id: "steps",
    name: "The Steps",
    span: [132, 212],
    roof: "#7788a8",
    odd: "#8f98ad",
    wall: "#dde1ea",
    high: [4.5, 9],
  },
  {
    id: "green",
    name: "Aldergreen",
    span: [-148, -78],
    roof: "#6f9488",
    odd: "#8aa79a",
    wall: "#dfe7e4",
    high: [4, 7.5],
  },
  {
    id: "bath",
    name: "Bathside",
    span: [-78, -24],
    roof: "#5f9aa6",
    odd: "#7fb4b8",
    wall: "#e4edf0",
    high: [5, 10.5],
  },
];
export const districtAt = (turn: number): District => {
  const t = ((turn % 360) + 360) % 360;
  return (
    DISTRICTS.find(({ span: [a, b] }) =>
      [t, t - 360].some((x) => x >= a && x < b),
    ) ?? DISTRICTS[0]
  );
};

export interface Spot {
  id: string;
  x: number;
  z: number;
  /** the height of its floor */
  y: number;
  /** which way it looks, in radians round */
  face: number;
  /** nothing else is built this near */
  room: number;
  /** its height, for the name over it */
  tall: number;
  /** where people stand, in its own directions: right, up, out */
  stand: [number, number, number];
  /** how far off the camera is when it is looked at, how much it looks down, from which side, and how much higher */
  view: [number, number, number?, number?];
  colour: string;
}
const spot = (
  id: string,
  turn: number,
  out: number,
  room: number,
  tall: number,
  colour: string,
  stand: Spot["stand"],
  view: Spot["view"],
  more: Partial<Spot> = {},
): Spot => {
  const [x, z] = at(turn, out);
  return {
    id,
    x,
    z,
    y: ground(x, z),
    face: from(x, z).a,
    room,
    tall,
    stand,
    view,
    colour,
    ...more,
  };
};
export const SPOTS: readonly Spot[] = [
  spot("castle", 0, 0, 0, 92, "#ffe3a1", [0, 0, 15.5], [232, 0.16, -0.3, 2], {
    x: CASTLE[0],
    z: CASTLE[1],
    y: 27,
    face: 0,
  }),
  spot("court", 19, -0.13, 6, 15, "#ffd98a", [0, 0, 6.2], [50, 0.74, 0.5]),
  spot("orrery", 0, 0.2, 8.5, 17, "#ffcf6a", [0, 0, 8], [48, 0.42]),
  spot("station", -1, 0.55, 8, 19, "#9ad7ff", [0, 0, 7.4], [54, 0.3]),
  spot("teapot", -15, 0.79, 7.6, 14, "#a9c4ff", [2, 0, 7], [40, 0.32]),
  spot("oddments", 14, 0.87, 7.6, 13, "#ffb3d1", [-1.5, 0, 7], [42, 0.34]),
  spot("ninefold", 37, 0.5, 9.4, 37, "#ffb27a", [0, 0, 9.6], [80, 0.24]),
  spot(
    "chandelier",
    27,
    1,
    5,
    6,
    "#ffc887",
    [0, 0, 0.5],
    [66, 0.03, -0.45, -9],
  ),
  spot("baths", -40, 0.5, 13, 17, "#7fe3ea", [0, 0, 7.6], [62, 0.44]),
  spot("steamhouse", -58, 0.84, 9, 19, "#f0b48a", [0, 0, 8], [52, 0.32]),
  spot(
    "landing",
    62,
    0.95,
    8.5,
    17,
    "#7cc4ff",
    [0, 0, 5.4],
    [60, 0.3, 0.35, -2],
  ),
  spot("kitchen", 80, 0.2, 7.4, 14, "#ff9f6b", [0, 0, 6.8], [46, 0.5, 0.75]),
  spot("cogworks", 97, 0.74, 8.4, 14, "#f0b45c", [0, 0, 7.6], [48, 0.36]),
  spot("engine", 119, 0.86, 9.6, 21, "#ffb784", [0, 0.3, 8.1], [60, 0.34]),
  spot("steps", 168, 0.76, 7.4, 15, "#b9b4d6", [0, 0, 7.4], [52, 0.4]),
  spot("windhouse", -159, 0.72, 5.6, 33, "#a9d4ff", [0, 0, 5.4], [70, 0.22]),
  spot("seedhouse", -132, 0.36, 7.2, 17, "#c9b2ff", [0, 0, 6.8], [48, 0.46]),
  spot("gardens", -108, 0.28, 11.4, 6, "#8ff5a8", [0, 0, 9.6], [48, 0.58]),
  spot("tree", -83, 0.84, 9.4, 33, "#6ee7b7", [0, 0, 8.6], [72, 0.24]),
  // From its right: from the left The Old Alder stands before it.
  spot("cistern", -74, 0.2, 8, 15, "#7cc4ff", [0, 0, 7.6], [48, 0.46, 0.3]),
];
export const SPOT: Readonly<Record<string, Spot>> = Object.fromEntries(
  SPOTS.map((s) => [s.id, s]),
);
/** A point of a place, given in its own directions, in the world. */
export const on = (
  s: Spot,
  right: number,
  up: number,
  out: number,
): [number, number, number] => [
  s.x + Math.cos(s.face) * right + Math.sin(s.face) * out,
  s.y + up,
  s.z - Math.sin(s.face) * right + Math.cos(s.face) * out,
];

// ── the railway ──────────────────────────────────────────────────────
export const RAIL_N = 1440;
export const CLEAR = 9.5; // how far over the street the rails are, at least
const railOut = (turn: number) => {
  const a = turn * RAD;
  return (
    0.55 +
    0.13 * Math.sin(3 * a + 0.2) +
    0.11 * Math.sin(2 * a) -
    0.05 * Math.cos(5 * a - 0.4) * Math.sin(a)
  );
};
export interface RailPoint {
  x: number;
  y: number;
  z: number;
}
/** The rails, closed, in steps of the same length. */
export const RAIL: readonly RailPoint[] = (() => {
  const raw: RailPoint[] = [];
  for (let i = 0; i < 720; i++) {
    const [x, z] = at(i / 2, railOut(i / 2));
    raw.push({ x, z, y: ground(x, z) + CLEAR + 1 });
  }
  // The rails don't follow every bump.
  for (let n = 0; n < 60; n++)
    for (let i = 0; i < 720; i++)
      raw[i].y = Math.max(
        ground(raw[i].x, raw[i].z) + CLEAR,
        (raw[(i + 719) % 720].y + raw[i].y * 2 + raw[(i + 1) % 720].y) / 4,
      );
  const long = raw.map((p, i) => {
    const q = raw[(i + 1) % 720];
    return Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
  });
  const all = long.reduce((a, b) => a + b, 0);
  const out: RailPoint[] = [];
  let i = 0;
  let gone = 0;
  for (let n = 0; n < RAIL_N; n++) {
    const want = (n / RAIL_N) * all;
    while (gone + long[i] < want) gone += long[i++];
    const f = (want - gone) / long[i];
    const [p, q] = [raw[i], raw[(i + 1) % 720]];
    out.push({
      x: p.x + (q.x - p.x) * f,
      y: p.y + (q.y - p.y) * f,
      z: p.z + (q.z - p.z) * f,
    });
  }
  return out;
})();
export const RAIL_LONG = RAIL.reduce((sum, p, i) => {
  const q = RAIL[(i + 1) % RAIL_N];
  return sum + Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
}, 0);
/** Where the rails are after so many units, and which way they go. */
export const rail = (s: number) => {
  const f = ((((s / RAIL_LONG) % 1) + 1) % 1) * RAIL_N;
  const i = Math.floor(f) % RAIL_N;
  const p = RAIL[i];
  const q = RAIL[(i + 1) % RAIL_N];
  const t = f - Math.floor(f);
  const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
  return {
    x: p.x + (q.x - p.x) * t,
    y: p.y + (q.y - p.y) * t,
    z: p.z + (q.z - p.z) * t,
    dx: (q.x - p.x) / l,
    dz: (q.z - p.z) / l,
    up: (q.y - p.y) / l,
  };
};
export const railNear = (x: number, z: number) => {
  let best = Infinity;
  for (let i = 0; i < RAIL_N; i += 4)
    best = Math.min(best, (RAIL[i].x - x) ** 2 + (RAIL[i].z - z) ** 2);
  return Math.sqrt(best);
};

// ── the river ────────────────────────────────────────────────────────
/** From the inner wall down to the edge, where it falls. */
export const RIVER: readonly XZ[] = Array.from({ length: 41 }, (_, i) => {
  const u = i / 40;
  return at(-25.5 + 3 * Math.sin(u * 7) * u + 1.2 * Math.sin(u * 15), u * 1.0);
});
export const riverNear = (x: number, z: number) => {
  let best = Infinity;
  for (let i = 0; i < 40; i++) {
    const [a, b] = [RIVER[i], RIVER[i + 1]];
    const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    const t = clamp(
      ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / l,
    );
    best = Math.min(
      best,
      (a[0] + (b[0] - a[0]) * t - x) ** 2 + (a[1] + (b[1] - a[1]) * t - z) ** 2,
    );
  }
  return Math.sqrt(best);
};

// ── footprints ───────────────────────────────────────────────────────
/** What a building covers: `w` across the way it looks, `d` along it. */
export interface Box {
  x: number;
  z: number;
  face: number;
  w: number;
  d: number;
}
export const corners = (b: Box): XZ[] =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => {
    const [r, o] = [(i * b.w) / 2, (j * b.d) / 2];
    return [
      b.x + Math.cos(b.face) * r + Math.sin(b.face) * o,
      b.z - Math.sin(b.face) * r + Math.cos(b.face) * o,
    ];
  });
/** From a point to the nearest wall. Inside it is 0. */
export const reach = (b: Box, x: number, z: number) => {
  const [dx, dz] = [x - b.x, z - b.z];
  const r = Math.cos(b.face) * dx - Math.sin(b.face) * dz;
  const o = Math.sin(b.face) * dx + Math.cos(b.face) * dz;
  return Math.hypot(
    Math.max(0, Math.abs(r) - b.w / 2),
    Math.max(0, Math.abs(o) - b.d / 2),
  );
};
/** How deep two buildings stand in each other. Below 0 they don't. */
export const overlap = (a: Box, b: Box) => {
  const [A, B] = [corners(a), corners(b)];
  let least = Infinity;
  for (const f of [a.face, b.face])
    for (const [ux, uz] of [
      [Math.cos(f), -Math.sin(f)],
      [Math.sin(f), Math.cos(f)],
    ]) {
      const p = A.map((c) => c[0] * ux + c[1] * uz);
      const q = B.map((c) => c[0] * ux + c[1] * uz);
      least = Math.min(
        least,
        Math.min(Math.max(...p), Math.max(...q)) -
          Math.max(Math.min(...p), Math.min(...q)),
      );
    }
  return least;
};

// ── streets and houses ───────────────────────────────────────────────
export const RINGS = [
  0.03, 0.155, 0.285, 0.415, 0.545, 0.675, 0.805, 0.925,
] as const;
export const STREET = 2.3;
export const AVENUES = [0, 45, 90, 135, 180, -135, -90, -45] as const;
export const AVENUE = 4.6;
/** half of the street under the rails */
export const UNDER = 1.7;
export interface Lane {
  turn: number;
  from: number;
  to: number;
  wide: number;
}
export interface Lot extends Box {
  /** any number, for what kind of house it is */
  seed: number;
  turn: number;
  out: number;
  /** the rails go by, so it stays low */
  low: boolean;
}
/** One tall tower for every part of the city, on a block of its own among the houses. */
export interface Landmark extends Box {
  /** of the tower */
  r: number;
  high: number;
  spire: number;
  seed: number;
}
export const LANES: Lane[] = AVENUES.map((turn) => ({
  turn,
  from: 0,
  to: 0.97,
  wide: AVENUE,
}));
export const LOTS: Lot[] = [];
export const LANDMARKS: Landmark[] = [];
/** Which way a house on a ring street looks: straight out from the street, which isn't a circle. */
const outward = (turn: number, out: number) => {
  const [a, b] = [at(turn - 0.4, out), at(turn + 0.4, out)];
  return Math.atan2(a[1] - b[1], b[0] - a[0]);
};
/** How far a building stands on the ring streets. Below 0 it doesn't. */
export const onRings = (b: Box) => {
  const c = corners(b);
  let most = -Infinity;
  for (let i = 0; i < 4; i++)
    for (const f of [0, 0.25, 0.5, 0.75]) {
      const q = c[(i + 1) % 4];
      const p = from(
        c[i][0] + (q[0] - c[i][0]) * f,
        c[i][1] + (q[1] - c[i][1]) * f,
      );
      for (const r of RINGS)
        most = Math.max(
          most,
          STREET / 2 - Math.abs(p.out - r) * (edge(p.a) - WALL),
        );
    }
  return most;
};
/** How far it stands on the lanes and avenues. */
export const onLanes = (b: Box) => {
  const { out } = from(b.x, b.z);
  let most = -Infinity;
  for (const l of LANES) {
    if (out < l.from - 0.08 || out > l.to + 0.08) continue;
    for (let u = l.from; u <= l.to; u += 0.01)
      most = Math.max(most, l.wide / 2 - reach(b, ...at(l.turn, u)));
  }
  return most;
};
/** From the rails to its nearest wall. */
export const railTo = (b: Box) => {
  let best = Infinity;
  for (let i = 0; i < RAIL_N; i += 2)
    best = Math.min(best, reach(b, RAIL[i].x, RAIL[i].z));
  return best;
};
/** How far from the middle of the track its legs stand. */
export const FOOT = 1.75;
/** Where somebody on a ring street walks: along it, and round the edge of any square it crosses. */
export const stroll = (turn: number, out: number): XZ => {
  const [x, z] = at(turn, out);
  for (const s of SPOTS) {
    if (!s.room) continue;
    const [dx, dz] = [x - s.x, z - s.z];
    const R = s.room;
    if (dx * dx + dz * dz >= R * R) continue;
    const [sin, cos] = [Math.sin(s.face), Math.cos(s.face)];
    const along = cos * dx - sin * dz;
    const far = sin * dx + cos * dz;
    const here = from(s.x, s.z);
    const deep = edge(here.a) - WALL;
    // On the side the street is, unless that is over the edge or through the wall.
    const side =
      here.out + (R + 1) / deep > 0.985
        ? -1
        : here.out - (R + 1) / deep < 0
          ? 1
          : out < here.out
            ? -1
            : 1;
    // Past the front of it there is room to go straight on.
    if (side * (out - here.out) * deep < -R * 0.65) continue;
    const half = Math.sqrt(R * R - far * far);
    const a = (along / half) * Math.acos(clamp((side * far) / R, -1, 1));
    const [r, o] = [Math.sin(a) * R, Math.cos(a) * R * side];
    return [s.x + cos * r + sin * o, s.z - sin * r + cos * o];
  }
  return [x, z];
};
/** Where the promenade runs, inside the wall at the edge. */
export const EDGE_WALK = 0.975;
/** A pair of legs the railway stands on: where along it, the one after it, and both feet. */
export interface Pier {
  i: number;
  next: number;
  feet: readonly [XZ, XZ];
}
/** On clear ground: nobody walks into one, and houses are built round them. */
export const PIERS: readonly Pier[] = (() => {
  const walks = [...RINGS, EDGE_WALK].flatMap((out) =>
    Array.from({ length: 1440 }, (_, i) => stroll(i / 4, out)),
  );
  const all: Pier[] = [];
  for (let want = 0; want < RAIL_N; want += 30) {
    // Only who passes near here matters: a leg moves under 5 along the track, and stands 2 off it.
    const [cx, cz] = [RAIL[want].x, RAIL[want].z];
    const by = walks.filter(
      ([a, b]) => Math.abs(a - cx) < 10 && Math.abs(b - cz) < 10,
    );
    let best: { i: number; feet: readonly [XZ, XZ]; room: number } | null =
      null;
    for (let n = 0; n < 75 && !(best && best.room >= 0); n++) {
      const j = n % 25;
      const wide = FOOT + [0, -0.3, 0.45][Math.floor(n / 25)];
      const i = (want + (j % 2 ? -1 : 1) * Math.ceil(j / 2) + RAIL_N) % RAIL_N;
      const [p, q] = [RAIL[i], RAIL[(i + 1) % RAIL_N]];
      const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const feet = [-wide, wide].map(
        (s): XZ => [p.x - ((q.z - p.z) / l) * s, p.z + ((q.x - p.x) / l) * s],
      ) as unknown as readonly [XZ, XZ];
      const room = Math.min(
        ...feet.flatMap(([x, z]) => [
          riverNear(x, z) - 2.3,
          ...SPOTS.filter((s) => s.room && s.id !== "station").map(
            (s) => Math.hypot(x - s.x, z - s.z) - s.room - 0.4,
          ),
          ...by.map(([a, b]) => Math.hypot(a - x, b - z) - 0.9),
        ]),
      );
      if (!best || room > best.room) best = { i, feet, room };
    }
    if (best) all.push({ i: best.i, next: 0, feet: best.feet });
  }
  all.forEach((p, n) => (p.next = all[(n + 1) % all.length].i));
  // The station carries its own piece of track.
  return all.filter(
    ({ i }) =>
      Math.hypot(SPOT.station.x - RAIL[i].x, SPOT.station.z - RAIL[i].z) >= 8,
  );
})();
/** How near anybody comes to the middle of a leg, which is 0.42 thick. */
export const BERTH = 0.7;
/** Where one of the crowd is: on their way as `stroll` has it, and round any leg they meet. */
export const walkAt = (turn: number, out: number): XZ => {
  const [x, z] = stroll(turn, out);
  for (const { feet } of PIERS)
    for (const [a, b] of feet) {
      const d = Math.hypot(x - a, z - b);
      if (d < BERTH && d > 0)
        return [a + ((x - a) / d) * BERTH, b + ((z - b) / d) * BERTH];
    }
  return [x, z];
};
/** From the nearest foot of the railway to a building. */
export const footTo = (b: Box) => {
  let best = Infinity;
  for (const { feet } of PIERS)
    for (const [x, z] of feet)
      if (Math.abs(x - b.x) + Math.abs(z - b.z) < best + b.w + b.d)
        best = Math.min(best, reach(b, x, z));
  return best;
};
(() => {
  let n = 1;
  const free = (b: Box) =>
    SPOTS.every((s) => !s.room || reach(b, s.x, s.z) > s.room) &&
    corners(b).every(([x, z]) => riverNear(x, z) > 2.3) &&
    footTo(b) > 0.55;
  // The lanes first: whatever is built later keeps off them.
  const blocks: { u0: number; u1: number; cuts: number[] }[] = [];
  for (let band = 0; band < RINGS.length - 1; band++) {
    const [u0, u1] = [RINGS[band], RINGS[band + 1]];
    for (let k = 0; k < AVENUES.length; k++) {
      const [t0, t1] = [k * 45, k * 45 + 45];
      const [mx, mz] = at(t0 + 22.5, (u0 + u1) / 2);
      const far = Math.hypot(mx - CASTLE[0], mz - CASTLE[1]);
      const many = Math.max(1, Math.round((far * 45 * RAD) / 19));
      const cuts = [t0];
      for (let b = 1; b < many; b++) {
        const turn = t0 + ((b + (dice(n++) - 0.5) * 0.35) / many) * 45;
        cuts.push(turn);
        LANES.push({ turn, from: u0, to: u1, wide: 1.9 });
      }
      cuts.push(t1);
      blocks.push({ u0, u1, cuts });
    }
  }
  // Then the landmarks, each as near to where it is wanted as there is room.
  for (const [turn, out, r, high, spire] of [
    [9, 0.35, 2, 21, 13],
    [47.5, 0.72, 1.8, 19, 12],
    [-31, 0.74, 1.9, 18, 12],
    [109, 0.35, 1.9, 19, 12],
    [148, 0.42, 1.6, 20, 12],
    [-93, 0.55, 1.7, 17, 11],
    [25, 0.16, 1.7, 20, 12],
    [-12, 0.42, 1.6, 17, 11],
    [62, 0.55, 1.6, 16, 10],
    [-52, 0.22, 1.7, 18, 12],
  ]) {
    const want = at(turn, out);
    let best: { b: Box; d: number } | null = null;
    for (let i = 0; i < 2 * (RINGS.length - 1); i++)
      for (let t = turn - 20; t <= turn + 20; t += 0.5) {
        // Where the bands are narrow, on a smaller foot.
        const j = i % (RINGS.length - 1);
        const foot = r * (i === j ? 2.6 : 2.3);
        const mid = (RINGS[j] + RINGS[j + 1]) / 2;
        const [x, z] = at(t, mid);
        const d = Math.hypot(x - want[0], z - want[1]);
        if (best && d >= best.d) continue;
        const b = { x, z, w: foot, d: foot, face: outward(t, mid) };
        if (
          free(b) &&
          railTo(b) > UNDER + 1.6 &&
          onRings(b) < 0 &&
          onLanes(b) < 0 &&
          LANDMARKS.every((l) => Math.hypot(l.x - x, l.z - z) > 13)
        )
          best = { b, d };
      }
    if (best) LANDMARKS.push({ ...best.b, r, high, spire, seed: turn });
  }
  for (const { u0, u1, cuts } of blocks)
    for (let b = 0; b < cuts.length - 1; b++) {
      const deep = (u1 - u0) * (edge((cuts[b] + 5) * RAD) - WALL) - STREET;
      const rows = deep > 6.2 ? 2 : 1;
      for (let row = 0; row < rows; row++) {
        const back = row === 0 && rows === 2;
        const d = Math.min(5.4, deep / rows);
        const mid = edge(((cuts[b] + cuts[b + 1]) / 2) * RAD) - WALL;
        const r = WALL + (back ? u0 : u1) * mid + (back ? d / 2 : -d / 2);
        const gap = (w: number) => (w / 2 + 0.3) / r / RAD;
        const a = cuts[b] + gap(b === 0 ? AVENUE : 1.9);
        const z = cuts[b + 1] - gap(b === cuts.length - 2 ? AVENUE : 1.9);
        const wide = (z - a) * RAD * r;
        const count = Math.max(1, Math.round(wide / 3.35));
        const parts = Array.from(
          { length: count },
          () => 0.75 + dice(n++) * 0.5,
        );
        const sum = parts.reduce((p, q) => p + q, 0);
        let gone = 0;
        for (const part of parts) {
          const turn = a + ((gone + part / 2) / sum) * (z - a);
          gone += part;
          n++;
          const own = edge(turn * RAD) - WALL;
          // Where the full house doesn't fit, a smaller one does: it keeps its front on the street.
          for (const k of [1, 0.88, 0.76, 0.64, 0.52]) {
            const [w1, d1] = [(part / sum) * wide * k - 0.12, d * k - 0.2];
            const off = (STREET / 2 + 0.12 + d1 / 2) / own;
            const out = back ? u0 + off : u1 - off;
            const [x, zz] = at(turn, out);
            const box: Box = {
              x,
              z: zz,
              w: w1,
              d: d1,
              face: outward(turn, out) + (back ? Math.PI : 0),
            };
            if (Math.min(w1, d1) < 1.5) break;
            if (!free(box) || onRings(box) > 0.02 || onLanes(box) > 0.02)
              continue;
            // Right under the rails is a street.
            const near = railTo(box);
            if (near < UNDER) continue;
            if (
              [...LOTS, ...LANDMARKS].some(
                (l) =>
                  Math.hypot(l.x - x, l.z - zz) < 9 && overlap(l, box) > 0.02,
              )
            )
              continue;
            LOTS.push({ ...box, seed: n, turn, out, low: near < 3.4 });
            break;
          }
        }
      }
    }
})();

// ── on the castle's rock, measured from its middle ───────────────────
/** across, along, how thick, how high, and its spire. None is as tall as the keep. */
export const CASTLE_TOWERS: readonly [
  number,
  number,
  number,
  number,
  number,
][] = [
  [-8.6, -4, 2.7, 43, 16],
  [8.9, -5.5, 2.5, 49, 17],
  [0.5, -12.4, 3, 53, 18],
  [-11.6, 4.4, 2.1, 25, 11],
  [11.8, 3.6, 2.2, 29, 12],
  [-9.4, -11.2, 2, 31, 12],
  [9.8, -12, 1.9, 27, 11],
  [-14, -3.4, 1.6, 18, 9],
  [14.2, -3.2, 1.6, 20, 9],
  [-13.2, 9.4, 1.5, 13, 8],
  [13.2, 9.6, 1.5, 14, 8],
  [6.8, 1, 1.5, 36, 12],
  [-6.6, 1.2, 1.5, 32, 12],
  [-4.8, -9.6, 1.4, 41, 12],
  [5.6, -10, 1.3, 38, 12],
];
/** Homes along the inside of its wall, wherever no tower stands. */
export const CASTLE_HOMES: readonly Box[] = (() => {
  const all: Box[] = [];
  for (let t = 0; t < 360; t += 1) {
    const a = t * RAD;
    if (Math.abs(Math.sin(a)) < 0.4 && Math.cos(a) > 0) continue;
    const b = {
      x: Math.sin(a) * 15.4,
      z: Math.cos(a) * 15.4,
      w: 2.7,
      d: 2.4,
      face: a,
    };
    if (
      CASTLE_TOWERS.every(([x, z, r]) => reach(b, x, z) > r * 1.3) &&
      all.every((h) => overlap(h, b) < -0.1)
    )
      all.push(b);
  }
  return all;
})();
/** The foot and the tip of the tallest tower of the castle. */
export const KEEP_TOP: readonly [number, number] = [82, 119];

// ── what stands on a lot, for the drawing and for the register of buildings ──────────
export interface House {
  /** the lowest ground under it */
  y: number;
  high: number;
  /** a shop front, with an awning */
  shop: boolean;
  /** a slim tower on a corner of its front: on the right, the left, or none */
  spire: -1 | 0 | 1;
  /** how high its walls are: up to the setback, and over it, which is 0 for most */
  walls: [number, number];
}
/** One row of windows is one floor. */
export const ROW = 1.75;
/** How high each of the nine floors of the Ninefold is. */
export const NINE_HIGH = 3;
export const rowsIn = (high: number) => Math.max(1, Math.round(high / ROW));
/** The floors of a tower as `city.ts` draws it: its foot, once that is high enough for windows, its shaft and its gallery. */
export const towerFloors = (r: number, high: number) =>
  // Walls no higher than 1.2 have none.
  [high * 0.05, high * 0.04, high > 7 ? r * 1.05 : 0].reduce(
    (n, x) => n + (x > 1.2 ? rowsIn(x) : 0),
    rowsIn(high * 0.91 - r * 1.5),
  );
export const houseFloors = ({ shop, walls: [low, up] }: House) =>
  Number(shop) + rowsIn(low) + (up > 0 ? rowsIn(up) : 0);
/** How high the main block of a noble house is, and a home inside the castle's wall. */
export const nobleHigh = (seed: number) => 5 + dice(seed * 5.3 + 1) * 2.4;
export const courtHigh = (nth: number) => 3 + dice(nth) * 3;
export const houseOn = (l: Lot): House => {
  const D = districtAt(l.turn);
  const q = (n: number) => dice(l.seed * 3.7 + n);
  let high = D.high[0] + q(1) ** 1.25 * (D.high[1] - D.high[0]);
  high *= 1.22 - 0.36 * l.out;
  if (l.low) high = Math.min(high, 4 + q(2) * 1.6);
  const shop = l.out > 0.3 && q(6) > (D.id === "parade" ? 0.25 : 0.62);
  const h = high - (shop ? 1.9 : 0.3);
  const first = high > 7.5 && q(8) > 0.45 ? h * (0.52 + q(9) * 0.18) : h;
  return {
    walls: [first, h - first],
    y: Math.min(
      ...[-1, 1].flatMap((i) =>
        [-1, 1].map((j) => ground(l.x + (i * l.w) / 2, l.z + (j * l.d) / 2)),
      ),
    ),
    high,
    shop,
    // One house in five: together they are the skyline.
    spire:
      !l.low && q(30) > (D.id === "green" ? 0.88 : 0.79)
        ? q(32) > 0.5
          ? 1
          : -1
        : 0,
  };
};
/** The great houses inside the wall, in two rings, with room for Argent Court and the roads. */
export interface NobleLot extends Box {
  y: number;
  seed: number;
  size: number;
}
export const NOBLE_LOTS: readonly NobleLot[] = (() => {
  const all: NobleLot[] = [];
  const { court } = SPOT;
  let seed = 1;
  for (const [r, count, size] of [
    [37.4, 20, 1],
    [27.6, 14, 0.9],
  ])
    for (let i = 0; i < count; i++) {
      seed++;
      const t = ((i + 0.5) / count) * 360;
      const a = t * RAD;
      const [x, z] = [CASTLE[0] + Math.sin(a) * r, CASTLE[1] + Math.cos(a) * r];
      if (Math.hypot(court.x - x, court.z - z) < 9) continue;
      const road = Math.min(
        ...[0, 90, 180, 270, 360].map((g) => Math.abs(t - g) * RAD * r),
      );
      if (road < 5) continue;
      all.push({
        x,
        z,
        y: ground(x, z),
        face: a + (r > 30 ? Math.PI : 0),
        w: (5.6 * size + 4.2) * 0.92,
        d: 5.4 * 0.92,
        seed,
        size,
      });
    }
  return all;
})();
/** The inner wall is built in so many pieces; every sixth has a tower. */
export const WALL_N = 96;
export const towerOnWall = (i: number) => i % 6 === 3;
export const WALL_TURNS: readonly number[] = Array.from(
  { length: WALL_N },
  (_, i) => i,
)
  .filter(towerOnWall)
  .map((i) => ((i + 0.5) / WALL_N) * 360);
export const GATE_TURNS = [0, 90, 180, 270] as const;
/** The rampart at the edge, piece by piece: where, which way, how long. Every eleventh has a turret, unless a place is there. */
export const RAMPART: readonly {
  i: number;
  x: number;
  z: number;
  face: number;
  long: number;
}[] = (() => {
  const R = 220;
  const P = (i: number): XZ => {
    const a = (i / R) * Math.PI * 2;
    return [Math.sin(a) * (rim(a) - 0.5), Math.cos(a) * (rim(a) - 0.5)];
  };
  return Array.from({ length: R }, (_, i) => {
    const [[ax, az], [bx, bz]] = [P(i), P(i + 1)];
    return {
      i,
      x: (ax + bx) / 2,
      z: (az + bz) / 2,
      face: Math.atan2(bx - ax, bz - az) - Math.PI / 2,
      long: Math.hypot(ax - bx, az - bz),
    };
  }).filter(({ x, z }) => riverNear(x, z) >= 3.2);
})();
export const TURRETS = RAMPART.filter(
  ({ i, x, z }) =>
    i % 11 === 0 &&
    SPOTS.every((s) => !s.room || Math.hypot(x - s.x, z - s.z) > s.room),
);
/** Small rocks on chains beside the city: where, how wide, and which way they are turned. */
export const ISLETS: readonly {
  x: number;
  y: number;
  z: number;
  r: number;
  turn: number;
}[] = [
  { x: -138, y: 6, z: 46, r: 9, turn: 1 },
  { x: 142, y: 16, z: -34, r: 8, turn: 2.4 },
  { x: 118, y: -10, z: 74, r: 7.5, turn: 5 },
  { x: -122, y: -14, z: -84, r: 8, turn: 8 },
];
/** The cottages of the lighthouse, measured from the middle of its rock. */
export const COTTAGES: readonly Box[] = [0, 1, 2].map((i) => ({
  x: Math.sin(i * 2) * 4,
  z: Math.cos(i * 2) * 4,
  face: i,
  w: 2.2,
  d: 2,
}));
/** The lowest ground under a building. */
export const footOf = (b: Box) =>
  Math.min(...corners(b).map((c) => ground(...c)));

/** Where the rails go through the station: in its own directions, and how high over its foot. */
export const platform = () => {
  const s = SPOT.station;
  let best = { ...rail(0), d: Infinity };
  for (let i = 0; i < RAIL_LONG; i += 0.5) {
    const q = rail(i);
    const d = Math.hypot(q.x - s.x, q.z - s.z);
    if (d < best.d) best = { ...q, d };
  }
  const [x, z] = [best.x - s.x, best.z - s.z];
  const [c, n] = [Math.cos(s.face), Math.sin(s.face)];
  return {
    ...{ x: x * c - z * n, z: x * n + z * c, y: best.y - s.y },
    turn: Math.atan2(best.dx, best.dz) - s.face,
  };
};

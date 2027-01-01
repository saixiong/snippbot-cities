/**
 * How one eye goes through the cavern: springs for every number, and what is in its way. The solids here are simple
 * ones (boxes, posts, balls); `tests/deep-page.test.tsx` flies between them.
 */
import { along, BRIDGES, PILLARS } from "./plan";
import { clamp, corners, mix, reach, type P3 } from "./base";
import { behindRock, RISES } from "./crests";
import { LIP, RUNS, TROUGHS } from "./lava";
import { BUILDINGS, inSight } from "./register";
import {
  BED,
  cave,
  type Folk,
  from,
  from as from_,
  GANTRY,
  ground,
  hole,
  LEAN,
  on,
  rim,
  RING,
  ROOF,
  SPOTS,
  type Spot,
  under,
  WHEEL,
  WHEELS,
} from "./stone";
import { Spring, type Pose } from "./move";
import * as THREE from "three";

// ── what is solid ────────────────────────────────────────────────────
export interface Solid {
  id: string;
  /** its middle and how far it reaches, seen from above: what is farther off need not be asked */
  x: number;
  z: number;
  r: number;
  /** how far a point is from it. In it that is 0 or less */
  off(x: number, y: number, z: number): number;
}
const upright = (y: number, low: number, high: number) =>
  Math.max(0, low - y, y - high);
/** What each people has over its roof: a cap with a periscope, a hilltop, broken columns, pipes. */
const OVER: Record<Folk, number> = {
  gnome: 3.2,
  troll: 1.9,
  orc: 1,
  goblin: 1,
};
/** How high a building really goes: `tall` leaves out a stack or a turret on its corner. */
export const topOf = (b: (typeof BUILDINGS)[number]) =>
  b.y +
  Math.max(b.tall, b.house?.stack ? b.house.high * 1.3 + 4 : 0) +
  1.2 +
  OVER[b.folk];
/** The rock of the hills: a post at every corner of it, never where there is only a slope going down to a lane. */
const CRESTS = RISES.flatMap(({ P }) =>
  P.flat().filter(([x, y, z]) => y > ground(x, z) + 0.5),
);
const post = (
  id: string,
  x: number,
  z: number,
  r: number,
  low: number,
  high: number,
): Solid => ({
  ...{ id, x, z, r },
  off(px, py, pz) {
    const d = Math.hypot(px - x, pz - z) - r;
    const u = upright(py, low, high);
    return d > 0 ? Math.hypot(d, u) : u || d;
  },
});
const ball = (id: string, [x, y, z]: P3, r: number): Solid => ({
  ...{ id, x, z, r },
  off: (px, py, pz) => Math.hypot(px - x, py - y, pz - z) - r,
});
const beam = (id: string, a: P3, b: P3, r: number): Solid[] => {
  const n = Math.max(
    1,
    Math.ceil(Math.hypot(...a.map((v, i) => b[i] - v)) / (r * 1.2)),
  );
  return Array.from({ length: n + 1 }, (_, i) =>
    ball(id, a.map((v, k) => v + ((b[k] - v) * i) / n) as P3, r),
  );
};
export const SOLIDS: readonly Solid[] = [
  ...BUILDINGS.map((b): Solid => {
    const [low, high] = [b.y - 3, topOf(b)];
    return {
      ...{ id: b.id, x: b.x, z: b.z, r: Math.hypot(b.w, b.d) / 2 + 0.7 },
      off(x, y, z) {
        const d = reach(b, x, z) - 0.7; // eaves and signs
        const u = upright(y, low, high);
        return d > 0 ? Math.hypot(d, u) : u || d;
      },
    };
  }),
  ...SPOTS.filter((s) => s.id !== "dippers" && s.id !== "dangle").map((s) =>
    post(s.id, s.x, s.z, s.room * 0.92, s.y - 2, s.y + s.tall + 1),
  ),
  ...SPOTS.filter((s) => s.id === "dangle").map((s) =>
    post(s.id, s.x, s.z, 7, s.y - 22, s.y + 5),
  ),
  ...SPOTS.filter((s) => s.id === "dippers").map((s) =>
    post(s.id, s.x, s.z, 4.4, s.y - 2, s.y + 12),
  ),
  ...CRESTS.map(([x, y, z]) => post("a hill", x, z, 0.8, ground(x, z), y)),
  // The fall, and what stands in it.
  post("the fall", 0, 0, 3.6, -400, 400),
  ...WHEELS.map(
    (w, n): Solid => ({
      ...{ id: `wheel ${n}`, x: w.x, z: 0, r: WHEEL + 2 },
      off(x, y, z) {
        const d = Math.hypot(x - w.x, y - w.y) - (WHEEL + 0.8);
        return Math.hypot(Math.max(0, d), Math.max(0, Math.abs(z) - 2)) || d;
      },
    }),
  ),
  ...GANTRY.map(([x, y, z]) =>
    post("gantry", x, z, 2.7, y - 2, WHEELS[0].y + 6),
  ),
  ...[-5, 5].flatMap((z) =>
    beam("gantry", [-39, WHEELS[0].y, z], [39, WHEELS[0].y, z], 2),
  ),
  ...[-7.5, 7.5].flatMap((x) =>
    beam("gantry", [x, WHEELS[0].y, -6.5], [x, LIP[1] + 1.5, -6.5], 1.1),
  ),
  ...beam("gantry", [-9, LIP[1] + 1.6, -6.5], [9, LIP[1] + 1.6, -6.5], 1.1),
  ball("lip", [LIP[0], LIP[1] - 0.4, LIP[2] - 0.6], 3),
  // The lava in its channels, and what carries them.
  ...RUNS.filter(
    (r) => r.kind !== "waste" && r.kind !== "pipe" && r.id !== "the fall",
  ).flatMap((r) => r.pts.map((p) => ball(r.id, p, r.wide + 0.45))),
  ...PILLARS.map((p) => post("pillar", p.x, p.z, 0.9, p.y - 1, p.top + 1)),
  ...RUNS.filter((r) => r.kind === "waste").map((r) =>
    post(r.id, r.pts[0][0], r.pts[0][2], r.wide + 0.3, -400, r.pts[0][1]),
  ),
  ...BRIDGES.flatMap((b) => {
    const n = Math.ceil(b.long / 2);
    return Array.from({ length: n + 1 }, (_, i) =>
      ball(`bridge ${b.n}`, along(b, i / n), b.wide / 2 + 1.2),
    );
  }),
];
/** The ring gear, which leans as the stone does. */
const crown = (x: number, y: number, z: number) =>
  Math.hypot(Math.hypot(x, z) - RING.r, y - (RING.y + 1.4 - LEAN * z)) - 2.2;
/** How far a point is from the stone the city stands on. */
export const toStone = (x: number, y: number, z: number) => {
  const { d, a, out } = from(x, z);
  if (out < 0 || out > 1) {
    const e = out < 0 ? hole(a) : rim(a);
    const [ex, ez] = [Math.sin(a) * e, Math.cos(a) * e];
    const [top, low] = [ground(ex, ez), under(ex, ez)];
    return Math.hypot(d - e, upright(y, low, top));
  }
  const [top, low] = [ground(x, z), under(x, z)];
  return y > top ? y - top : y < low ? (low - y) * 0.7 : -1;
};
/** And from the mountain: 0 in the rock, with room for its jags. */
export const toRock = (x: number, y: number, z: number) =>
  cave(Math.atan2(x, z), y) - Math.hypot(x, z) - 9;

const CELL = 16;
const cells = new Map<string, Solid[]>();
for (const s of SOLIDS) {
  const [a, b, c, d] = [s.x - s.r, s.x + s.r, s.z - s.r, s.z + s.r].map((v) =>
    Math.floor(v / CELL),
  );
  for (let i = a - 1; i <= b + 1; i++)
    for (let j = c - 1; j <= d + 1; j++) {
      const key = `${i},${j}`;
      const list = cells.get(key);
      if (list) list.push(s);
      else cells.set(key, [s]);
    }
}
/** How much room a point has, at most `CELL`, and what is nearest. */
export const room = (
  x: number,
  y: number,
  z: number,
  skip?: (id: string) => boolean,
): { off: number; id: string } => {
  let best = { off: CELL as number, id: "" };
  const see = (off: number, id: string) => {
    if (off < best.off) best = { off, id };
  };
  see(toStone(x, y, z), "the stone");
  see(toRock(x, y, z), "the mountain");
  see(crown(x, y, z), "the crown wheel");
  for (const s of cells.get(
    `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`,
  ) ?? [])
    if (!skip?.(s.id) && Math.hypot(x - s.x, z - s.z) - s.r < best.off)
      see(s.off(x, y, z), s.id);
  return best;
};

// ── over the roofs ───────────────────────────────────────────────────
const [GRID, STEP] = [168, 1.6];
/** How high one has to be to pass over the city, as a soft hill: drawn wide, so that it never comes up at once. */
const HILL = (() => {
  const h = new Float32Array(GRID * GRID);
  const v = (i: number) => (i - GRID / 2 + 0.5) * STEP;
  for (let j = 0; j < GRID; j++)
    for (let i = 0; i < GRID; i++) {
      const [x, z] = [v(i), v(j)];
      const { d, a, out } = from(x, z);
      const e = out < 0 ? hole(a) : rim(a);
      const edge = ground(Math.sin(a) * e, Math.cos(a) * e);
      h[j * GRID + i] =
        out > 1
          ? edge + 3 - (d - e) * 4
          : out < 0
            ? edge + 3 - (e - d) * 3
            : ground(x, z) + 3;
    }
  const raise = (x: number, z: number, r: number, top: number) => {
    const [i0, i1, j0, j1] = [x - r, x + r, z - r, z + r].map(
      (q) => q / STEP + GRID / 2 - 0.5,
    );
    for (let j = Math.max(0, Math.floor(j0)); j <= Math.min(GRID - 1, j1); j++)
      for (
        let i = Math.max(0, Math.floor(i0));
        i <= Math.min(GRID - 1, i1);
        i++
      )
        if (Math.hypot(v(i) - x, v(j) - z) < r)
          h[j * GRID + i] = Math.max(h[j * GRID + i], top);
  };
  for (const b of BUILDINGS)
    for (const [x, z] of [[b.x, b.z] as const, ...corners(b)])
      raise(x, z, Math.min(b.w, b.d) / 2 + 1.9, topOf(b) + 1.4);
  for (const [x, y, z] of CRESTS) raise(x, z, 2.2, y + 1.2);
  for (const s of SPOTS)
    if (s.room) raise(s.x, s.z, s.room + 3, s.y + s.tall + 2.4);
  for (const r of TROUGHS)
    for (const [x, y, z] of r.pts) if (y < 60) raise(x, z, 2.4, y + 1.6);
  // Three soft passes: a step becomes a slope.
  let now = h;
  for (let n = 0; n < 3; n++)
    for (const [di, dj] of [
      [1, 0],
      [0, 1],
    ]) {
      const next = new Float32Array(now.length);
      for (let j = 0; j < GRID; j++)
        for (let i = 0; i < GRID; i++) {
          let sum = 0;
          for (let k = -1; k <= 1; k++)
            sum +=
              now[
                clamp(j + dj * k, 0, GRID - 1) * GRID +
                  clamp(i + di * k, 0, GRID - 1)
              ];
          next[j * GRID + i] = sum / 3;
        }
      now = next;
    }
  return now;
})();
export const over = (x: number, z: number): number => {
  const [u, v] = [x / STEP + GRID / 2 - 0.5, z / STEP + GRID / 2 - 0.5];
  if (u < 0 || v < 0 || u >= GRID - 1 || v >= GRID - 1) return -400;
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [f, g] = [u - i, v - j];
  const H = (a: number, b: number) => HILL[(j + b) * GRID + i + a];
  return (
    (H(0, 0) * (1 - f) + H(1, 0) * f) * (1 - g) +
    (H(0, 1) * (1 - f) + H(1, 1) * f) * g
  );
};
/** How high the eye may be so far from the middle: under the roof, and out through the side that isn't drawn. */
const ceiling = (r: number) => 104 + Math.max(0, r - 110) * 1.3;
/**
 * The steepest one can look down from so far off without going up through the roof, but no steeper than `most`. Beyond the
 * wall the roof goes up again, so there it may fit from right above and not from lower down: it is looked for from `most` on.
 */
export const steepest = (
  at: THREE.Vector3,
  far: number,
  yaw: number,
  most = 1.35,
) => {
  const fits = (p: number) => {
    const c = Math.cos(p) * far;
    const r = Math.hypot(at.x + Math.sin(yaw) * c, at.z + Math.cos(yaw) * c);
    return at.y + Math.sin(p) * far <= ceiling(r);
  };
  if (most <= 0.1 || fits(most)) return most;
  for (let high = most; high > 0.1; high -= 0.03) {
    let low = Math.max(0.1, high - 0.03);
    if (!fits(low)) continue;
    // to a hair, not to a step: or what follows it (a turn) goes in steps too
    for (let i = 0, up = high; i < 16; i++) {
      const mid = (low + up) / 2;
      if (fits(mid)) low = mid;
      else up = mid;
    }
    return low;
  }
  return 0.1;
};

// ── the camera ───────────────────────────────────────────────────────
const eyeOf = (
  x: number,
  y: number,
  z: number,
  far: number,
  yaw: number,
  pitch: number,
): P3 => {
  const c = Math.cos(pitch) * far;
  return [
    x + Math.sin(yaw) * c,
    y + Math.sin(pitch) * far,
    z + Math.cos(yaw) * c,
  ];
};
/** How far from the middle the picture's middle goes. */
const WIDE = 165;
/** The eye is led round the fall, so far from its middle. */
const CLEAR = 8;
/** So close together a drag looks where it goes: in units, or closer where the picture is near; and on a turn in radians. */
const [LOOK, ROUND] = [0.5, 0.011];
/**
 * How fast the height may change on the way to the side, for each unit of it. After the hand, and over a house: a pixel of the
 * hand never moves the picture by much more. Under the roof as fast as that comes down, which is 1.3 for each unit inwards.
 */
const [FOLLOW, CLIMB, SINK] = [1.5, 3, 1.5];
/** A pixel of the hand turns by 0.0055, and moves the picture by so much of how far off it is. */
const HAND = 0.12;
/** The limits, as `across` counts them. The fourth is the roof. */
const [EDGE, FALL, HOUSE] = [0, 1, 2];
/**
 * The picture goes with the hand, straight across the screen: `dx` and `dy` in the cavern's own measure, from where the hand
 * began. By `turned` the hand has turned the view since then, to `yaw`. Eye and middle go together, so it never comes nearer
 * and never tilts.
 *
 * So that it never leaps it always goes the same way there: first up or down where the hand began, until something is met.
 * Then to the side (or round), a little at a time, and meanwhile the height goes on after the hand. Where a house stands on
 * that way it goes up over it, and lower where the roof comes down, by no more than it must. The edge of the city stops it, the
 * fall, and a wall that goes up more steeply than `CLIMB`. The ground stops it only on the way down: to the side the ground may
 * rise past the picture's middle, and what counts is what the eye meets.
 */
export const across = (
  from: THREE.Vector3,
  { far, yaw, pitch }: { far: number; yaw: number; pitch: number },
  dx: number,
  dy: number,
  turned = 0,
): THREE.Vector3 => {
  const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
  const near = Math.min(LOOK, far * 0.005);
  const [long, look] = turned
    ? [Math.abs(turned), ROUND]
    : [Math.abs(dx), near];
  /** the picture's middle, so far on the way and so far up */
  const put = (way: number, y: number) => {
    const a = turned ? yaw - turned + Math.sign(turned) * way : yaw;
    const x = turned ? 0 : Math.sign(dx) * way;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return {
      x: from.x - c * x - s * sp * y,
      y: from.y + cp * y,
      z: from.z + s * x - c * sp * y,
      a,
    };
  };
  /** how far it is over each limit there: the edge, the fall, the houses, the roof */
  const past = (way: number, y: number) => {
    const at = put(way, y);
    const [ex, ey, ez] = eyeOf(at.x, at.y, at.z, far, at.a, pitch);
    const r = Math.hypot(ex, ez);
    return [
      Math.hypot(at.x, at.z) - WIDE,
      CLEAR - r,
      over(ex, ez) - ey,
      Math.max(at.y - ROOF, ey - ceiling(r)),
    ];
  };
  const began = past(0, 0);
  /** Which limit is met, or -1. Where the hand began it may be past one already, or a turn alone takes it there: no further. */
  const met = (way: number, y: number) => {
    const now = past(way, y);
    if (now.every((v) => v <= 1e-6)) return -1;
    const most = turned ? past(way, 0) : began;
    return now.findIndex((v, i) => v > Math.max(0, most[i]) + 1e-6);
  };
  const sunk = (way: number, y: number) => {
    const at = put(way, y);
    const { out } = from_(at.x, at.z);
    return at.y < (out >= 0 && out <= 1 ? ground(at.x, at.z) : BED) - 1e-6;
  };
  /** Between a height that is free and one that isn't: the last that is. */
  const last = (free: (y: number) => boolean, a: number, b: number) => {
    for (let i = 0; i < 16; i++) {
      const mid = (a + b) / 2;
      if (free(mid)) a = mid;
      else b = mid;
    }
    return a;
  };
  const toward = (way: number, y: number, to: number) => {
    const free = (t: number) => met(way, t) < 0 && !(t < y && sunk(way, t));
    return to === y || free(to) ? to : last(free, y, to);
  };
  /** The nearest height to `y` that is free there, after so much more of the way; or none if that is too far off. */
  const give = (way: number, y: number, by: number): number | null => {
    const i = met(way, y);
    if (i < 0) return y;
    const free = (t: number) => met(way, t) < 0;
    if (turned) {
      // A turn goes on whatever is met. Where the hand began it is free, so the height gives way to there. Until it is free, and
      // over a house that is met further up, the view is lifted like on any turn.
      if (i === HOUSE && y > 0) return y;
      const most = by * far * (i === HOUSE || i === FALL ? CLIMB * HAND : SINK);
      const end = y - clamp(y, -most, most);
      return free(end) ? last(free, end, y) : end;
    }
    if (i === EDGE || i === FALL) return null;
    const end = y + by * (i === HOUSE ? CLIMB : -SINK / cp);
    return free(end) ? last(free, end, y) : null;
  };
  // Up or down.
  let y = 0;
  for (let k = 1; y !== dy; k++) {
    const to = Math.sign(dy) * Math.min(Math.abs(dy), k * near);
    y = toward(0, y, to);
    if (y !== to) break;
  }
  // To the side or round. It is asked at the same places however far the hand has come, or a longer drag would find another
  // end than a shorter one.
  const after = FOLLOW * (turned ? HAND * far : 1);
  const go = (way: number, by: number) => {
    const to = give(way + by, y, by);
    if (to !== y) return to;
    return toward(way + by, y, clamp(dy, y - after * by, y + after * by));
  };
  let way = 0;
  for (let k = 1; way < long; k++) {
    let by = k * look - way;
    let to = go(way, by);
    const stops = to === null;
    if (to === null) {
      by = last((b) => go(way, b) !== null, 0, by);
      to = go(way, by) ?? y;
    }
    if (long - way < by) {
      // the hand is between two of these places, and so is the picture
      y += ((to - y) * (long - way)) / by;
      way = long;
      if (!turned) y = give(way, y, look) ?? y;
    } else [way, y] = [way + by, to];
    if (stops) break;
  }
  const at = put(way, y);
  return new THREE.Vector3(at.x, at.y, at.z);
};
/** Seconds of a flight in which it keeps off to the side. */
const HOP = 0.8;
/** From which side to look at something, near the one that was asked for, so that the eye doesn't rest in a thing. */
export const clearSide = (
  at: THREE.Vector3,
  far: number,
  yaw: number,
  pitch: number,
) => {
  for (const by of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]) {
    const p = eyeOf(at.x, at.y, at.z, far, yaw + by, pitch);
    const { off, id } = room(...p);
    if (off > 1.2 || id === "the mountain") return yaw + by;
  }
  return yaw;
};
/** Whether neither a building nor a hill stands between the two. */
export const clearOf = (eye: Readonly<P3>, p: Readonly<P3>) =>
  inSight(eye, p) && !behindRock(eye, p);
/** From where one sees the most of a place: near the side it asks for, or a little higher or round it if houses hide it. */
export const bestView = (s: Spot, at: THREE.Vector3, far: number) => {
  const [, pitch, side = -0.3] = s.view;
  let best = { cost: Infinity, side, pitch };
  for (const up of [0, 0.14, 0.28])
    for (const by of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.35, -1.35]) {
      const eye = eyeOf(at.x, at.y, at.z, far, s.face + side + by, pitch + up);
      const hidden = [0.15, 0.4, 0.65, 0.9].reduce(
        (n, f) =>
          n +
          [-0.6, 0, 0.6].filter(
            (w) =>
              !clearOf(eye, on(s, w * s.room, s.tall * f + 0.5, s.room * 0.5)),
          ).length,
        0,
      );
      const near = room(...eye);
      // Beams and wheels right before the eye hide more than a house further off.
      const top = on(s, 0, s.tall * 0.6, 0);
      const barred = [0.08, 0.18, 0.3, 0.42, 0.55].filter((f) => {
        const r = room(
          eye[0] + (top[0] - eye[0]) * f,
          eye[1] + (top[1] - eye[1]) * f,
          eye[2] + (top[2] - eye[2]) * f,
        );
        return r.off < 2 && r.id !== "the mountain";
      }).length;
      const cost =
        hidden +
        barred * 2.5 +
        (Math.abs(by) + up) * 2.2 +
        (near.off < 1.2 && near.id !== "the mountain" ? 20 : 0);
      if (cost < best.cost) best = { cost, side: side + by, pitch: pitch + up };
    }
  return best;
};
/** The pace of a camera that stays with the hand. */
export const HELD = 16;
/** What the camera looks at, from how far and from where. Six springs, a hop over the roofs, and a way round the fall. */
export class Rig {
  readonly now: Pose;
  readonly goal: Pose;
  /** where the eye is, after all that is in its way */
  readonly eye = new THREE.Vector3();
  /** how fast it goes there: slowly on a flight, at once with a hand on it */
  pace = 4;
  private s: Spring[];
  private hump = new Spring(0);
  private side = [new Spring(0), new Spring(0)];
  private up = new Spring(0);
  private push = [new Spring(0), new Spring(0)];
  private bow: [number, number] = [0, 0];
  private was: [number, number] = [0, 0];
  private high = 0;
  private left = 0;

  constructor(start: Pose) {
    this.now = { ...start, at: start.at.clone() };
    this.goal = { ...start, at: start.at.clone() };
    this.s = this.list(this.now).map((x) => new Spring(x));
  }
  private list({ at: p, far, yaw, pitch }: Pose) {
    return [p.x, p.y, p.z, far, yaw, pitch];
  }
  /** From one place in the streets to another it goes over the roofs, and round the fall and the wheels. */
  hop() {
    const { now, goal } = this;
    const off = now.at.distanceTo(goal.at);
    this.high = clamp(off * 0.6 - now.far * 0.6, 0, 55);
    const [dx, dz] = [goal.at.x - now.at.x, goal.at.z - now.at.z];
    const l = Math.hypot(dx, dz) || 1;
    const side = (by: number): [number, number] => [
      (dz / l) * by,
      (-dx / l) * by,
    ];
    // A long way takes a little longer: what goes by near the eye mustn't rush.
    const pace = (by: number, up: number) =>
      clamp(
        (12 * (Math.min(now.far, goal.far) + up * 0.4)) / (off + Math.abs(by)),
        2.2,
        this.pace,
      );
    // It flies the way ahead in its head, and takes the smallest bow and hop that meet nothing.
    const high = this.high;
    let best = { cost: Infinity, by: 0, high, hold: HOP };
    for (const [more, hold] of [
      ...([0, 25, 50, 80].map((v) => [v, HOP]) as [number, number][]),
      ...([20, 60, 100].map((v) => [v, HOP * 1.8]) as [number, number][]),
    ])
      for (const by of [0, 16, -16, 32, -32, 52, -52, 78, -78]) {
        const price = Math.abs(by) * 0.02 + more * 0.03 + (hold > HOP ? 1 : 0);
        if (price >= best.cost) continue;
        const cost =
          price +
          this.meets(
            ...([side(by), high + more, hold, pace(by, high + more)] as const),
            best.cost - price,
          );
        if (cost < best.cost) best = { cost, by, high: high + more, hold };
      }
    this.pace = pace(best.by, best.high);
    this.bow = side(best.by);
    this.high = best.high;
    this.left = best.hold;
  }
  /** How much is in the way of a flight with that bow and hop. */
  private meets(
    bow: [number, number],
    high: number,
    left: number,
    pace: number,
    most: number,
  ) {
    const g = new Rig(this.goal);
    Object.assign(g, { bow, high, pace, left });
    const pairs: [Spring, Spring][] = [
      ...g.s.map((x, i): [Spring, Spring] => [x, this.s[i]]),
      ...[0, 1].flatMap((i): [Spring, Spring][] => [
        [g.side[i], this.side[i]],
        [g.push[i], this.push[i]],
      ]),
      ...([
        [g.hump, this.hump],
        [g.up, this.up],
      ] as [Spring, Spring][]),
    ];
    for (const [to, from] of pairs) Object.assign(to, { x: from.x, v: from.v });
    g.was = [this.eye.x, this.eye.z];
    let cost = 0;
    for (let t = 0; t < 11 / pace; t += 0.05) {
      const { x: x0, y: y0, z: z0 } = g.eye;
      g.step(0.05, false);
      const { x, y, z } = g.eye;
      // What is thin, like the wheels, must not fall between two looks.
      const many = clamp(
        Math.ceil(Math.hypot(x - x0, y - y0, z - z0) / 3),
        1,
        7,
      );
      for (let i = 1; i <= many && t > 0; i++) {
        const f = i / many;
        const { off, id } = room(
          ...([mix(x0, x, f), mix(y0, y, f), mix(z0, z, f)] as P3),
        );
        if (id !== "the mountain") cost += Math.max(0, 2 - off);
      }
      cost += Math.max(0, y - ceiling(Math.hypot(x, z)));
      if (cost > most) break; // another one is better already
    }
    return cost;
  }
  /** `solid` is 1 while the city is there to be met, and 0 where only one building is; `city` whether it goes there. */
  step(dt: number, jump: boolean, solid = 1, city = true) {
    const { goal, now } = this;
    if (city) goal.pitch = steepest(goal.at, goal.far, goal.yaw, goal.pitch);
    const [x, y, z, far, yaw, pitch] = this.list(goal).map((to, i) =>
      this.s[i].step(to, this.pace, dt, jump),
    );
    if (jump) this.left = 0;
    const h = this.hump.step(this.left > 0.25 ? this.high : 0, 4.5, dt, jump);
    const [bx, bz] = this.side.map((s, i) =>
      s.step(this.left > 0 ? this.bow[i] : 0, 3.2, dt, jump),
    );
    this.left -= dt;
    now.at.set(x + bx, y, z + bz);
    Object.assign(now, {
      ...{ far: far + h, yaw },
      pitch: Math.min(1.5, Math.max(pitch, Math.min(pitch + h / 110, 0.9))),
    });
    const [ex, ey, ez] = eyeOf(x + bx, y, z + bz, now.far, yaw, now.pitch);
    // By hand one can turn it anywhere: then it is lifted over the roofs, and led round the fall.
    const r = Math.hypot(ex, ez) || 1;
    const away = solid * Math.max(0, CLEAR - r);
    const [px, pz] = this.push.map((s, i) =>
      s.step(((i ? ez : ex) / r) * away, 9, dt, jump),
    );
    // It looks ahead a little, so that it is up already when the roof is there. Not where the hand only moves the picture: its
    // way goes over the roofs by itself (`across`), and to be lifted before them would tilt it.
    const moved =
      this.pace >= HELD &&
      Math.abs(goal.yaw - yaw) < 1e-3 &&
      Math.abs(goal.far / far - 1) < 1e-3;
    const [vx, vz] =
      jump || !dt || moved
        ? [0, 0]
        : [(ex - this.was[0]) / dt, (ez - this.was[1]) / dt];
    this.was = [ex, ez];
    let need = 0;
    for (const t of [0, 0.12, 0.24, 0.36])
      need = Math.max(need, over(ex + px + vx * t, ez + pz + vz * t) - ey);
    need *= solid;
    this.eye.set(ex + px, ey + this.up.step(need, 9, dt, jump), ez + pz);
  }
  /** From where an eye looks at a point: how far off, which way and how steeply. */
  private from(eye: THREE.Vector3, at: THREE.Vector3) {
    const { yaw } = this.goal;
    const d = eye.clone().sub(at);
    const by = Math.atan2(d.x, d.z) - yaw;
    return {
      far: d.length(),
      yaw: yaw + Math.atan2(Math.sin(by), Math.cos(by)),
      pitch: Math.min(1.5, Math.asin(d.y / d.length())),
    };
  }
  /** The springs stand where one sees the view, and nothing lifts it or leads it round any more. */
  private drawn() {
    const { now, s } = this;
    this.list({ at: now.at, ...this.from(this.eye, now.at) }).forEach((v, i) =>
      Object.assign(s[i], { x: v, v: 0 }),
    );
    for (const w of [this.hump, this.up, ...this.side, ...this.push])
      Object.assign(w, { x: 0, v: 0 });
    this.left = 0;
  }
  /** A hand takes hold of the city in the middle of a flight: from here on the view is meant to be as one sees it. False when it
   * wasn't on its way anywhere. */
  hold(): boolean {
    if (!this.going) return false;
    const { goal, now } = this;
    this.drawn();
    Object.assign(goal, this.from(this.eye, now.at));
    goal.at.copy(now.at);
    return true;
  }
  /**
   * Takes the view as it is drawn. An eye that would be in a house is lifted out of it, and led round the fall, for as long as
   * it is there: moved with the hand, the view would tilt with every roof under it. From here on it is meant to be up there.
   * It looks the same as before. Says whether anything changed.
   */
  own(): boolean {
    const { goal } = this;
    const { at, far, yaw, pitch } = goal;
    const [x, y, z] = eyeOf(at.x, at.y, at.z, far, yaw, pitch);
    const out = Math.max(1, CLEAR / (Math.hypot(x, z) || CLEAR));
    const eye = new THREE.Vector3(x * out, y, z * out);
    eye.y = Math.max(y, over(eye.x, eye.z));
    if (eye.distanceTo({ x, y, z }) < 1e-4) return false;
    Object.assign(goal, this.from(eye, at));
    this.drawn();
    return true;
  }
  /** Whether it is still on its way, so far that one would see it. */
  get going() {
    const { at: p, far, yaw, pitch } = this.goal;
    const n = this.now;
    return (
      n.at.distanceTo(p) + Math.abs(n.far - far) > n.far * 0.0015 ||
      Math.abs(n.yaw - yaw) + Math.abs(n.pitch - pitch) > 0.0015
    );
  }
}

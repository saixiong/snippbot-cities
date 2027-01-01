/**
 * People in the streets and on the bridges, in motion: they go to one end of their errand, do there what they came for,
 * and go back. All of it comes from the time alone, so nothing is kept and two looks at one minute show the same
 * street. Who goes where is in `errands.ts`.
 */
import { clamp, dice, mix, smooth } from "./base";
import { pointAt, SIZE, type End, type Walker } from "./errands";
import type { Prop } from "./figure";
import { BODY } from "./inside";
import { BUILDING } from "./register";
import { ground } from "./stone";
import {
  blend,
  poseOf,
  STEPS,
  strideOf,
  walkOf,
  type Act,
  type Build,
  type Hold,
  type Pose,
} from "./walkers";

export { CROWD, SIZE, Streets, type Walker } from "./errands";
/** How many of them are out. At night the lamps are on and the streets are half empty. */
export const abroad = (hour: number) =>
  0.42 + 0.58 * smooth(4.5, 8, hour) * (1 - smooth(20.5, 23.6, hour));

export interface Passer {
  x: number;
  y: number;
  z: number;
  face: number;
  /** what they stopped for, or nothing while they walk */
  act: Act | null;
  /** what they have with them now, and how far its middle is before the hand: a ladder is carried by two */
  prop: Prop | null;
  ahead: number;
  /** and how much higher its far end is, for each unit forward */
  rise: number;
  /** how high on a ladder: `y` is the ground under it */
  up: number;
  /** only made for those near enough to see it */
  pose(b: Build): Pose;
}
const HOLDS: Partial<Record<Prop, Hold>> = {
  ...{ yoke: "yoke", tray: "head", barrow: "push", ashes: "push" },
  ...{ keg: "shoulder", coal: "shoulder", roll: "shoulder", sack: "shoulder" },
  ...{ blades: "shoulder", ladder: "shoulder", rungs: "shoulder" },
  ...{ ingots: "arms", basket: "arms", wheel: "arms", map: "arms" },
  ...{ box: "arms", book: "arms", brolly: "up" },
};
/** How steeply a long thing is held on the way: a spear upright, a broom and a shovel back over the shoulder. */
const TILT: Partial<Record<Prop, number>> = {
  spear: 1.45,
  brush: 2.2,
  shovel: 2.2,
};
const TALKS = new Set<Act>(["talk", "argue", "hawk", "laugh"]);
export const talksNow = (act: Act | null) => !!act && TALKS.has(act);
const nearly = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Which step of their errand somebody is at, and how far into it. */
const stepAt = (w: Walker, t: number): [number, number] => {
  let now = (((t / w.round + w.phase) % 1) + 1) % 1;
  now *= w.round;
  for (let i = 0; i < w.steps.length - 1; i++) {
    if (now < w.steps[i].secs) return [i, now];
    now -= w.steps[i].secs;
  }
  return [w.steps.length - 1, Math.min(now, w.steps[w.steps.length - 1].secs)];
};
/** How far along the way whoever goes first is: a soft start and a soft stop, over about one step each. */
const run = (secs: number, now: number): [part: number, slow: number] => {
  const e = Math.min(0.4, 0.5 / secs);
  const f = clamp(now / secs);
  const r =
    f < e
      ? (f * f) / (2 * e)
      : f > 1 - e
        ? 1 - e - (1 - f) ** 2 / (2 * e)
        : f - e / 2;
  return [r / (1 - e), 1 - clamp(Math.min(f, 1 - f) / e)];
};
/** Whoever follows is so far behind the first. On the way back that is so far before them. */
const mine = (w: Walker, s: number) => clamp(s - w.lag, 0, w.long);
/** How somebody stands who has something with them. */
const carrying = (b: Build, prop: Prop | null, t: number): Pose => {
  if (!prop) return poseOf(b, "stand", t);
  const p = walkOf(b, 0, { stride: 0.02, hold: HOLDS[prop] ?? "one" });
  if (TILT[prop]) p.tool = [0, TILT[prop]!];
  return p;
};
export function walkerAt(w: Walker, t: number): Passer {
  const [i, now] = stepAt(w, t);
  const step = w.steps[i];
  const on = (s: number): [number, number, number] => {
    const p = pointAt(w.pts, w.gone, s);
    if (!w.side) return p;
    const [a, b] = [Math.max(0, s - 0.35), Math.min(w.long, s + 0.35)];
    const [p0, p1] = [pointAt(w.pts, w.gone, a), pointAt(w.pts, w.gone, b)];
    const l = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) || 1;
    const [x, z] = [
      p[0] - ((p1[2] - p0[2]) / l) * w.side,
      p[2] + ((p1[0] - p0[0]) / l) * w.side,
    ];
    return [x, p[1] + ground(x, z) - ground(p[0], p[2]), z];
  };
  /** The way somebody looks who goes there from here, up or down their way. */
  const look = (s: number, to: number) => {
    const [a, b] = [
      pointAt(w.pts, w.gone, clamp(s - 0.4 * to, 0, w.long)),
      pointAt(w.pts, w.gone, clamp(s + 0.4 * to, 0, w.long)),
    ];
    return Math.atan2(b[0] - a[0], b[2] - a[2]);
  };
  if (step.go) {
    const way = step.b > step.a ? 1 : -1;
    const [part, slow] = run(step.secs, now);
    const s = mix(step.a, step.b, part);
    const own = mine(w, s);
    const [x, y, z] = on(own);
    const face = look(own, way);
    const prop = step.prop;
    // The street leans, and so does a ladder between two shoulders.
    const rise = w.pair
      ? ((on(own + w.pair * 2)[1] - y) / (w.pair * 2)) * way
      : 0;
    return {
      ...{
        x,
        y,
        z,
        face,
        act: null,
        prop: w.bears ? null : prop,
      },
      ...{ ahead: prop === "ladder" ? (w.pair ?? 0) * way : 0, rise, up: 0 },
      pose(b) {
        const k = SIZE * BODY[w.folk] * w.small;
        const len = strideOf(b, w.speed / k);
        const cycle = Math.abs(own - (way > 0 ? 0 : w.long)) / (len * k);
        const go = walkOf(b, cycle, {
          stride: len,
          hold: prop ? (HOLDS[prop] ?? "one") : null,
        });
        if (prop && TILT[prop]) go.tool = [0, TILT[prop]!];
        return slow > 0
          ? blend(go, carrying(b, prop, t + w.n), slow * slow)
          : go;
      },
    };
  }
  const s = mine(w, step.s);
  // They stand where the step before has left them.
  const was = w.steps[(i + w.steps.length - 1) % w.steps.length];
  const next = w.steps[(i + 1) % w.steps.length];
  const at = was.go ? mine(w, was.b) : s;
  const [x, y, z] = on(at);
  const came = was.go ? look(at, was.b > was.a ? 1 : -1) : step.face;
  // A round begins again at its other end, which is the same spot.
  const goes = next.go
    ? look(mine(w, next.a), next.b > next.a ? 1 : -1)
    : step.face;
  const long = step.secs;
  const turn = Math.min(0.7, long / 4);
  let face = came + nearly(step.face - came) * smooth(0, turn, now);
  if (next.go)
    face += nearly(goes - step.face) * smooth(long - turn, long, now);
  const lift = step.up
    ? step.up * smooth(0.5, 1.5, now) * smooth(long - 0.5, long - 1.5, now)
    : 0;
  const busy = now > turn * 0.6 && now < long - turn * 0.6;
  // What they came with is put down when they begin, and what they take is taken up at the end.
  const has = busy ? step.prop : now < long / 2 ? was.prop : next.prop;
  // A ladder is stood up at once. It has two on the way and one at the wall.
  const prop = has === "ladder" ? (w.bears ? null : "climb") : has;
  return {
    ...{ x, y, z, face, act: step.act, prop, ahead: 0, rise: 0, up: lift },
    pose(b) {
      const much =
        was.go || next.go
          ? smooth(0, 0.5, now) * smooth(long, long - 0.5, now)
          : 1;
      const does = poseOf(b, step.act, now + (w.n % 7));
      // Nobody points a spear at what they guard, or an umbrella at their guests.
      if (prop === "spear" || prop === "brolly") {
        const { hands, tool } = carrying(b, prop, t);
        does.hands[1] = hands[1];
        does.tool = tool;
      }
      if (much >= 1) return does;
      // The hands leave what they brought when it is put down, and not before.
      const with_ = (now < long / 2 ? was : next).prop;
      return blend(carrying(b, with_, t + w.n), does, much);
    },
  };
}
/** What somebody is out for just now, in one line: for whoever points at them. */
export const errandOf = (
  w: Walker,
  name: (id: string) => string | undefined,
  t: number,
) => {
  const back = w.home && stepAt(w, t)[0] === 3;
  const called = (e: End) =>
    BUILDING[e.id]?.name ??
    name(e.id) ??
    {
      stall: "a stall",
      lamp: "a lamp",
      pillar: "a pillar",
      stop: "the stop",
      building: "a house",
      place: "a place",
    }[e.kind];
  return (back ? w.home! : w.say)
    .replace("{a}", called(w.ends[0]))
    .replace("{b}", called(w.ends[1]));
};

const HERE: readonly Act[] = [
  ...(["talk", "point", "akimbo", "idle", "scratch", "laugh", "wave"] as const),
];
/** Whoever has a name stays by their place: something to do here, a few steps, something to do there. */
export function strolls(b: Build, seed: number, t: number, talks: boolean) {
  const long = 8 + dice(seed) * 5;
  const u = t + dice(seed + 9) * 40;
  const nth = Math.floor(u / long);
  const now = u - nth * long;
  const spot = (n: number) => (dice(seed + n * 3.3) - 0.5) * 1.5;
  const [from_, to] = [spot(nth), spot(nth + 1)];
  const off = Math.abs(to - from_);
  const way = Math.max(1.1, off / (STEPS[b.folk].pace * 0.75));
  const f = clamp((now - (long - way)) / way);
  const go = f * f * (3 - 2 * f);
  const turned = smooth(0, 0.18, f) * smooth(1, 0.82, f);
  const act =
    HERE[Math.floor(dice(seed + nth * 7.1) * HERE.length) % HERE.length];
  const soft_ = smooth(0, 0.5, now) * smooth(long - way, long - way - 0.5, now);
  const rest = poseOf(b, "stand", t + seed);
  const does = talks ? "talk" : act;
  const still = blend(rest, poseOf(b, does, t + seed), talks ? 1 : soft_);
  const len = strideOf(b, off / way);
  return {
    act: f ? null : (does as Act | null),
    off: mix(from_, to, go),
    face: turned * (to > from_ ? 1 : -1) * (Math.PI / 2),
    pose: turned
      ? blend(still, walkOf(b, (go * off) / len, { stride: len }), turned)
      : still,
  };
}

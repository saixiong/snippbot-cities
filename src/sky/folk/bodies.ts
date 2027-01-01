/**
 * The one door the other lanes use to the bodies: `life` outdoors (`streetPose`), `rooms` indoors
 * (`roomPose`). Both take world units and give a pose in the body's own lengths for `Crew.add`, so nobody
 * else has to know how long an elf's legs are. Everything else they need is in `types.ts` and `look.ts`.
 *
 *   const look = lookOf({ id, people, trade, age });              // who, from the books
 *   const pose = streetPose(look, { kind: "walk", walked, hold }); // where the limbs are now
 *   crew.add(look, { at, face, pose, size: STREET, t, prop, speed });
 *
 * A walker's feet never slide as long as `walked` grows exactly as fast as `at` moves along the way.
 */
import type { Look } from "./look";
import {
  armOf,
  flyOf,
  hangOf,
  heightOf,
  legOf,
  limbs,
  poseOf,
  strideOf,
  walkOf,
  type About,
  type Pose,
  type V,
} from "./body";
import { FLIGHT, INDOORS, SITS, STREET, type Act, type Hold, type Sits } from "./types";

/** Whoever is given a seat does the sitting kind of what they do: laughs as a chuckle, plays a game as tinkering. */
const SEATED: Partial<Record<string, Sits>> = {
  ...{ laugh: "chuckle", talk: "sit", listen: "sit", idle: "sit", stand: "sit", wait: "sit" },
  ...{ game: "tinker", play: "strum", play_lute: "strum", tune: "strum", read: "study", write: "study" },
  ...{ drink: "cup", sew: "sew", knit: "sew", teach: "sit", sing: "sit", eat: "eat", weigh: "tinker" },
};
const SITTING = new Set<string>([...SITS, "sleep"]);

/** What somebody's body is doing, in world units. */
export type Motion =
  /** on foot: `walked` is how far along the way they are, in world units; `pace` world units a second */
  | { kind: "walk"; walked: number; pace?: number; hold?: Hold }
  /** the same, counted in cycles of two steps, each `stride` world units long (life's `Passer`) */
  | { kind: "step"; cycle: number; stride: number; hold?: Hold }
  /** in the air: `speed` in world units a second (0 is a hover), `climb` above 0 going up */
  | { kind: "fly"; t: number; speed: number; climb?: number; hold?: Hold }
  /**
   * busy with something, `t` seconds into it. `high` and `far` are how high the thing is where one works at it
   * and how far off, `seat` how high the seat, bed or perch is: all in world units over the floor under them.
   */
  | { kind: "do"; act: Act; t: number; high?: number; far?: number; seat?: number };

/** How long one of a body's own lengths is in the world. */
export const unitOf = (look: Look, size: number) => size * look.tall;

export function bodyPose(look: Look, m: Motion, size: number): Pose {
  const u = unitOf(look, size);
  const b = look.build;
  switch (m.kind) {
    case "walk": {
      const pace = m.pace === undefined ? undefined : m.pace / u;
      const stride = strideOf(b, pace);
      // Two steps cover `stride` of their own lengths: so many cycles for so far.
      return walkOf(b, m.walked / (stride * u), { stride, hold: m.hold ?? null });
    }
    case "step":
      return walkOf(b, m.cycle, { stride: m.stride / u, hold: m.hold ?? null });
    case "fly":
      return flyOf(b, m.t, {
        speed: Math.min(1, m.speed / FLIGHT.cruise),
        climb: m.climb ?? 0,
        hold: m.hold ?? null,
      });
    case "do": {
      const o: About = { seed: look.seed, robed: look.robed };
      if (m.high !== undefined) o.high = m.high / u;
      if (m.far !== undefined) o.far = m.far / u;
      if (m.seat !== undefined) o.seat = m.seat / u;
      // On a seat a standing act would hang the feet in the air: sit instead.
      const act: Act = m.seat !== undefined && m.seat > 0.05 && !SITTING.has(m.act) && m.act !== "hover" && m.act !== "fly" ? (SEATED[m.act] ?? "sit") : m.act;
      return poseOf(b, act, m.t, o);
    }
  }
}
/** For `life`: somebody outdoors, drawn at `STREET` size. */
export const streetPose = (look: Look, m: Motion, size = STREET) => bodyPose(look, m, size);
/** For `rooms`: somebody in a house, drawn at `INDOORS` size; furniture heights in world units. */
export const roomPose = (look: Look, m: Motion, size = INDOORS) => bodyPose(look, m, size);

/** How tall somebody stands in the world, how long their legs and arms are, and how far a flyer's toes hang. */
export const sizeOf = (look: Look, size: number) => {
  const u = unitOf(look, size);
  const b = look.build;
  return {
    tall: heightOf(b) * u,
    leg: legOf(b) * u,
    arm: armOf(b) * u,
    /** a flyer's hips are this far over the place its toes would touch */
    hang: hangOf(b) * u,
    /** how high its seat would be: knee height */
    seat: (b.shin + b.ankle) * u,
    /** how wide, shoulder to shoulder */
    wide: b.wide * 2 * u,
  };
};

/**
 * Where somebody's hands are in the world: for two who carry one thing, for a fairy handed a parcel, for a
 * child held by the hand. `at` is the floor under them, `face` round from +z.
 */
export function handsOf(look: Look, pose: Pose, at: { x: number; y: number; z: number }, face: number, size: number): [V, V] {
  const u = unitOf(look, size);
  const [s, c] = [Math.sin(face), Math.cos(face)];
  const to = ([f, r, up]: V): V => [at.x + (f * s - r * c) * u, at.y + up * u, at.z + (f * c + r * s) * u];
  return [to(limbs(look.build, pose, 0).arm[2]), to(limbs(look.build, pose, 1).arm[2])];
}

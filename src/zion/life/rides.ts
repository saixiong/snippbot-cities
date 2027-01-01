/**
 * The rides of section 16 ("Scale and feel") as camera paths: where the eye is and where it looks, `s` seconds in.
 * Each rides on something the city really has, so the eye goes where that thing goes and passes through nothing; the
 * check (`rideFaults`) follows every eye path and asks that it keep a little room from rock, cloth, bone and cable,
 * except where it rides through an opening that is meant for it (the Skull's eye sockets).
 *
 * - **a great phoenix**: from a seat on its back, round its high loop.
 * - **a clinger up a sheer wall**: from a seat on its back, up the face of a tall drum.
 * - **a chain of Long Swings**: in the basket, from landing to landing, stepping across at each.
 * - **a fog-skiff at night**: in the skiff, behind its wyrm, along the top of the fog.
 * - **a drop-and-catch**: the yellow flag, the step off a ledge, the fall, the dragon under you.
 * - **a lap of Socketing**: on a cliff dragon in at one eye of the Skull and out of the other, and round again.
 * - **the egg's way**: beside one egg's basket along the eggline from the Wild Ledges to the Long Table, and its shell
 *   back again by the Shellworks.
 */
import { sub, add, clamp, cos, far, mix, sin, unit, type P3 } from "../base";
import { toWorld } from "../dragon";
import { RUNS, ropeAt, STOP, type Run } from "../ropes";
import { tideAt } from "../air";
import { edge, place } from "../stone";
import { ROCKS } from "../plan";
import { loopOf, onLoop, smoothLoop, type Loop , clearOf } from "./flight";
import { HANG, swingAt, SWINGS } from "./machines";
import { CLING_EYE, type Beasts } from "./beasts";
import { DROP, dropAt } from "./drop";
import { onWalks } from "./roads";

export interface View {
  eye: P3;
  look: P3;
}
export interface Ride {
  id: string;
  name: string;
  /** how long one goes round, in seconds */
  len: number;
  at(s: number): View;
  /** where the eye may come close to something on purpose (the eye sockets, a mast's wheel), and how close to them */
  through?: P3[];
  throughR?: number;
  /** where it can't help passing close (listed by the ride itself) */
  /** cables it rides along and may be beside (the eggline's own ropes, whose room keeps everything else away) */
  along?: (wire: string) => boolean;
  /** the hour it is best ridden at */
  hour: number;
}
/** On a loop: the eye a little over the creature's back, looking along the way. */
const onBack = (l: Loop, speed: number, up: number, back = 0): ((s: number) => View) => (s) => {
  const a = onLoop(l, s * speed);
  const eye = add(add(a.at, [0, up, 0]), a.ahead, -back);
  return { eye, look: add(eye, sub(onLoop(l, s * speed + 25).at, a.at)) };
};
/** The eggline from the Wild Ledges to the Long Table, then the shell from the Table to the Shellworks and back to the Ledges. */
const EGG_ROUTE = ["ledges", "listening", "candling", "exchange", "kitchens", "pans", "table", "shellworks", "ledges"];
/** The runs from one stop's mast to another's, mast by mast along the eggline (runs go one way). */
const chainOf = (from: string, to: string): Run[] => {
  const prev = new Map<string, Run>();
  const todo = [from];
  const seen = new Set([from]);
  for (let h = 0; h < todo.length; h++)
    for (const r of RUNS)
      if (r.from === todo[h] && !seen.has(r.to)) {
        seen.add(r.to);
        prev.set(r.to, r);
        todo.push(r.to);
      }
  const out: Run[] = [];
  for (let at = to; at !== from && prev.has(at); at = prev.get(at)!.from) out.unshift(prev.get(at)!);
  return out;
};
const eggLegs = () => EGG_ROUTE.slice(0, -1).flatMap((s, i) => chainOf(STOP[s].rock, STOP[EGG_ROUTE[i + 1]].rock));
/** Socketing: in at one eye, across the bowl over the fighting skin, out at the other, round outside and back. */
const SOCKET_A: P3 = [-10, -9, 27];
const SOCKET_B: P3 = [-10, -9, -27];
export const SOCKETING: Loop = (() => {
  const L = (p: P3) => toWorld(p);
  const wp: P3[] = ([[-10, -8, 80], SOCKET_A, [-14, -7, 0], SOCKET_B, [-10, -8, -80], [-30, 30, -110], [-60, 60, 0], [-30, 30, 110]] as P3[]).map(L);
  return loopOf("socketing", smoothLoop(wp, 14), 1.5);
})();

export function rides(beasts: Beasts): Ride[] {
  const out: Ride[] = [];
  const great = beasts.loops.great[0];
  if (great) out.push({ id: "great-phoenix", name: "On a great phoenix", len: great.len / 5, at: onBack(great, 5, 14 * 0.21 + 1.6, 3), hour: 10 });
  const wall = beasts.walls[0];
  if (wall) {
    const b = ROCKS[wall.rock].bodies[wall.body];
    const span = wall.hi - wall.lo;
    out.push({
      id: "clinger",
      name: "A clinger up a sheer wall",
      len: span / 1.4,
      hour: 9,
      at: (s) => {
        const y = wall.lo + clamp(s * 1.4, 0, span);
        const a = wall.a + sin(y * 0.03) * 0.2;
        const r = edge(b, a, y) + CLING_EYE;
        const eye = place(b, [sin(a) * r, y + 1, cos(a) * r]);
        const out_ = unit([eye[0] - b.x, 0, eye[2] - b.z]);
        // Looking out over the city, a little down at first and up at the top.
        return { eye, look: add(eye, [out_[0] * 30, mix(-8, 6, s / (span / 1.4)), out_[2] * 30]) };
      },
    });
  }
  if (SWINGS.length) {
    // In the basket of each swing in turn: there and back on one, then the next.
    const beat = Math.PI / Math.sqrt(4.9 / SWINGS[0].rope);
    const many = Math.min(4, SWINGS.length);
    out.push({
      id: "long-swings",
      name: "The Long Swings",
      // It sets off from a jetty's end, against the rim: so close is its point.
      through: SWINGS.slice(0, 4).flatMap((w) => [w.a, w.b]),
      throughR: 4,
      len: beat * 2 * many,
      hour: 15,
      at: (s) => {
        const sw = SWINGS[Math.min(many - 1, Math.floor(s / (beat * 2)))];
        const { at, angle } = swingAt(sw, s);
        const eye: P3 = [at[0], at[1] - HANG + 1.6, at[2]];
        const to = Math.sin(Math.sqrt(4.9 / sw.rope) * s + sw.phase) > 0 ? sw.a : sw.b;
        void angle;
        return { eye, look: [to[0], to[1] + 1.2, to[2]] };
      },
    });
  }
  const wyrm = beasts.loops.wyrm[0];
  if (wyrm) {
    out.push({
      id: "fog-skiff",
      name: "A fog-skiff at night",
      len: wyrm.len / 4,
      hour: 23,
      at: (s) => {
        const boat = onLoop(wyrm, s * 4 - 30);
        const fog = tideAt(23);
        // From the stern post, high enough to see over the two bladders to the wyrm ahead.
        const eye: P3 = [boat.at[0] - boat.ahead[0] * 1.5, fog + 6.2, boat.at[2] - boat.ahead[2] * 1.5];
        const head = onLoop(wyrm, s * 4);
        return { eye, look: [head.at[0] + head.ahead[0] * 20, fog + 1.5, head.at[2] + head.ahead[2] * 20] };
      },
    });
  }
  out.push({
    id: "socketing",
    name: "A lap of Socketing through the eyes of the Skull",
    len: SOCKETING.len / 11,
    hour: 14,
    through: [toWorld(SOCKET_A), toWorld(SOCKET_B)],
    at: onBack(SOCKETING, 11, 1.4, 2),
  });
  if (DROP) {
    const d = DROP;
    out.push({
      id: "drop-and-catch",
      name: "A drop-and-catch",
      len: d.period,
      hour: 16,
      // Through the regular's eyes: on the rim with the flag, the step, the fall, the dragon's back, the walk back.
      at: (s) => {
        const n = dropAt(d, s + d.dCatch / 10 - 6);
        const eye = add(n.rider.at, [0, 0.8, 0]);
        const look = n.rider.phase === "fall" ? add(eye, [d.out[0] * 6, -8, d.out[2] * 6]) : add(eye, [sin(n.rider.face) * 20, -2, cos(n.rider.face) * 20]);
        return { eye, look };
      },
      // The fall passes the rock's rim and the dragon's own back: it is the ride's point.
      through: [d.ledge, d.catchAt, d.perch, [(d.ledge[0] + d.perch[0]) / 2, d.ledge[1], (d.ledge[2] + d.perch[2]) / 2]],
    });
  }
  const legs = eggLegs();
  if (legs.length) {
    const lens = legs.map((r) => far(r.rope.a, r.rope.b));
    const total = lens.reduce((a, b) => a + b, 0);
    const speed = 4.2;
    const along = (id: string) => legs.some((r) => r.id === id);
    /** Beside the basket and a little over it, looking where it goes. */
    const eggEye = (s: number): View => {
      let d = clamp(s * speed, 0, total - 0.01);
      let i = 0;
      while (i < legs.length - 1 && d > lens[i]) d -= lens[i++];
      const r = legs[i];
      const u = d / lens[i];
      const p = ropeAt(r.rope, u);
      const q = ropeAt(r.rope, Math.min(1, u + 0.05));
      const side = unit([-(q[2] - p[2]), 0, q[0] - p[0]]);
      return { eye: add(add(p, side, 0.5), [0, 1.0, 0]), look: add(q, [0, -1, 0]) };
    };
    // Where the rope runs close to something (a mast's tripod, a crown's rim, a bridge beside it), the eye rises over
    // it: how high, found once every half second, then held and smoothed so it rises and sinks gently.
    const step = 0.5;
    const stuck: P3[] = [];
    const n = Math.ceil(total / speed / step) + 1;
    const need = Array.from({ length: n }, (_, i) => {
      const e = eggEye(i * step).eye;
      // Up first; where rock hangs over the rope, down.
      for (let k = 0; k <= 80; k++) {
        const h = k % 2 ? -(k + 1) / 2 : k / 2;
        const p: P3 = [e[0], e[1] + h, e[2]];
        if (clearOf([p], 1.0, { ends: 0, wires: (id) => id.startsWith("bridge-") || along(id) }) && !onWalks(p, 0.5)) return h;
      }
      // Nowhere over or under it is clear: the rope itself goes through something here (told to the lead).
      stuck.push(e);
      return 0;
    });
    // Held: the largest rise (or the deepest dip) near each moment, so the eye is there before the thing is.
    const held = need.map((_, i) => {
      const w = need.slice(Math.max(0, i - 10), i + 11);
      const [up, down] = [Math.max(...w), Math.min(...w)];
      return up > 0 ? up : down;
    });
    const soft = held.map((_, i) => {
      let sum = 0;
      let w = 0;
      for (let k = -8; k <= 8; k++) {
        const j = Math.min(n - 1, Math.max(0, i + k));
        sum += held[j] * (9 - Math.abs(k));
        w += 9 - Math.abs(k);
      }
      const v = sum / w;
      // Never less than what is needed here: as high, or as deep.
      return need[i] >= 0 ? Math.max(v, need[i]) : Math.min(v, need[i]);
    });
    // Smoothing may lift it into something higher up: there it keeps to the nearest clear height.
    const ok = (i: number, h: number) => {
      const e = eggEye(i * step).eye;
      const p: P3 = [e[0], e[1] + h, e[2]];
      return clearOf([p], 1.0, { ends: 0, wires: (id) => id.startsWith("bridge-") || along(id) }) && !onWalks(p, 0.5);
    };
    soft.forEach((h, i) => {
      if (ok(i, h)) return;
      for (let k = 1; k <= 80; k++) {
        const d = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5;
        if (ok(i, h + d)) {
          soft[i] = h + d;
          return;
        }
      }
      soft[i] = need[i];
    });
    const liftAt = (s: number) => {
      const x = clamp(s / step, 0, n - 1);
      const i = Math.floor(x);
      return mix(soft[i], soft[Math.min(n - 1, i + 1)], x - i);
    };
    out.push({
      id: "egg-way",
      name: "Following one egg from the nest to the Long Table, and its shell back",
      // At each mast the basket runs over the wheel, between the tripod's legs: that is how it changes ropes.
      along,
      // Where the eggline's own rope passes through rock (the lead's to mend), the ride can only follow it.
      through: stuck,
      throughR: 3,
      len: total / speed,
      hour: 11,
      at: (s) => {
        const v = eggEye(s);
        const lift = liftAt(s);
        return { eye: [v.eye[0], v.eye[1] + lift, v.eye[2]], look: [v.look[0], v.look[1] + lift * 0.6, v.look[2]] };
      },
    });
  }
  return out;
}
/** Every ride's eye, every half second: it keeps `room` from everything, except near the openings it is meant to use. */
export const rideFaults = (list: readonly Ride[], room = 0.8): { id: string; at: P3; s: number }[] => {
  const bad: { id: string; at: P3; s: number }[] = [];
  for (const r of list) {
    for (let s = 0; s < r.len; s += 0.5) {
      const { eye } = r.at(s);
      if (r.through?.some((p) => far(p, eye) < (r.throughR ?? 18))) continue;
      // Bridges are kept in the cable list as the room over their decks; the decks themselves are asked here.
      const wires = (id: string) => id.startsWith("bridge-") || !!r.along?.(id);
      if (!clearOf([eye], room, { ends: 0, wires }) || onWalks(eye, 0.3)) {
        bad.push({ id: r.id, at: eye, s });
        break;
      }
    }
  }
  return bad;
};

/**
 * The post (section 6, 14): courier phoenixes fly letters between two crowns, land on each, wait while the letters are
 * taken off and the replies tied on, and fly back. At each crown a post-keeper stands by the perch: holds the letters out
 * while the bird is down, and waits for it while it is away. Skydrays land on The Apron and wait while handlers carry the
 * cabin's baskets to the stack at the rim and back.
 *
 * Everything here is a pure function of time, shared by the drawing (`beasts.ts`) and the people (`errands.ts`), so the
 * keeper's hands are out exactly when the bird is there.
 */
import { far, type P3 } from "../base";
import { hop, onLoop, PERCHES, type Loop, type Perch } from "./flight";

export interface Post {
  id: string;
  /** the bird's name, if it has one */
  name: string;
  loop: Loop;
  a: Perch;
  b: Perch;
  /** the distance along the loop where it sits on `b` */
  atB: number;
  speed: number;
  /** how long it sits on each perch */
  wait: number;
  period: number;
}
const NAMES = ["Cinders", "Quickfeather", "Ember Jot", "Letterbright", "Old Hasty", "Spark of Tuesdays"];
/** Couriers between pairs of crowns 50 to 160 apart with a clear arc between them: up to ten (those with nobody to meet them at an end are given up when the errands are made). */
export const POSTS: Post[] = (() => {
  const out: Post[] = [];
  const used = new Set<string>();
  const list = PERCHES.filter((p) => p.rock.top > 70);
  for (let i = 0; i < list.length && out.length < 10; i += 2) {
    const a = list[i];
    if (used.has(a.id)) continue;
    const b = list.filter((q) => q !== a && !used.has(q.id) && far(q.at, a.at) > 50 && far(q.at, a.at) < 160).sort((x, y) => Math.abs(far(x.at, a.at) - 100) - Math.abs(far(y.at, a.at) - 100))[0];
    if (!b) continue;
    const loop = hop(`post-${out.length}`, a, b, 14, 2.2);
    if (!loop) continue;
    // Where it sits on b: the loop's point nearest b's perch, a little over it.
    let k = 0;
    loop.pts.forEach((p, j) => {
      if (far(p, b.at) < far(loop.pts[k], b.at)) k = j;
    });
    const speed = 9;
    const wait = 14;
    used.add(a.id);
    used.add(b.id);
    out.push({ id: `post-${out.length}`, name: NAMES[out.length % NAMES.length], loop, a, b, atB: loop.cum[k], speed, wait, period: loop.len / speed + 2 * wait });
  }
  return out;
})();
export interface PostNow {
  at: P3;
  ahead: P3;
  /** on a perch: "a" or "b"; in the air: null */
  down: "a" | "b" | null;
}
/** Where a courier is at time `t`: on `a`, flying to `b`, on `b`, flying home. */
export const postAt = (p: Post, t: number): PostNow => {
  const u = ((t % p.period) + p.period) % p.period;
  const toB = p.atB / p.speed;
  if (u < p.wait) return { ...onLoop(p.loop, 0), down: "a" };
  if (u < p.wait + toB) return { ...onLoop(p.loop, (u - p.wait) * p.speed), down: null };
  if (u < 2 * p.wait + toB) return { ...onLoop(p.loop, p.atB), down: "b" };
  return { ...onLoop(p.loop, p.atB + (u - 2 * p.wait - toB) * p.speed), down: null };
};

// ── skydrays between two broad crowns ───────────────────────────────
export interface Ferry {
  id: string;
  name: string;
  /** where the cabin sits on the crown, and where the handlers stack what they carry; the crown */
  pad: P3;
  stack: P3;
  rock: string;
  body: number;
  /** the flight: down onto the pad, wait, up and round */
  loop: Loop;
  atPad: number;
  speed: number;
  wait: number;
  period: number;
}
/**
 * Pockmark the skydray: between two broad crowns (every skin has its tent over it, so the rays land on rock), down
 * until the cabin stands on the crown, a long wait while the handlers unload it, then up and across to the other.
 */
export const FERRIES: Ferry[] = (() => {
  const out: Ferry[] = [];
  const broad = PERCHES.filter((p) => p.size === "dragon" && p.rock.top > 70);
  const lift = (p: Perch): Perch => ({ ...p, id: `${p.id} pad`, at: [p.at[0], p.at[1] + 7.2, p.at[2]] });
  // Up to three, on crowns of their own: the people (errands.ts) keep those that have handlers waiting.
  const used = new Set<string>();
  for (let i = 0; i < broad.length && out.length < 3; i += 2) {
    const a = broad[i];
    if (used.has(a.id)) continue;
    for (const b of broad.filter((q) => q !== a && !used.has(q.id) && far(q.at, a.at) > 80 && far(q.at, a.at) < 240).slice(0, 6)) {
      const loop = hop(`ferry-${out.length}`, lift(a), lift(b), 22, 6);
      if (!loop) continue;
      let k = 0;
      loop.pts.forEach((p, j) => {
        if (far(p, lift(b).at) < far(loop.pts[k], lift(b).at)) k = j;
      });
      const top = b.rock.bodies.reduce((m, q) => (q.top > m.top ? q : m));
      const speed = 4;
      const wait = 60;
      const toMid: P3 = [top.x - b.at[0], 0, top.z - b.at[2]];
      const l = Math.hypot(toMid[0], toMid[2]) || 1;
      const stack: P3 = [b.at[0] + (toMid[0] / l) * 3 + 2.5, b.at[1], b.at[2] + (toMid[2] / l) * 3];
      used.add(a.id);
      used.add(b.id);
      out.push({ id: `ferry-${out.length}`, name: ["Pockmark", "Broad Agnes", "the ray Tolly"][out.length], pad: b.at, stack, rock: b.rock.id, body: b.rock.bodies.indexOf(top), loop, atPad: loop.cum[k], speed, wait, period: loop.len / speed + 2 * wait });
      break;
    }
  }
  return out;
})();
/** Where a ferry is at `t`: down on the pad for `wait`, away for the rest (it waits at its own perch too). */
export const ferryAt = (f: Ferry, t: number): PostNow => {
  const u = ((t % f.period) + f.period) % f.period;
  const toPad = f.atPad / f.speed;
  if (u < f.wait) return { ...onLoop(f.loop, 0), down: "a" };
  if (u < f.wait + toPad) return { ...onLoop(f.loop, (u - f.wait) * f.speed), down: null };
  if (u < 2 * f.wait + toPad) return { ...onLoop(f.loop, f.atPad), down: "b" };
  return { ...onLoop(f.loop, f.atPad + (u - 2 * f.wait - toPad) * f.speed), down: null };
};

/**
 * Room for the body and the load all the way, from door to door (NPC guide, section 3): at the height of the chest (0.5
 * over the feet; a grown-up stands 0.85) no rock, cloth, bone or cable within 0.18 of a walker's middle, 0.25 of one
 * carrying something: the guide's .32 and .42 in Zionnel's units, where people are 0.57 the size of Lavahold's street
 * folk. Asked of the ways this lane lays out, over crowns and hides; bridges, stairs and gangways are the lead's own walks
 * with their own room. Used when an errand is made (a way without room is not taken) and by the check.
 */
import { far, type P3 } from "../base";
import { fromSkin, ROCK, SKINS } from "../plan";
import { inSkins, toSkull, toWire } from "../ropes";
import { gap } from "../stone";
import type { Errand } from "./errands";
import { groundOf, WALK } from "./net";
import { bodiesAt } from "./roads";

/** Bridge ends in cells: near its landing a bridge's ropes come down to their anchors on the ground, beside the way. */
const ENDS = new Map<string, { id: string; at: P3 }[]>();
for (const w of WALK.values())
  if (w.kind === "bridge")
    for (const p of [w.pts[0], w.pts[w.pts.length - 1]]) {
      const k = `${Math.floor(p[0] / 8)},${Math.floor(p[2] / 8)}`;
      (ENDS.get(k) ?? ENDS.set(k, []).get(k)!).push({ id: w.id, at: p });
    }
/** The mass whose crown, or whose stair, is under the feet. */
export const support = (on: string | undefined) => {
  if (!on) return null;
  const crown = on.match(/^([^/ ]+)\/(\d+)$/);
  if (crown) return ROCK[crown[1]]?.bodies[+crown[2]] ?? null;
  const w = WALK.get(on) as (ReturnType<typeof WALK.get> & { body?: number }) | undefined;
  if (w?.kind === "stair" && w.body !== undefined) return ROCK[w.ends[0]]?.bodies[w.body] ?? null;
  return null;
};
export const anchoredNear = (p: P3) => {
  const out = new Set<string>();
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const e of ENDS.get(`${Math.floor(p[0] / 8) + i},${Math.floor(p[2] / 8) + j}`) ?? []) if (far(e.at, p) < 3) out.add(e.id);
  return out;
};
/**
 * What is in the way at the chest over a point of a way, for a room: "" if nothing. Kept by the point (to a quarter
 * unit) and the room, since many ways cross the same crowns; the ropes of one's own bridges are let pass afterwards.
 */
const SEEN = new Map<string, string>();
const obstacle = (p: P3, skin: ReturnType<typeof SKINS.find> | null, room: number, own: Set<string>): string => {
  const key = `${Math.round(p[0] * 4)},${Math.round(p[1] * 4)},${Math.round(p[2] * 4)},${room}`;
  let why = SEEN.get(key);
  if (why === undefined) {
    why = "";
    const g = groundOf(p, 0.8, 0.8)?.on;
    // Bridges, stairs and gangways are the lead's walks with their own room: not asked here.
    if (!(g && WALK.has(g)) && !anchoredNear(p).size) {
      // The hide one walks on, and its tent above, are not in the way (the tent's cloth is high over the heads); its
      // rim cables go down from the rim one walks along.
      const on = skin ?? SKINS.find((k) => fromSkin(k, p[0], p[2]).k < 1.05) ?? null;
      const skip = (id: string) => id === g || (!!on && id.startsWith(`${on.id} rim`));
      const q: P3 = [p[0], p[1] + 0.5, p[2]];
      // The mass one stands on is under the feet, not in the way (between two points of a way the crown's lumps may
      // rise a little over the line); any other rock within the room is.
      const under = support(g);
      const rock = bodiesAt(q[0], q[2]).find((b) => b !== under && !b.aside && b.lo < q[1] + 1 && b.top > q[1] - 1 && gap(b, q) < room);
      const w = toWire(q, skip);
      why = rock ? `rock (on ${g ?? "?"})` : w.off < room ? `the cable ${w.id}` : inSkins(q, room, on?.id) ? "a skin or its tent" : toSkull(q) < room ? "the Skull" : "";
    }
    SEEN.set(key, why);
  }
  // The rails and hand ropes of the bridges on one's own way are beside the walk, not in it.
  return why.startsWith("the cable ") && own.has(why.slice(10)) ? "" : why;
};
/** What is in the way of an errand's walks at the chest, or "" if nothing; every `every`-th point. */
export const roomless = (e: Errand, every = 3, wider = 1): string => {
  // The rails and hand ropes of the bridges on one's own way are beside the walk, not in it.
  const own = new Set(e.walks ?? []);
  // The way back is the way out reversed: the walks before the turn are enough.
  for (const s of e.steps.slice(0, e.turn ?? e.steps.length)) {
    if (s.kind !== "walk") continue;
    const room = (s.load ? 0.25 : 0.18) * wider;
    // The first and last steps are at a door or a stall: a step from the wall of the house.
    for (let i = 2; i < s.pts.length - 2; i += every) {
      const p = s.pts[i];
      if (far(p, s.pts[0]) < 1.5 || far(p, s.pts[s.pts.length - 1]) < 1.5) continue;
      const why = obstacle(p, s.skins?.[i] ?? null, room, own);
      if (why) return `no room for ${s.load ?? "the body"} at ${p.map((v) => v.toFixed(1)).join(",")}: ${why}`;
    }
  }
  return "";
};

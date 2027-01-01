/**
 * Where the eye of Zionnel's page may stand, and what one sees past. Numbers only: rock, the Skull, the bones, the hides
 * and their cloth, the bridges, homes and stalls, as `clearview.ts` measures them. A great tent's inside counts as open
 * air here (one looks at its stalls from under the cloth): only the hide one would stand in and the cloth itself don't.
 */
import { cos, sin, type P3 } from "../base";
import type { View } from "../rooms/move";
import { inThings, thin } from "../clearview";
import { fromSkin, rimOf, SKINS, toRock } from "../plan";
import { TENT, tentAt, toSkull, toWire } from "../ropes";

/** The lowest the eye goes: under it there is only fog, whatever the tide. */
export const LOWEST = 8;
/** The eye keeps so much room round it: nearer the picture would be cut open. */
export const ROOM = 1;

/** In a hide (with what hangs under it) or in the cloth over it? */
export const inCloth = (p: P3, room: number): boolean => {
  for (const s of SKINS) {
    const d = Math.hypot(p[0] - s.x, p[2] - s.z);
    if (d > s.a * 1.1 + room || p[1] < s.y - 11 - room) continue;
    if (d > rimOf(s, Math.atan2(p[2] - s.z, p[0] - s.x) - s.face) + room) continue;
    if (p[1] < fromSkin(s, p[0], p[2]).y + room) return true;
    const t = tentAt(TENT[s.id], p[0], p[2]);
    if (t.k < TENT[s.id].cover && Math.abs(p[1] - t.y) < room) return true;
  }
  return false;
};

/** Is the eye out in the open there, with a little room round it? */
export const open = (p: P3, room = ROOM): boolean =>
  p[1] >= LOWEST && toRock(p, room + 2).off >= room && toSkull(p) >= room && toWire(p, thin).off >= room && !inCloth(p, room) && !inThings(p, room);

/** How far off something solid must be from the end of a line for it to be in the way there: what was pressed lies on it. */
const END = 3;
/**
 * Does one see from the eye to a point? Rock, bones and the Skull are distances, so open air takes a few steps; the cloth is
 * asked every 0.8. Homes and stalls are outlines wider than what is drawn: only their middles hide something.
 */
export const sees = (e: P3, p: P3): boolean => {
  const l = Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]);
  let next = 0;
  for (let t = 0.8; t < l - END; t += 0.8) {
    const q: P3 = [e[0] + ((p[0] - e[0]) * t) / l, e[1] + ((p[1] - e[1]) * t) / l, e[2] + ((p[2] - e[2]) * t) / l];
    if (inCloth(q, 0.4) || inThings(q, -0.6)) return false;
    if (t < next) continue;
    const d = Math.min(toRock(q, 12).off, toSkull(q), toWire(q, thin).off);
    if (d < 0) return false;
    next = t + d;
  }
  return true;
};

/**
 * The view back in the city from a building: from the side it shows itself from (`v`), further off, so that one sees what
 * stands round it. Where that is shut, from higher up or round the corner; only then from where it is hidden itself. Null
 * when no place near it is out in the open.
 */
export const nearBy = (v: View): View | null => {
  let second: View | null = null;
  for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI])
    for (const pitch of [v.pitch, 0.6, 0.9, 1.2])
      for (const k of [1.8, 1.5, 1.25, 1]) {
        if (pitch < v.pitch) continue;
        const to = { ...v, far: Math.max(24, v.far * k), yaw: v.yaw + turn, pitch };
        const e: P3 = [v.aim[0] + sin(to.yaw) * cos(pitch) * to.far, v.aim[1] + sin(pitch) * to.far, v.aim[2] + cos(to.yaw) * cos(pitch) * to.far];
        if (!open(e, 2)) continue;
        if (sees(e, v.aim)) return to;
        second ??= to;
      }
  return second;
};

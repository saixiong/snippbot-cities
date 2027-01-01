/**
 * Drop-and-catch (section 8): hold up a yellow flag, step off a ledge, and a trained cliff dragon collects you. Regulars
 * read a book on the way. One regular jumps from the rim of a tall crown; the dragon waits on the crown, flies out and
 * round, passes under the ledge at the very moment the faller arrives there, carries them round and lands back on the
 * crown, where they get off and walk to the rim again. The fall is the only time anybody outdoors has no footing, and they
 * are always caught: the check asks that the dragon's back is under them when the fall ends.
 */
import * as THREE from "three";
import { add, cos, far, sin, unit, type P3 } from "../base";

import { crownAt, edge, place, type Body } from "../stone";
import { topAt } from "../strewn";
import { act, going, type Pose } from "./acts";
import { loopOf, onLoop, PERCHES, smoothLoop, type Loop , clearOf } from "./flight";
import { lookOf, type Load, type Look, UNIT } from "./folk";
import { ball, box, one, painted, rod } from "./shapes";
import { G } from "./machines";

export const FALL = 11;
const FALL_TIME = Math.sqrt((2 * FALL) / G);
const SPEED = 10;
export interface Drop {
  perch: P3;
  ledge: P3;
  /** out from the rim */
  out: P3;
  catchAt: P3;
  loop: Loop;
  /** distance round the loop where the dragon passes under the ledge */
  dCatch: number;
  wait: number;
  walk: number;
  period: number;
  who: Look;
  body: Body;
}
export const DROP: Drop | null = (() => {
  // The tallest crowns a dragon can sit on first; round each crown at sixteen places; the flight round wide, then
  // tighter, then wider (the towers change, and a ledge is wanted that a dragon can reach).
  const tall = PERCHES.filter((p) => p.size === "dragon" && p.rock.top > 80).sort((x, y) => y.rock.top - x.rock.top);
  for (const sp of [1, 0.7, 1.4])
  for (const p of tall) {
    const b = p.rock.bodies.reduce((m, q) => (q.top > m.top ? q : m));
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const R = edge(b, a, Math.min(b.top, crownAt(b, a, 1)));
      const ledge = place(b, [sin(a) * R * 0.94, crownAt(b, a, 0.94), cos(a) * R * 0.94]);
      const out = unit([ledge[0] - b.x, 0, ledge[2] - b.z]);
      const catchAt: P3 = add(ledge, [out[0] * 2.5, -FALL, out[2] * 2.5]);
      // The fall must be clear of the rock and everything else.
      const fall = Array.from({ length: 8 }, (_, i): P3 => add(ledge, [out[0] * 2.5 * ((i + 1) / 8), -FALL * ((i + 1) / 8) ** 2, out[2] * 2.5 * ((i + 1) / 8)]));
      if (!clearOf(fall.slice(2), 1.6, { ends: 0 })) continue;
      const side: P3 = [-out[2], 0, out[0]];
      const perch: P3 = [p.at[0], p.at[1] + 0.8, p.at[2]];
      // Out from the crown, round wide, in under the ledge from the side, on and up, and back to land.
      const wp: P3[] = [
        perch,
        add(perch, [out[0] * 6, 7, out[2] * 6]),
        add(ledge, [out[0] * 28 * sp + side[0] * 22 * sp, 2, out[2] * 28 * sp + side[2] * 22 * sp]),
        add(catchAt, [out[0] * 10 * sp + side[0] * 26 * sp, -3, out[2] * 10 * sp + side[2] * 26 * sp]),
        add(catchAt, [side[0] * 9, -1.2, side[2] * 9]),
        [catchAt[0], catchAt[1] - 1.2, catchAt[2]],
        add(catchAt, [-side[0] * 12 + out[0] * 6, 0, -side[2] * 12 + out[2] * 6]),
        add(ledge, [out[0] * 22 * sp - side[0] * 24 * sp, 6, out[2] * 22 * sp - side[2] * 24 * sp]),
        add(perch, [-out[0] * 2 - side[0] * 6, 8, -out[2] * 2 - side[2] * 6]),
      ];
      const pts = smoothLoop(wp, 12);
      const away = pts.filter((q) => far(q, perch) > 9);
      if (!clearOf(away, 3, { ends: 0 })) continue;
      const loop = loopOf("drop", pts, 3);
      // Where it passes nearest the point under the ledge.
      let best = 0;
      for (let i = 1; i < pts.length; i++) if (far(pts[i], catchAt) < far(pts[best], catchAt)) best = i;
      const walk = far(perch, ledge) / 0.55;
      const wait = Math.max(8, walk + 4);
      return { perch, ledge, out, catchAt, loop, dCatch: loop.cum[best], wait, walk, period: wait + loop.len / SPEED, who: lookOf("wingfolk", 4242), body: b };
    }
  }
  return null;
})();
/** The moment the fall ends and the dragon's back is under it, seconds into the cycle. */
export const catchTime = (d: Drop) => d.dCatch / SPEED;
export interface DropNow {
  dragon: { at: P3; ahead: P3 };
  rider: { at: P3; face: number; pose: Pose; phase: "wait" | "fall" | "ride" | "walk"; load: Load };
}
/** Where the dragon and the regular are, `t` seconds in. The cycle starts as the dragon takes off. */
export const dropAt = (d: Drop, t: number): DropNow => {
  const u = ((t % d.period) + d.period) % d.period;
  const fly = d.loop.len / SPEED;
  const dragon = u < fly ? onLoop(d.loop, u * SPEED) : { at: d.perch, ahead: unit([d.out[0], 0, d.out[2]]) as P3 };
  const tCatch = d.dCatch / SPEED;
  const face = Math.atan2(d.out[0], d.out[2]);
  let rider: DropNow["rider"];
  if (u < tCatch - FALL_TIME || u >= fly + d.walk) {
    // On the rim with the yellow flag up, reading the sky.
    rider = { at: d.ledge, face, pose: act("wave", t), phase: "wait", load: "flag" };
  } else if (u < tCatch) {
    const k = (u - (tCatch - FALL_TIME)) / FALL_TIME;
    rider = { at: add(d.ledge, [d.out[0] * 2.5 * k, -FALL * k * k, d.out[2] * 2.5 * k]), face, pose: act("fall", t), phase: "fall", load: "flag" };
  } else if (u < fly) {
    // On the dragon's back, reading.
    rider = { at: add(dragon.at, [0, 1.0, 0]), face: Math.atan2(dragon.ahead[0], dragon.ahead[2]), pose: act("sit", t), phase: "ride", load: "book" };
  } else {
    const k = (u - fly) / d.walk;
    const at: P3 = [d.perch[0] + (d.ledge[0] - d.perch[0]) * k, 0, d.perch[2] + (d.ledge[2] - d.perch[2]) * k];
    const y = topAt(d.body, at[0], at[2]);
    at[1] = Number.isFinite(y) ? y : d.perch[1] - 0.8;
    rider = { at, face, pose: going(((u - fly) * 0.55) / (1.1 * d.who.tall * UNIT), 1.1, "one"), phase: "walk", load: "book" };
  }
  return { dragon, rider };
};
/** Its dragon, drawn: lean, horned, storm-coloured, wings that beat. */
export class DropDraw {
  readonly group = new THREE.Group();
  private body: THREE.Mesh;
  private wings: THREE.Mesh[];
  constructor(plain: THREE.Material) {
    this.body = new THREE.Mesh(one(ball(0, 0, 0, 0.5, 0.42, 1.6, 7, "#5a6a88"), rod([0, 0.2, 1.4], [0, 0.8, 2.6], 0.22, "#5a6a88", 5), box(0.4, 0.3, 0.8, 0, 0.9, 2.9, "#5a6a88"), painted(new THREE.ConeGeometry(0.2, 4, 5).rotateX(-Math.PI / 2).translate(0, 0, -3.4), "#5a6a88"), box(0.6, 0.15, 0.8, 0, 0.45, 0.1, "#7a2f2f"), ...[-1, 1].map((s) => painted(new THREE.ConeGeometry(0.08, 0.7, 4).rotateX(-1.1).translate(s * 0.15, 1.2, 2.7), "#efe3c8"))), plain);
    this.wings = [-1, 1].map((s) => {
      const w = new THREE.Mesh(one(box(3.6, 0.06, 1.6, s * 1.8, 0, -0.2, "#4a5a78"), rod([0, 0, 0.4], [s * 3.6, 0, 0.1], 0.07, "#2a3040", 4)), plain);
      w.position.set(s * 0.3, 0.2, 0.2);
      this.body.add(w);
      return w;
    });
    this.body.castShadow = true;
    this.group.add(this.body);
  }
  tick(d: Drop, n: DropNow, t: number) {
    this.body.position.set(...n.dragon.at);
    this.body.lookAt(n.dragon.at[0] + n.dragon.ahead[0], n.dragon.at[1] + n.dragon.ahead[1], n.dragon.at[2] + n.dragon.ahead[2]);
    const sitting = far(n.dragon.at, d.perch) < 0.5;
    const flap = sitting ? -0.9 : sin(t * 3.4) * 0.65;
    this.wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * flap));
  }
}

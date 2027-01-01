/**
 * The canals along the floors of the hollow roots: clear water, in the shape flow.ts draws the city's other runs in. What
 * a root has drunk wells out of its wall at the higher mouth, runs down beside the walkers and falls out at the lower one.
 */
import { mix, type V3 } from "./base";
import { burlsOf } from "./burls";
import type { Joint, Run } from "./glim";
import { canalAt, EYE, halfOf, HOLLOWS, inside, outletOf, SPRING, wallOver } from "./hollow";
import "./homes"; // the streets are whole only when the homes have grown theirs
import { WAYS } from "./net";

const joints = new Map<string, Joint>();
const canals: Run[] = [];
/** how far below the floor the water stands */
export const LEVEL = -0.04;
for (const h of HOLLOWS) {
  if (!h.canal) continue;
  const w = WAYS[h.way];
  const { side, from, w: wide } = h.canal;
  const up = from === "a" ? 1 : -1;
  const [d0, d1] = from === "a" ? [h.from + SPRING, h.to - outletOf(h)] : [h.to - SPRING, h.from + outletOf(h)];
  const at = (d: number, x: number, y: number) => inside(w, d, side * x, y);
  const joint = (name: string, p: V3, what: string) => (joints.set(`${h.id}-${name}`, { id: `${h.id}-${name}`, p, what }), `${h.id}-${name}`);
  const run = (a: string, b: string, kind: Run["kind"], pts: V3[], w = wide) => canals.push({ id: `${a}>${b}`, from: a, to: b, kind, pts, w, water: true, on: h.id });
  const mid = (d: number) => canalAt(h, halfOf(w, d)).middle;
  // it lies level or falls, never climbs, whatever the floor beside it does
  const n = Math.max(4, Math.round(Math.abs(d1 - d0) / 1.4));
  const line: V3[] = [];
  let y = Infinity;
  for (let i = 0; i <= n; i++) {
    const d = mix(d0, d1, i / n);
    const p = at(d, mid(d), LEVEL);
    y = Math.min(y - 0.002, p[1]);
    line.push([p[0], y, p[2]]);
  }
  // at its end it turns aside and leaves through the foot of the wall (hollow-grown.ts), on a spout of its own bark
  const half = halfOf(w, d1);
  for (const [x, on, less] of [[0.35, 0.35, 0.02], [0.8, 0.5, 0.06], [1.15, 0.55, 0.12]] as const) {
    const p = at(d1 + up * on, mix(mid(d1), half, x), 0);
    line.push([p[0], (y = y - less), p[2]]);
  }
  const wall = wallOver(h, halfOf(w, d0), side, d0, EYE);
  // it comes out level and bends down into the bowl under it
  const leap = Array.from({ length: 8 }, (_, i) => i / 7).map((t) => at(d0 - up * 0.2 * (1 - t), mix(wall + 0.12, mid(d0), t), mix(EYE - 0.08, LEVEL, t * t)));
  const spring = joint("spring", leap[0], "a knothole in a hollow root's wall, where what it has drunk wells out");
  const head = joint("head", line[0], "the head of a root canal");
  const lip = joint("lip", line[line.length - 1], "where a root canal leaves its tunnel");
  run(spring, head, "fall", [...leap.slice(0, -1), line[0]], 0.5);
  run(head, lip, "channel", line);
  // and down past the root's flank into the still water
  const top = line[line.length - 1];
  const drop = (x: number, y: number): V3 => {
    const p = at(d1 + up * 0.55, half * 1.05 + x, 0);
    return [p[0], y, p[2]];
  };
  const foot = drop(1.7, 0.12);
  const pool = joint("pool", foot, "the still water under a hollow root");
  run(lip, pool, "fall", [top, drop(1, top[1] - 0.5), drop(1.45, mix(top[1], foot[1], 0.35)), foot], wide * 0.55);
}
/** The runs of the root canals, and their joints: they are nobody's glim, and no rule closes them. */
export const CANALS: readonly Run[] = canals;
export const CANAL_JOINTS: ReadonlyMap<string, Joint> = joints;
/** The bowl the spring falls into, and the spout at the foot of the wall: small ones, for there is little room in a root. */
export const CANAL_BURLS = burlsOf(CANALS, joints, 1.2);

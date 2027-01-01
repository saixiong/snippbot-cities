/**
 * Ways to cheer, for the Pit. The street's body (`figure.ts`, lane rules) has one "cheer": both fists at the height of the
 * face, so a row that cheers reads as people hiding their eyes (review 9). Here a standing body with its arms hanging is
 * taken and each arm is turned at the shoulder and bent at the elbow into one of several ways to cheer: both arms up, one
 * fist up, arms wide, waving beside the head, hands together over the head, both fists up beside the head, pointing up at
 * the sand. The face stays free in all of them (`faceFree`, a check); the arms that wave swing at the shoulder in the
 * shader (limb 6, `work` in the gait) or sway slowly (limb 7), the others are held still.
 *
 * The Pit's bodies come from `PitCrowd`, a `Batch` like the street's `Crowd`, which knows these ways besides the plain looks.
 */
import * as THREE from "three";
import { Batch } from "../crowd";
import { BODY, bodyGeometry, cutOf, dyesOf, type Look } from "../figure";
import type { Folk } from "../land";
import type { Weather } from "../stuff";

/** A look, and for a cheering body which way it cheers (an index into `CHEERS`). */
export type PitLook = Look & { cheer?: number };
type V = readonly [number, number, number];
/** One arm: where the upper arm points from the shoulder and the forearm from the elbow (x outward, y up, z ahead), and how it moves. */
interface Arm {
  upper: V;
  fore: V;
  /** 0 held still, 6 waves at the shoulder with the body's work, 7 sways slowly */
  moves: 0 | 6 | 7;
}
/** A way to cheer: what the left and the right arm do; `null` leaves the arm hanging. */
export interface Cheer {
  name: string;
  left: Arm | null;
  right: Arm | null;
}
const arm = (upper: V, fore: V = upper, moves: Arm["moves"] = 6): Arm => ({ upper, fore, moves });
export const CHEERS: readonly Cheer[] = [
  { name: "both arms up", left: arm([0.3, 1, 0.05]), right: arm([0.3, 1, 0.05]) },
  { name: "one fist up", left: null, right: arm([0.18, 1, 0.12], [0.05, 1, 0.2]) },
  { name: "arms wide", left: arm([1, 0.8, 0.05]), right: arm([1, 0.8, 0.05]) },
  { name: "waving beside the head", left: null, right: arm([0.75, 0.55, 0.05], [0.15, 1, 0.05], 7) },
  { name: "hands together over the head", left: arm([0.12, 1, 0.1], [-0.85, 1, 0.12], 7), right: arm([0.12, 1, 0.1], [-0.85, 1, 0.12], 7) },
  { name: "both fists up beside the head", left: arm([1, 0.35, 0.1], [0.08, 1, 0.08], 0), right: arm([1, 0.35, 0.1], [0.08, 1, 0.08], 0) },
  { name: "pointing up at the sand", left: null, right: arm([0.22, 0.85, 0.55], [0.22, 0.85, 0.6], 0) },
  { name: "left fist up", left: arm([0.2, 1, 0.08], [0.06, 1, 0.15], 6), right: null },
];
/** The one used to point at a fight while it goes on; the others are for the end of a bout. */
export const POINT = 6;
/** The ways a watcher may cheer at a bout's end, picked by lot. */
export const CHEER_WAYS = CHEERS.map((_, i) => i).filter((i) => i !== POINT);

const LEFT = 3;
const RIGHT = 4;
/**
 * Whether a point of an arm (in the body's own frame, standing, looking along +z) hides the face: 1 when it is before it,
 * as seen from the front, 2 when it is inside the head. The face is the head's ball (`figure.ts`: at the neck plus 1.08
 * heads, a little taller than wide) and a margin round it, from the chin to the crown.
 */
export function faceFault(folk: Folk, x: number, y: number, z: number): 0 | 1 | 2 {
  const b = BODY[folk];
  const h = b.head;
  const tall = folk === "elf" ? 1.24 : folk === "gnome" ? 0.94 : 1.08;
  const cy = b.high - h * 2.1 + h * 1.08;
  if (Math.hypot(x / h, (y - cy) / (h * tall), z / h) < 0.95) return 2;
  return Math.abs(x) < h * 1.25 && y > cy - h * tall * 0.8 && y < cy + h * tall && z > 0 ? 1 : 0;
}
/** A body with its arms put the way `c` cheers: the same triangles as the plain standing body, the arms turned. */
export function cheerGeometry(l: Look, c: Cheer, coarse = false): THREE.BufferGeometry {
  const g = bodyGeometry({ ...l, load: "none", pose: "stand" }, coarse);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const nor = g.getAttribute("normal") as THREE.BufferAttribute;
  const hinge = g.getAttribute("hinge") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (const [limb, a, s] of [[LEFT, c.left, -1], [RIGHT, c.right, 1]] as const) {
    if (!a) continue;
    const mine: number[] = [];
    for (let i = 0; i < pos.count; i++) if (Math.round(hinge.getX(i)) === limb) mine.push(i);
    if (!mine.length) continue;
    const was = mine.map((i) => [new THREE.Vector3().fromBufferAttribute(pos, i), new THREE.Vector3().fromBufferAttribute(nor, i)] as const);
    const ys = was.map(([p]) => p.y);
    const [top, low] = [Math.max(...ys), Math.min(...ys)];
    const mean = (pick: (y: number) => boolean) => {
      const m = new THREE.Vector3();
      let k = 0;
      for (const [p] of was) if (pick(p.y)) (m.add(p), k++);
      return m.divideScalar(Math.max(1, k));
    };
    // The shoulder: the top of the arm; the hand: its bottom. The elbow lies half way, as `figure.ts` draws it.
    const S = mean((y) => y > top - 0.03);
    const H = mean((y) => y < low + 0.03);
    const long = S.distanceTo(H);
    const axis = H.clone().sub(S).normalize();
    const E = S.clone().addScaledVector(axis, long * 0.53);
    // Where a people's head is wider than its shoulders (a gnome's), an arm goes up further out and a little back, so it
    // never passes before the face or through the head: tried wider until it is clear.
    for (let k = 0; k <= 12; k++) {
      const dir = (d: V) => new THREE.Vector3(d[0] * s + s * 0.14 * k, d[1], d[2] - 0.07 * k).normalize();
      const U = dir(a.upper);
      const F = dir(a.fore);
      const q1 = new THREE.Quaternion().setFromUnitVectors(axis, U);
      const q2 = new THREE.Quaternion().setFromUnitVectors(axis, F);
      const E2 = S.clone().addScaledVector(U, long * 0.53);
      let hides = false;
      was.forEach(([p, m], j) => {
        const upper = v.copy(p).sub(S).dot(axis) < long * 0.53;
        if (upper) v.copy(p).sub(S).applyQuaternion(q1).add(S);
        else v.copy(p).sub(E).applyQuaternion(q2).add(E2);
        n.copy(m).applyQuaternion(upper ? q1 : q2);
        // The shoulder itself (a steel ball on a guard's or a lord's) sits where it sits, whatever the arm does.
        if (p.distanceTo(S) > long * 0.3 && faceFault(l.folk, v.x, v.y, v.z)) hides = true;
        const i = mine[j];
        pos.setXYZ(i, v.x, v.y, v.z);
        nor.setXYZ(i, n.x, n.y, n.z);
        hinge.setXYZ(i, a.moves, S.y, S.z);
      });
      if (!hides) break;
    }
  }
  pos.needsUpdate = nor.needsUpdate = hinge.needsUpdate = true;
  g.computeBoundingSphere();
  return g;
}
const keyOf = (l: PitLook) => `${l.folk} ${l.dress} ${l.load} ${cutOf(l)} ${l.pose ?? ""} ${l.cheer ?? ""}`;
const geometryOf = (l: PitLook, coarse: boolean) => (l.cheer === undefined ? bodyGeometry(l, coarse) : cheerGeometry(l, CHEERS[l.cheer], coarse));

/** The Pit's bodies: the street's `Crowd`, with the ways to cheer besides. Colours as the street's (`dyesOf`, by place in the crowd). */
export class PitCrowd extends Batch {
  private at: Map<string, number>;
  private looks: PitLook[];
  private dyed: Int32Array;
  constructor(looks: readonly PitLook[], many: number, w: Weather, small: boolean) {
    const at = new Map<string, number>();
    const shapes: { near: THREE.BufferGeometry; far: THREE.BufferGeometry }[] = [];
    const kept: PitLook[] = [];
    for (const l of looks) {
      if (at.has(keyOf(l))) continue;
      at.set(keyOf(l), shapes.length);
      kept.push(l);
      shapes.push({ near: geometryOf(l, small), far: geometryOf(l, true) });
    }
    super(shapes, many, w, "folk", small ? 24 : 62);
    this.at = at;
    this.looks = kept;
    this.dyed = new Int32Array(Math.max(1, many)).fill(-1);
  }
  /** How many shapes the crowd keeps, for the cost check. */
  get kinds() {
    return this.looks.length;
  }
  look(l: PitLook) {
    return this.at.get(keyOf(l))!;
  }
  override put(i: number, shape: number, x: number, y: number, z: number, yaw: number, phase: number, step: number, work: number, bow: number, eye: THREE.Vector3 | null, size = 1, pitch = 0) {
    if (this.dyed[i] < 0) {
      this.paint(i, dyesOf(this.looks[shape], `folk:${i}`));
      this.dyed[i] = shape;
    }
    super.put(i, shape, x, y, z, yaw, phase, step, work, bow, eye, size, pitch);
  }
}

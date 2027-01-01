/**
 * What the city's lamps let fall on a person: the same sum as `Lamps.at` (mesh.ts) for a surface facing up, and also
 * where it comes from, so that the lamp's side of a body is lit and the far side is not. Lamps are kept by cell.
 */
import type { Lamp } from "../mesh";

const S = 8;
const key = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512;
export class LampLight {
  private cells = new Map<number, Lamp[]>();
  constructor(all: readonly Lamp[]) {
    for (const l of all) {
      const lo = l.p.map((x) => Math.floor((x - l.r) / S));
      const hi = l.p.map((x) => Math.floor((x + l.r) / S));
      for (let x = lo[0]; x <= hi[0]; x++)
        for (let y = lo[1]; y <= hi[1]; y++)
          for (let z = lo[2]; z <= hi[2]; z++) {
            const k = key(x, y, z);
            const c = this.cells.get(k);
            if (c) c.push(l);
            else this.cells.set(k, [l]);
          }
    }
  }
  /**
   * Into `out`: red, green, blue as the city's skin shows them (0 to 1), the way to the light (x, y, z, its length
   * says how much of the light comes from one side), and when the light wakes (0 to 1 of the Kindling).
   */
  at(x: number, y: number, z: number, out: Float32Array) {
    const list = this.cells.get(key(Math.floor(x / S), Math.floor(y / S), Math.floor(z / S)));
    let r = 0, g = 0, b = 0, w = 0, t = 0, dx = 0, dy = 0, dz = 0;
    if (list)
      for (const l of list) {
        const ax = l.p[0] - x, ay = l.p[1] - y, az = l.p[2] - z;
        const d2 = ax * ax + ay * ay + az * az;
        if (d2 > l.r * l.r) continue;
        const d = Math.sqrt(d2) + 1e-4;
        const f = 1 - d / l.r;
        const k = l.power * f * f * (0.5 + 0.5 * (ay / d));
        r += l.col[0] * k;
        g += l.col[1] * k;
        b += l.col[2] * k;
        w += k;
        t += k * l.when;
        dx += (ax / d) * k;
        dy += (ay / d) * k;
        dz += (az / d) * k;
      }
    out[0] = Math.min(1, Math.sqrt(r * 0.5));
    out[1] = Math.min(1, Math.sqrt(g * 0.5));
    out[2] = Math.min(1, Math.sqrt(b * 0.5));
    const n = w > 0 ? 1 / w : 0;
    out[3] = dx * n;
    out[4] = dy * n;
    out[5] = dz * n;
    out[6] = w > 0 ? t / w : 0;
    return out;
  }
}

/** A light somebody carries: glim pigment on the hands, emberwings over a hummer, a stranger's lent wick. */
export interface Carried {
  p: [number, number, number];
  col: [number, number, number];
  r: number;
  power: number;
}
/** How far each reaches and how strong, as Supper's small lamps: it lights its bearer and those beside them. */
export const CARRIES = { hands: { r: 2.4, power: 0.5 }, embers: { r: 3, power: 0.65 }, wick: { r: 3.6, power: 0.8 } };
/** Who carries what, from where they stand. */
export interface Bearer {
  x: number;
  y: number;
  z: number;
  size: number;
  /** which way they look: their hands, and the light on them, are in front */
  face: number;
  hands: [number, number, number];
  embers?: [number, number, number];
  wick?: boolean;
}
export const carriedBy = (list: readonly Bearer[], out: Carried[] = []) => {
  out.length = 0;
  for (const b of list) {
    const [fx, fz] = [Math.sin(b.face) * 0.3 * b.size, Math.cos(b.face) * 0.3 * b.size];
    out.push({ p: [b.x + fx, b.y + 0.45 * b.size, b.z + fz], col: b.hands, ...CARRIES.hands });
    if (b.embers) out.push({ p: [b.x, b.y + 1.3 * b.size, b.z], col: b.embers, ...CARRIES.embers });
    if (b.wick) out.push({ p: [b.x + fx, b.y + 0.7 * b.size, b.z + fz], col: [1, 0.72, 0.38], ...CARRIES.wick });
  }
  return out;
};
/** Carried lights by cell of four units, made again each picture from those near the eye. */
export class CarriedLight {
  private cells = new Map<number, Carried[]>();
  set(list: readonly Carried[]) {
    for (const c of this.cells.values()) c.length = 0;
    for (const l of list) {
      const lo = l.p.map((x) => Math.floor((x - l.r) / 4));
      const hi = l.p.map((x) => Math.floor((x + l.r) / 4));
      for (let x = lo[0]; x <= hi[0]; x++)
        for (let y = lo[1]; y <= hi[1]; y++)
          for (let z = lo[2]; z <= hi[2]; z++) {
            const k = key(x, y, z);
            const c = this.cells.get(k);
            if (c) c.push(l);
            else this.cells.set(k, [l]);
          }
    }
  }
  /** As LampLight.at: colour, the way to the light, and 0 for when (it is lit as long as it is carried). */
  at(x: number, y: number, z: number, out: Float32Array) {
    const list = this.cells.get(key(Math.floor(x / 4), Math.floor(y / 4), Math.floor(z / 4)));
    let r = 0, g = 0, b = 0, w = 0, dx = 0, dy = 0, dz = 0;
    if (list)
      for (const l of list) {
        const ax = l.p[0] - x, ay = l.p[1] - y, az = l.p[2] - z;
        const d2 = ax * ax + ay * ay + az * az;
        if (d2 > l.r * l.r) continue;
        const d = Math.sqrt(d2) + 1e-4;
        const f = 1 - d / l.r;
        const k = l.power * f * f;
        r += l.col[0] * k;
        g += l.col[1] * k;
        b += l.col[2] * k;
        // which way it comes from is the near lights' to say, the more the nearer: in a dense crowd the many weak ones
        // all round would else take every side from a body. One's own is close: from in front, a little below
        const q = k * k;
        w += q;
        dx += (ax / Math.max(d, 0.4)) * q;
        dy += (ay / Math.max(d, 0.4)) * q;
        dz += (az / Math.max(d, 0.4)) * q;
      }
    out[0] = Math.min(1, Math.sqrt(r * 0.5));
    out[1] = Math.min(1, Math.sqrt(g * 0.5));
    out[2] = Math.min(1, Math.sqrt(b * 0.5));
    const n = w > 0 ? 1 / w : 0;
    out[3] = dx * n;
    out[4] = dy * n;
    out[5] = dz * n;
    out[6] = 0;
    return out;
  }
}

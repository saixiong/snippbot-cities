/** Whether what is drawn holds together: for any city, since it knows only triangles and where rock is. */
import * as THREE from "three";
import type { Kit } from "../src/deep/kit";

/** A drawing as points a hand apart, and which of them hang together with the rock. */
export const STEP = 0.36;
export class Solid {
  private cells = new Map<string, [number, number, number]>();
  private held = new Set<string>();
  private key = (x: number, y: number, z: number) =>
    [x, y, z].map((v) => Math.floor(v / STEP)).join();
  add(k: Kit, to: (p: THREE.Vector3) => THREE.Vector3 = (p) => p) {
    const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
    for (const { pos } of k.parts.values()) {
      for (let i = 0; i < pos.length; i += 9) {
        const p = [a, b, c].map((v, n) =>
          to(v.set(pos[i + n * 3], pos[i + n * 3 + 1], pos[i + n * 3 + 2])),
        );
        const long = Math.max(
          p[0].distanceTo(p[1]),
          p[1].distanceTo(p[2]),
          p[2].distanceTo(p[0]),
        );
        const n = Math.max(1, Math.ceil(long / (STEP * 0.8)));
        for (let u = 0; u <= n; u++)
          for (let v = 0; v <= n - u; v++) {
            const q = (e: "x" | "y" | "z") =>
              p[0][e] + ((p[1][e] - p[0][e]) * u + (p[2][e] - p[0][e]) * v) / n;
            const at: [number, number, number] = [q("x"), q("y"), q("z")];
            const key = this.key(...at);
            if (!this.cells.has(key)) this.cells.set(key, at);
          }
      }
    }
  }
  private spread(first: string[], seen: Set<string>) {
    const open = [...first];
    for (const k of open) seen.add(k);
    while (open.length) {
      const [x, y, z] = open.pop()!.split(",").map(Number);
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++)
          for (let l = -1; l < 2; l++) {
            const k = `${x + i},${y + j},${z + l}`;
            if (seen.has(k) || !this.cells.has(k)) continue;
            seen.add(k);
            open.push(k);
          }
    }
  }
  /** The middles of whatever isn't made fast to anything that stands on rock. */
  loose(rock: (x: number, y: number, z: number) => boolean) {
    this.held.clear();
    this.spread(
      [...this.cells].filter(([, p]) => rock(...p)).map(([k]) => k),
      this.held,
    );
    const out: string[] = [];
    const seen = new Set(this.held);
    for (const [k] of this.cells) {
      if (seen.has(k)) continue;
      const one = new Set<string>();
      this.spread([k], one);
      const mid = [0, 0, 0];
      for (const q of one) {
        seen.add(q);
        this.cells.get(q)!.forEach((v, i) => (mid[i] += v / one.size));
      }
      out.push(`${one.size} at ${mid.map((v) => v.toFixed(1)).join()}`);
    }
    return out;
  }
  /** Whether something that is held is near a point. */
  has(p: readonly number[], far = 1) {
    const [x, y, z] = p.map((v) => Math.floor(v / STEP));
    for (let i = -far; i <= far; i++)
      for (let j = -far; j <= far; j++)
        for (let l = -far; l <= far; l++)
          if (this.held.has(`${x + i},${y + j},${z + l}`)) return true;
    return false;
  }
}

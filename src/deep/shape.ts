/**
 * The shape of a building as it is drawn: the outline of its walls at any height. The rooms inside take
 * their walls from it, so what one sees from outside is what one stands in. Nothing here draws.
 */
import type { Stuff } from "./kit";

export type P2 = [x: number, z: number];
/** A wall all the way round, cut through at one height. */
export interface Loop {
  /** its corners in order, with the inside on the left of each side */
  pts: P2[];
  /** which solid of the drawing it is */
  of: number;
  area: number;
  /** where several make one room together: which solids those are */
  parts?: number[];
}
/** Triangles of one stuff, as in the big meshes. */
export interface Soup {
  stuff: Stuff;
  pos: Float32Array;
  nor: Float32Array;
  col: Float32Array;
  win?: Float32Array;
}

export const areaOf = (p: readonly P2[]) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [q, r] = [p[i], p[(i + 1) % p.length]];
    a += q[0] * r[1] - r[0] * q[1];
  }
  return a / 2;
};
/** The outline without its dents. */
export const hull = (pts: readonly P2[]): P2[] => {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (all: P2[]) => {
    const out: P2[] = [];
    for (const c of all) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        const turn =
          (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (turn > 1e-7) break;
        out.pop();
      }
      out.push(c);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
};
/** How far inside a convex outline a point is; less than 0 is outside. */
export const depth = (pts: readonly P2[], x: number, z: number) => {
  let least = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dz);
    if (l < 1e-6) continue;
    least = Math.min(least, (dx * (z - a[1]) - dz * (x - a[0])) / l);
  }
  return least;
};
/** What is left of a convex outline on one side of a line: where `f` isn't under 0. */
export const clip = <T>(
  pts: readonly T[],
  f: (p: T) => number,
  mix: (a: T, b: T, t: number) => T,
): T[] => {
  const out: T[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
    const [p, q] = [f(a), f(b)];
    if (p >= 0) out.push(a);
    if (p >= 0 !== q >= 0) out.push(mix(a, b, p / (p - q)));
  }
  return out.length > 2 ? out : [];
};

/** All the solids of one building, and what a cut through them at some height looks like. */
export class Body {
  /** of every triangle of every soup, which solid it belongs to */
  readonly of: Int32Array[];
  readonly solids: number;
  /** how high each solid goes */
  readonly tops: number[];
  constructor(readonly soups: readonly Soup[]) {
    // Triangles that share corners are one solid.
    const up: number[] = [];
    const root = (i: number) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
    const known = new Map<string, number>();
    const corner = (s: number, p: Float32Array, i: number) => {
      const key = `${s},${Math.round(p[i * 3] * 500)},${Math.round(p[i * 3 + 1] * 500)},${Math.round(p[i * 3 + 2] * 500)}`;
      let n = known.get(key);
      if (n === undefined) {
        known.set(key, (n = up.length));
        up.push(n);
      }
      return n;
    };
    const first = soups.map(({ pos }, s) => {
      const out = new Int32Array(pos.length / 9);
      for (let t = 0; t < out.length; t++) {
        const [a, b, c] = [0, 1, 2].map((j) => root(corner(s, pos, t * 3 + j)));
        up[b] = a;
        up[root(c)] = a;
        out[t] = a;
      }
      return out;
    });
    const names = new Map<number, number>();
    this.of = first.map((o) =>
      o.map((x) => {
        const r = root(x);
        if (!names.has(r)) names.set(r, names.size);
        return names.get(r)!;
      }),
    );
    this.solids = names.size;
    this.tops = new Array(names.size).fill(-Infinity);
    soups.forEach(({ pos }, s) =>
      this.of[s].forEach((of, t) => {
        for (const j of [1, 4, 7])
          this.tops[of] = Math.max(this.tops[of], pos[t * 9 + j]);
      }),
    );
  }
  /** Every wall that goes all the way round at this height. */
  slice(y: number, stuffs?: readonly Stuff[]): Loop[] {
    const h = y + 1.7e-4; // never through a corner
    const next = new Map<string, { p: P2; to: string[]; of: number }>();
    const node = (of: number, p: P2) => {
      const key = `${of},${Math.round(p[0] * 250)},${Math.round(p[1] * 250)}`;
      if (!next.has(key)) next.set(key, { p, to: [], of });
      return key;
    };
    this.soups.forEach(({ stuff, pos }, s) => {
      if (stuffs && !stuffs.includes(stuff)) return;
      for (let t = 0; t < pos.length / 9; t++) {
        const cut: P2[] = [];
        for (let j = 0; j < 3; j++) {
          const [a, b] = [t * 9 + j * 3, t * 9 + ((j + 1) % 3) * 3];
          const [p, q] = [pos[a + 1] - h, pos[b + 1] - h];
          if (p > 0 === q > 0) continue;
          const f = p / (p - q);
          cut.push([
            pos[a] + (pos[b] - pos[a]) * f,
            pos[a + 2] + (pos[b + 2] - pos[a + 2]) * f,
          ]);
        }
        if (cut.length < 2) continue;
        const of = this.of[s][t];
        const [a, b] = [node(of, cut[0]), node(of, cut[1])];
        if (a === b) continue;
        next.get(a)!.to.push(b);
        next.get(b)!.to.push(a);
      }
    });
    const out: Loop[] = [];
    const seen = new Set<string>();
    for (const [start, { of }] of next) {
      if (seen.has(start)) continue;
      const pts: P2[] = [];
      const heap = [start];
      let open = false;
      seen.add(start);
      while (heap.length) {
        const n = next.get(heap.pop()!)!;
        pts.push(n.p);
        if (new Set(n.to).size < 2) open = true;
        for (const k of n.to)
          if (!seen.has(k)) {
            seen.add(k);
            heap.push(k);
          }
      }
      if (open || pts.length < 3) continue;
      const round = hull(pts);
      if (round.length < 3) continue;
      out.push({ pts: round, of, area: areaOf(round) });
    }
    return out.sort((a, b) => b.area - a.area);
  }
}

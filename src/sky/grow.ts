/**
 * Rooms that were added to a building. Each is a storey under its roof: the drawing is cut through near the
 * top of its highest floor, all that is over the cut goes up, and the walls go on from the cut to where
 * they are now. So a round tower gets a round room and a teapot a longer belly, and the roof stays a roof.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Kit, WINDOWS, type Piece, type Stuff } from "./kit";
import { GOLD } from "./city";
import { HUTS, levelsOf, meet, type Level } from "./levels";
import { SPOT } from "./plan";
import { BUILDING } from "./register";
import { Body, type Loop, type P2, type Soup } from "./shape";
import type { Moving } from "./wonders";

/** How a building is stretched: from which height on, and how much for all of its rooms. */
export interface Stretch {
  /** how many rooms */
  many: number;
  /** in the building's own heights */
  cut: number;
  by: number;
  /** how high one of the rooms is */
  each: number;
  /** what is over the cut but stands beside the house stays where it is */
  stays: ReadonlySet<number>;
}

/** Where to cut a building for so many rooms more. */
export function stretchOf(
  body: Body,
  levels: readonly Level[],
  many: number,
  /** its highest floor is in a tower that stands against the rest of it */
  beside = false,
): Stretch {
  const last = levels[levels.length - 1];
  const least = Math.min(...levels.map((l) => l.h));
  const each = Math.min(1.5 * least, Math.max(least, last.h));
  // As high as its walls still stand as wide as they do on the floor; a dome or a cone is cut lower.
  // Where a ring, a lamp or a balcony would be cut through and drawn out long, another height is better.
  const whole = Math.max(...last.loops.map((l) => l.area));
  const size = (l: Loop) => l.area;
  const solid = (l: Loop) => l.parts ?? [l.of];
  // Walls that were said by hand are nobody's: then any will do.
  const own = new Set(last.loops.flatMap(solid).filter((of) => of >= 0));
  let best = { t: 0.6, many: Infinity };
  for (let t = 0.96; t > 0.29 && !last.open; t -= 0.06) {
    const met = body
      .slice(last.y + last.h * t)
      .filter((l) => last.loops.some((o) => meet(l.pts, o.pts, -0.5)));
    const wide = Math.max(
      0,
      ...met.filter((l) => !own.size || own.has(l.of)).map(size),
    );
    const all = [...own].every((of) => met.some((l) => l.of === of));
    const fits = wide > whole * 0.8 && wide < whole * 1.35;
    if (fits && all && met.length < best.many) best = { t, many: met.length };
  }
  const cut = last.y + last.h * (last.open ? 1 : best.t) + 2.3e-4; // never at a corner
  // A chimney goes up with the house. A tower beside it doesn't, nor does the hall beside a tower.
  const stays = new Set<number>();
  const near = new Set<number>();
  const middle = new Map<number, [x: number, z: number, n: number]>();
  const by = (p: P2) => last.loops.some((l) => within(l.pts, p, 0.9));
  body.soups.forEach(({ pos }, s) => {
    for (let i = 0; i < pos.length; i += 3) {
      const of = body.of[s][Math.floor(i / 9)];
      const [x, z] = [pos[i], pos[i + 2]];
      const m = middle.get(of) ?? [0, 0, 0];
      middle.set(of, [m[0] + x, m[1] + z, m[2] + 1]);
      if (!near.has(of) && by([x, z])) near.add(of);
    }
  });
  for (const [of, [x, z, n]] of middle)
    if (!near.has(of) || (beside && !by([x / n, z / n]))) stays.add(of);
  return { many, cut, by: each * many, each, stays };
}
const within = (pts: readonly P2[], [x, z]: P2, by: number) => {
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dz);
    if (l > 1e-6 && (dx * (z - a[1]) - dz * (x - a[0])) / l < -by) return false;
  }
  return true;
};

type Corner = { p: number[]; n: number[]; c: number[]; w: number[] };
const mix = (a: Corner, b: Corner, t: number): Corner => {
  const m = (x: number[], y: number[]) => x.map((v, i) => v + (y[i] - v) * t);
  return { p: m(a.p, b.p), n: m(a.n, b.n), c: m(a.c, b.c), w: m(a.w, b.w) };
};
/** The drawing with its upper part so much higher, and walls in between. */
export function stretched(body: Body, to: Stretch): Soup[] {
  const { cut, by, stays } = to;
  return body.soups.map(({ stuff, pos, nor, col, win }, s) => {
    const [P, N, C, W]: number[][] = [[], [], [], []];
    const put = (up: number, ...all: Corner[]) => {
      for (const { p, n, c, w } of all) {
        P.push(p[0], p[1] + up, p[2]);
        N.push(...n);
        C.push(...c);
        W.push(...w);
      }
    };
    const many = win?.length ? 4 : 0;
    for (let t = 0; t < pos.length / 9; t++) {
      const all = [0, 1, 2].map((j): Corner => {
        const i = t * 3 + j;
        const v = (a: Float32Array) => [...a.subarray(i * 3, i * 3 + 3)];
        return {
          ...{ p: v(pos), n: v(nor), c: v(col) },
          w: many ? [...win!.subarray(i * 4, i * 4 + 4)] : [],
        };
      });
      const over = all.map((c) => c.p[1] > cut);
      const n = over.filter(Boolean).length;
      if (!n || stays.has(body.of[s][t])) put(0, ...all);
      else if (n === 3) put(by, ...all);
      else {
        // One corner is on its own side of the cut. Going round stays going round.
        const one = over.findIndex((o) => o === (n === 1));
        const [a, b, c] = [0, 1, 2].map((j) => all[(one + j) % 3]);
        const at = (x: Corner) => mix(a, x, (cut - a.p[1]) / (x.p[1] - a.p[1]));
        const [p, q] = [at(b), at(c)];
        const up = n === 1;
        put(up ? by : 0, a, p, q);
        put(up ? 0 : by, p, b, c);
        put(up ? 0 : by, p, c, q);
        // The wall between: upright, with as many rows of windows as fit.
        const flat = ({ n }: Corner) => {
          const l = Math.hypot(n[0], n[2]) || 1;
          return [n[0] / l, 0, n[2] / l];
        };
        const steep = many
          ? (b.w[1] - a.w[1] || c.w[1] - a.w[1]) /
            (b.p[1] - a.p[1] || c.p[1] - a.p[1] || 1)
          : 0;
        const rows = Math.round(steep * by);
        const lo = [p, q].map((x) => ({ ...x, n: flat(x) }));
        const hi = lo.map((x) => ({
          ...x,
          p: [x.p[0], x.p[1] + by, x.p[2]],
          w: many ? [x.w[0], x.w[1] + rows, x.w[2], x.w[3]] : x.w,
        }));
        const [l, r] = up ? [0, 1] : [1, 0];
        put(0, lo[l], lo[r], hi[r]);
        put(0, lo[l], hi[r], hi[l]);
      }
    }
    return {
      ...{ stuff, pos: new Float32Array(P), nor: new Float32Array(N) },
      ...{ col: new Float32Array(C), win: new Float32Array(W) },
    };
  });
}

/** A small round house on posts, where the highest floor has no walls to go on with. */
function hut(id: string, y: number, high: number): Soup[] {
  const [x, z] = HUTS[id];
  const r = id === "orrery" ? 3.1 : 2.7;
  const k = new Kit();
  k.seed = 7;
  const ring = (r: number, y: number): [number, number] => [r, y];
  k.lathe(
    "stone",
    x,
    y,
    z,
    [ring(r, 0), ring(r, high)],
    24,
    "#f1ece2",
    WINDOWS,
  );
  const under = [ring(0.3, -0.7), ring(r + 0.3, -0.2), ring(r + 0.3, 0)];
  k.lathe("stone", x, y, z, [...under, ring(0, 0)], 24, "#dfe4ed");
  const up = id === "orrery" ? 0.4 : 1; // the sun is right over it
  const roof = [ring(r + 0.5, 0), ring(r * 0.55, 1.1 * up), ring(0, 2.3 * up)];
  k.lathe("metal", x, y + high, z, roof, 24, "#4d6f94");
  k.hoop("gold", x, y + high, z, r + 0.45, 0.08, GOLD);
  k.ball("gold", x, y + high + 2.35 * up, z, 0.2, GOLD, 10);
  if (id === "gardens")
    for (const [a, b] of [-1, 1].flatMap((a) => [-1, 1].map((b) => [a, b])))
      k.tube(
        "gold",
        [
          [x + a * 2.3, 3, z + b * 1.7],
          [x + a * 1.9, y - 0.2, z + b * 1.5],
        ],
        ...([0.14, GOLD, 6] as const),
      );
  return [...k.parts].map(([stuff, p]) => ({
    ...{ stuff, pos: new Float32Array(p.pos), nor: new Float32Array(p.nor) },
    col: new Float32Array(p.col),
    win: new Float32Array(stuff === "stone" ? p.win : []),
  }));
}
/** The drawing of a building with so many rooms more. */
export function grown(id: string, body: Body, many: number) {
  const to = stretchOf(body, levelsOf(id, body), many, id === "station");
  const soups = stretched(body, to);
  if (HUTS[id]) soups.push(...hut(id, to.cut, to.by));
  return { soups, to };
}

const MILLS: Record<string, string> = {
  ...{ "the-cloudmill": "mill:0", "the-sister-mill": "mill:1" },
};
interface Grown {
  to: Stretch;
  /** its drawing, in the city */
  parts: { stuff: Stuff; g: THREE.BufferGeometry }[];
  /** its corners in the big meshes, as they were */
  was: Float32Array[];
}
/** The model of every building as it is now, with the rooms that were added to it. */
export class Models {
  /** those that have grown; the others are in the big meshes */
  readonly group = new THREE.Group();
  readonly meshes = new Map<Stuff, THREE.Mesh>();
  private all = new Map<string, Grown>();
  private lifts = new Map<Moving, THREE.Group>();

  constructor(
    city: THREE.Group,
    readonly pieces: Map<string, Piece>,
    private moving: readonly Moving[],
  ) {
    for (const m of city.children as THREE.Mesh[])
      this.meshes.set(m.userData.stuff as Stuff, m);
  }
  /** How many rooms were added to it, how high each is, and how much higher all that is over `cut` is. */
  of(id: string): Omit<Stretch, "stays"> {
    return this.all.get(id)?.to ?? { many: 0, cut: Infinity, by: 0, each: 0 };
  }
  /** Its drawing in the city, by what it is made of: which corners of which mesh. */
  parts(id: string) {
    const own = this.all.get(id);
    if (own)
      return own.parts.map(({ stuff, g }) => ({
        ...{ stuff, g, from: 0, to: g.getAttribute("position").count },
      }));
    return this.pieces.get(id)!.runs.map((r) => ({
      ...{ ...r, g: this.meshes.get(r.stuff)!.geometry },
    }));
  }
  /** Whatever of it turns: wheels, sails and planets. */
  turning(id: string) {
    return this.moving.filter(
      (m) => m.of && (m.of === id || m.of === MILLS[id]),
    );
  }
  /** How much higher one of these is than it was. */
  lift(m: Moving) {
    return this.lifts.get(m)?.position.y ?? 0;
  }
  /** So many rooms on each. Those that aren't named have none. Which of them changed. */
  set(rooms: Readonly<Record<string, number>>): string[] {
    const changed = [...new Set([...this.all.keys(), ...Object.keys(rooms)])]
      .filter((id) => this.pieces.has(id) && (BUILDING[id] ?? SPOT[id]))
      .filter((id) => (rooms[id] ?? 0) !== this.of(id).many);
    for (const id of changed) {
      this.shrink(id);
      if (rooms[id]) this.grow(id, rooms[id]);
    }
    if (changed.length) this.merge();
    return changed;
  }
  private grow(id: string, many: number) {
    const at = (BUILDING[id] ?? SPOT[id])!;
    const out = new THREE.Matrix4().makeRotationY(at.face);
    out.setPosition(at.x, at.y, at.z);
    const back = out.clone().invert();
    const { soups, to } = grown(id, bodyIn(this.parts(id), back), many);
    const round = new THREE.Matrix3().setFromMatrix4(out);
    const parts = soups.map(({ stuff, pos, nor, col, win }) => {
      const g = new THREE.BufferGeometry();
      const set = (name: string, a: Float32Array, n: number) =>
        g.setAttribute(name, new THREE.BufferAttribute(a, n));
      g.setAttribute(
        "position",
        new THREE.BufferAttribute(pos.slice(), 3).applyMatrix4(out),
      );
      g.setAttribute(
        "normal",
        new THREE.BufferAttribute(nor.slice(), 3).applyMatrix3(round),
      );
      set("color", col, 3);
      if (stuff === "stone") set("win", win!, 4);
      return { stuff, g };
    });
    // In the big meshes it shrinks to a point under its own floor.
    const was = this.pieces.get(id)!.runs.map(({ stuff, from, to }) => {
      const p = this.position(stuff);
      const all = p.array as Float32Array;
      const kept = all.slice(from * 3, to * 3);
      for (let i = from; i < to; i++) all.set([at.x, at.y, at.z], i * 3);
      p.needsUpdate = true;
      return kept;
    });
    this.all.set(id, { to, parts, was });
    for (const m of this.turning(id)) {
      m.group.updateWorldMatrix(true, false);
      const { y } = m.group.getWorldPosition(new THREE.Vector3());
      if (m.of === id && y - at.y < to.cut) continue;
      let up = this.lifts.get(m);
      if (!up) {
        this.lifts.set(m, (up = new THREE.Group()));
        m.group.parent?.add(up);
        up.add(m.group);
      }
      up.position.y = to.by;
      up.updateMatrixWorld(true);
    }
  }
  private shrink(id: string) {
    const own = this.all.get(id);
    if (!own) return;
    this.pieces.get(id)!.runs.forEach(({ stuff, from }, i) => {
      const p = this.position(stuff);
      (p.array as Float32Array).set(own.was[i], from * 3);
      p.needsUpdate = true;
    });
    for (const { g } of own.parts) g.dispose();
    for (const m of this.turning(id)) this.lifts.get(m)?.position.setY(0);
    this.all.delete(id);
  }
  private position(stuff: Stuff) {
    return this.meshes
      .get(stuff)!
      .geometry.getAttribute("position") as THREE.BufferAttribute;
  }
  /** One mesh of every stuff for all that have grown. */
  private merge() {
    for (const m of this.group.children as THREE.Mesh[]) m.geometry.dispose();
    this.group.clear();
    const of = new Map<Stuff, THREE.BufferGeometry[]>();
    for (const { parts } of this.all.values())
      for (const { stuff, g } of parts)
        of.set(stuff, [...(of.get(stuff) ?? []), g]);
    for (const [stuff, all] of of) {
      const src = this.meshes.get(stuff)!;
      const mesh = new THREE.Mesh(mergeGeometries(all), src.material);
      mesh.castShadow = src.castShadow;
      mesh.receiveShadow = src.receiveShadow;
      this.group.add(mesh);
    }
  }
  destroy() {
    for (const { parts } of this.all.values())
      for (const { g } of parts) g.dispose();
    for (const m of this.group.children as THREE.Mesh[]) m.geometry.dispose();
  }
}
/** Corners of the city's meshes, seen from a building's own foot and front. */
export function bodyIn(
  parts: readonly {
    stuff: Stuff;
    g: THREE.BufferGeometry;
    from: number;
    to: number;
    /** where it is, if it isn't already in the city's own directions */
    at?: THREE.Matrix4;
  }[],
  back: THREE.Matrix4,
): Body {
  const v = new THREE.Vector3();
  return new Body(
    parts.map(({ stuff, g, from, to, at }) => {
      const by = at ? back.clone().multiply(at) : back;
      const round = new THREE.Matrix3().setFromMatrix4(by);
      const [p, n] = ["position", "normal"].map((x) => g.getAttribute(x));
      const [pos, nor] = [0, 1].map(() => new Float32Array((to - from) * 3));
      for (let i = from; i < to; i++) {
        const j = (i - from) * 3;
        v.fromBufferAttribute(p, i).applyMatrix4(by).toArray(pos, j);
        v.fromBufferAttribute(n, i).applyMatrix3(round).toArray(nor, j);
      }
      const part = (name: string) => {
        const a = g.getAttribute(name) as THREE.BufferAttribute | undefined;
        return (a?.array.slice(from * a.itemSize, to * a.itemSize) ??
          new Float32Array(0)) as Float32Array;
      };
      return { stuff, pos, nor, col: part("color"), win: part("win") };
    }),
  );
}

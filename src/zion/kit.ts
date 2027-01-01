/** Puts solid shapes together into a few big meshes, so a city of thousands of parts draws in a few calls. */
import { sin, cos } from "./base";
import * as THREE from "three";
/** One row of windows is one floor. */
const ROW = 1.75;

export type V3 = [number, number, number];
/** stone has windows; metal is for roofs; plain is cloth, wood and leaves; glow is a light. */
export type Stuff =
  | "stone"
  | "metal"
  | "gold"
  | "plain"
  | "glow"
  | "glass"
  | "water";
/** What the walls of a shape carry: nothing, windows, tall windows, shop fronts, or an arcade. */
export const BARE = 0,
  WINDOWS = 1,
  TALL = 2,
  SHOP = 3,
  ARCADE = 4;

class Part {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  win: number[] = [];
}
const cache = new Map<string, [number, number, number]>();
const rgb = (c: string) => {
  let v = cache.get(c);
  if (!v) {
    const x = new THREE.Color(c);
    cache.set(c, (v = [x.r, x.g, x.b]));
  }
  return v;
};
/** What one building is made of: runs of corners in the big meshes, so it can be shown by itself. */
export interface Piece {
  /** a place says which it is; a building is known by where it stands */
  id: string;
  at: V3;
  runs: { stuff: Stuff; from: number; to: number }[];
}
/** One thing in a room: what it is, where it stands and how much of the floor it takes. */
export interface Thing {
  name: string;
  /** its middle on the floor, the way it looks, and its box: least and most of x, y and z */
  at: V3;
  face: number;
  box: [V3, V3];
  /** which of its name it is, so that it is the same one the next time */
  key: string;
  /** somebody had it taken away */
  gone?: boolean;
}
const WIDE = 1.35;
const HIGH = ROW;

export class Kit {
  parts = new Map<Stuff, Part>();
  /** for windows: another number for every building */
  seed = 0;
  /** who builds here: 0 nobody, 1 goblins, 2 gnomes, 3 trolls, 4 orcs. Their walls differ. */
  folk = 0;
  pieces: Piece[] = [];
  /** what stands in the room, when that is asked for */
  things: Thing[] | null = null;
  /** what was taken away: "*" is all of it, "chair:2" the first two chairs */
  gone: readonly string[] = [];
  private took(name: string) {
    // What was asked for later isn't what stood there.
    if (this.room.startsWith("+")) return false;
    const before = this.things!.filter((t) => t.name === name).length;
    return this.gone.some((g) => {
      const at = g.lastIndexOf(":");
      return (
        g === "*" || (g.slice(0, at) === name && before < +g.slice(at + 1))
      );
    });
  }
  /** goes before the keys of what is drawn now */
  room = "";
  private inThing = false;
  private m = { x: 0, y: 0, z: 0, c: 1, s: 0, k: 1, lx: 0, lz: 0 };

  /** Draws inside its own place: moved, turned and sized. */
  at(x: number, y: number, z: number, yaw: number, draw: () => void, size = 1) {
    const was = this.m;
    const [px, py, pz] = this.to([x, y, z]);
    const [c, s] = [cos(yaw), sin(yaw)];
    this.m = {
      x: px,
      y: py,
      z: pz,
      k: was.k * size,
      c: was.c * c - was.s * s,
      s: was.s * c + was.c * s,
      lx: 0,
      lz: 0,
    };
    draw();
    this.m = was;
    return this;
  }
  /** Whatever is drawn in here belongs to one building, whose middle is `at`. */
  own(id: string, at: V3, draw: () => void) {
    const was = new Map([...this.parts].map(([s, p]) => [s, p.pos.length / 3]));
    draw();
    const runs = [...this.parts]
      .map(([stuff, p]) => ({
        stuff,
        from: was.get(stuff) ?? 0,
        to: p.pos.length / 3,
      }))
      .filter((r) => r.to > r.from);
    this.pieces.push({ id, at: this.to(at), runs });
    return this;
  }
  /** Whatever is drawn in here is one thing, unless it is part of another. */
  thing(name: string, draw: () => void) {
    if (!this.things || this.inThing) return draw();
    const nth = this.things.filter(
      (t) => t.name === name && t.key.startsWith(`${this.room}/`),
    ).length;
    const key = `${this.room}/${name}/${nth}`;
    const was = new Map([...this.parts].map(([s, p]) => [s, p.pos.length]));
    const lengths = (p: Part, n: number) => {
      p.pos.length = p.nor.length = p.col.length = n;
      p.win.length = (n / 3) * 4;
    };
    this.inThing = true;
    draw();
    this.inThing = false;
    const [lo, hi]: [V3, V3] = [
      [1e9, 1e9, 1e9],
      [-1e9, -1e9, -1e9],
    ];
    const gone = this.took(name);
    for (const [s, p] of this.parts) {
      const from = was.get(s) ?? 0;
      for (let i = from; i < p.pos.length; i++) {
        lo[i % 3] = Math.min(lo[i % 3], p.pos[i]);
        hi[i % 3] = Math.max(hi[i % 3], p.pos[i]);
      }
      if (gone) lengths(p, from);
    }
    // The next one of that name still gets a number of its own.
    this.things.push({
      ...{ name, key, box: [lo, hi] },
      at: this.to([0, 0, 0]),
      face: Math.atan2(this.m.s, this.m.c),
      ...(gone && { gone }),
    });
  }
  to([x, y, z]: V3): V3 {
    const { m } = this;
    return [
      m.x + (x * m.c + z * m.s) * m.k,
      m.y + y * m.k,
      m.z + (-x * m.s + z * m.c) * m.k,
    ];
  }
  private dir([x, y, z]: V3): V3 {
    const { m } = this;
    return [x * m.c + z * m.s, y, -x * m.s + z * m.c];
  }
  part(stuff: Stuff) {
    let p = this.parts.get(stuff);
    if (!p) this.parts.set(stuff, (p = new Part()));
    return p;
  }
  tri(
    stuff: Stuff,
    pts: V3[],
    col: string,
    nor?: V3[],
    win?: [number, number][],
    style = 0,
  ) {
    const p = this.part(stuff);
    const w = pts.map((v) => this.to(v));
    let n = nor?.map((v) => this.dir(v));
    if (!n) {
      const [a, b, c] = w;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const f: V3 = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      const l = Math.hypot(...f) || 1;
      f[0] /= l;
      f[1] /= l;
      f[2] /= l;
      n = [f, f, f];
    }
    const c = rgb(col);
    for (let i = 0; i < 3; i++) {
      p.pos.push(...w[i]);
      p.nor.push(...n[i]);
      p.col.push(...c);
      p.win.push(
        win ? win[i][0] : 0,
        win ? win[i][1] : 0,
        style + this.folk * 0.1,
        this.seed,
      );
    }
  }
  /** Corners in order, seen from outside against the clock. */
  quad(
    stuff: Stuff,
    [a, b, c, d]: [V3, V3, V3, V3],
    col: string,
    nor?: V3[],
    win?: [number, number][],
    style = 0,
  ) {
    this.tri(
      stuff,
      [a, b, c],
      col,
      nor && [nor[0], nor[1], nor[2]],
      win && [win[0], win[1], win[2]],
      style,
    );
    this.tri(
      stuff,
      [a, c, d],
      col,
      nor && [nor[0], nor[2], nor[3]],
      win && [win[0], win[2], win[3]],
      style,
    );
  }
  /** Stands on y; x and z are its middle. */
  box(
    stuff: Stuff,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: string,
    style = 0,
    top = 1,
  ) {
    const [a, b] = [w / 2, d / 2];
    const [c, e] = [a * top, b * top];
    const lo: V3[] = [
      [x - a, y, z + b],
      [x + a, y, z + b],
      [x + a, y, z - b],
      [x - a, y, z - b],
    ];
    const hi: V3[] = [
      [x - c, y + h, z + e],
      [x + c, y + h, z + e],
      [x + c, y + h, z - e],
      [x - c, y + h, z - e],
    ];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const n = Math.max(1, Math.round((i % 2 ? d : w) / WIDE));
      const m = Math.max(1, Math.round(h / HIGH));
      this.quad(
        stuff,
        [lo[i], lo[j], hi[j], hi[i]],
        col,
        undefined,
        [
          [i * 40, 0],
          [i * 40 + n, 0],
          [i * 40 + n, m],
          [i * 40, m],
        ],
        style,
      );
    }
    this.quad(stuff, [hi[0], hi[1], hi[2], hi[3]], col);
    this.quad(stuff, [lo[3], lo[2], lo[1], lo[0]], col);
  }
  /** Turned on a wheel: points are [radius, height]. With few sides it has corners. */
  lathe(
    stuff: Stuff,
    x: number,
    y: number,
    z: number,
    pts: [number, number][],
    sides: number,
    col: string | string[],
    style = 0,
    turn = 0,
  ) {
    const flat = sides < 11;
    // Nothing is hollow from below, but for walls with rooms in them, glasses and bowls.
    const [r, h] = pts[0];
    if (r > 0.04 && !style && stuff !== "glass" && pts[1][1] >= h)
      this.lid(
        stuff,
        Array.from({ length: sides }, (_, i): V3 => {
          const a = turn - (i / sides) * Math.PI * 2;
          return [x + sin(a) * r, y + h, z + cos(a) * r];
        }),
        typeof col === "string" ? col : col[0],
      );
    for (let k = 0; k < pts.length - 1; k++) {
      const [r0, h0] = pts[k];
      const [r1, h1] = pts[k + 1];
      const c =
        typeof col === "string" ? col : col[Math.min(k, col.length - 1)];
      const l = Math.hypot(r1 - r0, h1 - h0);
      if (l < 1e-5) continue;
      const up = (r0 - r1) / l;
      const side = (h1 - h0) / l;
      const n = Math.max(
        3,
        Math.round((Math.max(r0, r1) * Math.PI * 2) / WIDE),
      );
      const m = Math.max(1, Math.round((h1 - h0) / HIGH));
      const walled =
        style && h1 - h0 > 1.2 && Math.abs(r1 - r0) < (h1 - h0) * 0.5;
      for (let i = 0; i < sides; i++) {
        const a = turn + (i / sides) * Math.PI * 2;
        const b = turn + ((i + 1) / sides) * Math.PI * 2;
        const P = (q: number, r: number, h: number): V3 => [
          x + sin(q) * r,
          y + h,
          z + cos(q) * r,
        ];
        const N = (q: number): V3 => [
          sin(q) * side,
          up,
          cos(q) * side,
        ];
        const mid = (a + b) / 2;
        const nor = flat
          ? [N(mid), N(mid), N(mid), N(mid)]
          : [N(a), N(b), N(b), N(a)];
        const win: [number, number][] = [
          [(i / sides) * n, 0],
          [((i + 1) / sides) * n, 0],
          [((i + 1) / sides) * n, m],
          [(i / sides) * n, m],
        ];
        if (r1 < 1e-4)
          this.tri(stuff, [P(a, r0, h0), P(b, r0, h0), P(mid, 0, h1)], c, [
            nor[0],
            nor[1],
            N(mid),
          ]);
        else if (r0 < 1e-4)
          this.tri(stuff, [P(mid, 0, h0), P(b, r1, h1), P(a, r1, h1)], c, [
            N(mid),
            nor[1],
            nor[0],
          ]);
        else
          this.quad(
            stuff,
            [P(a, r0, h0), P(b, r0, h0), P(b, r1, h1), P(a, r1, h1)],
            c,
            nor,
            walled ? win : undefined,
            walled ? style : 0,
          );
      }
    }
  }
  drum(
    stuff: Stuff,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    sides: number,
    col: string,
    style = 0,
    top = 1,
  ) {
    this.lathe(
      stuff,
      x,
      y,
      z,
      [
        [r, 0],
        [r * top, h],
        [0, h],
      ],
      sides,
      col,
      style,
    );
  }
  ball(
    stuff: Stuff,
    x: number,
    y: number,
    z: number,
    r: number,
    col: string,
    sides = 12,
    squash = 1,
  ) {
    const n = Math.max(4, Math.round(sides / 2));
    this.lathe(
      stuff,
      x,
      y,
      z,
      Array.from({ length: n + 1 }, (_, i) => {
        const a = (i / n) * Math.PI;
        return [sin(a) * r, -cos(a) * r * squash];
      }),
      sides,
      col,
    );
  }
  dome(
    stuff: Stuff,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    col: string,
    sides = 20,
    onion = 0,
  ) {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 9; i++) {
      const a = (i / 9) * (Math.PI / 2);
      pts.push([
        r * cos(a) * (1 + onion * sin(a * 2) * (1 - i / 9)),
        h * (sin(a) + onion * 0.35 * (i / 9) ** 4),
      ]);
    }
    pts[9][0] = 0;
    this.lathe(stuff, x, y, z, pts, sides, col);
  }
  /** A roof with four slopes, and a ridge when it is longer than wide. */
  hip(
    stuff: Stuff,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: string,
  ) {
    const [a, b] = [w / 2, d / 2];
    const rw = Math.max(0.05, (w - d) / 2 + Math.min(w, d) * 0.08);
    const rd = Math.max(0.05, (d - w) / 2 + Math.min(w, d) * 0.08);
    const lo: V3[] = [
      [x - a, y, z + b],
      [x + a, y, z + b],
      [x + a, y, z - b],
      [x - a, y, z - b],
    ];
    const hi: V3[] = [
      [x - rw, y + h, z + rd],
      [x + rw, y + h, z + rd],
      [x + rw, y + h, z - rd],
      [x - rw, y + h, z - rd],
    ];
    for (let i = 0; i < 4; i++)
      this.quad(stuff, [lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]], col);
    this.quad(stuff, [hi[0], hi[1], hi[2], hi[3]], col);
    this.quad(stuff, [lo[3], lo[2], lo[1], lo[0]], col);
  }
  /** A roof with two slopes; its ends show the wall. The ridge runs along x. */
  gable(
    stuff: Stuff,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: string,
    wall: string,
    // what the end walls are made of: plain (review 12: as "stone" they had no window data and read pure white on every
    // house; the wall colour is given)
    ends: Stuff = "plain",
  ) {
    const [a, b, o] = [w / 2, d / 2, 0.25];
    const p = (i: number, j: number, k: number): V3 => [x + i, y + j, z + k];
    this.quad(
      stuff,
      [
        p(-a - o, -o, b + o),
        p(a + o, -o, b + o),
        p(a + o, h, 0),
        p(-a - o, h, 0),
      ],
      col,
    );
    this.quad(
      stuff,
      [
        p(a + o, -o, -b - o),
        p(-a - o, -o, -b - o),
        p(-a - o, h, 0),
        p(a + o, h, 0),
      ],
      col,
    );
    const [A, B] = [a + o, b + o];
    this.tri(ends, [p(A, -o, B), p(A, -o, -B), p(A, h, 0)], wall);
    this.tri(ends, [p(-A, -o, -B), p(-A, -o, B), p(-A, h, 0)], wall);
    this.quad(
      stuff,
      [p(-A, -o, -B), p(A, -o, -B), p(A, -o, B), p(-A, -o, B)],
      col,
    );
  }
  /** Round and bent along points, as thick as `r` says at each. */
  /** A flat piece with these corners, the way one sees them against the clock. */
  lid(stuff: Stuff, pts: V3[], col: string) {
    for (let i = 1; i < pts.length - 1; i++)
      this.tri(stuff, [pts[0], pts[i], pts[i + 1]], col);
  }
  /** A round pane that stands upright and looks to the front. */
  pane(
    stuff: Stuff,
    x: number,
    y: number,
    z: number,
    r: number,
    col: string,
    sides = 24,
  ) {
    this.lid(
      stuff,
      Array.from({ length: sides }, (_, i): V3 => {
        const a = (i / sides) * Math.PI * 2;
        return [x + cos(a) * r, y + sin(a) * r, z];
      }),
      col,
    );
  }
  tube(
    stuff: Stuff,
    pts: V3[],
    r: number | number[],
    col: string | string[],
    sides = 7,
  ) {
    const R = (i: number) => (typeof r === "number" ? r : r[i]);
    const C = (i: number) => (typeof col === "string" ? col : col[i]);
    const last = pts.length - 1;
    // A ring has no ends, so its first and its last piece look the same way.
    const ring =
      last > 2 && pts[0].every((v, i) => Math.abs(v - pts[last][i]) < 1e-6);
    let right = new THREE.Vector3();
    const rings = pts.map((p, i) => {
      const a = pts[ring && !i ? last - 1 : Math.max(0, i - 1)];
      const b = pts[ring && i === last ? 1 : Math.min(last, i + 1)];
      const f = new THREE.Vector3(
        b[0] - a[0],
        b[1] - a[1],
        b[2] - a[2],
      ).normalize();
      if (!i)
        right.crossVectors(
          f,
          Math.abs(f.y) > 0.9
            ? new THREE.Vector3(1, 0, 0)
            : new THREE.Vector3(0, 1, 0),
        );
      right.addScaledVector(f, -right.dot(f)).normalize();
      const up = new THREE.Vector3().crossVectors(right, f);
      return Array.from({ length: sides }, (_, k) => {
        const q = (k / sides) * Math.PI * 2;
        const n = right
          .clone()
          .multiplyScalar(cos(q))
          .addScaledVector(up, sin(q));
        return {
          p: [p[0] + n.x * R(i), p[1] + n.y * R(i), p[2] + n.z * R(i)] as V3,
          n: [n.x, n.y, n.z] as V3,
        };
      });
    });
    for (let i = 0; i < rings.length - 1; i++)
      for (let k = 0; k < sides; k++) {
        const j = (k + 1) % sides;
        const [a, b, c, d] = [
          rings[i][j],
          rings[i][k],
          rings[i + 1][k],
          rings[i + 1][j],
        ];
        this.quad(stuff, [a.p, b.p, c.p, d.p], C(i), [a.n, b.n, c.n, d.n]);
      }
    if (ring || stuff === "glass") return;
    if (R(0) > 0.02)
      this.lid(
        stuff,
        rings[0].map((x) => x.p),
        C(0),
      );
    if (R(last) > 0.02)
      this.lid(stuff, rings[last].map((x) => x.p).reverse(), C(last - 1));
  }
  beam(stuff: Stuff, a: V3, b: V3, r: number, col: string, sides = 5) {
    this.tube(stuff, [a, b], r, col, sides);
  }
  /** A ring lying flat, or standing up and looking along z. */
  hoop(
    stuff: Stuff,
    x: number,
    y: number,
    z: number,
    r: number,
    thick: number,
    col: string,
    standing = false,
    sides = 36,
    part = 1,
  ) {
    this.tube(
      stuff,
      Array.from({ length: sides + 1 }, (_, i) => {
        const a = (i / sides) * Math.PI * 2 * part;
        const [u, v] = [cos(a) * r, sin(a) * r];
        return (standing ? [x + u, y + v, z] : [x + u, y, z + v]) as V3;
      }),
      thick,
      col,
      6,
    );
  }
  /** A toothed wheel that looks along z. */
  gear(
    stuff: Stuff,
    r: number,
    thick: number,
    teeth: number,
    col: string,
    spokes = 6,
  ) {
    this.hoop(stuff, 0, 0, 0, r * 0.84, thick, col, true, teeth * 2);
    this.hoop(stuff, 0, 0, 0, r * 0.24, thick * 1.1, col, true, 14);
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const [c, s] = [cos(a), sin(a)];
      this.beam(
        stuff,
        [c * r * 0.82, s * r * 0.82, 0],
        [c * r, s * r, 0],
        thick * 0.95,
        col,
        4,
      );
    }
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      this.beam(
        stuff,
        [cos(a) * r * 0.2, sin(a) * r * 0.2, 0],
        [cos(a) * r * 0.82, sin(a) * r * 0.82, 0],
        thick * 0.6,
        col,
        5,
      );
    }
  }

  /** Everything so far as meshes, one for each kind of stuff. */
  /** What is drawn so far as plain arrays, by stuff, to send from a worker (kitwork.ts); the kit is emptied. */
  arrays(): KitArrays {
    const out: KitArrays = [];
    for (const [stuff, p] of this.parts)
      out.push({ stuff, pos: new Float32Array(p.pos), nor: new Float32Array(p.nor), col: new Float32Array(p.col), win: stuff === "stone" ? new Float32Array(p.win) : undefined });
    this.parts.clear();
    return out;
  }
  meshes(
    stuffs: Record<Stuff, THREE.Material>,
    group = new THREE.Group(),
  ): THREE.Group {
    for (const [stuff, p] of this.parts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p.pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(p.nor, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(p.col, 3));
      if (stuff === "stone")
        g.setAttribute("win", new THREE.Float32BufferAttribute(p.win, 4));
      const mesh = new THREE.Mesh(g, stuffs[stuff]);
      mesh.userData.stuff = stuff;
      mesh.castShadow =
        stuff !== "glow" && stuff !== "glass" && stuff !== "water";
      mesh.receiveShadow = stuff !== "glow";
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}
/** A kit's arrays (Kit.arrays), by stuff. */
export type KitArrays = { stuff: Stuff; pos: Float32Array; nor: Float32Array; col: Float32Array; win?: Float32Array }[];
/** Meshes from a kit's arrays, as Kit.meshes makes them. */
export function kitMeshes(arrays: KitArrays, stuffs: Record<Stuff, THREE.Material>, group = new THREE.Group()): THREE.Group {
  for (const p of arrays) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p.pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(p.nor, 3));
    g.setAttribute("color", new THREE.BufferAttribute(p.col, 3));
    if (p.win) g.setAttribute("win", new THREE.BufferAttribute(p.win, 4));
    const mesh = new THREE.Mesh(g, stuffs[p.stuff]);
    mesh.userData.stuff = p.stuff;
    mesh.castShadow = p.stuff !== "glow" && p.stuff !== "glass" && p.stuff !== "water";
    mesh.receiveShadow = p.stuff !== "glow";
    group.add(mesh);
  }
  return group;
}
/** The parts kitwork.ts draws, one to a worker: the bridges in four; the stairs and gangways, then the street under the Ribs and
 * the eggline's rails; the homes' fronts in two halves; the skeleton. (Here, not in the worker's module, which only a worker may load.) */
// the bridges in four and the ways in two (29 Dec: the bridges' two halves took 2.4 and 3.2 s and the World waited for
// the slowest part; a PC has cores to spare beside the rock workers)
export const KIT_PARTS = ["bridges 0", "bridges 1", "bridges 2", "bridges 3", "ways 0", "ways 1", "fronts 0", "fronts 1", "guest"] as const;
/** how many parts the bridges are drawn in */
export const BRIDGE_PARTS = KIT_PARTS.filter((p) => p.startsWith("bridges")).length;
export type KitPart = (typeof KIT_PARTS)[number];
/** A mesh as arrays, to send from a worker: its attributes, its index, and which of the city's materials it wears. */
export type MeshArrays = {
  kind: "bone" | "plain" | "glow";
  attrs: { name: string; array: Float32Array | Uint8Array | Int8Array | Int16Array | Uint16Array | Uint32Array; size: number; normalized: boolean }[];
  index: Uint32Array | null;
  cast: boolean;
  receive: boolean;
};
type Typed = MeshArrays["attrs"][number]["array"];
/** Every mesh of a group as arrays (in the group's frame), by the material it wears among `mats`. */
export function groupArrays(group: THREE.Object3D, mats: Record<MeshArrays["kind"], THREE.Material>): MeshArrays[] {
  const out: MeshArrays[] = [];
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.clone();
    if (!m.matrixWorld.equals(new THREE.Matrix4())) g.applyMatrix4(m.matrixWorld);
    const kind = (Object.keys(mats) as MeshArrays["kind"][]).find((k) => mats[k] === m.material) ?? "plain";
    out.push({
      kind,
      attrs: Object.entries(g.attributes).map(([name, a]) => {
        const b = a as THREE.BufferAttribute;
        return { name, array: (b.array as Typed).slice() as Typed, size: b.itemSize, normalized: b.normalized };
      }),
      index: g.index ? new Uint32Array(g.index.array) : null,
      cast: m.castShadow,
      receive: m.receiveShadow,
    });
  });
  return out;
}
/** Meshes back from arrays (groupArrays), wearing the city's own materials. */
export function groupMeshes(list: MeshArrays[], mats: Record<MeshArrays["kind"], THREE.Material>, group = new THREE.Group()): THREE.Group {
  for (const p of list) {
    const g = new THREE.BufferGeometry();
    for (const a of p.attrs) g.setAttribute(a.name, new THREE.BufferAttribute(a.array, a.size, a.normalized));
    if (p.index) g.setIndex(new THREE.BufferAttribute(p.index, 1));
    const mesh = new THREE.Mesh(g, mats[p.kind]);
    mesh.castShadow = p.cast;
    mesh.receiveShadow = p.receive;
    group.add(mesh);
  }
  return group;
}

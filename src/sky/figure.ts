/**
 * The people of the city, drawn: High Elves, Humans and Fairies, the same in the streets and in the houses.
 * How they are built and move is in `folk/body.ts`, how each looks in `folk/look.ts`. Everybody is put
 * together from the same few solids, stretched and coloured by who they are, so ninety who all differ take
 * about as many draw calls as one (Lavahold's `Crew`, with our parts, wings and glow).
 */
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Pose as Theirs } from "../figure/person";
import { dice } from "./plan";
import type { Stuffs } from "./stuff";
import { clamp, fit, limbs, mix, shoulder, smooth, type Pose, type V } from "./folk/body";
import { lookOf, seedOf, type Bit, type Look, type On } from "./folk/look";
import { PROP_LIKE, type People, type Prop, type Who } from "./folk/types";

export { seedOf };
export type { Look, Prop };
/** The old name of a look: older callers still say `Shape`. */
export type Shape = Look;
/** Colours the far crowd is tinted with (mount.ts). */
export const COATS = ["#d9dde4", "#3e5a7a", "#e48aa8", "#a9bcd2", "#8a4a42", "#8ac07a", "#4e4672", "#a07a3a"];
export const coatOf = (id: string) => COATS[seedOf(id) % COATS.length];
/**
 * How somebody looks, for callers that know only an id. `people` should come from the books; without it the
 * id decides (`peopleOf`). `look` and `coat` of the old figure are no longer used.
 */
export const shapeOf = (
  id: string,
  o: Partial<Omit<Who, "id">> & { folk?: People; look?: string; coat?: string } = {},
): Look => lookOf({ ...o, id, people: o.people ?? o.folk });

/** One of them in one picture. */
export interface Doing {
  /** the floor under them; for a flyer the place its toes would touch */
  at: THREE.Vector3;
  /** round from +z */
  face: number;
  /** one of `folk/body.ts`; one of the Mesh pages is put on their body first */
  pose: Pose | Theirs;
  size: number;
  /** how far the head is turned to the left, and how far it looks down at somebody smaller */
  turn?: number;
  nod?: number;
  /** a `Prop`, or one of the names in `PROP_LIKE`; unknown names are not drawn */
  prop?: Prop | string | null;
  /** how fast they go, world units a second: hair and cloaks lag by it */
  speed?: number;
  /** seconds into it: for the eyes, the mouth and the wings */
  t: number;
  talks?: boolean;
  /** no spot of shade under them: they sit, lie, perch or fly */
  up?: boolean;
}

type G = THREE.BufferGeometry;
const painted = (g: G, col = "#ffffff", shade?: (x: number, y: number, z: number) => number): G => {
  const flat = g.index ? g.toNonIndexed() : g;
  const p = flat.getAttribute("position");
  const a = new Float32Array(p.count * 3);
  const c = new THREE.Color(col);
  for (let i = 0; i < p.count; i++) {
    const k = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1;
    a.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  flat.setAttribute("color", new THREE.BufferAttribute(a, 3));
  flat.deleteAttribute("uv");
  return flat;
};
const moulded = (g: G, to: (v: V) => V): G => {
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  const one = mergeVertices(g, 1e-5);
  const p = one.getAttribute("position");
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...to([p.getX(i), p.getY(i), p.getZ(i)]));
  one.computeVertexNormals();
  return one;
};
const ball = (n: number) => new THREE.SphereGeometry(1, n, Math.max(4, Math.round(n * 0.7)));
const lathe = (pts: [number, number][], n: number) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    n,
  );
const one = (...all: G[]) => mergeGeometries(all)!;
const bump = (v: V, x: number, y: number, z: number, wide: number) =>
  Math.exp(-((v[0] - x) ** 2 + (v[1] - y) ** 2 + (v[2] - z) ** 2) / wide ** 2);
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const pole = (r: number, y0: number, y1: number, r1 = r, n = 6) =>
  new THREE.CylinderGeometry(r1, r, y1 - y0, n).translate(0, (y0 + y1) / 2, 0);

/** Skulls on a unit ball: scaled by the head of the build. */
const SKULLS: Record<People, (v: V) => V> = {
  // Long face, high cheekbones, a narrow pointed chin.
  elf([x, y, z]) {
    const low = Math.max(0, -y);
    const n: V = [Math.abs(x), y, z];
    const out = 1 + 0.06 * bump(n, 0.5, 0.05, 0.8, 0.3) - 0.1 * bump(n, 0.4, 0.15, 0.9, 0.2);
    return [x * (1 - 0.34 * low ** 1.3) * out, y * (1 + 0.08 * low), z * out * (1 - 0.1 * low)];
  },
  human([x, y, z]) {
    const low = Math.max(0, -y);
    const n: V = [Math.abs(x), y, z];
    const out = 1 + 0.05 * bump(n, 0.55, -0.15, 0.8, 0.35) - 0.09 * bump(n, 0.38, 0.1, 0.9, 0.22);
    return [x * (1 - 0.24 * low ** 1.4) * out, y, z * out * (1 - 0.08 * low)];
  },
  // A round brow and a small chin: big eyes need a wide face.
  fairy([x, y, z]) {
    const low = Math.max(0, -y);
    const n: V = [Math.abs(x), y, z];
    const out = 1 - 0.06 * bump(n, 0.4, 0.05, 0.9, 0.22);
    return [x * (1 - 0.38 * low ** 1.2) * out, y * (1 - 0.06 * low), z * out * (1 - 0.15 * low)];
  },
};
const LIMB = (n: number) =>
  painted(
    lathe(
      n < 6
        ? [
            [0.6, -0.08],
            [1.08, 0.3],
            [0.84, 1.03],
          ]
        : [
            [0.001, -0.14],
            [0.72, -0.08],
            [1, 0.02],
            [1.08, 0.35],
            [0.94, 0.72],
            [0.84, 0.98],
            [0.6, 1.05],
            [0.001, 1.09],
          ],
      n,
    ),
  );
/** A wing on the unit: from the root at 0 out along +y, flat in x. */
const WING_SHAPES: Record<string, [number, number][]> = {
  // [along, half as wide]: long and narrow, rounded at the tip
  dragonfly: [
    [0, 0.02],
    [0.1, 0.09],
    [0.5, 0.12],
    [0.85, 0.1],
    [1, 0.03],
  ],
  // broad and soft
  moth: [
    [0, 0.05],
    [0.2, 0.32],
    [0.55, 0.42],
    [0.85, 0.32],
    [1, 0.08],
  ],
  // a leaf, pointed
  leaf: [
    [0, 0.02],
    [0.25, 0.22],
    [0.55, 0.26],
    [0.85, 0.12],
    [1, 0.0],
  ],
  // clear, with a curved back edge
  glass: [
    [0, 0.03],
    [0.2, 0.2],
    [0.6, 0.3],
    [0.9, 0.22],
    [1, 0.06],
  ],
};
/** How the light comes through a wing at a point: veins dark, the membrane light, each kind its own pattern. */
const WING_PAINT: Record<string, (u: number, v: number) => number> = {
  // a dense net of veins along and across, darker at the leading edge
  dragonfly: (u, v) =>
    1 - 0.55 * Math.max(Math.exp(-((((v * 7) % 1) - 0.5) ** 2) * 60), Math.exp(-((((u * 16) % 1) - 0.5) ** 2) * 40) * 0.6) - 0.25 * Math.exp(-((v + 1) ** 2) * 30),
  // soft dust, a dark border, and an eye in the middle
  moth: (u, v) => {
    const eye = Math.hypot(u - 0.55, v * 0.8);
    return 0.82 - 0.35 * Math.exp(-((eye - 0.13) ** 2) * 900) + 0.2 * Math.exp(-(eye ** 2) * 400) - 0.3 * Math.exp(-((Math.abs(v) - 0.95) ** 2) * 40) + 0.05 * Math.sin(u * 40);
  },
  // a midrib and side veins, like a leaf held to the light
  leaf: (u, v) => 1 - 0.5 * Math.exp(-(v ** 2) * 300) - 0.35 * Math.exp(-((((u * 6 + Math.abs(v) * 2.2) % 1) - 0.5) ** 2) * 50) * (Math.abs(v) < 0.9 ? 1 : 0),
  // clear, a bright rim and a few long veins
  glass: (_u, v) => 1.1 - 0.4 * Math.exp(-((Math.abs(v) - 0.98) ** 2) * 80) - 0.25 * Math.exp(-((((v * 3 + 3) % 1) - 0.5) ** 2) * 80),
};
const wing = (kind: string) => {
  const pts = WING_SHAPES[kind];
  const at = (y: number) => {
    const i = Math.max(1, pts.findIndex((p) => p[0] >= y));
    const [a, b] = [pts[i - 1], pts[i]];
    return mix(a[1], b[1], clamp((y - a[0]) / (b[0] - a[0] || 1)));
  };
  const L = 14;
  const W = 7;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= L; i++)
    for (let j = 0; j <= W; j++) {
      const u = i / L;
      const v = (j / W) * 2 - 1;
      // the front edge (v < 0) is straighter than the back
      const w = at(u) * (v < 0 ? 0.62 : 1.1);
      pos.push(v * w, u, 0.03 * w * (1 - v * v));
      const k = clamp(WING_PAINT[kind](u, v), 0.25, 1.15);
      col.push(k, k, k);
    }
  for (let i = 0; i < L; i++)
    for (let j = 0; j < W; j++) {
      const k = i * (W + 1) + j;
      idx.push(k, k + W + 1, k + 1, k + 1, k + W + 1, k + W + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
};
/** A shoe from the ankle (0) down to the sole (-1), the toe forward (+z): `toe` how pointed, `high` how far up. */
const shoe = (fine: boolean, round: number, point: number) => {
  const g = moulded(new THREE.SphereGeometry(1, fine ? 10 : 6, fine ? 6 : 4), ([x, y, z]) => {
    const fore = Math.max(0, z);
    const w = 0.5 * (1 - point * fore * fore) * (0.85 + round * 0.3);
    return [x * w, (y - 1) * 0.5 * (y < 0 ? 1 : 1 - 0.5 * fore), z * 0.62 + 0.22 - (y < 0 ? 0 : fore * 0.1)];
  });
  return g;
};
/** Petals in a ring from the hips down, each a point at the hem; `many` of them round. */
const petalSkirt = (n: number, many: number) =>
  moulded(
    new THREE.LatheGeometry(
      Array.from({ length: 7 }, (_, i) => new THREE.Vector2(0.62 + i * 0.07, -i / 6)),
      Math.max(n, many * 4),
    ),
    ([x, y, z]) => {
      const a = Math.atan2(x, z);
      // the hem rises between two petals, and each petal curls out at its tip
      const gap = Math.abs(Math.sin((a * many) / 2));
      const f = -y;
      const k = 1 + 0.12 * f * f * (1 - gap);
      return [x * k, -f * (1 - 0.4 * gap * f), z * k];
    },
  );
/** Cloth from the hips down: a lathe that folds more the lower it hangs. */
const folds = (n: number, from: number, length: number, many: number) =>
  moulded(
    new THREE.LatheGeometry(
      [
        [0.62, 0.02],
        [0.68, -0.15],
        [0.85, -0.6],
        [1.0, -1.0],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      Math.max(n, many * 2),
      from,
      length,
    ),
    ([x, y, z]) => {
      const a = Math.atan2(x, z);
      const k = 1 + Math.sin(a * many) * 0.07 * clamp(-y * 1.2);
      return [x * k, y, z * k];
    },
  );
/**
 * Hair over the head, with a hairline at the brow and the temples and an edge at the nape: a ball without the
 * face. `line` is how high the hairline is (1 the crown), `fringe` how far it comes down in the middle, `nape`
 * where it ends behind. A darker parting and fine strands come with it.
 */
/**
 * Hair as it grows: locks from the crown over the skull, each ending where the hair ends at its side of the
 * head (a hairline over the brow, by the ears, at the nape), and for long hair falling on as one mass. Locks
 * lie side by side and a little over each other; each has a ridge and darker edges, so one sees strands.
 * Units are the head's half sizes: the head is a unit ball here.
 */
interface Hairdo {
  /** how far down the hair comes, as an angle from the crown, at the front, the sides and the back */
  front: number;
  side: number;
  back: number;
  /** how far it falls on below that, in the head's half heights, at the sides and the back */
  hangSide?: number;
  hangBack?: number;
  /** how many locks round the head, and how thick they stand */
  many?: number;
  thick?: number;
  /** tips that turn out (fairies), and a fringe: the front locks come down over the brow */
  flare?: number;
  fringe?: number;
  /** where the crown is, forward (+) or back (-) */
  crown?: number;
  /** only the hanging part, or only the part on the head */
  part?: "head" | "hang" | "all";
}
const hairdo = (fine: boolean, h: Hairdo) => {
  const N = Math.round((h.many ?? 18) * (fine ? 1 : 0.6));
  const steps = fine ? 9 : 5;
  const across = fine ? [-1, -0.55, 0, 0.55, 1] : [-1, 0, 1];
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const thick = h.thick ?? 0.05;
  const crown = h.crown ?? -0.12;
  /** a point of the ball: polar angle from the crown, round from the back (+x is the left) */
  const at = (th: number, ph: number, r: number): V => [r * Math.sin(th) * Math.sin(ph), r * Math.cos(th), -r * Math.sin(th) * Math.cos(ph) + crown * Math.cos(th)];
  const endOf = (ph: number) => {
    const f = Math.abs(ph) / Math.PI; // 0 back, 1 front
    return f > 0.5 ? mix(h.side, h.front, smooth(0.5, 0.92, f)) : mix(h.back, h.side, smooth(0.05, 0.5, f));
  };
  const hangOf = (ph: number) => {
    const f = Math.abs(ph) / Math.PI;
    if (f > 0.8) return 0;
    return f > 0.5 ? (h.hangSide ?? 0) * (1 - smooth(0.62, 0.8, f)) : mix(h.hangBack ?? 0, h.hangSide ?? 0, smooth(0.1, 0.5, f));
  };
  for (let i = 0; i < N; i++) {
    const ph = -Math.PI + ((i + 0.5) / N) * Math.PI * 2;
    const r = 1.025 + (i % 2) * 0.018;
    const end = endOf(ph) + (h.fringe && Math.abs(ph) > 2.6 ? h.fringe : 0);
    const hang = hangOf(ph);
    const half = (Math.PI / N) * 1.35;
    // The way of the lock: over the head from near the crown, then (long hair) down.
    const rows: { c: V; side: V; out: V; w: number; tip: number }[] = [];
    if (h.part !== "hang")
      for (let k = 0; k <= steps; k++) {
        const th = mix(0.08, end, k / steps);
        const c = at(th, ph, r);
        const side = sub(at(th, ph + 0.01, r), at(th, ph - 0.01, r));
        const l = Math.hypot(...side) || 1;
        const out = unitV(c);
        const tipping = hang > 0.05 ? 0 : smooth(0.7, 1, k / steps);
        rows.push({ c, side: [side[0] / l, side[1] / l, side[2] / l], out, w: Math.sin(th) * half * r * (1 - 0.85 * tipping) + 0.02, tip: tipping });
      }
    if (hang > 0.05 && h.part !== "head") {
      const e = at(end, ph, r);
      const flat: V = [Math.sin(ph), 0, -Math.cos(ph)];
      const side: V = [Math.cos(ph), 0, Math.sin(ph)];
      const w0 = Math.sin(end) * half * r + 0.02;
      for (let k = h.part === "hang" ? 0 : 1; k <= steps; k++) {
        const s = k / steps;
        // It falls and lies on the shoulders and back: a little outward as it goes down.
        const c: V = [e[0] + flat[0] * s * 0.25 * hang, e[1] - s * hang, e[2] + flat[2] * s * 0.25 * hang];
        rows.push({ c, side, out: flat, w: w0 * (1 + s * 0.25) * (1 - 0.8 * smooth(0.75, 1, s)), tip: smooth(0.75, 1, s) });
      }
    }
    if (rows.length < 2) continue;
    const base = pos.length / 3;
    rows.forEach(({ c, side, out, w, tip }, k) => {
      const fl = (h.flare ?? 0) * tip;
      for (const a of across) {
        const bulge = thick * (1 - a * a) * (1 - tip * 0.6);
        pos.push(
          c[0] + side[0] * a * w + out[0] * (bulge + fl),
          c[1] + side[1] * a * w + out[1] * (bulge + fl) + fl * 0.5,
          c[2] + side[2] * a * w + out[2] * (bulge + fl),
        );
        // Darker at the edges of a lock and at the roots, lighter on its ridge.
        const shade = (0.78 + 0.22 * (1 - a * a)) * (0.88 + 0.12 * Math.min(1, k / 3)) * (i % 3 === 0 ? 0.95 : 1);
        col.push(shade, shade, shade);
      }
    });
    const A = across.length;
    for (let k = 0; k < rows.length - 1; k++)
      for (let a = 0; a < A - 1; a++) {
        const q = base + k * A + a;
        idx.push(q, q + A, q + 1, q + 1, q + A, q + A + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
};
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unitV = (a: V): V => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** The hairdos of the city; `long` and the like have their hanging part apart, which swings. */
const HAIRDOS: Record<string, Hairdo> = {
  // Elves: high and clear at the brow, behind the ears, long down the back.
  "elf long": { front: 0.95, side: 1.55, back: 1.8, hangSide: 2.6, hangBack: 4.4, many: 20, thick: 0.04, part: "head" },
  "elf long hang": { front: 0.95, side: 1.55, back: 1.8, hangSide: 2.6, hangBack: 4.4, many: 20, thick: 0.08, part: "hang" },
  "elf short": { front: 0.95, side: 1.6, back: 1.95, hangSide: 0.6, hangBack: 1.6, many: 18, thick: 0.04, part: "head" },
  "elf short hang": { front: 0.95, side: 1.6, back: 1.95, hangSide: 0.6, hangBack: 1.6, many: 18, thick: 0.035, part: "hang" },
  // Humans: cropped, a bob, long, a fringe, curls, what is left of it.
  "human crop": { front: 0.85, side: 1.35, back: 1.9, many: 22, thick: 0.05, part: "head" },
  "human bob": { front: 0.9, side: 1.5, back: 1.85, hangSide: 0.9, hangBack: 1.0, many: 20, thick: 0.06, part: "head" },
  "human bob hang": { front: 0.9, side: 1.5, back: 1.85, hangSide: 0.9, hangBack: 1.0, many: 20, thick: 0.06, part: "hang" },
  "human long hang": { front: 0.9, side: 1.5, back: 1.85, hangSide: 2.0, hangBack: 2.8, many: 20, thick: 0.05, part: "hang" },
  "human fringe": { front: 0.9, side: 1.45, back: 1.85, fringe: 0.35, many: 22, thick: 0.05, part: "head" },
  "human curls": { front: 0.85, side: 1.4, back: 1.85, many: 26, thick: 0.13, flare: 0.05, part: "head" },
  "human rim": { front: 1.9, side: 1.7, back: 1.95, many: 18, thick: 0.04, crown: -0.2, part: "head" },
  // Fairies: light, tousled, the tips turning out like petals.
  "fairy wild": { front: 0.85, side: 1.35, back: 1.7, many: 16, thick: 0.08, flare: 0.16, part: "head" },
  "fairy long hang": { front: 0.85, side: 1.4, back: 1.7, hangSide: 1.8, hangBack: 2.8, many: 16, thick: 0.05, flare: 0.08, part: "hang" },
  "fairy fringe": { front: 0.85, side: 1.4, back: 1.7, fringe: 0.4, many: 16, thick: 0.07, flare: 0.08, part: "head" },
};
const hairCap = (n: number, { line = 0.42, fringe = 0, nape = -0.45, sides = -0.15, part = 0.28, puff = 0 } = {}) => {
  const g = new THREE.SphereGeometry(1, n, Math.round(n * 0.75)).toNonIndexed();
  const p = g.getAttribute("position");
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const hairline = (x: number) => line - fringe * Math.exp(-(x * x) * 8) - 0.6 * Math.max(0, Math.abs(x) - 0.42);
  for (let t = 0; t < p.count; t += 3) {
    let [cx, cy, cz] = [0, 0, 0];
    for (let k = 0; k < 3; k++) [cx, cy, cz] = [cx + p.getX(t + k) / 3, cy + p.getY(t + k) / 3, cz + p.getZ(t + k) / 3];
    const face = cz > 0.05 && cy < hairline(cx) && Math.abs(cx) < 0.86;
    const low = cy < mix(sides, nape, clamp(-cz * 0.8 + 0.4));
    if (face || low) continue;
    for (let k = 0; k < 3; k++) {
      const [x, y, z] = [p.getX(t + k), p.getY(t + k), p.getZ(t + k)];
      // Fuller at the back and the crown when the hair is thick.
      const r = 1 + puff * (0.5 + 0.5 * y) * (0.6 - 0.4 * z);
      pos.push(x * r, y * r, z * r);
      nor.push(x, y, z);
      const strand = 0.93 + 0.07 * Math.sin(Math.atan2(x, z) * 34 + y * 3);
      const parting = 1 - 0.3 * Math.exp(-(((x - part) / 0.05) ** 2)) * clamp((y - 0.35) * 3);
      const k2 = strand * parting * (0.85 + 0.15 * y);
      col.push(k2, k2, k2);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return out;
};

/** Rings up the body, from the hips along the back: how high, half as wide, half as deep, and how far forward. */
type Ring = [y: number, w: number, d: number, z?: number];
const TRUNKS: Record<People, Ring[]> = {
  // Long and narrow, a high small waist, straight shoulders: a candle in a robe.
  elf: [
    [-0.13, 0.03, 0.03],
    [-0.11, 0.092, 0.078],
    [-0.03, 0.128, 0.098],
    [0.1, 0.112, 0.088],
    [0.22, 0.118, 0.09],
    [0.36, 0.146, 0.098, 0.004],
    [0.45, 0.152, 0.092],
    [0.51, 0.086, 0.07],
    [0.55, 0.042, 0.042],
  ],
  human: [
    [-0.13, 0.03, 0.03],
    [-0.11, 0.1, 0.09],
    [-0.04, 0.152, 0.12],
    [0.07, 0.146, 0.114],
    [0.18, 0.146, 0.114],
    [0.31, 0.168, 0.122],
    [0.4, 0.162, 0.11],
    [0.46, 0.09, 0.08],
    [0.5, 0.055, 0.055],
  ],
  // Light and slender, a little long in the body for the legs.
  fairy: [
    [-0.055, 0.012, 0.012],
    [-0.046, 0.04, 0.034],
    [-0.012, 0.058, 0.046],
    [0.04, 0.05, 0.04],
    [0.09, 0.053, 0.042],
    [0.14, 0.064, 0.046, 0.002],
    [0.18, 0.064, 0.042],
    [0.205, 0.036, 0.031],
    [0.224, 0.02, 0.02],
  ],
};
const ringAt = (rings: readonly Ring[], y: number): Ring => {
  const i = clamp(
    rings.findIndex((r) => r[0] >= y),
    1,
    rings.length - 1,
  );
  const [a, b] = [rings[i - 1], rings[i]];
  const t = clamp((y - a[0]) / (b[0] - a[0]));
  return [y, mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3] ?? 0, b[3] ?? 0, t)];
};
/** Cloth over a body: from one height to another, and from one side round to the other; 0 is the front. */
const over = (
  rings: readonly Ring[],
  n: number,
  {
    from = -Math.PI,
    to = Math.PI,
    low = -1,
    high = 9,
    grow = 0,
    edge = (_: number) => [0, 0] as [number, number],
  } = {},
): G => {
  const ys = rings.map((r) => r[0]).filter((y) => y >= low && y <= high);
  if (low > rings[0][0]) ys.unshift(low);
  if (high < rings[rings.length - 1][0]) ys.push(high);
  const pos: number[] = [];
  const idx: number[] = [];
  const [y0, y1] = [ys[0], ys[ys.length - 1]];
  for (const y of ys)
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      const [a0, a1] = edge(a);
      const f = (y - y0) / (y1 - y0);
      const Y = mix(y0 + a0, y1 + a1, f);
      const [, w, d, z = 0] = ringAt(rings, Y);
      pos.push(Math.sin(a) * (w + grow), Y, Math.cos(a) * (d + grow) + z);
    }
  for (let j = 0; j < ys.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const k = j * (n + 1) + i;
      idx.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return moulded(g, (v) => v);
};
const PARTS = (fine: boolean): Record<string, () => G> => {
  const n = fine ? 14 : 7;
  const wide = fine ? 16 : 8;
  return {
    ...Object.fromEntries(
      (Object.keys(SKULLS) as People[]).map((f) => [
        `skull ${f}`,
        () =>
          painted(moulded(ball(fine ? 24 : 8), SKULLS[f]), "#ffffff", (x, y, z) => {
            // Darker in the hollows of the eyes and under the jaw, warmer on the cheeks: one colour is enough.
            const v: V = [Math.abs(x), y, z];
            return 1 - 0.22 * bump(v, 0.38, 0.12, 0.86, 0.2) - 0.1 * clamp(-y * 1.3 - 0.4) + 0.04 * bump(v, 0.5, -0.2, 0.8, 0.25);
          }),
      ]),
    ),
    limb: () => LIMB(fine ? 8 : 5),
    // A hand: the palm, the four fingers closed together, and a thumb forward.
    hand: () =>
      fine
        ? painted(
            one(
              // a mitten: palm and closed fingers in one, and a thumb
              ball(7).scale(0.66, 0.95, 0.34).translate(0, 0.85, 0.04),
              ball(5).scale(0.2, 0.42, 0.2).rotateX(-0.5).translate(0.05, 0.62, 0.32),
            ),
          )
        : painted(ball(4).scale(0.8, 1.1, 0.5).translate(0, 0.8, 0)),
    // A shoe or a boot: heel at the back, round at the toe, from the ankle down; `boot elf` and `boot fairy`
    // are long and pointed.
    boot: () => painted(shoe(fine, 0.5, 0.22)),
    "boot elf": () => painted(shoe(fine, 0.12, 0.35)),
    "boot fairy": () => painted(shoe(fine, 0.05, 0.6)),
    ball: () => painted(ball(fine ? 8 : 5)),
    rod: () => painted(pole(1, 0, 1, 1, fine ? 7 : 5)),
    // Trunks of each people, and what is worn over them, cut from the same rings (`TRUNKS`).
    ...Object.fromEntries(
      (Object.keys(TRUNKS) as People[]).flatMap((f) => {
        const T = TRUNKS[f];
        const top = T[T.length - 1][0];
        return [
          [`trunk ${f}`, () => painted(over(T, wide), "#ffffff", (_x, y) => 1 - 0.16 * clamp(-y * 6))],
          // A coat or a robe: to the shoulders and a little round the neck; it hides the waist a little.
          [`coat ${f}`, () => painted(over(T, wide, { low: T[0][0] + 0.02, high: top - 0.015, grow: f === "fairy" ? 0.005 : 0.012 }))],
          // An apron's bib, curved over the chest and belly.
          [`bib ${f}`, () => painted(over(T, wide, { from: -0.9, to: 0.9, low: T[1][0] + 0.03, high: top * 0.7, grow: f === "fairy" ? 0.01 : 0.03 }))],
          // Open at the front: a waistcoat, a jerkin, a bodice.
          [
            `vest ${f}`,
            () =>
              painted(
                over(T, wide, {
                  ...{ from: 0.5, to: Math.PI * 2 - 0.5, low: T[1][0], high: top * 0.88, grow: f === "fairy" ? 0.008 : 0.02 },
                  edge: (a) => [0, -Math.max(0, Math.cos(a) - 0.55) * top * 0.4],
                }),
              ),
          ],
          // A high collar, standing round the neck and open at the front, wider at the top.
          [
            `collar ${f}`,
            () =>
              painted(
                over(T, wide, {
                  ...{ from: 0.35, to: Math.PI * 2 - 0.35, low: top * 0.86, high: top, grow: 0.018 },
                  edge: (a) => [0, (0.5 - 0.5 * Math.cos(a)) * top * 0.16],
                }),
              ),
          ],
        ];
      }),
    ),
    // A skirt or the lower robe: from the hips down, open at the hem, falling in folds that deepen downwards.
    skirt: () => painted(folds(n, 0, Math.PI * 2, 9), "#ffffff", (_x, y) => 1 + y * 0.14),
    // A long robe split at the front, so that the leg that steps out goes through the split and not the cloth.
    slit: () => painted(folds(n, 0.17, Math.PI * 2 - 0.34, 9), "#ffffff", (_x, y) => 1 + y * 0.14),
    // An over-robe, open at the front, over the robe.
    overskirt: () => painted(folds(n, 0.38, Math.PI * 2 - 0.76, 9), "#ffffff", (_x, y) => 1 + y * 0.12),
    // The lower part of an apron: a curved panel before the legs.
    apronskirt: () =>
      painted(
        new THREE.LatheGeometry(
          [
            [0.92, 0.02],
            [0.98, -0.3],
            [1.06, -1],
          ].map(([r, y]) => new THREE.Vector2(r, y)),
          fine ? 6 : 3,
          -0.85,
          1.7,
        ),
      ),
    collar: () => painted(pole(1, 0, 1, 0.8, n).scale(1, 1, 1)),
    // The back of the head, where hair is, leaving the face free.
    // Hair: locks from the crown (see `hairdo`).
    ...Object.fromEntries(Object.entries(HAIRDOS).map(([k, h]) => [`hair ${k}`, () => hairdo(fine, h)])),
    // Hair on the head, each kind with its own hairline (see `hairCap`).
    cap: () => hairCap(fine ? 26 : 10),
    "cap fringe": () => hairCap(fine ? 26 : 10, { fringe: 0.35, part: 0.0 }),
    "cap short": () => hairCap(fine ? 26 : 10, { nape: -0.3, sides: -0.05, line: 0.46 }),
    "cap full": () => hairCap(fine ? 26 : 10, { nape: -0.6, sides: -0.35, puff: 0.12, line: 0.4 }),
    "cap sleek": () => hairCap(fine ? 26 : 10, { nape: -0.7, sides: -0.4, line: 0.48, part: 0 }),
    // What is left of it round the back of the head.
    fringe: () => hairCap(fine ? 26 : 10, { line: -0.05, nape: -0.42, sides: -0.4, part: 9 }),
    // A kerchief or a bonnet: cloth, not hair.
    hood: () => painted(new THREE.SphereGeometry(1, n, 7, 0, Math.PI * 2, 0, Math.PI * 0.6).rotateX(-0.45)),
    // A kerchief tied over the hair: further back than the hairline, folded, knotted behind.
    kerchief: () =>
      painted(
        moulded(new THREE.SphereGeometry(1, fine ? 16 : 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateX(-0.85), ([x, y, z]) => {
          const a = Math.atan2(x, z);
          const k = 1 + 0.035 * Math.sin(a * 9) * Math.max(0, 1 - y);
          return [x * k, y, z * k];
        }),
        "#ffffff",
        (x, y, z) => 0.9 + 0.1 * Math.sin(Math.atan2(x, z) * 9) * Math.max(0, 1 - y),
      ),
    // Hair that falls down the back: from the head down, thin front to back.
    fall: () =>
      painted(
        moulded(ball(fine ? 10 : 5), ([x, y, z]) => [x * 0.5 * (1 - 0.15 * Math.max(0, -y)), (y - 1) * 0.5, z * 0.5]),
      ),
    hat: () => painted(one(pole(1, 0, 1, 0.9, n), pole(1.45, 0, 0.12, 1.45, n))),
    beard: () => painted(ball(fine ? 8 : 5)),
    apron: () => painted(box(1, 1, 1, 0, -0.5, 0)),
    belt: () => painted(pole(1, -0.5, 0.5, 1, n)),
    circlet: () => painted(new THREE.TorusGeometry(1, 0.05, 4, fine ? 24 : 10).rotateX(Math.PI / 2)),
    // Petals round the hips, their points down: two rings of them make a fairy's skirt.
    petals: () => painted(petalSkirt(fine ? 30 : 12, 7)),
    // A long pointed ear, leaning back: from the side of the head out and up.
    "ear elf": () =>
      painted(
        lathe(
          [
            [0.001, -0.05],
            [0.025, -0.03],
            [0.03, 0.05],
            [0.02, 0.12],
            [0.001, 0.17],
          ],
          fine ? 6 : 4,
        ).scale(1, 1, 0.4),
      ),
    ear: () => painted(ball(fine ? 6 : 4)),
    // A nose: a narrow bridge from between the eyes down to a rounder tip, and its wings either side.
    nose: () =>
      painted(
        moulded(ball(fine ? 8 : 4), ([x, y, z]) => {
          const down = (1 - y) / 2; // 0 at the bridge, 1 at the tip
          const w = 0.32 + 0.68 * down ** 1.5;
          return [x * w, y, (z + 1) * 0.5 * (0.35 + 0.65 * down) - 0.3];
        }),
        "#ffffff",
        (_x, y, z) => 0.94 + 0.08 * z - 0.06 * Math.max(0, -y - 0.6),
      ),
    // A brow: a thin arc over the eye.
    brow: () => painted(new THREE.TorusGeometry(1, 0.28, 3, 8, Math.PI * 0.75).rotateZ(Math.PI * 0.125).scale(1, 0.55, 0.6).translate(0, -0.7, 0)),
    // Lips: the upper and the lower one, in the colour of the mouth.
    lips: () =>
      painted(
        moulded(ball(fine ? 10 : 5), ([x, y, z]) => [x, y * 0.42 * (1 - 0.25 * x * x), z * 0.3]),
        "#ffffff",
        (_x, y) => (Math.abs(y) < 0.05 ? 0.45 : 1),
      ),
    // A lock of hair: flat, wider at the root, a little twisted, hanging down from 0 to -1.
    lock: () =>
      painted(
        moulded(
          lathe(
            [
              [0.001, 0.05],
              [0.8, 0.0],
              [1, -0.25],
              [0.75, -0.7],
              [0.001, -1],
            ],
            fine ? 6 : 4,
          ),
          ([x, y, z]) => {
            const a = -y * 0.9;
            const [c, s2] = [Math.cos(a), Math.sin(a)];
            return [x * c - z * 0.35 * s2, y, (x * s2 + z * 0.35 * c) * 1 + y * y * 0.15];
          },
        ),
        "#ffffff",
        (x, y) => 0.88 + 0.12 * Math.sin(x * 30 + y * 4),
      ),
    // A band of embroidery: light and dark in a running pattern.
    trim: () =>
      painted(new THREE.CylinderGeometry(1, 1, 1, fine ? 48 : 16, 1, true), "#ffffff", (x, y, z) => {
        const a = Math.atan2(x, z);
        return 0.72 + 0.28 * Math.max(0, Math.sin(a * 24 + Math.abs(y) * 6)) + (Math.abs(y) > 0.38 ? 0.15 : 0);
      }),
    petal: () =>
      painted(
        lathe(
          [
            [0.001, 0.05],
            [0.5, -0.1],
            [0.6, -0.6],
            [0.001, -1],
          ],
          4,
        ).scale(1, 1, 0.2),
      ),
    // The back half of a cone, from the shoulders down: it falls in folds.
    cloak: () =>
      painted(
        moulded(
          new THREE.LatheGeometry(
            [
              [0.5, 0.02],
              [0.62, -0.12],
              [0.86, -0.6],
              [1, -1],
            ].map(([r, y]) => new THREE.Vector2(r, y)),
            fine ? 18 : 8,
            Math.PI * 0.5,
            Math.PI,
          ),
          ([x, y, z]) => {
            const a = Math.atan2(x, z);
            return [x, y, z * (1 + Math.sin(a * 7) * 0.06 * -y)];
          },
        ),
        "#ffffff",
        (_x, y) => 0.95 + y * 0.1,
      ),
    // Hair, hanging down from where it is put: a fall, a lock before the ear, a tail, a plait.
    strand: () => painted(ball(fine ? 7 : 4).scale(0.5, 0.5, 0.5).translate(0, -0.5, 0)),
    tail: () =>
      painted(
        lathe(
          [
            [0.001, 0.08],
            [0.7, 0.04],
            [1, -0.18],
            [0.75, -0.6],
            [0.001, -1],
          ],
          fine ? 8 : 5,
        ),
      ),
    braid: () =>
      painted(
        lathe(
          Array.from({ length: 13 }, (_, i): [number, number] => [
            i === 0 || i === 12 ? 0.001 : 0.75 + (i % 2) * 0.25 - i * 0.02,
            -i / 12,
          ]),
          fine ? 6 : 4,
        ),
      ),
    crownbraid: () => painted(new THREE.TorusGeometry(1, 0.42, 5, fine ? 18 : 9).rotateX(Math.PI / 2)),
    gem: () => painted(new THREE.OctahedronGeometry(1, 0)),
    rim: () => painted(new THREE.TorusGeometry(1, 0.12, 3, 10)),
    flatcap: () =>
      painted(
        one(
          new THREE.SphereGeometry(1, n, 5, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 0.6, 1),
          box(1.3, 0.08, 0.7, 0, 0.02, 0.62),
        ),
      ),
    helm: () =>
      painted(
        one(
          new THREE.SphereGeometry(1, n, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
          box(0.1, 0.7, 0.12, 0, -0.1, 1.0),
          new THREE.ConeGeometry(0.12, 0.5, 5).translate(0, 1.15, 0),
        ),
      ),
    moustache: () => painted(new THREE.TorusGeometry(1, 0.38, 4, 9, Math.PI)),
    tuft: () =>
      painted(
        lathe(
          [
            [1, 0],
            [0.7, 0.4],
            [0.001, 1],
          ],
          5,
        ),
      ),
    bloom: () =>
      painted(
        one(
          ...Array.from({ length: 5 }, (_, i) => {
            const a = (i / 5) * Math.PI * 2;
            return painted(ball(5).scale(0.42, 0.22, 0.42).translate(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5));
          }),
          painted(ball(5).scale(0.3, 0.3, 0.3), "#ffd84a"),
        ),
      ),
    band: () => painted(box(1, 1, 1)),
    tabard: () => painted(box(1, 1, 1)),
    pouch: () => painted(box(1, 1, 1)),
    tool: () => painted(box(1, 1, 1, 0, -0.5)),
    bib: () => painted(box(1, 1, 1, 0, 0.5)),
    sash: () => painted(new THREE.TorusGeometry(1, 0.5, 4, fine ? 16 : 8).rotateX(Math.PI / 2)),
    // A waistcoat: the coat open at the front.
    vest: () =>
      painted(
        new THREE.LatheGeometry(
          [
            [1.0, -0.12],
            [1.03, 0],
            [0.94, 0.35],
            [1.05, 0.72],
            [0.98, 0.93],
          ].map(([r, y]) => new THREE.Vector2(r, y)),
          n,
          0.45,
          Math.PI * 2 - 0.9,
        ),
      ),
    // A short cape over the shoulders, from the neck down.
    mantle: () =>
      painted(
        lathe(
          [
            [0.42, 0.06],
            [0.85, -0.12],
            [1.08, -0.55],
            [1.12, -1],
          ],
          n,
        ),
      ),
    // The hem: a band round the bottom of a skirt.
    hem: () => painted(new THREE.CylinderGeometry(1, 1, 1, n, 1, true)),
    tails: () => painted(box(1, 1, 1, 0, -0.5, 0)),
    // A sleeve that opens wide over the wrist, and a sleeve rolled up to the elbow.
    bell: () =>
      painted(
        lathe(
          [
            [1.0, 0],
            [1.15, 0.5],
            [1.75, 1],
            [1.6, 1.02],
          ],
          fine ? 10 : 6,
        ),
      ),
    cuff: () => painted(new THREE.TorusGeometry(1, 0.35, 4, fine ? 10 : 6).rotateX(Math.PI / 2)),
    eye: () => painted(ball(fine ? 8 : 5)),
    iris: () => painted(ball(fine ? 7 : 4)),
    lid: () => painted(new THREE.SphereGeometry(1, fine ? 8 : 5, 4, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1.08, 1.08, 1.08)),
    mouth: () => painted(new THREE.TorusGeometry(1, 0.26, 4, 9, Math.PI * 0.7).rotateZ(Math.PI * 1.15).scale(1, 0.3, 0.5)),
    glow: () => painted(ball(6)),
    blot: () => painted(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2).translate(0, 0.03, 0), "#000000"),
    ...Object.fromEntries(Object.keys(WING_SHAPES).map((k) => [`wing ${k}`, () => wing(k)])),
    // Things in the hand and loads. Sizes are a human's; Crew scales them by the hand.
    ...PROP_PARTS,
  };
};
/** What is held, made once, in world-ish units for a human at size 1, held at 0 and pointing along +y. */
export const PROP_PARTS: Record<string, () => G> = {
  mug: () => painted(pole(0.045, -0.02, 0.09, 0.05, 8), "#f3ead8"),
  book: () => one(painted(box(0.24, 0.03, 0.17), "#7b3f56"), painted(box(0.22, 0.034, 0.155, 0, 0.004), "#f6f0e0")),
  scroll: () => painted(pole(0.025, -0.13, 0.13, 0.025, 6), "#efe2c0"),
  quill: () => one(painted(pole(0.004, 0, 0.18, 0.004, 4), "#3a3030"), painted(box(0.02, 0.12, 0.004, 0.006, 0.14), "#f4f4f0")),
  letter: () => painted(box(0.14, 0.004, 0.09, 0, 0, 0.02), "#f0e8d4"),
  lamp: () =>
    one(painted(pole(0.05, -0.08, 0.06, 0.04, 6), "#c9a24a"), painted(ball(6).scale(0.04, 0.05, 0.04), "#fff4c0")),
  pole: () => one(painted(pole(0.012, -0.5, 1.4, 0.01, 5), "#7a5a3a"), painted(pole(0.02, 1.38, 1.46, 0.006, 5), "#d8b050")),
  broom: () => one(painted(pole(0.012, -0.9, 0.5, 0.012, 5), "#8a6a40"), painted(pole(0.07, -1.15, -0.9, 0.02, 7), "#c8a860")),
  shovel: () => one(painted(pole(0.012, -0.8, 0.5, 0.012, 5), "#8a6a40"), painted(box(0.2, 0.25, 0.02, 0, -0.9), "#8a8a90")),
  can: () => one(painted(pole(0.07, -0.1, 0.06, 0.07, 8), "#7a9a7a"), painted(pole(0.012, -0.02, 0.0, 0.006, 4).rotateX(-1).translate(0, 0, 0.12), "#7a9a7a")),
  jar: () => painted(pole(0.04, -0.06, 0.06, 0.035, 7), "#cfe8f4"),
  shears: () => painted(box(0.03, 0.2, 0.01, 0, 0.08), "#a0a4ac"),
  spanner: () => painted(box(0.025, 0.22, 0.01, 0, 0.08), "#8a8e96"),
  hammer: () => one(painted(pole(0.012, -0.05, 0.28, 0.012, 5), "#8a6a40"), painted(box(0.11, 0.045, 0.045, 0, 0.28), "#6a6a72")),
  lute: () =>
    one(painted(ball(8).scale(0.13, 0.17, 0.06), "#a8703a"), painted(box(0.04, 0.32, 0.02, 0, 0.3), "#5a3a22")),
  flute: () => painted(pole(0.012, -0.02, 0.36, 0.012, 5), "#d8c8a0"),
  harp: () => one(painted(box(0.03, 0.42, 0.03, 0, 0.2), "#c8a050"), painted(box(0.26, 0.03, 0.03, 0.12, 0.4), "#c8a050")),
  staff: () => one(painted(pole(0.016, -0.9, 0.9, 0.014, 5), "#e8e4d8"), painted(ball(6).scale(0.04, 0.04, 0.04).translate(0, 0.94, 0), "#bfe4ff")),
  brolly: () => one(painted(pole(0.008, -0.5, 0.5, 0.008, 4), "#3a3030"), painted(lathe([[0.001, 0.62], [0.45, 0.5], [0.5, 0.42]], 8), "#3e5a7a")),
  cloth: () => painted(box(0.16, 0.02, 0.12), "#e8e8e0"),
  bread: () => painted(ball(6).scale(0.1, 0.05, 0.06), "#c8904a"),
  flower: () => one(painted(pole(0.004, 0, 0.18, 0.004, 3), "#4a7a3a"), painted(ball(5).scale(0.035, 0.03, 0.035).translate(0, 0.19, 0), "#f0a0c0")),
  spyglass: () => painted(pole(0.02, -0.05, 0.3, 0.028, 6), "#c8a050"),
  ladle: () => one(painted(pole(0.008, 0, 0.32, 0.008, 4), "#9a9aa0"), painted(ball(6).scale(0.05, 0.03, 0.05), "#9a9aa0")),
  key: () => painted(box(0.02, 0.1, 0.01, 0, 0.05), "#d8b050"),
  box: () => one(painted(box(0.36, 0.26, 0.28, 0, 0.06, 0.1), "#b98a58"), painted(box(0.37, 0.05, 0.29, 0, 0.06, 0.1), "#7a5434")),
  basket: () => one(painted(lathe([[0.16, 0], [0.2, 0.16], [0.2, 0.18]], 8), "#b8904a"), painted(new THREE.TorusGeometry(0.17, 0.01, 3, 8, Math.PI).translate(0, 0.18, 0), "#8a6a30")),
  satchel: () => painted(box(0.24, 0.2, 0.08), "#7a5a3a"),
  parcel: () => one(painted(box(0.26, 0.18, 0.2), "#c8a878"), painted(box(0.27, 0.02, 0.21), "#8a4a3a")),
  tray: () => one(painted(box(0.5, 0.02, 0.34), "#c0c4cc"), painted(pole(0.04, 0.01, 0.1, 0.03, 6).translate(0.1, 0, 0), "#f0e8d8")),
  sack: () => painted(ball(7).scale(0.2, 0.26, 0.18).translate(0, -0.2, 0), "#c8b088"),
  bolt: () => painted(pole(0.08, -0.4, 0.4, 0.08, 8).rotateZ(Math.PI / 2), "#a8bcd2"),
  plank: () => painted(box(0.2, 0.04, 2.2), "#b8905a"),
  pot: () => one(painted(lathe([[0.1, 0], [0.14, 0.1], [0.16, 0.16]], 8), "#b0603a"), painted(ball(6).scale(0.14, 0.16, 0.14).translate(0, 0.28, 0), "#5a9a4a")),
  ladder: () => painted(one(box(0.03, 0.03, 2.2, -0.18), box(0.03, 0.03, 2.2, 0.18), ...[-0.9, -0.5, -0.1, 0.3, 0.7].map((z) => box(0.36, 0.02, 0.02, 0, 0, z))), "#a8804a"),
  crate: () => painted(box(0.5, 0.36, 0.4), "#a0784a"),
  barrow: () => one(painted(box(0.5, 0.25, 0.7, 0, 0.35, 0.5), "#8a6a40"), painted(new THREE.TorusGeometry(0.16, 0.03, 4, 10).rotateY(Math.PI / 2).translate(0, 0.16, 0.85), "#4a3a2a")),
  cup: () => painted(pole(0.035, -0.01, 0.05, 0.045, 8), "#f4f0e8"),
  jug: () => one(painted(lathe([[0.05, 0], [0.075, 0.08], [0.05, 0.16], [0.06, 0.2]], 8), "#c8a07a"), painted(new THREE.TorusGeometry(0.04, 0.008, 3, 6).rotateY(Math.PI / 2).translate(0, 0.1, -0.07), "#c8a07a")),
  chalk: () => painted(box(0.012, 0.05, 0.012, 0, 0.02), "#f8f8f4"),
  lantern: () => one(painted(box(0.1, 0.14, 0.1, 0, -0.1), "#2e2a28"), painted(box(0.075, 0.1, 0.075, 0, -0.1), "#ffe8a0"), painted(new THREE.TorusGeometry(0.03, 0.006, 3, 6).translate(0, 0.0, 0), "#2e2a28")),
  oilcan: () => one(painted(pole(0.05, -0.06, 0.04, 0.05, 7), "#8a6a3a"), painted(pole(0.008, 0.04, 0.16, 0.004, 4).rotateX(0.6), "#8a6a3a")),
  poker: () => painted(pole(0.009, -0.05, 0.6, 0.007, 4), "#3a3a3e"),
  needle: () => painted(pole(0.002, 0, 0.05, 0.001, 3), "#d8dce4"),
  fiddle: () => one(painted(ball(7).scale(0.09, 0.15, 0.04), "#8a4a22"), painted(box(0.025, 0.2, 0.015, 0, 0.2), "#3a2214")),
  bow: () => painted(pole(0.004, -0.05, 0.55, 0.004, 3), "#5a3a22"),
  flowers: () => one(painted(pole(0.04, -0.1, 0.1, 0.02, 5), "#5a8a3a"), painted(ball(6).scale(0.09, 0.06, 0.09).translate(0, 0.14, 0), "#f0a8c8")),
  scales: () => one(painted(box(0.012, 0.18, 0.012, 0, 0.09), "#c8a050"), painted(box(0.26, 0.01, 0.01, 0, 0.18), "#c8a050"), ...[-0.12, 0.12].map((x) => painted(pole(0.05, 0.08, 0.09, 0.05, 6).translate(x, 0, 0), "#c8a050"))),
  bucket: () => one(painted(lathe([[0.1, -0.22], [0.12, 0]], 8), "#8a8a90"), painted(new THREE.TorusGeometry(0.11, 0.006, 3, 8, Math.PI), "#5a5a60")),
  cage: () => one(painted(lathe([[0.1, -0.24], [0.1, -0.06], [0.001, 0.02]], 8), "#c8a050"), painted(ball(4).scale(0.03, 0.03, 0.03).translate(0, -0.14, 0), "#f0d040")),
  bag: () => one(painted(box(0.2, 0.16, 0.08, 0, -0.1), "#6a4a32"), painted(new THREE.TorusGeometry(0.06, 0.008, 3, 6, Math.PI), "#4a3222")),
  glass: () => painted(box(0.6, 0.8, 0.012), "#cfe6f4"),
  rug: () => painted(pole(0.07, -0.7, 0.7, 0.07, 7).rotateZ(Math.PI / 2), "#8a3a3a"),
  bench: () => painted(one(box(1.2, 0.05, 0.3, 0, 0.42), box(0.05, 0.42, 0.28, -0.5, 0.21), box(0.05, 0.42, 0.28, 0.5, 0.21)), "#9a7448"),
  blanket: () => painted(box(1, 1, 1, 0, 0.5, 0.5), "#7a5a7a"),
};
/** How each big thing is carried. The rest is in the hand. */
const LOADS: Partial<Record<Prop, "head" | "push" | "shoulder" | "arms" | "back" | "end">> = {
  ...{ tray: "head", barrow: "push", sack: "shoulder", bolt: "shoulder", ladder: "shoulder" },
  ...{ rug: "shoulder", bench: "end", glass: "end", bucket: "arms" },
  ...{ box: "arms", basket: "arms", parcel: "arms", crate: "arms", pot: "arms", satchel: "back", plank: "end" },
};
const TWO_HANDED = new Set<Prop>(["book", "lute", "harp", "flute"]);
/** How many of a kind somebody may well have. There is room for more when it is needed. */
const EACH: Record<string, number> = {
  limb: 8,
  hand: 2,
  boot: 2,
  "boot elf": 2,
  "boot fairy": 2,
  eye: 2,
  iris: 2,
  lid: 2,
  ball: 3,
  rod: 2,
  petal: 8,
  "ear elf": 2,
  ear: 2,
  brow: 2,
  lock: 9,
  "wing dragonfly": 4,
  "wing moth": 4,
  "wing leaf": 4,
  "wing glass": 4,
};

const WHITE = new THREE.Color("#ffffff");
const GLOW = new THREE.Color("#fff2b0");
interface Frame {
  x: V;
  y: V;
  z: V;
  o: V;
}
/** Up to `most` people, drawn with one call for each kind of solid. Each picture they are all put down anew. */
export class Crew {
  readonly group = new THREE.Group();
  private parts = new Map<string, THREE.InstancedMesh>();
  private own: THREE.Material[] = [];
  private make: Record<string, () => G>;
  private far: boolean;
  private stuffs: (name: string) => THREE.Material;
  /** 0 by day, 1 at night: fairies shine by it */
  night = 0;
  many = 0;
  /** who they are, in the order they are drawn in */
  private seeds: number[] = [];

  constructor(
    readonly most: number,
    mats: Pick<Stuffs, "plain" | "glow">,
    { pale = false, far = false, fine = !far }: { pale?: boolean; far?: boolean; fine?: boolean } = {},
  ) {
    this.far = far;
    this.make = PARTS(fine);
    const pass = pale
      ? new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.42, roughness: 0.8 })
      : mats.plain;
    const shade = new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: pale ? 0.1 : 0.28, depthWrite: false });
    const wings = new THREE.MeshStandardMaterial({
      ...{ vertexColors: true, transparent: true, opacity: pale ? 0.3 : 0.78, roughness: 0.3, metalness: 0.1 },
      ...{ side: THREE.DoubleSide, depthWrite: false },
    });
    // The sun comes through a wing: it shines in its own colour from either side.
    wings.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.38;",
      );
    };
    const halo = new THREE.MeshBasicMaterial({
      ...{ transparent: true, opacity: pale ? 0.12 : 0.32, depthWrite: false },
      blending: THREE.AdditiveBlending,
    });
    this.own.push(shade, wings, halo, ...(pale ? [pass] : []));
    this.stuffs = (name) =>
      name === "blot"
        ? shade
        : name.startsWith("wing")
          ? wings
          : pale
            ? pass
            : name === "glow"
              ? halo
              : name === "lamp"
                ? mats.glow
                : pass;
    for (const name of ["limb", "hand", "ball", "blot", "wing moth", "glow"]) this.part(name);
  }
  private part(name: string): THREE.InstancedMesh {
    let it = this.parts.get(name);
    if (it) return it;
    const make = this.make[name] ?? this.make.ball;
    const n = Math.max(1, this.most * (EACH[name] ?? 1));
    it = new THREE.InstancedMesh(make(), this.stuffs(name), n);
    it.name = name;
    it.frustumCulled = false;
    it.count = 0;
    it.setColorAt(0, WHITE);
    if (name.startsWith("wing")) it.renderOrder = 2;
    this.parts.set(name, it);
    this.group.add(it);
    return it;
  }
  begin() {
    this.many = 0;
    for (const m of this.parts.values()) m.count = 0;
  }
  private next(name: string, col: THREE.Color): [Float32Array, number] {
    const m = this.part(name);
    const i = m.count++;
    let a = m.instanceMatrix.array as Float32Array;
    if ((i + 1) * 16 > a.length) {
      const more = (was: ArrayLike<number>, by: number) => {
        const big = new Float32Array(was.length * 2);
        big.set(was);
        return new THREE.InstancedBufferAttribute(big, by);
      };
      m.instanceColor = more(m.instanceColor!.array, 3);
      m.instanceMatrix = more(a, 16);
      a = m.instanceMatrix.array as Float32Array;
    }
    col.toArray(m.instanceColor!.array as Float32Array, i * 3);
    a[i * 16 + 3] = 0;
    a[i * 16 + 7] = 0;
    a[i * 16 + 11] = 0;
    a[i * 16 + 15] = 1;
    return [a, i * 16];
  }
  private set(name: string, x: V, y: V, z: V, at: V, col: THREE.Color) {
    const [a, o] = this.next(name, col);
    a.set(x, o);
    a.set(y, o + 4);
    a.set(z, o + 8);
    a.set(at, o + 12);
  }
  private bit(b: Bit, f: Frame) {
    const [a, o] = this.next(b.part, b.col);
    const { m } = b;
    const { x, y, z, o: at } = f;
    for (let c = 0; c < 4; c++) {
      const [p, q, r] = [m[c * 3], m[c * 3 + 1], m[c * 3 + 2]];
      for (let i = 0; i < 3; i++) a[o + c * 4 + i] = x[i] * p + y[i] * q + z[i] * r + (c === 3 ? at[i] : 0);
    }
  }
  /** One more of them. `far`: without faces and small things, for those further off, in the same calls. */
  add(who: Look, how: Doing, far = this.far) {
    if (this.many >= this.most) return;
    this.seeds[this.many++] = who.seed;
    const { build: b } = who;
    const pose: Pose = "own" in how.pose ? how.pose : fit(b, how.pose);
    const k = how.size * who.tall;
    const [s, c] = [Math.sin(how.face), Math.cos(how.face)];
    const to = ([f, r, u]: V): V => [how.at.x + (f * s - r * c) * k, how.at.y + u * k, how.at.z + (f * c + r * s) * k];
    const left: V = [c, 0, -s];
    const [hip, chest, head] = [to(pose.hip), to(pose.chest), to(pose.head)];
    const lies = pose.nod < -1;
    const up = !!how.up || pose.spread > 0.9;
    const along = (d: V, side: V, o: V, by = k): Frame => {
      const yy = unit(d);
      const zz = unit(cross(side, yy));
      const xx = cross(yy, zz);
      return { x: mul(xx, by), y: mul(yy, by), z: mul(zz, by), o };
    };
    const across = unit(minus(to(shoulder(b, pose, 0)), to(shoulder(b, pose, 1))));
    const back = along(minus(chest, hip), across, hip);
    const knees: V[] = [];
    const ankles: V[] = [];
    const bar = (a: V, e: V, r: number, col: THREE.Color) => {
      const d = minus(e, a);
      const f = along(d, left, a, 1);
      this.set("limb", mul(f.x, r * k), d, mul(f.z, r * k), a, col);
      return f;
    };
    const [upper, fore, thigh, shin, hand] = b.thick;
    const hands: { at: V; f: Frame }[] = [];
    for (const i of [0, 1] as const) {
      const { arm, leg } = limbs(b, pose, i);
      const [a, e, h] = arm.map(to);
      bar(a, e, upper, who.limbs[0]);
      const f = bar(e, h, fore, who.limbs[1]);
      const g = hand * k;
      this.set("hand", mul(f.x, g), mul(f.y, g), mul(f.z, g), h, who.skin);
      hands.push({ at: [h[0] + f.y[0] * g * 0.5, h[1] + f.y[1] * g * 0.5, h[2] + f.y[2] * g * 0.5], f });
      const [p, nn, an] = leg.map(to);
      knees.push(nn);
      ankles.push(an);
      // Under a robe to the ground nobody sees thighs or shins, unless one sits; the robe moves with them.
      const under = who.longRobe && pose.hip[2] > (b.thigh + b.shin) * 0.7 && pose.nod > -1;
      const d = minus(h, e);
      if (who.sleeves === "bell") {
        // The sleeve widens down the forearm and ends at the wrist; the hand comes out of it.
        const o = mid(e, h, 0.35);
        this.set("bell", mul(f.x, fore * 0.85 * k), mul(d, 0.5), mul(f.z, fore * 0.85 * k), o, who.coat);
      } else if (who.sleeves === "rolled" && !far) {
        const o = mid(a, e, 0.86);
        this.set("cuff", mul(f.x, fore * 1.25 * k), mul(unit(d), fore * 0.8 * k), mul(f.z, fore * 1.25 * k), o, who.limbs[0]);
      }
      if (!under) {
        bar(p, nn, thigh, who.limbs[2]);
        bar(nn, an, shin, who.limbs[3]);
      }
      const [ts, tc] = [Math.sin(pose.tip[i]), Math.cos(pose.tip[i])];
      const zf: V = [s * tc, -ts, c * tc];
      const yf: V = [s * ts, tc, c * ts];
      this.set(b.folk === "human" ? "boot" : `boot ${b.folk}`, mul(left, b.sole * 2.2 * k), mul(yf, b.ankle * 1.25 * k), mul(zf, b.foot * k), an, who.limbs[4]);
    }
    // The head looks about, and up at whoever is taller.
    const turn = how.face + (how.turn ?? 0);
    const nod = pose.nod + (how.nod ?? 0);
    const [hs, hc] = [Math.sin(turn), Math.cos(turn)];
    const z: V = [hs * Math.cos(nod), -Math.sin(nod), hc * Math.cos(nod)];
    const x0: V = [hc, 0, -hs];
    const y0 = cross(z, x0);
    const [rs, rc] = [Math.sin(pose.roll * 0.7), Math.cos(pose.roll * 0.7)];
    const x: V = [0, 1, 2].map((i) => x0[i] * rc + y0[i] * rs) as V;
    const y: V = [0, 1, 2].map((i) => y0[i] * rc - x0[i] * rs) as V;
    const top: Frame = { x: mul(x, k), y: mul(y, k), z: mul(z, k), o: head };
    const neck = minus(head, chest);
    const nf = along(neck, left, chest, 1);
    const r = Math.min(b.head[0] * 0.42, upper * 0.95) * k;
    this.set("rod", mul(nf.x, r), neck, mul(nf.z, r), chest, who.skin);
    const thighs = unit(minus(mid(knees[0], knees[1], 0.5), hip));
    const f = mix(0.2, 1, smooth(0.45, 0.8, lies ? 1 : 1 + thighs[1]));
    const lap = along([-thighs[0] * f, mix(1, -thighs[1], f), -thighs[2] * f], left, hip);
    // What follows the step a moment late swings back with the speed, and flutters.
    const lag = clamp((how.speed ?? 0) * 0.28, 0, 0.55) + Math.sin(how.t * 2.3 + who.seed) * 0.03;
    const swayed = (fr: Frame, by: number): Frame => {
      if (!by) return fr;
      const a = lag * by;
      const [sa, ca] = [Math.sin(a), Math.cos(a)];
      return {
        x: fr.x,
        y: [0, 1, 2].map((i) => fr.y[i] * ca + fr.z[i] * sa) as V,
        z: [0, 1, 2].map((i) => fr.z[i] * ca - fr.y[i] * sa) as V,
        o: fr.o,
      };
    };
    const frames: Record<On, Frame> = { head: top, back, lap };
    // A long skirt or robe on somebody on their feet hangs from the hips to between the feet, and is as deep as
    // the step is long, so that no leg comes through it.
    let robe = lap;
    if (f < 0.35 && !lies) {
      const foot = mid(ankles[0], ankles[1], 0.5);
      const down = minus(hip, [foot[0], foot[1] - b.ankle * k, foot[2]]);
      const spread = Math.abs(dot(minus(ankles[0], ankles[1]), [s, 0, c])) / k;
      // The hem has to reach past the foot in front: half the step and half a foot from the middle, no more.
      const deep = clamp((spread * 0.5 + b.foot * 0.45) / (b.belly[1] * 1.65), 1, 1.7);
      const fr = along(down, left, hip);
      robe = { ...fr, z: mul(fr.z, deep) };
    } else if (!lies) {
      // Sitting, perched or in the air: the skirt goes from the hips over the knees towards the feet, no further than
      // they are (it would stand out level from the lap like a pipe, or go through the floor).
      const foot = mid(ankles[0], ankles[1], 0.5);
      const knee = mid(knees[0], knees[1], 0.5);
      const toward = mid(knee, foot, 0.55);
      const down = minus(hip, toward);
      const far = Math.hypot(...minus(hip, foot));
      const fr = along(down, left, hip);
      const shorten = clamp(far / (b.hip * 0.95 * k), 0.35, 1);
      robe = { ...fr, y: mul(fr.y, shorten) };
    }
    // Frames that sway are made once for each frame and each amount of sway, not for every solid.
    const made = new Map<number, Frame>();
    for (const i of who.bits) {
      if (i.stands && (lies || pose.spread > 0.9)) continue;
      if (i.small && far) continue;
      if (lies && i.on === "lap") continue;
      const hems = i.on === "lap" && (i.part === "skirt" || i.part === "slit" || i.part === "hem" || i.part === "trim" || i.part === "overskirt" || i.part === "apronskirt");
      const base = hems ? robe : frames[i.on];
      if (!i.sways) {
        this.bit(i, base);
        continue;
      }
      const key = i.sways * 8 + (hems ? 3 : i.on === "head" ? 0 : i.on === "back" ? 1 : 2);
      let fr = made.get(key);
      if (!fr) made.set(key, (fr = swayed(base, i.sways)));
      this.bit(i, fr);
    }
    if (!far) {
      const [hw, hh, hd] = b.head;
      const at = ([a, e, ff]: V): V => [0, 1, 2].map((i) => head[i] + (x[i] * a + y[i] * e + z[i] * ff) * k) as V;
      const wink = pose.shut > 0.5 || (how.t * 0.31 + dice(who.seed)) % 1 > 0.965;
      const e = who.eyes;
      const g = e.r * hw * k;
      const [ex, ey] = e.shape;
      for (const i of [-1, 1]) {
        const o = at([i * e.at[0] * hw, e.at[1] * hh, e.at[2] * hd]);
        this.set("eye", mul(x, g * ex), mul(y, g * ey), mul(z, g * 0.6), o, e.col);
        const o2 = at([i * e.at[0] * hw * 1.06, e.at[1] * hh, e.at[2] * hd + e.r * hw * 0.38]);
        this.set("iris", mul(x, g * 0.6), mul(y, g * 0.6 * Math.min(1, ey * 1.15)), mul(z, g * 0.3), o2, e.iris);
        // The lid comes down over the top of the eye, in a line darker than the skin; elves' eyes tilt up outward.
        const [ls, lc] = wink ? [1, 0] : [-0.45, 0.89];
        const tilt = e.tilt * i;
        const [ts, tc] = [Math.sin(tilt), Math.cos(tilt)];
        const lx: V = [0, 1, 2].map((nn) => x[nn] * tc + y[nn] * ts) as V;
        const yy: V = [0, 1, 2].map((nn) => y[nn] * tc - x[nn] * ts) as V;
        const ly: V = [0, 1, 2].map((nn) => yy[nn] * lc + z[nn] * ls) as V;
        const lz: V = [0, 1, 2].map((nn) => z[nn] * lc - yy[nn] * ls) as V;
        this.set("lid", mul(lx, g * ex * 1.06), mul(ly, g * ey * 1.06), mul(lz, g * 0.66), o, e.lid);
      }
      const m = who.mouth;
      const wide = how.talks ? 0.75 + Math.abs(Math.sin(how.t * 9)) * 1.1 : 1;
      const mw = hw * 0.22 * k;
      this.set("lips", mul(x, m.w * mw), mul(y, wide * mw * 0.8), mul(z, mw * 0.6), at([0, m.at[1] * hh, m.at[2] * hd]), m.col);
    }
    if (who.wings) this.wings(who, pose, back, k);
    if (who.glow && this.night > 0.05) {
      const g = who.glow * this.night * k * 0.2;
      this.set("glow", [g, 0, 0], [0, g, 0], [0, 0, g], mid(hip, chest, 0.6), GLOW);
    }
    const prop = how.prop ? ((PROP_LIKE[how.prop] ?? how.prop) as Prop) : null;
    if (prop && this.make[prop]) this.hold(prop, who, pose, how, hands, back, { s, c, k, left, head });
    if (!up && !lies) {
      const w = Math.max(b.wide, b.belly[0]) * 1.4 * k;
      this.set("blot", mul(left, w), [0, k, 0], [s * w, 0, c * w], [how.at.x, how.at.y, how.at.z], WHITE);
    }
  }
  /** Two pairs of wings at the shoulder blades, spread by the pose and beating. */
  private wings(who: Look, pose: Pose, back: Frame, k: number) {
    const w = who.wings!;
    const b = who.build;
    const name = `wing ${w.kind}`;
    const long = w.long * b.spine * 2.2;
    const root: V = [0, b.spine * 0.82, -b.belly[1] * 0.9];
    const o = [0, 1, 2].map((i) => back.o[i] + back.x[i] * root[0] + back.y[i] * root[1] + back.z[i] * root[2]) as V;
    const X = unit(back.x);
    const Y = unit(back.y);
    const Z = unit(back.z);
    const pairs = w.kind === "dragonfly" ? [0, 1] : [0, 1];
    for (const pair of pairs) {
      for (const side of [-1, 1]) {
        // Folded: down along the back; spread: out to the side and up, then the beat rocks it.
        const out = mix(0.25, 1.35, pose.spread) + pose.beat * 0.55 * pose.spread - pair * 0.35;
        const backward = mix(0.25, 0.08, pose.spread) + pair * 0.32;
        const sz = pair ? 0.72 : 1;
        // direction of the wing in the frame: out (left/right), up, back
        const dir = unit(
          [0, 1, 2].map(
            (i) => X[i] * side * Math.sin(out) + Y[i] * Math.cos(out) * (pair ? -0.4 : 1) - Z[i] * backward,
          ) as V,
        );
        // the flat of the wing faces back-ish
        const flat = unit(cross(dir, Z));
        const n = unit(cross(flat, dir));
        const L = long * sz * k;
        this.set(name, mul(flat, L), mul(dir, L), mul(n, L), o, w.col);
      }
    }
  }
  private hold(
    prop: Prop,
    who: Look,
    pose: Pose,
    how: Doing,
    hands: { at: V; f: Frame }[],
    back: Frame,
    { s, c, k, left, head }: { s: number; c: number; k: number; left: V; head: V },
  ) {
    const b = who.build;
    // Things are made for the hands that hold them, but a load stays about as big.
    const g = k * mix(1, b.thick[4] / 0.052, 0.7);
    const load = LOADS[prop];
    if (load) {
      const hand = mid(hands[0].at, hands[1].at, 0.5);
      const f = mix(k, g, 0.6);
      const at: V =
        load === "head"
          ? [head[0], head[1] + b.head[1] * k * 1.05, head[2]]
          : load === "push"
            ? [hand[0], how.at.y, hand[2]]
            : load === "back"
              ? [0, 1, 2].map((i) => back.o[i] + back.y[i] * b.spine * 0.6 - back.z[i] * (b.belly[1] + 0.06)) as V
              : load === "arms" || load === "end"
                ? hand
                : // on the shoulder, and a little behind it, so that it doesn't hide the face
                  [hands[1].at[0] - Math.sin(how.face) * b.belly[1] * k, hands[1].at[1] + b.thick[0] * k, hands[1].at[2] - Math.cos(how.face) * b.belly[1] * k];
      this.set(prop, mul(left, f), [0, f, 0], [s * f, 0, c * f], at, WHITE);
      return;
    }
    if (TWO_HANDED.has(prop) && prop === "book") {
      const at = mid(hands[0].at, hands[1].at, 0.5);
      this.set(prop, mul(left, g), [0, g, 0], [s * g, 0, c * g], at, WHITE);
      return;
    }
    const a = pose.tool[1];
    const [as, ac] = [Math.sin(a), Math.cos(a)];
    const yy: V = [s * ac, as, c * ac];
    const zz: V = [s * as, -ac, c * as];
    // Upright things (a pole, a broom, a staff) stand along the arm's tool direction.
    this.set(prop, mul(left, g), mul(yy, g), mul(zz, g), hands[1].at, WHITE);
  }
  end() {
    for (const m of this.parts.values()) {
      m.visible = m.count > 0;
      if (!m.visible) continue;
      for (const a of [m.instanceMatrix, m.instanceColor!]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, m.count * a.itemSize);
        a.needsUpdate = true;
      }
      m.boundingSphere = null;
    }
  }
  /** For checks: how many are drawn, how many with a face, where their arms and legs are, and the calls. */
  drawn() {
    const limb = this.part("limb");
    const a = limb.instanceMatrix.array;
    const of = (n: string) => this.parts.get(n)?.count ?? 0;
    return {
      many: this.many,
      who: this.seeds.slice(0, this.many),
      faces: Math.min(of("eye") / 2, of("mouth")),
      joints: Array.from({ length: this.many }, (_, n) =>
        Array.from({ length: 8 }, (_, i) => [4, 5, 6, 12, 13, 14].map((o) => a[(n * 8 + i) * 16 + o])).flat(),
      ),
      calls: [...this.parts.values()].filter((m) => m.count).length,
      wings: ["dragonfly", "moth", "leaf", "glass"].reduce((n, w) => n + of(`wing ${w}`), 0),
    };
  }
  destroy() {
    for (const m of this.parts.values()) {
      m.geometry.dispose();
      m.dispose();
    }
    for (const m of this.own) m.dispose();
    this.group.removeFromParent();
  }
}
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const minus = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mid = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const unit = (a: V): V => mul(a, 1 / (Math.hypot(...a) || 1));
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

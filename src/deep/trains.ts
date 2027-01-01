/**
 * What turns, and what turns it. Every shaft of the city stands in a list: where it lies, what sits on it, what
 * holds it, and which other shaft drives it, all the way back to a wheel that lava pushes. How fast and which way
 * a shaft goes is never written down: it is worked out from what drives it, so a gear can't turn against its neighbour.
 * The drawing and the tests read the same list.
 */
import * as THREE from "three";
import { mix, type P3 } from "./base";
import { Kit, type V3 } from "./kit";
import { shade } from "./rock";

export interface Wheel {
  kind: /** teeth on its rim */
    | "gear"
    /** a cone of teeth, which takes a corner */
    | "bevel"
    /** for a chain */
    | "chain"
    /** what lava pushes */
    | "paddles"
    /** the great wheels under the fall have a drawing of their own */
    | "buckets"
    /** no teeth: a heavy rim, or a disc with a pin */
    | "rim"
    | "crank";
  /** where on its shaft */
  on: number;
  /** to the middle of its teeth, where it meets the next one */
  r: number;
  teeth?: number;
  col?: string;
  spokes?: number;
  thick?: number;
  /** how far round its first tooth is; the list sees to it that teeth go between teeth */
  start?: number;
  /** a cone: to which side it gets smaller */
  tip?: number;
}
export type Link =
  /** lava pushes it: which run, and where */
  | { how: "lava"; run: string; touch: P3; push: P3; pace: number }
  /** teeth in teeth, or a chain: which shaft, which of its wheels, and which of our own */
  | { how: "teeth" | "chain"; by: string; its: number; mine: number }
  /** end to end, with a joint that lets it bend a little. `slips` where two drives may differ */
  | { how: "joint"; by: string; slips?: boolean }
  /** through a box that turns it round now and then */
  | { how: "box"; by: string; swing: (p: number) => number }
  /** the bellows blow on it */
  | { how: "air"; by: string }
  /** from the line under the street, which hangs on the Crown Wheel: where it comes out */
  | { how: "under"; out: P3; pace: number };
/** A bearing: where on the shaft, and the points its bracket stands on or is let into. */
export interface Held {
  on: number;
  to: P3[];
  /** how thick its bracket is */
  r?: number;
}
export interface Shaft {
  id: string;
  /** a point of it, and which way it lies */
  at: P3;
  axis: P3;
  /** its two ends, from that point */
  span: [number, number];
  thick: number;
  wheels: Wheel[];
  held: Held[];
  link: Link;
  /** how fast it turns at full power: against the clock, for whoever looks at the end its axis points to */
  rate: number;
  /** when it doesn't go round evenly */
  swing?: (p: number) => number;
  /** what else sits on it, drawn along z like the wheels */
  more?: (k: Kit) => void;
  stuff?: "metal" | "gold";
}
const TAU = Math.PI * 2;
const v3 = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);
const Z = new THREE.Vector3(0, 0, 1);
/** Turns what is drawn along z to lie along an axis. */
export const poseOf = (axis: P3) =>
  new THREE.Quaternion().setFromUnitVectors(Z, v3(axis).normalize());
/** The middle of a wheel. */
export const hubOf = (s: Pick<Shaft, "at" | "axis">, on: number): P3 =>
  s.at.map((v, i) => v + s.axis[i] * on) as P3;
export const angleOf = (s: Shaft, p: number) =>
  s.swing ? s.swing(p) : p * s.rate;
/** How far round a point of a wheel is. */
const roundOf = (
  s: Pick<Shaft, "at" | "axis">,
  on: number,
  q: THREE.Vector3,
) => {
  const d = q
    .clone()
    .sub(v3(hubOf(s, on)))
    .applyQuaternion(poseOf(s.axis).invert());
  return Math.atan2(d.y, d.x);
};
type Lies = Pick<Shaft, "at" | "axis"> & { wheels: readonly Wheel[] };
/** Where two wheels come nearest: the point between them, how far their rims are apart, and which way each goes there. */
export const meeting = (a: Lies, i: number, b: Lies, j: number) => {
  const [A, B] = [a.wheels[i], b.wheels[j]];
  const [ca, cb] = [v3(hubOf(a, A.on)), v3(hubOf(b, B.on))];
  const [na, nb] = [v3(a.axis), v3(b.axis)];
  const pose = poseOf(a.axis);
  const near = (t: number) => {
    const p = new THREE.Vector3(Math.cos(t), Math.sin(t), 0)
      .multiplyScalar(A.r)
      .applyQuaternion(pose)
      .add(ca);
    const d = p.clone().sub(cb);
    const q = d.addScaledVector(nb, -d.dot(nb)).normalize().multiplyScalar(B.r);
    q.add(cb);
    return { p, q, off: p.distanceTo(q) };
  };
  let best = { t: 0, off: Infinity };
  for (let n = 0; n < 72; n++) {
    const t = (n / 72) * TAU;
    const { off } = near(t);
    if (off < best.off) best = { t, off };
  }
  for (let step = TAU / 72; step > 1e-5; step /= 2)
    for (const t of [best.t - step, best.t + step]) {
      const { off } = near(t);
      if (off < best.off) best = { t, off };
    }
  const { p, q, off } = near(best.t);
  const at = p.clone().lerp(q, 0.5);
  return {
    ...{ at, off },
    a: na.clone().cross(p.sub(ca)),
    b: nb.clone().cross(q.sub(cb)),
  };
};
export type Plan = Omit<Shaft, "rate" | "thick" | "held"> &
  Partial<Pick<Shaft, "thick" | "held">>;
/** How big a tooth is: the same on wheels that meet. */
export const teethOf = (w: Wheel) =>
  w.teeth ?? Math.max(6, Math.round(w.r * 7));
/** Puts a shaft on the list. What drives it must be there already. */
export function shaft(all: readonly Shaft[], plan: Plan): Shaft {
  const s: Shaft = {
    ...{ thick: 0.17, held: [], rate: 0 },
    ...plan,
    wheels: plan.wheels.map((w) => ({ ...w })),
  };
  const { link } = s;
  if (link.how === "lava") {
    const arm = v3(link.touch).sub(v3(s.at));
    const turn = arm.cross(v3(link.push)).dot(v3(s.axis));
    s.rate = Math.sign(turn) * link.pace;
    return s;
  }
  if (link.how === "under") {
    s.rate = link.pace;
    return s;
  }
  const by = all.find((x) => x.id === link.by);
  if (!by) throw new Error(`${s.id} hangs on nothing: ${link.by}`);
  if (link.how === "joint" || link.how === "air") s.rate = by.rate;
  else if (link.how === "box") s.swing = link.swing;
  else {
    const [mine, its] = [s.wheels[link.mine], by.wheels[link.its]];
    let by1 = 1;
    if (link.how === "chain")
      by1 = (Math.sign(v3(s.axis).dot(v3(by.axis))) * its.r) / mine.r;
    else {
      const m = meeting(by, link.its, s, link.mine);
      const same = Math.sign(m.a.dot(m.b));
      by1 = (same * its.r) / mine.r;
      // A tooth of the one goes where the other has a gap.
      const [ta, tb] = [teethOf(its), teethOf(mine)];
      const u = ((roundOf(by, its.on, m.at) - (its.start ?? 0)) * ta) / TAU;
      mine.start = roundOf(s, mine.on, m.at) - (-same * (-u + 0.5) * TAU) / tb;
      for (const [w, o, other] of [
        [its, by, s],
        [mine, s, by],
      ] as const)
        if (w.kind === "bevel")
          w.tip = Math.sign(
            v3(other.at)
              .sub(v3(hubOf(o, w.on)))
              .dot(v3(o.axis)) || 1,
          );
    }
    s.rate = by.rate * by1;
    if (by.swing) {
      const was = by.swing;
      s.swing = (p) => was(p) * by1;
    }
  }
  return s;
}
/** Shafts one after the other, each on the list for those that come later. */
export const line = (...plans: Plan[]): Shaft[] => {
  const all: Shaft[] = [];
  for (const p of plans) all.push(shaft(all, p));
  return all;
};

// ── how they look ────────────────────────────────────────────────────
const IRON = "#6a5d5a";
const RUST = "#8a5236";
const BRASS = "#e0a24e";
/** A wheel along z, its middle at 0. */
export function drawWheel(k: Kit, w: Wheel, stuff: "metal" | "gold" = "metal") {
  const n = teethOf(w);
  const col = w.col ?? BRASS;
  const { r } = w;
  const t = w.thick ?? 0.16;
  const start = w.start ?? 0;
  const at = (q: number, a: number, z = 0): V3 => [
    Math.cos(a) * q,
    Math.sin(a) * q,
    z,
  ];
  const spokes = (to: number, many: number, wide: number) => {
    for (let i = 0; i < many; i++) {
      const a = start + (i / many) * TAU;
      k.beam(stuff, at(0, a), at(to, a), wide, col, 4);
    }
  };
  if (w.kind === "bevel") {
    const tip = w.tip ?? 1;
    const d = Math.min(0.5, r * 0.42);
    k.tube(stuff, [[0, 0, 0], [0, 0, tip * d]], [r * 0.93, r * 0.6], col, 14); // prettier-ignore
    k.tube(stuff, [[0, 0, -tip * 0.16], [0, 0, 0]], r * 0.93, shade(col, 0.8), 14); // prettier-ignore
    for (let i = 0; i < n; i++) {
      const a = start + (i / n) * TAU;
      const q = at(r * 1.04, a, 0);
      k.beam(stuff, q, at(r * 0.7, a, tip * d), 0.055 + r * 0.03, shade(col, 1.15), 4); // prettier-ignore
    }
    return;
  }
  if (w.kind === "paddles") {
    const wide = 0.5;
    const many = w.teeth ?? 10;
    for (const z of [-wide, wide]) {
      k.hoop(stuff, 0, 0, z, r * 0.72, 0.09, RUST, true, 20);
      for (let i = 0; i < many / 2; i++) {
        const a = (i / (many / 2)) * TAU;
        k.beam(stuff, at(0, a, z), at(r * 0.72, a, z), 0.08, IRON, 4);
      }
    }
    for (let i = 0; i < many; i++) {
      const a = (i / many) * TAU;
      const [p, q] = [r * 0.6, r];
      const e = 0.05 / r;
      // Each blade is a plate, thick enough to be seen from its edge.
      for (const [x, y, back] of [
        [a - e, a - e, true],
        [a + e, a + e, false],
      ] as const) {
        const four: [V3, V3, V3, V3] = [
          at(p, x, -wide),
          at(q, y, -wide),
          at(q, y, wide),
          at(p, x, wide),
        ];
        k.quad(stuff, back ? four : (four.reverse() as typeof four), "#7d6258");
      }
      k.beam(stuff, at(q, a, -wide), at(q, a, wide), 0.07, "#b0643a", 4);
    }
    return;
  }
  if (w.kind === "crank") {
    k.tube(stuff, [[0, 0, -t], [0, 0, t]], r * 0.55, IRON, 12); // prettier-ignore
    k.beam(stuff, at(0, start), at(r, start), 0.19, RUST, 5);
    k.beam(stuff, at(r, start, -0.1), at(r, start, 0.45), 0.13, BRASS, 6);
    return;
  }
  if (w.kind === "buckets") return;
  const d = w.kind === "rim" ? 0 : ((TAU * r) / n) * 0.44;
  const sides = Math.max(12, Math.round(r * 9));
  k.hoop(
    stuff,
    0,
    0,
    0,
    Math.max(0.1, r - d / 2 - t * 0.8),
    t,
    col,
    true,
    sides,
  );
  if (w.kind !== "rim")
    for (let i = 0; i < n; i++) {
      const a = start + (i / n) * TAU;
      k.beam(stuff, at(r - d / 2 - t, a), at(r + d / 2, a), Math.min(t, ((TAU * r) / n) * 0.27), shade(col, 1.12), 4); // prettier-ignore
    }
  if (r > 0.45 && w.spokes !== 0) {
    k.hoop(stuff, 0, 0, 0, r * 0.2 + 0.05, t, shade(col, 0.85), true, 10);
    spokes(r - d / 2 - t, w.spokes ?? (r > 3 ? 8 : 5), t * 0.62);
  }
}
/** The shaft and all that sits on it, along z. */
export function drawShaft(k: Kit, s: Shaft) {
  const stuff = s.stuff ?? "metal";
  const [a, b] = s.span;
  if (b > a) k.tube(stuff, [[0, 0, a], [0, 0, b]], s.thick, "#a8866a", 8); // prettier-ignore
  for (const w of s.wheels) {
    k.at(0, 0, w.on, 0, () => drawWheel(k, w, stuff));
  }
  s.more?.(k);
}
/** The same, lying where it lies: for what is drawn once and stands still. */
export function posed(k: Kit, at: P3, axis: P3, draw: (k: Kit) => void) {
  const q = new Kit();
  draw(q);
  const pose = poseOf(axis);
  const v = new THREE.Vector3();
  const nought = k.to([0, 0, 0]);
  for (const [stuff, { pos, nor, col, win }] of q.parts) {
    const p = k.part(stuff);
    for (let i = 0; i < pos.length; i += 3) {
      v.set(pos[i], pos[i + 1], pos[i + 2]).applyQuaternion(pose);
      p.pos.push(...k.to([v.x + at[0], v.y + at[1], v.z + at[2]]));
      v.set(nor[i], nor[i + 1], nor[i + 2]).applyQuaternion(pose);
      p.nor.push(...k.to([v.x, v.y, v.z]).map((x, n) => x - nought[n]));
    }
    for (const c of col) p.col.push(c);
    for (const w of win) p.win.push(w);
  }
}
/** What holds a shaft: a block about it, and beams from there to where it is made fast. */
export function drawHolds(k: Kit, s: Shaft, col = IRON) {
  for (const h of s.held) {
    const c = hubOf(s, h.on);
    const r = s.thick + 0.17;
    posed(k, c, s.axis, (q) => {
      q.tube("metal", [[0, 0, -0.17], [0, 0, 0.17]], r, RUST, 8); // prettier-ignore
    });
    const wide = h.r ?? 0.15;
    for (const f of h.to) {
      k.beam("metal", c, f, wide, col, 5);
      // A plate where it is bolted down.
      const l = Math.hypot(...f.map((v, i) => v - c[i])) || 1;
      const n = f.map((v, i) => (v - c[i]) / l) as V3;
      const e = (d: number) => f.map((v, i) => v + n[i] * d) as V3;
      k.beam("metal", e(-0.12), e(0.1), wide * 2.1, RUST, 6);
    }
  }
}
/** A chain round two wheels that lie in one plane: what it is made of is seen, that it runs is seen at the wheels. */
export function drawChain(k: Kit, a: Shaft, i: number, b: Shaft, j: number) {
  const [A, B] = [a.wheels[i], b.wheels[j]];
  chainAt(k, hubOf(a, A.on), A.r, hubOf(b, B.on), B.r, a.axis);
}
export function chainAt(
  k: Kit,
  p: P3,
  r0: number,
  q: P3,
  r1: number,
  axis: P3,
) {
  const [P, Q, n] = [v3(p), v3(q), v3(axis)];
  const way = Q.clone().sub(P);
  way.addScaledVector(n, -way.dot(n)).normalize();
  const side = n.clone().cross(way);
  const long = P.distanceTo(Q);
  const many = Math.max(4, Math.round(long / 0.5));
  for (const e of [-1, 1]) {
    const [x, y] = [
      P.clone().addScaledVector(side, e * r0),
      Q.clone().addScaledVector(side, e * r1),
    ];
    for (let s = 0; s < many; s++) {
      const [f, g] = [
        x.clone().lerp(y, s / many),
        x.clone().lerp(y, (s + 1) / many),
      ];
      k.beam(
        "metal",
        f.toArray() as V3,
        g.toArray() as V3,
        s % 2 ? 0.085 : 0.05,
        "#8a7a78",
        4,
      );
    }
  }
  for (const [c, r, e] of [
    [P, r0, -1],
    [Q, r1, 1],
  ] as const) {
    const arc = (t: number) => {
      const u = mix(-Math.PI / 2, Math.PI / 2, t);
      return c
        .clone()
        .addScaledVector(side, Math.sin(u) * r)
        .addScaledVector(way, Math.cos(u) * r * e)
        .toArray() as V3;
    };
    const m = Math.max(3, Math.round(r * 5));
    for (let s = 0; s < m; s++)
      k.beam(
        "metal",
        arc(s / m),
        arc((s + 1) / m),
        s % 2 ? 0.085 : 0.05,
        "#8a7a78",
        4,
      );
  }
}

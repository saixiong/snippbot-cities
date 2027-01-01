/**
 * The flying boats of the Perch. Each comes in from another city over the plain, stands still in the air over its deck,
 * comes straight down, waits while it is unloaded, goes straight up and leaves the way it came. One engine in the hull
 * (a heat crystal under a copper boiler) turns one shaft across each pair of wings; at each tip a bevel turns it up into
 * a rotor, so the rotors of the left wing turn against those of the right, as two mirrored bevels must. The rotors are
 * upright to hover and lean forward to fly. Where it is and how its rotors stand and turn are one number: the time.
 */
import * as THREE from "three";
import { clamp, mix, type P3 } from "./base";
import type { Kit, V3 } from "./kit";
import { SPOT } from "./land";
import { COLD, COPPER, IRON, LARCH, PATINA, shade } from "./rock";
import { DECKS } from "./upper";
import type { Make } from "./works";

/** The two pairs of wings: how far forward, how far out the tip is, and how far the rotor reaches. */
export const WINGS = [
  { z: 0.95, tip: 2.05, r: 0.72 },
  { z: -0.95, tip: 2.3, r: 0.78 },
] as const;
/** How high the hull stands on its skids. */
const SKID = 0.42;
/** One round: on the deck, up, away, gone, back, down. In seconds. */
export const ROUND = 260;
const STAGES = { stand: 70, rise: 12, lean: 14, away: 50, gone: 34, back: 54, stop: 14, sink: 12 } as const;

/** The middle of a deck, in the world, and the way out from the tower over it. */
export const deckAt = (i: number): { p: P3; out: number } => {
  const s = SPOT.landing;
  const d = DECKS[i];
  const [lx, lz] = [Math.sin(d.turn) * d.out, Math.cos(d.turn) * d.out];
  const [c, n] = [Math.cos(s.face), Math.sin(s.face)];
  return { p: [s.x + lx * c + lz * n, s.y + d.y, s.z - lx * n + lz * c], out: d.turn + s.face };
};

const hull = (k: Kit) => {
  // A boat of larch on a copper keel, with a cabin of glass in front, on two skids.
  k.tube("plain", [[0, SKID + 0.55, -1.55], [0, SKID + 0.62, -0.9], [0, SKID + 0.66, 0.2], [0, SKID + 0.6, 1.25], [0, SKID + 0.52, 1.8], [0, SKID + 0.5, 2.0]], [0.06, 0.4, 0.5, 0.44, 0.24, 0.04], [LARCH, shade(LARCH, 1.1), LARCH, shade(LARCH, 1.15), LARCH, LARCH], 9);
  k.beam("gold", [0, SKID + 0.12, -1.3], [0, SKID + 0.2, 1.85], 0.07, COPPER, 5);
  k.ball("glass", 0, SKID + 0.95, 0.95, 0.42, "#bfe6f2", 12, 0.8);
  for (const s of [-1, 1]) {
    k.beam("metal", [s * 0.42, 0.04, -1], [s * 0.42, 0.04, 1.3], 0.05, IRON, 4);
    for (const z of [-0.7, 0.9]) k.beam("metal", [s * 0.42, 0.04, z], [s * 0.2, SKID + 0.3, z], 0.04, IRON, 4);
  }
  // The engine: a crystal under a boiler, and the bevel box where both shafts come out.
  k.drum("gold", 0, SKID + 0.95, -0.35, 0.3, 0.5, 10, COPPER);
  k.lathe("gold", 0, SKID + 1.45, -0.35, [[0.3, 0], [0.12, 0.2], [0.07, 0.42], [0, 0.44]], 8, PATINA);
  k.ball("glow", 0, SKID + 0.88, -0.35, 0.13, COLD, 8);
  for (const w of WINGS) {
    k.box("metal", 0, SKID + 0.56, w.z - 0.14, 0.34, 0.24, 0.28, IRON);
    for (const s of [-1, 1]) {
      // The wing: cloth on three ribs, its spar over the shaft.
      const tip = s * w.tip;
      k.quad("plain", [[s * 0.4, SKID + 0.7, w.z + 0.3], [tip, SKID + 0.66, w.z + 0.2], [tip, SKID + 0.66, w.z - 0.26], [s * 0.4, SKID + 0.7, w.z - 0.34]], "#d8c8a4");
      k.quad("plain", [[s * 0.4, SKID + 0.69, w.z - 0.34], [tip, SKID + 0.65, w.z - 0.26], [tip, SKID + 0.65, w.z + 0.2], [s * 0.4, SKID + 0.69, w.z + 0.3]], "#b8a888");
      for (const f of [0.35, 0.68]) k.beam("plain", [s * mix(0.4, w.tip, f), SKID + 0.68, w.z + 0.28], [s * mix(0.4, w.tip, f), SKID + 0.67, w.z - 0.3], 0.025, LARCH, 3);
      k.beam("gold", [s * 0.18, SKID + 0.68, w.z], [tip, SKID + 0.68, w.z], 0.035, COPPER, 5);
      // The bevel box at the tip, which the rotor's mast leans in.
      k.drum("metal", tip, SKID + 0.5, w.z, 0.14, 0.36, 8, IRON);
    }
  }
};
/**
 * The mast, the hub and three blades: drawn upright, its axis along y. Each blade leads with its high edge, so it pushes the
 * air down; a rotor that turns the other way (`side` -1, the left wing) has its blades mirrored, as its bevel is.
 */
const rotor = (r: number, side: number) => (k: Kit) => {
  type Q = [V3, V3, V3, V3];
  const M = (p: Q): Q => (side > 0 ? p : (p.map(([x, y, z]): V3 => [-x, y, z]).reverse() as Q));
  k.drum("gold", 0, 0, 0, 0.06, 0.16, 6, COPPER);
  k.ball("gold", 0, 0.18, 0, 0.08, PATINA, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    // Each blade a little turned, so the wind goes down through it.
    k.quad("plain", M([[s * 0.06 - c * 0.05, 0.16, c * 0.06 + s * 0.05], [s * r - c * 0.08, 0.15, c * r + s * 0.08], [s * r + c * 0.04, 0.18, c * r - s * 0.04], [s * 0.06 + c * 0.04, 0.18, c * 0.06 - s * 0.04]]), i ? "#e8dcc0" : "#b8503a");
    k.quad("plain", M([[s * 0.06 + c * 0.04, 0.175, c * 0.06 - s * 0.04], [s * r + c * 0.04, 0.175, c * r - s * 0.04], [s * r - c * 0.08, 0.145, c * r + s * 0.08], [s * 0.06 - c * 0.05, 0.155, c * 0.06 + s * 0.05]]), "#a89878");
  }
};

/** Where a boat is in its round, what it is doing, and how its rotors stand: 0 upright, 1 forward. */
export interface Pose {
  p: P3;
  yaw: number;
  /** how far the rotors lean forward */
  lean: number;
  /** how fast the rotors turn, 0 to 1 */
  spin: number;
  seen: boolean;
  stage: keyof typeof STAGES;
}
const smooth = (x: number) => {
  const g = clamp(x);
  return g * g * (3 - 2 * g);
};
/** From one way to another by the shorter side. */
const turnTo = (a: number, b: number, f: number) => a + (((((b - a) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * f;
const OVER = 14;
/** A boat's way out and back, fixed for each deck: away over the plain, each deck to its own side. */
const flight = (i: number, back: boolean) => {
  const { p, out } = deckAt(i);
  const side = (i - 1) * 70 + (back ? 30 : -30);
  const up: P3 = [p[0], p[1] + OVER, p[2]];
  const pts = [
    up,
    [p[0] + Math.sin(out) * 16, p[1] + OVER + 6, p[2] + Math.cos(out) * 16],
    [p[0] * 0.5 + side * 0.4, p[1] + 34, p[2] + 110],
    [side, p[1] + 70, p[2] + 300],
    [side * 1.6, p[1] + 95, p[2] + 560],
  ].map((q) => new THREE.Vector3(...(q as V3)));
  return new THREE.CatmullRomCurve3(back ? pts.reverse() : pts, false, "centripetal");
};
const FLIGHTS = DECKS.map((_, i) => ({ out: flight(i, false), back: flight(i, true) }));

export function pose(i: number, t: number): Pose {
  const { p, out } = deckAt(i);
  let u = (((t + i * (ROUND / 3) + 40) % ROUND) + ROUND) % ROUND;
  const here = (stage: Pose["stage"]) => {
    const n = STAGES[stage];
    const f = u / n;
    u -= n;
    return f;
  };
  // Nose out from the tower on the deck.
  const still = out;
  let f = here("stand");
  if (f < 1) return { p, yaw: still, lean: 0, spin: smooth((f - 0.88) / 0.12), seen: true, stage: "stand" };
  f = here("rise");
  if (f < 1) return { p: [p[0], p[1] + OVER * smooth(f), p[2]], yaw: still, lean: 0, spin: 1, seen: true, stage: "rise" };
  const along = (curve: THREE.CatmullRomCurve3, s: number): { q: P3; yaw: number } => {
    const q = curve.getPointAt(s);
    const d = curve.getTangentAt(Math.min(0.999, Math.max(0.001, s)));
    return { q: [q.x, q.y, q.z], yaw: Math.atan2(d.x, d.z) };
  };
  const { out: o, back: b } = FLIGHTS[i];
  f = here("lean");
  if (f < 1) {
    // It leans its rotors and begins to move, turning from the deck's way to its own.
    // From the deck's way to the way it will fly, by the shorter side as it is at the start: no snap half way.
    const { q } = along(o, 0.06 * f * f);
    const to = along(o, 0.06).yaw;
    return { p: q, yaw: turnTo(still, to, smooth(f)), lean: smooth(f), spin: 1, seen: true, stage: "lean" };
  }
  f = here("away");
  if (f < 1) {
    const { q, yaw } = along(o, 0.06 + 0.94 * (0.45 * f + 0.55 * f * f));
    return { p: q, yaw, lean: 1, spin: 1, seen: f < 0.97, stage: "away" };
  }
  f = here("gone");
  if (f < 1) return { p: [p[0], p[1] - 999, p[2]], yaw: 0, lean: 1, spin: 0, seen: false, stage: "gone" };
  f = here("back");
  if (f < 1) {
    const g = 1 - f;
    const { q, yaw } = along(b, 0.94 * (1 - (0.45 * g + 0.55 * g * g)));
    return { p: q, yaw, lean: 1, spin: 1, seen: f > 0.03, stage: "back" };
  }
  f = here("stop");
  if (f < 1) {
    const { q } = along(b, 0.94 + 0.06 * (1 - (1 - f) * (1 - f)));
    const from = along(b, 0.94).yaw;
    return { p: q, yaw: turnTo(from, still, smooth(f)), lean: 1 - smooth(f), spin: 1, seen: true, stage: "stop" };
  }
  f = here("sink");
  return { p: [p[0], p[1] + OVER * (1 - smooth(f)), p[2]], yaw: still, lean: 0, spin: 1 - smooth((f - 0.8) / 0.2) * 0.7, seen: true, stage: "sink" };
}

export class Flyers {
  group = new THREE.Group();
  private boats: { body: THREE.Group; rotors: { lean: THREE.Object3D; spin: THREE.Object3D; s: number }[]; turned: number }[] = [];
  t = 0;
  constructor(make: Make) {
    DECKS.forEach(() => {
      const body = new THREE.Group();
      body.add(make(hull));
      const rotors: { lean: THREE.Object3D; spin: THREE.Object3D; s: number }[] = [];
      for (const w of WINGS)
        for (const s of [-1, 1]) {
          const lean = new THREE.Group();
          lean.position.set(s * w.tip, SKID + 0.86, w.z);
          const spin = make(rotor(w.r, s));
          lean.add(spin);
          body.add(lean);
          rotors.push({ lean, spin, s });
        }
      this.group.add(body);
      this.boats.push({ body, rotors, turned: 0 });
    });
    this.move(0);
  }
  /** Most turns a second, at full speed. */
  static SPEED = 7;
  move(dt: number) {
    this.t += dt;
    this.boats.forEach((b, i) => {
      const q = pose(i, this.t);
      b.body.visible = q.seen;
      b.body.position.set(...q.p);
      b.body.rotation.y = q.yaw;
      b.turned += dt * q.spin * Flyers.SPEED * Math.PI * 2;
      for (const r of b.rotors) {
        // Leaning forward is the top of the mast going toward the nose.
        r.lean.rotation.x = q.lean * (Math.PI / 2) * 0.92;
        // The left and the right bevel are mirrored: they turn the two rotors against each other.
        r.spin.rotation.y = b.turned * r.s;
      }
    });
  }
}

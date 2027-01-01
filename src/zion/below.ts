/**
 * The lead's own lane (lane.ts): what the text names that is neither home nor bridge.
 * - Section 12, "keep the answer out of the build and leave the evidence in": the Long Line let down from the lowest
 *   ledge (beside the Museum of Knots, homes.ts), steps carved in a tower below the lowest tide too large for people
 *   (seen at the Baring), and lights that move in formation under the fog.
 * - Section 7, "everything is mended in view": scaffolds that have stood long enough to have tenants.
 * - Section 2, The One That Fell: an empty place among the bridges, kept empty, ringed with white ribbons.
 * - Section 5, the Candling Tower: the glowing shadow of a yolk thrown on the cliff opposite.
 */
import * as THREE from "three";
import { cos, dice, mix, sin, TAU, type P3 } from "./base";
import { type Spark } from "./fog";
import { HOME } from "./homes";
import { Kit, type V3 } from "./kit";
import type { Drawn, Lane } from "./lane";
import { ROCKS } from "./plan";
import { BRIDGES, deck, STOP } from "./ropes";
import { edge, gap, home, MIDNIGHT, place, rock, type Body } from "./stone";

type Rock = (typeof ROCKS)[number];
const WOOD = ["#8a5a36", "#a06d42", "#74492e", "#6b4a2e"];

/**
 * A point on a tower's face at angle a (about body b's axis) and height y, `out` beyond it: walked out from the axis
 * until clear of every mass of the tower (one body's own outline can lie inside a wider mass at that height).
 */
const face = (b: Body, a: number, y: number, out: number): P3 => {
  const k = ROCKS.find((r) => r.bodies.includes(b));
  const at = (r: number) => place(b, [sin(a) * r, y, cos(a) * r]);
  let r = Math.max(0.5, rock(b, a, y) - 1);
  while (r < 200 && (k?.bodies ?? [b]).some((m) => gap(m, at(r)) < 0)) r += 0.5;
  return at(r + out);
};
/** The angle round a body towards a point. */
const towards = (b: Body, p: P3) => home(b, p).a;

/** The tower for the giant steps: a broad one whose rock goes deep, far from the middle, its steps facing the city. */
export const STEPS_ROCK: Rock | undefined = ROCKS.filter((k) => !k.why.startsWith("carries") && k.bodies[0].r > 12 && k.bodies[0].lo < -60 && k.top > 60)
  .sort((p, q) => Math.hypot(q.x, q.z) - Math.hypot(p.x, p.z))[Math.floor(ROCKS.length / 40)];

/** The One That Fell: the widest gap among the towers of the city's middle that bridges pass round, kept empty. */
export const FELL: { x: number; z: number; r: number; ring: Rock[] } | null = (() => {
  // the bodies over the fog's floor and the bridges' middles, taken once (28 Dec: worked out at every point of the grid
  // this took 0.8 s of the page's start)
  const standing = ROCKS.filter((k) => k.bodies.some((b) => b.top > -10));
  const mids = BRIDGES.map((b) => deck(b, 0.5));
  let best: { x: number; z: number; r: number; ring: Rock[] } | null = null;
  for (let x = -360; x <= 360; x += 12)
    for (let z = -300; z <= 300; z += 12) {
      // only gaps of 14 to 45 count, so start from 46 and leave out any mass that can't come nearer than that
      let r = 46;
      // a whole rock is left out when its reach can't come nearer than the best so far, then its masses one by one
      search: for (const k of standing) {
        const kx = k.x - x;
        const kz = k.z - z;
        const kr = r + k.reach;
        if (kx * kx + kz * kz >= kr * kr) continue;
        for (const b of k.bodies) {
          if (b.top <= -10) continue;
          const dx = b.x - x;
          const dz = b.z - z;
          const reach = r + b.r;
          if (dx * dx + dz * dz >= reach * reach) continue;
          r = Math.sqrt(dx * dx + dz * dz) - b.r;
          if (r < 14) break search;
        }
      }
      if (r < 14 || r > 45 || (best && r <= best.r)) continue;
      // among towers on every side, with bridges going by
      const ring = ROCKS.filter((k) => Math.hypot(k.x - x, k.z - z) < r + 40 && k.top > 60);
      const sides = new Set(ring.map((k) => Math.floor(((Math.atan2(k.z - z, k.x - x) + Math.PI) / TAU) * 6)));
      const by = mids.filter((m) => Math.hypot(m[0] - x, m[2] - z) < r + 30).length;
      if (sides.size < 5 || by < 3) continue;
      best = { x, z, r, ring };
    }
  return best;
})();

export function below(l: Lane): Drawn {
  const t0 = performance.now();
  const group = new THREE.Group();
  const k = new Kit();
  const glow = new Kit();

  // ── the Long Line, from the Museum of Knots' ledge down into the fog ─────────────────────────
  const museum = HOME["place:knots"];
  if (museum) {
    const [c, n] = [cos(museum.face), sin(museum.face)];
    // out past the door, at the ledge's rim
    const k0 = ROCKS.find((r) => r.id === museum.rock)!;
    const b = k0.bodies[museum.body ?? k0.crown];
    const a = towards(b, [museum.sill[0] + n * 6, museum.sill[1], museum.sill[2] + c * 6]);
    const rim = place(b, [sin(a) * (edge(b, a, b.top - 0.5) + 0.6), b.top, cos(a) * (edge(b, a, b.top - 0.5) + 0.6)]);
    // a winch on a frame, the rope down in a slow curve, a basket of the night's knots
    const wa: V3 = [rim[0], rim[1], rim[2]];
    for (const s of [-1, 1]) k.beam("plain", [wa[0] + s * 0.9, wa[1], wa[2]], [wa[0] + s * 0.5, wa[1] + 2.2, wa[2]], 0.09, WOOD[2], 4);
    k.beam("plain", [wa[0] - 0.6, wa[1] + 2, wa[2]], [wa[0] + 0.6, wa[1] + 2, wa[2]], 0.28, WOOD[0], 8);
    const pts: V3[] = Array.from({ length: 16 }, (_, i) => {
      const f = i / 15;
      return [wa[0] + sin(a) * (0.4 + f * 3) + sin(f * 9) * 0.3, wa[1] + 2 - f * 70, wa[2] + cos(a) * (0.4 + f * 3)];
    });
    k.tube("plain", pts, 0.06, "#c9a56a", 4);
    k.drum("plain", wa[0] + 1.4, wa[1], wa[2] + 0.8, 0.5, 0.55, 8, "#a87f4c");
    for (let i = 0; i < 6; i++) k.ball("plain", wa[0] + 1.4 + (dice(i) - 0.5) * 0.5, wa[1] + 0.6, wa[2] + 0.8 + (dice(i + 3) - 0.5) * 0.5, 0.14, "#d6b67f", 5);
  }

  // ── steps too large for people, below the lowest tide ───────────────────────────────────
  if (STEPS_ROCK) {
    const b = STEPS_ROCK.bodies[0];
    const a0 = Math.atan2(-b.x, -b.z);
    for (let i = 0; i < 14; i++) {
      const y = -2 - i * 2.6;
      if (y < b.lo + 2) break;
      const a = a0 + i * 0.09;
      const p = face(b, a, y, 1.8);
      // each tread wider than a house and higher than a person; worn at the nose
      k.at(p[0], y - 2.6, p[2], a, () => {
        k.box("plain", 0, 0, 0, 7, 2.6, 4.2, i % 3 ? "#7a3c28" : "#6e3422");
        k.box("plain", 0, 2.55, 1.9, 6.6, 0.12, 0.5, "#8a4a32");
      });
    }
  }

  // ── scaffolds that have stood long enough to have tenants ─────────────────────────────────
  const scaff = ROCKS.filter((r) => r.fam === "drum" && r.top > MIDNIGHT + 40 && !r.why.startsWith("carries")).filter((_, i) => i % 9 === 4).slice(0, 9);
  for (const [si, r] of scaff.entries()) {
    const b = r.bodies.reduce((p, q) => (q.top - q.lo > p.top - p.lo ? q : p));
    const a = dice(r.x * 0.37 + r.z * 0.11 + 7.7) * TAU;
    const y0 = Math.max(b.lo + 2, MIDNIGHT + 6);
    const H = Math.min(12, b.top - y0 - 1);
    if (H < 5) continue;
    const out = (x: number, y: number, o: number): V3 => {
      const q = face(b, a + x / Math.max(4, b.r), y, o);
      return [q[0], q[1], q[2]];
    };
    for (const x of [-2.4, 0, 2.4]) k.beam("plain", out(x, y0, 2.6), out(x, y0 + H + 1.5, 2.6), 0.09, WOOD[3], 4);
    for (const x of [-2.4, 2.4]) k.beam("plain", out(x, y0, 0.3), out(x, y0 + H, 0.3), 0.07, WOOD[3], 4);
    for (let y = y0 + 2.5; y <= y0 + H; y += 2.5) {
      k.beam("plain", out(-2.6, y, 2.6), out(2.6, y, 2.6), 0.06, WOOD[2], 3);
      for (const x of [-2.4, 2.4]) k.beam("plain", out(x, y, 0.3), out(x, y, 2.6), 0.05, WOOD[2], 3);
      k.beam("plain", out(-2.4, y - 2.5, 2.6), out(2.4, y, 2.6), 0.04, WOOD[1], 3);
    }
    // the tenants: a plank floor at the top, a patched little tent on it, a line of washing, a pot of herbs
    const top = y0 + H;
    const m = out(0, top, 1.5);
    k.at(m[0], top, m[2], a, () => {
      k.box("plain", 0, 0, 0, 5.4, 0.15, 2.8, WOOD[1]);
      k.lathe("plain", 0, 0.15, 0.1, [[1.2, 0], [1.1, 0.6], [0.5, 1.3], [0.05, 1.9]], 7, ["#b3214a", "#eda323", "#2f9e8f"][si % 3]);
      k.beam("plain", [-2.6, 0.15, 1.3], [-2.6, 2, 1.3], 0.04, WOOD[3], 3);
      k.beam("plain", [2.6, 0.15, 1.3], [2.6, 2, 1.3], 0.04, WOOD[3], 3);
      k.beam("plain", [-2.6, 1.9, 1.3], [2.6, 1.9, 1.3], 0.015, "#e8dcc0", 3);
      for (let j = 0; j < 4; j++) k.quad("plain", [[-2 + j * 1.1, 1.9, 1.3], [-1.4 + j * 1.1, 1.9, 1.3], [-1.4 + j * 1.1, 1.3, 1.32], [-2 + j * 1.1, 1.3, 1.32]], ["#efe7d6", "#2c3c8c", "#eda323", "#b3214a"][j]);
      k.drum("plain", 2, 0.15, -0.8, 0.25, 0.35, 6, "#a8583a");
      k.ball("plain", 2, 0.65, -0.8, 0.3, "#4a7a3a", 6);
    });
  }

  // ── The One That Fell: kept empty; white ribbons on lines across the gap between its neighbours ───────────
  if (FELL) {
    const ring = FELL.ring.slice(0, 7).sort((p, q) => Math.atan2(p.z - FELL.z, p.x - FELL.x) - Math.atan2(q.z - FELL.z, q.x - FELL.x));
    const at = (r: Rock): P3 => {
      const b = r.bodies.filter((x) => x.top > MIDNIGHT + 5).sort((p, q) => Math.hypot(p.x - FELL.x, p.z - FELL.z) - Math.hypot(q.x - FELL.x, q.z - FELL.z))[0] ?? r.bodies[0];
      const a = towards(b, [FELL.x, b.top, FELL.z]);
      return face(b, a, Math.min(b.top - 2, MIDNIGHT + 20), 0.3);
    };
    for (let i = 0; i < ring.length; i++) {
      const [p, q] = [at(ring[i]), at(ring[(i + 1) % ring.length])];
      if (Math.hypot(p[0] - q[0], p[2] - q[2]) > 140) continue;
      const line = (t: number): V3 => [mix(p[0], q[0], t), mix(p[1], q[1], t) - 4 * t * (1 - t) * 3, mix(p[2], q[2], t)];
      for (let j = 0; j < 20; j++) k.beam("plain", line(j / 20), line((j + 1) / 20), 0.03, "#e8e0d0", 3);
      for (let j = 1; j < 20; j++) {
        const s = line(j / 20);
        k.quad("plain", [[s[0], s[1], s[2]], [s[0] + 0.25, s[1], s[2] + 0.25], [s[0] + 0.3, s[1] - 1.6 - dice(i * 20 + j) * 0.8, s[2] + 0.3], [s[0] + 0.05, s[1] - 1.5 - dice(i * 20 + j) * 0.8, s[2] + 0.05]], "#f4efe4");
      }
    }
  }

  // ── the Candling Tower's yolk thrown on the cliff opposite ────────────────────────────────
  const cand = STOP.candling;
  const ck = cand && ROCKS.find((r) => r.id === cand.rock);
  if (ck) {
    const opp = ROCKS.filter((r) => r !== ck && r.top > ck.top - 30 && Math.hypot(r.x - ck.x, r.z - ck.z) > 30 && Math.hypot(r.x - ck.x, r.z - ck.z) < 120 && r.bodies.some((b) => b.r > 8))
      .sort((p, q) => Math.hypot(p.x - ck.x, p.z - ck.z) - Math.hypot(q.x - ck.x, q.z - ck.z))[0];
    if (opp) {
      const b = opp.bodies.filter((x) => x.r > 8).sort((p, q) => q.top - p.top)[0];
      const a = towards(b, [ck.x, b.top, ck.z]);
      const y = Math.max(b.lo + 16, Math.min(b.top - 16, cand.at[1] - 6));
      // ten storeys high (about 34 m): an oval of gold light with the yolk's darker storm in it
      for (const [r, col, lift] of [[14, "#ffb84a", 0.4], [9, "#ff9a2a", 0.55], [4, "#c8601a", 0.7]] as const) {
        const ring: V3[] = Array.from({ length: 24 }, (_, i) => {
          const q = (i / 24) * TAU;
          const p = face(b, a + (cos(q) * r * 0.8) / Math.max(6, b.r), y + sin(q) * r, lift);
          return [p[0], p[1], p[2]];
        });
        const mid = face(b, a, y, lift);
        for (let i = 0; i < 24; i++) glow.tri("glow", [[mid[0], mid[1], mid[2]], ring[i], ring[(i + 1) % 24]], col);
      }
    }
  }

  group.add(k.meshes({ plain: l.stuff.plain, glow: l.stuff.glow } as never), glow.meshes({ plain: l.stuff.plain, glow: l.stuff.glow } as never));
  group.traverse((o) => ((o as THREE.Mesh).receiveShadow = true));

  // ── lights that move in formation, under the fog ───────────────────────────────────────
  const lights: THREE.Mesh[] = [];
  const ball = new THREE.SphereGeometry(1.4, 10, 6);
  const mat = new THREE.MeshBasicMaterial({ color: "#bfe8ff", transparent: true, opacity: 0.85 });
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(ball, mat);
    group.add(m);
    lights.push(m);
  }
  const sparks: Spark[] = [0, 1, 2].map(() => ({ at: new THREE.Vector3(), colour: new THREE.Color("#9fd8ff"), r: 30, tint: 0 }));
  const tide = l.s.tide as { value: number };
  const night = l.s.night as { value: number };
  // a V of seven, slow, on a wide loop round the city's middle, a little under the fog's top
  const tick = (t: number) => {
    const u = t * 0.004;
    const [cx, cz, R] = [40 * cos(u * 0.7), 30 * sin(u * 0.5), 260];
    const head = u * 1.0;
    const dir: [number, number] = [-sin(head), cos(head)];
    const side: [number, number] = [dir[1], -dir[0]];
    const y = tide.value - 9;
    lights.forEach((m, i) => {
      const row = Math.ceil(i / 2);
      const s = i === 0 ? 0 : i % 2 ? 1 : -1;
      const x = cx + cos(head) * R - dir[0] * row * 9 + side[0] * s * row * 7;
      const z = cz + sin(head) * R - dir[1] * row * 9 + side[1] * s * row * 7;
      m.position.set(x, y + sin(t * 0.3 + i) * 0.6, z);
      m.visible = night.value > 0.15 || tide.value < -10;
    });
    sparks.forEach((s, i) => {
      s.at.copy(lights[i * 2].position);
      s.colour.setRGB(0.55, 0.8, 1).multiplyScalar(0.6 * Math.max(night.value, 0.15));
    });
  };
  tick(0);
  return { group, tick, sparks, took: { below: Math.round(performance.now() - t0) } } as Drawn & { sparks: Spark[] };
}

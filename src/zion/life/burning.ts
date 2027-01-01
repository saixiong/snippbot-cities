/**
 * The Burning (section 6), the great moment of the city. At dusk an old phoenix leaves its roost and climbs until it is a
 * spark. The drums stop. It folds its wings, falls, and bursts over the canyon in a silent bloom of gold that lights the
 * fog from within, tower after tower standing black against it. Warm ash drifts down over the tents. Out of the ash falls
 * a single glowing egg, and a rider on a cliff dragon catches it in a silk net. It is a quick egg, always, and holds the
 * same bird.
 *
 * It runs on the seconds of the picture once the hour reaches `BURN_HOUR` (the page's button jumps to just before it), so
 * it plays out whole even while the hour stands still. `burnAt(s)` says what is where `s` seconds in.
 */
import * as THREE from "three";
import { add, clamp, cos, dice, far, mix, sin, smooth, TAU, type P3 } from "../base";
import type { Skin } from "../plan";
import { TENTS } from "../ropes";

import { findLoop, onLoop, PERCHES, smoothLoop, loopOf, type Loop , clearOf } from "./flight";
import { ball, box, one, painted, rod } from "./shapes";

export const BURN_HOUR = 18.9;
/** How long it lasts, in seconds: climb, hang, fall, bloom, ash and the egg, the catch, the flight home. */
export const BURN = { climb: 14, hang: 2.5, fall: 3.5, bloom: 7, ash: 26, total: 46 };
const TOP = 600;

/** Where the bloom bursts, for a roost: over open canyon beside the climb, high over the tents. */
const bloomOf = (r: P3): P3 => [r[0] * 0.8, 470, r[2] * 0.8];
/** The old bird `s` seconds in, from its roost `r`: climbing in wide turns until it is a spark, hanging, falling to the bloom. */
const birdAt = (r: P3, s: number): P3 | null => {
  const { climb, hang, fall } = BURN;
  if (s < climb + hang) {
    const u = clamp(s / climb);
    const k = smooth(0, 1, u);
    return [r[0] + sin(u * 9) * 6 * k, mix(r[1], TOP, k), r[2] + cos(u * 9) * 6 * k];
  }
  if (s < climb + hang + fall) {
    // from where the hang ended (the fall began on the axis, six units from it, a leap at the moment all look)
    const u = (s - climb - hang) / fall;
    const bl = bloomOf(r);
    const top: P3 = [r[0] + sin(9) * 6, TOP, r[2] + cos(9) * 6];
    return [mix(top[0], bl[0], u), mix(TOP, bl[1], u * u), mix(top[2], bl[2], u)];
  }
  return null;
};
/** The old bird's whole flight from a roost, as it flies it (`burnAt`), every `step` seconds. */
export const burnPath = (r: P3, step = 0.05): P3[] => {
  const out: P3[] = [];
  for (let s = 0; s < BURN.climb + BURN.hang + BURN.fall; s += step) out.push(birdAt(r, s)!);
  return out;
};
/** How far the old bird keeps from rock, cloth, cables, bones and the Skull. */
export const BURN_ROOM = 1.5;
/**
 * The old bird's roost (Hostile Audit 3: it sat on a pole under its tent's cloth and climbed through the cloth and the
 * pole above it, while the check looked at another column): on the point of a tent pole's cap, over the cloth, the first whose
 * whole flight as `burnAt` flies it is clear.
 */
export const BURNER: { roost: { skin: Skin; at: P3 }; col: P3[] } | null = (() => {
  // on the point of the cap over the pole (cloth.ts: from 0.5 over the pole's top to 5.7, its pennant lower)
  const tips = TENTS.flatMap((t) => t.poles.filter((_, i) => i < 4).map((p) => ({ skin: t.skin, at: [p.top[0], p.top[1] + 6.0, p.top[2]] as P3 })));
  for (let i = 0; i < tips.length; i++) {
    const r = tips[(i * 7 + 3) % tips.length];
    const col = burnPath(r.at);
    if (clearOf(col, BURN_ROOM, { ends: 0 })) return { roost: r, col };
  }
  return null;
})();
const BLOOM: P3 = BURNER ? bloomOf(BURNER.roost.at) : [0, 470, 0];
/** The rider's flight: from a dragon's perch out under the falling egg, and home. Clear of everything, or no catch. */
export const CATCH: { loop: Loop; at: P3; perch: P3 } | null = (() => {
  const meet: P3 = [BLOOM[0] + 12, 330, BLOOM[2] - 8];
  const near = PERCHES.filter((p) => p.size === "dragon").sort((a, b) => far(a.at, meet) - far(b.at, meet));
  for (const p of near.slice(0, 8)) {
    const up: P3 = [p.at[0], p.at[1] + 10, p.at[2]];
    const wp: P3[] = [[p.at[0], p.at[1] + 1, p.at[2]], up, lerpY(up, meet, 0.5, 30), meet, add(meet, [18, -10, 10]), lerpY(meet, up, 0.5, 25), up];
    const pts = smoothLoop(wp, 10);
    const away = pts.filter((q) => far(q, p.at) > 10);
    if (clearOf(away, 3.5, { ends: 0 })) return { loop: loopOf("catch", pts, 3.5), at: meet, perch: p.at };
  }
  return null;
})();
function lerpY(a: P3, b: P3, t: number, up: number): P3 {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t) + up, mix(a[2], b[2], t)];
}
export interface BurnNow {
  /** the bird, while it is a bird */
  bird: P3 | null;
  /** its wings: 1 spread, 0 folded */
  spread: number;
  /** the bloom: where, how big, how bright (0..1) */
  bloom: { at: P3; r: number; glow: number } | null;
  /** how much ash is in the air, 0..1, and how far it has drifted down */
  ash: number;
  fallen: number;
  /** the egg, from the bloom down to the net */
  egg: P3 | null;
  /** the dragon with the rider and the net: where it is on its flight, and whether the egg is in the net */
  dragon: { at: P3; ahead: P3 } | null;
  caught: boolean;
  /** the drums stop while the bird climbs and falls */
  hush: boolean;
}
export const burnAt = (s: number): BurnNow | null => {
  if (!BURNER || s < 0 || s > BURN.total) return null;
  const { climb, hang, fall, bloom } = BURN;
  const out: BurnNow = { bird: null, spread: 1, bloom: null, ash: 0, fallen: 0, egg: null, dragon: null, caught: false, hush: s < climb + hang + fall + bloom };
  // climbing in wide turns until it is a spark (wings spread), then falling to the bloom (folded): the path checked
  out.bird = birdAt(BURNER.roost.at, s);
  out.spread = s < climb + hang ? 1 : 0;
  const b0 = climb + hang + fall;
  if (s >= b0) {
    const u = (s - b0) / bloom;
    out.bloom = { at: BLOOM, r: 8 + 70 * smooth(0, 1, Math.min(1, u * 1.6)), glow: u < 0.15 ? u / 0.15 : Math.max(0, 1 - (u - 0.15) / 0.85) ** 1.4 };
    if (u >= 1) out.bloom = null;
    out.ash = clamp((s - b0) / 4) * clamp((BURN.total - s) / 6);
    out.fallen = (s - b0) * 3.2;
    // The egg falls slowly through the ash, glowing; the dragon meets it.
    const eggT = s - b0 - 2;
    if (eggT > 0 && CATCH) {
      const drop = Math.min(BLOOM[1] - CATCH.at[1], eggT * 9);
      const e: P3 = [mix(BLOOM[0], CATCH.at[0], drop / (BLOOM[1] - CATCH.at[1])), BLOOM[1] - drop, mix(BLOOM[2], CATCH.at[2], drop / (BLOOM[1] - CATCH.at[1]))];
      out.caught = drop >= BLOOM[1] - CATCH.at[1];
      out.egg = e;
    }
  }
  if (CATCH) {
    // The dragon leaves its perch so as to be at the meeting point when the egg is: it flies its loop from a time set
    // so that it passes `CATCH.at` at the moment the egg arrives.
    const arrive = b0 + 2 + (BLOOM[1] - CATCH.at[1]) / 9;
    const atMeet = CATCH.loop.cum[CATCH.loop.pts.indexOf(nearestOf(CATCH.loop, CATCH.at))];
    const speed = 11;
    const d = atMeet + (s - arrive) * speed;
    const start = arrive - atMeet / speed;
    if (s >= start && d <= CATCH.loop.len) out.dragon = onLoop(CATCH.loop, d);
    if (out.caught && out.dragon) out.egg = [out.dragon.at[0], out.dragon.at[1] + 1.2, out.dragon.at[2]];
    if (out.caught && !out.dragon) out.egg = null;
  }
  return out;
};
const nearestOf = (l: Loop, p: P3) => l.pts.reduce((a, b) => (far(b, p) < far(a, p) ? b : a));
/** The ash: so many flakes, each its own drift. */
export const ASH = Array.from({ length: 500 }, (_, i) => ({ a: dice(i + 0.1) * TAU, r: Math.sqrt(dice(i + 0.2)) * 160, sway: dice(i + 0.3) * TAU, speed: mix(0.7, 1.3, dice(i + 0.4)) }));
export { BLOOM, findLoop };

// ── drawing it ───────────────────────────────────────────────────────

/** What the fog is lit by from within: the lead's `Fog.sparks` takes these. */
export interface FogSpark {
  at: THREE.Vector3;
  colour: THREE.Color;
  r: number;
  /** 0..1: how much of the fog's own light this light takes the place of where it is strongest (0: only adds) */
  tint?: number;
}
/** Deep gold, and ember red: the two colours the fog may take at the Burning (never white). */
export const GOLD = new THREE.Color(0.95, 0.42, 0.04);
export const EMBER = new THREE.Color(0.62, 0.1, 0.02);
/**
 * The light in the fog under the bloom at `glow` (0..1): a gold heart that cools towards ember as it fades, inside a wide
 * ember-red ring. The fog at dusk is pale lilac and light only adds to it, so gold added to lilac reads as peach, nearly
 * white (audit A16). So each spark also says how much of the fog's own light it takes the place of (`tint`): where the
 * lead's fog reads it (to-lead, 27 Dec 19:05), the fog under the bloom becomes gold at the heart and ember round it, and
 * the towers stand black against it. Never a negative colour: the tone curve turns those into violet.
 */
export const emberLight = (glow: number): FogSpark[] => {
  const heart = GOLD.clone().lerp(EMBER, 1 - glow).multiplyScalar(glow);
  const ring = EMBER.clone().multiplyScalar(Math.min(1, glow * 1.4) * 0.8);
  return [
    { at: new THREE.Vector3(BLOOM[0], 40, BLOOM[2]), colour: heart, r: 320, tint: 0.85 * glow },
    { at: new THREE.Vector3(BLOOM[0], 30, BLOOM[2]), colour: ring, r: 640, tint: 0.7 * Math.min(1, glow * 1.4) },
  ];
};
const SPARK = new THREE.Color();
export class Burning {
  readonly group = new THREE.Group();
  private bird: THREE.Mesh;
  private wings: THREE.Mesh[];
  private bloom: THREE.InstancedMesh;
  private ash: THREE.InstancedMesh;
  private egg: THREE.Mesh;
  private dragon: THREE.Group;
  /** a warm light over the canyon while the bloom burns: off (0) the rest of the time, so no shader changes */
  readonly light = new THREE.PointLight("#ffc060", 0, 1600, 1.2);
  /** when it began, in the picture's seconds, or null */
  started: number | null = null;
  now: BurnNow | null = null;
  sparks: FogSpark[] = [];
  constructor(plain: THREE.Material, glow: THREE.Material) {
    const g = this.group;
    this.bird = new THREE.Mesh(one(ball(0, 0, 0, 0.5, 0.45, 0.9, 7, "#ffd070"), ball(0, 0.3, 1.0, 0.25, 0.25, 0.28, 6, "#ffe0a0"), painted(new THREE.ConeGeometry(0.15, 1.8, 5).rotateX(-Math.PI / 2).translate(0, 0, -1.6), "#ff9030")), glow);
    this.wings = [-1, 1].map((s) => {
      const w = new THREE.Mesh(box(2.4, 0.06, 0.9, s * 1.2, 0, -0.1, "#ffb040"), glow);
      this.bird.add(w);
      return w;
    });
    this.bloom = new THREE.InstancedMesh(ball(0, 0, 0, 1, 1, 1, 5, "#ffffff"), glow, 260);
    this.bloom.setColorAt(0, new THREE.Color("#ffb040"));
    this.ash = new THREE.InstancedMesh(painted(new THREE.PlaneGeometry(0.5, 0.35), "#c8a070"), plain, ASH.length);
    this.egg = new THREE.Mesh(one(ball(0, 0, 0, 0.55, 0.7, 0.55, 8, "#ff8030")), glow);
    // Lady Vane, a cliff dragon, with her rider and the silk net held out on a pole.
    this.dragon = new THREE.Group();
    this.dragon.add(
      new THREE.Mesh(one(ball(0, 0, 0, 0.5, 0.45, 1.6, 7, "#5a6a88"), rod([0, 0.2, 1.4], [0, 0.8, 2.6], 0.22, "#5a6a88", 5), box(0.4, 0.3, 0.8, 0, 0.9, 2.9, "#5a6a88"), painted(new THREE.ConeGeometry(0.2, 4, 5).rotateX(-Math.PI / 2).translate(0, 0, -3.4), "#5a6a88"), box(7, 0.08, 1.8, 0, 0.2, 0.1, "#4a5a78"), box(0.5, 0.6, 0.6, 0, 0.8, 0.2, "#7a2f2f"), ball(0, 1.45, 0.25, 0.2, 0.22, 0.2, 6, "#c08a64"), rod([0, 1.1, 0.4], [0.4, 3.2, 1.6], 0.04, "#6b4a2e", 4), painted(new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5).scale(0.9, 1.1, 0.9).translate(0.45, 3.7, 1.7), "#f6f0e0")), plain),
    );
    for (const m of [this.bloom, this.ash]) {
      m.frustumCulled = false;
      m.count = 0;
    }
    g.add(this.bird, this.bloom, this.ash, this.egg, this.dragon, this.light);
    this.bird.visible = this.egg.visible = this.dragon.visible = false;
  }
  /** Begin now (the page's button, or the hour reaching BURN_HOUR). */
  start(t: number) {
    this.started = t;
  }
  tick(t: number, hour: number) {
    // The hour reaching dusk starts it; leaving dusk lets the next dusk start it again.
    if (this.started === null && hour >= BURN_HOUR && hour < BURN_HOUR + 0.6) this.start(t);
    if (this.started !== null && (hour < BURN_HOUR - 0.5 || hour > BURN_HOUR + 1.5) && t - this.started > BURN.total) this.started = null;
    const s = this.started === null ? -1 : t - this.started;
    const b = (this.now = burnAt(s));
    this.sparks = [];
    this.bird.visible = !!b?.bird;
    if (b?.bird) {
      this.bird.position.set(...b.bird);
      const flap = b.spread ? sin(t * 6) * 0.6 : 1.4;
      this.wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * flap));
      this.bird.rotation.set(b.spread ? -1.2 : 1.4, t * 0.6, 0);
      // As it climbs it shrinks to a spark to the eye: it is drawn larger than it is, then less.
      this.bird.scale.setScalar(2.2);
      this.sparks.push({ at: new THREE.Vector3(...b.bird), colour: new THREE.Color("#ffb040").multiplyScalar(0.4), r: 40 });
    }
    this.bloom.count = 0;
    this.light.intensity = 0;
    if (b?.bloom) {
      const M = new THREE.Matrix4();
      // Embers: each flies out from the burst, slows, and falls; three beads behind it are where it was a moment ago,
      // smaller and darker (its trail); as the bloom fades they go out one by one, the small ones first.
      const u = (s - (BURN.climb + BURN.hang + BURN.fall)) / BURN.bloom;
      const at = (i: number, uu: number): [number, number, number] => {
        const a = dice(i + 0.5) * TAU;
        const z = dice(i + 0.9) * 1.6 - 0.6;
        const q = Math.sqrt(Math.max(0, 1 - z * z));
        const out = 78 * (0.55 + 0.45 * dice(i + 1.3)) * (1 - Math.exp(-uu * 4));
        const drop = 55 * uu * uu * (0.7 + 0.6 * dice(i + 1.9));
        return [BLOOM[0] + cos(a) * q * out, BLOOM[1] + z * out - drop, BLOOM[2] + sin(a) * q * out];
      };
      for (let i = 0; i < 64; i++) {
        // Out one by one: whose number is over what is left of the glow has gone out.
        if (dice(i + 3.7) > b.bloom.glow * 1.15 + 0.05) continue;
        const big = (1.3 + 1.8 * dice(i + 1.7)) * (0.35 + 0.65 * b.bloom.glow);
        for (let j = 0; j < 4; j++) {
          const uu = Math.max(0, u - j * 0.035);
          const size = big * (1 - j * 0.24);
          M.compose(new THREE.Vector3(...at(i, uu)), new THREE.Quaternion(), new THREE.Vector3(size, size, size));
          this.bloom.setMatrixAt(this.bloom.count, M);
          // Deep gold at the head, ember behind, cooling as it falls; never white.
          this.bloom.setColorAt(this.bloom.count++, SPARK.copy(GOLD).lerp(EMBER, Math.min(1, dice(i + 2.1) * 0.5 + j * 0.22 + u * 0.4)).multiplyScalar(1.15 - j * 0.2));
        }
      }
      this.bloom.instanceMatrix.needsUpdate = true;
      if (this.bloom.instanceColor) this.bloom.instanceColor.needsUpdate = true;
      this.light.position.set(...BLOOM);
      // No light on the towers: the glow is the fog's, lit from within, and the towers stand black against it (A16).
      this.light.intensity = 0;
      // In the fog itself, under the bloom, wide: the fog glows from within and every tower stands dark against it. Its
      // colour is deep gold at the heart and ember red round it, and it cools from gold to ember as the bloom fades.
      // Kept saturated and under the point where the picture's tone curve turns everything white (audit A16, review 4):
      // red carries the light, green less, blue almost none.
      this.sparks.push(...emberLight(b.bloom.glow));
    }
    this.ash.count = 0;
    if (b && b.ash > 0) {
      const M = new THREE.Matrix4();
      ASH.forEach((f, i) => {
        if (dice(i + 3.3) > b.ash) return;
        const y = BLOOM[1] - b.fallen * f.speed - 4;
        if (y < 60) return;
        const spread = f.r * (0.4 + 0.6 * Math.min(1, b.fallen / 120));
        M.compose(new THREE.Vector3(BLOOM[0] + cos(f.a) * spread + sin(t * 0.7 + f.sway) * 3, y, BLOOM[2] + sin(f.a) * spread), new THREE.Quaternion().setFromEuler(new THREE.Euler(t * f.speed + f.sway, f.sway, 0)), new THREE.Vector3(1, 1, 1));
        this.ash.setMatrixAt(this.ash.count++, M);
      });
      this.ash.instanceMatrix.needsUpdate = true;
    }
    this.egg.visible = !!b?.egg;
    if (b?.egg) {
      this.egg.position.set(...b.egg);
      this.sparks.push({ at: new THREE.Vector3(...b.egg), colour: new THREE.Color("#ff9040").multiplyScalar(0.5), r: 30 });
    }
    this.dragon.visible = !!b?.dragon;
    if (b?.dragon) {
      this.dragon.position.set(...b.dragon.at);
      this.dragon.lookAt(b.dragon.at[0] + b.dragon.ahead[0], b.dragon.at[1] + b.dragon.ahead[1], b.dragon.at[2] + b.dragon.ahead[2]);
    }
    for (const m of [this.bloom, this.ash]) {
      m.visible = m.count > 0;
      m.boundingSphere = null;
    }
  }
}

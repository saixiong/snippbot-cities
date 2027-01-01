/**
 * A person from joints: hips, knees, feet, chest, shoulders, elbows, hands and head, worked out from what it does and
 * how far it has walked, then laid down as a few balls and limbs. A foot is down for 0.6 of a step cycle and goes
 * back exactly as fast as the body goes on, so feet never slide. The outline tells the kindred apart: a cloak, a
 * brim, a fin, or streamers.
 */
import { BODY, CUTS, TWO_HANDS, type Load } from "./kin";
import type { Person } from "./folk";
import type { Act } from "./sites";

export type V = [number, number, number];
/** Where parts go: the drawing gives one, the checks another. */
export interface Sink {
  /** an ellipsoid at c with three half axes (each a vector) */
  ball(c: V, ax: V, ay: V, az: V, col: number): void;
  /** a round limb from a to b */
  limb(a: V, b: V, r: number, col: number): void;
  /** a cone from a base at a (radius r) to a tip at b */
  cone(a: V, b: V, r: number, col: number): void;
  /** a light of its own: hands painted with glim, a wick */
  glow(c: V, col: number, size: number): void;
}
const hex = (s: string) => parseInt(s.slice(1), 16);
const shade = (c: number, k: number) => {
  const r = Math.min(255, ((c >> 16) & 255) * k);
  const g = Math.min(255, ((c >> 8) & 255) * k);
  const b = Math.min(255, (c & 255) * k);
  return (r << 16) | (g << 8) | b;
};
const cols = new Map<string, number>();
const colOf = (s: string) => {
  let c = cols.get(s);
  if (c === undefined) cols.set(s, (c = hex(s)));
  return c;
};
const PROP = { wood: 0x8a6a44, gourd: 0xc9a24a, basket: 0xb88a4e, pod: 0x9aa85a, net: 0xd8d0b0, rope: 0xa58d5e, leaf: 0x5c8a3a, scroll: 0xe8dcb0, bowl: 0x8f5a3a, soup: 0xd89a4a, flower: 0xf06a9a, young: 0x7fb84a, pole: 0x6a5030 };
import { GLIM } from "./colour";

/** Bends a two-part limb from a root to an end, the joint pushed toward `hint`. */
const bend = (a: V, c: V, l1: number, l2: number, hint: V): V => {
  const d: V = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let L = Math.hypot(d[0], d[1], d[2]) || 1e-6;
  if (L > l1 + l2 - 1e-4) L = l1 + l2 - 1e-4;
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const u: V = [d[0] / L, d[1] / L, d[2] / L];
  // the part of the hint across the line
  const k = hint[0] * u[0] + hint[1] * u[1] + hint[2] * u[2];
  let n: V = [hint[0] - u[0] * k, hint[1] - u[1] * k, hint[2] - u[2] * k];
  const nl = Math.hypot(n[0], n[1], n[2]) || 1;
  n = [n[0] / nl, n[1] / nl, n[2] / nl];
  return [a[0] + u[0] * x + n[0] * h, a[1] + u[1] * x + n[1] * h, a[2] + u[2] * x + n[2] * h];
};

/** The cut of what a person wears, the same everywhere. */
export const cutOf = (who: Person) => CUTS[Math.floor((((who.seed * 7) % 97) / 97) * CUTS.length)];
/** Everything a figure needs to be drawn at a moment. */
export interface Doing {
  p: V;
  face: number;
  act: Act;
  load: Load;
  walked: number;
  moving: boolean;
  /** sitting: how far the floor is under the seat */
  drop?: number;
  /** on a swing: how far the whole of them leans back, as an angle */
  tilt?: number;
}

export const figure = (sink: Sink, who: Person, d: Doing, t: number, night: number) => {
  const b = BODY[who.kin];
  const s = who.size;
  const H = b.tall * s;
  const kid = who.age === "child";
  const old = who.age === "old";
  const hr = b.head * s * (kid ? 1.3 : 1);
  const legL = H * b.leg * (kid ? 0.92 : 1);
  const thigh = legL * 0.5;
  const shin = legL * 0.5;
  const own = (who.seed % 97) / 97;
  // ── the frame: right, up, forward ──
  const [sf, cf] = [Math.sin(d.face), Math.cos(d.face)];
  const P = d.p;
  // (whoever sits on a swing leans with its vine)
  const [st, ct] = d.tilt ? [Math.sin(d.tilt), Math.cos(d.tilt)] : [0, 1];
  const W = (x: number, y: number, z: number): V => {
    const [on, up] = st ? [z * ct - y * st, y * ct + z * st] : [z, y];
    return [P[0] + cf * x + sf * on, P[1] + up, P[2] - sf * x + cf * on];
  };
  const R: V = [cf, 0, -sf];
  const U: V = [-sf * st, ct, -cf * st];
  const F: V = [sf * ct, st, cf * ct];
  const scale = (v: V, k: number): V => [v[0] * k, v[1] * k, v[2] * k];

  // ── the gait ──
  const cycle = 2 * b.stride * H;
  const phase = d.moving ? d.walked / cycle : 0;
  const step = 0.6 * cycle;
  let hipY = legL * 0.985;
  let lean = old ? 0.16 : 0.04;
  let jump = 0;
  const feet: [V, V] = [
    [-b.hip * s * 0.7, 0, 0],
    [b.hip * s * 0.7, 0, 0],
  ];
  if (d.moving) {
    for (let i = 0; i < 2; i++) {
      const u = (((phase + i * 0.5) % 1) + 1) % 1;
      if (u < 0.6) feet[i][2] = step * (0.5 - u / 0.6);
      else {
        const v = (u - 0.6) / 0.4;
        feet[i][2] = step * (v - 0.5);
        feet[i][1] = Math.sin(v * Math.PI) * legL * 0.16;
      }
    }
    hipY -= b.bounce * H * (1 - Math.abs(Math.cos(phase * Math.PI * 2)));
    hipY -= legL * 0.03;
    lean += 0.07;
  }
  // ── what it does ──
  const a = d.act;
  const sway = Math.sin(t * 1.1 + own * 9) * 0.5 + 0.5;
  let hands: [V, V] | null = null;
  let kneel = 0;
  let lie = false;
  if (a === "tend" || a === "water" || a === "bathe" || a === "eat" || a === "carve") kneel = a === "bathe" || a === "eat" ? 0.9 : a === "tend" ? 0.75 : a === "carve" ? 0.6 : 0.25;
  // on a stool: the seat under the hip, the feet on the floor half a unit lower, the hands at the table
  const seated = a === "dine" || a === "slide" || (a === "fish" && d.drop !== undefined);
  if (a === "dance") {
    // a drumskin floor answers every step a little late
    const u = ((t / 0.9 + own) % 1 + 1) % 1;
    jump = 0.12 * H * 4 * u * (1 - u);
  }
  if (a === "skirl" || (a === "play" && kid)) {
    // the drum skin throws them three times their height, and the seedpod they chase wants to fly
    const T = 2.2 + own * 0.8;
    const u = ((t / T + own) % 1 + 1) % 1;
    jump = (a === "skirl" ? 3 : 0.4) * H * 4 * u * (1 - u);
  }
  if (a === "swim") lie = true;
  hipY *= 1 - kneel * 0.55;
  if (seated) hipY = 0.06;
  const hip: V = [Math.sin(phase * Math.PI * 2) * b.roll * H * (d.moving ? 1 : 0), hipY + jump, 0];
  const torsoL = H - legL - 2.1 * hr;
  const neck: V = [hip[0] * 0.6, hip[1] + torsoL, hip[2] + torsoL * lean];
  const shoulderY = neck[1] - torsoL * 0.12;
  const sh: [V, V] = [
    [-b.shoulder * s, shoulderY, neck[2] - 0.01],
    [b.shoulder * s, shoulderY, neck[2] - 0.01],
  ];
  const arm = H * (who.kin === "reed" ? 0.47 : who.kin === "skein" ? 0.4 : 0.41);
  const upper = arm * 0.52;
  const fore = arm * 0.48;
  const reach = (x: number, y: number, z: number): V => [x, y, z];
  // where the hands go
  if (a === "walk" || a === "lost" || a === "shop" || a === "watch") {
    const sw = d.moving ? Math.sin(phase * Math.PI * 2) * arm * 0.32 : 0;
    hands = [reach(sh[0][0] * 1.15, shoulderY - arm * 0.92, sw + 0.02), reach(sh[1][0] * 1.15, shoulderY - arm * 0.92, -sw + 0.02)];
    if (a === "lost") hands[1] = reach(sh[1][0] * 0.6, shoulderY - arm * 0.2, arm * 0.7);
  }
  if (a === "hum") hands = [reach(-0.04 * s, shoulderY - arm * 0.35, arm * 0.4), reach(0.04 * s, shoulderY - arm * 0.35, arm * 0.4)];
  if (a === "train") hands = [reach(-0.05, shoulderY + arm * 0.05 + sway * 0.05, arm * 0.85), reach(0.08, shoulderY - arm * 0.05, arm * 0.8 - sway * 0.05)];
  if (a === "skim") {
    const sweep = Math.sin(t * 0.9 + own * 5) * 0.25;
    hands = [reach(-0.06 + sweep * 0.3, shoulderY - arm * 0.3, arm * 0.55), reach(0.06 + sweep * 0.3, shoulderY - arm * 0.55, arm * 0.62)];
  }
  if (a === "fish") hands = [reach(-0.03, shoulderY - arm * 0.45, arm * 0.6), reach(0.06, shoulderY - arm * 0.55, arm * 0.5)];
  if (a === "tend") hands = [reach(-0.06, 0.05 + kneel * 0.02, arm * 0.55 + legL * 0.1), reach(sh[1][0], shoulderY - arm * 0.7, 0.08)];
  if (a === "guide") {
    const o = Math.sin(t * 0.4 + own * 7) * 0.6;
    hands = [reach(sh[0][0] * 1.1, shoulderY - arm * 0.9, 0.03), reach(Math.sin(o + 0.8) * arm * 0.95 + sh[1][0], shoulderY + arm * 0.1, Math.cos(o + 0.8) * arm * 0.95)];
  }
  if (a === "coax") hands = [reach(-0.08, shoulderY + arm * 0.7 + sway * 0.04, arm * 0.4), reach(0.08, shoulderY + arm * 0.75, arm * 0.35)];
  if (a === "wash") {
    const scrub = Math.sin(t * 3 + own * 4) * 0.12;
    hands = [reach(-0.05 + scrub, shoulderY - arm * 0.1, arm * 0.8), reach(0.07 + scrub, shoulderY - arm * 0.05, arm * 0.82)];
  }
  if (a === "skirl" || a === "slide" || (a === "play" && kid)) hands = [reach(sh[0][0] * 1.4, shoulderY + arm * 0.8, 0.1), reach(sh[1][0] * 1.4, shoulderY + arm * 0.85, 0.05)];
  if (a === "sell") {
    const g = Math.sin(t * 2.1 + own * 3);
    hands = [reach(-0.1, shoulderY - arm * 0.45, arm * 0.6), reach(0.12 + g * 0.05, shoulderY - arm * 0.2 + g * 0.06, arm * 0.7)];
  }
  if (a === "knot") hands = [reach(-0.02, shoulderY - arm * 0.5, arm * 0.55), reach(0.03, shoulderY - arm * 0.48, arm * 0.55 + Math.sin(t * 2.5) * 0.02)];
  if (a === "water") hands = [reach(-0.05, shoulderY - arm * 0.3, arm * 0.75), reach(0.08, shoulderY - arm * 0.2, arm * 0.7)];
  if (a === "bathe") hands = [reach(sh[0][0] * 1.7, hip[1] + 0.05, 0.05), reach(sh[1][0] * 1.7, hip[1] + 0.05, 0.05)];
  if (a === "dine") {
    const bite = Math.max(0, Math.sin(t * 1.1 + own * 5));
    hands = [reach(-0.08, shoulderY - arm * 0.45, arm * 0.7), reach(0.06, shoulderY - arm * (0.45 - bite * 0.4), arm * (0.7 - bite * 0.3))];
  }
  if (a === "eat") {
    const bite = Math.max(0, Math.sin(t * 1.3 + own * 5));
    hands = [reach(-0.04, shoulderY - arm * 0.55, arm * 0.45), reach(0.04, shoulderY - arm * (0.55 - bite * 0.45), arm * (0.45 - bite * 0.15))];
  }
  if (a === "carve") {
    const cut = Math.sin(t * 4 + own * 3) * 0.04;
    hands = [reach(-0.05, shoulderY - arm * 0.6, arm * 0.6), reach(0.06 + cut, shoulderY - arm * 0.55, arm * 0.62 + cut)];
  }
  if (a === "sing") hands = [reach(sh[0][0] * 2.2, shoulderY + arm * 0.1 + sway * 0.05, arm * 0.4), reach(sh[1][0] * 2.2, shoulderY + arm * 0.15, arm * 0.4)];
  if (a === "dance") {
    const w = Math.sin(t * 3.5 + own * 6);
    hands = [reach(sh[0][0] * 1.8, shoulderY + arm * (0.3 + w * 0.4), arm * 0.2), reach(sh[1][0] * 1.8, shoulderY + arm * (0.3 - w * 0.4), arm * 0.2)];
  }
  if (a === "pole") {
    const st = (t * 0.5 + own) % 1;
    hands = [reach(0.05, shoulderY + arm * 0.2, arm * (0.3 + st * 0.4)), reach(0.07, shoulderY - arm * 0.3, arm * (0.2 + st * 0.4))];
  }
  if (!hands) hands = [reach(sh[0][0] * 1.15, shoulderY - arm * 0.92, 0.02), reach(sh[1][0] * 1.15, shoulderY - arm * 0.92, 0.02)];
  if (TWO_HANDS.has(d.load) && (a === "walk" || a === "lost")) hands = [reach(-0.05, shoulderY - arm * 0.6, arm * 0.5), reach(0.05, shoulderY - arm * 0.6, arm * 0.5)];
  if (d.load === "basket" && (a === "walk" || a === "shop")) hands[1] = reach(sh[1][0] * 0.4, H + jump + 0.02, 0.02);
  // a hand can't be further than its arm
  for (let i = 0; i < 2; i++) {
    const v: V = [hands[i][0] - sh[i][0], hands[i][1] - sh[i][1], hands[i][2] - sh[i][2]];
    const l = Math.hypot(v[0], v[1], v[2]);
    if (l > arm * 0.98) hands[i] = [sh[i][0] + (v[0] * arm * 0.98) / l, sh[i][1] + (v[1] * arm * 0.98) / l, sh[i][2] + (v[2] * arm * 0.98) / l];
  }

  // ── colours ──
  const skin = colOf(who.look.skin);
  const wear = colOf(who.look.wear);
  const dark = shade(wear, 0.62);
  const bright = colOf(who.look.bright);
  const hair = colOf(who.look.hair);

  // ── to the world ──
  if (lie) {
    // flat on the water, arms reaching over the head by turns
    const stroke = t * 1.4 + own * 6;
    const c = W(0, 0.12, 0);
    sink.ball(c, scale(R, b.shoulder * s * 1.1), scale(U, 0.12 * s), scale(F, H * 0.32), wear);
    sink.ball(W(0, 0.18, H * 0.42), scale(R, hr), scale(U, hr), scale(F, hr * 1.05), skin);
    for (const i of [0, 1]) {
      const sx = (i ? 1 : -1) * b.shoulder * s;
      const ph = stroke + i * Math.PI;
      sink.limb(W(sx, 0.15, H * 0.28), W(sx * 1.4, 0.15 + Math.max(0, Math.sin(ph)) * 0.25, H * 0.28 + Math.cos(ph) * arm * 0.9), b.limb * s, skin);
      sink.limb(W(sx * 0.6, 0.1, -H * 0.25), W(sx * 0.8, 0.08 + Math.sin(ph * 2) * 0.04, -H * 0.25 - legL * 0.9), b.limb * s * 1.1, skin);
    }
    return;
  }
  const hipW = W(hip[0], hip[1], hip[2]);
  for (let i = 0; i < 2; i++) {
    const fx = feet[i][0];
    let foot: V = [fx, feet[i][1], feet[i][2]];
    if (kneel > 0) foot = [fx * 1.3, 0, kneel > 0.5 ? -legL * 0.35 * (i ? 1 : 0.2) : 0.05];
    if (seated) foot = [fx * 1.2, -(d.drop ?? 0.45), legL * 0.4];
    if (jump > 0) foot = [fx, jump + Math.max(0, legL * 0.1 * Math.sin(t * 6 + i * 3)), 0.04 * (i ? 1 : -1)];
    const hipJ: V = [hip[0] + fx * 0.75, hip[1], hip[2]];
    const knee = bend(hipJ, foot, thigh, shin, [0, kneel > 0.5 ? -0.3 : 0, 1]);
    const legCol = who.kin === "skein" ? shade(skin, 0.95) : dark;
    sink.limb(W(...hipJ), W(...knee), b.limb * s * 1.12, legCol);
    sink.limb(W(...knee), W(...foot), b.limb * s * 0.92, legCol);
    sink.ball(W(foot[0], foot[1] + 0.012, foot[2] + 0.02), scale(R, b.limb * s * 1.05), scale(U, b.limb * s * 0.55), scale(F, b.limb * s * 1.8), shade(skin, 0.7));
  }
  // the body: broad and deep for a Bole, round for a Cap, a reed's narrow length, a Skein's small one
  const mid = W((hip[0] + neck[0]) / 2, (hip[1] + neck[1]) / 2, (hip[2] + neck[2]) / 2);
  const torsoUp: V = [F[0] * torsoL * lean, torsoL, F[2] * torsoL * lean];
  const tl = Math.hypot(torsoUp[0], torsoUp[1], torsoUp[2]);
  const up: V = [torsoUp[0] / tl, torsoUp[1] / tl, torsoUp[2] / tl];
  const wide = Math.max(b.shoulder, b.hip) * s * (who.kin === "cap" ? 1.25 : 1.02);
  sink.ball(mid, scale(R, wide), scale(up, torsoL * 0.58), scale(F, wide * b.round), wear);
  sink.ball(hipW, scale(R, b.hip * s * 1.05), scale(U, b.hip * s * 0.7), scale(F, b.hip * s * b.round), dark);
  // a collar of orchid or a beetle clasp
  sink.ball(W(neck[0], neck[1] - 0.01, neck[2] + wide * b.round * 0.6), scale(R, 0.03 * s), scale(U, 0.025 * s), scale(F, 0.02 * s), bright);
  const head: V = [neck[0], neck[1] + hr * 1.25, neck[2] + hr * 0.15 + (old ? hr * 0.4 : 0)];
  const headW = W(...head);
  const look = a === "hum" || a === "watch" || a === "coax" || a === "sing" ? 0.35 : a === "fish" || a === "tend" || a === "skim" ? -0.35 : 0;
  sink.ball(headW, scale(R, hr), scale(U, hr * 1.08), scale(F, hr), skin);
  // eyes, so a near face looks somewhere
  for (const e of [-1, 1]) sink.ball(W(head[0] + e * hr * 0.38, head[1] + hr * (0.1 + look * 0.3), head[2] + hr * 0.88), scale(R, hr * 0.14), scale(U, hr * 0.16), scale(F, hr * 0.06), 0x1a120c);
  for (let i = 0; i < 2; i++) {
    const elbow = bend(sh[i], hands[i], upper, fore, [(i ? 1 : -1) * 0.5, -0.4, -1]);
    const sleeve = who.kin === "bole" || who.kin === "cap" ? wear : skin;
    sink.limb(W(...sh[i]), W(...elbow), b.limb * s * 0.95, sleeve);
    sink.limb(W(...elbow), W(...hands[i]), b.limb * s * 0.8, skin);
    // a Reed's hands are long and webbed
    const hw = who.kin === "reed" ? 1.7 : 1;
    sink.ball(W(...hands[i]), scale(R, b.limb * s * 0.75 * hw), scale(U, b.limb * s * 0.9 * hw), scale(F, b.limb * s * 0.5), skin);
    // at dusk the hands are painted with pigment lit by glim: the pattern says craft and mood
    if (night > 0.35) sink.glow(W(...hands[i]), GLIM[(who.seed + i) % 3], 0.13 * s * night);
  }
  // ── what makes the outline ──
  const wearIt = b.wear;
  // the cut of what is worn: one of six, the same person always the same
  const cut = cutOf(who);
  const second = shade(bright, 0.85);
  if (cut === "cloak" || (wearIt === "cloak" && cut === "cape")) {
    // a cloak from the shoulders, to the knees or, as a cape, to the waist
    const top = W(neck[0], shoulderY + 0.02, neck[2] - 0.02);
    const down = cut === "cape" ? torsoL * 0.75 : legL * 0.55 + (hip[1] - hip[1]);
    const base = cut === "cape" ? W(neck[0], shoulderY - down, neck[2] - 0.06) : W(hip[0], hip[1] - legL * 0.55, hip[2] - 0.05 - (d.moving ? 0.04 : 0));
    sink.cone(base, top, b.shoulder * s * (cut === "cape" ? 1.3 : 1.45), shade(wear, wearIt === "cloak" ? 0.85 : 0.7));
  } else if (cut === "cape") {
    sink.cone(W(neck[0], shoulderY - torsoL * 0.55, neck[2] - 0.05), W(neck[0], shoulderY + 0.03, neck[2] - 0.02), b.shoulder * s * 1.25, second);
  } else if (cut === "tunic") {
    // a belt of plaited bast at the waist, a little below the middle of the body
    sink.ball(W(hip[0], hip[1] + torsoL * 0.12, hip[2]), scale(R, wide * 1.04), scale(U, 0.03 * s), scale(F, wide * b.round * 1.04), second);
  } else if (cut === "apron") {
    sink.ball(W(hip[0], hip[1] - legL * 0.05, hip[2] + wide * b.round * 0.85), scale(R, wide * 0.75), scale(U, legL * 0.32), scale(F, 0.03 * s), second);
  } else if (cut === "sash") {
    sink.limb(W(sh[0][0], shoulderY, neck[2] + 0.02), W(hip[0] - sh[0][0] * 0.8, hip[1], hip[2] + 0.04), 0.035 * s, bright);
  } else {
    // a shawl over the shoulders, its two ends hanging in front
    for (const e of [-1, 1]) sink.limb(W(e * b.shoulder * s * 0.7, shoulderY + 0.02, neck[2] + 0.02), W(e * b.shoulder * s * 0.6, shoulderY - torsoL * 0.6, neck[2] + wide * b.round * 0.9), 0.04 * s, second);
  }
  if (wearIt === "cloak") {
    // the Bole's hood of moss
    sink.ball(W(head[0], head[1] + hr * 0.35, head[2] - hr * 0.2), scale(R, hr * 1.12), scale(U, hr * 0.85), scale(F, hr * 1.1), shade(wear, 0.9));
  } else if (wearIt === "brim") {
    // a wide brim over a round crown
    const top = W(head[0], head[1] + hr * 0.62, head[2]);
    sink.ball(top, scale(R, hr * 2.5), scale(U, hr * 0.32), scale(F, hr * 2.5), bright === 0xf4f0e0 ? 0xd8614c : bright);
    sink.ball(W(head[0], head[1] + hr * 0.75, head[2]), scale(R, hr * 1.05), scale(U, hr * 0.7), scale(F, hr * 1.05), shade(bright, 0.8));
  } else if (wearIt === "fin") {
    // hair in a tall fin from brow to nape, and a long sash
    sink.ball(W(head[0], head[1] + hr * 0.7, head[2] - hr * 0.35), scale(R, hr * 0.28), scale(U, hr * 1.15), scale(F, hr * 1.35), hair);
    sink.limb(W(neck[0] - 0.05, shoulderY, neck[2] - 0.04), W(hip[0] + 0.07, hip[1] - legL * 0.3, hip[2] - 0.06), 0.02 * s, bright);
  } else {
    // silk streamers from the shoulders that fly behind
    const flow = d.moving ? 1 : 0.35;
    for (let k = 0; k < 3; k++) {
      const x = (k - 1) * b.shoulder * s * 0.8;
      const wave = Math.sin(t * 5 + k * 1.7 + own * 6) * 0.06;
      const from = W(x, shoulderY, neck[2] - 0.05);
      const to = W(x * 1.3 + wave, shoulderY - H * (0.35 - 0.2 * flow), neck[2] - H * (0.25 + 0.4 * flow));
      sink.limb(from, to, 0.012 * s, k === 1 ? bright : colOf(who.look.wear));
    }
    sink.ball(W(head[0], head[1] + hr * 0.4, head[2] - hr * 0.4), scale(R, hr * 0.95), scale(U, hr * 0.7), scale(F, hr * 0.9), hair);
  }
  // ── what it carries ──
  const L = d.load;
  const handW = (i: number) => W(...hands![i]);
  if (L === "basket") sink.ball(W(head[0], head[1] + hr * 1.4, head[2]), scale(R, hr * 1.6), scale(U, hr * 0.7), scale(F, hr * 1.6), PROP.basket);
  if (L === "bundle" || L === "pod") {
    const big = L === "pod" ? 1.7 : 1;
    sink.ball(W(0, shoulderY - torsoL * 0.3, neck[2] - wide * b.round - 0.06 * big), scale(R, 0.12 * s * big), scale(U, 0.16 * s * big), scale(F, 0.1 * s * big), L === "pod" ? PROP.pod : PROP.rope);
  }
  if (L === "pole") {
    const l = W(-0.35 * s, shoulderY + 0.04, neck[2]);
    const r = W(0.35 * s, shoulderY + 0.04, neck[2]);
    sink.limb(l, r, 0.012 * s, PROP.wood);
    for (const e of [l, r]) sink.ball([e[0], e[1] - 0.16 * s, e[2]], scale(R, 0.08 * s), scale(U, 0.11 * s), scale(F, 0.08 * s), PROP.gourd);
  }
  if (L === "bowl") {
    const c = W((hands[0][0] + hands[1][0]) / 2, (hands[0][1] + hands[1][1]) / 2 + 0.03, (hands[0][2] + hands[1][2]) / 2);
    sink.ball(c, scale(R, 0.09 * s), scale(U, 0.04 * s), scale(F, 0.09 * s), PROP.bowl);
    sink.ball([c[0], c[1] + 0.025 * s, c[2]], scale(R, 0.075 * s), scale(U, 0.012 * s), scale(F, 0.075 * s), PROP.soup);
  }
  if (L === "rope") sink.ball(W(sh[1][0] * 0.6, shoulderY - 0.02, neck[2]), scale(R, 0.13 * s), scale(U, 0.13 * s), scale(F, 0.03 * s), PROP.rope);
  if (L === "net" || L === "rod" || L === "pole-long" || L === "brush") {
    const h = handW(1);
    const long = L === "pole-long" ? 3.2 : L === "rod" ? 1.6 : L === "net" ? 1.3 : 0.5;
    const tip: V = a === "skim" || L === "pole-long" ? [h[0] + F[0] * long * 0.7, h[1] - long * 0.65, h[2] + F[2] * long * 0.7] : a === "fish" ? [h[0] + F[0] * long * 0.8, h[1] + long * 0.55, h[2] + F[2] * long * 0.8] : [h[0] + F[0] * 0.1, h[1] + long * 0.9, h[2] + F[2] * 0.1];
    const butt: V = [h[0] - (tip[0] - h[0]) * 0.25, h[1] - (tip[1] - h[1]) * 0.25, h[2] - (tip[2] - h[2]) * 0.25];
    sink.limb(butt, tip, 0.011 * s, PROP.pole);
    if (L === "net") sink.ball(tip, scale(R, 0.12 * s), scale(U, 0.08 * s), scale(F, 0.12 * s), PROP.net);
    if (L === "rod" && a === "fish") sink.limb(tip, [tip[0] + F[0] * 0.3, Math.max(P[1] - 3, tip[1] - 2.4), tip[2] + F[2] * 0.3], 0.003, PROP.net);
  }
  if (L === "twine") {
    sink.ball(handW(0), scale(R, 0.035 * s), scale(U, 0.035 * s), scale(F, 0.035 * s), PROP.rope);
    if (a === "train") {
      // the young vine reaches out over the gap from where it is tied
      const h = handW(1);
      const tip: V = [h[0] + F[0] * 2.6, h[1] - 0.25 + Math.sin(t * 0.7) * 0.05, h[2] + F[2] * 2.6];
      sink.limb([h[0] - F[0] * 0.3, h[1] - 0.25, h[2] - F[2] * 0.3], tip, 0.022, PROP.young);
    }
  }
  if (L === "scroll") sink.limb(handW(1), [handW(1)[0] + U[0], handW(1)[1] + 0.12 * s, handW(1)[2]], 0.02 * s, PROP.scroll);
  if (L === "flower") sink.ball(handW(1), scale(R, 0.06 * s), scale(U, 0.04 * s), scale(F, 0.06 * s), PROP.flower);
  if (L === "wick") {
    // the beetle glows brighter when the stranger walks the right way, and sulks when ignored
    const sulk = ((t * 0.07 + own) % 1) > 0.86 ? 0.35 : 1;
    sink.ball(handW(1), scale(R, 0.03 * s), scale(U, 0.025 * s), scale(F, 0.04 * s), 0x3a5a2a);
    sink.glow(handW(1), 0x9cff7a, 0.12 * sulk * (0.4 + night));
  }
};

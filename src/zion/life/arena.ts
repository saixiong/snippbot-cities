/**
 * The Skull's crowd (section 9, stage 3 of the life lane): the show on the fighting skin and everybody who watches it.
 *
 * - **The ground**: the fighting skin (as skull.ts draws it: level, sagging a quarter to its middle, ending a little in
 *   front of the stands), the stands' treads, aisle steps and walkway (stands.ts), the hatch one comes up out of, and the
 *   bone of the rim for the guests at the boxes. `arenaFooting` answers for all of them, for the footing check.
 * - **The show** (afternoons, `SHOW`): bouts of skin-wrestling, 48 s each: a bow, circling with feints, a grapple, a
 *   throw (the hit: the thrown one bounces on the skin), up again. A judge keeps beside them, drummers beat the time at
 *   the gate, a sweeper goes round the skin between the bouts. `showAt(role, t)` says where each of them is and what they
 *   do; a pure function of time.
 * - **The watchers** sit on the edge of their row with their feet on the tread below, in groups, on cushions, with food
 *   and flags. `watcher` gives their pose: at ease, leaning in, pointing, shouting, and up on their feet at a hit; the
 *   head follows the fight.
 * - **Mornings**: training. Pairs of young wrestlers, their trainer, the drummers practising, runners on the aisle steps.
 */
import { cos, dice, mix, sin, TAU, type P3 } from "../base";
import { ARENA, BOWL_BOX, bowl, FANGS, inHollow, SKULL, toLocal, toWorld } from "../dragon";
import { ROCKS } from "../plan";
import { topAt } from "../strewn";
import { pose as plainPose, type Pose } from "../../figure/person";
import { act } from "./acts";
import { CENTRE, frontAt, HATCH_DOOR, sectorAt, sectors, standFloor } from "../stands";

const MID: P3 = [CENTRE[0], 0, CENTRE[1]];
/** Where the drawn skin ends at each of 72 angles (skull.ts: the bone, or a little in front of the stands), less its lacing. */
const N = 72;
const skinReach = (() => {
  const out: number[] = [];
  for (let j = 0; j < N; j++) {
    const a = (j / N) * TAU;
    let r = 2;
    while (r < 90 && bowl(MID[0] + cos(a) * r, ARENA.floor + 0.4, sin(a) * r) > 0 && inHollow(MID[0] + cos(a) * r, ARENA.floor + 0.4, sin(a) * r)) r += 0.5;
    const S = sectors();
    const s = S[sectorAt(a)];
    if (s.rows > 0) r = Math.min(r, Math.min(...s.front) + 0.2);
    out.push(r - 0.8);
  }
  return out;
})();
/** The fighting skin's height at a point of the bowl's terms, or null off it: a quarter low in its middle, as drawn. */
export const skinFloor = (x: number, z: number): number | null => {
  const a = Math.atan2(z, x - MID[0]);
  const f0 = ((a / TAU) * N + N) % N;
  const j = Math.floor(f0);
  const reach = mix(skinReach[j], skinReach[(j + 1) % N], f0 - j);
  const r = Math.hypot(x - MID[0], z);
  if (r > reach) return null;
  const f = r / reach;
  return ARENA.floor + 0.1 - 0.25 * (1 - f * f);
};
/** The skin's height, or the rim's where it has ended (for points a step off it). */
export const skinAt = (x: number, z: number) => skinFloor(x, z) ?? ARENA.floor + 0.1;
/** Is a point (arena's terms) over the hatch's hole, where one climbs the ladder? */
const onLadder = (x: number, z: number) => Math.abs(x - (HATCH_DOOR[0] - 0.5)) < 0.6 && Math.abs(z - HATCH_DOOR[1]) < 0.8;
/** The ground under a point in the Skull, in the canyon's terms: skin, stands, walkway, the hatch's sill, or bone; null if none. */
export const arenaFooting = (p: P3, drop: number, rise: number): number | null => {
  const [x, Y, z] = toLocal(p);
  if (x < BOWL_BOX[0][0] || x > BOWL_BOX[1][0] || Y < BOWL_BOX[0][1] || Y > BOWL_BOX[1][1] || z < BOWL_BOX[0][2] || z > BOWL_BOX[1][2]) return null;
  const ok = (y: number) => Y - y <= drop && y - Y <= rise;
  const st = standFloor(x, z);
  if (st && ok(st.y)) return toWorld([x, st.y, z])[1];
  const s = skinFloor(x, z);
  if (s !== null && ok(s)) return toWorld([x, s, z])[1];
  // the hatch's frame: one steps over it out of the ladder's head
  if (onLadder(x, z) && ok(ARENA.floor + 0.3)) return toWorld([x, ARENA.floor + 0.3, z])[1];
  // Bone: from a little over the feet down, the first place where it turns solid.
  let was = bowl(x, Y + rise, z);
  for (let y = Y + rise - 0.05; y >= Y - drop; y -= 0.05) {
    const d = bowl(x, y, z);
    if (was > 0 && d <= 0) return toWorld([x, y + 0.05, z])[1];
    was = d;
  }
  return null;
};
export interface Spot {
  at: P3;
  /** facing the arena's middle */
  face: number;
  /** "tier" is no longer made (the crowd sits on the stands); kept in the type for the audit's open test */
  kind: "tier" | "box" | "gap";
  row: number;
}
const faceTo = (p: P3) => {
  const [a, b] = [toWorld(p), toWorld([MID[0], p[1], 0])];
  return Math.atan2(b[0] - a[0], b[2] - a[2]);
};
/**
 * A guest at the door of each private box in the teeth, and children in the gap where a tooth is missing. (The places
 * on the bone's own tiers are gone since 28 Dec: the crowd sits on the stands.)
 */
export const SPOTS: Spot[] = (() => {
  const out: Spot[] = [];
  for (const f of FANGS) {
    if (!f.box && !f.gap) continue;
    const p: P3 = [f.root[0], f.root[1] + 0.3, f.root[2] - Math.sign(f.root[2]) * (f.wide * 0.5 + 1.2)];
    let y = p[1] + 1;
    while (y > p[1] - 3 && bowl(p[0], y - 0.05, p[2]) > 0) y -= 0.05;
    if (bowl(p[0], y + 1.2, p[2]) <= 0) continue;
    const n = f.gap ? 3 : 1;
    for (let k = 0; k < n; k++) out.push({ at: toWorld([p[0] + (k - 1) * 0.9 * (n > 1 ? 1 : 0), y, p[2]]), face: faceTo(p), kind: f.gap ? "gap" : "box", row: 0 });
  }
  return out;
})();

// ── the show ─────────────────────────────────────────────────────────
/** The afternoon's show and the morning's training, in hours; a bout in seconds; how long each pair stays on the skin. */
export const SHOW = { from: 13.5, to: 18.5, train: [7, 12] as [number, number], bout: 48, turn: 37 * 48 };
const L = (x: number, z: number): P3 => [x, skinAt(x, z), z];
const W = (p: P3): P3 => toWorld(p, SKULL);
/** Round from +z, from a to b (both in the world). */
const towards = (a: P3, b: P3) => Math.atan2(b[0] - a[0], b[2] - a[2]);
export interface Fight {
  /** the two wrestlers, where they stand (world), which way they face, their poses */
  at: [P3, P3];
  face: [number, number];
  pose: [Pose, Pose];
  /** between them, where the eyes go (world) */
  mid: P3;
  /** how wild the crowd is, 0 to 1, and whether this is the moment of the hit */
  wild: number;
  hit: boolean;
  /** seconds into the bout */
  u: number;
}
const P = (o: Partial<Pose>, base: Pose = plainPose("stand", 0)): Pose => ({ ...base, ...o });
const STANCE = (t: number): Pose => {
  const s = sin(t * 2.3) * 0.04;
  return P({ hip: [0, s, 0.78], chest: [0.14, s, 1.24], head: [0.22, s, 1.5], hands: [[0.38, -0.22, 1.0 + s], [0.38, 0.22, 1.0 - s]], feet: [[0.16, -0.22, 0], [-0.16, 0.22, 0]] });
};
const GRAPPLE = (t: number): Pose => {
  const s = sin(t * 3.1) * 0.05;
  return P({ hip: [-0.06, 0, 0.8], chest: [0.2 + s, 0, 1.2], head: [0.32 + s, 0, 1.42], hands: [[0.44, -0.16, 1.22], [0.44, 0.16, 1.16]], feet: [[0.26, -0.2, 0], [-0.3, 0.22, 0]] });
};
const THROWN: Pose = P({ hip: [0, 0, 0.14], chest: [-0.45, 0, 0.18], head: [-0.72, 0, 0.22], hands: [[-0.42, -0.48, 0.12], [-0.4, 0.46, 0.16]], feet: [[0.52, -0.18, 0.04], [0.45, 0.2, 0.2]] });
const BOW: Pose = P({ hip: [0, 0, 0.9], chest: [0.3, 0, 1.24], head: [0.44, 0, 1.38], hands: [[0.1, -0.24, 0.8], [0.1, 0.24, 0.8]] });
const RISE: Pose = act("crouch", 0);
/** Where the two of pair wrestle: about the skin's middle, a little towards the gate's side, so all the stands see. */
const RING: [number, number] = [MID[0] + 1, 0];
/** The marks of bout `b`: where the two stand to bow, either side of the middle along the bout's line. */
export const marks = (b: number): [P3, P3] => {
  const psi = b * 1.3;
  const [c, s] = [cos(psi) * 1.8, sin(psi) * 1.8];
  return [W(L(RING[0] + c, RING[1] + s)), W(L(RING[0] - c, RING[1] - s))];
};
/** How wild the crowd is at `t`, and whether it is the hit: the bout's clock alone, cheap enough for every far watcher. */
export const crowdMood = (t: number): { u: number; wild: number; hit: boolean } => {
  const u = t - Math.floor(t / SHOW.bout) * SHOW.bout;
  const lunge = u >= 3 && u < 30 && sin(u * 0.9) > 0.92;
  const wild = u < 3 ? 0.15 : u < 30 ? (lunge ? 0.55 : 0.22) : u < 38 ? mix(0.4, 0.75, (u - 30) / 8) : u < 42 ? 1 : mix(1, 0.2, (u - 42) / 6);
  return { u, wild, hit: u >= 38.2 && u < 41.5 };
};
/** Whether a watcher (by its number) is up on its feet at `t`: most stand at a hit, each a moment late. */
export const standsUp = (seed: number, t: number) => dice(seed * 1.7 + 0.3) < 0.72 && crowdMood(t - dice(seed + 0.9) * 0.6).hit;
const fightMemo: { t: number; f: Fight | null }[] = [{ t: NaN, f: null }, { t: NaN, f: null }];
/** The fight at `t`, kept for the last two moments asked (every watcher of a picture asks the same). */
export function fightAt(t: number): Fight {
  for (const m of fightMemo) if (m.t === t && m.f) return m.f;
  const f = fightAtNow(t);
  fightMemo.unshift({ t, f });
  fightMemo.length = 2;
  return f;
}
function fightAtNow(t: number): Fight {
  const b = Math.floor(t / SHOW.bout);
  const u = t - b * SHOW.bout;
  const psi = b * 1.3;
  const thrower = ((b % 2) + 2) % 2;
  // their distance from the middle and their line
  let d = 1.8;
  let th = psi;
  if (u >= 3 && u < 30) (th = psi + (u - 3) * 0.24), (d = 1.35 + 0.3 * sin(u * 1.7) - (sin(u * 0.9) > 0.92 ? 0.5 : 0));
  else if (u >= 30 && u < 38) (th = psi + 27 * 0.24 + (u - 30) * 0.1), (d = mix(1.1, 0.34, Math.min(1, (u - 30) / 2)));
  else if (u >= 38) (th = psi + 27 * 0.24 + 0.8), (d = 0.34);
  const pos: [number, number][] = [
    [RING[0] + cos(th) * d, RING[1] + sin(th) * d],
    [RING[0] - cos(th) * d, RING[1] - sin(th) * d],
  ];
  const lift = [0, 0];
  const poses: [Pose, Pose] = [STANCE(t), STANCE(t + 1.3)];
  if (u < 3) (poses[0] = BOW), (poses[1] = BOW);
  else if (u >= 30 && u < 38) (poses[0] = GRAPPLE(t)), (poses[1] = GRAPPLE(t + 0.7));
  else if (u >= 38) {
    // The throw: the thrown one flies out from the middle, lands on the skin and bounces, lies a moment, gets up; the
    // thrower raises both arms; then both walk back to the marks of the next bout.
    const k = 1 - thrower;
    const o = thrower;
    const fly = Math.min(1, (u - 38) / 0.6);
    const out = 0.34 + 1.6 * fly;
    pos[k] = [RING[0] + (k ? -1 : 1) * cos(th) * out, RING[1] + (k ? -1 : 1) * sin(th) * out];
    lift[k] = u < 38.6 ? sin(fly * Math.PI) * 0.3 : u < 41 ? Math.abs(sin((u - 38.6) * 5)) * 0.25 * Math.exp(-(u - 38.6) * 1.6) : 0;
    poses[k] = u < 38.3 ? GRAPPLE(t) : u < 43 ? THROWN : u < 44.5 ? RISE : STANCE(t);
    poses[o] = u < 42 ? act("cheer", t) : STANCE(t);
    if (u >= 44.5) {
      // back to the next bout's marks
      const [m0, m1] = marks(b + 1).map((p) => toLocal(p));
      const f = Math.min(1, (u - 44.5) / 3.2);
      pos[0] = [mix(pos[0][0], m0[0], f), mix(pos[0][1], m0[2], f)];
      pos[1] = [mix(pos[1][0], m1[0], f), mix(pos[1][1], m1[2], f)];
    }
  }
  const at = pos.map(([x, z], i) => {
    const p = W(L(x, z));
    p[1] += lift[i];
    return p;
  }) as [P3, P3];
  const mid: P3 = [(at[0][0] + at[1][0]) / 2, at[0][1] + 0.7, (at[0][2] + at[1][2]) / 2];
  const face: [number, number] = [towards(at[0], at[1]), towards(at[1], at[0])];
  // the thrown one lies with the feet to the thrower
  if (u >= 38.3 && u < 43) face[1 - thrower] = towards(at[1 - thrower], at[thrower]);
  const lunge = u >= 3 && u < 30 && sin(u * 0.9) > 0.92;
  const wild = u < 3 ? 0.15 : u < 30 ? (lunge ? 0.55 : 0.22) : u < 38 ? mix(0.4, 0.75, (u - 30) / 8) : u < 42 ? 1 : mix(1, 0.2, (u - 42) / 6);
  return { at, face, pose: poses, mid, wild, hit: u >= 38.2 && u < 41.5, u };
}

/** One watcher's pose, `t` seconds in, seated on the edge of a row (`hip` 0.52 m over the feet), and how far the head turns. */
export interface Watching {
  pose: Pose;
  /** the head turned from the body's facing, to the left */
  turn: number;
  talks: boolean;
  /** up on their feet (the hit) */
  up: boolean;
}
const SAT: Pose = plainPose("sofa", 0);
/**
 * How a seated watcher sits and moves with the fight. `seed` makes each their own; `load` what they hold. The feet stand
 * on the tread below the seat (`at`); `lift` raises the seated body (metres of the pose) so that it sits on the row's
 * edge, a rise higher, on its cushion: the pose's own seat is 0.52 to the hip.
 */
export const seatLift = (tall: number, cushion: boolean, rise = 0.25) => rise / (0.5 * tall) + 0.08 + (cushion ? 0.07 : 0) - 0.52;
/** A guest at a table, sat `lift` higher than the pose's own seat: eating from the bowl, passing things, talking. */
export function diner(seed: number, t: number, lift: number): { pose: Pose; talks: boolean; turn: number } {
  const c = (t * 0.21 + dice(seed)) % 1;
  const k = sin(t * 3 + seed) * 0.04;
  const eat = c < 0.35;
  const pass = c > 0.8;
  const hands: [[number, number, number], [number, number, number]] = eat ? [[0.34, -0.14, 0.72], [0.18 + k, 0.08, 1.18 + k]] : pass ? [[0.3, -0.2, 0.72], [0.52, 0.34, 0.8]] : [[0.32, -0.16, 0.72], [0.34, 0.16, 0.74 + k]];
  const pose = lifted(P({ chest: [0.06, 0, 0.98], head: [0.12, 0, 1.26], hands }, SAT), lift);
  const talks = !eat && dice(seed + Math.floor(t / 5)) < 0.6;
  return { pose, talks, turn: talks ? (dice(seed + Math.floor(t / 9)) < 0.5 ? 0.8 : -0.8) : 0 };
}
/** From the hip to the ankle, the most a sitter's leg reaches with the knee still bent (thigh and shin are 0.44 each). */
export const KNEE_BENT = 0.8;
const ANKLE_UP = 0.07;
/**
 * A seated pose raised `d` (metres of the pose) onto a higher seat. The feet stay on the ground while the leg can reach
 * it with the knee bent; on a seat too high for that (a child at the Long Table) they hang under the knee instead.
 */
const lifted = (p: Pose, d: number): Pose => {
  const hip: [number, number, number] = [p.hip[0], p.hip[1], p.hip[2] + d];
  const feet = p.feet.map(([x, y, z]) => {
    const dx = x - hip[0];
    const len = Math.hypot(dx, hip[2] - (z + ANKLE_UP));
    if (len <= KNEE_BENT) return [x, y, z];
    // hang: a little nearer under the knee, as low as a bent leg reaches
    const fx = hip[0] + Math.min(dx, 0.3);
    return [fx, y, hip[2] - Math.sqrt(KNEE_BENT * KNEE_BENT - (fx - hip[0]) ** 2) - ANKLE_UP];
  }) as [[number, number, number], [number, number, number]];
  return { ...p, hip, feet, chest: [p.chest[0], p.chest[1], p.chest[2] + d], head: [p.head[0], p.head[1], p.head[2] + d], hands: [[p.hands[0][0], p.hands[0][1], p.hands[0][2] + d], [p.hands[1][0], p.hands[1][1], p.hands[1][2] + d]] };
};
export function watcher(seed: number, t: number, at: P3, face: number, load: string | null, morning = false, lift = 0): Watching {
  const w = watching(seed, t, at, face, load, morning);
  return w.up ? w : { ...w, pose: lifted(w.pose, lift) };
}
function watching(seed: number, t: number, at: P3, face: number, load: string | null, morning: boolean): Watching {
  const f = fightAt(t);
  // Heads follow the fight, as far as a neck turns; the hip stays to the front.
  let turn = towards(at, f.mid) - face;
  turn = ((((turn + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
  turn = Math.max(-1.1, Math.min(1.1, turn));
  const temper = dice(seed * 1.7 + 0.3);
  const delay = dice(seed + 0.9) * 0.6;
  const fu = crowdMood(t - delay);
  const br = sin(t * 1.9 + seed) * 0.008;
  if (morning) return { pose: P({ chest: [SAT.chest[0], 0, SAT.chest[2] + br] }, SAT), turn: turn * 0.6, talks: dice(seed + Math.floor(t / 7)) < 0.3, up: false };
  // Up at a hit: most of them stand in front of their seat, arms up; the rest shout or point from where they sit.
  if (fu.hit && temper < 0.72) {
    const k = Math.abs(sin((t + seed) * 6)) * 0.1;
    const flag = load === "flag";
    return {
      pose: P({ hip: [0.24, 0, 0.88], chest: [0.26, 0, 1.34], head: [0.3, 0, 1.64 + k * 0.3], hands: flag ? [[0.3, -0.3, 1.8 + k], [0.2, 0.32 + sin(t * 9) * 0.12, 1.9]] : [[0.3, -0.3, 1.82 + k], [0.3, 0.3, 1.82 + k]], feet: [[0.36, -0.13, 0], [0.32, 0.13, 0]] }),
      turn: turn * 0.5,
      talks: true,
      up: true,
    };
  }
  const wild = fu.wild;
  const c = (t * 0.37 + seed) % 1;
  // leaning in as the grapple tightens
  if (wild > 0.38 && temper < 0.8) {
    const lean = Math.min(1, (wild - 0.38) * 3);
    const point = temper < 0.25 && c < 0.5;
    const shout = temper > 0.55 && c > 0.4;
    return {
      pose: P({
        chest: [mix(-0.08, 0.16, lean), 0, mix(0.98, 0.94, lean)],
        head: [mix(-0.06, 0.26, lean), 0, mix(1.27, 1.2, lean)],
        hands: point ? [[0.36, -0.15, 0.6], [0.55, 0.14, 1.25]] : shout ? [[0.24, -0.06, 1.18], [0.24, 0.06, 1.18]] : [[0.36, -0.15, 0.6], [0.36, 0.15, 0.6]],
      }, SAT),
      turn,
      talks: shout,
      up: false,
    };
  }
  // At ease between the moves: talking to a neighbour, eating, waving a flag now and then.
  const eat = load === "tray" && c < 0.3;
  const wave = load === "flag" && wild > 0.3;
  const chat = !eat && dice(seed + Math.floor(t / 6)) < 0.35;
  return {
    pose: P({ chest: [SAT.chest[0], 0, SAT.chest[2] + br], head: [SAT.head[0], 0, SAT.head[2] + br], hands: eat ? [[0.3, -0.12, 0.6], [0.14, 0.08, 1.2]] : wave ? [[0.26, -0.24, 0.56], [0.16, 0.3 + sin(t * 7) * 0.1, 1.6]] : SAT.hands }, SAT),
    turn: chat ? (dice(seed + 0.2) < 0.5 ? 1.0 : -1.0) : turn,
    talks: chat,
    up: false,
  };
}

/** The other people of the show, by role: judge, drummers, sweeper; in the morning trainees, their trainer and the runners. */
export type Role = `fight:${0 | 1}` | "judge" | `drum:${number}` | "sweep" | `train:${number}` | "trainer" | `rest:${number}`;
export interface ShowNow {
  at: P3;
  face: number;
  pose: Pose;
  load: "broom" | "sticks" | null;
  talks: boolean;
}
/** Where the drummers stand: on the skin before the gate's passage, in a row facing the middle. */
const drumAt = (k: number): P3 => {
  const a = Math.PI + (k - 1) * 0.07;
  const s = sectors()[sectorAt(Math.PI + 0.2)];
  const r = (Number.isFinite(s.front[0]) ? frontAt(s, Math.PI + 0.2) : 16) - 3.2;
  return W(L(MID[0] + cos(a) * r, sin(a) * r));
};
/** Where somebody of the show is and what they do at `t`. */
export function showAt(role: Role, t: number): ShowNow {
  const f = fightAt(t);
  if (role.startsWith("fight:")) {
    const i = +role.slice(6) as 0 | 1;
    return { at: f.at[i], face: f.face[i], pose: f.pose[i], load: null, talks: f.hit && f.pose[i] !== THROWN };
  }
  if (role === "judge") {
    // A little off the pair, on the side nearer the gate, turning to keep both in sight; an arm up at the hit.
    const [x, , z] = toLocal(f.mid);
    const a = Math.atan2(z, x - MID[0]) + 2.4 + sin(t * 0.05) * 0.4;
    const p = W(L(x + cos(a) * 3, z + sin(a) * 3));
    return { at: p, face: towards(p, f.mid), pose: f.hit ? act("point", t) : act("stand", t), load: null, talks: f.hit };
  }
  if (role.startsWith("drum:")) {
    const k = +role.slice(5);
    const p = drumAt(k);
    return { at: p, face: towards(p, W(L(RING[0], RING[1]))), pose: act("drum", t * (0.8 + f.wild)), load: "sticks", talks: false };
  }
  if (role === "sweep") {
    // Round the skin's outer ring with the broom, slowly; at the hit stops and looks.
    const a = t * 0.02;
    const r = 7.5 + sin(t * 0.13) * 1.2;
    const p = W(L(MID[0] + cos(a) * r, sin(a) * r));
    const q = W(L(MID[0] + cos(a + 0.05) * r, sin(a + 0.05) * r));
    const sw = sin(t * 2.6) * 0.12;
    const pose = f.hit ? act("stand", t) : P({ hip: [-0.05, 0, 0.86], chest: [0.24, 0, 1.24], head: [0.36, 0, 1.46], hands: [[0.3, -0.05 + sw, 0.95], [0.42, 0.05 + sw, 0.66]] });
    return { at: p, face: f.hit ? towards(p, f.mid) : towards(p, q), pose, load: "broom", talks: false };
  }
  if (role === "trainer") {
    const a = t * 0.03;
    const p = W(L(MID[0] + cos(a) * 4.2, sin(a) * 4.2));
    return { at: p, face: towards(p, W(L(MID[0], 0))), pose: act(Math.floor(t / 5) % 3 ? "talk" : "point", t), load: null, talks: true };
  }
  if (role.startsWith("rest:")) {
    // old wrestlers on the skin between the hatch and the practice, watching
    const k = +role.slice(5);
    const p = W(L(MID[0] - 8, k ? 2.4 : -2.4));
    return { at: p, face: towards(p, f.mid), pose: act(f.hit ? "cheer" : "wait", t), load: null, talks: f.hit };
  }
  // train:<k>: pairs spread round the skin, practising slow holds and throws, then a rest.
  const k = +role.slice(6);
  const pair = Math.floor(k / 2);
  const side = k % 2;
  const a = (pair / 6) * TAU + 0.4;
  const c = W(L(MID[0] + cos(a) * 5.6, sin(a) * 5.6));
  const [cx, , cz] = toLocal(c);
  const u = (t + pair * 7.3) % 20;
  const th = a + 1.2 + u * 0.08;
  const d = u < 12 ? 0.9 : u < 16 ? 0.36 : 0.9;
  const sgn = side ? -1 : 1;
  const p = W(L(cx + sgn * cos(th) * d, cz + sgn * sin(th) * d));
  const q = W(L(cx - sgn * cos(th) * d, cz - sgn * sin(th) * d));
  const pose = u < 12 ? STANCE(t + side) : u < 16 ? GRAPPLE(t + side) : u < 17.5 && side ? RISE : act("talk", t);
  return { at: p, face: towards(p, q), pose, load: null, talks: u >= 17.5 };
}
// ── the way in from the city ─────────────────────────────────────────
/**
 * The crack in the skull's crown, where it rests on the spire's top drum: the way in from below (skull.ts: "the hatch
 * over the crack in the crown ... the way in from below comes up here"). One walks over the top drum's crown to the
 * bone, goes in at the crack, climbs up inside and comes out of the hatch. The door is the point of the crown beside
 * the bone (a body's room clear of it) nearest under the hatch. (The portal stair skull.ts draws up the drum's face
 * starts in the air over the brow, 1.7 m a step, so it is not used.) Null if there is no such point.
 */
let crackMade: { ground: string; at: P3; face: number; bone: P3 } | null | undefined;
export function crackDoor(): { ground: string; at: P3; face: number; bone: P3 } | null {
  if (crackMade !== undefined) return crackMade;
  crackMade = null;
  const k = ROCKS.find((r) => r.why === "carries the Skull");
  if (!k) return null;
  const bi = 3;
  const top = k.bodies[bi];
  const hatch = toWorld([HATCH_DOOR[0] - 0.5, ARENA.floor, HATCH_DOOR[1]], SKULL);
  let best: { d: number; at: P3; bone: P3 } | null = null;
  for (let r = 2; r < top.r * 1.1; r += 0.8)
    for (let j = 0; j < 72; j++) {
      const a = (j / 72) * TAU;
      const x = hatch[0] + sin(a) * r;
      const z = hatch[2] + cos(a) * r;
      const y = topAt(top, x, z);
      if (!Number.isFinite(y)) continue;
      const p: P3 = [x, y, z];
      const clear = (h: number) => bowlAt([x, y + h, z]);
      // a body's room: clear of the bone at the knees and the head, but the bone within a step of it
      if (clear(0.4) < 0.45 || clear(1.6) < 0.45 || clear(0.9) > 1.4) continue;
      const d = Math.hypot(x - hatch[0], z - hatch[2]);
      if (best && best.d <= d) continue;
      // the bone's nearest face: a little towards the hatch
      const l = d || 1;
      const bone: P3 = [x + ((hatch[0] - x) / l) * clear(0.9), y, z + ((hatch[2] - z) / l) * clear(0.9)];
      best = { d, at: p, bone };
    }
  if (!best) return null;
  crackMade = { ground: `${k.id}/${bi}`, at: best.at, face: Math.atan2(best.bone[0] - best.at[0], best.bone[2] - best.at[2]), bone: best.bone };
  return crackMade;
}
/** How far a point of the canyon is from the skull's bone. */
const bowlAt = (w: P3) => {
  const [x, y, z] = toLocal(w);
  return bowl(x, y, z);
};
/** The marks one walks to at the start of a role's stay (where its loop's walk ends), for the errand's footing. */
export const roleStart = (role: Role, t: number) => showAt(role, t).at;
export { mix };

/**
 * The Angler's Saucer: a lake on a cap, reed jetties out into it, stools that float beside the jetties, and Uncle,
 * whom nobody has landed. Everything about them is told here once: places.ts draws it, life/sites.ts seats the fishers.
 */
import { clamp, dice, TAU, turnGap, type V3 } from "./base";
import { RUNS } from "./glim";
import { capTop, waysNear } from "./net";
import { GREAT_CAPS } from "./plan";

const C = GREAT_CAPS.find((c) => c.form === "saucer")!;
export const LAKE = C.y + C.dome * 0.42;
export const LAKE_R = C.r * 0.72;
/** The seat of a stool over the water, and its float, on which the feet rest. */
export const SEAT = 0.58;
export const FLOAT = 0.15;
const at = (turn: number, r: number, across: number, y: number): V3 => [C.x + Math.sin(turn) * r + Math.cos(turn) * across, y, C.z + Math.cos(turn) * r - Math.sin(turn) * across];
const gap2 = (x: number, z: number, a: V3, b: V3): [number, number] => {
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1e-9));
  return [Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t), a[1] + (b[1] - a[1]) * t];
};
/** The bits of flume and of road that come over the Saucer at all, each with half its width. */
const OVERHEAD = [...RUNS.map((r) => ({ pts: r.pts, half: r.w / 2 })), ...waysNear(C.x, C.z, C.r + 3).map((w) => ({ pts: w.pts, half: Math.max(...w.w) / 2 }))].flatMap(({ pts, half }) =>
  pts.slice(1).flatMap((b, i) => {
    const a = pts[i];
    return Math.max(a[1], b[1]) > C.y - 1 && Math.min(a[1], b[1]) < C.y + 8 && gap2(C.x, C.z, a, b)[0] < C.r + half + 2 ? [{ a, b, half }] : [];
  }),
);
/** Whether somebody who stands or sits here keeps head and rod clear of the neighbour's hat, the flumes and the roads. */
const clear = (p: V3, room = 0.7): boolean => {
  if (GREAT_CAPS.some((c) => c !== C && Math.hypot(p[0] - c.x, p[2] - c.z) < c.r + 1 && p[1] < c.y + c.dome && p[1] + 2.4 > c.y - c.r * 0.5)) return false;
  for (const { a, b, half } of OVERHEAD) {
    const [d, y] = gap2(p[0], p[2], a, b);
    if (d < half + room && y > p[1] - 0.4 && y < p[1] + 2.6) return false;
  }
  return true;
};
const [NEAR, END, BOARDS] = [C.r * 0.785, C.r * 0.36, C.y + C.dome * 0.5];
/** Where a jetty has room from end to end: the four turns with most of it, well apart. */
const turns = (() => {
  const good: number[] = [];
  for (let k = 0; k < 90; k++) {
    const t = (k / 90) * TAU;
    let ok = true;
    for (let r = END; ok && r <= NEAR; r += 1.2) ok = clear(at(t, r, 0, BOARDS), 1.1);
    if (ok) good.push(t);
  }
  const out: number[] = [];
  for (const apart of [1.4, 1.1, 0.8])
    for (const t of good) if (out.length < 4 && out.every((q) => Math.abs(turnGap(q, t)) >= apart)) out.push(t);
  return out;
})();
/** The jetties: from the shore to their end, half as wide, and how high their boards lie. */
export const JETTY = { near: NEAR, end: END, half: 0.8, y: BOARDS, turns };
/** The stools: tied up along both sides of the jetties, a step from the boards. */
export const STOOLS = JETTY.turns.flatMap((turn, j) =>
  [0, 1, 2, 3, 4, 5].flatMap((k) => {
    const side = k % 2 ? 1 : -1;
    const r = JETTY.end + 0.6 + (k >> 1) * 3.6 + (k % 2) * 1.5 + dice(j * 7 + k) * 0.8;
    const p = at(turn, r, side * (JETTY.half + 0.78), LAKE);
    // the free places are those whose stool somebody has taken home to mend
    return dice(j * 13.7 + k * 3.1 + 2) < 0.2 || !clear(p) ? [] : [{ p, turn, r, side }];
  }),
);
/** How high the boards or the cap lie under a point of the Saucer. */
export const saucerTop = (d: number, turn: number) => {
  if (d > JETTY.end - 0.05 && d < JETTY.near + 0.3)
    for (const t of JETTY.turns) if (Math.cos(turn - t) > 0 && Math.abs(Math.sin(turn - t)) * d < JETTY.half + 0.02) return Math.max(JETTY.y, capTop(C, d, turn));
  return Math.max(capTop(C, d, turn), d < LAKE_R ? LAKE : 0);
};
export interface Fishing {
  p: V3;
  face: number;
  /** from the shore's edge where the road ends round to the jetty, out along its boards, and over onto the stool */
  via: V3[];
  seat?: boolean;
}
/** Where on the shore one can stand and cast. */
const SHORE = Array.from({ length: 60 }, (_, k) => (k / 60) * TAU).filter((t) => clear(at(t, C.r * 0.93, 0, capTop(C, C.r * 0.93, t))));
/** Where the k-th fishes who came up at `door`: of every four, three on stools and one on a jetty's end or the shore. */
export const fishing = (k: number, door: V3): Fishing => {
  const from = Math.atan2(door[0] - C.x, door[2] - C.z);
  // along the shore by the short way, or by the long one where the short one leads under the neighbour's hat
  const round = (gap: number): V3[] => {
    const n = Math.max(1, Math.ceil(Math.abs(gap) / 0.25));
    return Array.from({ length: n + 1 }, (_, i) => at(from + (gap * i) / n, C.r * 0.92, 0, 0));
  };
  const shore = (to: number): V3[] => {
    const gap = turnGap(from, to);
    const both = [round(gap), round(gap - Math.sign(gap || 1) * TAU)];
    const shut = both.map((l) => l.filter((p) => GREAT_CAPS.some((c) => c !== C && Math.hypot(p[0] - c.x, p[2] - c.z) < c.r + 0.6)).length);
    return both[shut[1] < shut[0] ? 1 : 0];
  };
  if (k % 4 !== 3) {
    const s = STOOLS[(k - Math.floor(k / 4)) % STOOLS.length];
    // out over the lake, away from the boards
    const face = s.turn + (s.side * Math.PI) / 2 + (dice(k + 5) - 0.5) * 0.7;
    return { p: [s.p[0], LAKE + SEAT, s.p[2]], face, via: [...shore(s.turn), at(s.turn, JETTY.near, 0, 0), at(s.turn, s.r, 0, 0)], seat: true };
  }
  const j = Math.floor(k / 4);
  if (j % 3 !== 2 || !SHORE.length) {
    const turn = JETTY.turns[j % JETTY.turns.length];
    const side = j % 2 ? 0.42 : -0.42;
    const r = JETTY.end + 0.4 + 0.9 * dice(j * 3 + 1);
    return { p: at(turn, r, side, JETTY.y), face: turn + Math.PI + side, via: [...shore(turn), at(turn, JETTY.near, side, 0)] };
  }
  const turn = SHORE[Math.floor(dice(j * 5 + 2) * SHORE.length)];
  return { p: at(turn, C.r * 0.93, 0, capTop(C, C.r * 0.93, turn)), face: turn + Math.PI, via: shore(turn).slice(0, -1) };
};
/** Uncle at a second: he goes round the middle of the lake, and now and then his back comes up. */
export const uncleAt = (t: number): { p: V3; face: number; tip: number; up: number } => {
  const way = (s: number): [number, number] => [Math.sin(s * 0.11) * C.r * 0.2 + Math.sin(s * 0.037) * C.r * 0.06, Math.cos(s * 0.083) * C.r * 0.2];
  const [x, z] = way(t);
  const [x1, z1] = way(t + 0.2);
  // once in twenty-six seconds, for about seven
  const u = (t / 26) % 1;
  const rise = u < 0.27 ? Math.sin((u / 0.27) * Math.PI) : 0;
  return { p: [C.x + x, LAKE - 0.75 + rise * 0.72, C.z + z], face: Math.atan2(x1 - x, z1 - z), tip: u < 0.27 ? Math.cos((u / 0.27) * Math.PI) * 0.35 : 0, up: rise };
};

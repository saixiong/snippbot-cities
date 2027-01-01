/**
 * Thunderfoot Station's two platforms, high over its square: who goes to see the train come in may go up one of
 * the round stairs from the street, step by step, and wait on a platform, at its edge or on a bench.
 *
 * The numbers are those `wonders.ts` draws the station with (the lead's of 28 Dec, 14:40), in the platform's own
 * directions (`platform()`). Each stair is drawn in a frame of its own: as it is for the near platform (x < 0),
 * turned half round for the far one. In that frame the stair's post stands at x -6.8, z `post` (5.6 near, 2.4
 * far); step i lies at (i / 26) of the way up (its top 0.24 higher), turned to pi/2 + (25 - i) * 0.42 round the
 * post, the box from 0.1 to 1.8 out; the lowest drawn are those at the street; the top step points onto the
 * landing (x -5.9 to -4.8, z post - 0.3 to post + 1, its top 0.25 over the platform's height); the platform's outer
 * rail (x -4.9) is open at z post + 0.35 to post + 0.9; the platform runs x -4.95 to -2.45, its top 0.35 over its
 * height, with benches at x -4.3 (z -5, 0, 5, 1.8 long, the seat 0.35 over the top) and lamps at x -4.7 (1.6 on
 * from each bench in the platform's own directions). Only sums; the checks hold these against the drawing.
 */
import { ground, platform, SPOT } from "../plan";

export type P3 = [x: number, y: number, z: number];
/**
 * Whether people go up, by the near platform's way and the far one's. `tests/sky-life-deck.test.ts` lists what the
 * drawing puts in each way and fails when this doesn't say whether that list is empty. On the frozen drawing
 * (28 Dec, 18:30) the far way is clear; on the near one the station's square floor (about 3.7) runs over the
 * stair's lowest steps (2.4 to 3.2), so they lie under it.
 */
export const DECK = { open: [false, true] as boolean[] };
export interface Way {
  /** the foot of the stair on the street: where the way from a door ends */
  foot: [number, number];
  /** from the foot up the stair and over the landing onto the platform: x, y, z, the feet on each step */
  up: P3[];
  /** where one waits: on the platform near its edge, or on a bench (`seat` is how high the seat is) */
  places: { at: P3; face: number; seat: number }[];
  /** the way from where the stair comes onto the platform to each place, past the benches' ends */
  to(i: number): P3[];
}
export interface Deck {
  /** the near platform's way up, and the far one's */
  ways: Way[];
}

const TURN = 0.42;
/** how far out from the post one walks: the middle of the steps, clear of the post and of the vault's legs */
const R = 1.0;
const BENCH_Z = [-5, 0, 5];

let made: Deck | null = null;
/** Both platforms and the ways up to them, in the city's directions. */
export function deck(): Deck {
  if (made) return made;
  made = { ways: [side(-1), side(1)] };
  return made;
}

function side(s: -1 | 1): Way {
  const p = platform();
  const st = SPOT.station;
  const [ct, sn] = [Math.cos(p.turn), Math.sin(p.turn)];
  const [cf, sf] = [Math.cos(st.face), Math.sin(st.face)];
  /** a point of the stair's frame (turned half round for the far platform) in the city's directions */
  const at = (fx: number, ly: number, fz: number): P3 => {
    const [lx, lz] = s < 0 ? [fx, fz] : [-fx, -fz];
    const [x1, z1] = [p.x + ct * lx + sn * lz, p.z - sn * lx + ct * lz];
    return [st.x + cf * x1 + sf * z1, st.y + ly, st.z - sf * x1 + cf * z1];
  };
  const way = (dx: number, dz: number) => {
    const [a, b] = [at(0, 0, 0), at(dx, 0, dz)];
    return Math.atan2(b[0] - a[0], b[2] - a[2]);
  };
  const post = s < 0 ? 5.6 : 2.4;
  const rise = (p.y + 0.2) / 26;
  const top = (i: number) => i * rise + 0.24;
  const turn = (i: number) => Math.PI / 2 + (25 - i) * TURN;
  const round = (a: number, y: number, r = R) => at(-6.8 + Math.sin(a) * r, y, post + Math.cos(a) * r);
  // The street at the post; the lowest step one steps onto from it.
  const [wx, , wz] = at(-6.8, 0, post);
  const street = ground(wx, wz) - st.y;
  let first = Math.min(0, -Math.ceil(-street / rise));
  while (top(first) < street + 0.05) first++;
  const foot = round(turn(first) + 0.75, street, 1.25);
  const up: P3[] = [];
  // On each step where it alone is under the feet (the next one up begins 0.02 before its middle), then up.
  // (Near the street the vault's leg comes within 0.8 of the post: closer to the post there.)
  for (let i = first; i < 26; i++) {
    const r = i < 1 ? 0.74 : i < 3 ? 0.74 + (i * (R - 0.74)) / 3 : R;
    up.push(round(turn(i) + 0.3, top(i), r));
    up.push(round(turn(i) + 0.02, top(i), r));
  }
  // Over the landing and through the opening in the rail onto the platform.
  const landing = p.y + 0.25;
  const deckY = p.y + 0.35;
  const gap = post + 0.62;
  up.push(at(-5.35, landing, gap));
  up.push(at(-4.75, deckY, gap));
  up.push(at(-4.0, deckY, gap));
  up.push(at(-3.3, deckY, gap));
  const places: Way["places"] = [];
  const toTrack = way(1, 0);
  // Standing near the edge, a little back from its gold line, on the side of the opening away from its bench.
  for (let z = -7.6; z <= gap - 1; z += 1.18) places.push({ at: at(-3.25 - ((Math.round(z * 10) % 3) * 0.12), deckY, z), face: toTrack, seat: 0 });
  const standing = places.length;
  // Two on each bench, facing the track.
  for (const b of BENCH_Z) for (const d of [-0.45, 0.45]) places.push({ at: at(-4.3, deckY, b + d), face: toTrack, seat: 0.35 });
  const to = (i: number): P3[] => {
    const pl = places[i];
    if (!pl.seat) return [pl.at];
    // Along the platform before the bench, then a step back to sit.
    const k = i - standing;
    const lz = BENCH_Z[Math.floor(k / 2)] + (k % 2 ? 0.45 : -0.45);
    return [at(-3.6, deckY, lz), pl.at];
  };
  return { foot: [foot[0], foot[2]], up, places, to };
}

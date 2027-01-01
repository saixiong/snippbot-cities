/**
 * The Long Laugh's sliders: by day, one after another, people sit in the trough at the pumps of the dusk arm's station
 * and slide nine times round the Tree down to the Still Heart. Each is somebody of the city's own kinds and looks, who
 * is outdoors only while sliding (they get on inside the station and off inside the Still Heart), with a reason like
 * everybody else.
 *
 * Positions are pure functions of the clock, like everyone's: where a slider is follows from when it set off.
 */
import { dice, far, type V3 } from "../base";
import { LAUGH } from "../laugh";
import { PEOPLE, type Person } from "./folk";

/** units of trough per clock hour once under way: about five times a walk */
export const SLIDE_SPEED = 1100;
/** in the great rain every slide is so many times as fast */
export const RUSH = 3;
/** how far it takes to get up to speed from sitting still at the pumps */
const GATHER = 40;
/** the first and the last to set off, in clock hours */
const FIRST = 8;
const LAST = 17;
const MANY = 44;

const pts = LAUGH.pts as readonly V3[];
const cum = new Float64Array(pts.length);
for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + far(pts[i - 1], pts[i]);
export const LAUGH_LENGTH = cum[cum.length - 1];

/** The point, the way on and the distance across of the trough's middle line at a distance down it. */
export const onLaugh = (d: number) => {
  const L = LAUGH_LENGTH;
  const x = Math.max(0, Math.min(L, d));
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (cum[m] <= x) lo = m;
    else hi = m;
  }
  const u = (x - cum[lo]) / (cum[hi] - cum[lo] || 1);
  const a = pts[lo];
  const b = pts[hi];
  const p: V3 = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  return { p, dx: (b[0] - a[0]) / l, dz: (b[2] - a[2]) / l };
};
/** How far down the trough one is, so long after setting off (clock hours): gathering speed, then steady. */
export const slidDown = (since: number) => {
  if (since <= 0) return 0;
  const tg = (2 * GATHER) / SLIDE_SPEED;
  return since < tg ? (SLIDE_SPEED * since * since) / (2 * tg) : GATHER + SLIDE_SPEED * (since - tg);
};
/** The clock hours a whole slide takes. */
export const SLIDE_HOURS = (() => {
  const tg = (2 * GATHER) / SLIDE_SPEED;
  return tg + (LAUGH_LENGTH - GATHER) / SLIDE_SPEED;
})();

export interface Slider {
  who: Person;
  /** when it sets off from the pumps */
  at: number;
  why: string;
}
const WHY = [
  "slides the Long Laugh from the pumps down to the Still Heart, nine times round the Tree, laughing the whole way",
  "slides the Long Laugh down to the Still Heart, for the ninth time this year and still shrieking at the drops",
  "takes the Long Laugh down to the Still Heart, which is quicker than the stairs and much louder",
  "slides the Long Laugh to the Still Heart with arms up, as the children say one must",
];
/** Their looks and kinds are borrowed from the city's own (never the same person twice at once: a new id and seed). */
export const SLIDERS: Slider[] = (() => {
  const young = PEOPLE.filter((p) => p.age !== "old");
  return Array.from({ length: MANY }, (_, k) => {
    const like = young[Math.floor(dice(k * 3.7 + 1.3) * young.length)];
    const seed = like.seed * 1.618 + k * 97.13;
    const who: Person = { ...like, id: 1_000_000 + k, seed, card: undefined, side: (dice(k * 5.1) - 0.5) * 0.8 };
    const at = FIRST + ((LAST - FIRST) * (k + dice(k * 2.3) * 0.6)) / MANY;
    return { who, at, why: WHY[k % WHY.length] };
  });
})();

/** The Laugh's station, its pumps and gates (glim comes in at laugh-in): closed or dry, nobody is let on. */
export const LAUGH_FEED = "laugh";
/** Where a slider is at a clock hour, or null when not on the slide (or when the Laugh has no glim: `open` false). */
export const sliderAt = (s: Slider, hour: number, open: boolean | ((started: number) => boolean) = true, pace = 1) => {
  const h = ((hour % 24) + 24) % 24;
  const since = h - s.at;
  if (since < 0 || since * pace > SLIDE_HOURS) return null;
  // the Laugh's gates: a slider who was let on rides to the bottom (machines.laughLets)
  if (!(typeof open === "function" ? open(s.at) : open)) return null;
  const d = slidDown(since * pace);
  const o = onLaugh(d);
  // in the middle of the trough, where its line is checked clear of everything (its edges may pass a street's headroom)
  const p: V3 = [o.p[0], o.p[1] + 0.05, o.p[2]];
  return { p, face: Math.atan2(o.dx, o.dz), d };
};

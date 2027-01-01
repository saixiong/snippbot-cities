/** The spire the skull is set into, in numbers only, so the plan can put it among the rocks. */
import { cos, dice, mix, sin, TAU, type P3 } from "./base";
import { BUTTRESS, flip, head, SEAT, SKULL, toLocal, toSkull, toWorld, type Place } from "./dragon";
import { mass, on } from "./stack";
import { crownAt, DEEP, gap, home, place, rock, type Body } from "./stone";

/** Which of the spire's masses carries the skull's crown. */
export const SPIRE_TOP = 3;
/** At most this share of a block round the crown lies in the bone: the rest shows (audit A15 allows a half). */
export const ONE_THIRD = 1 / 3;
/**
 * Inside the skull: in its bone, or in its hollow (the braincase under the arena). The bone alone is not enough: a block
 * set in the middle of the drum is hardly in the bone at all, because it stands up into the hollow of the crown.
 */
export const inSkull = (p: P3, s: Place = SKULL) => {
  const [ux, uy, uz] = flip(toLocal(p, s));
  return Math.min(toSkull(p, s), head(ux, uy, Math.abs(uz)));
};
/** The share of a mass's rock that lies inside the skull (its bone or its hollow), sampled through it. */
export const inBone = (b: Body, s: Place = SKULL) => {
  let [rock, bone] = [0, 0];
  for (let y = b.lo + 0.5; y <= b.top; y += 1.5)
    for (let a = 0; a < 12; a++)
      for (const f of [0.3, 0.75]) {
        const q = (a / 12) * TAU + f;
        const p = place(b, [sin(q) * b.r * f * 1.2, y, cos(q) * b.r * f * 1.2]);
        if (gap(b, p) >= 0) continue;
        rock++;
        if (inSkull(p, s) < 0) bone++;
      }
  return rock ? bone / rock : 0;
};
/** Of 16 points round a mass's foot (at 0.6 of its radius), how many have the crown of `under` beneath them. */
export const feetOn = (b: Body, under: Body) => {
  let n = 0;
  for (let j = 0; j < 16; j++) {
    const a = (j / 16) * TAU;
    const p = place(b, [sin(a) * b.r * 0.6, b.lo, cos(a) * b.r * 0.6]);
    const q = home(under, [p[0], under.top, p[2]]);
    const R = rock(under, q.a, Math.min(under.top, crownAt(under, q.a, 1)));
    if (q.r <= R && place(under, [0, crownAt(under, q.a, q.r / R), 0])[1] >= p[1] - 1.5) n++;
  }
  return n;
};
/**
 * Broad drums and a brow, a top drum whose crown takes the skull's crown, and blocks that rise round it so rock and bone
 * interlock; a buttress behind that the gripping horn goes into. In the canyon's terms.
 */
export function skullSpire(s: Place = SKULL, seed = 4100): Body[] {
  const seat = toWorld([SEAT.x, SEAT.deep, SEAT.z], s);
  const out: Body[] = [];
  const base = mass("bulge", seed, seat[0], seat[2], 64, DEEP, seat[1] * 0.5);
  out.push(base);
  const m2 = on(base, "drum", seed + 1, 56, seat[1] * 0.22, dice(seed) * TAU, 0.1, 0.02);
  out.push(m2);
  const brow = on(m2, "slab", seed + 2, 62, 11, dice(seed + 1) * TAU, 0.06, 0.01);
  out.push(brow);
  // The top drum stands where the skull's crown rests; its crown is higher than the skull's lowest point, so the bone
  // sits down in the rock.
  // As broad as the brow under it, and its flat faces evener than a free drum's, so that between the bone and its rim
  // there is room for the blocks (audit A15; at r 54 with its own faces the ring was 0 to 18 wide).
  const top = mass("drum", seed + 3, seat[0], seat[2], 62, brow.top - 1.5, seat[1] + 9 - (brow.top - 1.5));
  top.crown = { dome: 0.0, slope: 0.05, to: 0, rag: 0.12 };
  if (top.facets) top.facets.r = top.facets.r.map((r) => mix(r, 1, 0.6));
  out.push(top);
  // Blocks round the crown of the skull, round the back of the head, leaning in against the bone, each standing on the
  // top drum. Never towards the snout, which is free. (Audit A12: placed by the head's outline, four stood out over
  // nothing; A15: pulled onto the drum for that, five sank 62 to 92% into the bone and none showed.) Between the bone
  // and the drum's rim the ring is only 0 to 18 wide, and where the horns and the frill come down there is none: so
  // every way round is tried, each block as large as fits there, and nine are kept that don't crowd each other.
  const lo = top.top - 1.5;
  const c = toWorld([SEAT.x, 0, 0], s);
  const make = (i: number, x: number, z: number, size: number) => {
    const high = s.at[1] - 14 - lo + mix(-4, 6, dice(seed + i + 9));
    const b = mass(i % 3 === 1 ? "boulder" : "block", seed + 10 + i, x, z, size, lo, high);
    b.tilt = { a: Math.atan2(c[0] - x, c[2] - z), by: mix(0.06, 0.16, dice(seed + i + 7)), y: lo };
    return b;
  };
  const fits: { f: number; size: number; d: number; i: number }[] = [];
  for (let i = 0, f = 0.26 * Math.PI; f <= 1.74 * Math.PI; f += 0.035 * Math.PI, i++) {
    const dir: P3 = [-sin(f), 0, cos(f)];
    for (const size of [16, 13, 10.5, 8.5, 7, 5.5]) {
      const at = (d: number) => toWorld([SEAT.x + dir[0] * d, 0, dir[2] * d], s);
      // From as far out as its feet stay on the drum, in until it touches the bone; at most a third of it inside the
      // skull (bone or hollow), so the rest leans on the bone and shows.
      let d = 80;
      while (d > 10 && feetOn(make(i, at(d)[0], at(d)[2], size), top) < 13) d -= 1.5;
      let found = -1;
      for (; d > 10; d -= 1.5) {
        const share = inBone(make(i, at(d)[0], at(d)[2], size), s);
        if (share > ONE_THIRD) break;
        found = d;
        if (share > 0.08) break;
      }
      if (found > 0 && inBone(make(i, at(found)[0], at(found)[2], size), s) > 0.02) {
        fits.push({ f, size, d: found, i });
      }
    }
  }
  // The largest first, none crowding another; then round the head in order.
  const where = (q: { f: number; d: number }) => toWorld([SEAT.x - sin(q.f) * q.d, 0, cos(q.f) * q.d], s);
  const kept: typeof fits = [];
  for (const room of [0.95, 0.8, 0.65, 0.5, 0])
    for (const q of [...fits].sort((a, b) => b.size - a.size || a.f - b.f)) {
      if (kept.length >= 9 || kept.some((k) => k.f === q.f)) continue;
      const p = where(q);
      if (kept.every((k) => Math.hypot(where(k)[0] - p[0], where(k)[2] - p[2]) >= room * (k.size + q.size))) kept.push(q);
    }
  kept.sort((a, b) => a.f - b.f);
  for (const q of kept) {
    const p = where(q);
    out.push(make(q.i, p[0], p[2], q.size));
  }
  // The buttress behind, that the gripping horn goes into.
  const bw = toWorld([BUTTRESS.x, 0, BUTTRESS.z], s);
  const but = mass("bulge", seed + 30, bw[0], bw[2], 27, DEEP, s.at[1] + BUTTRESS.top - 14);
  out.push(but);
  out.push(on(but, "block", seed + 31, 20, 16, dice(seed + 32) * TAU, 0.12, 0.05));
  // Fallen blocks on the shoulders below.
  for (let i = 0; i < 5; i++) {
    const b = on(i < 3 ? m2 : base, i % 2 ? "boulder" : "block", seed + 40 + i, mix(5, 9, dice(seed + i + 20)), mix(6, 12, dice(seed + i + 30)), dice(seed + i + 40) * TAU, mix(0.7, 0.9, dice(seed + i + 50)), mix(0.1, 0.3, dice(seed + i + 60)), 0.8);
    out.push(b);
  }
  return out;
}

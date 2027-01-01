/** The Great Caps: each its own outline, its own skin and its own gills. */
import { clamp, mix, noise, smooth, TAU, type V3 } from "./base";
import { blend, type Grow, type RGB, rgb, tone } from "./mesh";
import { capTop } from "./net";
import { POOLS, slideNear, SLIDES, SPILL } from "./spill";
import { type Cap, capMid, CAPS, GREAT_CAPS, type GreatCap } from "./plan";

export interface Hat {
  x: number;
  y: number;
  z: number;
  r: number;
  /** height of the top over the rim, and how far down the gills hang */
  dome: number;
  deep: number;
  stalk: number;
  col: RGB;
  under: RGB;
  /** 0 plain, 1 spots, 2 rings, 3 rays, 4 marbled, 5 frilled */
  skin: number;
  seed: number;
  top?: (d: number, turn: number) => number;
  /** how many; 0: none are drawn */
  gills?: number;
  /** more on its skin, at a point of it */
  paint?: (p: V3, col: RGB) => RGB;
  lean?: [number, number];
}
/** The rim waves a little: no cap is a wheel. */
export const rimAt = (h: Hat, turn: number) => {
  const by = h.skin === 5 ? 0.09 : 0.035;
  return h.r * (1 + by * Math.sin(turn * (3 + (h.seed % 4)) + h.seed) + by * 0.6 * Math.sin(turn * (h.skin === 5 ? 13 : 7) + h.seed * 2));
};
export const hat = (g: Grow, h: Hat, size = 1) => {
  // enough sides that no cap shows flat faces, however small (#24, #27); the rings stay: rooms keep clear of their points
  const sides = Math.max(32, Math.round(clamp(h.r * 4, 32, 96) * size));
  const rings = Math.max(6, Math.round(clamp(h.r * 0.55, 6, 18) * size));
  const [lx, lz] = h.lean ?? [0, 0];
  const topY = h.top ?? ((d: number) => h.dome * (1 - (d / h.r) ** 2 * 0.98) ** 0.8);
  const paint = (u: number, v: number, p: V3): RGB => {
    const a = u * TAU;
    const n = noise(p[0] * 0.2 + h.seed, p[1] * 0.2, p[2] * 0.2);
    let c = tone(h.col, 0.86 + n * 0.22);
    if (h.skin === 1) {
      const s = noise(p[0] * 0.62 + h.seed * 3, 1, p[2] * 0.62);
      c = blend(c, blend(h.under, [1, 0.96, 0.85], 0.5), smooth(0.36, 0.46, s));
    }
    if (h.skin === 2) c = blend(c, h.under, smooth(0.35, 0.8, Math.sin(v * 21 + n * 1.5)) * 0.65);
    if (h.skin === 3) c = blend(c, h.under, smooth(0.2, 0.9, Math.sin(a * (10 + (h.seed % 5)) + n)) * smooth(0.15, 0.9, v) * 0.6);
    if (h.skin === 4) c = blend(c, h.under, smooth(-0.1, 0.3, noise(p[0] * 0.24, h.seed, p[2] * 0.24) + n * 0.4) * 0.55);
    // paler where it is still growing
    c = blend(c, h.under, smooth(0.86, 1, v) * 0.45);
    return h.paint ? h.paint(p, c) : c;
  };
  g.sheet(
    sides,
    rings,
    (u, v) => {
      const a = u * TAU;
      const d = v ** 0.85 * rimAt(h, a);
      return [h.x + Math.sin(a) * d + lx * (1 - v), h.y + topY((v ** 0.85) * h.r, a), h.z + Math.cos(a) * d + lz * (1 - v)];
    },
    // what is shaped in it (the Spill's pools) keeps its shape from afar, or the coarser skin would lie over the water
    { kind: "cap", round: true, flip: true, col: paint, ...(h.paint ? { far: [1, 1], dim: [2, 2] } : {}) },
  );
  // the rolled rim
  g.sheet(
    sides,
    3,
    (u, v) => {
      const a = u * TAU;
      const r = rimAt(h, a);
      const roll = Math.min(1.6, h.r * 0.07);
      const q = v * Math.PI;
      const d = r + Math.sin(q) * roll * 0.7;
      const e = topY(h.r, a);
      return [h.x + Math.sin(a) * d, h.y + e - (1 - Math.cos(q)) * roll * 0.9, h.z + Math.cos(a) * d];
    },
    { kind: "cap", round: true, flip: true, col: blend(h.col, h.under, 0.5) },
  );
  if (h.gills === 0) return;
  // gills like the ribs of a vault
  const ribs = h.gills ?? Math.round(clamp(h.r * 3, 18, 96) * size);
  const roll = Math.min(1.6, h.r * 0.07) * 1.8;
  g.sheet(
    ribs * 2,
    7,
    (u, v) => {
      const a = u * TAU;
      const i = Math.round(u * ribs * 2);
      const r = mix(rimAt(h, a) * 0.99, h.stalk * 0.9, v);
      const fin = (i % 2 ? 1 : -1) * Math.sin(Math.PI * clamp(v * 1.04 + 0.02)) * Math.min(1.5, h.r * 0.055);
      const y = topY(h.r, a) - roll - h.deep * smooth(0, 1, v) - fin;
      return [h.x + Math.sin(a) * r, h.y + y, h.z + Math.cos(a) * r];
    },
    { kind: "gill", round: true, flip: true, col: (u, v) => tone(h.under, Math.round(u * ribs * 2) % 2 ? mix(0.5, 0.28, v) : mix(1.0, 0.7, v)) },
  );
};
/** The Spill's skin: pale where it is always wet (round the pools and in them), dark under the slides. */
const spillSkin = (under: RGB) => (p: V3, col: RGB): RGB => {
  const [x, z] = [p[0] - SPILL.x, p[2] - SPILL.z];
  let c = col;
  for (const q of POOLS) {
    const d = Math.hypot(x - q.x, z - q.z) - q.r;
    c = blend(c, under, 0.62 * (1 - smooth(0.5, 1.5 + noise(p[0] * 0.5, 3, p[2] * 0.5) * 0.7, d)));
  }
  for (const line of SLIDES) c = tone(c, mix(0.72, 1, smooth(0.9, 1.9, slideNear(line, x, z)[0])));
  return c;
};
export const stalkAt = (r0: number, y: number) => mix(r0 * 1.5, r0, smooth(0, 24, y));
/** The hat of a great cap, and how finely it is drawn. */
export const greatHat = (c: GreatCap): [Hat, number] => {
  const under = rgb(c.under);
  const deep = c.form === "deep" ? c.r * 0.5 : c.r * 0.33;
  const top = (d: number, a: number) => capTop(c, d, a) - c.y;
  const skins = { bowl: 2, drum: 3, deep: 4, steps: 5, petals: 2, saucer: 4, nursery: 1, tent: 3 };
  const h: Hat = { x: c.x, y: c.y, z: c.z, stalk: c.stalk, col: rgb(c.col), under, seed: GREAT_CAPS.indexOf(c) * 7 + 3, r: c.r, dome: c.dome, deep, top, skin: skins[c.form] };
  if (c.form !== "steps") return [h, 1];
  // The Spill's ledges and beds lie where they are in the world, not where they would be on a cap without a frill;
  // and its skin is close-meshed enough to show them. As many gills as before.
  const real = (d: number, a: number) => top((d * rimAt(h, a)) / c.r, a);
  return [{ ...h, top: real, gills: Math.round(clamp(c.r * 3, 18, 96)), paint: spillSkin(under) }, 2.2];
};
export const greatCaps = (g: Grow) => {
  for (const [i, c] of GREAT_CAPS.entries()) {
    const under = rgb(c.under);
    const [h, size] = greatHat(c);
    const deep = h.deep;
    hat(g, h, size);
    g.spun(
      [c.x, -6, c.z],
      (v, a) => {
        const y = v * (c.y - deep * 0.7 + 6) - 6;
        return [stalkAt(c.stalk, y) * (1 + 0.05 * Math.sin(a * 7 + y * 0.05) + 0.6 * Math.exp(-(y + 6) / 5)) + 1.4 * smooth(c.y - deep - 6, c.y - deep * 0.7, y), y + 6];
      },
      26,
      18,
      { kind: "stalk", col: (_, v) => tone(blend(under, rgb("#d9c7a4"), 0.5), mix(0.5, 0.95, v)) },
    );
    // a torn veil hangs round the stalk of each
    const skirt = c.y - deep - 7;
    g.sheet(
      40,
      4,
      (u, v) => {
        const a = u * TAU;
        const r = c.stalk + 0.3 + v * c.stalk * 0.62;
        return [c.x + Math.sin(a) * r, skirt - v * v * 4.6 - (v === 1 ? Math.sin(a * 11) * 0.7 + noise(a * 3, i, 1) * 1.6 : 0), c.z + Math.cos(a) * r];
      },
      { kind: "gill", round: true, col: tone(under, 0.9) },
    );
  }
};
/** On which great cap a point lies, on its top or its gills: each is a place itself, not only what stands on it. Where one
 * grows in under another it is the one whose top is nearer. */
export const greatCapAt = ([x, y, z]: V3): string | null => {
  let [is, least]: [string | null, number] = [null, Infinity];
  for (const c of GREAT_CAPS) {
    const d = Math.hypot(x - c.x, z - c.z);
    const deep = c.form === "deep" ? c.r * 0.5 : c.r * 0.33;
    if (d > c.r * 1.06 || y < c.y - deep - 1) continue;
    const under = capTop(c, d, Math.atan2(x - c.x, z - c.z)) - y;
    if (under > -0.5 && Math.abs(under) < least) [is, least] = [c.id, Math.abs(under)];
  }
  return is;
};
/** How high over its rim the top of a lesser cap runs. */
export const capRise = (c: Cap, d: number) => {
  const t = clamp(d / c.r);
  if (c.habit === 3) return c.dome * (1 - t * t) + c.r * 0.02;
  if (c.habit === 1) return c.dome * Math.cos((t * Math.PI) / 2) ** 0.75;
  return c.dome * (1 - t * t * 0.98) ** 0.75;
};
export const hatOf = (c: Cap): Hat => {
  const m = capMid(c, c.y);
  return {
    ...{ x: m[0], y: c.y, z: m[2], r: c.r, dome: c.dome, stalk: c.stalk, seed: c.n + 11, skin: c.skin },
    ...{ col: rgb(c.col), under: rgb(c.under), top: (d: number) => capRise(c, d) },
    deep: c.r * (c.habit === 3 ? 0.62 : c.habit === 1 ? 0.16 : 0.27),
  };
};
/** All the hats of a lesser cap, each with how finely it is drawn: a tiered one has a smaller one grown through it. */
export const hatsOf = (c: Cap): [Hat, number][] => {
  const h = hatOf(c);
  if (c.habit !== 4) return [[h, 1]];
  const up = c.y + c.dome + c.r * 0.25;
  return [[h, 1], [{ ...h, y: up, r: c.r * 0.52, dome: c.r * 0.26, deep: c.r * 0.12, stalk: c.stalk * 0.7, seed: c.n + 5, top: undefined }, 0.8]];
};
/**
 * A hat cut open over a hall: its skin, its gills from the brim to the hall's ceiling and level over the hall, and the
 * flesh between them (the inside of both), so that a cut cap is full from its gills to its skin and not two shells with
 * the city between them. Without a hall (a smaller hat on top of another) its gills are as they are outside.
 */
export const cutHat = (g: Grow, h: Hat, size: number, hall?: { r: (turn: number) => number; ceil: number }) => {
  hat(g, hall ? { ...h, gills: 0 } : h, size);
  const sides = Math.max(32, Math.round(clamp(h.r * 4, 32, 96)));
  const [lx, lz] = h.lean ?? [0, 0];
  const topY = h.top ?? ((d: number) => h.dome * (1 - (d / h.r) ** 2 * 0.98) ** 0.8);
  const roll = Math.min(1.6, h.r * 0.07) * 1.8;
  const fin = Math.min(1.5, h.r * 0.055) * (hall ? 0.4 : 1);
  /** the underside at a turn, from the brim (v 0) to the stalk (v 1) */
  const under = (a: number, v: number, up: number): V3 => {
    const r = mix(rimAt(h, a) * 0.985, h.stalk * (hall ? 0.4 : 0.9), v);
    const brim = topY(h.r, a) - roll;
    const y = hall ? mix(brim, hall.ceil - h.y, smooth(rimAt(h, a), hall.r(a), r)) : brim - h.deep * smooth(0, 1, v);
    // (never up through the skin, which leans: over a point it is at least as high as this)
    const skin = topY(Math.min(h.r, r + Math.hypot(lx, lz) * (1 - r / h.r)), a);
    return [h.x + Math.sin(a) * r, h.y + Math.min(y + up * fin * Math.sin(Math.PI * clamp(v * 1.04 + 0.02)), skin - 0.22 + 0.06 * up), h.z + Math.cos(a) * r];
  };
  const col = (u: number, v: number) => tone(blend(h.under, [1, 0.95, 0.84], 0.45), 0.8 + 0.12 * v + 0.05 * Math.sin(u * TAU * 23 + v * 9));
  g.sheet(sides, 8, (u, v) => {
    const a = u * TAU;
    const d = v ** 0.85 * rimAt(h, a) * 0.985;
    return [h.x + Math.sin(a) * d + lx * (1 - v), h.y + topY(v ** 0.85 * h.r, a) - 0.07, h.z + Math.cos(a) * d + lz * (1 - v)];
  }, { kind: "stalk", round: true, col });
  g.sheet(sides, 7, (u, v) => under(u * TAU, v, 1.2), { kind: "stalk", round: true, col: (u, v) => tone(col(u, v), 0.92) });
  if (!hall) return;
  const ribs = Math.round(clamp(h.r * 6, 24, 72));
  g.sheet(ribs * 2, 7, (u, v) => under(u * TAU, v, Math.round(u * ribs * 2) % 2 ? -1 : 1), {
    ...{ kind: "gill", round: true, flip: true },
    col: (u, v) => tone(h.under, Math.round(u * ribs * 2) % 2 ? mix(0.5, 0.28, v) : mix(1.0, 0.7, v)),
  });
};
export const stalkR = (c: Cap, y: number) => {
  const t = clamp((y - c.foot) / (c.y - c.foot));
  return c.stalk * (1 + 0.75 * Math.exp(-t * 9) - 0.12 * Math.sin(t * Math.PI) + 0.5 * smooth(0.86, 1, t));
};
export const lesserCaps = (g: Grow) => {
  for (const c of CAPS) {
    const h = hatOf(c);
    for (const [k, size] of hatsOf(c)) hat(g, k, size);
    if (c.habit === 4) {
      // a second, smaller hat grew through the first
      const up = c.y + c.dome + c.r * 0.25;
      g.spun([h.x, c.y + c.dome * 0.7, h.z], (v) => [c.stalk * 0.8, v * (up - c.y - c.dome * 0.7)], 12, 2, { kind: "stalk", col: tone(h.under, 0.8) });
    }
    const top = c.y - h.deep * 0.6;
    g.sheet(
      14,
      9,
      (u, v) => {
        const y = mix(c.foot, top, v);
        const a = u * TAU;
        const m = capMid(c, y);
        const r = stalkR(c, y) * (1 + 0.05 * Math.sin(a * 5 + c.n));
        return [m[0] + Math.sin(a) * r, y, m[2] + Math.cos(a) * r];
      },
      { kind: "stalk", round: true, col: (_, v) => tone(blend(h.under, rgb("#cdb98f"), 0.5), mix(0.5, 1, v)) },
    );
  }
};
export const capHost = (id: string): GreatCap => GREAT_CAPS.find((c) => c.id === id)!;

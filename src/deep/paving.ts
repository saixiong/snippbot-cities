/**
 * What the floors are laid with. Nobody down here saws boards or cuts square tiles: trolls and most others
 * walk on the rock itself with its cracks, orcs on the heads of basalt columns, goblins on whatever plates
 * they found, and gnomes on the rings of the mushroom they live in.
 */
import { dice } from "./base";
import type { Base } from "./inside";
import { clip, type P2 } from "./shape";
import type { Folk } from "./stone";

export type Laid = "rock" | "heads" | "scrap" | "rings" | "hides" | "planks";
/** What a floor is really made of: planks only where the user asked for them. `stem` is a house in a
 * mushroom. */
export function laidWith(
  look: Base,
  folk: Folk,
  asked: boolean,
  stem: boolean,
): Laid {
  if (look === "planks" && asked) return "planks";
  if (look === "hides") return "hides";
  if (look === "plates") return folk === "troll" && !asked ? "rock" : "scrap";
  if (asked) return "rock";
  if (folk === "gnome" && !stem) return look === "slabs" ? "rock" : "scrap";
  return ({ goblin: "scrap", gnome: "rings", troll: "rock", orc: "heads" } as const)[folk]; // prettier-ignore
}
const COLOURS: Record<Laid, Record<Folk, readonly [string, string]>> = {
  rock: {
    ...{ goblin: ["#7c7264", "#696256"], gnome: ["#857a70", "#736a64"] },
    ...{ troll: ["#7d746b", "#6e665f"], orc: ["#6d6361", "#5d5556"] },
  },
  heads: {
    ...{ goblin: ["#605c5e", "#53504f"], gnome: ["#6c696f", "#5d5b62"] },
    ...{ troll: ["#6b686a", "#5d5a5c"], orc: ["#5f5a66", "#514c57"] },
  },
  scrap: {
    ...{ goblin: ["#7a5a4c", "#61695f"], gnome: ["#8f7d5a", "#6f706c"] },
    ...{ troll: ["#6d6764", "#5d5856"], orc: ["#625d60", "#514d50"] },
  },
  rings: {
    ...{ goblin: ["#a39680", "#8f836f"], gnome: ["#a28d7c", "#8c796b"] },
    ...{ troll: ["#a39680", "#8f836f"], orc: ["#a39680", "#8f836f"] },
  },
  hides: {
    ...{ goblin: ["#7c6650", "#6b5845"], gnome: ["#8a7564", "#786557"] },
    ...{ troll: ["#7c6a5a", "#6b5d50"], orc: ["#74564a", "#63493f"] },
  },
  planks: {
    ...{ goblin: ["#8a6342", "#79543a"], gnome: ["#8a6342", "#79543a"] },
    ...{ troll: ["#8a6342", "#79543a"], orc: ["#8a6342", "#79543a"] },
  },
};
export const coloursOf = (l: Laid, folk: Folk) => COLOURS[l][folk];

/** One piece of floor: its outline, which of the two colours, and how light. */
export interface Slab {
  pts: P2[];
  tone: 0 | 1;
  light: number;
  /** where a plate is screwed down */
  rivets: P2[];
}
const mixed = (a: P2, b: P2, t: number): P2 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
const GAP = 0.014;
type Cut = (p: P2) => number;
const cutBy = (pts: readonly P2[], cuts: readonly Cut[]): P2[] => {
  let out: P2[] = [...pts];
  for (const f of cuts) {
    if (!out.length) break;
    out = clip(out, f, mixed);
  }
  return out;
};
const right =
  (axis: 0 | 1, at: number): Cut =>
  (p) =>
    p[axis] - at - GAP;
const left =
  (axis: 0 | 1, at: number): Cut =>
  (p) =>
    at - p[axis] - GAP;

/** The pieces that cover an outline. `mid` is the middle of the whole floor, so that every part of it fits. */
export function paving(
  kind: Laid,
  pts: readonly P2[],
  mid: P2,
  seed: number,
): Slab[] {
  const out: Slab[] = [];
  const [x0, z0] = [0, 1].map((a) => Math.min(...pts.map((p) => p[a])));
  const [x1, z1] = [0, 1].map((a) => Math.max(...pts.map((p) => p[a])));
  const add = (cuts: Cut[], q: number, tone: 0 | 1, vary = 0.2) => {
    const got = cutBy(pts, cuts);
    if (got.length)
      out.push({ pts: got, tone, light: 1 - vary / 2 + dice(q) * vary, rivets: [] }); // prettier-ignore
    return got.length > 0;
  };
  if (kind === "planks") {
    const wide = 0.5;
    for (let n = Math.floor(x0 / wide); n * wide < x1; n++)
      add([right(0, n * wide), left(0, (n + 1) * wide)], seed + n * 3, (n & 1) as 0 | 1); // prettier-ignore
  } else if (kind === "scrap") {
    // Rows of plates, none as long as the next, each held by its corners.
    const wide = 1.15;
    for (let n = Math.floor(z0 / wide); n * wide < z1; n++) {
      let x = Math.floor(x0) - dice(seed + n * 4.7) * 2;
      for (let j = 0; x < x1; j++) {
        const q = seed + n * 7.3 + j * 3.1;
        const to = x + 0.9 + dice(q) * 1.9;
        const [za, zb] = [n * wide, (n + 1) * wide];
        const on = add([right(0, x), left(0, to), right(1, za), left(1, zb)], q + 1, dice(q + 2) > 0.55 ? 1 : 0, 0.32); // prettier-ignore
        if (on)
          for (const a of [x + 0.13, to - 0.13])
            for (const b of [za + 0.13, zb - 0.13])
              out[out.length - 1].rivets.push([a, b]);
        x = to;
      }
    }
  } else if (kind === "rings") {
    // Years of a stem, one round the other, split by its fibres.
    const far = Math.max(
      ...pts.map((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1])),
    );
    const [step, parts] = [0.62, 18];
    // A ring comes in by up to a tenth in places, so there is one more than would do for round ones.
    for (let n = 0; n * step * 0.9 < far; n++) {
      const wobble = (t: number, r: number) =>
        r * (1 + 0.05 * Math.sin(t * 3 + seed) + 0.03 * Math.sin(t * 5 + r));
      for (let j = 0; j < (n ? parts : 1); j++) {
        const [t0, t1] = [j, j + 1].map((i) => (i / parts) * Math.PI * 2);
        const tm = (t0 + t1) / 2;
        const [c, s] = [Math.cos(tm), Math.sin(tm)];
        const along: Cut = (p) => (p[0] - mid[0]) * c + (p[1] - mid[1]) * s;
        const side =
          (t: number, up: 1 | -1): Cut =>
          (p) =>
            up *
            ((p[1] - mid[1]) * Math.cos(t) - (p[0] - mid[0]) * Math.sin(t));
        const chord = Math.cos(Math.PI / parts);
        const [lo, hi] = [n, n + 1].map((i) => wobble(tm, i * step) * chord);
        const tone = (n & 1) as 0 | 1;
        if (n)
          add([(p) => along(p) - lo - GAP, (p) => hi - along(p) - GAP, side(t0, 1), side(t1, -1)], seed + n * 3.7 + j * 0.9, tone, 0.1); // prettier-ignore
        else {
          const round = Array.from({ length: parts }, (_, i): Cut => {
            const t = ((i + 0.5) / parts) * Math.PI * 2;
            const r = wobble(t, step) * chord;
            return (p) => r - (p[0] - mid[0]) * Math.cos(t) - (p[1] - mid[1]) * Math.sin(t); // prettier-ignore
          });
          add(round, seed, tone);
        }
      }
    }
  } else {
    // Cells round points: loose ones make cracked rock, even ones the six-sided heads of basalt.
    const wide = { rock: 1.25, heads: 0.92, hides: 1.75 }[kind];
    const loose = kind === "heads" ? 0.07 : 0.62;
    const deep = kind === "heads" ? wide * 0.866 : wide;
    const at = (i: number, j: number): P2 => [
      (i + (kind === "heads" && j & 1 ? 0.5 : 0) + (dice(seed + i * 5.3 + j * 9.7) - 0.5) * loose) * wide, // prettier-ignore
      (j + (dice(seed + i * 8.9 + j * 3.3 + 40) - 0.5) * loose) * deep,
    ];
    for (let i = Math.floor(x0 / wide) - 1; i <= x1 / wide + 1; i++)
      for (let j = Math.floor(z0 / deep) - 1; j <= z1 / deep + 1; j++) {
        const me = at(i, j);
        const cuts: Cut[] = [];
        for (let a = -2; a <= 2; a++)
          for (let b = -2; b <= 2; b++) {
            if (!a && !b) continue;
            const it = at(i + a, j + b);
            const [dx, dz] = [it[0] - me[0], it[1] - me[1]];
            const long = Math.hypot(dx, dz);
            cuts.push((p) => long / 2 - ((p[0] - me[0]) * dx + (p[1] - me[1]) * dz) / long - GAP); // prettier-ignore
          }
        const q = seed + i * 5.3 + j * 9.1;
        add(cuts, q, dice(q + 6) > 0.5 ? 1 : 0, kind === "hides" ? 0.1 : 0.24);
      }
  }
  return out;
}

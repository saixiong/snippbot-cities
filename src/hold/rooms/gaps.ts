/**
 * No great floor stays bare (review 15): the largest empty circle on a floor, from the grid of what is free after the
 * furniture went in, and what fills such a gap with something of the floor's own use. A hall may be wide, but no
 * stretch of empty floor in it is longer than `MOST_EMPTY` metres (4.5: a room of a house keeps no bare middle either, audit A29).
 */
import { STEP, type Grid } from "../layout";
import type { Kit } from "../kit";
import * as f from "./furnish";
import type { Hand } from "./furnish";
import type { FloorKind, Role } from "./roles";

/** The longest stretch of bare floor allowed, in metres: the diameter of the largest empty circle. */
export const MOST_EMPTY = 4.5;

/** The middle and radius (room units, metres) of the largest circle on free cells, touching nothing that is taken. */
export function emptiest(g: Grid): { x: number; z: number; r: number } | null {
  const { nx, nz, ok } = g;
  const d = new Float32Array(nx * nz);
  const BIG = 1e9;
  for (let n = 0; n < d.length; n++) d[n] = ok[n] ? BIG : 0;
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= nx || j >= nz ? 0 : d[j * nx + i]);
  const R2 = Math.SQRT2;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const n = j * nx + i;
      if (!d[n]) continue;
      d[n] = Math.min(d[n], at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + R2, at(i + 1, j - 1) + R2);
    }
  let best = -1;
  let bn = -1;
  for (let j = nz - 1; j >= 0; j--)
    for (let i = nx - 1; i >= 0; i--) {
      const n = j * nx + i;
      if (!d[n]) continue;
      d[n] = Math.min(d[n], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + R2, at(i - 1, j + 1) + R2);
      if (d[n] > best) [best, bn] = [d[n], n];
    }
  if (bn < 0) return null;
  const [x, z] = g.at(bn % nx, Math.floor(bn / nx));
  return { x, z, r: best * STEP };
}

const EATS = new Set<Role>(["tavern", "alehouse", "inn", "grandinn", "restaurant", "chophouse", "cookshop", "throne", "ballroom", "miners", "guard"]);
/**
 * Something of the floor's use at a gap's middle, `n` turning it a quarter now and then: tables and chairs where people
 * eat or meet, a pool where they bathe, stacked goods in a store, shelves and a desk among books, a bench where work is.
 */
export function filler(k: Kit, h: Hand, kind: FloorKind, role: Role, x: number, z: number, n: number) {
  const face = (n % 2) * (Math.PI / 2);
  const [c, s] = [Math.cos(face), Math.sin(face)];
  const P = (u: number, v: number): [number, number] => [x + u * c + v * s, z - u * s + v * c];
  const chairs = (w: number, d: number) => {
    for (const u of [-w / 3, w / 3])
      for (const v of [-1, 1]) {
        const [a, b] = P(u, v * (d / 2 + 0.35));
        f.chair(k, h, a, b, face + (v > 0 ? Math.PI : 0));
      }
  };
  if (kind === "bath") {
    f.bath(k, h, x, z, face, 3.2, 2.2);
    const [a, b] = P(0, 1.7);
    f.bench(k, h, a, b, face + Math.PI, 1.8);
  } else if (kind === "store" || kind === "cellar" || kind === "lift" || kind === "loft") {
    for (const [i, u] of [-0.9, 0, 0.9].entries()) {
      const [a, b] = P(u, 0);
      if (i % 2) f.barrel(k, a, b);
      else f.crate(k, a, b, face, 1);
    }
    const [a, b] = P(0, 0.9);
    f.sacks(k, h, a, b, 3);
  } else if (kind === "library" || kind === "study") {
    for (const v of [-0.5, 0.5]) {
      const [a, b] = P(0, v);
      f.bookcase(k, h, a, b, face + (v > 0 ? 0 : Math.PI), 1.8, 1.6);
    }
    const [a, b] = P(1.8, 0);
    f.desk(k, h, a, b, face, 1.2);
  } else if (kind === "work" || kind === "shopfloor") {
    f.workbench(k, h, x, z, face, 1.8, h.tier >= 1 ? "fine" : "wood");
    const [a, b] = P(1.4, 0.4);
    f.crate(k, a, b, face, 0.8);
  } else if (kind === "watch") {
    f.glass(k, h, x, z, face);
    const [a, b] = P(1.2, 0);
    f.crate(k, a, b, face, 0.8);
  } else if (kind === "beds" || kind === "bunks" || kind === "guests" || kind === "nursery" || kind === "dressing") {
    f.rug(k, h, x, z, face, 2.4, 1.6);
    f.chest(k, h, x, z, face);
    const [a, b] = P(1.0, 0);
    f.chair(k, h, a, b, face + Math.PI / 2);
  } else {
    // Where people eat or meet, or anywhere else: a long table with chairs round it.
    const w = EATS.has(role) || kind === "dining" || kind === "hall" ? 2.8 : 1.8;
    f.table(k, h, x, z, face, w, 0.9);
    chairs(w, 0.9);
    if ((kind === "hall" || role === "throne") && n % 4 === 0) {
      const [a, b] = P(w / 2 + 0.9, 0);
      f.banner(k, h, a, b, face, n % 2 ? "#4a3a90" : "#8a2a30");
    }
  }
}

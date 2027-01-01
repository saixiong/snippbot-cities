/** The colour a person shows from afar: what it wears. */
import type { Person } from "./folk";

const cache = new Map<number, number>();
export const colourOf = (p: Person) => {
  let c = cache.get(p.id);
  if (c === undefined) cache.set(p.id, (c = parseInt(p.look.wear.slice(1), 16)));
  return c;
};

import { glimColour } from "../flow";
/** A colour as one whole number, from three parts 0 to 1. */
export const hexOf = (c: readonly number[]) => (Math.round(Math.min(1, c[0]) * 255) << 16) | (Math.round(Math.min(1, c[1]) * 255) << 8) | Math.round(Math.min(1, c[2]) * 255);
export const rgbOf = (h: number): [number, number, number] => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
/** Glim on painted hands, on a lift's tendons: fresh white-gold, turquoise, violet, as the channels show it. */
export const GLIM = [hexOf(glimColour(0.95)), hexOf(glimColour(0.6)), hexOf(glimColour(0.3))];
/** Emberwings over a singer: rose and amber, company. */
export const EMBER = [0xff9a5a, 0xff7a8a, 0xffb347];

/** Afar only one colour shows: what they wear, lit by the orchid or beetle they wear with it, so a body stands out
 * from the moss of the road it walks. */
export const farColour = (p: Person) => {
  const w = rgbOf(parseInt(p.look.wear.slice(1), 16));
  const b = rgbOf(parseInt(p.look.bright.slice(1), 16));
  return hexOf([0, 1, 2].map((i) => Math.min(1, (w[i] * 0.45 + b[i] * 0.55) * 1.15)));
};

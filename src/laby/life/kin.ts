/**
 * The four kindreds of the Anwei, told apart by outline alone: a Bole is broad and slow under a moss cloak, a Cap is
 * round under a wide brim, a Reed is long and lean with webbed hands and a fin of hair, a Skein is small and quick with
 * silk streaming behind. One unit is about 2 m, so a grown Bole stands 0.92 high.
 */
import type { Kindred } from "../plan";

export interface Body {
  /** standing height to the crown of the head */
  tall: number;
  /** half the width of the shoulders and of the hips */
  shoulder: number;
  hip: number;
  /** how deep the chest is, against its width: 1 is round */
  round: number;
  /** thickness of arm and leg */
  limb: number;
  /** of the whole height: legs, and the head's radius */
  leg: number;
  head: number;
  /** a step's length, against height, how far the body rises in it and rolls from side to side */
  stride: number;
  bounce: number;
  roll: number;
  /** units per clock hour on a level way: the clock runs about sixty times faster than walking, at a minute an hour */
  speed: number;
  /** what makes the outline its own */
  wear: "cloak" | "brim" | "fin" | "streamers";
}
export const BODY: Record<Kindred, Body> = {
  bole: { tall: 0.92, shoulder: 0.18, hip: 0.14, round: 0.7, limb: 0.056, leg: 0.45, head: 0.084, stride: 0.62, bounce: 0.012, roll: 0.05, speed: 210, wear: "cloak" },
  cap: { tall: 0.8, shoulder: 0.14, hip: 0.16, round: 1, limb: 0.052, leg: 0.38, head: 0.088, stride: 0.55, bounce: 0.03, roll: 0.03, speed: 222, wear: "brim" },
  reed: { tall: 1.02, shoulder: 0.13, hip: 0.1, round: 0.6, limb: 0.04, leg: 0.53, head: 0.068, stride: 0.82, bounce: 0.01, roll: 0.015, speed: 255, wear: "fin" },
  skein: { tall: 0.66, shoulder: 0.1, hip: 0.085, round: 0.75, limb: 0.035, leg: 0.45, head: 0.082, stride: 0.7, bounce: 0.026, roll: 0.02, speed: 290, wear: "streamers" },
};
/** Skin from river clay to deep umber, with a faint grain like wood. */
export const SKINS = ["#b7825a", "#a06a45", "#8a5638", "#74472e", "#5e3a26", "#4a2e1f", "#c08f62", "#9a6440"];
/** What they wear is alive: moss, orchid, bark-silk, leaf. Each kindred leans to its own. */
export const WEAR: Record<Kindred, string[]> = {
  // moss, bark, ochre of dried leaf, rust lichen, deep fern, pale bast, mushroom-leather, plum of berry dye
  bole: ["#4f6b2e", "#7a5232", "#b08a3e", "#9a4a2a", "#2f5a4a", "#d8c8a0", "#6b7a3c", "#5a3a5a", "#8a6a4a", "#3e5a2a"],
  cap: ["#c2573e", "#d8913a", "#e0c39a", "#9a3f5a", "#2f8f88", "#b9a06a", "#e8b0a0", "#7a3a2a", "#f0d878", "#5a7ab0"],
  reed: ["#4f8a8a", "#7aa6a0", "#3c6670", "#a9b9a0", "#2d5560", "#6f9a7a", "#c8d8c0", "#5a6a8a", "#8aa04a", "#a07a5a"],
  skein: ["#e9d9b8", "#d6c0e0", "#f0c8a0", "#bfe0d8", "#e8a0a8", "#f4ecd0", "#a0c8f0", "#f0e080", "#c0a0d8", "#e0e8b0"],
};
/** What is worn about the neck or the head: orchid, beetle clasp, seed beads. */
export const BRIGHT = ["#e45d8a", "#f2c84b", "#8e5ad6", "#ff8a5c", "#46c2b0", "#f4f0e0"];

/** What somebody carries, and with how many hands. */
export type Load =
  | "none"
  | "basket" // on the head
  | "pole" // a yoke with two gourds
  | "bundle" // on the back
  | "bowl" // soup, in both hands
  | "rope" // a coil over the shoulder
  | "net"
  | "pod" // an empty runner pod, carried back up
  | "twine" // a grower's ball of twine and a knife of shell
  | "scroll" // a messenger's sealed leaf
  | "flower" // for coaxing a moth
  | "brush" // for washing a Mossback
  | "rod"
  | "pole-long" // a ferrier's pole
  | "wick"; // a lent beetle that glows when one goes the right way
export const TWO_HANDS: ReadonlySet<Load> = new Set(["bowl", "pole-long", "brush"]);

/** Six cuts of what one wears, so that ten of a kindred side by side are ten people. */
export const CUTS = ["cloak", "cape", "tunic", "apron", "sash", "shawl"] as const;
export type Cut = (typeof CUTS)[number];

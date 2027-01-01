/**
 * The nineteen named citizens of High Skerry, each dressed by hand from their own history (skerry.json):
 * one knows Mott by his cook's hat, Bramwick by his keys and Wystan by his storm-blown hair, without a label.
 * `lookOf` takes these over what the id would choose. `force` fixes the tailor's questions (`q(n)` in look.ts:
 * 30 the hairdo, 35 a beard, 36 an apron, 45 a hat, 55 an over-robe, 39 a cloak ...).
 */
import type * as THREE from "three";
import type { Wings } from "./look";

export interface Made {
  /** answers to the tailor's questions, by number */
  force?: Record<number, number>;
  skin?: string;
  hair?: string;
  coat?: string;
  second?: string;
  legs?: string;
  /** how tall against others of their people */
  tall?: number;
  wings?: Wings;
  standing?: number;
  /** what only they have: put with the tailor in the head, back or lap frame */
  extra?: (t: Put, b: { head: [number, number, number]; spine: number; belly: [number, number]; hip: number; wide: number }) => void;
}
type Put = (part: string, on: "head" | "back" | "lap", at: [number, number, number], size: [number, number, number], col: string | THREE.Color, turn?: [number, number, number]) => void;

const BRASS = "#d9a441";
const IRON = "#6a6a72";
/** A ring of keys at the right hip. */
const keys: Made["extra"] = (put, b) => {
  put("circlet", "back", [b.belly[0] * 1.05, -0.02, 0.02], [0.05, 0.05, 0.05], IRON, [0, 0, Math.PI / 2]);
  for (const a of [-0.3, 0, 0.3]) put("tool", "back", [b.belly[0] * 1.08, -0.05, 0.02 + a * 0.03], [0.012, 0.08, 0.006], BRASS, [a, 0, 0]);
};
/** Goggles pushed up on the forehead. */
const goggles: Made["extra"] = (put, b) => {
  const [hw, hh, hd] = b.head;
  for (const i of [-1, 1]) put("rim", "head", [i * hw * 0.4, hh * 0.62, hd * 0.82], [hw * 0.26, hw * 0.26, hw * 0.4], "#5a4a3a", [-0.6, 0, 0]);
  put("circlet", "head", [0, hh * 0.55, 0], [hw * 1.08, hw, hd * 1.08], "#3a2e26", [-0.35, 0, 0]);
};

export const NINETEEN: Record<string, Made> = {
  // Was a bridge guard below until the bridge got a machine: the guard's coat and cap, and the lift's keys.
  bramwick: {
    force: { 30: 0.02, 35: 0.9, 47: 0.8, 45: 0.9, 49: 0.1, 36: 0.1 },
    ...{ coat: "#2e3c5a", second: "#c8b48a", hair: "#8a8580", legs: "#2a2e3a" },
    extra: (put, b) => {
      keys(put, b);
      for (let i = 0; i < 4; i++) put("ball", "back", [0.03, 0.12 + i * 0.09, 0.15], [0.014, 0.014, 0.008], BRASS);
    },
  },
  // Lived through the dry summer: thrifty, plain grey-blue, one long plait, a rain cape and a dew jar at the belt.
  ysolde: {
    force: { 30: 0.65, 31: 0.9, 33: 0.9, 32: 0.1, 55: 0.1, 39: 0.1, 36: 0.9 },
    ...{ coat: "#6a7a8a", second: "#8a96a4", hair: "#9a9ea6", standing: 0.2 },
    extra: (put, b) => {
      put("mantle", "back", [0, b.spine * 0.98, 0], [b.wide * 1.15, b.spine * 0.55, b.belly[1] * 1.35], "#4e5a66");
      put("jar", "back", [-b.belly[0] * 1.1, -0.04, 0.02], [0.8, 0.8, 0.8], "#cfe8f4");
    },
  },
  // Fell into a bean bed and trusts beans: straw hat, a muddy apron, sleeves up, red hair in a knot.
  pim: {
    force: { 30: 0.05, 45: 0.1, 36: 0.9, 37: 0.9, 49: 0.9, 27: 0.9 },
    ...{ coat: "#6a8a4a", second: "#7a5a3a", hair: "#8a3e22", legs: "#5a4a34" },
    extra: (put, b) => put("flower", "head", [b.head[0] * 0.8, b.head[1] * 0.8, 0], [0.8, 0.8, 0.8], "#f0d040"),
  },
  // Copied the seed register by hand: formal dark green, a white collar, spectacles, short neat dark hair, a satchel.
  corvane: {
    force: { 30: 0.5, 37: 0.9, 38: 0.2, 55: 0.1, 39: 0.1, 33: 0.1, 36: 0.9 },
    ...{ coat: "#2e4a3a", second: "#e8e4da", hair: "#26232c", standing: 0.3 },
    extra: (put, b) => put("satchel", "back", [b.wide * 0.75, b.spine * 0.05, -b.belly[1] * 1.15], [0.9, 0.9, 0.7], "#6a5440", [0, Math.PI / 2 + 0.5, 0]),
  },
  // Saved the stove, not the barge: a cook's tall white hat, white apron, a great moustache.
  mott: {
    force: { 30: 0.02, 35: 0.45, 36: 0.9, 49: 0.1, 27: 0.9 },
    ...{ coat: "#e8e4da", second: "#f2efe6", hair: "#3e3229", skin: "#d8a080", legs: "#3a3a40" },
    extra: (put, b) => {
      const [hw, hh] = b.head;
      put("hat", "head", [0, hh * 0.55, 0], [hw * 1.0, hh * 1.5, hw * 1.0], "#f6f4ee");
      put("ball", "head", [0, hh * 2.1, 0], [hw * 1.15, hh * 0.45, hw * 1.15], "#f6f4ee");
    },
  },
  // Took the clock apart at six: leather apron, tools, goggles up, a long dark tail of hair.
  tamsin: {
    force: { 30: 0.7, 36: 0.9, 37: 0.1, 45: 0.1, 27: 0.9 },
    ...{ coat: "#8a4a2a", second: "#5a3e2a", hair: "#26222a", legs: "#3a3a40" },
    extra: (put, b) => {
      goggles(put, b);
      put("tail", "head", [0, b.head[1] * 0.3, -b.head[2] * 1.0], [b.head[0] * 0.34, b.head[1] * 3.4, b.head[0] * 0.34], "#26222a", [0.3, 0, 0]);
    },
  },
  // Sleeps within hearing of the engine: grey rim of hair, white whiskers, an engine man's dark overalls and a horn at the ear.
  aldous: {
    force: { 44: 0.9, 35: 0.9, 47: 0.3, 48: 0.1, 36: 0.9, 49: 0.1 },
    ...{ coat: "#3a3f48", second: "#4a3a2e", hair: "#a8a49c", legs: "#33363e" },
    extra: (put, b) => put("tail", "head", [b.head[0] * 1.05, 0, 0], [b.head[0] * 0.28, b.head[1] * 0.9, b.head[0] * 0.28], BRASS, [0, 0, 2.1]),
  },
  // Reads the sky with her eyes shut: glass wings, a gown of cloud-grey petals, pale blue hair falling long.
  linnet: {
    force: { 30: 0.3, 54: 0.9, 39: 0.5, 57: 0.2, 58: 0.6 },
    ...{ coat: "#a8c0d8", second: "#d8e4f0", hair: "#8aa8c8", wings: "glass" },
    extra: (put, b) => put("spyglass", "back", [b.belly[0] * 0.9, -0.01, 0.02], [0.35, 0.35, 0.35], BRASS, [0, 0, 1.4]),
  },
  // The old keeper of the tree, who remembers everyone: silver knot of hair, moth wings, bark and leaf, a little lantern.
  oona: {
    force: { 30: 0.6, 39: 0.9, 54: 0.5 },
    ...{ coat: "#6a5a3a", second: "#8ac07a", hair: "#a8a49c", wings: "moth", skin: "#e0c0a8" },
    extra: (put, b) => put("lantern", "back", [-b.belly[0] * 1.05, 0.0, 0.02], [0.32, 0.32, 0.32], "#2e2a28"),
  },
  // Moved into the teapot for one night, eleven years ago: a tea-red waistcoat and apron, leaf wings, round spectacles.
  hollis: {
    force: { 30: 0.1 },
    ...{ coat: "#a84a3a", second: "#e8dcc0", hair: "#6a4a2a", wings: "leaf", tall: 1.03 },
    extra: (put, b) => {
      const [hw, hh, hd] = b.head;
      for (const i of [-1, 1]) put("rim", "head", [i * hw * 0.38, hh * 0.08, hd * 1.0], [hw * 0.22, hw * 0.22, hw * 0.22], "#c8a050");
      put("bib fairy", "back", [0, 0, 0], [1.1, 1, 1.15], "#e8dcc0");
    },
  },
  // Found the shell on the edge and nobody came for it: a patched coat of two colours, a tall battered hat, pockets.
  marrow: {
    force: { 30: 0.4, 35: 0.4, 49: 0.9, 45: 0.1, 36: 0.1 },
    ...{ coat: "#6a4a6a", second: "#c8a050", hair: "#4a3226", legs: "#3e3a2e" },
    extra: (put, b) => {
      const [hw, hh] = b.head;
      put("hat", "head", [0, hh * 0.62, 0], [hw * 1.02, hh * 1.25, hw * 1.02], "#2e2a2e", [0.08, 0, 0.1]);
      for (const i of [-1, 1]) put("pouch", "back", [i * b.belly[0] * 0.95, b.spine * 0.25, b.belly[1] * 0.7], [0.06, 0.07, 0.04], i > 0 ? "#8a6a3a" : "#5a3a4a");
    },
  },
  // Winds the orrery and asked who built it: a night-blue robe of stars, a gold circlet with a stone, dark hair falling free.
  isaura: {
    force: { 30: 0.1, 33: 0.9, 32: 0.9, 55: 0.1, 39: 0.9, 37: 0.2 },
    ...{ coat: "#232a5a", second: "#c8b46a", hair: "#1e1c28", standing: 0.65 },
  },
  // Dived for lost rings: teal kerchief over her knot, sleeves up, a white apron, a towel on her shoulder.
  nerida: {
    force: { 30: 0.05, 45: 0.1, 36: 0.9, 37: 0.9, 27: 0.9 },
    ...{ coat: "#3a7a7a", second: "#f2efe6", hair: "#5b4030", legs: "#4a3a34" },
    extra: (put, b) => {
      const [hw, hh, hd] = b.head;
      put("hood", "head", [0, hh * 0.2, -hd * 0.05], [hw * 1.16, hh * 1.04, hd * 1.16], "#2a8a8a");
      put("mantle", "back", [b.wide * 0.35, b.spine * 0.98, 0], [b.wide * 0.55, b.spine * 0.4, b.belly[1] * 1.3], "#f6f4ee", [0, 0, -0.2]);
    },
  },
  // Huge and shy, mended one pipe and heard a G: a stoker's leather apron, a dark beard, the biggest man in the city.
  brom: {
    force: { 30: 0.02, 35: 0.9, 47: 0.4, 36: 0.9, 45: 0.1, 27: 0.9 },
    ...{ coat: "#4a4038", second: "#5a3e2a", hair: "#26222a", tall: 1.12, legs: "#2e2a2a" },
  },
  // Carried plates up nine floors, now only the list: a wine-red over-robe with gold, red-gold hair half up, a stone on her brow.
  celestine: {
    force: { 30: 0.85, 33: 0.9, 32: 0.9, 55: 0.95, 56: 0.9, 39: 0.1 },
    ...{ coat: "#e8dcc8", second: "#c8a050", hair: "#9a5a2e", standing: 0.8 },
  },
  // Happiest when the ship rolled: a cook's white jacket, a red kerchief knotted on his head.
  dorian: {
    force: { 30: 0.02, 35: 0.1, 36: 0.9, 49: 0.1, 27: 0.9 },
    ...{ coat: "#f0ece4", second: "#f2efe6", hair: "#3a2a22", legs: "#2e3440" },
    extra: (put, b) => {
      const [hw, hh, hd] = b.head;
      put("hood", "head", [0, hh * 0.24, -hd * 0.04], [hw * 1.18, hh * 1.04, hd * 1.18], "#b03a32");
      put("ball", "head", [0, hh * 0.1, -hd * 1.05], [hw * 0.25, hw * 0.2, hw * 0.2], "#b03a32");
    },
  },
  // Caught the storm in a jam jar: a long driver's coat, goggles, grey hair blown back.
  wystan: {
    force: { 30: 0.3, 35: 0.4, 45: 0.1, 49: 0.1 },
    ...{ coat: "#5a3a2a", second: "#8a6a4a", hair: "#9a968e", legs: "#3a3430", standing: 0.6 },
    extra: (put, b) => {
      goggles(put, b);
      put("tails", "lap", [0, 0, -b.belly[1] * 0.9], [b.belly[0] * 1.3, b.hip * 0.7, 0.02], "#5a3a2a");
      for (let i = 0; i < 5; i++) put("lock", "head", [(i - 2) * b.head[0] * 0.35, b.head[1] * 0.4, -b.head[2] * 0.95], [b.head[0] * 0.3, b.head[1] * 1.8, b.head[2] * 0.2], "#9a968e", [1.25, 0, (i - 2) * 0.12]);
    },
  },
  // The last of the Argents, who opened the gates: ivory and silver, a long night-blue cloak, a gold diadem, pale gold hair.
  philippa: {
    force: { 30: 0.1, 33: 0.9, 32: 0.9, 55: 0.95, 56: 0.25, 39: 0.9, 40: 0.3 },
    ...{ coat: "#ece6da", second: "#c8cce0", hair: "#c8b88a", standing: 1 },
  },
  // Has kept the castle thirty years and never climbed past the third window: dark grey, a silver chain of office, keys.
  ambrose: {
    force: { 30: 0.5, 38: 0.1, 33: 0.1, 55: 0.1, 39: 0.9, 40: 0.0 },
    ...{ coat: "#3a3a46", second: "#8a8e98", hair: "#a8a49c", standing: 0.7 },
    extra: (put, b) => {
      keys(put, b);
      put("circlet", "back", [0, b.spine * 0.9, 0.02], [b.wide * 0.62, 0.05, b.belly[1] * 1.15], "#d8dce4", [0.35, 0, 0]);
    },
  },
};

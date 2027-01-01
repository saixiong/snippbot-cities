/**
 * The four peoples, each with a body of its own: they are told apart by their outline alone. Humans are square and wrapped;
 * dwarves half as high and as wide as a door, with a beard like a spade; gnomes are thin, all ears, hands and hair that stands
 * up; snow elves long, narrow and swept back, in cloth that hangs to the ground. Class is in the cloth, the load and the pace.
 *
 * Colours are not in the mesh. Four parts of every body are painted per person (`dyesOf`): the coat, its trim and hat, the
 * hair and the skin. The mesh marks them with key colours (only red, only blue, only green, red and green alike), whose
 * brightness is the shade, and the shader puts in the person's own colours from a texture (`Batch` in `crowd.ts`). So a
 * crowd of a thousand has a thousand coats and still only one mesh for each cut of clothes.
 */
import * as THREE from "three";
import { choose, dice } from "./base";
import { Kit, type Stuff, type V3 } from "./kit";
import type { Folk } from "./land";
import { shade } from "./rock";

/** What somebody has on, by where they stand in the world, and what they have in their hands. */
export type Dress = "work" | "apron" | "mine" | "coat" | "robe" | "guard" | "royal" | "bath" | "fight" | "ride" | "fur";
export type Load =
  | "none" | "sack" | "crate" | "ore" | "yoke" | "basket" | "halberd" | "hammer" | "pick" | "broom" | "papers" | "cane"
  | "bale" | "satchel" | "pole" | "tray" | "sword" | "wood" | "tools" | "chest" | "rake" | "book" | "rope" | "cart" | "cup" | "saw"
  // what the streets of Northhold carry besides
  | "shovel" | "sled" | "ice" | "coal" | "logs" | "lantern" | "towels" | "pot" | "can" | "crystal" | "hides" | "bread" | "hay"
  | "letters" | "banner" | "flag" | "child" | "bucket" | "timber" | "emptysack" | "emptybasket" | "emptycrate" | "cheer";
export interface Look {
  folk: Folk;
  dress: Dress;
  load: Load;
  /** picks colours and small differences */
  tone: number;
  pose?: "stand" | "sit" | "lie";
  /** which cut of hat, hood and coat, 0 to 3; when it is missing it comes from `tone` */
  cut?: number;
}
/** Which part of a body a point belongs to, for the shader. `ground`: what lies on the ground, as a sledge's runners. */
const LIMB = { body: 0, legL: 1, legR: 2, armL: 3, armR: 4, head: 5, work: 6, ground: 9 } as const;
/** How each people walks, for the shader (`hinge.w`): 0 is a beast. */
export const FOLK_CODE: Readonly<Record<Folk, number>> = { human: 1, dwarf: 2, gnome: 3, elf: 4 };
/**
 * Each people's own way of walking, beside the stride (`walkStride` in `life.ts`): how far it rocks from foot to foot
 * (radians), how high it bobs (units), how far its arms swing (a share of a human's).
 */
export const MANNER: Readonly<Record<Folk, { roll: number; bob: number; arms: number }>> = {
  human: { roll: 0.02, bob: 0.028, arms: 1 },
  dwarf: { roll: 0.075, bob: 0.018, arms: 0.55 },
  gnome: { roll: 0.17, bob: 0.022, arms: 1.35 },
  elf: { roll: 0.006, bob: 0.01, arms: 0.4 },
};

interface Body {
  /** from the ground to the crown, in units: a unit is two metres */
  high: number;
  leg: number;
  /** half as wide as the shoulders, and how deep */
  half: number;
  deep: number;
  head: number;
  arm: number;
  skin: readonly string[];
  hair: readonly string[];
}
export const BODY: Readonly<Record<Folk, Body>> = {
  human: { high: 0.92, leg: 0.4, half: 0.135, deep: 0.1, head: 0.082, arm: 0.35, skin: ["#e0b090", "#b98360", "#8a5c42", "#f0c8a8", "#6a4634", "#d0a080"], hair: ["#5a3a26", "#2c2420", "#a87848", "#8a8a88", "#c8a060", "#7a3a22", "#1c1814"] },
  dwarf: { high: 0.66, leg: 0.2, half: 0.19, deep: 0.155, head: 0.098, arm: 0.32, skin: ["#d89a78", "#b8785a", "#c88a6c", "#a86a50", "#e0aa88"], hair: ["#b0542a", "#4a3428", "#c8a058", "#c8c4bc", "#7a3a20", "#e07a3a", "#2a2220"] },
  gnome: { high: 0.55, leg: 0.21, half: 0.075, deep: 0.065, head: 0.088, arm: 0.26, skin: ["#e8b890", "#c89470", "#a87450", "#f0c8a0", "#d8a080"], hair: ["#e87a3a", "#f0d070", "#7a5ac0", "#3a9a8a", "#d8486a", "#f0f0e8", "#5a8ae0"] },
  elf: { high: 1.08, leg: 0.5, half: 0.11, deep: 0.075, head: 0.074, arm: 0.42, skin: ["#c8d4e8", "#a8b8d8", "#e0e4f0", "#8a9cc4", "#b8c8e0"], hair: ["#f0f4ff", "#c0d8f0", "#9ab0d8", "#d8d0f0", "#e8e0d0", "#a8c0c8"] },
};
/** The colours a coat and its trim come in, by what one wears. Uniforms keep few; the rest have many. */
const WEAR: Record<Dress, { main: readonly string[]; more: readonly string[] }> = {
  work: {
    main: ["#7a5a3c", "#6a6a48", "#8a6a50", "#5a5a5e", "#74503e", "#4a5a4a", "#6a4a5a", "#5a6a7a", "#8a7a5a", "#5e4a3a", "#7a6a6a", "#4a4a3a", "#8a5a3a", "#3e5060"],
    more: ["#a89068", "#8a8070", "#b08a58", "#c8b898", "#6a7a8a", "#a85a3a", "#7a8a5a", "#d8c8a0", "#9a6a8a"],
  },
  apron: { main: ["#6a4a38", "#4f5a5e", "#7a4438", "#5a5a40", "#3e4a5a", "#6a5a4a", "#7a6048"], more: ["#d8c8a4", "#8a5a34", "#c8c0b0", "#e0d8c0", "#a8784a"] },
  mine: { main: ["#5a4c42", "#4a5058", "#6a5240", "#4a4038", "#5a5a50", "#3e4248"], more: ["#c8a058", "#3a3634", "#8a6a3a", "#6a6a60"] },
  coat: {
    main: ["#8a3a36", "#2f5a78", "#4a6a42", "#6a4478", "#a8742f", "#3a4a6a", "#7a2a3a", "#2a6a6a", "#8a5a2a", "#5a3a2a", "#4a3a6a", "#9a6a4a", "#3a5a3a", "#6a2a2a", "#2a3a5a", "#7a6a3a"],
    more: ["#e8dcc0", "#d8b468", "#c8c0b0", "#a89880", "#f0ece8", "#8a7a6a", "#c8a8a0", "#b0c0c8"],
  },
  robe: {
    main: ["#1f6a78", "#7a2a5a", "#c8963a", "#3a3a80", "#e8e0ec", "#1f7a5a", "#5a2a7a", "#a83a3a", "#2a4a8a", "#d8c8e8", "#4a7a9a", "#8a6aa8"],
    more: ["#f4eee0", "#e0b060", "#c8d0dc", "#f0d8e0", "#a8e0f0", "#e8c890"],
  },
  guard: { main: ["#8a2a30", "#7a2830", "#8e2e34"], more: ["#8a929e", "#a8b0ba", "#9aa2ac"] },
  royal: { main: ["#4a3a90", "#54429c", "#4e3e96"], more: ["#c8d0dc", "#e0b868", "#d0d8e4"] },
  bath: { main: ["#f0ece4", "#dce8ec", "#e8e0d4", "#d8e4e0"], more: ["#8fc8c4", "#e0a8b0", "#a8c8e8", "#e8d090"] },
  fight: { main: ["#a87a4a", "#8a6a50", "#9a7058", "#7a6048"], more: ["#c8504a", "#3a7a9a", "#d8a040", "#5a9a5a"] },
  ride: { main: ["#3a5a7a", "#8a5a30", "#4a6a5a", "#6a4a3a", "#2a4a6a"], more: ["#e8dcc0", "#c8a058", "#d8d0c0", "#a0b0c0"] },
  fur: {
    main: ["#8a6a4a", "#6a5a4a", "#a88a6a", "#5a4a3a", "#c8b8a0", "#7a6a5a", "#9a7a5a", "#4a3e34", "#b8a890", "#6a5040"],
    more: ["#e8e0d0", "#c8b8a0", "#f0ece4", "#a89070", "#d8c8b0", "#8a7a6a"],
  },
};
/** What each people likes on top of what its work makes it wear: a few colours more for its coats. */
const TASTE: Record<Folk, readonly string[]> = {
  human: ["#6a3a2a", "#3a5a3a", "#2a4a6a", "#8a6a3a"],
  dwarf: ["#7a2a1a", "#8a5a1a", "#5a3a1a", "#6a6a2a"],
  gnome: ["#2a8a8a", "#d87a2a", "#8a3a9a", "#c8a82a", "#3a7ad8"],
  elf: ["#c8d8f0", "#8aa8d0", "#e8eef8", "#6a8ab8", "#b8c8e0"],
};
const UNIFORM: ReadonlySet<Dress> = new Set(["guard", "royal", "bath"]);
/** The four key colours: the shader swaps them for a person's own. Their brightness is the shade. */
const MAIN = "#ff0000";
const MORE = "#0000ff";
const HAIR = "#00ff00";
const SKIN = "#ffff00";
const STEEL = "#c0c8d2";
const WOOD = "#8a6238";
const BRASS = "#d8a24e";
const ICE = "#bfe4f4";
/** A pointed or round stump along a line, thick at one end and thin at the other. */
const limb = (k: Kit, a: V3, b: V3, r0: number, r1: number, col: string, n = 6) => k.tube("plain", [a, b], [r0, r1], col, n);
/** Which cut somebody wears. */
export const cutOf = (l: Look) => (l.cut ?? Math.abs(Math.floor(l.tone))) % 4;

/** Draws somebody who looks along +z. `mark` says which limb what follows belongs to, and where it hangs. */
function draw(k: Kit, l: Look, mark: (limb: number, y: number, z: number) => void) {
  const { folk, dress, load } = l;
  const b = BODY[folk];
  const cut = cutOf(l);
  const q = (n: number) => dice(cut * 7.13 + n + FOLK_CODE[folk] * 0.37);
  const [main, more, skin, hair] = [MAIN, MORE, SKIN, HAIR];
  const sit = l.pose === "sit";
  const hip = b.leg;
  const neck = b.high - b.head * 2.1;
  const sh = neck - b.head * 0.25;
  const long = dress === "robe" || dress === "bath" || (folk === "elf" && dress !== "guard" && dress !== "royal" && dress !== "fight");
  const boots = dress === "bath" ? skin : dress === "robe" ? more : dress === "fur" ? "#4a3a30" : "#3a2e28";

  // Legs: to the knee, and from there down, so that somebody can sit.
  for (const [i, s] of [-1, 1].entries()) {
    mark(i ? LIMB.legR : LIMB.legL, hip, 0);
    const x = s * b.half * 0.48;
    const r = folk === "dwarf" ? 0.072 : folk === "gnome" ? 0.026 : folk === "elf" ? 0.036 : 0.048;
    const trousers = dress === "guard" || dress === "royal" ? "#3a3f4a" : shade(main, 0.62);
    if (sit) {
      limb(k, [x, hip, 0], [x, hip - 0.02, b.leg * 0.55], r * 1.15, r, long ? main : trousers);
      limb(k, [x, hip - 0.02, b.leg * 0.55], [x, hip - b.leg * 0.52, b.leg * 0.55], r, r * 0.9, long ? main : trousers);
      k.box("plain", x, hip - b.leg * 0.58, b.leg * 0.6, r * 2, r * 1.3, r * 3.6, boots);
    } else {
      limb(k, [x, hip + 0.02, 0], [x, b.leg * 0.42, 0.006], r * 1.2, r, trousers);
      // Fur boots are wide at the top; a gnome's shoes curl up at the toe.
      limb(k, [x, b.leg * 0.46, 0.006], [x, 0.03, 0], r * (folk === "dwarf" ? 1.25 : dress === "fur" ? 1.45 : 1.12), r * 1.05, boots);
      k.box("plain", x, 0, r * 0.7, r * 2.1, r * 1.3, r * (folk === "gnome" ? 5.4 : folk === "dwarf" ? 2.7 : 3.8), boots);
      if (folk === "gnome") limb(k, [x, r * 0.6, r * 3.2], [x, r * 2.4, r * 3.9], r * 0.6, 0.002, boots, 4);
    }
  }
  mark(LIMB.body, 0, 0);
  // Trunk, and what hangs from the belt: a skirt of the coat, a robe to the ground, or nothing.
  const [w, d] = [b.half, b.deep];
  const ring = (y: number, f: number, g = f, z = 0): V3[] =>
    Array.from({ length: 8 }, (_, i) => {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      return [Math.sin(a) * w * f * 1.06, y, Math.cos(a) * d * g * 1.06 + z];
    });
  const skin_ = (rings: V3[][], col: (i: number, j: number) => string) => {
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0; j < 8; j++) {
        const n = (j + 1) % 8;
        k.quad("plain", [rings[i][j], rings[i][n], rings[i + 1][n], rings[i + 1][j]], col(i, j));
      }
    k.lid("plain", rings[rings.length - 1], col(rings.length, 0));
  };
  // A fur coat makes everybody rounder; a cloak hangs from the shoulders of some.
  const wrap = dress === "fur" ? 1.18 : dress === "coat" && cut === 2 ? 1.08 : 1;
  const belly = (folk === "dwarf" ? 1.12 : folk === "elf" ? 0.72 : 0.92) * wrap;
  const steel = dress === "guard" || dress === "royal";
  skin_([ring(hip - 0.03, belly * 0.98), ring(hip + (sh - hip) * 0.4, belly), ring(sh - 0.03, wrap), ring(sh + 0.03, 0.62 * wrap)], (i) => (steel && i > 0 ? (i === 1 ? shade(more, 0.9) : more) : i === 0 ? shade(main, 0.9) : main));
  k.hoop("plain", 0, hip + 0.03, 0, w * belly * 0.94, 0.022, dress === "robe" ? BRASS : "#3a2a1e", false, 8);
  if (!sit) {
    const drop = long ? (folk === "elf" ? 0.05 : hip * 0.14) : dress === "fur" ? hip * 0.3 : dress === "coat" || dress === "guard" || dress === "royal" ? hip * (cut === 1 ? 0.25 : 0.5) : dress === "mine" || dress === "fight" ? hip * 0.86 : hip * 0.66;
    const flare = (folk === "elf" ? 1.35 : folk === "dwarf" ? 1.22 : 1.25) * wrap;
    const trail = folk === "elf" ? -0.09 : 0;
    skin_([ring(drop, flare, flare * 1.25, trail), ring(hip + 0.03, belly * 1.02)], (_, j) => shade(main, j % 2 ? 0.78 : 0.88));
    if (dress === "fur") k.hoop("plain", 0, drop + 0.01, trail * 0.5, w * flare * 1.08, 0.026, more, false, 8);
  }
  if (dress === "apron") k.lid("plain", [[-w * 0.7, hip * 0.55, d * 1.32], [w * 0.7, hip * 0.55, d * 1.32], [w * 0.6, sh - 0.06, d * 1.14], [-w * 0.6, sh - 0.06, d * 1.14]], more);
  if (dress === "coat" || dress === "robe" || dress === "fur") {
    // A fur collar: how much fur is how much money.
    const fur = dress === "robe" ? 0.05 : dress === "fur" ? 0.055 : 0.034;
    k.hoop("plain", 0, sh + 0.02, 0, w * 0.72 * wrap, fur, dress === "robe" ? "#f0ece8" : more, false, 10);
    k.beam("plain", [0, sh, d * 1.05 * wrap], [0, hip, d * 1.12 * wrap], 0.012, more, 3);
  }
  // A cloak from the shoulders to the knees, for some in coats and every second elf: seen from behind it is a long shape.
  if (!sit && ((dress === "coat" && cut === 2) || (folk === "elf" && cut % 2 === 0 && !steel && dress !== "bath" && dress !== "fight"))) {
    const low = folk === "elf" ? 0.08 : hip * 0.45;
    k.lid("plain", [[-w * 1.15, sh + 0.02, -d * 0.6], [w * 1.15, sh + 0.02, -d * 0.6], [w * 1.4, low, -d * 1.9], [-w * 1.4, low, -d * 1.9]], shade(more, 0.8));
    k.lid("plain", [[-w * 1.4, low, -d * 1.92], [w * 1.4, low, -d * 1.92], [w * 1.15, sh + 0.02, -d * 0.62], [-w * 1.15, sh + 0.02, -d * 0.62]], shade(more, 0.7));
  }
  if (dress === "work" && folk !== "elf") k.lid("plain", [[-w * 0.5, hip * 0.8, d * 1.24], [w * 0.1, hip * 0.8, d * 1.26], [w * 0.1, hip * 1.0, d * 1.16], [-w * 0.5, hip * 1.0, d * 1.14]], more);
  // A scarf for whoever has no fur at the neck: wound round and a tail hanging down the back.
  const scarf = !steel && dress !== "bath" && dress !== "robe" && dress !== "fur" && dress !== "coat" && cut !== 0;
  if (scarf) {
    k.hoop("plain", 0, sh + 0.01, 0, w * 0.6, b.head * 0.32, more, false, 8);
    k.beam("plain", [w * 0.3, sh, -d * 0.9], [w * 0.4, sh - b.arm * 0.6, -d * 1.2], b.head * 0.18, shade(more, 0.85), 4);
  }

  // Arms: they swing, unless they hold something.
  const two: Load[] = ["crate", "emptycrate", "chest", "tray", "cart", "bale", "papers", "book", "towels", "crystal", "bread", "pot", "hides"];
  const held = two.includes(load);
  const thick = (folk === "dwarf" ? 0.058 : folk === "gnome" ? 0.02 : folk === "elf" ? 0.028 : 0.038) * (dress === "fur" ? 1.25 : 1);
  const hand = folk === "gnome" ? 0.04 : folk === "dwarf" ? 0.05 : 0.03;
  const sleeve = steel ? shade(more, 0.8) : shade(main, 1.08);
  // Mittens out of doors for whoever wears fur or works in the cold.
  const mitten = dress === "fur" || (dress === "work" && cut === 3) ? more : skin;
  const arm = (s: number, elbow: V3, wrist: V3) => {
    const from: V3 = [s * (w * wrap + thick * 0.5), sh - 0.02, 0];
    limb(k, from, elbow, thick * 1.2, thick, sleeve);
    limb(k, elbow, wrist, thick * (long ? 1.6 : 1), thick * (long ? 1.9 : 0.85), dress === "bath" || dress === "apron" ? skin : sleeve);
    k.ball("plain", wrist[0], wrist[1], wrist[2], hand * (mitten === skin ? 1 : 1.2), mitten, 6);
    if (steel) k.ball("plain", from[0], from[1] + 0.02, 0, thick * 1.9, more, 6);
  };
  const A = b.arm;
  const W = w * wrap;
  // A dwarf's elbows stand out from the body.
  const out = folk === "dwarf" ? 1.9 : 1.3;
  const down = (s: number): [V3, V3] => [[s * (W + thick * out), sh - A * 0.52, -0.01], [s * (W + thick * 1.2), sh - A * 0.98, 0.04]];
  const fore = (s: number, h = 0.56): [V3, V3] => [[s * (W + thick), sh - A * 0.48, 0.05], [s * W * 0.72, sh - A * h, A * 0.6]];
  const up = (s: number): [V3, V3] => [[s * (W + thick * 1.6), sh - A * 0.3, 0.1], [s * W * 0.8, sh + 0.05, 0.07]];
  const grip = (s: number): [V3, V3] => [[s * (W + thick * 1.4), sh - A * 0.5, 0.02], [s * (W + thick * 1.8), sh - A * 0.42, A * 0.42]];
  // Pulling a sledge: the hand behind, at the hip, on the rope.
  const pull = (s: number): [V3, V3] => [[s * (W + thick * 1.2), sh - A * 0.5, -0.06], [s * (W + thick * 0.6), sh - A * 0.95, -A * 0.3]];
  const works = ["hammer", "pick", "broom", "rake", "saw", "sword", "rope", "shovel"].includes(load);
  const shoulder = load === "emptysack" || load === "sack" || load === "wood" || load === "ore" || load === "coal" || load === "logs" || load === "hay";
  const sledge = load === "sled" || load === "ice" || load === "child" || load === "timber";
  // Left.
  // Cheering: both arms up, waving with the work of the hands (`work` in the gait).
  if (load === "cheer") (mark(LIMB.work, sh, 0), arm(-1, ...up(-1)));
  else if (held) (mark(LIMB.body, 0, 0), arm(-1, ...fore(-1)));
  else if (works) (mark(LIMB.work, sh, 0), arm(-1, ...fore(-1, 0.66)));
  else if (load === "yoke") (mark(LIMB.body, 0, 0), arm(-1, ...up(-1)));
  else if (sit) (mark(LIMB.body, 0, 0), arm(-1, ...fore(-1, 0.7)));
  else if (load === "banner") (mark(LIMB.body, 0, 0), arm(-1, ...grip(-1)));
  else (mark(LIMB.armL, sh, 0), arm(-1, ...down(-1)));
  // Right, and what is in it.
  if (load === "cheer") arm(1, ...up(1));
  else if (held) arm(1, ...fore(1));
  else if (works) arm(1, ...fore(1));
  else if (shoulder || load === "yoke") (mark(LIMB.body, 0, 0), arm(1, ...up(1)));
  else if (sledge) (mark(LIMB.body, 0, 0), arm(1, ...pull(1)));
  else if (["halberd", "pole", "cane", "cup", "lantern", "banner", "flag"].includes(load)) (mark(LIMB.body, 0, 0), arm(1, ...grip(1)));
  else if (sit) (mark(LIMB.body, 0, 0), arm(1, ...fore(1, 0.7)));
  else (mark(LIMB.armR, sh, 0), arm(1, ...down(1)));

  const g = grip(1)[1];
  const f = fore(1)[1];
  const hang = down(1)[1];
  const sack = (col: string, lump: string) => {
    limb(k, [W * 0.9, sh + 0.06, 0.13], [W * 0.6, sh + 0.15, -0.16], 0.075, 0.12, col, 8);
    k.ball("plain", W * 0.55, sh + 0.13, -0.2, 0.12, lump, 8, 0.9);
  };
  /** A sledge on the ground behind, on two runners, with a rope to the hand. What lies on it comes after. */
  const sled = (long_ = 0.95): number => {
    mark(LIMB.ground, 0, 0);
    const z0 = -0.32;
    for (const s of [-1, 1]) {
      limb(k, [s * 0.2, 0.025, z0 - long_], [s * 0.2, 0.025, z0 - 0.05], 0.018, 0.018, "#5a606a", 4);
      limb(k, [s * 0.2, 0.025, z0 - 0.05], [s * 0.2, 0.09, z0 + 0.05], 0.018, 0.012, "#5a606a", 4);
      for (const t of [0.2, 0.75]) limb(k, [s * 0.2, 0.03, z0 - long_ * t], [s * 0.2, 0.11, z0 - long_ * t], 0.014, 0.014, WOOD, 4);
    }
    k.box("plain", 0, 0.11, z0 - long_ * 0.5, 0.48, 0.035, long_ * 0.9, "#a87a4a");
    mark(LIMB.body, 0, 0);
    limb(k, [0, 0.13, z0 + 0.02], [hang[0] * 0.6, hip * 0.9, -0.12], 0.007, 0.007, "#d8c090", 3);
    mark(LIMB.ground, 0, 0);
    return z0 - long_ * 0.5;
  };
  switch (load) {
    case "sack":
      sack("#c8b48a", "#c0aa80");
      break;
    case "coal":
      sack("#3a3634", "#2a2826");
      break;
    case "hay":
      k.box("plain", 0, sh - 0.12, -d - 0.12, W * 2.4, 0.3, 0.26, "#d8c070");
      for (const y of [-0.06, 0.1]) k.box("plain", 0, sh + y, -d - 0.12, W * 2.44, 0.02, 0.27, "#8a6a34");
      break;
    case "ore":
    case "wood":
    case "logs":
      if (load === "wood" || load === "logs") for (let i = 0; i < 5; i++) limb(k, [W * 0.7 + (i % 3) * 0.05, sh + 0.08 + (i % 2) * 0.05, 0.34], [W * 0.7 + (i % 3) * 0.05, sh + 0.08 + (i % 2) * 0.05, -0.36], 0.026, 0.03, i % 2 ? WOOD : "#6a4a30", 5);
      else {
        k.lathe("plain", W * 0.4, sh - 0.02, -0.17, [[0.09, 0], [0.14, 0.2], [0, 0.18]], 8, WOOD);
        for (let i = 0; i < 4; i++) k.ball("plain", W * 0.4 + (q(i + 9) - 0.5) * 0.14, sh + 0.2, -0.17 + (q(i + 14) - 0.5) * 0.14, 0.055, choose(["#8fc8e8", "#c8a860", "#b0b8c0", "#d87a8a"], l.tone + i), 5);
      }
      break;
    case "emptysack":
      // The sack folded over the shoulder.
      k.box("plain", W * 0.7, sh - 0.02, -0.02, 0.1, 0.05, 0.3, "#a8946a");
      break;
    case "emptycrate":
      k.box("plain", 0, f[1] - 0.05, f[2] + 0.08, W * 1.9, 0.19, 0.2, "#a87a4a");
      k.box("plain", 0, f[1] + 0.1, f[2] + 0.08, W * 1.7, 0.03, 0.17, "#3a2a1e");
      break;
    case "crate":
    case "chest":
      k.box("plain", 0, f[1] - 0.05, f[2] + 0.08, W * 1.9, 0.19, 0.2, load === "chest" ? "#5a3a5a" : "#a87a4a");
      k.box("plain", 0, f[1] + 0.02, f[2] + 0.08, W * 1.94, 0.04, 0.21, load === "chest" ? BRASS : "#7a5434");
      break;
    case "crystal":
      // A box of straw with a stone of the walls in it that glows.
      k.box("plain", 0, f[1] - 0.05, f[2] + 0.08, W * 1.9, 0.12, 0.2, "#8a6a40");
      k.tube("plain", [[0, f[1] + 0.05, f[2] + 0.08], [0.02, f[1] + 0.3, f[2] + 0.1]], [0.06, 0.004], "#9fe8ff", 5);
      k.tube("plain", [[0.06, f[1] + 0.05, f[2] + 0.06], [0.1, f[1] + 0.2, f[2] + 0.04]], [0.04, 0.003], "#c8f4ff", 5);
      break;
    case "towels":
      for (let i = 0; i < 4; i++) k.box("plain", 0, f[1] - 0.04 + i * 0.045, f[2] + 0.08, W * 1.6, 0.04, 0.2, i % 2 ? "#f4f0e8" : "#d8ecec");
      break;
    case "bread":
      k.lathe("plain", 0, f[1] - 0.06, f[2] + 0.08, [[0.12, 0], [0.16, 0.1], [0, 0.09]], 8, "#b8884a");
      for (let i = 0; i < 4; i++) k.ball("plain", Math.sin(i * 1.7) * 0.07, f[1] + 0.06, f[2] + 0.08 + Math.cos(i * 1.7) * 0.06, 0.05, "#c8803a", 6, 0.6);
      break;
    case "pot":
      // A pot of stew wrapped in cloth, steaming.
      k.lathe("plain", 0, f[1] - 0.08, f[2] + 0.08, [[0.1, 0], [0.12, 0.12], [0.1, 0.14], [0, 0.14]], 9, "#4a4a50");
      k.lathe("plain", 0, f[1] + 0.06, f[2] + 0.08, [[0.11, 0], [0.04, 0.04], [0, 0.05]], 9, "#c8a878");
      break;
    case "hides":
      for (let i = 0; i < 3; i++) k.box("plain", 0, f[1] - 0.06 + i * 0.05, f[2] + 0.08, W * 2.2, 0.05, 0.24, choose(["#7a5a3a", "#a88a6a", "#e8e0d0", "#5a4030"], l.tone + i));
      break;
    case "bale":
      k.box("plain", 0, sh - 0.2, -d - 0.16, W * 2.1, 0.36, 0.24, "#e0d8c4");
      for (const y of [-0.12, 0.04]) k.box("plain", 0, sh + y, -d - 0.16, W * 2.14, 0.025, 0.25, "#8a5a34");
      break;
    case "yoke":
    case "bucket":
      if (load === "yoke") limb(k, [-0.36, sh + 0.05, 0], [0.36, sh + 0.05, 0], 0.022, 0.022, WOOD, 5);
      for (const s of load === "yoke" ? [-1, 1] : [1]) {
        const x = load === "yoke" ? s * 0.35 : hang[0] + 0.02;
        const top = load === "yoke" ? sh + 0.05 : hang[1];
        limb(k, [x, top, load === "yoke" ? 0 : hang[2]], [x, hip * 0.7 + 0.15, load === "yoke" ? 0 : hang[2]], 0.006, 0.006, "#d8c8a0", 3);
        k.lathe("plain", x, hip * 0.7 - 0.02, load === "yoke" ? 0 : hang[2], [[0.065, 0], [0.085, 0.16], [0, 0.14]], 8, "#9a7040");
      }
      break;
    case "can":
      // Lamp oil, in a can with a spout, hanging from the hand.
      k.lathe("plain", hang[0] + 0.02, hang[1] - 0.2, hang[2], [[0.06, 0], [0.065, 0.16], [0.03, 0.2], [0, 0.2]], 7, "#7a6a3a");
      limb(k, [hang[0] + 0.02, hang[1] - 0.06, hang[2] + 0.05], [hang[0] + 0.02, hang[1] - 0.02, hang[2] + 0.12], 0.01, 0.006, BRASS, 4);
      break;
    case "lantern":
      limb(k, [g[0], g[1], g[2]], [g[0], g[1] + 0.12, g[2] + 0.05], 0.008, 0.008, WOOD, 4);
      k.box("plain", g[0], g[1] - 0.14, g[2] + 0.02, 0.08, 0.12, 0.08, "#ffd890");
      k.lathe("plain", g[0], g[1] - 0.02, g[2] + 0.02, [[0.06, 0], [0, 0.05]], 4, "#3a3a3a");
      break;
    case "halberd":
      limb(k, [g[0], 0.02, g[2]], [g[0], b.high * 1.5, g[2]], 0.014, 0.012, dress === "royal" ? "#e8e4ec" : WOOD, 5);
      flat(k, [[g[0], b.high * 1.28, g[2] + 0.02], [g[0], b.high * 1.24, g[2] + 0.16], [g[0], b.high * 1.46, g[2] + 0.18], [g[0], b.high * 1.42, g[2] + 0.02]], STEEL);
      limb(k, [g[0], b.high * 1.48, g[2]], [g[0], b.high * 1.72, g[2]], 0.022, 0.001, STEEL, 4);
      break;
    case "pole":
      limb(k, [g[0], 0.02, g[2]], [g[0], b.high * 2, g[2] + 0.1], 0.013, 0.01, WOOD, 5);
      k.ball("plain", g[0], b.high * 2.02, g[2] + 0.1, 0.035, "#ffc070", 6);
      break;
    case "banner":
    case "flag": {
      // A guide's pole with a pennant, so the guests can follow it.
      const top = b.high * (load === "banner" ? 1.9 : 1.5);
      limb(k, [g[0], g[1] - 0.2, g[2]], [g[0], top, g[2]], 0.012, 0.01, WOOD, 5);
      flat(k, [[g[0], top - 0.02, g[2]], [g[0], top - 0.24, g[2]], [g[0], top - 0.15, g[2] - 0.32]], more);
      break;
    }
    case "cane":
      limb(k, [g[0], 0.02, g[2] + 0.04], [g[0], g[1] + 0.05, g[2]], 0.01, 0.014, "#2a2028", 5);
      k.ball("plain", g[0], g[1] + 0.06, g[2], 0.024, BRASS, 6);
      break;
    case "cup":
      k.lathe("plain", g[0], g[1] + 0.02, g[2] + 0.02, [[0.03, 0], [0.036, 0.08], [0, 0.07]], 7, BRASS);
      break;
    case "hammer":
      limb(k, [f[0], f[1] - 0.04, f[2]], [f[0] - 0.02, f[1] + 0.26, f[2] + 0.08], 0.014, 0.014, WOOD, 5);
      k.box("plain", f[0] - 0.02, f[1] + 0.22, f[2] + 0.08, 0.08, 0.08, 0.18, "#5a606a");
      break;
    case "pick":
      limb(k, [f[0], f[1] - 0.08, f[2] - 0.02], [f[0] - 0.02, f[1] + 0.34, f[2] + 0.1], 0.015, 0.015, WOOD, 5);
      limb(k, [f[0] - 0.02, f[1] + 0.32, f[2] + 0.08], [f[0] - 0.02, f[1] + 0.22, f[2] + 0.28], 0.02, 0.004, STEEL, 4);
      limb(k, [f[0] - 0.02, f[1] + 0.32, f[2] + 0.08], [f[0] - 0.02, f[1] + 0.3, f[2] - 0.12], 0.02, 0.006, STEEL, 4);
      break;
    case "broom":
    case "rake":
    case "shovel":
      limb(k, [f[0] * 0.6, f[1] + 0.2, f[2] - 0.06], [0, 0.08, f[2] + 0.24], 0.012, 0.012, WOOD, 5);
      if (load === "broom") k.lathe("plain", 0, 0, f[2] + 0.26, [[0.09, 0], [0.03, 0.14], [0, 0.14]], 7, "#d0b060");
      else if (load === "shovel") {
        // A wide wooden snow shovel, with snow on its blade.
        k.box("plain", 0, 0.01, f[2] + 0.33, 0.3, 0.025, 0.24, "#8a6a40");
        k.box("plain", 0, 0.035, f[2] + 0.34, 0.24, 0.04, 0.18, "#e8eef8");
      } else k.box("plain", 0, 0.02, f[2] + 0.25, 0.26, 0.05, 0.03, "#5a606a");
      break;
    case "saw":
      flat(k, [[f[0], f[1], f[2]], [f[0], f[1] - 0.05, f[2]], [f[0], f[1] - 0.12, f[2] + 0.34], [f[0], f[1] - 0.08, f[2] + 0.34]], STEEL);
      break;
    case "sword":
      limb(k, [f[0], f[1], f[2]], [f[0] - 0.04, f[1] + 0.34, f[2] + 0.22], 0.02, 0.003, STEEL, 4);
      k.box("plain", f[0], f[1] + 0.02, f[2] + 0.02, 0.12, 0.025, 0.03, BRASS);
      mark(LIMB.body, 0, 0);
      k.tube("plain", [[-W - 0.05, sh - A * 0.6, 0.08], [-W - 0.05, sh - A * 0.6, 0.11]], 0.13, more, 10);
      break;
    case "rope":
      for (let i = 0; i < 3; i++) k.hoop("plain", f[0], f[1] - i * 0.03, f[2], 0.07, 0.014, "#d8c090", false, 8);
      break;
    case "papers":
    case "book":
      k.box("plain", 0, f[1] + 0.02, f[2] + 0.02, W * 1.3, 0.03, 0.15, load === "book" ? "#6a2a3a" : "#f0e8d4");
      k.box("plain", 0.01, f[1] + 0.05, f[2] + 0.02, W * 1.2, 0.014, 0.14, "#f8f2e4");
      break;
    case "tray":
      k.lathe("plain", 0, f[1] + 0.03, f[2] + 0.05, [[0.17, 0], [0.18, 0.025], [0, 0.02]], 10, "#b8783a");
      for (let i = 0; i < 4; i++) k.lathe("plain", Math.sin(i * 1.6) * 0.1, f[1] + 0.05, f[2] + 0.05 + Math.cos(i * 1.6) * 0.1, [[0.028, 0], [0.034, 0.09], [0, 0.09]], 6, i % 2 ? BRASS : "#c8d8e0");
      break;
    case "emptybasket":
    case "basket":
      k.lathe("plain", W + thick * 1.3 + 0.05, sh - A - 0.15, 0.05, [[0.08, 0], [0.12, 0.13], [0, 0.11]], 8, "#c89a58");
      k.hoop("plain", W + thick * 1.3 + 0.05, sh - A - 0.02, 0.05, 0.1, 0.01, "#a87a40", true, 8, 0.5);
      if (load === "basket") for (let i = 0; i < 3; i++) k.ball("plain", W + thick * 1.3 + 0.02 + i * 0.045, sh - A, 0.05 + (i % 2) * 0.05, 0.045, choose(["#c8483a", "#e0b050", "#7aa04a", "#e8dcc0"], l.tone + i), 6);
      break;
    case "tools":
      k.box("plain", W + thick * 1.3, sh - A - 0.16, 0.04, 0.09, 0.12, 0.24, "#3a7a78");
      k.beam("plain", [W + thick * 1.3, sh - A, -0.04], [W + thick * 1.3, sh - A, 0.12], 0.012, BRASS, 4);
      break;
    case "satchel":
    case "letters": {
      // A bag in the measure of the one who carries it: a gnome's is small.
      const z = Math.min(1, b.high / 0.92);
      mark(LIMB.body, 0, 0);
      k.box("plain", -W - 0.05 * z, hip - 0.06 * z, 0, 0.07 * z, (load === "letters" ? 0.22 : 0.17) * z, (load === "letters" ? 0.26 : 0.2) * z, load === "letters" ? "#2a4a7a" : "#8a5230");
      if (load === "letters") k.box("plain", -W - 0.05 * z, hip + 0.15 * z, 0.02, 0.05 * z, 0.04 * z, 0.18 * z, "#f0e8d4");
      k.beam("plain", [-W - 0.03, hip + 0.08 * z, 0.02], [W * 0.7, sh + 0.02, 0.02], 0.014, "#6a3e24", 4);
      break;
    }
    case "sled": {
      // An empty sledge, with the ice saw and the tongs on it.
      const z = sled();
      limb(k, [-0.1, 0.15, z - 0.3], [-0.1, 0.15, z + 0.3], 0.012, 0.012, WOOD, 4);
      flat(k, [[0.08, 0.14, z - 0.35], [0.08, 0.14, z + 0.3], [0.14, 0.14, z + 0.3], [0.14, 0.14, z - 0.35]].map(([x, y, zz]): V3 => [x, y, zz]), STEEL);
      break;
    }
    case "ice": {
      const z = sled();
      for (let i = 0; i < 3; i++) k.box("plain", (i - 1) * 0.15, 0.13, z + (i % 2) * 0.06 - 0.03, 0.14, 0.18 + (i % 2) * 0.05, 0.5, ICE);
      break;
    }
    case "timber": {
      const z = sled(1.15);
      for (let i = 0; i < 5; i++) limb(k, [(i % 3 - 1) * 0.13, 0.17 + Math.floor(i / 3) * 0.1, z + 0.55], [(i % 3 - 1) * 0.13, 0.17 + Math.floor(i / 3) * 0.1, z - 0.55], 0.06, 0.055, i % 2 ? WOOD : "#6a4a30", 6);
      break;
    }
    case "child": {
      // A child's sledge with a smaller one sitting on it, its legs out in front.
      const z = sled(0.62);
      k.box("plain", 0, 0.13, z - 0.1, 0.12, 0.2, 0.12, more);
      k.ball("plain", 0, 0.42, z - 0.1, 0.07, skin, 6);
      k.dome("plain", 0, 0.44, z - 0.1, 0.075, 0.08, main, 6);
      for (const s of [-1, 1]) limb(k, [s * 0.04, 0.16, z - 0.06], [s * 0.05, 0.15, z + 0.18], 0.025, 0.022, shade(main, 0.6), 4);
      break;
    }
    case "cart": {
      // A handcart: he walks between its poles.
      for (const s of [-1, 1]) limb(k, [s * W * 0.8, f[1], f[2]], [s * W * 0.9, 0.34, f[2] + 1], 0.018, 0.022, WOOD, 5);
      k.box("plain", 0, 0.3, f[2] + 0.72, 0.5, 0.05, 0.74, "#a87a4a");
      for (const s of [-1, 1]) {
        k.box("plain", s * 0.25, 0.34, f[2] + 0.72, 0.03, 0.17, 0.74, "#8a5e36");
        k.tube("plain", [[s * 0.3, 0.2, f[2] + 0.74], [s * 0.34, 0.2, f[2] + 0.74]], 0.2, "#5a4030", 12);
      }
      for (let i = 0; i < 4; i++) {
        if (cut % 2 < 1) k.box("plain", -0.11 + (i % 2) * 0.22, 0.35 + Math.floor(i / 3) * 0.2, f[2] + 0.56 + (i % 3) * 0.18, 0.2, 0.2, 0.2, i % 2 ? "#b08a5a" : "#8a6a48");
        else k.ball("plain", -0.11 + (i % 2) * 0.22, 0.45, f[2] + 0.52 + Math.floor(i / 2) * 0.34, 0.13, choose(["#d8c8a0", "#c8743a", "#7a9a5a"], l.tone + i), 7);
      }
      break;
    }
    default:
      break;
  }

  // The head, and what sits on it.
  mark(LIMB.head, neck, 0);
  const h = b.head;
  const y = neck + h * 1.08;
  k.ball("plain", 0, y, 0, h, skin, 9, folk === "elf" ? 1.24 : folk === "gnome" ? 0.94 : 1.08);
  limb(k, [0, neck - 0.03, 0], [0, y - h * 0.4, 0], h * (folk === "dwarf" ? 0.7 : 0.42), h * 0.42, skin);
  for (const s of [-1, 1]) k.ball("plain", s * h * 0.36, y + h * 0.1, h * 0.84, h * 0.13, folk === "elf" ? "#4a7ac8" : "#1c1c22", 5);
  limb(k, [0, y + h * 0.02, h * 0.86], [0, y - h * (folk === "gnome" ? 0.3 : 0.12), h * (folk === "gnome" ? 1.55 : folk === "dwarf" ? 1.34 : 1.14)], h * 0.1, h * (folk === "gnome" ? 0.24 : folk === "dwarf" ? 0.24 : 0.12), shade(skin, 0.94), 5);
  const helm = dress === "guard" || dress === "royal";
  const mine = dress === "mine";
  const bare = dress === "bath" || dress === "fight";
  if (folk === "human") {
    // Hair first, and what is worn over it by the cut: a tall fur hat, a hood, a knitted cap with a bobble, or the hair.
    const hat = helm || mine ? -1 : bare ? 3 : cut;
    if (hat === 3 || hat === 2) k.dome("plain", 0, y + h * 0.05, -h * 0.12, h * 1.12, h * 1.05, hair, 9);
    if (q(5) < 0.4 && !helm) k.ball("plain", 0, y - h * 0.55, h * 0.42, h * 0.62, hair, 7, 0.8);
    else if (q(5) > 0.62 || hat === 3) k.tube("plain", [[0, y + h * 0.4, -h * 0.8], [0, y - h * 0.6, -h * 1.15], [0, y - h * 1.7, -h * 0.9]], [h * 0.6, h * 0.5, h * 0.12], hair, 7);
    if (hat === 0) {
      k.lathe("plain", 0, y + h * 0.2, -h * 0.05, [[h * 1.22, 0], [h * 1.3, h * 0.6], [h * 1.2, h * 1.35], [0, h * 1.45]], 9, more);
      k.hoop("plain", 0, y + h * 0.24, -h * 0.05, h * 1.2, h * 0.2, shade(more, 0.8), false, 9);
    } else if (hat === 1) {
      // A wool hood that comes down over the shoulders, with a point at the back.
      k.dome("plain", 0, y - h * 0.1, -h * 0.1, h * 1.26, h * 1.3, main, 9);
      k.hoop("plain", 0, neck + 0.005, 0, h * 1.05, h * 0.3, main, false, 9);
      limb(k, [0, y + h * 0.8, -h * 0.8], [0, y + h * 0.2, -h * 2.2], h * 0.4, 0.004, main, 5);
    } else if (hat === 2) {
      k.dome("plain", 0, y + h * 0.3, -h * 0.05, h * 1.16, h * 0.95, more, 9);
      k.ball("plain", 0, y + h * 1.3, -h * 0.1, h * 0.32, shade(more, 1.2), 6);
    }
    if (dress === "coat" && cut === 3 && q(9) < 0.8) k.lathe("plain", 0, y + h * 0.46, 0, [[h * 1.7, 0], [h * 1.74, h * 0.1], [h * 0.98, h * 0.16], [h * 0.86, h * 0.9], [0, h * 0.95]], 10, shade(main, 0.6));
  } else if (folk === "dwarf") {
    // The beard: a spade to the belt, with a ring in it; one in two cuts plaits it in two.
    const pts: V3[] = [[-h * 0.95, y - h * 0.15, h * 0.35], [h * 0.95, y - h * 0.15, h * 0.35], [h * 0.8, sh - 0.12, d * 1.25], [0, hip + 0.05, d * 1.42], [-h * 0.8, sh - 0.12, d * 1.25]];
    k.lid("plain", pts, hair);
    k.quad("plain", [pts[1], pts[0], [-h * 0.6, y - h * 0.5, h * 0.95], [h * 0.6, y - h * 0.5, h * 0.95]], shade(hair, 1.12));
    if (cut % 2) for (const s of [-1, 1]) limb(k, [s * h * 0.4, y - h * 0.5, h * 1.0], [s * h * 0.5, hip - 0.02, d * 1.6], h * 0.3, h * 0.12, shade(hair, 1.05), 5);
    else k.lid("plain", [[-h * 0.6, y - h * 0.5, h * 0.97], [h * 0.6, y - h * 0.5, h * 0.97], [h * 0.62, sh - 0.1, d * 1.36], [0, hip + 0.06, d * 1.52], [-h * 0.62, sh - 0.1, d * 1.36]], shade(hair, 1.1));
    k.ball("plain", 0, hip + 0.11, d * 1.48, 0.024, BRASS, 6);
    const hat = helm ? -1 : mine ? 4 : bare ? 2 : cut;
    if (hat === 2 || hat === -1) k.dome("plain", 0, y + h * 0.1, -h * 0.1, h * 1.12, h * 0.9, hair, 9);
    // A square fur cap with flaps, an iron-rimmed hood, bare, or a felt cone.
    if (hat === 0) {
      k.box("plain", 0, y + h * 0.2, -h * 0.05, h * 2.5, h * 0.95, h * 2.3, more);
      for (const s of [-1, 1]) k.box("plain", s * h * 1.15, y - h * 0.55, 0, h * 0.25, h * 0.85, h * 1.2, shade(more, 0.85));
    } else if (hat === 1) {
      k.dome("plain", 0, y - h * 0.05, -h * 0.12, h * 1.3, h * 1.25, main, 9);
      k.hoop("plain", 0, y + h * 0.15, h * 0.1, h * 1.18, h * 0.14, "#6a6e76", false, 9);
    } else if (hat === 3) k.lathe("plain", 0, y + h * 0.3, 0, [[h * 1.3, 0], [h * 1.3, h * 0.24], [h * 0.95, h * 0.72], [0, h * 1.6]], 9, more);
    else if (hat === 4) {
      k.lathe("plain", 0, y + h * 0.3, 0, [[h * 1.3, 0], [h * 1.3, h * 0.24], [h * 0.95, h * 0.72], [0, h * 0.8]], 9, "#5a606a");
      k.ball("plain", 0, y + h * 0.62, h * 1.08, h * 0.24, "#ffd890", 6);
    }
  } else if (folk === "gnome") {
    // Ears that stand out like handles, whatever is on the head.
    for (const s of [-1, 1]) k.lid("plain", [[s * h * 0.8, y - h * 0.25, 0], [s * h * 2.3, y + h * 0.55, -h * 0.3], [s * h * 0.85, y + h * 0.4, 0]], skin);
    for (const s of [-1, 1]) k.lid("plain", [[s * h * 0.85, y + h * 0.4, -0.005], [s * h * 2.3, y + h * 0.55, -h * 0.3 - 0.005], [s * h * 0.8, y - h * 0.25, -0.005]], shade(skin, 0.85));
    // A tall pointed cap that bends back, hair like a flame with goggles, a cap with ear flaps, or a bobble hat.
    const hat = helm ? -1 : mine ? 3 : bare ? 1 : cut;
    if (hat === 1 || hat === -1) {
      const top = helm ? 0 : 5;
      for (let i = 0; i < top; i++) limb(k, [(i - 2) * h * 0.3, y + h * 0.7, -h * 0.1], [(i - 2) * h * 0.52 + (q(i) - 0.5) * 0.03, y + h * (1.9 + (i === 2 ? 0.9 : q(i + 3) * 0.5)), -h * 0.45], h * 0.32, 0.003, hair, 5);
    }
    if (hat === 0) k.tube("plain", [[0, y + h * 0.3, 0], [0, y + h * 1.5, -h * 0.3], [0, y + h * 2.5, -h * 1.1], [0, y + h * 2.7, -h * 2.0]], [h * 1.08, h * 0.7, h * 0.3, 0.004], main, 7);
    if (hat === 2) {
      k.dome("plain", 0, y + h * 0.25, -h * 0.05, h * 1.12, h * 1.0, more, 9);
      for (const s of [-1, 1]) k.box("plain", s * h * 0.95, y - h * 0.6, 0, h * 0.2, h * 0.9, h * 0.8, more);
    }
    if (hat === 3) {
      k.dome("plain", 0, y + h * 0.3, -h * 0.05, h * 1.12, h * 1.1, mine ? "#5a606a" : more, 9);
      k.ball("plain", 0, y + h * 1.45, -h * 0.1, h * 0.42, mine ? "#ffd890" : main, 6);
    }
    if (!helm && dress !== "bath" && hat !== 2) {
      k.hoop("plain", 0, y + h * 0.52, 0, h * 0.92, h * 0.12, "#4a3428", false, 9);
      for (const s of [-1, 1]) k.tube("plain", [[s * h * 0.36, y + h * 0.56, h * 0.72], [s * h * 0.36, y + h * 0.6, h * 1.06]], h * 0.3, s > 0 ? BRASS : "#c88a3a", 8);
    }
  } else {
    // Long ears that sweep back, and hair to the waist.
    for (const s of [-1, 1]) {
      k.lid("plain", [[s * h * 0.8, y - h * 0.2, h * 0.1], [s * h * 1.25, y + h * 1.15, -h * 1.6], [s * h * 0.86, y + h * 0.42, 0]], skin);
      k.lid("plain", [[s * h * 0.86 - 0.003 * s, y + h * 0.42, 0], [s * h * 1.25 - 0.003 * s, y + h * 1.15, -h * 1.6], [s * h * 0.8 - 0.003 * s, y - h * 0.2, h * 0.1]], shade(skin, 0.86));
    }
    const hat = helm ? -1 : bare ? 1 : cut;
    k.dome("plain", 0, y + h * 0.1, -h * 0.14, h * 1.1, h * 1.3, hair, 9);
    if (hat !== 0) k.tube("plain", [[0, y + h * 0.6, -h * 0.6], [0, y - h * 0.8, -h * 1.15], [0, sh - 0.12, -d * 1.5], [0, hip + 0.1, -d * 1.9]], [h * 0.75, h * 0.8, h * 0.62, 0.006], hair, 7);
    // A deep hood swept back to a point, a circlet of ice, a high collar of white fur, or a tall narrow hat of fur.
    if (hat === 0) {
      k.dome("plain", 0, y - h * 0.15, -h * 0.2, h * 1.3, h * 1.45, more, 9);
      k.tube("plain", [[0, y + h * 0.9, -h * 0.7], [0, y + h * 0.6, -h * 1.8], [0, y + h * 0.1, -h * 2.8]], [h * 0.7, h * 0.35, 0.004], more, 6);
    } else if (hat === 1) k.lathe("plain", 0, y + h * 0.62, 0, [[h * 0.9, 0], [h * 0.94, h * 0.16], [h * 0.8, h * 0.18]], 9, "#bfe8ff");
    else if (hat === 2) k.lathe("plain", 0, neck - 0.02, -h * 0.1, [[h * 1.2, 0], [h * 1.5, h * 0.9], [h * 1.3, h * 1.5]], 9, "#f0ece8");
    else if (hat === 3) k.lathe("plain", 0, y + h * 0.4, 0, [[h * 1.05, 0], [h * 0.98, h * 1.6], [h * 0.7, h * 1.9], [0, h * 1.92]], 9, more);
  }
  if (helm) {
    const c = more;
    k.lathe("plain", 0, y + h * 0.12, 0, [[h * 1.22, 0], [h * 1.2, h * 0.5], [h * 0.8, h * 1.1], [0, h * (folk === "elf" ? 2 : 1.4)]], 9, c);
    k.box("plain", 0, y - h * 0.3, h * 1.02, h * 0.18, h * 0.6, h * 0.14, c);
    if (dress === "royal") k.lid("plain", [[0, y + h * 1.1, h * 0.7], [0, y + h * 2.5, -h * 0.1], [0, y + h * 1.7, -h * 1.7], [0, y + h * 0.6, -h * 1.1]], "#b8a8f0");
    else if (folk === "human") k.lid("plain", [[0, y + h * 1.2, h * 0.5], [0, y + h * 1.75, -h * 0.2], [0, y + h * 1.1, -h * 1.1]], "#c8484a");
  } else if (dress === "robe" && folk === "human" && cut < 2) k.lathe("plain", 0, y + h * 0.55, 0, [[h * 1.24, 0], [h * 1.3, h * 0.5], [h * 0.9, h * 0.9], [0, h * 0.95]], 10, "#f0ece8");
  else if (mine && folk !== "dwarf" && folk !== "gnome") (k.dome("plain", 0, y + h * 0.24, 0, h * 1.16, h * 0.9, "#5a606a", 9), k.ball("plain", 0, y + h * 0.6, h * 1.08, h * 0.24, "#ffd890", 6));
}

/** The same with fewer sides, for whoever is far away. */
class Coarse extends Kit {
  override ball(stuff: Stuff, x: number, y: number, z: number, r: number, col: string, _sides = 4, squash = 1) {
    if (r > 0.03) super.ball(stuff, x, y, z, r * 1.08, col, 4, squash);
  }
  override tube(stuff: Stuff, pts: V3[], r: number | number[], col: string | string[], _sides = 3) {
    super.tube(stuff, pts.length > 2 ? [pts[0], pts[pts.length >> 1], pts[pts.length - 1]] : pts, Array.isArray(r) && pts.length > 2 ? [r[0], r[r.length >> 1], r[r.length - 1]] : r, col, 3);
  }
  override lathe(stuff: Stuff, x: number, y: number, z: number, pts: readonly (readonly [number, number])[], _sides: number, col: string) {
    super.lathe(stuff, x, y, z, pts as [number, number][], 5, col);
  }
  override dome(stuff: Stuff, x: number, y: number, z: number, r: number, h: number, col: string) {
    super.lathe(stuff, x, y, z, [[r, 0], [r * 0.75, h * 0.7], [0, h]], 5, col);
  }
  override hoop() {}
}
/** A thin blade, with a face to each side: one face alone is dark from its back. */
const flat = (k: Kit, pts: V3[], col: string) => {
  const off = (d: number) => pts.map((p): V3 => [p[0] + d, p[1], p[2]]);
  k.lid("plain", off(0.004), col);
  k.lid("plain", off(-0.004).reverse(), col);
};

/** A mesh of somebody, with what the shader needs to move it: which limb, where that hangs, and how its people walks. */
export function bodyGeometry(l: Look, coarse = false): THREE.BufferGeometry {
  const k = coarse ? new Coarse() : new Kit();
  const runs: { from: number; limb: number; y: number; z: number }[] = [];
  const p = k.part("plain");
  draw(k, l, (limb, y, z) => runs.push({ from: p.pos.length / 3, limb, y, z }));
  return hinged(p, runs, FOLK_CODE[l.folk]);
}
/** The mesh of a body whose parts were drawn one after the other, each hung somewhere. `folk`: 0 for a beast. */
export function hinged(p: { pos: number[]; nor: number[]; col: number[] }, runs: readonly { from: number; limb: number; y: number; z: number }[], folk = 0) {
  const n = p.pos.length / 3;
  const hinge = new Float32Array(n * 4);
  runs.forEach((r, i) => {
    for (let v = r.from; v < (runs[i + 1]?.from ?? n); v++) hinge.set([r.limb, r.y, r.z, folk], v * 4);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p.pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(p.nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(p.col, 3));
  g.setAttribute("hinge", new THREE.BufferAttribute(hinge, 4));
  return g;
}

/** The colours of one person: coat, trim and hat, hair, skin. Linear, as the shader wants them. */
export type Dyes = readonly [THREE.Color, THREE.Color, THREE.Color, THREE.Color];
const dyeCache = new Map<string, THREE.Color>();
const lin = (c: string) => dyeCache.get(c) ?? dyeCache.set(c, new THREE.Color(c)).get(c)!;
/** A number from a name, mixed twice so that near names give far numbers. */
export const hashOf = (s: string | number) => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
};
/** Somebody's own colours, from who they are (any id) and what they wear. The same id gives the same person everywhere. */
export function dyesOf(l: Pick<Look, "folk" | "dress">, who: string | number): Dyes {
  const h = hashOf(who);
  const r = (n: number) => ((h >>> (n * 5)) & 1023) / 1024;
  const wear = WEAR[l.dress];
  const body = BODY[l.folk];
  // One in three wears a colour its people likes, unless it is a uniform.
  const coats = UNIFORM.has(l.dress) || r(1) > 0.34 ? wear.main : TASTE[l.folk];
  const main = coats[Math.floor(r(0) * coats.length)];
  let more = wear.more[Math.floor(r(2) * wear.more.length)];
  if (more === main) more = wear.more[(Math.floor(r(2) * wear.more.length) + 1) % wear.more.length];
  return [lin(main), lin(more), lin(body.hair[Math.floor(r(3) * body.hair.length)]), lin(body.skin[Math.floor(r(4) * body.skin.length)])];
}
/** What makes a material move limbs. `gait`: how far into a step, how long the step, how hard one works, how far one bows. */
export const LIMBS_HEAD = /* glsl */ `
attribute vec4 hinge;
vec4 gait;
#ifndef USE_BATCHING_COLOR
uniform vec4 uGait;
uniform vec3 uDye[4];
#else
uniform highp sampler2D dyeTex;
#endif
vec3 mannerOf(float f){ return f<.5?vec3(0.,.028,1.):f<1.5?vec3(${MANNER.human.roll},${MANNER.human.bob},${MANNER.human.arms}):f<2.5?vec3(${MANNER.dwarf.roll},${MANNER.dwarf.bob},${MANNER.dwarf.arms}):f<3.5?vec3(${MANNER.gnome.roll},${MANNER.gnome.bob},${MANNER.gnome.arms}):vec3(${MANNER.elf.roll},${MANNER.elf.bob},${MANNER.elf.arms}); }
float limbTurn(){ float s=sin(gait.x)*gait.y; float l=hinge.x; float arms=mannerOf(hinge.w).z;
  if(l<.5) return 0.; if(l<1.5) return s*.62; if(l<2.5) return -s*.62; if(l<3.5) return -s*.5*arms; if(l<4.5) return s*.5*arms;
  if(l<5.5) return sin(gait.x*.5+2.)*.05; if(l>8.5) return 0.; if(l>6.5) return l<7.5?sin(gait.x*.5)*.22:sin(gait.x)*gait.z; float w=.5-.5*cos(gait.x); return -gait.z*(.9*w*w-.35); }
vec3 limbSwing(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z); }
vec3 limbRoll(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z); }
/** which body this is, set in main (the batching functions are declared after this head) */
float dyeId=0.;
vec3 dyeAt(int k){
  #ifdef USE_BATCHING_COLOR
    int size=textureSize(dyeTex,0).x; int j=int(dyeId)*4+k; return texelFetch(dyeTex,ivec2(j%size,j/size),0).rgb;
  #else
    return uDye[k];
  #endif
}
/** The key colours of the mesh, swapped for a person's own; anything else stays as it is. */
vec3 painted(vec3 c){
  if(c.g==0.&&c.b==0.&&c.r>0.) return dyeAt(0)*c.r;
  if(c.r==0.&&c.g==0.&&c.b>0.) return dyeAt(1)*c.b;
  if(c.r==0.&&c.b==0.&&c.g>0.) return dyeAt(2)*c.g;
  if(c.b==0.&&c.r>0.&&abs(c.r-c.g)<1e-4) return dyeAt(3)*c.r;
  return c; }`;
/** How much of the snow that lies on upward faces lies on people: they brush it off. */
export const FOLK_SNOW = 0.12;
const SNOW_LINE = "diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.81,.89),gSnow);";
export const limbs = (m: THREE.Material) => {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    s.uniforms.dyeTex = { value: m.userData.dye ?? null };
    s.uniforms.uDye = { value: m.userData.dyes ?? [new THREE.Color(1, 1, 1), new THREE.Color(1, 1, 1), new THREE.Color(1, 1, 1), new THREE.Color(1, 1, 1)] };
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\n${LIMBS_HEAD}`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        #ifdef USE_BATCHING_COLOR
          gait=getBatchingColor(getIndirectIndex(gl_DrawID));
        #else
          gait=uGait;
        #endif
        vec3 manner=mannerOf(hinge.w); bool lies=hinge.x>8.5;
        float limbA=limbTurn(); float roll=lies?0.:sin(gait.x)*manner.x*gait.y;
        objectNormal=limbSwing(objectNormal,limbA); objectNormal=limbRoll(objectNormal,roll); if(!lies) objectNormal=limbSwing(objectNormal,gait.w);`)
      // What a batch keeps for a colour is the gait here; the colour comes from the person's dyes.
      .replace("#include <color_vertex>", "#ifdef USE_BATCHING_COLOR\n dyeId=getIndirectIndex(gl_DrawID);\n#endif\nvColor=vec4(painted(color),1.);")
      .replace(
        "#include <begin_vertex>",
        `vec3 hang=vec3(0.,hinge.y,hinge.z); vec3 transformed=limbSwing(position-hang,limbA)+hang;
        if(!lies){ transformed=limbRoll(transformed,roll); transformed=limbSwing(transformed,gait.w); transformed.y+=abs(cos(gait.x))*manner.y*gait.y; }`,
      );
    // People brush the snow off: only a little of what lies on upward faces stays on them.
    if (s.fragmentShader.includes(SNOW_LINE)) s.fragmentShader = s.fragmentShader.replace(SNOW_LINE, `gSnow*=${FOLK_SNOW.toFixed(2)};${SNOW_LINE}`);
  };
  const key = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => `limbs2 ${key ? key() : ""}`;
  return m;
};
/** Whether `limbs` finds the line of `wintry` that puts snow on what faces up. A test asks, so a change there is seen. */
export const snowLine = SNOW_LINE;
/** The triangles of a body standing still, for a statue: corners in threes, feet at 0. */
export function statueOf(l: Look): number[] {
  const k = new Coarse();
  const p = k.part("plain");
  draw(k, l, () => {});
  return p.pos;
}

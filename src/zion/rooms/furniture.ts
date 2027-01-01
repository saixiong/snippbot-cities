/**
 * Every thing of the catalog drawn: at its own foot, its front to +z, as wide, deep and high as the plan says. Made of
 * what the city has (section 7): sandstone, bone, horn, hide, rope, cloth, eggshell glaze, feather, copper and red clay;
 * timber is rare and arrives by air, so only the rich have much of it.
 */
import { cos, dice, sin, TAU } from "../base";
import type { Kit, V3 } from "../kit";
import type { Calling } from "./kinds";
import type { Item } from "./layout";

const BONE = "#e6d6b4";
const HIDE = "#b07a4a";
const ROPE = "#c9a56a";
const CLAY = "#b5552f";
const COPPER = "#c0703a";
const WOOD = "#8a5a36";
const SHELL = "#f2e6d0";
const IRON = "#4a4038";
export interface Ctx {
  calling: Calling;
  wealth: number;
  seed: number;
  /** cloth colours of the household */
  cloth: string[];
  /** lights to add: where (home frame) and what */
  fires: { at: V3; colour: string; power: number; lamp?: boolean }[];
}
const pick = <T>(l: readonly T[], n: number) => l[Math.floor(dice(n) * l.length) % l.length];

/** Legs at the corners of a top: bone for the poor, wood for the rich. */
function legs(k: Kit, w: number, d: number, h: number, col: string, r = 0.035) {
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]])
    k.beam("plain", [x * (w / 2 - r * 1.5), 0, z * (d / 2 - r * 1.5)], [x * (w / 2 - r * 1.5), h, z * (d / 2 - r * 1.5)], r, col, 5);
}

export function drawItem(k: Kit, it: Item, c: Ctx) {
  const { w, d, h } = it;
  const s = c.seed + it.x * 3.1 + it.z * 1.7;
  const rich = c.wealth;
  const frame = rich > 1 ? WOOD : rich > 0 ? pick([WOOD, BONE], s) : BONE;
  const cl = (n: number) => c.cloth[n % c.cloth.length];
  switch (it.name) {
    case "bed":
    case "bed, two": {
      k.box("plain", 0, 0, 0, w, h * 0.55, d, frame);
      k.box("plain", 0, h * 0.55, 0, w * 0.96, h * 0.3, d * 0.92, "#e8dcc4");
      // a quilt in the household's colours, and a bolster at the head
      k.box("plain", 0.1 * w, h * 0.85, 0, w * 0.75, h * 0.12, d * 0.95, cl(1));
      k.box("plain", -w * 0.4, h * 0.85, 0, w * 0.14, h * 0.2, d * 0.8, cl(2));
      k.box("plain", -w / 2 - 0.02, 0, 0, 0.05, h * 1.9, d, frame);
      break;
    }
    case "hammock": {
      // slung between two hooks in the wall behind, its rope to each
      const pts: V3[] = Array.from({ length: 9 }, (_, i) => {
        const t = i / 8;
        return [(t - 0.5) * w, h - 0.28 * sin(Math.PI * t), -d * 0.1];
      });
      k.tube("plain", pts, 0.09, cl(0), 6);
      for (const sd of [-1, 1]) {
        k.beam("plain", [sd * w * 0.5, h, -d * 0.1], [sd * w * 0.52, h + 0.18, -d / 2], 0.012, ROPE, 3);
        k.box("plain", sd * w * 0.52, h + 0.14, -d / 2 + 0.02, 0.06, 0.08, 0.04, IRON);
      }
      break;
    }
    case "cradle": {
      k.lathe("plain", 0, 0.05, 0, [[w * 0.3, 0], [w * 0.48, h * 0.4], [w * 0.5, h * 0.8], [w * 0.46, h * 0.82]], 12, HIDE);
      k.box("plain", 0, 0, 0, w * 0.9, 0.05, 0.05, frame);
      k.box("plain", 0, h * 0.5, 0, w * 0.7, 0.04, d * 0.7, cl(0));
      break;
    }
    case "chest":
      k.box("plain", 0, 0, 0, w, h * 0.8, d, frame);
      k.box("plain", 0, h * 0.8, 0, w * 1.02, h * 0.2, d * 1.02, rich > 0 ? COPPER : HIDE);
      k.box("plain", 0, h * 0.4, d / 2, 0.06, 0.08, 0.02, COPPER);
      break;
    case "table":
    case "long table":
      legs(k, w, d, h - 0.03, frame);
      k.box("plain", 0, h - 0.035, 0, w, 0.035, d, rich > 1 ? WOOD : "#a26a40");
      // what is on it: bowls, a kettle-drake egg in a cup, a jug
      for (let i = 0; i < Math.max(2, Math.round(w * 3)); i++) {
        const x = (dice(s + i) - 0.5) * w * 0.8;
        const z = (dice(s + i + 9) - 0.5) * d * 0.6;
        if (i % 3 === 0) k.lathe("plain", x, h, z, [[0.03, 0], [0.05, 0.02], [0.055, 0.05]], 8, CLAY);
        else if (i % 3 === 1) k.lathe("plain", x, h, z, [[0.025, 0], [0.04, 0.05], [0.025, 0.1], [0.03, 0.12]], 8, SHELL);
        else k.ball("plain", x, h + 0.03, z, 0.03, "#f0d8a0", 6, 1.25);
      }
      break;
    case "low table":
      k.drum("plain", 0, 0, 0, w * 0.3, h * 0.8, 8, BONE);
      k.drum("plain", 0, h * 0.8, 0, w * 0.5, h * 0.2, 14, rich > 0 ? "#9a5a3a" : CLAY);
      k.lathe("plain", 0.1, h, 0.05, [[0.04, 0], [0.06, 0.05], [0.03, 0.1], [0.035, 0.13]], 8, COPPER);
      break;
    case "stool":
      k.drum("plain", 0, 0, 0, w * 0.35, h * 0.85, 6, frame);
      k.drum("plain", 0, h * 0.85, 0, w * 0.5, h * 0.15, 10, rich > 0 ? cl(0) : HIDE);
      break;
    case "roost": {
      // The hearth: a clay chimney breast, a phoenix on its roost in the fire's mouth, a pot on a hook.
      k.box("plain", 0, 0, -d * 0.1, w, h, d * 0.8, CLAY);
      k.box("plain", 0, 0, d * 0.26, w * 0.7, 0.1, d * 0.2, "#7a3a22");
      k.box("glow", 0, 0.1, d * 0.2, w * 0.5, h * 0.35, 0.04, "#ff7a2a");
      k.beam("plain", [-w * 0.22, h * 0.32, d * 0.25], [w * 0.22, h * 0.32, d * 0.25], 0.02, IRON, 4);
      // the phoenix: goose-sized, copper and rose, vain
      k.ball("glow", 0, h * 0.38, d * 0.24, 0.12, "#ff9a4a", 8, 1.1);
      k.ball("glow", 0.06, h * 0.5, d * 0.28, 0.055, "#ffc46a", 6);
      k.lathe("glow", -0.12, h * 0.36, d * 0.22, [[0.05, 0], [0.01, 0.22]], 5, "#ff5a3a", 0, 0);
      k.lathe("plain", w * 0.28, 0.1, d * 0.28, [[0.06, 0], [0.1, 0.06], [0.09, 0.14], [0.07, 0.16]], 9, IRON);
      c.fires.push({ at: [0, h * 0.42, d * 0.45], colour: "#ff9040", power: 1.6 });
      break;
    }
    case "oven":
      k.dome("plain", 0, 0, 0, w * 0.5, h, CLAY, 14);
      k.box("glow", 0, 0.08, w * 0.45, w * 0.35, h * 0.3, 0.03, "#ff8030");
      c.fires.push({ at: [0, h * 0.3, d * 0.6], colour: "#ff8a40", power: 1.2 });
      break;
    case "pan rack":
      k.box("plain", 0, h * 0.85, -d * 0.3, w, 0.04, d * 0.4, frame);
      for (let i = 0; i < 4; i++) k.lathe("plain", (i / 3 - 0.5) * w * 0.8, h * 0.45, 0, [[0.001, 0], [0.09, 0.01], [0.1, 0.06]], 9, i % 2 ? COPPER : IRON);
      break;
    case "shelf":
    case "potion shelf":
    case "wares": {
      for (const sd of [-1, 1]) k.box("plain", sd * (w / 2 - 0.02), 0, 0, 0.04, h, d, frame);
      for (let r = 0; r < 4; r++) {
        const y = 0.05 + (r * (h - 0.1)) / 3;
        k.box("plain", 0, y, 0, w, 0.025, d, frame);
        for (let i = 0; i < 5; i++) {
          const x = (i / 4 - 0.5) * w * 0.82;
          const col = it.name === "potion shelf" ? pick(["#5ab0ff", "#ff5a7a", "#7aff9a", "#ffd04a", "#c07aff"], s + r * 5 + i) : it.name === "wares" ? cl(r + i) : pick([CLAY, SHELL, COPPER, HIDE, BONE], s + r * 5 + i);
          if (r < 3 && dice(s + r * 7 + i) < 0.8) k.lathe(it.name === "potion shelf" && dice(s + i + r) < 0.35 ? "glow" : "plain", x, y + 0.025, 0, [[0.03, 0], [0.04, 0.06], [0.02, 0.11], [0.022, 0.14]], 7, col);
        }
      }
      break;
    }
    case "water jar":
      k.lathe("plain", 0, 0, 0, [[w * 0.25, 0], [w * 0.5, h * 0.45], [w * 0.38, h * 0.85], [w * 0.22, h * 0.92], [w * 0.26, h]], 12, CLAY);
      break;
    case "barrel":
    case "sand barrel":
      k.lathe("plain", 0, 0, 0, [[w * 0.42, 0], [w * 0.5, h * 0.5], [w * 0.42, h], [0, h]], 12, it.name === "sand barrel" ? "#a07a50" : WOOD);
      for (const y of [0.15, 0.85]) k.hoop("plain", 0, h * y, 0, w * 0.47, 0.012, IRON, false, 14);
      break;
    case "sacks":
      for (let i = 0; i < 3; i++) k.ball("plain", (i - 1) * w * 0.3, h * 0.5, (dice(s + i) - 0.5) * d * 0.3, w * 0.2, "#c8b088", 8, 1.4);
      break;
    case "cushions":
      for (let i = 0; i < 3; i++) k.box("plain", (i - 1) * w * 0.33, 0, (dice(s + i) - 0.5) * d * 0.2, w * 0.3, h, d * 0.8, cl(i));
      break;
    case "rug":
      k.box("plain", 0, 0, 0, w, 0.012, d, cl(0));
      k.box("plain", 0, 0.012, 0, w * 0.8, 0.004, d * 0.7, cl(1));
      break;
    case "bench":
      legs(k, w, d, h - 0.04, frame);
      k.box("plain", 0, h - 0.04, 0, w, 0.04, d, "#a26a40");
      break;
    case "workbench":
      legs(k, w, d, h - 0.05, frame, 0.045);
      k.box("plain", 0, h - 0.05, 0, w, 0.05, d, "#9a6a44");
      // a mallet, chisels, a plumb bob: a carver's
      k.box("plain", -w * 0.25, h, 0, 0.12, 0.06, 0.08, IRON);
      k.beam("plain", [-w * 0.25, h + 0.03, 0], [-w * 0.25 + 0.16, h + 0.03, 0.04], 0.012, WOOD, 4);
      k.box("plain", w * 0.2, h, -d * 0.2, 0.2, 0.08, 0.15, "#c26a3d");
      break;
    case "stone block":
      k.box("plain", 0, 0, 0, w, h * 0.92, d, pick(["#c26a3d", "#cf9684", "#a64a30"], s), 0, 0.92);
      k.box("plain", w * 0.2, h * 0.92, 0, w * 0.4, h * 0.08, d * 0.6, "#e0b090");
      break;
    case "loom":
    case "hide frame": {
      for (const sd of [-1, 1]) k.beam("plain", [sd * w / 2, 0, 0], [sd * w / 2, h, 0], 0.03, frame, 4);
      k.beam("plain", [-w / 2, h, 0], [w / 2, h, 0], 0.03, frame, 4);
      k.beam("plain", [-w / 2, 0.15, 0], [w / 2, 0.15, 0], 0.03, frame, 4);
      k.box("plain", 0, 0.2, 0.01, w * 0.9, h * 0.75, 0.01, it.name === "loom" ? cl(0) : HIDE);
      if (it.name === "hide frame") for (let i = 0; i < 6; i++) k.beam("plain", [-w / 2, 0.2 + i * h * 0.13, 0], [-w * 0.45, 0.2 + i * h * 0.13, 0.01], 0.006, ROPE, 3);
      break;
    }
    case "rope coil":
      for (let i = 0; i < 4; i++) k.hoop("plain", 0, 0.03 + i * 0.04, 0, w * (0.42 - i * 0.04), 0.03, ROPE, false, 14);
      break;
    case "rope walk":
      k.box("plain", 0, 0, 0, w, h * 0.2, d, frame);
      for (const sd of [-1, 1]) k.beam("plain", [sd * w / 2, 0, 0], [sd * w / 2, h, 0], 0.04, frame, 5);
      for (let i = 0; i < 3; i++) k.beam("plain", [-w / 2, h * (0.6 + i * 0.12), 0], [w / 2, h * (0.6 + i * 0.12), 0], 0.012, ROPE, 3);
      break;
    case "winch":
      k.box("plain", 0, 0, 0, w, h * 0.3, d, frame);
      k.drum("plain", 0, h * 0.3, 0, d * 0.35, h * 0.5, 10, ROPE);
      k.beam("plain", [w / 2, h * 0.55, 0], [w / 2 + 0.12, h * 0.75, 0], 0.025, IRON, 4);
      break;
    case "still":
      k.lathe("plain", 0, 0, 0, [[w * 0.3, 0], [w * 0.5, h * 0.4], [w * 0.4, h * 0.7], [w * 0.1, h * 0.85], [w * 0.06, h]], 12, COPPER);
      k.tube("plain", [[0, h, 0], [w * 0.3, h * 1.02, 0], [w * 0.5, h * 0.6, 0]], 0.02, COPPER, 5);
      k.ball("glow", 0, h * 0.08, 0, w * 0.18, "#ffb05a", 7, 0.5);
      c.fires.push({ at: [0, 0.2, 0.3], colour: "#ff9a50", power: 0.6 });
      break;
    case "kettle hook":
      k.beam("plain", [0, 0, -d * 0.4], [0, h, -d * 0.4], 0.03, IRON, 4);
      k.beam("plain", [0, h, -d * 0.4], [0, h, 0], 0.025, IRON, 4);
      k.beam("plain", [0, h, 0], [0, h * 0.55, 0], 0.008, IRON, 3);
      k.lathe("plain", 0, h * 0.3, 0, [[w * 0.15, 0], [w * 0.3, h * 0.12], [w * 0.28, h * 0.25], [w * 0.2, h * 0.27]], 12, COPPER);
      k.ball("glow", 0, 0.02, 0, w * 0.22, "#ff8a3a", 8, 0.35);
      c.fires.push({ at: [0, 0.15, 0], colour: "#ff8030", power: 0.9 });
      break;
    case "great kettle": {
      // A clay roost ring with its fire, the copper kettle hung over it on three chains, coloured steam, a step to stir from.
      k.lathe("plain", 0, 0, 0, [[w * 0.42, 0], [w * 0.44, 0.22], [w * 0.36, 0.26]], 14, CLAY);
      k.ball("glow", 0, 0.12, 0, w * 0.26, "#ff7a2a", 9, 0.4);
      k.lathe("plain", 0, 0.42, 0, [[w * 0.18, 0], [w * 0.4, 0.18], [w * 0.38, 0.42], [w * 0.3, 0.48]], 16, COPPER);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        k.beam("plain", [Math.sin(a) * w * 0.34, 0.88, Math.cos(a) * w * 0.34], [0, h, 0], 0.012, IRON, 3);
      }
      const steam = pick(["#9ff0c0", "#c8a0ff", "#ffb0d0", "#a0d8ff"], s);
      // coloured steam: soft puffs, not lamps (a glow here burned white, 28 Dec)
      for (let i = 0; i < 4; i++) k.ball("plain", Math.sin(i * 2.1) * 0.08, 0.98 + i * 0.16, Math.cos(i * 2.1) * 0.08, 0.12 + i * 0.06, steam, 7, 0.6);
      k.box("plain", 0, 0, -w * 0.62, w * 0.5, 0.3, 0.32, frame);
      c.fires.push({ at: [0, 0.25, 0], colour: "#ff8a40", power: 1.4 });
      break;
    }
    case "herb crates":
      k.box("plain", 0, 0, 0, w, h * 0.5, d, "#8a5a36");
      k.box("plain", w * 0.08, h * 0.5, -d * 0.05, w * 0.7, h * 0.45, d * 0.8, "#9a6a44");
      for (let i = 0; i < 5; i++) k.ball("plain", (i / 4 - 0.5) * w * 0.7, h * 0.98, (dice(s + i) - 0.5) * d * 0.5, 0.07, pick(["#5e8c3a", "#7aa04a", "#4a7a3a", "#b0a040"], s + i), 6, 0.8);
      break;
    case "egg rack":
      k.box("plain", 0, 0, 0, w, h, d, frame);
      for (let i = 0; i < 6; i++) k.ball(i % 4 === 0 ? "glow" : "plain", (i / 5 - 0.5) * w * 0.8, h + 0.04, 0, 0.04, pick(["#f0d8a0", "#7fa4ff", "#ffb060", "#cfe9f2"], s + i), 7, 1.3);
      break;
    case "saddle rack":
      k.beam("plain", [-w / 2, h * 0.7, -d * 0.2], [w / 2, h * 0.7, -d * 0.2], 0.03, frame, 4);
      for (let i = 0; i < 2; i++) k.box("plain", (i - 0.5) * w * 0.5, h * 0.5, 0, w * 0.35, h * 0.25, d * 0.7, HIDE, 0, 0.7);
      break;
    case "nest box":
      k.box("plain", 0, 0, 0, w, h * 0.6, d, frame);
      k.lathe("plain", 0, h * 0.6, 0, [[w * 0.42, 0], [w * 0.38, h * 0.25], [w * 0.2, h * 0.3]], 10, "#c8a060");
      k.ball("glow", 0, h * 0.72, 0, 0.06, "#ffb060", 7, 1.3);
      break;
    case "feather heap":
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        k.box("plain", sin(a) * w * 0.25, 0, cos(a) * d * 0.25, 0.08, 0.01, 0.2, pick(["#ff8a40", "#f0d0b0", "#c04030", "#ffd070"], s + i));
      }
      break;
    case "perch":
      for (const sd of [-1, 1]) k.beam("plain", [sd * w / 2, 0, 0], [sd * w / 2, h, 0], 0.05, frame, 5);
      k.beam("plain", [-w / 2 - 0.05, h, 0], [w / 2 + 0.05, h, 0], 0.045, BONE, 6);
      break;
    case "dragon post":
      // a post scorched black, a ring for a rope never tied, gnawed
      k.drum("plain", 0, 0, 0, w * 0.22, h, 8, "#3a2a22");
      k.hoop("plain", 0, h * 0.7, w * 0.22, 0.06, 0.012, IRON, true, 10);
      break;
    case "nets":
      for (let i = 0; i < 5; i++) k.beam("plain", [(i / 4 - 0.5) * w, h, 0], [(i / 4 - 0.5) * w * 0.9, 0.1, d * 0.4], 0.006, "#d8d0b8", 3);
      for (let j = 0; j < 4; j++) k.beam("plain", [-w / 2, 0.2 + j * h * 0.22, 0.05], [w / 2, 0.2 + j * h * 0.22, 0.05], 0.006, "#d8d0b8", 3);
      k.ball("plain", 0, h * 0.4, 0.06, 0.08, "#9ab8c8", 6);
      break;
    case "horn":
      k.lathe("plain", 0, h * 0.5, 0, [[0.01, 0], [0.04, 0.05], [0.12, 0.25], [w * 0.4, 0.4]], 12, BONE, 0, 0);
      k.box("plain", 0, 0, 0, 0.1, h * 0.5, 0.1, frame);
      break;
    case "bell":
      k.beam("plain", [0, h, 0], [0, h * 0.75, 0], 0.012, ROPE, 3);
      k.lathe("plain", 0, 0, 0, [[w * 0.5, 0], [w * 0.45, h * 0.15], [w * 0.3, h * 0.55], [w * 0.15, h * 0.75], [0, h * 0.76]], 14, "#b07a3a");
      break;
    case "fog lamp":
    case "lamp": {
      // A jar of storm yolk, or a shell lamp with a coal of ember egg: on a cord from the ceiling.
      const storm = it.name === "lamp" ? dice(s) < 0.5 : true;
      k.beam("plain", [0, h, 0], [0, h * 0.55, 0], 0.008, ROPE, 3);
      k.lathe("plain", 0, 0, 0, [[0.02, 0], [0.07, 0.05], [0.075, h * 0.35], [0.04, h * 0.5]], 9, SHELL);
      k.ball("glow", 0, h * 0.2, 0, 0.05, storm ? "#9ac8ff" : "#ffc070", 7);
      c.fires.push({ at: [0, h * 0.15, 0], colour: storm ? "#a8c8ff" : "#ffb060", power: storm ? 0.7 : 0.8, lamp: true });
      break;
    }
    case "drying line": {
      k.beam("plain", [-w / 2, h, 0], [w / 2, h, 0], 0.008, ROPE, 3);
      for (let i = 0; i < 4; i++) k.box("plain", (i / 3 - 0.5) * w * 0.8, h * 0.2, 0, 0.22, h * 0.75, 0.01, cl(i));
      break;
    }
    case "plumb line":
      // From a hook in the ceiling: a cord and a brass bob over a mark cut in the floor.
      k.beam("plain", [0, h, 0], [0, 0.12, 0], 0.005, ROPE, 3);
      k.lathe("plain", 0, 0.04, 0, [[0.001, 0], [0.03, 0.04], [0.025, 0.08], [0.006, 0.09]], 8, "#d0a040");
      break;
    case "book of weights":
      k.box("plain", 0, 0, 0, w * 0.5, h * 0.85, d * 0.5, frame);
      k.box("plain", 0, h * 0.85, 0, w, 0.06, d, "#6a3a2a");
      k.box("plain", 0, h * 0.91, 0, w * 0.8, 0.02, d * 0.7, "#f0e4c8");
      break;
    case "ballast rail":
      for (const sd of [-1, 1]) k.box("plain", 0, 0, sd * d * 0.3, w, h, 0.03, IRON);
      for (let i = 0; i < 6; i++) k.box("plain", (i / 5 - 0.5) * w * 0.95, 0, 0, 0.04, h * 0.6, d * 0.7, WOOD);
      break;
    case "counter":
      k.box("plain", 0, 0, 0, w, h * 0.92, d, frame);
      k.box("plain", 0, h * 0.92, 0, w * 1.04, h * 0.08, d * 1.1, rich > 0 ? "#a06a40" : BONE);
      for (let i = 0; i < 4; i++) k.ball("plain", (i / 3 - 0.5) * w * 0.7, h + 0.04, 0, 0.04, cl(i), 6, 1.2);
      break;
    case "cistern":
      k.lathe("plain", 0, 0, 0, [[w * 0.5, 0], [w * 0.5, h], [w * 0.44, h], [w * 0.44, 0.05]], 16, "#9a6a50");
      k.drum("water", 0, 0.05, 0, w * 0.44, h * 0.8, 16, "#3a6a80");
      break;
    case "coop":
      k.box("plain", 0, 0, 0, w, h, d, frame, 0, 0.9);
      // the kettle-drakes: hen-sized, round, cross
      for (let i = 0; i < 2; i++) {
        k.ball("plain", (i - 0.5) * w * 0.4, h + 0.06, d * 0.1, 0.07, pick(["#8a6a3a", "#b0502a", "#5a7a3a"], s + i), 7, 0.9);
        k.ball("plain", (i - 0.5) * w * 0.4 + 0.06, h + 0.12, d * 0.14, 0.035, "#7a5a2a", 6);
      }
      break;
    case "toys":
      k.ball("plain", 0, 0.05, 0, 0.05, cl(0), 7);
      k.box("plain", w * 0.25, 0, 0, 0.08, 0.08, 0.08, cl(1));
      k.box("plain", -w * 0.2, 0, w * 0.15, 0.15, 0.04, 0.05, "#e8d8b0");
      break;
    case "drum":
      k.lathe("plain", 0, 0, 0, [[w * 0.35, 0], [w * 0.48, h * 0.6], [w * 0.5, h]], 12, HIDE);
      k.drum("plain", 0, h, 0, w * 0.5, 0.01, 14, "#e8d4b0");
      break;
    case "map of knots":
      k.box("plain", 0, h * 0.2, 0, w, h * 0.75, 0.02, "#d8c8a8");
      for (let i = 0; i < 9; i++) k.ball("plain", ((i % 3) / 2 - 0.5) * w * 0.7, h * (0.35 + Math.floor(i / 3) * 0.2), 0.03, 0.03, ROPE, 5);
      break;
    case "stall": {
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam("plain", [x * w * 0.48, 0, z * d * 0.48], [x * w * 0.48, h, z * d * 0.48], 0.03, frame, 4);
      k.box("plain", 0, h * 0.45, -d * 0.1, w * 0.95, 0.05, d * 0.55, "#a06a40");
      k.box("plain", 0, h, 0, w * 1.05, 0.03, d * 1.05, cl(0));
      for (let i = 0; i < 6; i++) k.ball("plain", (i / 5 - 0.5) * w * 0.8, h * 0.5, -d * 0.1, 0.05, cl(i + 1), 6, 1.2);
      break;
    }
    case "cot":
      legs(k, w, d, h * 0.7, BONE, 0.025);
      k.box("plain", 0, h * 0.7, 0, w, h * 0.3, d, "#f0ead8");
      break;
    case "stage":
      k.box("plain", 0, 0, 0, w, h, d, "#8a5a36");
      k.box("plain", 0, h, -d / 2, w, 1.4, 0.05, cl(0));
      break;
    case "benches":
      for (let i = 0; i < 2; i++) k.box("plain", 0, 0, (i - 0.5) * d * 0.5, w, h, d * 0.3, frame);
      break;
    case "judge seat":
      k.box("plain", 0, 0, 0, w, h * 0.6, d, "#2a2220");
      k.box("plain", 0, h * 0.6, -d * 0.4, w, h * 1.2, 0.08, "#c9a227");
      break;
    case "slide":
      k.quad("plain", [[-w / 2, h, -d / 2], [-w / 2, h, d / 2], [w / 2, 0.02, d / 2], [w / 2, 0.02, -d / 2]], cl(0));
      k.box("plain", -w / 2, 0, 0, 0.1, h, d, frame);
      break;
    case "tap":
      k.box("plain", 0, 0, 0, w, h, d, WOOD);
      for (let i = 0; i < 3; i++) k.lathe("plain", (i - 1) * w * 0.3, h, -d * 0.1, [[0.1, 0], [0.12, 0.12], [0.1, 0.24], [0, 0.24]], 10, WOOD);
      break;
    case "screen":
      // A hide on a frame of bone, stitched where it was mended, standing between two bays.
      for (const sd of [-1, 1]) k.beam("plain", [sd * w / 2, 0, 0], [sd * w / 2, h, 0], 0.03, BONE, 5);
      k.beam("plain", [-w / 2, h, 0], [w / 2, h, 0], 0.025, BONE, 4);
      k.box("plain", 0, 0.08, 0, w * 0.96, h - 0.12, 0.015, pick([HIDE, "#c9a070", "#a87850"], s));
      k.box("plain", w * 0.15, h * 0.4, 0.01, w * 0.22, h * 0.25, 0.012, "#d8b888");
      break;
    case "golden pool": {
      // The Yolk: a giant eggshell set in the floor, golden water steaming in it.
      k.lathe("plain", 0, 0, 0, [[w * 0.5, 0], [w * 0.52, h * 0.8], [w * 0.5, h]], 28, SHELL);
      // the water warm gold, its light in the room from the fire below, not a lamp that burns the picture white (28 Dec)
      k.drum("plain", 0, h * 0.55, 0, w * 0.47, 0.02, 28, "#e8a830");
      k.drum("glow", 0, h * 0.56, 0, w * 0.18, 0.01, 18, "#c08020");
      c.fires.push({ at: [0, 0.6, 0], colour: "#ffb040", power: 1.4 });
      break;
    }
    case "book line":
      // Books hung by their spines on a line, as washing is: the librarians reach them from lines of their own.
      k.beam("plain", [-w / 2, h, 0], [w / 2, h, 0], 0.01, ROPE, 3);
      for (let i = 0; i < 12; i++) k.box("plain", (i / 11 - 0.5) * w * 0.94, h * 0.1, 0, 0.09, h * 0.75, 0.05, pick(["#7a2f3f", "#2f6f8f", "#c9a227", "#3f6f3a", "#8e3b7a", "#b5552f"], s + i));
      break;
    case "reading desk":
      legs(k, w, d, h * 0.9, frame);
      k.quad("plain", [[-w / 2, h * 0.9, d / 2], [w / 2, h * 0.9, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]], "#8a5a36");
      k.box("plain", 0, h, 0, w * 0.4, 0.02, d * 0.4, "#f0e4c8");
      break;
    case "luggage heap":
      // Everything ever dropped, returned by the wyrms: trunks, a parasol, a birdcage, odd shoes.
      for (let i = 0; i < 7; i++) {
        const x = (dice(s + i) - 0.5) * w * 0.7;
        const z = (dice(s + i + 7) - 0.5) * d * 0.6;
        const y = i < 4 ? 0 : h * 0.4;
        k.box("plain", x, y, z, 0.3 + dice(s + i * 3) * 0.2, 0.18 + dice(s + i * 5) * 0.12, 0.22, pick([HIDE, "#3f6fb0", "#7a2f3f", WOOD, "#c9a227", "#2f8f83"], s + i));
      }
      k.beam("plain", [w * 0.3, 0, 0], [w * 0.25, h, d * 0.1], 0.012, "#2a2220", 4);
      k.dome("plain", w * 0.25, h, d * 0.1, 0.3, 0.12, "#e05a6a", 8);
      break;
    case "down telescope": {
      // The Observatory of Down: a great brass tube on a stand, pointing out and down at the fog.
      k.drum("plain", 0, 0, 0, w * 0.35, 0.1, 10, IRON);
      k.beam("plain", [0, 0.1, 0], [0, h * 0.55, 0], 0.05, COPPER, 6);
      k.tube("plain", [[0, h * 0.75, -d * 0.35], [0, h * 0.4, d * 0.45]], [0.1, 0.16], COPPER, 10);
      k.hoop("plain", 0, h * 0.4, d * 0.45, 0.16, 0.02, IRON, true, 12);
      break;
    }
    case "great bell":
      // The Bell That Is Not Rung: huge, still, its clapper tied with a red cord.
      k.beam("plain", [0, h, 0], [0, h * 0.9, 0], 0.05, IRON, 6);
      k.lathe("plain", 0, 0, 0, [[w * 0.5, 0], [w * 0.47, h * 0.12], [w * 0.32, h * 0.55], [w * 0.2, h * 0.86], [0, h * 0.9]], 22, "#a8743a");
      k.beam("plain", [0, h * 0.8, 0], [0, h * 0.12, 0], 0.03, IRON, 5);
      k.hoop("plain", 0, h * 0.3, 0, 0.08, 0.02, "#d02020", false, 10);
      break;
    case "chick nest":
      k.lathe("plain", 0, 0, 0, [[w * 0.3, 0], [w * 0.5, h * 0.6], [w * 0.42, h * 0.75]], 10, "#b08040");
      k.ball("glow", 0, h * 0.75, 0, 0.09, pick(["#ff8a40", "#ffb060", "#ff6a3a"], s), 7, 0.9);
      k.ball("glow", 0.05, h * 0.92, 0.03, 0.045, "#ffc46a", 6);
      c.fires.push({ at: [0, h, 0], colour: "#ff9040", power: 0.25 });
      break;
    case "caravan chest":
      // The caravan's first chest, patched so often none of it is old.
      k.box("plain", 0, 0, 0, w, h * 0.75, d, WOOD);
      for (let i = 0; i < 5; i++) k.box("plain", (dice(s + i) - 0.5) * w * 0.8, h * (0.1 + dice(s + i + 3) * 0.5), d / 2 + 0.005, 0.2, 0.12, 0.01, pick([HIDE, "#c8452f", "#3f6fb0", "#c9a227"], s + i));
      k.dome("plain", 0, h * 0.75, 0, w * 0.5, h * 0.25, HIDE, 12);
      break;
    case "box seat":
      // A private box in a tooth: a bench, a rail, and the curtain drawn back to one side.
      k.box("plain", 0, 0, -d * 0.3, w * 0.9, 0.25, d * 0.3, frame);
      k.beam("plain", [-w / 2, 0.55, d * 0.45], [w / 2, 0.55, d * 0.45], 0.03, COPPER, 5);
      k.beam("plain", [-w / 2, h, d * 0.4], [w / 2, h, d * 0.4], 0.02, IRON, 4);
      for (let i = 0; i < 4; i++) k.box("plain", -w / 2 + 0.1 + i * 0.12, 0.05, d * 0.4, 0.12, h - 0.05, 0.02, i % 2 ? cl(0) : cl(1));
      break;
    case "fighting skin":
      // The city draws the arena's own skin: here it is only where the fighters stand.
      break;
    case "tier crowd":
      break;
    case "curtain":
      k.beam("plain", [-w / 2, h, 0], [w / 2, h, 0], 0.02, IRON, 4);
      for (let i = 0; i < 5; i++) k.box("plain", (i / 4 - 0.5) * w, 0, sin(i * 1.7) * 0.03, w * 0.2, h, 0.01, i % 2 ? cl(0) : cl(1));
      break;
    default:
      k.box("plain", 0, 0, 0, w, h, d, "#888");
  }
}
/** A wedge under a foot, so a thing stands level on a floor that slopes with the rock. */
export function wedges(k: Kit, it: Item, lift: (x: number, z: number) => number) {
  if (it.wedge < 0.008) return;
  const [c, s] = [cos(it.face), sin(it.face)];
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const lx = (u * it.w) / 2.2;
    const lz = (v * it.d) / 2.2;
    const x = it.x + lx * c + lz * s;
    const z = it.z - lx * s + lz * c;
    const gap = it.y - lift(x, z);
    if (gap > 0.008) k.box("plain", x, it.y - gap - 0.01, z, 0.09, gap + 0.01, 0.09, "#6a4028", 0, 0.7);
  }
}

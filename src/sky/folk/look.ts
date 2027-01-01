/**
 * How somebody of High Skerry looks, whatever they do: worked out from the id and what the books know
 * (`Who`), nothing stored. The same id is the same person outdoors, indoors and next week. Everybody is a
 * list of solids (`Bit`) fixed to the head, the back or the lap; `Crew` in `../figure.ts` draws them.
 *
 * The way of it is Lavahold's (`deep/figure.ts`: `Tailor`, `shapeOf`, `DRESS`); the peoples and clothes are ours.
 */
import * as THREE from "three";
import { buildOf, mix, type Build, type V } from "./body";
import { SHARE, type People, type Who } from "./types";
import { NINETEEN } from "./look-nineteen";

/** A number that is always the same for the same name. */
export const seedOf = (id: string) => {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 99991;
  return h;
};
/** A number from 0 to 1 for a string: FNV-1a, 32 bits, so that names one letter apart have nothing in common. */
export const hashOf = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  // FNV alone moves the high bits only a little for the last letter ("elf 1", "elf 2"): mix them all through.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
/** The household of an id of the books, `<household>.<member>`; the id itself for anybody else. */
export const householdOf = (id: string) => {
  const m = /^(.*)\.\d+$/.exec(id);
  return m && m[1] ? m[1] : id;
};
/**
 * The people of somebody the books say nothing about: the same for the same id, 40, 35 and 25 in a hundred. A
 * household is of one people; one in ten of its members is of another (PEOPLE.md, decision 3). The rooms use this
 * same function, so a person is the same people indoors and out.
 */
export const peopleOf = (id: string): People => {
  const home = householdOf(id);
  const key = home !== id && hashOf(`mixed ${id}`) < 0.1 ? id : home;
  const u = hashOf(`folk ${key}`);
  return u < SHARE.elf ? "elf" : u < SHARE.elf + SHARE.human ? "human" : "fairy";
};

export type On = "head" | "back" | "lap";
/** One solid of somebody, moved, turned and stretched once and for all. */
export interface Bit {
  part: string;
  on: On;
  /** three directions and a place, by columns */
  m: Float32Array;
  col: THREE.Color;
  /** too small to be seen from far off */
  small: boolean;
  /** only on one's feet: nobody sits on their cloak */
  stands: boolean;
  /** follows the step a moment late: hair, cloak, robe hem. Crew swings it by the pose. */
  sways: number;
}
export type Wings = "dragonfly" | "moth" | "leaf" | "glass";

/** How somebody looks, whatever they do. */
export interface Look {
  folk: People;
  build: Build;
  /** how big they are against a grown one of their people */
  tall: number;
  woman: boolean;
  /** 0 a child, 1 grey */
  age: number;
  skin: THREE.Color;
  hair: THREE.Color;
  coat: THREE.Color;
  bits: Bit[];
  /** upper arm, forearm, thigh, shin, foot */
  limbs: THREE.Color[];
  eyes: { at: V; r: number; col: THREE.Color; iris: THREE.Color; lid: THREE.Color; shape: [number, number]; tilt: number };
  mouth: { at: V; w: number; col: THREE.Color };
  /** fairies only: the kind of wing, its colour, and how long it is against the body */
  wings: { kind: Wings; col: THREE.Color; vein: THREE.Color; long: number } | null;
  /** how much they shine at night (fairies) */
  glow: number;
  /** wrapped in a cloak or an over-robe: hands don't go behind the back or into the cloth */
  robed: boolean;
  /** a robe to the ground: thighs and shins aren't drawn while they stand or walk */
  longRobe: boolean;
  /** what the sleeves do at the wrist: wide bells (elves), rolled to the elbow, plain, or no sleeves at all */
  sleeves: "bell" | "rolled" | "plain" | "bare";
  trade: string;
  keeper: boolean;
  agent: boolean;
  seed: number;
}

// ── colours by people ────────────────────────────────────────────────
const SKINS: Record<People, readonly string[]> = {
  elf: ["#f3e3d6", "#ead2c0", "#e2c9b8", "#d8bfa6", "#c9a88e", "#f6ebe2"],
  human: ["#f0cdb0", "#dba986", "#c08a62", "#8e5f42", "#6b4632", "#e8bf9e"],
  fairy: ["#f4dccb", "#e8c6ae", "#d6b49a", "#c99a7c", "#efd6c6", "#b68466"],
};
const HAIRS: Record<People, readonly string[]> = {
  elf: ["#efe6cf", "#d8c9a0", "#c2c6cc", "#2b2630", "#a87a4a", "#e9eef2", "#6b5a7a"],
  human: ["#5b4030", "#2c2628", "#b08a50", "#7c452a", "#3e3229", "#9a5a30"],
  fairy: ["#e8b4c4", "#b6d4a6", "#f0d890", "#9ab8d8", "#c89a6a", "#4a3a3e", "#d8c4e8"],
};
const GREYS = ["#cfcfd2", "#b0aca4", "#e6e2da"];
const COATS: Record<People, readonly string[]> = {
  // Silver, pale blue, moon grey, ivory, deep violet and sea green: the colours of the great houses.
  elf: ["#d9dde4", "#a9bcd2", "#8f97ab", "#efe8d8", "#4e4672", "#5f8a86", "#c8c2dc"],
  human: ["#6a7a4a", "#3e5a7a", "#8a4a42", "#7a6a54", "#54486a", "#a07a3a", "#5a6670"],
  // Petals and leaves.
  fairy: ["#e48aa8", "#f2c3d0", "#8ac07a", "#c6e0a0", "#f0b860", "#a8c8f0", "#d0a8e8", "#f6efe0"],
};
const SECOND: Record<People, readonly string[]> = {
  elf: ["#c0c8d6", "#e8e2f0", "#a8b4c0", "#d8cfa8"],
  human: ["#cdbb97", "#a89a86", "#8f9a9e", "#b89a6a", "#e0d6c0"],
  fairy: ["#6a9a52", "#f6d6e0", "#e0e8b0", "#9ad0c0"],
};
const LEGS: Record<People, readonly string[]> = {
  elf: ["#b8bcc8", "#8a90a0", "#d4d0c8", "#6a6e80"],
  human: ["#4a4038", "#3a4048", "#5a4a34", "#463a46", "#2e3440"],
  fairy: ["#7aa860", "#c8a880", "#e0c8d8", "#90a8b8"],
};
const WINGS: Record<Wings, readonly string[]> = {
  // blue-green and violet sheens
  dragonfly: ["#7ad0e0", "#8ae0b0", "#b49af0", "#70b8f0"],
  // dusky rose, amber, cream and grey-brown
  moth: ["#e0a888", "#d8b070", "#e8d0a8", "#b89a88", "#c8a0b8"],
  // spring green, gold, autumn red
  leaf: ["#8ad060", "#d8c040", "#e08850", "#a0d878"],
  // clear, with a faint colour
  glass: ["#d8f0ff", "#f0dcff", "#dcffe8", "#fff0d0"],
};
const IRIS: Record<People, readonly string[]> = {
  elf: ["#6a9ac0", "#7ab09a", "#9a8ac8", "#a0a8b8", "#c0a060"],
  human: ["#4a6a8a", "#5a7a4a", "#6a4a32", "#3a2a22", "#7a8aa0"],
  fairy: ["#3aa0a0", "#8a5ac0", "#5aa04a", "#c08a2a", "#4a7ad0"],
};
const GOLD = "#e0bf6a";
const SILVER = "#dfe4ea";

// ── how somebody is put together ─────────────────────────────────────
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);
/** Left, up and forward from the middle of the head, from the hips along the back, or from the hips along the thighs. */
export class Tailor {
  bits: Bit[] = [];
  small = false;
  stands = false;
  sways = 0;
  private push(part: string, on: On, at: V, size: V, col: THREE.Color | string) {
    M.compose(new THREE.Vector3(...at), Q, new THREE.Vector3(...size));
    const e = M.elements;
    this.bits.push({
      ...{ part, on, col: typeof col === "string" ? new THREE.Color(col) : col },
      m: new Float32Array([
        ...[e[0], e[1], e[2], e[4], e[5], e[6]],
        ...[e[8], e[9], e[10], e[12], e[13], e[14]],
      ]),
      ...{ small: this.small, stands: this.stands, sways: this.sways },
    });
  }
  put(part: string, on: On, at: V, size: V, col: THREE.Color | string, turn: V = [0, 0, 0]) {
    Q.setFromEuler(E.set(...turn, "YXZ"));
    this.push(part, on, at, size, col);
  }
  /** From one point to another. */
  aim(part: string, on: On, a: V, b: V, r: number, col: THREE.Color | string, { deep = r, spin = 0 } = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const l = d.length();
    Q.setFromUnitVectors(UP, d.normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin));
    this.push(part, on, a, [r, l, deep], col);
  }
  as(what: Partial<Pick<Tailor, "small" | "stands" | "sways">>, draw: () => void) {
    const { small, stands, sways } = this;
    Object.assign(this, what);
    draw();
    Object.assign(this, { small, stands, sways });
  }
}

/** What a tailor needs to know of somebody. */
export interface Cut {
  t: Tailor;
  s: Look;
  q: (n: number) => number;
  pick: <T>(list: readonly T[], n: number) => T;
  second: THREE.Color;
  legs: THREE.Color;
  old: boolean;
  plump: number;
  child: boolean;
  /** 0 a hand, 1 a great house */
  rank: number;
  /** what their trade asks them to wear: words found in the trade */
  wears: Set<Wear>;
}
type Wear =
  | "apron"
  | "leather"
  | "tools"
  | "cap"
  | "kerchief"
  | "straw"
  | "rolled"
  | "satchel"
  | "glasses"
  | "stars"
  | "tabard"
  | "helm"
  | "white"
  | "dark"
  | "jacket"
  | "shawl"
  | "lamp"
  | "flowers";
/** Words of a trade, and what goes with them. */
const TRADES: [RegExp, Wear[]][] = [
  [/bak|cook|kitchen|pastry|confect|brew|tea/, ["apron", "white", "kerchief", "rolled"]],
  [/smith|engine|mechanic|lift|crane|wind|clock|tinker|mend|wright|repair|boiler/, ["leather", "tools", "rolled", "cap"]],
  [/porter|carter|carri|haul|dock|load|deliver/, ["cap", "rolled"]],
  [/garden|grow|orchard|blossom|seed|flor|bloom/, ["straw", "apron", "flowers"]],
  [/market|stall|sell|shop|merchant|grocer|trader|keeper/, ["apron", "shawl"]],
  [/train|rail|driver|conductor|station|signal/, ["jacket", "cap"]],
  [/guard|warden|watch|castle|soldier|knight/, ["tabard", "helm"]],
  [/schol|librar|book|scribe|clerk|copy|archiv|teach|tutor|sage/, ["glasses", "satchel", "dark"]],
  [/astro|orrery|star|sky|chart/, ["stars", "glasses"]],
  [/law|judge|magist|council|notary/, ["dark", "white"]],
  [/post|letter|courier|messeng|runner/, ["satchel"]],
  [/lamp|light/, ["lamp"]],
  [/glass|glaz|window|lens/, ["apron", "glasses"]],
  [/music|harp|sing|bard|play|lute|organ/, ["shawl"]],
  [/weav|tailor|sew|seam|dye|cloth/, ["apron", "rolled"]],
];
const wearsOf = (trade: string) => {
  const t = trade.toLowerCase();
  return new Set(TRADES.filter(([r]) => r.test(t)).flatMap(([, w]) => w));
};
const SIDES = [-1, 1] as const;

// ── parts all peoples share ──────────────────────────────────────────
/** Brows, a nose and cheeks that catch the light: what makes a face somebody's. */
const face = ({ t, s, q }: Cut, { nose = 1, brow = 1, arch = 0 } = {}) => {
  const [hw, hh, hd] = s.build.head;
  t.as({ small: true }, () => {
    t.put("nose", "head", [0, -hh * 0.14, hd * 0.9], [hw * 0.15 * nose, hh * 0.3 * nose, hd * 0.24 * nose], s.skin);
    for (const i of SIDES)
      t.put(
        "brow",
        "head",
        [i * hw * 0.38, hh * (0.33 + q(41) * 0.05), hd * 0.93],
        [hw * 0.2 * brow, hw * 0.2 * brow, hd * 0.05],
        s.hair.clone().multiplyScalar(0.8),
        [0, i * 0.25, i * (-arch - 0.05 + (q(42) - 0.5) * 0.2)],
      );
  });
};
/** Hair over the back and top of the head, a fringe or a parting, leaving the face free. */
/** A hairdo of figure.ts (`HAIRDOS`), on this head; `long` stretches what falls. */
const hair = ({ t, s }: Cut, kind: string, long = 1) => {
  const [hw, hh, hd] = s.build.head;
  t.put(`hair ${kind}`, "head", [0, 0, 0], [hw * 1.04, hh * 1.04 * long, hd * 1.04], s.hair);
};
const hems = (t: Tailor, b: Build, long: number, col: THREE.Color | string, trim: THREE.Color | string | null, wide = 1.6, split = false) => {
  t.as({ stands: true, sways: 0.5 }, () => {
    t.put(split ? "slit" : "skirt", "lap", [0, 0, 0], [b.belly[0] * wide, long, b.belly[1] * wide * 1.05], col);
    if (trim) t.put("trim", "lap", [0, -long * 0.95, 0], [b.belly[0] * wide * 1.03, long * 0.08, b.belly[1] * wide * 1.09], trim);
  });
};

/** Each people dresses its own way, and each trade within it. */
const DRESS: Record<People, (c: Cut) => void> = {
  // Long and narrow: hair to the waist, high collars, robes to the ground, a cloak that moves late.
  elf(c) {
    const { t, s, q, pick, second, rank, wears, old } = c;
    const b = s.build;
    const [hw, hh, hd] = b.head;
    face(c, { nose: 0.9, brow: 0.85, arch: 0.12 });
    // Long ears that rise backwards: the first thing one sees of an elf, from any side.
    for (const i of SIDES)
      t.put("ear elf", "head", [i * hw * 0.95, hh * 0.0, -hd * 0.1], [i * 0.8, 0.78, 0.8], s.skin, [0.95, 0, i * -0.42]);
    // Long straight hair, worn loose, half up, in a high tail, in two plaits or a crown of plaits.
    const style = Math.floor(q(30) * 5);
    // Hair of locks from the crown; loose, it falls as one mass down the back (`hairdo` in figure.ts).
    const loose = style === 0 || style === 1 || style === 4;
    const long = (s.woman ? 1 : 0.8) * (0.85 + q(31) * 0.3);
    hair(c, loose ? "elf long" : "elf short");
    t.as({ sways: 1 }, () => {
      if (loose) {
        hair(c, "elf long hang", long);
        // a mass under the locks, so that the hair is one shape from behind and not boards
        t.put("fall", "head", [0, -hh * 0.3, -hd * 0.55], [hw * 1.75, hh * 4.1 * long, hd * 0.7], s.hair.clone().multiplyScalar(0.85));
      }
      else hair(c, "elf short hang", 1);
      if (style === 2) t.put("tail", "head", [0, hh * 0.62, -hd * 0.86], [hw * 0.38, hh * 4.2 * long, hw * 0.38], s.hair, [0.42, 0, 0]);
      if (style === 3)
        for (const i of SIDES) t.put("braid", "head", [i * hw * 0.6, -hh * 0.45, -hd * 0.62], [hw * 0.3, hh * 4.6 * long, hw * 0.3], s.hair, [-0.12, 0, i * 0.05]);
      if (style === 4) t.put("ball", "head", [0, hh * 0.42, -hd * 1.0], [hw * 0.36, hw * 0.3, hw * 0.3], s.hair);
    });
    // A circlet, a diadem with a stone, or for the great houses both.
    t.as({ small: true }, () => {
      const metal = rank > 0.6 || q(32) > 0.5 ? GOLD : SILVER;
      if (rank > 0.2 || q(33) > 0.4)
        t.put("circlet", "head", [0, hh * 0.3, hd * 0.02], [hw * 1.0, hw * 1.0, hd * 1.0], metal, [-0.14, 0, 0]);
      if (rank > 0.6) t.put("gem", "head", [0, hh * 0.46, hd * 1.02], [hw * 0.09, hw * 0.12, hw * 0.06], pick(["#8ad0ff", "#e0a0ff", "#a0ffd0"], 34));
    });
    const dark = wears.has("dark");
    const robe = dark ? new THREE.Color(pick(["#2e2a44", "#24323a", "#3a2a3a"], 35)) : s.coat;
    const trim = rank > 0.5 ? new THREE.Color(GOLD) : second;
    // The high collar, standing up round the neck, open at the front.
    t.put("trunk elf", "back", [0, 0, 0], [c.plump * (s.woman ? 0.93 : 1), 1, c.plump], second);
    t.put("coat elf", "back", [0, 0, 0], [c.plump * (s.woman ? 0.93 : 1), 1, c.plump], robe);
    t.put("collar elf", "back", [0, 0, 0], [c.plump, 1, c.plump], wears.has("white") ? "#f4f2ec" : trim);
    // A band down the front, and a sash or a belt of linked silver.
    t.put("belt", "back", [0, 0.1, 0.0], [0.122 * c.plump, 0.026, 0.095 * c.plump], q(36) > 0.5 ? SILVER : trim);
    if (wears.has("stars"))
      t.as({ small: true }, () => {
        for (let i = 0; i < 9; i++)
          t.put("ball", "back", [(q(50 + i) - 0.5) * b.wide * 1.6, b.spine * (0.1 + q(60 + i) * 0.85), b.belly[1] * 1.1], [0.012, 0.012, 0.006], "#f4e8a0");
      });
    if (wears.has("tabard"))
      t.put("tabard", "back", [0, b.spine * 0.42, b.belly[1] * 1.12], [b.wide * 0.7, b.spine * 0.95, 0.014], SILVER);
    if (wears.has("glasses") && (old || q(37) > 0.5)) glasses(c);
    // Long robe to the ground; men of the houses wear a long tunic over trousers more often.
    // A tunic over trousers for some of the men, never under an open over-robe (a leg would show to the hip).
    const overRobe = rank > 0.45 || q(55) > 0.7;
    const length = !s.woman && q(38) > 0.55 && rank < 0.6 && !overRobe ? b.hip * 0.62 : b.hip * 0.95;
    hems(t, b, length, robe, trim, 1.55, length > b.hip * 0.8);
    // Under a long robe the legs are in the robe's colour, a shade darker: one sees them only when sitting.
    if (length > b.hip * 0.8) {
      s.limbs[2] = s.limbs[3] = robe.clone().multiplyScalar(0.7);
      s.longRobe = true;
    }
    if (overRobe) {
      // An over-robe, open down the front, from the shoulders to the ground.
      const over = pick(["#e8e4dc", "#c8cce0", "#3a3466", "#5a7a8a", "#6a3a4a"], 56);
      t.put("vest elf", "back", [0, 0, 0], [c.plump * 1.04, 1, c.plump * 1.06], over);
      t.as({ stands: true, sways: 0.7 }, () =>
        t.put("overskirt", "lap", [0, 0.01, 0], [b.belly[0] * 1.9, b.hip * 0.97, b.belly[1] * 2.05], over),
      );
    }
    // Bell sleeves are drawn by Crew (`Look.sleeves`). A cloak or a mantle for most.
    if (q(39) > 0.3 || rank > 0.5)
      t.as({ stands: true, sways: 1 }, () => {
        const cloak = rank > 0.5 ? pick(["#3a3466", "#5a2a3a", "#2a4a52", "#e8e4dc"], 40) : pick(SECOND.elf, 40);
        t.put("cloak", "back", [0, b.spine * 0.97, -b.belly[1] * 0.95], [b.wide * 1.45, b.spine * 0.97 + b.hip * (rank > 0.5 ? 0.97 : 0.8), b.belly[1] * 0.9], cloak);
        t.as({ small: true }, () => {
          for (const i of SIDES) t.put("gem", "back", [i * b.wide * 0.55, b.spine * 0.93, b.belly[1] * 0.75], [0.022, 0.022, 0.014], GOLD);
        });
      });
    if (wears.has("satchel")) t.put("satchel", "back", [b.wide * 0.75, b.spine * 0.05, -b.belly[1] * 1.15], [0.9, 0.9, 0.7], "#6a5440", [0, Math.PI / 2 + 0.5, 0]);
  },
  // Every shape and age, dressed for the work: aprons, caps, rolled sleeves, belts with tools, beards.
  human(c) {
    const { t, s, q, pick, second, old, plump, child, wears, rank } = c;
    const b = s.build;
    const [hw, hh, hd] = b.head;
    face(c, { nose: 1.1 + q(43) * 0.3, brow: 1.1 });
    for (const i of SIDES) t.put("ear", "head", [i * hw * 0.98, -hh * 0.02, -hd * 0.02], [hw * 0.15, hh * 0.24, hd * 0.18], s.skin);
    const style = Math.floor(q(30) * 6);
    const bald = !s.woman && old && q(44) > 0.4;
    // Short hair, curls, a bob, a bun, a plait, or what is left round the back.
    // Cropped, curly, a fringe, a bob, long, in a knot or a plait, or a rim of what is left.
    if (bald) hair(c, "human rim");
    else if (style === 1) hair(c, "human curls");
    else if (child || style === 5) hair(c, "human fringe");
    else if (s.woman && (style === 2 || style === 3)) {
      hair(c, "human bob");
      t.as({ sways: 0.7 }, () => {
        hair(c, style === 2 ? "human bob hang" : "human long hang", 1);
        t.put("fall", "head", [0, -hh * 0.25, -hd * 0.55], [hw * 1.8, hh * (style === 2 ? 1.1 : 2.6), hd * 0.7], s.hair.clone().multiplyScalar(0.85));
      });
    } else hair(c, s.woman ? "human bob" : "human crop");
    if (s.woman && !child) {
      if (style === 0 || style === 1) t.put("ball", "head", [0, hh * 0.3, -hd * 1.02], [hw * 0.46, hw * 0.44, hw * 0.44], s.hair);
      else if (style === 4) t.as({ sways: 0.8 }, () => t.put("braid", "head", [0, -hh * 0.3, -hd * 0.9], [hw * 0.3, hh * 2.6, hw * 0.3], s.hair));
    }
    if (child && s.woman) for (const i of SIDES) t.put("tail", "head", [i * hw * 0.85, hh * 0.1, -hd * 0.4], [hw * 0.24, hh * 0.9, hw * 0.24], s.hair, [0, 0, i * 0.6]);
    // Headwear by trade, and by whim.
    const hatted = wears.has("cap") || wears.has("straw") || wears.has("kerchief") || (!child && q(45) > 0.72);
    if (hatted) {
      const kind = wears.has("straw") ? "straw" : wears.has("kerchief") ? "kerchief" : wears.has("cap") || !s.woman ? "flatcap" : "bonnet";
      const col = kind === "straw" ? "#d8c080" : kind === "kerchief" ? (wears.has("white") ? "#f6f4ee" : second) : pick(["#4a4038", "#3a4048", "#5a4a3a", "#6a5a4a"], 46);
      if (kind === "straw") t.put("hat", "head", [0, hh * 0.62, 0], [hw * 1.2, hh * 0.38, hd * 1.2], col);
      if (kind === "flatcap") {
        t.put("flatcap", "head", [0, hh * 0.55, hd * 0.05], [hw * 1.12, hh * 0.4, hd * 1.18], col, [-0.15, 0, 0]);
      }
      if (kind === "kerchief" || kind === "bonnet") {
        // tied over the hair, the hair still showing at the brow; a knot and two ends behind
        t.put("kerchief", "head", [0, hh * 0.12, -hd * 0.06], [hw * 1.13, hh * 1.1, hd * 1.13], col);
        t.put("ball", "head", [0, -hh * 0.1, -hd * 1.08], [hw * 0.22, hw * 0.18, hw * 0.16], col);
        for (const i of SIDES) t.put("lock", "head", [i * hw * 0.12, -hh * 0.15, -hd * 1.1], [hw * 0.22, hh * 0.9, hd * 0.12], col, [0.25, 0, i * 0.3]);
      }
    }
    // Beards and moustaches on many of the men, grey with the years.
    if (!s.woman && !child) {
      const beard = q(35);
      if (beard > 0.55) t.put("beard", "head", [0, -hh * 0.6, hd * 0.48], [hw * 0.8, hh * (0.4 + q(47) * 0.35), hd * 0.55], s.hair);
      if (beard > 0.35) t.put("moustache", "head", [0, -hh * 0.36, hd * 0.95], [hw * 0.42, hh * 0.08, hd * 0.12], s.hair);
    }
    if (wears.has("glasses") || (old && q(48) > 0.6)) glasses(c);
    // A shirt under a waistcoat or a coat; children in a smock.
    const across: V = [plump * (s.woman ? 0.93 : 1), 1, plump];
    t.put("trunk human", "back", [0, 0, 0], across, second);
    t.put("coat human", "back", [0, 0, 0], across, s.coat);
    // A waistcoat over the shirt for many, with its buttons.
    if (!child && q(49) > 0.45 && !wears.has("jacket")) {
      t.put("vest human", "back", [0, 0, 0], across, second);
      t.as({ small: true }, () => {
        for (let i = 0; i < 4; i++)
          t.put("ball", "back", [0.03, 0.12 + i * 0.075, b.belly[1] * 1.08 * plump + 0.012], [0.011, 0.011, 0.007], "#d8c8a0");
      });
    }
    if (wears.has("jacket"))
      t.as({ small: true }, () => {
        for (let i = 0; i < 4; i++) t.put("ball", "back", [b.wide * 0.18, b.spine * (0.2 + i * 0.2), b.belly[1] * 1.12], [0.014, 0.014, 0.008], GOLD);
      });
    if (wears.has("shawl") && s.woman) t.put("mantle", "back", [0, b.spine * 0.98, 0], [b.wide * 1.1, b.spine * 0.45, b.belly[1] * 1.25], pick(["#8a3a4a", "#3a5a6a", "#7a6a3a", "#5a3a6a"], 51));
    // Aprons for whoever works with their hands: white in the kitchen, leather at the engines.
    const apron = wears.has("apron") || wears.has("leather") || (!child && q(36) > 0.75);
    if (apron) {
      const col = wears.has("leather") ? "#6a4a32" : wears.has("white") ? "#f2efe6" : second;
      t.put("bib human", "back", [0, 0, 0], across, col);
      t.as({ stands: true, sways: 0.3 }, () => t.put("apronskirt", "lap", [0, 0, 0], [b.belly[0] * 1.62 * plump, b.hip * 0.52, b.belly[1] * 1.7 * plump], col));
    }
    t.put("belt", "back", [0, b.spine * 0.06, 0], [b.belly[0] * 1.08 * mix(1, plump, 0.5), 0.04, b.belly[1] * 1.13 * mix(1, plump, 0.5)], "#4a3424");
    // and its buckle
    t.as({ small: true }, () =>
      t.put("pouch", "back", [0, b.spine * 0.06, b.belly[1] * 1.13 * mix(1, plump, 0.5) + 0.006], [0.05, 0.04, 0.012], "#c8a050"),
    );
    if (wears.has("tools"))
      t.as({ small: true }, () => {
        for (const i of SIDES) t.put("pouch", "back", [i * b.belly[0] * 0.9, b.spine * 0.0, b.belly[1] * 0.6], [0.07, 0.09, 0.05], "#5a3e2a");
        t.put("tool", "back", [b.belly[0] * 1.05, -b.spine * 0.12, 0.0], [0.02, 0.2, 0.02], "#8a8e96");
      });
    // Skirts for many of the women, to the shin; a smock for the little ones.
    if ((s.woman && q(37) > 0.3) || child) hems(t, b, b.hip * (child ? 0.45 : 0.68), child ? s.coat : pick(["#5a4a3a", "#3a4a5a", "#6a3a3a", "#4a5a3a", s.coat.getStyle()], 52), null, child ? 1.4 : 1.55);
    else if (!child && rank > 0.5) t.as({ stands: true, sways: 0.5 }, () => t.put("tails", "lap", [0, 0, -b.belly[1] * 0.9], [b.belly[0] * 1.2, b.hip * 0.45, 0.02], s.coat));
  },
  // Small and quick: leaves and petals, hair like a flower, wings of four kinds, a light of their own.
  fairy(c) {
    const { t, s, q, pick } = c;
    const b = s.build;
    const [hw, hh, hd] = b.head;
    face(c, { nose: 0.7, brow: 0.8, arch: 0.18 });
    for (const i of SIDES)
      t.put("ear elf", "head", [i * hw * 0.95, hh * 0.04, -hd * 0.06], [i * 0.42, 0.4, 0.42], s.skin, [0.8, 0, i * -0.5]);
    const style = Math.floor(q(30) * 4);
    // Light, tousled hair whose tips turn out like petals; some long, falling behind.
    hair(c, style === 3 ? "fairy fringe" : "fairy wild");
    t.as({ sways: 1 }, () => {
      if (style === 1) {
        hair(c, "fairy long hang", 1);
        t.put("fall", "head", [0, -hh * 0.3, -hd * 0.55], [hw * 1.7, hh * 2.6, hd * 0.65], s.hair.clone().multiplyScalar(0.85));
      }
      if (style === 2) t.put("ball", "head", [0, hh * 0.78, -hd * 0.5], [hw * 0.5, hw * 0.5, hw * 0.5], s.hair);
    });
    // A flower or a leaf in the hair.
    t.as({ small: true }, () =>
      t.put("bloom", "head", [hw * 0.7, hh * 0.55, hd * 0.2], [hw * 0.3, hw * 0.3, hw * 0.3], pick(["#f6a0c0", "#ffe080", "#ffffff", "#c0a0ff", "#ff9a70"], 53)),
    );
    // A bodice of overlapping leaves, a skirt of petals in two rings, bare arms.
    t.put("trunk fairy", "back", [0, 0, 0], [c.plump * (s.woman ? 0.93 : 1), 1, c.plump], s.skin);
    t.put("vest fairy", "back", [0, 0, 0], [c.plump * (s.woman ? 0.93 : 1), 1, c.plump], s.coat);
    t.as({ small: true }, () => {
      for (let i = 0; i < 4; i++)
        t.put("petal", "back", [(i % 2 ? 1 : -1) * b.wide * 0.35, b.spine * (0.35 + Math.floor(i / 2) * 0.3), b.belly[1] * 0.95], [b.wide * 0.6, b.spine * 0.35, b.wide * 0.2], c.second, [Math.PI, 0, (i % 2 ? -1 : 1) * 0.4]);
    });
    // Two rings of petals, the inner one longer, in two colours.
    t.as({ sways: 0.5 }, () => {
      const long = s.woman ? b.hip * (0.42 + q(54) * 0.25) : b.hip * 0.3;
      t.put("petals", "lap", [0, 0.005, 0], [b.belly[0] * 1.5, long, b.belly[1] * 1.6], pick(COATS.fairy, 39), [0, q(57) * 3, 0]);
      t.put("petals", "lap", [0, 0.01, 0], [b.belly[0] * 1.7, long * 0.7, b.belly[1] * 1.8], c.second, [0, q(58) * 3 + 0.4, 0]);
    });
    if (c.wears.has("satchel")) t.put("satchel", "back", [b.wide * 0.7, b.spine * 0.05, -b.belly[1] * 1.1], [0.4, 0.4, 0.35], "#8a6a4a", [0, Math.PI / 2 + 0.5, 0]);
  },
};
const glasses = ({ t, s }: Cut) => {
  const [hw, hh, hd] = s.build.head;
  t.as({ small: true }, () => {
    for (const i of SIDES) t.put("rim", "head", [i * hw * 0.4, hh * 0.08, hd * 1.0], [hw * 0.22, hw * 0.22, hw * 0.22], "#c8a050");
  });
};
/**
 * How somebody looks. The people comes from `who.people` (the rules); without it `peopleOf(id)`. Trade and
 * standing choose clothes; age, build and face come from the id.
 */
export const lookOf = (who: Who): Look => {
  const { id } = who;
  const folk = who.people ?? peopleOf(id);
  const seed = seedOf(id);
  // Every choice of the look asks its own question of the id: no two ids give the same answers. The nineteen
  // have some of the answers given by hand (look-nineteen.ts).
  const made = NINETEEN[id];
  const q = (n: number) => made?.force?.[n] ?? hashOf(`${n}|${id}`);
  const pick = <T>(list: readonly T[], n: number): T => list[Math.floor(q(n) * list.length) % list.length];
  const tone = (c: string, n: number, by = 0.14) => new THREE.Color(c).multiplyScalar(1 - by / 2 + q(n) * by);
  const woman = who.sex ? who.sex === "f" : (who.woman ?? q(1) > 0.5);
  const STAGE = { child: 0.08, young: 0.28, grown: 0.5, old: 0.82 } as const;
  // Most are grown; elves live long and few look old; a few humans are children.
  // The rules count `age` in years; a share of a life is below 1.5.
  const years = who.age !== undefined && who.age > 1.5 ? who.age / { elf: 700, human: 90, fairy: 160 }[folk] : who.age;
  const age =
    (who.life ? STAGE[who.life] + (q(2) - 0.5) * 0.08 : undefined) ??
    years ??
    (folk === "human" && q(2) < 0.12 ? 0.02 + q(40) * 0.12 : folk === "elf" ? 0.25 + q(2) ** 1.6 * 0.6 : 0.2 + q(2) ** 1.4 * 0.75);
  const child = age < 0.15;
  const old = age > 0.68;
  // The rules' word for the build wins; without it the id decides.
  const FAT = { slight: 0.82, slender: 0.9, lean: 0.94, sturdy: 1.1, broad: 1.14, stout: 1.38 } as const;
  const plump = who.build
    ? FAT[who.build] * (folk === "human" ? 1 : mix(1, 1 / FAT[who.build], 0.4))
    : { elf: 0.9 + q(3) * 0.16, human: 0.86 + q(3) * 0.46, fairy: 0.9 + q(3) * 0.2 }[folk];
  const build = buildOf(folk, {
    fat: plump * (woman ? 0.95 : 1),
    lean: old && folk === "human" ? 0.12 : 0,
    wide: (woman ? 0.9 : 1) * (who.build === "broad" ? 1.14 : who.build === "slight" ? 0.92 : 1),
    head: child ? 1.22 : 1,
    legs: child ? 0.86 : 1,
  });
  const own = (c: string | undefined, or: THREE.Color) => (c ? new THREE.Color(c) : or);
  const skin = own(made?.skin, tone(pick(SKINS[folk], 4), 5));
  const hair = old ? tone(pick(GREYS, 6), 7) : tone(pick(HAIRS[folk], 6), 7);
  // No hair is as bright as a lamp: pale and white hair stays a little below white.
  const top = Math.max(hair.r, hair.g, hair.b);
  if (top > 0.5) hair.multiplyScalar(0.5 / top);
  if (made?.hair) hair.set(made.hair);
  const coat = own(made?.coat, tone(pick(COATS[folk], 8), 9));
  const second = own(made?.second, tone(pick(SECOND[folk], 10), 11));
  const legs = own(made?.legs, tone(pick(LEGS[folk], 12), 13));
  const kinds: Wings[] = ["dragonfly", "moth", "leaf", "glass"];
  const wing = made?.wings ?? pick(kinds, 20);
  const t = new Tailor();
  const tall = (made?.tall ?? 1) * (child ? 0.52 + age * 2.2 : (woman ? 0.965 : 1) * (0.95 + q(14) * 0.1) * (old ? 0.98 : 1));
  const s: Look = {
    ...{ folk, build, woman, age, skin, hair, coat, seed, tall },
    ...{ keeper: !!who.keeper, agent: !!who.agent, trade: who.trade ?? "" },
    bits: t.bits,
    limbs: [coat, coat, legs, legs, new THREE.Color(folk === "fairy" ? "#6a7a4a" : "#3a2e2a")],
    eyes: {
      at: folk === "fairy" ? [0.33, 0.06, 0.88] : folk === "elf" ? [0.33, 0.08, 0.9] : [0.33, 0.07, 0.91],
      r: folk === "fairy" ? 0.22 : folk === "elf" ? 0.15 : 0.15,
      col: new THREE.Color("#ffffff"),
      iris: tone(pick(IRIS[folk], 15), 16),
      lid: skin.clone().multiplyScalar(0.72),
      shape: folk === "elf" ? [1.3, 0.72] : folk === "fairy" ? [1.05, 1.12] : [1.12, 0.86],
      tilt: folk === "elf" ? 0.22 : folk === "fairy" ? 0.12 : 0,
    },
    mouth: { at: [0, -0.5, 0.9], w: folk === "fairy" ? 0.8 : 0.9, col: skin.clone().lerp(new THREE.Color("#a8504a"), 0.45).multiplyScalar(0.9) },
    wings:
      folk === "fairy"
        ? { kind: wing, col: tone(pick(WINGS[wing], 21), 22), vein: tone("#6a5a4a", 23), long: 0.9 + q(24) * 0.3 }
        : null,
    glow: folk === "fairy" ? 0.6 + q(25) * 0.4 : 0,
    sleeves: "plain",
    robed: false,
    longRobe: false,
  };
  t.put(`skull ${folk}`, "head", [0, 0, 0], build.head, skin);
  // The neck goes into the head: the trunk is drawn by Crew from the bones, in the colour of the coat.
  const rank = who.standing ?? made?.standing ?? (folk === "elf" ? q(26) ** 2 * 0.8 : q(26) ** 3 * 0.5);
  const wears = wearsOf(who.trade ?? "");
  s.sleeves = folk === "elf" ? (q(27) > 0.25 ? "bell" : "plain") : folk === "fairy" ? "bare" : wears.has("rolled") || q(27) > 0.6 ? "rolled" : "plain";
  if (s.sleeves === "bare" || s.sleeves === "rolled") s.limbs[1] = skin;
  if (s.sleeves === "bare") s.limbs[0] = skin;
  DRESS[folk]({ t, s, q, pick, second, legs, old, plump: mix(1, plump, 0.6), child, rank, wears });
  s.robed = t.bits.some((x) => x.part === "cloak" || x.part === "overskirt" || x.part === "mantle");
  made?.extra?.((part, on, at, size, col, turn) => t.put(part, on, at, size, col, turn), {
    ...{ head: build.head, spine: build.spine, belly: build.belly, hip: build.hip, wide: build.wide },
  });
  if (who.keeper)
    t.as({ small: true }, () =>
      t.put("ball", "back", [0, 0.05, build.belly[1] * 1.25], [0.035, 0.035, 0.02], GOLD),
    );
  return s;
};

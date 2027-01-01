/**
 * The bodies of the six peoples, in the streets and in the houses. How they are built and how they move is in
 * `walkers.ts`; here is what one sees of it. Everybody is put together from the same few solids, stretched and
 * coloured by who they are, so that ninety who all differ still take about as many calls as one.
 */
import * as THREE from "three";
import {
  mergeGeometries,
  mergeVertices,
} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Pose as Theirs } from "../figure/person";
import { clamp, dice, mix, smooth } from "./base";
import type { Stuffs } from "./stuff";
import type { People } from "./types";
import {
  buildOf,
  fit,
  HEEL,
  limbs,
  shoulder,
  type Build,
  type Pose,
  type V,
} from "./walkers";

const BRASS = "#d9a441";
const IRON = "#5a5a62";
const LEATHER = "#5b3f2c";
/** A number that is always the same for the same name. */
export const seedOf = (id: string) => {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 99991;
  return h;
};

/** What somebody holds or carries. */
export type Prop =
  | "mug"
  | "box"
  | "book"
  | "sack"
  | "hammer"
  | "tongs"
  | "pick"
  | "sword"
  | "poker"
  | "ladle"
  | "rag"
  | "sticks"
  | "mallet"
  | "quill"
  | "spanner"
  | "blade"
  | "bread"
  | "blanket"
  // what is carried through the streets: big enough to be known from over the roofs
  | "yoke"
  | "tray"
  | "barrow"
  | "ashes"
  | "keg"
  | "coal"
  | "roll"
  | "blades"
  | "ladder"
  | "climb"
  | "rungs"
  | "brush"
  | "ingots"
  | "basket"
  | "wheel"
  | "letter"
  | "map"
  | "brolly"
  | "spear"
  | "shovel"
  | "bag";

/** One solid of somebody, moved, turned and stretched once and for all. */
interface Bit {
  part: string;
  on: On;
  /** three directions and a place, by columns */
  m: Float32Array;
  col: THREE.Color;
  /** too small to be seen from far off */
  small: boolean;
  /** only in the street: nobody sits on their cloak, or lies on their pack */
  stands: boolean;
  /** clothes: they come off in the tub */
  worn: boolean;
}
type On = "head" | "back" | "lap";

/** How somebody looks, whatever they do. */
export interface Shape {
  folk: People;
  build: Build;
  /** how big they are among their own people */
  tall: number;
  woman: boolean;
  /** 0 is young, 1 is grey */
  age: number;
  skin: THREE.Color;
  hair: THREE.Color;
  coat: THREE.Color;
  bits: Bit[];
  /** upper arm, forearm, thigh, shin, foot */
  limbs: THREE.Color[];
  bare: boolean;
  eyes: { at: V; r: number; col: THREE.Color };
  mouth: { at: V; w: number; col: THREE.Color };
  keeper: boolean;
  agent: boolean;
  seed: number;
}

const SKINS: Record<People, readonly string[]> = {
  goblin: ["#7f9f4a", "#97a850", "#68893f", "#a9a357", "#5d8a58", "#8b8a42"],
  gnome: ["#e6ab88", "#d39270", "#b97a58", "#8a5a42", "#efbf9f"],
  troll: ["#73869a", "#8794a0", "#637a86", "#8c8d8b", "#6d8a88"],
  orc: ["#96583f", "#76704a", "#a0614a", "#65704f", "#7f4a3c"],
  human: ["#f0cdb0", "#dba986", "#c08a62", "#8e5f42", "#6b4632"],
  dwarf: ["#dd9d7c", "#c98a66", "#a0664a", "#e9b69a"],
};
const HAIRS: Record<People, readonly string[]> = {
  goblin: ["#3a3a2c", "#6a3a24", "#23262a", "#8a5a2a"],
  gnome: ["#c8642e", "#7a4a2c", "#d9a54e", "#4a3428", "#a84a3a"],
  troll: ["#5f7a3a", "#4a6a48", "#7a8a3a", "#6a6a4a"],
  orc: ["#231d20", "#4a2420", "#38302a", "#6a2a1e"],
  human: ["#5b4030", "#2c2628", "#b08a50", "#7c452a"],
  dwarf: ["#b5552a", "#6a3e24", "#c99a4a", "#3a2c28", "#8a3a24"],
};
const GREYS = ["#98948b", "#7f7c79", "#b0aa9e"];
const COATS: Record<People, readonly string[]> = {
  goblin: ["#8a5a3a", "#5f6a48", "#7a4a4e", "#94783a", "#4f6468", "#6a5070"],
  gnome: ["#2f7a74", "#a83c34", "#3f5f9a", "#c08a2e", "#6a4a86", "#4a7a3a"],
  troll: ["#7a6048", "#5e5044", "#8c7452", "#6a5a5e", "#54604c"],
  orc: ["#6a2c2a", "#3e3a42", "#7a4a2a", "#4a3430", "#3a4a56"],
  human: ["#6a7a4a", "#3e5a7a", "#8a4a42", "#7a6a54", "#54486a", "#a07a3a"],
  dwarf: ["#7a3a34", "#3a5468", "#5a5a3a", "#6a4a2e", "#4a3a5a"],
};
const SECOND: Record<People, readonly string[]> = {
  goblin: ["#b59a5e", "#8a8a6a", "#a8623a", "#6f8a8a", "#c2b48a"],
  gnome: ["#efe2c4", "#e6cfa6", "#d8e0d8", "#f0d9c0"],
  troll: ["#a08a66", "#8a7a6a", "#5c4a3c", "#93805a"],
  orc: ["#8a7a5e", "#5e5248", "#a08a5a", "#6e5a54"],
  human: ["#cdbb97", "#a89a86", "#8f9a9e", "#b89a6a"],
  dwarf: ["#8a8f98", "#a08458", "#6e767e", "#b09a72"],
};
const LEGS: Record<People, readonly string[]> = {
  goblin: ["#5a4a36", "#4a5048", "#6a5a3a", "#54404a"],
  gnome: ["#54403a", "#3a4a5e", "#5e4a2e", "#4a3a54"],
  troll: ["#5a4838", "#6a5644", "#4a4640"],
  orc: ["#38302e", "#4a3a2e", "#2e343c", "#54342c"],
  human: ["#4a4038", "#3a4048", "#5a4a34", "#463a46"],
  dwarf: ["#3e3a3a", "#54422e", "#34424a", "#4a3436"],
};

// ── how somebody is put together ─────────────────────────────────────
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);
/** Left, up and forward from the middle of the head, from the hips along the back, or from the hips along the thighs. */
class Tailor {
  bits: Bit[] = [];
  small = false;
  stands = false;
  worn = false;
  private push(
    part: string,
    on: On,
    at: V,
    size: V,
    col: THREE.Color | string,
  ) {
    M.compose(new THREE.Vector3(...at), Q, new THREE.Vector3(...size));
    const e = M.elements;
    this.bits.push({
      ...{
        part,
        on,
        col: typeof col === "string" ? new THREE.Color(col) : col,
      },
      m: new Float32Array([
        ...[e[0], e[1], e[2], e[4], e[5], e[6]],
        ...[e[8], e[9], e[10], e[12], e[13], e[14]],
      ]),
      ...{ small: this.small, stands: this.stands, worn: this.worn },
    });
  }
  put(
    part: string,
    on: On,
    at: V,
    size: V,
    col: THREE.Color | string,
    turn: V = [0, 0, 0],
  ) {
    Q.setFromEuler(E.set(...turn, "YXZ"));
    this.push(part, on, at, size, col);
  }
  /** From one point to another. What bends bends to the front, turned by `spin`. */
  aim(
    part: string,
    on: On,
    a: V,
    b: V,
    r: number,
    col: THREE.Color | string,
    { deep = r, spin = 0 } = {},
  ) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const l = d.length();
    Q.setFromUnitVectors(UP, d.normalize()).multiply(
      new THREE.Quaternion().setFromAxisAngle(UP, spin),
    );
    this.push(part, on, a, [r, l, deep], col);
  }
  /** What is drawn in here is worn, small, or only for the street. */
  as(what: Partial<Pick<Bit, "small" | "stands" | "worn">>, draw: () => void) {
    const { small, stands, worn } = this;
    Object.assign(this, what);
    draw();
    Object.assign(this, { small, stands, worn });
  }
}
const lit = (c: THREE.Color, by: number) => c.clone().multiplyScalar(by);

export const shapeOf = (
  id: string,
  {
    folk,
    agent = false,
    keeper = false,
  }: { folk: People; agent?: boolean; keeper?: boolean },
): Shape => {
  const seed = seedOf(id);
  // Two names that differ by one letter have nothing in common.
  const own = Math.floor(dice(seed * 0.37 + 5) * 9973);
  const q = (n: number) => dice(own + n * 17.3);
  const pick = <T>(list: readonly T[], n: number): T =>
    list[Math.floor(q(n) * list.length) % list.length];
  const tone = (c: string, n: number, by = 0.16) =>
    new THREE.Color(c).multiplyScalar(1 - by / 2 + q(n) * by);
  const woman = q(1) > 0.5;
  const age = q(2) ** 1.4;
  const old = age > 0.62;
  const plump = {
    goblin: 0.86 + q(3) * 0.44,
    gnome: 0.86 + q(3) * 0.28,
    troll: 0.88 + q(3) * 0.24,
    orc: 0.9 + q(3) * 0.22,
    human: 0.88 + q(3) * 0.4,
    dwarf: 0.9 + q(3) * 0.22,
  }[folk];
  const build = buildOf(folk, {
    fat: plump * (woman ? 0.95 : 1),
    lean: old ? (folk === "orc" ? 0.06 : 0.13) : 0,
    wide: woman ? 0.9 : 1,
  });
  const skin = tone(pick(SKINS[folk], 4), 5);
  const hair =
    old && folk !== "troll"
      ? tone(pick(GREYS, 6), 7)
      : tone(pick(HAIRS[folk], 6), 7);
  const coat = tone(pick(COATS[folk], 8), 9);
  const second = tone(pick(SECOND[folk], 10), 11);
  const legs = tone(pick(LEGS[folk], 12), 13);
  const t = new Tailor();
  const s: Shape = {
    ...{ folk, build, woman, age, skin, hair, coat, keeper, agent, seed },
    tall: (woman ? 0.965 : 1) * (0.94 + q(14) * 0.12) * (old ? 0.98 : 1),
    ...{
      bits: t.bits,
      limbs: [coat, coat, legs, legs, new THREE.Color("#33282a")],
    },
    bare: false,
    eyes: { at: [0.06, 0.02, 0.15], r: 0.03, col: new THREE.Color("#ffffff") },
    mouth: { at: [0, -0.07, 0.15], w: 1, col: new THREE.Color("#7c3434") },
  };
  // The trunk is as thick as the body is.
  const across = (part: string, col: THREE.Color, grow = 1) =>
    t.put(
      part,
      "back",
      [0, 0, 0],
      [plump * (woman ? 0.93 : 1) * grow, 1, plump * grow],
      col,
    );
  t.put(`skull ${folk}`, "head", [0, 0, 0], [1, 1, 1], skin);
  t.as({ worn: true }, () =>
    DRESS[folk]({ t, s, q, pick, across, second, legs, old, plump }),
  );
  if (keeper)
    // Whoever keeps a house has its master cog at the belt.
    t.put(
      "cog",
      "back",
      [0, 0.045, build.belly[1] + 0.075],
      [0.085, 0.085, 0.05],
      BRASS,
    );
  if (agent)
    // A guest gets a lamp on a pole at the gate, so that nobody walks into them, or they into the lava.
    t.as({ stands: true }, () => {
      const z = -build.belly[1] - 0.05;
      const x = build.wide * 0.6;
      const top = build.spine + build.neck[1] + build.head[1] + 0.34;
      const wood = "#8a5f34";
      t.aim("rod", "back", [x, 0.02, z], [x, top, z], 0.016, wood);
      t.aim("rod", "back", [x, top, z], [x, top + 0.02, z + 0.2], 0.014, wood);
      const at: V = [x, top - 0.13, z + 0.19];
      t.put("lamp", "back", at, [1, 1, 1], "#ffffff");
      for (const y of [-0.085, 0.085])
        t.put(
          "box",
          "back",
          [at[0], at[1] + y, at[2]],
          [0.12, 0.028, 0.12],
          "#a9793a",
        );
      for (const i of SIDES)
        t.aim(
          "rod",
          "back",
          [x + i * 0.05, at[1] - 0.08, at[2] + 0.055],
          [x + i * 0.05, at[1] + 0.08, at[2] + 0.055],
          0.008,
          "#a9793a",
        );
    });
  return s;
};

interface Cut {
  t: Tailor;
  s: Shape;
  q: (n: number) => number;
  pick: <T>(list: readonly T[], n: number) => T;
  across: (part: string, col: THREE.Color, grow?: number) => void;
  second: THREE.Color;
  legs: THREE.Color;
  old: boolean;
  plump: number;
}
const SIDES = [-1, 1] as const;
/** Round the waist, and over whatever is worn there. */
const belt = ({ t, s, plump }: Cut, y: number, high: number, col: string) => {
  const [, w, d, z = 0] = ringAt(TRUNKS[s.folk], y);
  const by = plump * (s.woman ? 0.93 : 1);
  t.put(
    "band",
    "back",
    [0, y, z * plump],
    [w * by + 0.03, high, d * plump + 0.03],
    col,
  );
};
/** What the trousers or the skirt are made of goes up to the belt behind, too. */
const seat = ({ t, s, plump }: Cut, col: THREE.Color) => {
  const [, w, d] = ringAt(TRUNKS[s.folk], 0);
  const by = plump * (s.woman ? 0.93 : 1);
  const low = s.folk === "human" || s.folk === "orc" ? 0.13 : 0.15;
  t.put(
    "ball",
    "back",
    [0, -0.02, 0],
    [w * by * 1.07, low, d * plump * 1.07],
    col,
  );
};
/** Hair over the back of the head, `low` lower than its top. */
const cap = ({ t, s }: Cut, grow = 1.08, up = 0.02) => {
  const [w, h, d] = s.build.head;
  t.put(
    "locks",
    "head",
    [0, up, -0.02],
    [w * grow, h * grow, d * grow],
    s.hair,
  );
};
const brows = (
  { t, s, old }: Cut,
  thick: number,
  sly: number,
  col = s.hair,
) => {
  const { at, r } = s.eyes;
  const long = r * 1.25;
  t.as({ small: true, worn: false }, () => {
    for (const i of SIDES)
      t.aim(
        "rod",
        "head",
        [i * (at[0] - long), at[1] + r * 1.35 - sly * 0.5, at[2] + r * 0.55],
        [i * (at[0] + long), at[1] + r * 1.35 + sly * 0.5, at[2] + r * 0.25],
        thick * (old ? 1.5 : 1),
        col,
      );
  });
};
/** Two glasses before the eyes, or up on the forehead. */
const glasses = (
  { t, s }: Cut,
  r: number,
  thick: number,
  up = 0,
  strap = false,
) => {
  const { at } = s.eyes;
  const [w, h, d] = s.build.head;
  const z = up ? d * 0.86 : at[2] + s.eyes.r * 0.75;
  const y = at[1] + up * h;
  t.as({ small: !strap }, () => {
    for (const i of SIDES)
      t.put(
        "ring",
        "head",
        [i * (strap ? r * 1.12 : at[0]), y, z],
        [r, r, thick],
        BRASS,
        [up ? -0.55 : 0, 0, 0],
      );
  });
  if (strap)
    t.as({ small: true }, () => {
      if (up)
        for (const i of SIDES)
          t.put(
            "ball",
            "head",
            [i * r * 1.12, y, z - 0.004],
            [r * 0.85, r * 0.85, 0.014],
            "#7fb8b4",
            [-0.55, 0, 0],
          );
      t.put(
        "band",
        "head",
        [0, y - up * 0.02, 0],
        [w * 1.03, 0.03, d * 1.03],
        LEATHER,
        [up ? -0.1 : 0, 0, 0],
      );
    });
};
const beard = (
  { t, s }: Cut,
  wide: number,
  long: number,
  deep: number,
  tilt = 0,
) => {
  const [w, h, d] = s.build.head;
  t.put(
    "beard",
    "head",
    [0, -h * 0.28, d * 0.32],
    [w * wide, long, d * deep],
    s.hair,
    [tilt, 0, 0],
  );
};
/** Plaits hang from the head: balls on a string, thinner as they go. */
const plait = (
  { t, s }: Cut,
  a: V,
  b: V,
  r: number,
  col = s.hair,
  tie: string | null = "#b0402e",
) => {
  for (let i = 0; i < 4; i++) {
    const f = i / 3.4;
    t.put(
      "ball",
      "head",
      [
        mix(a[0], b[0], f),
        mix(a[1], b[1], f),
        mix(a[2], b[2], f) + Math.sin(f * 3) * 0.02,
      ],
      [
        r * (1.1 - f * 0.3),
        (Math.abs(b[1] - a[1]) + r) * 0.2,
        r * (1.1 - f * 0.3),
      ],
      col,
    );
  }
  if (tie)
    t.put(
      "band",
      "head",
      [b[0], b[1] + 0.03, b[2]],
      [r * 0.75, 0.05, r * 0.75],
      tie,
    );
};

const DRESS: Record<People, (c: Cut) => void> = {
  goblin(c) {
    const { t, s, q, pick, across, second, legs, old } = c;
    const { skin, hair, coat, build, woman } = s;
    const [w, h, d] = build.head;
    // Rolled sleeves, torn trousers, and no shoe ever fitted.
    s.limbs = [second, skin, legs, skin, skin];
    s.bare = true;
    s.eyes = {
      at: [0.105, 0.035, 0.2],
      r: 0.06,
      col: new THREE.Color(
        pick(["#ffe45e", "#ffd23e", "#ffb545", "#e8f07a"], 20),
      ),
    };
    s.mouth = {
      at: [0, -0.115, 0.205],
      w: 1.7,
      col: new THREE.Color("#4a2424"),
    };
    across("trunk goblin", second);
    across("vest goblin", coat);
    seat(c, woman ? coat : legs);
    // Patches, each from something else.
    for (let i = 0; i < 4; i++) {
      const a = [0.95, -0.9, 2.5, -2.3][i] + q(21 + i) * 0.4;
      const y = 0.1 + q(25 + i) * 0.24;
      const r = build.belly[0] * 1.0;
      t.as({ small: true }, () =>
        t.put(
          "box",
          "back",
          [Math.sin(a) * r, y, Math.cos(a) * r * 0.98 + 0.012],
          [0.082, 0.075, 0.03],
          pick(COATS.goblin, 30 + i),
          [0, a, q(33 + i) - 0.5],
        ),
      );
    }
    belt(c, 0.03, 0.05, LEATHER);
    t.as({ small: true }, () => {
      t.put(
        "box",
        "back",
        [build.belly[0] * 1.02, -0.01, 0.05],
        [0.06, 0.1, 0.1],
        "#7a5434",
        [0, 0.2, 0],
      );
      t.put(
        "box",
        "back",
        [0, 0.03, build.belly[1] + 0.012],
        [0.06, 0.06, 0.02],
        BRASS,
      );
    });
    t.put(
      "rags",
      "lap",
      [0, 0.02, 0],
      [build.belly[0] * 0.98, woman ? 0.34 : 0.17, build.belly[1] * 0.98],
      woman ? coat : legs,
    );
    t.as({ worn: false }, () => {
      // The ears: as wide as the shoulders and never the same.
      const [long, droop, back] = [
        0.3 + q(35) * 0.13,
        (q(36) - (old ? 0.75 : 0.35)) * 0.26,
        0.05 + q(37) * 0.1,
      ];
      for (const i of SIDES) {
        const a: V = [i * w * 0.82, 0.0, -0.02];
        const b: V = [i * (w * 0.9 + long), 0.09 + droop, -back];
        t.aim("ear", "head", a, b, 0.105, skin, {
          deep: 0.07,
          spin: i > 0 ? 0 : 0,
        });
        if (q(38) > 0.5 && (i > 0 || woman))
          t.as({ small: true }, () =>
            t.put(
              "ring",
              "head",
              [
                mix(a[0], b[0], 0.55),
                mix(a[1], b[1], 0.55) - 0.085,
                mix(a[2], b[2], 0.55),
              ],
              [0.032, 0.032, 0.03],
              BRASS,
              [0, 0.4, 0],
            ),
          );
      }
      const nose = 0.13 + q(39) * 0.12;
      t.aim(
        "horn",
        "head",
        [0, 0.0, d * 0.84],
        [0, -0.05 - q(40) * 0.07, d * 0.84 + nose],
        0.05,
        lit(skin, 0.94),
        { spin: Math.PI },
      );
      t.as({ small: true }, () => {
        if (q(41) > 0.6)
          t.put(
            "ball",
            "head",
            [0.03, 0.0, d * 0.9 + nose * 0.45],
            [0.02, 0.02, 0.02],
            lit(skin, 0.7),
          );
        for (const i of q(42) > 0.5 ? [1] : SIDES)
          t.aim(
            "horn",
            "head",
            [i * 0.055, -0.125, 0.2],
            [i * 0.06, -0.08, 0.212],
            0.011,
            "#efe6c8",
          );
      });
    });
    brows(c, 0.014, 0.05, lit(skin, 0.62));
    const top = Math.floor(q(43) * 6);
    if (top === 0 || top === 5) {
      // Goggles up on a leather cap: today nothing has blown up yet.
      t.put(
        "cap",
        "head",
        [0, 0.02, -0.01],
        [w * 1.05, h * 1.08, d * 1.05],
        pick([LEATHER, "#6a4a2e", "#4a4438"], 44),
        [0.18, 0, 0],
      );
      glasses(c, 0.075, 0.07, 0.62, true);
    } else if (top === 1) {
      for (let i = 0; i < 7; i++) {
        const a = (i / 6 - 0.5) * 2;
        t.aim(
          "horn",
          "head",
          [a * 0.05, h * 0.85 - Math.abs(a) * 0.01, -0.02 - i * 0.012],
          [
            a * 0.16,
            h * 1.05 + 0.13 + q(45 + i) * 0.09,
            -0.06 - q(52 + i) * 0.09,
          ],
          0.03,
          hair,
        );
      }
      if (q(46) > 0.4) glasses(c, 0.078, 0.07, 0, true);
    } else if (top === 2) {
      t.put("ball", "head", [0, h * 1.02, -0.06], [0.055, 0.05, 0.055], hair);
      t.aim(
        "horn",
        "head",
        [0, h * 1.02, -0.06],
        [0, h * 1.05 + 0.24, -0.2],
        0.06,
        hair,
      );
      t.put(
        "band",
        "head",
        [0, h * 1.1, -0.075],
        [0.045, 0.04, 0.045],
        "#b0402e",
      );
    } else if (top === 3) {
      // A rag round the head, knotted behind.
      t.put(
        "cap",
        "head",
        [0, 0.025, -0.01],
        [w * 1.06, h * 1.07, d * 1.06],
        pick(COATS.goblin, 47),
        [0.12, 0, 0],
      );
      for (const i of SIDES)
        t.aim(
          "leaf",
          "head",
          [0, 0.02, -d * 0.98],
          [i * 0.11, -0.14, -d * 1.2],
          0.045,
          pick(COATS.goblin, 47),
          { deep: 0.05 },
        );
    } else {
      cap(c, 1.04, 0.01);
      for (const i of SIDES)
        t.aim(
          "horn",
          "head",
          [i * w * 0.5, h * 0.86, -0.03],
          [i * (w * 0.7 + 0.08), h * 1.25 + q(48) * 0.08, -0.07],
          0.06,
          hair,
        );
      if (woman)
        for (const i of SIDES)
          t.put(
            "band",
            "head",
            [i * w * 0.52, h * 0.93, -0.035],
            [0.055, 0.04, 0.055],
            pick(COATS.gnome, 49),
          );
    }
    if (!woman && q(50) > 0.65)
      t.aim(
        "horn",
        "head",
        [0, -h * 0.82, d * 0.5],
        [0, -h * 1.45, d * 0.6],
        0.045,
        hair,
      );
  },
  gnome(c) {
    const { t, s, q, pick, across, second, legs, old } = c;
    const { skin, hair, coat, build, woman } = s;
    const [w, h, d] = build.head;
    s.limbs = [
      second,
      skin,
      legs,
      pick(
        [legs, second, new THREE.Color("#a8483a"), new THREE.Color("#4f7a86")],
        20,
      ),
      new THREE.Color(pick(["#6a4228", "#4a3426", "#7a3a2a"], 21)),
    ];
    s.eyes = {
      at: [0.085, 0.045, 0.21],
      r: 0.038,
      col: new THREE.Color("#ffffff"),
    };
    s.mouth = {
      at: [0, -0.105, 0.222],
      w: 0.95,
      col: new THREE.Color("#8a3a36"),
    };
    across("trunk gnome", second);
    // An apron over it, and what one needs today in its pocket.
    const apron = coat;
    across("bib gnome", apron);
    seat(c, legs);
    t.put(
      "flap",
      "lap",
      [0, 0.03, build.belly[1] * 0.2],
      [build.belly[0] * 0.86, 0.3, build.belly[1] * 0.8],
      apron,
    );
    if (woman)
      t.put(
        "skirt",
        "lap",
        [0, 0.05, 0],
        [build.belly[0] * 0.97, 0.36, build.belly[1] * 0.95],
        legs,
      );
    belt(c, 0.06, 0.055, LEATHER);
    t.as({ small: true }, () => {
      t.put(
        "box",
        "back",
        [0, 0.2, build.belly[1] * 0.97],
        [0.17, 0.1, 0.03],
        lit(apron, 0.78),
        [-0.1, 0, 0],
      );
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.055;
        const z = build.belly[1] * 0.99;
        t.aim(
          "rod",
          "back",
          [x, 0.2, z],
          [x + 0.01, 0.29 + q(22 + i) * 0.04, z + 0.01],
          0.011,
          pick(["#c9ccd4", BRASS, "#8a5a34"], 25 + i),
        );
        if (i !== 1)
          t.put(
            "ball",
            "back",
            [x + 0.01, 0.31 + q(22 + i) * 0.03, z + 0.01],
            [0.022, 0.016, 0.014],
            pick([BRASS, "#c9ccd4"], 28 + i),
          );
      }
      const i = q(31) > 0.5 ? 1 : -1;
      t.aim(
        "rod",
        "back",
        [i * build.belly[0] * 1.03, 0.08, 0.06],
        [i * build.belly[0] * 1.08, -0.14, 0.07],
        0.016,
        "#8a5a34",
      );
      t.put(
        "box",
        "back",
        [i * build.belly[0] * 1.03, 0.1, 0.06],
        [0.05, 0.05, 0.11],
        IRON,
      );
    });
    t.as({ worn: false }, () => {
      const r = 0.062 + q(32) * 0.024;
      t.put(
        "ball",
        "head",
        [0, -0.022, d + r * 0.45],
        [r, r * 0.94, r * 0.95],
        skin.clone().lerp(new THREE.Color("#c8493a"), 0.24 + q(33) * 0.2),
      );
      for (const i of SIDES)
        t.put(
          "ball",
          "head",
          [i * w * 1.0, -0.005, -0.01],
          [0.04, 0.066, 0.045],
          lit(skin, 0.95),
        );
    });
    brows(c, 0.017, -0.012);
    const specs = q(34);
    if (specs > 0.45) {
      glasses(c, 0.062, 0.045);
      t.as({ small: true }, () =>
        t.aim(
          "rod",
          "head",
          [-0.03, 0.05, 0.24],
          [0.03, 0.05, 0.24],
          0.007,
          BRASS,
        ),
      );
    }
    if (!woman) {
      const long = 0.24 + q(35) * 0.3;
      if (q(36) > 0.14) beard(c, 0.96, long, 0.92, 0.05);
      for (const i of SIDES)
        t.aim(
          "horn",
          "head",
          [i * 0.015, -0.075, d * 1.0],
          [i * (0.13 + q(37) * 0.07), -0.1 + q(38) * 0.09, d * 0.92],
          0.035,
          hair,
          { spin: Math.PI / 2 },
        );
    }
    const hat = pick(
      ["#a8322e", "#2f6a7a", "#6a7a2e", "#8a4a8a", "#c07a28", "#3a4a7a"],
      39,
    );
    const on = q(40);
    if (on < 0.55) {
      cap(c, 1.05, 0);
      const tall = 0.42 + q(41) * 0.28;
      t.put(
        "hat",
        "head",
        [0, h * 0.5, -0.01],
        [w * 1.1, tall, d * 1.12],
        hat,
        [-0.12, (q(42) - 0.5) * 3, 0],
      );
      t.as({ small: true }, () => {
        if (q(43) > 0.5)
          t.put(
            "cog",
            "head",
            [w * 0.5, h * 0.78, d * 0.86],
            [0.055, 0.055, 0.03],
            BRASS,
            [-0.3, 0.45, 0],
          );
        else
          t.aim(
            "leaf",
            "head",
            [-w * 0.85, h * 0.7, 0.03],
            [-w * 1.0, h * 0.7 + 0.24, -0.1],
            0.04,
            "#d8c48a",
            { deep: 0.03 },
          );
      });
    } else if (on < 0.8) {
      // Hair that saw a boiler burst from close by.
      cap(c, 1.08, 0.02);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + q(44);
        const up = 0.35 + q(45 + i) * 0.6;
        const n: V = [
          Math.sin(a) * Math.cos(up),
          Math.sin(up),
          Math.cos(a) * Math.cos(up) - 0.25,
        ];
        t.aim(
          "horn",
          "head",
          [n[0] * w * 0.85, n[1] * h * 0.85, n[2] * d * 0.85],
          [n[0] * w * 1.75, n[1] * h * 1.75 + 0.02, n[2] * d * 1.7],
          0.085,
          hair,
        );
      }
      if (q(46) > 0.35) glasses(c, 0.07, 0.07, 0.72, true);
    } else {
      cap(c, 1.07, 0.02);
      if (old && !woman) t.bits.pop(); // it went, long ago
      if (woman || q(47) > 0.5)
        t.put("ball", "head", [0, h * 1.12, -0.05], [0.1, 0.09, 0.1], hair);
      else
        for (const i of SIDES)
          t.put(
            "ball",
            "head",
            [i * w * 0.93, 0.03, -0.05],
            [0.07, 0.11, 0.12],
            hair,
          );
    }
    if (woman && q(48) > 0.3)
      for (const i of SIDES)
        plait(
          c,
          [i * w * 0.92, -0.08, 0],
          [i * (w * 0.98), -0.42 - q(49) * 0.12, 0.05],
          0.05,
          hair,
          hat,
        );
  },
  troll(c) {
    const { t, s, q, pick, across, second, legs, old } = c;
    const { skin, hair, coat, build, woman } = s;
    const [w, h, d] = build.head;
    s.limbs = [skin, skin, skin, skin, skin];
    s.bare = true;
    s.eyes = {
      at: [0.062, 0.022, 0.152],
      r: 0.024,
      col: new THREE.Color(pick(["#ffcf6a", "#ffe9b0", "#ff9d5a"], 20)),
    };
    s.mouth = { at: [0, -0.1, 0.182], w: 1.5, col: new THREE.Color("#3a2c30") };
    t.as({ worn: false }, () => across("trunk troll", skin));
    // One hide over one shoulder, and one round the hips.
    seat(c, coat);
    across(woman ? "wrap troll" : "sash troll", coat);
    belt(c, 0.03, 0.09, LEATHER);
    t.put(
      "rags",
      "lap",
      [0, 0.06, 0],
      [build.belly[0] * 1.17, woman ? 0.46 : 0.36, build.belly[1] * 1.22],
      coat,
    );
    t.as({ small: true }, () =>
      t.put(
        "box",
        "back",
        [0, 0.03, build.belly[1] * 0.97 + 0.02],
        [0.13, 0.12, 0.04],
        "#d8ccb0",
        [0, 0, 0.2],
      ),
    );
    if (q(21) > 0.45)
      t.put(
        "ruff",
        "back",
        [0, build.spine * 0.9, -0.08],
        [build.wide * 1.24, 0.25, 0.39],
        second,
      );
    t.as({ worn: false }, () => {
      t.put(
        "ball",
        "head",
        [0, -0.035, d * 1.02],
        [0.062 + q(22) * 0.02, 0.045, 0.055],
        lit(skin, 0.86),
      );
      // Tusks from below, one often shorter: that is another story each time.
      const big = woman ? 0.7 : 1;
      for (const i of SIDES) {
        const long = (0.11 + q(23 + i) * 0.09) * big;
        t.aim(
          "horn",
          "head",
          [i * 0.085, -0.11, d * 0.93],
          [i * 0.12, -0.1 + long, d * 1.08],
          0.026,
          "#e6dcb8",
        );
        t.aim(
          "ear",
          "head",
          [i * w * 0.95, 0.0, -0.03],
          [i * (w + 0.1 + q(25) * 0.05), 0.03, -0.09],
          0.05,
          lit(skin, 0.92),
        );
      }
      if (q(26) > 0.62) {
        const i = q(27) > 0.5 ? 1 : -1;
        t.aim(
          "horn",
          "head",
          [i * 0.09, h * 0.7, 0.02],
          [i * 0.17, h * 0.8 + 0.17, 0.05],
          0.045,
          "#b8a888",
        );
        if (q(28) > 0.5)
          t.aim(
            "horn",
            "head",
            [-i * 0.09, h * 0.7, 0.02],
            [-i * 0.15, h * 0.8 + 0.07 + q(29) * 0.1, 0.05],
            0.045,
            "#b8a888",
          );
      }
      // Moss grows where nobody scrubs.
      const moss = Math.floor(3 + q(30) * 4 + (old ? 3 : 0));
      for (let i = 0; i < moss; i++) {
        const a = Math.PI / 2 + (i / moss) * Math.PI + q(31 + i) * 0.5;
        const y = build.spine * (0.72 + q(41 + i) * 0.28);
        const r = build.belly[0] * (1.02 - Math.max(0, y - 0.6) * 1.1);
        const g = 0.06 + q(51 + i) * 0.06;
        t.put(
          "ball",
          "back",
          [Math.sin(a) * r, y, Math.cos(a) * r * 0.75 - 0.08],
          [g * 1.25, g * 0.7, g],
          lit(hair, 0.8 + q(61 + i) * 0.4),
        );
      }
      if (q(32) > 0.55)
        t.as({ small: true }, () => {
          const x = build.wide * (q(33) > 0.5 ? 0.62 : -0.62);
          t.aim(
            "rod",
            "back",
            [x, build.spine * 0.95, -0.08],
            [x, build.spine + 0.12, -0.08],
            0.022,
            "#e8dcc0",
          );
          t.put(
            "cap",
            "back",
            [x, build.spine + 0.1, -0.08],
            [0.065, 0.055, 0.065],
            "#c8402e",
          );
        });
    });
    brows(c, 0.026, -0.02, lit(skin, 0.7));
    const top = q(34);
    if (top < 0.4 || woman) {
      for (let i = 0; i < 8; i++) {
        const a = Math.PI + (i - 3.5) * 0.62;
        const y = i % 2 ? 0.35 : 0.78;
        const g = 0.075 + q(71 + i) * 0.03;
        t.put(
          "ball",
          "head",
          [
            Math.sin(a) * w * (1 - y * 0.35),
            h * y,
            Math.cos(a) * d * (1 - y * 0.3) - 0.01,
          ],
          [g * 1.15, g * 0.85, g],
          lit(hair, 0.8 + q(80 + i) * 0.35),
        );
      }
      t.put("ball", "head", [0, h * 0.82, 0.03], [0.11, 0.05, 0.1], hair);
      if (woman)
        for (const i of SIDES) {
          t.put(
            "ball",
            "head",
            [i * w * 0.86, -0.06, -0.07],
            [0.07, 0.16, 0.08],
            hair,
          );
          t.put(
            "ball",
            "head",
            [i * w * 0.92, -0.2, -0.06],
            [0.05, 0.1, 0.06],
            lit(hair, 0.85),
          );
        }
    } else if (top < 0.75)
      // A ridge of stone down the head.
      for (let i = 0; i < 4; i++)
        t.aim(
          "horn",
          "head",
          [0, h * (0.86 - i * 0.17), 0.04 - i * 0.065],
          [0, h * (1.3 - i * 0.24), -0.03 - i * 0.1],
          0.045,
          lit(skin, 0.75),
        );
    else
      for (let i = 0; i < 4; i++)
        t.aim(
          "horn",
          "head",
          [(i - 1.5) * 0.05, h * 0.8, -0.02],
          [(i - 1.5) * 0.12, h * 1.15 + q(36 + i) * 0.1, -0.06],
          0.035,
          hair,
        );
    void legs;
  },
  orc(c) {
    const { t, s, q, pick, across, second, legs, old } = c;
    const { skin, hair, coat, build, woman } = s;
    const [w, h, d] = build.head;
    s.limbs = [
      skin,
      new THREE.Color(LEATHER),
      legs,
      legs,
      new THREE.Color("#2c2a2e"),
    ];
    s.eyes = {
      at: [0.066, 0.03, 0.155],
      r: 0.029,
      col: new THREE.Color(pick(["#fff0c8", "#ffdf8a", "#ffd0a0"], 20)),
    };
    s.mouth = {
      at: [0, -0.105, 0.188],
      w: 1.3,
      col: new THREE.Color("#4a2226"),
    };
    across("trunk orc", second);
    if (q(21) > 0.45)
      across(
        "plate orc",
        new THREE.Color(pick(["#6a6a74", "#7a6a5c", "#54545e"], 22)),
      );
    else {
      across("jerkin orc", coat);
      t.as({ small: true }, () => {
        for (const i of SIDES)
          for (let n = 0; n < 3; n++)
            t.put(
              "ball",
              "back",
              [i * 0.09, 0.14 + n * 0.1, build.belly[1] * (0.9 + n * 0.06)],
              [0.017, 0.017, 0.012],
              "#c9ccd4",
            );
      });
    }
    seat(c, woman ? coat : legs);
    // Iron on one shoulder, or on both.
    for (const i of q(23) > 0.5 ? SIDES : [1]) {
      const at: V = [
        i * build.wide * 0.98,
        build.spine - build.drop + 0.012,
        0,
      ];
      t.put(
        "helm",
        "back",
        at,
        [0.125, 0.115, 0.13],
        pick(["#6a6a74", "#5a4a44"], 24),
        [0, 0, -i * 0.55],
      );
      if (q(25) > 0.45)
        t.aim(
          "horn",
          "back",
          [at[0] + i * 0.05, at[1] + 0.09, 0],
          [at[0] + i * 0.13, at[1] + 0.21, 0],
          0.03,
          "#d8ccb0",
        );
    }
    belt(c, 0.03, 0.075, "#3a2a22");
    t.put(
      "ring",
      "back",
      [0, 0.035, build.belly[1] * 0.98],
      [0.05, 0.05, 0.05],
      "#c9ccd4",
    );
    t.put(
      woman ? "rags" : "flap",
      "lap",
      [0, 0.03, woman ? 0 : 0.045],
      [
        build.belly[0] * (woman ? 0.95 : 0.62),
        0.36,
        build.belly[1] * (woman ? 1 : 0.72),
      ],
      coat,
    );
    if (!woman)
      t.put(
        "flap",
        "lap",
        [0, 0.03, -0.045],
        [build.belly[0] * 0.62, 0.36, build.belly[1] * 0.72],
        coat,
        [0, Math.PI, 0],
      );
    t.as({ worn: false }, () => {
      t.put(
        "ball",
        "head",
        [0, -0.028, d * 0.98],
        [0.043, 0.036, 0.045],
        lit(skin, 0.88),
      );
      const big = woman ? 0.72 : 1;
      for (const i of SIDES) {
        t.aim(
          "horn",
          "head",
          [i * 0.062, -0.13, d * 0.98],
          [i * 0.082, -0.06 + q(26) * 0.05 * big, d * 1.12],
          0.02 * (0.6 + 0.4 * big),
          "#efe6c8",
        );
        t.aim(
          "ear",
          "head",
          [i * w * 0.95, 0.02, -0.02],
          [i * (w + 0.09), 0.13, -0.09],
          0.05,
          lit(skin, 0.94),
        );
      }
      t.as({ small: true }, () => {
        if (q(27) > 0.6)
          t.aim(
            "rod",
            "head",
            [0.03, 0.12, d * 0.93],
            [0.13, -0.05, d * 0.76],
            0.008,
            lit(skin, 1.45),
          );
        if (q(28) > 0.5) {
          // Paint for the arena, or from last week's arena.
          const paint = pick(["#c8342e", "#e8dcc0", "#3a6a8a"], 29);
          for (const i of SIDES)
            t.put(
              "box",
              "head",
              [i * 0.115, -0.04, d * 0.79],
              [0.055, 0.02, 0.03],
              paint,
              [0, i * 0.75, 0],
            );
        }
      });
    });
    brows(c, 0.017, 0.035);
    const top = Math.floor(q(30) * 5);
    if (top === 0) {
      // A crest, stiff with grease.
      for (let i = 0; i < 6; i++) {
        const a = -0.55 + i * 0.42;
        t.aim(
          "leaf",
          "head",
          [0, Math.cos(a) * h * 0.86, -Math.sin(a) * d * 0.9],
          [
            0,
            Math.cos(a) * (h + 0.16 + Math.sin(i * 0.7) * 0.06),
            -Math.sin(a) * (d + 0.14) - 0.03,
          ],
          0.05,
          hair,
          { deep: 0.085, spin: Math.PI / 2 },
        );
      }
    } else if (top === 1 || (woman && top === 4)) {
      cap(c, 1.1, 0.02);
      const n = woman ? 4 : 2;
      for (let i = 0; i < n; i++) {
        const a = Math.PI + (i - (n - 1) / 2) * 0.85;
        plait(
          c,
          [Math.sin(a) * w * 1.02, -0.06, Math.cos(a) * d],
          [
            Math.sin(a) * w * 1.35,
            -0.42 - q(31 + i) * 0.1,
            Math.cos(a) * d * 1.35,
          ],
          0.04,
          hair,
          pick(["#b0402e", "#d9a441", "#d8ccb0"], 35),
        );
      }
    } else if (top === 2) {
      t.put(
        "cap",
        "head",
        [0, 0.055, -0.03],
        [w * 0.92, h * 0.93, d * 0.92],
        hair,
      );
      t.put(
        "band",
        "head",
        [0, h * 1.02, -0.06],
        [0.045, 0.06, 0.045],
        "#d8ccb0",
      );
      t.aim(
        "horn",
        "head",
        [0, h * 1.02, -0.06],
        [0, h * 0.85, -0.38],
        0.09,
        hair,
        { spin: Math.PI },
      );
    } else if (top === 3) {
      t.put(
        "helm",
        "head",
        [0, 0.03, -0.01],
        [w * 1.12, h * 1.12, d * 1.12],
        pick(["#6a6a74", "#6a5648"], 36),
      );
      t.put(
        "ring",
        "head",
        [0, 0.045, -0.01],
        [w * 1.1, d * 1.1, 0.1],
        "#8a7a5e",
        [Math.PI / 2, 0, 0],
      );
      for (const i of SIDES)
        t.aim(
          "horn",
          "head",
          [i * w * 1.05, 0.08, -0.01],
          [i * (w + 0.17), 0.27, 0.04],
          0.045,
          "#d8ccb0",
        );
    } else if (!old)
      t.put(
        "cap",
        "head",
        [0, 0.035, -0.015],
        [w * 1.02, h * 1.0, d * 1.01],
        lit(hair, 1.3),
      );
    if (!woman && q(37) > 0.35) {
      const n = q(38) > 0.5 ? 1 : 2;
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 0.13;
        plait(
          c,
          [x, -h * 0.92, d * 0.68],
          [x * 1.1, -h * 0.92 - 0.2, d * 0.85],
          0.034,
          hair,
          "#d8ccb0",
        );
      }
    }
  },
  human(c) {
    const { t, s, q, pick, across, second, legs, old } = c;
    const { skin, hair, coat, build, woman } = s;
    const [w, h, d] = build.head;
    s.limbs = [
      second,
      second,
      legs,
      new THREE.Color("#4e382a"),
      new THREE.Color("#3a2a22"),
    ];
    s.eyes = {
      at: [0.056, 0.015, 0.137],
      r: 0.027,
      col: new THREE.Color("#ffffff"),
    };
    s.mouth = {
      at: [0, -0.077, 0.15],
      w: 0.85,
      col: new THREE.Color("#8c3d3d"),
    };
    across("trunk human", second);
    seat(c, woman ? legs : second);
    if (woman)
      t.put(
        "skirt",
        "lap",
        [0, 0.06, 0],
        [build.belly[0] * 0.96, 0.62, build.belly[1] * 1.12],
        legs,
      );
    else
      t.put(
        "skirt",
        "lap",
        [0, 0.03, 0],
        [build.belly[0] * 0.98, 0.24, build.belly[1] * 1.15],
        second,
      );
    belt(c, 0.06, 0.045, LEATHER);
    t.as({ small: true }, () =>
      t.put(
        "box",
        "back",
        [0.075, 0.0, build.belly[1] + 0.03],
        [0.09, 0.1, 0.05],
        "#7a5434",
      ),
    );
    // They came a long way. One sees it by the cloak and by what is on their back.
    t.as({ stands: true }, () =>
      t.put(
        "cloak",
        "back",
        [0, build.spine + 0.02, 0],
        [build.wide * 1.24, 1.12, 0.2],
        coat,
      ),
    );
    t.put(
      "ruff",
      "back",
      [0, build.spine - 0.01, -0.005],
      [build.wide * 1.0, 0.1, 0.135],
      coat,
    );
    t.as({ small: true }, () =>
      t.put(
        "ball",
        "back",
        [0, build.spine - 0.03, 0.135],
        [0.026, 0.026, 0.014],
        BRASS,
      ),
    );
    if (q(20) > 0.35)
      t.as({ stands: true }, () => {
        const z = -0.29;
        t.put(
          "box",
          "back",
          [0, 0.24, z],
          [0.3, 0.38, 0.19],
          pick(["#7a5a38", "#5f6a4a", "#6a4a3a"], 21),
        );
        t.put("box", "back", [0, 0.4, z - 0.02], [0.32, 0.09, 0.22], LEATHER);
        t.aim(
          "rod",
          "back",
          [-0.21, 0.5, z],
          [0.21, 0.5, z],
          0.062,
          pick(COATS.human, 22),
        );
      });
    t.as({ worn: false }, () => {
      t.aim(
        "horn",
        "head",
        [0, 0.035, d * 0.88],
        [0, -0.032, d + 0.028],
        0.026,
        lit(skin, 0.95),
      );
      for (const i of SIDES)
        t.put(
          "ball",
          "head",
          [i * w, -0.005, -0.005],
          [0.018, 0.04, 0.028],
          lit(skin, 0.94),
        );
    });
    brows(c, 0.009, -0.008);
    const top = Math.floor(q(23) * 4);
    if (top === 0) {
      t.put(
        "hood",
        "head",
        [0, 0.015, -0.025],
        [w * 1.3, h * 1.26, d * 1.34],
        coat,
      );
      cap(c, 1.13, 0.012);
    } else if (top === 1) {
      cap(c, 1.13, 0.012);
      t.put(
        "brim",
        "head",
        [0, h * 0.42, -0.01],
        [0.33, 0.33, 0.33],
        pick(["#5a4632", "#4a4a3e", "#6a3a2e"], 24),
        [-0.08, 0, (q(25) - 0.5) * 0.2],
      );
      t.as({ small: true }, () =>
        t.aim(
          "leaf",
          "head",
          [w * 0.95, h * 0.6, 0],
          [w * 1.25, h * 0.6 + 0.28, -0.18],
          0.04,
          "#c8d0c0",
          { deep: 0.03 },
        ),
      );
    } else cap(c, 1.15, 0.018);
    if (woman && top !== 0) {
      if (q(26) > 0.5)
        plait(c, [0, -0.05, -d * 1.0], [0.05, -0.42, -d * 1.0], 0.048);
      else {
        t.put(
          "ball",
          "head",
          [0, -0.1, -d * 0.62],
          [w * 1.02, 0.18, 0.09],
          hair,
        );
        t.put(
          "ball",
          "head",
          [0, -0.24, -d * 0.66],
          [w * 0.8, 0.12, 0.06],
          hair,
        );
      }
    } else if (!woman && q(27) > 0.45)
      beard(c, 0.95, 0.2 + q(28) * 0.06 + (old ? 0.12 : 0), 0.93);
  },
  dwarf(c) {
    const { t, s, q, pick, across, second, legs } = c;
    const { skin, hair, coat, build, woman } = s;
    const [w, h, d] = build.head;
    s.limbs = [
      coat,
      new THREE.Color(q(20) > 0.5 ? "#6e767e" : LEATHER),
      legs,
      new THREE.Color("#4a3426"),
      new THREE.Color("#2e2624"),
    ];
    s.eyes = {
      at: [0.073, 0.02, 0.17],
      r: 0.03,
      col: new THREE.Color("#ffffff"),
    };
    s.mouth = { at: [0, -0.095, 0.185], w: 1, col: new THREE.Color("#7c3434") };
    across("trunk dwarf", coat);
    across("coat dwarf", second);
    seat(c, second);
    t.put(
      "skirt",
      "lap",
      [0, 0.05, 0],
      [build.belly[0] * 0.98, woman ? 0.4 : 0.27, build.belly[1] * 0.95],
      second,
    );
    belt(c, 0.05, 0.1, "#4a3022");
    t.as({ small: true }, () => {
      t.put(
        "box",
        "back",
        [0, 0.05, build.belly[1] * 1.0],
        [0.14, 0.12, 0.03],
        BRASS,
      );
      t.put(
        "box",
        "back",
        [0, 0.05, build.belly[1] * 1.0 + 0.012],
        [0.08, 0.06, 0.03],
        "#7a3a34",
      );
      // An axe at the belt, for politeness.
      const i = q(21) > 0.5 ? 1 : -1;
      t.aim(
        "rod",
        "back",
        [i * build.belly[0] * 1.06, 0.12, -0.04],
        [i * build.belly[0] * 1.12, -0.26, 0.02],
        0.016,
        "#7a5434",
      );
      t.put(
        "box",
        "back",
        [i * build.belly[0] * 1.07, 0.09, 0.02],
        [0.025, 0.1, 0.15],
        "#9aa0a8",
      );
    });
    t.as({ worn: false }, () => {
      const r = 0.05 + q(22) * 0.02;
      t.put(
        "ball",
        "head",
        [0, -0.02, d + r * 0.3],
        [r * 1.05, r * 0.85, r],
        skin.clone().lerp(new THREE.Color("#b8402e"), 0.2),
      );
      for (const i of SIDES)
        t.put(
          "ball",
          "head",
          [i * w, -0.01, -0.01],
          [0.025, 0.05, 0.035],
          lit(skin, 0.94),
        );
    });
    brows(c, 0.02, 0.006);
    if (!woman) {
      const long = 0.42 + q(23) * 0.24;
      beard(c, 1.12, long, 1.08);
      for (const i of SIDES)
        t.aim(
          "horn",
          "head",
          [i * 0.01, -0.07, d * 1.0],
          [i * 0.17, -0.19, d * 0.95],
          0.042,
          hair,
          { spin: Math.PI },
        );
      const z = d * 0.32 + d * 0.62;
      if (q(24) > 0.5)
        t.put(
          "band",
          "head",
          [0, -h * 0.28 - long * 0.78, z * 0.8],
          [0.06, 0.05, 0.06],
          BRASS,
        );
      else
        for (const i of SIDES)
          plait(
            c,
            [i * 0.13, -h * 0.75, d * 0.75],
            [i * 0.15, -h * 0.75 - long * 0.7, d * 0.95],
            0.04,
            hair,
            BRASS,
          );
    }
    const top = q(25);
    if (top < 0.62) {
      cap(c, 1.06, 0);
      const iron = pick(["#7c828c", "#8a7450", "#5e646e"], 26);
      t.put(
        "helm",
        "head",
        [0, 0.045, -0.01],
        [w * 1.16, h * 1.1, d * 1.16],
        iron,
      );
      t.put(
        "ring",
        "head",
        [0, 0.065, -0.01],
        [w * 1.13, d * 1.13, 0.16],
        BRASS,
        [Math.PI / 2, 0, 0],
      );
      t.put(
        "box",
        "head",
        [0, 0.03, d * 1.17],
        [0.035, 0.13, 0.025],
        BRASS,
        [0.08, 0, 0],
      );
      if (q(27) > 0.55)
        for (const i of SIDES)
          t.aim(
            "horn",
            "head",
            [i * w * 1.1, 0.1, -0.01],
            [i * (w + 0.17), 0.31, 0.02],
            0.05,
            "#e0d4b4",
          );
      else if (q(28) > 0.4)
        for (let i = 0; i < 4; i++)
          t.aim(
            "horn",
            "head",
            [0, 0.27 - i * 0.03, 0.12 - i * 0.09],
            [0, 0.35 - i * 0.03, 0.05 - i * 0.12],
            0.04,
            BRASS,
          );
      else
        t.aim("horn", "head", [0, 0.27, -0.01], [0, 0.4, -0.01], 0.045, iron);
    } else {
      cap(c, 1.13, 0.02);
      if (q(29) > 0.5 && !woman) t.bits.pop();
      else
        t.put("ball", "head", [0, h * 1.08, -0.08], [0.09, 0.08, 0.09], hair);
    }
    if (woman)
      for (const i of SIDES)
        plait(
          c,
          [i * w * 0.95, -0.06, 0.03],
          [i * (w * 1.0), -0.5, 0.17],
          0.062,
          hair,
          BRASS,
        );
  },
};

// ── the solids ───────────────────────────────────────────────────────
type G = THREE.BufferGeometry;
type Paint = string | ((x: number, y: number, z: number) => number);
/** White, so that somebody's own colour goes over it; a number makes it darker there. */
const painted = (g: G, col: Paint = "#ffffff"): G => {
  const flat = g.index ? g.toNonIndexed() : g;
  const p = flat.getAttribute("position");
  const a = new Float32Array(p.count * 3);
  const c = new THREE.Color(typeof col === "string" ? col : "#ffffff");
  for (let i = 0; i < p.count; i++) {
    const k =
      typeof col === "string" ? 1 : col(p.getX(i), p.getY(i), p.getZ(i));
    a.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  flat.setAttribute("color", new THREE.BufferAttribute(a, 3));
  flat.deleteAttribute("uv");
  return flat;
};
/** A solid with every corner moved, smooth all over again. */
const moulded = (g: G, to: (v: V) => V): G => {
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  const one = mergeVertices(g, 1e-5);
  const p = one.getAttribute("position");
  for (let i = 0; i < p.count; i++)
    p.setXYZ(i, ...to([p.getX(i), p.getY(i), p.getZ(i)]));
  one.computeVertexNormals();
  return one;
};
const ball = (n: number) =>
  new THREE.SphereGeometry(1, n, Math.max(4, Math.round(n * 0.7)));
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const pole = (r: number, y0: number, y1: number, r1 = r, n = 6) =>
  new THREE.CylinderGeometry(r1, r, y1 - y0, n).translate(0, (y0 + y1) / 2, 0);
const lathe = (pts: [number, number][], n: number) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    n,
  );
const one = (...all: G[]) => mergeGeometries(all)!;
/** A hill in the skin round a direction. */
const bump = (v: V, x: number, y: number, z: number, wide: number) =>
  Math.exp(-((v[0] - x) ** 2 + (v[1] - y) ** 2 + (v[2] - z) ** 2) / wide ** 2);

const SKULLS: Record<People, (v: V) => V> = {
  goblin([x, y, z]) {
    const low = Math.max(0, -y);
    const ax = Math.abs(x);
    const n: V = [ax, y, z];
    const out =
      1 +
      0.1 * bump(n, 0.5, -0.1, 0.85, 0.4) +
      0.1 * bump(n, 0.4, 0.42, 0.8, 0.3) -
      0.12 * bump(n, 0.42, 0.14, 0.9, 0.26);
    return [
      x * 0.255 * (1 - 0.48 * low ** 1.3) * out,
      y * 0.215 * out - low ** 3 * 0.035,
      z * 0.235 * out * (1 - 0.12 * low) + (z > 0 ? low ** 2 * 0.045 : 0),
    ];
  },
  gnome([x, y, z]) {
    const n: V = [Math.abs(x), y, z];
    const out =
      1 +
      0.12 * bump(n, 0.55, -0.32, 0.75, 0.42) -
      0.07 * bump(n, 0.36, 0.2, 0.9, 0.24);
    return [x * 0.265 * out, y * 0.245 * out, z * 0.245 * out];
  },
  troll([x, y, z]) {
    const low = Math.max(0, -y);
    const n: V = [Math.abs(x), y, z];
    const out =
      1 +
      0.2 * bump(n, 0.3, 0.34, 0.88, 0.3) -
      0.14 * bump(n, 0.4, 0.1, 0.9, 0.22) +
      0.06 * bump(n, 0.8, -0.35, 0.4, 0.4);
    return [
      x * 0.165 * (1 + 0.42 * low ** 0.8) * out,
      (y > 0 ? y * 0.8 : y * 1.05) * 0.18,
      z * 0.175 * out + (z > 0 ? low * 0.07 : 0),
    ];
  },
  orc([x, y, z]) {
    const low = Math.max(0, -y);
    const n: V = [Math.abs(x), y, z];
    const out =
      1 +
      0.12 * bump(n, 0.3, 0.32, 0.9, 0.28) -
      0.12 * bump(n, 0.38, 0.12, 0.9, 0.22);
    return [
      x * 0.172 * (1 + 0.3 * Math.sin(low * 2.6)) * out,
      y * 0.2 * (y < -0.75 ? 0.93 : 1),
      z * 0.185 * out + (z > 0 ? Math.sin(low * 2.4) * 0.045 : 0),
    ];
  },
  human([x, y, z]) {
    const low = Math.max(0, -y);
    const n: V = [Math.abs(x), y, z];
    const out =
      1 +
      0.05 * bump(n, 0.55, -0.15, 0.8, 0.35) -
      0.09 * bump(n, 0.38, 0.1, 0.9, 0.22);
    return [
      x * 0.15 * (1 - 0.24 * low ** 1.4) * out,
      y * 0.185,
      z * 0.165 * out * (1 - 0.08 * low),
    ];
  },
  dwarf([x, y, z]) {
    const low = Math.max(0, -y);
    const n: V = [Math.abs(x), y, z];
    const out =
      1 +
      0.1 * bump(n, 0.55, -0.1, 0.8, 0.35) -
      0.09 * bump(n, 0.38, 0.12, 0.9, 0.22) +
      0.08 * bump(n, 0.3, 0.34, 0.9, 0.26);
    return [x * 0.205 * (1 + 0.1 * low) * out, y * 0.215, z * 0.205 * out];
  },
};
/** Dark round the eyes and red on the cheeks would need two colours; dark is enough. */
const FACE = (folk: People) => (x: number, y: number, z: number) => {
  const [w, h, d] = buildOf(folk).head;
  const v: V = [Math.abs(x) / w, y / h, z / d];
  return 1 - 0.3 * bump(v, 0.4, 0.14, 0.86, 0.26) - 0.12 * clamp(-v[1] * 1.2);
};

/** Rings up the body: how high, half as wide, half as deep, and how far forward. */
type Ring = [y: number, w: number, d: number, z?: number];
const TRUNKS: Record<People, Ring[]> = {
  goblin: [
    ...([
      [-0.13, 0.03, 0.03],
      [-0.12, 0.11, 0.1],
      [-0.04, 0.17, 0.15],
      [0.06, 0.178, 0.162, 0.015],
    ] as Ring[]),
    ...([
      [0.18, 0.165, 0.158, 0.02],
      [0.32, 0.166, 0.145],
      [0.42, 0.168, 0.125, -0.02],
      [0.49, 0.125, 0.1, -0.02],
      [0.54, 0.06, 0.06],
    ] as Ring[]),
  ],
  gnome: [
    ...([
      [-0.15, 0.05, 0.05],
      [-0.13, 0.16, 0.15],
      [-0.05, 0.262, 0.24],
      [0.08, 0.285, 0.27, 0.02],
    ] as Ring[]),
    ...([
      [0.22, 0.276, 0.262, 0.02],
      [0.36, 0.245, 0.22, 0.01],
      [0.45, 0.2, 0.17],
      [0.52, 0.1, 0.1],
      [0.55, 0.05, 0.05],
    ] as Ring[]),
  ],
  troll: [
    ...([
      [-0.17, 0.05, 0.05],
      [-0.14, 0.18, 0.16],
      [-0.04, 0.29, 0.25],
      [0.12, 0.315, 0.285, 0.02],
      [0.3, 0.325, 0.28, 0.01],
    ] as Ring[]),
    ...([
      [0.48, 0.365, 0.28, -0.03],
      [0.62, 0.365, 0.27, -0.07],
      [0.74, 0.29, 0.22, -0.1],
      [0.81, 0.16, 0.14, -0.1],
      [0.84, 0.05, 0.05, -0.08],
    ] as Ring[]),
  ],
  orc: [
    ...([
      [-0.14, 0.04, 0.04],
      [-0.12, 0.13, 0.115],
      [-0.04, 0.185, 0.155],
      [0.07, 0.18, 0.148],
      [0.2, 0.202, 0.157],
    ] as Ring[]),
    ...([
      [0.34, 0.25, 0.178, 0.01],
      [0.44, 0.24, 0.16],
      [0.52, 0.13, 0.11],
      [0.57, 0.075, 0.075],
    ] as Ring[]),
  ],
  human: [
    ...([
      [-0.13, 0.03, 0.03],
      [-0.11, 0.1, 0.09],
      [-0.04, 0.152, 0.12],
      [0.07, 0.146, 0.114],
      [0.18, 0.146, 0.114],
    ] as Ring[]),
    ...([
      [0.31, 0.168, 0.122],
      [0.4, 0.162, 0.11],
      [0.46, 0.09, 0.08],
      [0.5, 0.055, 0.055],
    ] as Ring[]),
  ],
  dwarf: [
    ...([
      [-0.15, 0.05, 0.05],
      [-0.13, 0.16, 0.145],
      [-0.05, 0.255, 0.215],
      [0.08, 0.278, 0.24, 0.02],
      [0.22, 0.282, 0.23, 0.01],
    ] as Ring[]),
    ...([
      [0.36, 0.285, 0.21],
      [0.45, 0.25, 0.18],
      [0.52, 0.12, 0.11],
      [0.55, 0.06, 0.06],
    ] as Ring[]),
  ],
};
const ringAt = (rings: readonly Ring[], y: number): Ring => {
  const i = clamp(
    rings.findIndex((r) => r[0] >= y),
    1,
    rings.length - 1,
  );
  const [a, b] = [rings[i - 1], rings[i]];
  const t = clamp((y - a[0]) / (b[0] - a[0]));
  return [
    y,
    mix(a[1], b[1], t),
    mix(a[2], b[2], t),
    mix(a[3] ?? 0, b[3] ?? 0, t),
  ];
};
/** Cloth over a body: from one height to another, and from one side round to the other; 0 is the front. */
const over = (
  rings: readonly Ring[],
  n: number,
  {
    from = -Math.PI,
    to = Math.PI,
    low = -1,
    high = 9,
    grow = 0,
    edge = (_: number) => [0, 0] as [number, number],
  } = {},
): G => {
  const ys = rings.map((r) => r[0]).filter((y) => y >= low && y <= high);
  if (low > rings[0][0]) ys.unshift(low);
  if (high < rings[rings.length - 1][0]) ys.push(high);
  const pos: number[] = [];
  const idx: number[] = [];
  const [y0, y1] = [ys[0], ys[ys.length - 1]];
  for (const y of ys)
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      const [a0, a1] = edge(a);
      const f = (y - y0) / (y1 - y0);
      const Y = mix(y0 + a0, y1 + a1, f);
      const [, w, d, z = 0] = ringAt(rings, Y);
      pos.push(Math.sin(a) * (w + grow), Y, Math.cos(a) * (d + grow) + z);
    }
  for (let j = 0; j < ys.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const k = j * (n + 1) + i;
      idx.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return moulded(g, (v) => v);
};
/** From joint to joint, round at both ends, and thicker where the muscle is. */
const limb = (n: number, mid = 1.1, end = 0.84) =>
  painted(
    lathe(
      n < 6
        ? [
            [0.6, -0.08],
            [mid, 0.3],
            [end, 1.03],
          ]
        : [
            [0.001, -0.14],
            [0.72, -0.08],
            [1, 0.02],
            [mid, 0.35],
            [mix(mid, end, 0.6), 0.72],
            [end, 0.98],
            [end * 0.7, 1.05],
            [0.001, 1.09],
          ],
      n,
    ),
  );
/** Pointed at 1, thick at 0, and bent to the front in between. */
const horn = (n: number) =>
  painted(
    moulded(
      lathe(
        n < 6
          ? [
              [1, 0],
              [0.6, 0.55],
              [0.001, 1],
            ]
          : [
              [0.001, -0.12],
              [1, 0],
              [0.8, 0.3],
              [0.55, 0.6],
              [0.27, 0.86],
              [0.001, 1],
            ],
        n,
      ),
      ([x, y, z]) => [x, y, z - Math.sin(clamp(y) * Math.PI) * 0.7],
    ),
  );
const leaf = (wide = 0.42, n = 8) =>
  painted(
    moulded(ball(n), ([x, y, z]) => {
      const t = (y + 1) / 2;
      const w = Math.sin(Math.PI * t ** 0.62) * (1 - t * 0.35);
      const l = Math.hypot(x, z) || 1;
      return [
        (x / l) * w,
        t,
        (z / l) * w * wide * 0.4 + Math.abs(x / l) * w * wide,
      ];
    }),
  );
/** Hanging cloth: round, wider below, open or shut, with a hem. */
const hanging = (
  n: number,
  from: number,
  to: number,
  flare: number,
  hem: (i: number) => number,
) => {
  const pos: number[] = [];
  const idx: number[] = [];
  const m = 4;
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      const f = j / m;
      const r = 1 + (flare - 1) * f + Math.sin(a * 5) * 0.05 * f;
      pos.push(
        Math.sin(a) * r,
        -f * (1 + (j === m ? hem(i) : 0)),
        Math.cos(a) * r,
      );
    }
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      const k = j * (n + 1) + i;
      idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return painted(
    moulded(g, (v) => v),
    (_, y) => 1 - 0.22 * clamp(-y),
  );
};
const cog = () => {
  const s = new THREE.Shape();
  const n = 9;
  for (let i = 0; i < n * 4; i++) {
    const a = ((i + 0.5) / (n * 4)) * Math.PI * 2;
    const r = i % 4 < 2 ? 1 : 0.78;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  s.holes.push(new THREE.Path().absarc(0, 0, 0.3, 0, Math.PI * 2, true));
  return painted(
    new THREE.ExtrudeGeometry(s, {
      depth: 0.5,
      bevelEnabled: false,
      curveSegments: 6,
    }),
  );
};
const trunkShade = (_: number, y: number) => 1 - 0.18 * clamp(-y * 6);

const BONE = "#d8ccb0";
/** Pushed along: the hands are at [0, 1, 0], and the wheel is on the floor. */
const barrow = (heap: readonly string[]) =>
  one(
    ...[-0.2, 0.2].flatMap((x) => [
      painted(box(0.04, 0.04, 0.95, x, 0.98, 0.4).rotateX(0.0), "#5a5a62"),
      painted(box(0.035, 0.75, 0.035, x, 0.55, 0.34), "#5a5a62"),
    ]),
    painted(
      moulded(new THREE.BoxGeometry(1, 1, 1), ([x, y, z]) => [
        x * (y > 0 ? 0.62 : 0.4),
        0.92 + y * 0.42,
        0.68 + z * (y > 0 ? 0.78 : 0.46),
      ]),
      "#7d5a48",
    ),
    // The fork the wheel runs in.
    ...[-0.1, 0.1].map((x) =>
      painted(
        box(0.035, 0.66, 0.05, 0, 0, 0).rotateX(-0.25).translate(x, 0.62, 0.99),
        "#5a5a62",
      ),
    ),
    ...heap.map((col, i) =>
      painted(
        ball(6)
          .scale(0.19, 0.26, 0.21)
          .translate(i % 2 ? 0.13 : -0.13, 1.13, 0.52 + (i > 1 ? 0.3 : 0)),
        col,
      ),
    ),
    painted(
      new THREE.TorusGeometry(0.2, 0.05, 5, 10)
        .rotateY(Math.PI / 2)
        .scale(1, 1.6, 1)
        .translate(0, 0.38, 1.05),
      "#4a4a52",
    ),
  );
const rungs = (long: number, lies: boolean) => {
  const n = Math.round(long / 0.3);
  const g = one(
    ...[-0.16, 0.16].map((x) =>
      painted(box(0.045, 0.045, long, x, 0, 0), BONE),
    ),
    ...Array.from({ length: n }, (_, i) =>
      painted(
        box(0.32, 0.03, 0.04, 0, 0, ((i + 0.5) / n - 0.5) * long),
        "#b9a988",
      ),
    ),
  );
  return lies
    ? g.translate(0, 0.08, 0)
    : g.rotateX(-Math.PI / 2 + 0.24).translate(0, long / 2, 0.36);
};

const PARTS = (fine: boolean): Record<string, () => G> => {
  const wide = fine ? 16 : 8;
  const rags = (i: number) => (i % 2 ? 0.22 : -0.1) * (0.5 + dice(i * 3.7));
  const T = TRUNKS;
  const front = (a: number) => Math.cos(a);
  return {
    ...Object.fromEntries(
      (Object.keys(SKULLS) as People[]).flatMap((f) => [
        [
          `skull ${f}`,
          () => painted(moulded(ball(fine ? 18 : 8), SKULLS[f]), FACE(f)),
        ],
        [`trunk ${f}`, () => painted(over(T[f], wide), trunkShade)],
      ]),
    ),
    // Clothes over the trunk, each cut for its people.
    "vest goblin": () =>
      painted(
        over(T.goblin, wide, {
          ...{
            from: 0.42,
            to: Math.PI * 2 - 0.42,
            low: 0,
            high: 0.47,
            grow: 0.014,
          },
          edge: (a) => [Math.sin(a * 6) * 0.018, 0],
        }),
      ),
    "bib gnome": () =>
      painted(
        over(T.gnome, wide, {
          ...{ from: -1.05, to: 1.05, low: -0.02, high: 0.42, grow: 0.013 },
          edge: (a) => [0, -Math.max(0, Math.abs(a) - 0.55) * 0.5],
        }),
      ),
    "sash troll": () =>
      painted(
        over(T.troll, wide, {
          ...{ low: 0.1, high: 0.5, grow: 0.03 },
          edge: (a) => [
            Math.sin(a) * 0.05 - 0.05 + Math.sin(a * 7) * 0.02,
            Math.sin(a) * 0.23 + 0.02,
          ],
        }),
      ),
    "wrap troll": () =>
      painted(
        over(T.troll, wide, {
          ...{ low: -0.02, high: 0.56, grow: 0.03 },
          edge: (a) => [
            Math.sin(a * 7) * 0.02,
            Math.sin(a) * 0.07 + Math.sin(a * 5) * 0.012,
          ],
        }),
      ),
    "jerkin orc": () =>
      painted(
        over(T.orc, wide, {
          ...{ low: -0.02, high: 0.47, grow: 0.013 },
          edge: (a) => [0, -Math.max(0, front(a) - 0.75) * 0.4],
        }),
      ),
    "plate orc": () =>
      painted(
        over(T.orc, wide, {
          ...{ low: 0.1, high: 0.46, grow: 0.02 },
          edge: (a) => [
            0.05 - Math.max(0, front(a)) * 0.07,
            -Math.max(0, front(a) - 0.7) * 0.2,
          ],
        }),
      ),
    "coat dwarf": () =>
      painted(
        over(T.dwarf, wide, {
          ...{
            from: 0.3,
            to: Math.PI * 2 - 0.3,
            low: 0,
            high: 0.48,
            grow: 0.015,
          },
        }),
      ),
    limb: () => limb(fine ? 9 : 4),
    hand: () =>
      fine
        ? one(
            painted(ball(8).scale(0.85, 0.95, 0.62).translate(0, 0.35, 0)),
            ...[-0.5, 0, 0.5].map((x) =>
              painted(ball(6).scale(0.3, 0.6, 0.32).translate(x, 1.15, 0.16)),
            ),
            painted(
              ball(6)
                .scale(0.3, 0.52, 0.3)
                .rotateX(0.5)
                .translate(0, 0.55, 0.66),
            ),
          )
        : painted(ball(5).translate(0, 0.4, 0)),
    // A foot is as long as 1 and as high as 1, from the ankle down to exactly -1.
    boot: () =>
      painted(
        moulded(
          new THREE.BoxGeometry(2, 1, 1, ...(fine ? [2, 3, 5] : [1, 1, 2])),
          ([x, y, z]) => {
            const f = z + 0.5; // 0 the heel, 1 the toe
            const up = y + 0.5;
            const w = (0.78 + Math.sin(f * 2.7) * 0.26) * (1 - 0.18 * up);
            const high =
              mix(1.75, 0.72, smooth(0.25, 0.75, f)) * (f > 0.95 ? 0.7 : 1);
            return [
              x * w * (f > 0.95 || f < 0.05 ? 0.72 : 1),
              -1 + up * high,
              f - HEEL,
            ];
          },
        ),
        (_, y) => (y < -0.8 ? 0.55 : 1),
      ),
    paw: () =>
      one(
        painted(
          moulded(
            new THREE.BoxGeometry(2, 1, 1, ...(fine ? [2, 2, 4] : [1, 1, 2])),
            ([x, y, z]) => {
              const f = z + 0.5;
              const up = y + 0.5;
              const w = mix(0.62, 1, f) * (1 - 0.24 * up);
              return [
                x * w * (f < 0.05 ? 0.7 : 1),
                -1 + up * mix(1.7, 0.5, smooth(0.1, 0.75, f)),
                f * 0.86 - HEEL,
              ];
            },
          ),
        ),
        ...(fine ? [-0.68, 0, 0.68] : []).map((x) =>
          painted(
            moulded(ball(6), ([a, b, c]) => [
              x + a * 0.36,
              Math.max(-1, -0.62 + b * 0.42),
              0.595 + c * 0.125,
            ]),
          ),
        ),
      ),
    ball: () => painted(ball(fine ? 10 : 5)),
    rod: () => limb(fine ? 7 : 4, 1, 1),
    horn: () => horn(fine ? 8 : 4),
    leaf: () => leaf(0.1, fine ? 8 : 5),
    ear: () =>
      painted(
        leaf(0.42),
        (x, y) =>
          1 - 0.32 * Math.exp(-((x / 0.4) ** 2) - ((y - 0.4) / 0.3) ** 2),
      ),
    box: () => painted(box(1, 1, 1)),
    band: () =>
      painted(
        lathe(
          [
            [0.99, -0.5],
            [1.03, -0.5],
            [1.03, 0.5],
            [0.99, 0.5],
          ],
          wide,
        ),
      ),
    cap: () =>
      // Over the back of the head, and off the face.
      painted(
        moulded(
          new THREE.SphereGeometry(
            1,
            wide,
            fine ? 9 : 4,
            0,
            Math.PI * 2,
            0,
            Math.PI * 0.6,
          ),
          ([x, y, z]) => {
            const [c, s] = [Math.cos(-0.52), Math.sin(-0.52)];
            return [x, y * c - z * s, y * s + z * c];
          },
        ),
        (_, y, z) => 1 - 0.2 * clamp(-y - z * 0.4),
      ),
    locks: () =>
      // The same, combed: strands from the crown down, and a fringe nobody cut with a ruler.
      painted(
        moulded(
          new THREE.SphereGeometry(
            1,
            fine ? 36 : 9,
            fine ? 9 : 4,
            0,
            Math.PI * 2,
            0,
            Math.PI * 0.62,
          ),
          ([x, y, z]) => {
            const a = Math.atan2(x, z);
            const low = clamp((0.75 - y) * 0.9);
            const k =
              1 + low * (Math.sin(a * 9) * 0.035 + Math.sin(a * 5 + 1) * 0.02);
            const Y = y - low ** 3 * (Math.sin(a * 6 + 0.7) * 0.09 + 0.02);
            const [c, s] = [Math.cos(-0.5), Math.sin(-0.5)];
            return [x * k, (Y * c - z * s) * k, (Y * s + z * c) * k];
          },
        ),
        (x, y, z) =>
          0.9 + 0.13 * Math.sin(Math.atan2(x, z) * 9) * clamp(0.9 - y),
      ),
    hood: () =>
      painted(
        moulded(
          new THREE.SphereGeometry(
            1,
            wide,
            fine ? 10 : 4,
            0,
            Math.PI * 2,
            0,
            Math.PI * 0.72,
          ),
          ([x, y, z]) => {
            const a = -1.05;
            const [c, s] = [Math.cos(a), Math.sin(a)];
            const [Y, Z] = [y * c - z * s, y * s + z * c];
            return [
              x * (Y < -0.2 ? 0.92 : 1),
              Y,
              Z - Math.max(0, -Z) * Math.max(0, Y) * 0.7,
            ];
          },
        ),
      ),
    hat: () =>
      // Tall, and tired at the tip.
      one(
        painted(
          moulded(
            lathe(
              [
                [0.93, 0],
                [0.9, 0.12],
                [0.66, 0.4],
                [0.4, 0.66],
                [0.19, 0.88],
                [0.001, 1],
              ],
              wide,
            ),
            ([x, y, z]) => {
              const f = Math.max(0, y - 0.45);
              return [x + f * f * 0.9, y - f * f * 0.5, z - f * 0.25];
            },
          ),
          (_, y) => 0.86 + 0.16 * y,
        ),
        painted(
          new THREE.TorusGeometry(0.94, 0.09, 5, wide).rotateX(Math.PI / 2),
          () => 0.72,
        ),
      ),
    brim: () =>
      one(
        painted(
          moulded(
            lathe(
              [
                [0.4, 0],
                [0.75, -0.02],
                [1, 0.05],
                [1, 0.085],
                [0.4, 0.04],
              ],
              wide,
            ),
            ([x, y, z]) => [x * 0.92, y + Math.abs(x) ** 3 * 0.16, z],
          ),
        ),
        painted(
          lathe(
            [
              [0.56, 0],
              [0.55, 0.36],
              [0.44, 0.55],
              [0.001, 0.5],
            ],
            wide,
          ),
        ),
        painted(
          lathe(
            [
              [0.575, 0.03],
              [0.57, 0.14],
            ],
            wide,
          ),
          () => 0.45,
        ),
      ),
    beard: () =>
      // From ear to ear, and down to a point; the mouth stays free.
      painted(
        moulded(ball(fine ? 14 : 7), ([x, y, z]) => {
          const t = (1 - y) / 2;
          const w =
            Math.sin(Math.min(1, t * 1.5 + 0.32) * Math.PI * 0.5) *
            (1 - smooth(0.42, 1, t) * 0.92);
          const l = Math.hypot(x, z) || 1;
          const [a, b] = [x / l, z / l];
          const mouth =
            b > 0
              ? Math.max(0, 1 - Math.abs(a) * 2) * (1 - smooth(0, 0.18, t))
              : 0;
          return [
            a * w * (t < 0.02 ? 0.96 : 1),
            -t - mouth * 0.12,
            b * w * 0.72 +
              smooth(0.2, 1, t) * 0.18 +
              Math.sin(a * 9 + t * 4) * 0.018 * (b > 0 ? 1 : 0),
          ];
        }),
        (x, y) => 0.88 + 0.1 * Math.sin(x * 15) - 0.1 * clamp(-y - 0.7),
      ),
    skirt: () => hanging(wide, -Math.PI, Math.PI, 1.24, () => 0),
    rags: () => hanging(fine ? 18 : 10, -Math.PI, Math.PI, 1.2, rags),
    flap: () => hanging(fine ? 8 : 4, -1, 1, 1.05, (i) => (i % 2 ? 0.04 : 0)),
    cloak: () =>
      painted(
        moulded(
          hanging(
            wide,
            1.15,
            Math.PI * 2 - 1.15,
            1.35,
            (i) => Math.sin(i * 1.3) * 0.02,
          ),
          ([x, y, z]) => [
            x * (y > -0.1 ? 0.92 : 1),
            y,
            z * (1 + clamp(-y) * 0.7),
          ],
        ),
        (x, y) => 0.95 + 0.07 * Math.sin(x * 14) - 0.15 * clamp(-y),
      ),
    ruff: () =>
      painted(
        moulded(
          new THREE.TorusGeometry(0.76, 0.3, 7, fine ? 20 : 9).rotateX(
            Math.PI / 2,
          ),
          ([x, y, z]) => {
            const a = Math.atan2(x, z);
            const k = 1 + Math.sin(a * 10) * 0.05;
            return [x * k, y * 1.9 - (Math.hypot(x, z) - 0.6) * 0.9, z * k];
          },
        ),
        (_, y) => 0.84 + 0.25 * clamp(y + 0.5),
      ),
    // ── what is in the hand: along y from the grip ──
    mug: () =>
      one(
        painted(pole(0.07, -0.07, 0.1, 0.075, 9), "#8a5a34"),
        painted(pole(0.077, -0.05, -0.02, 0.077, 9), "#5a5a62"),
        painted(pole(0.079, 0.05, 0.08, 0.08, 9), "#5a5a62"),
        painted(pole(0.066, 0.09, 0.118, 0.05, 8), "#f3ead8"),
        painted(
          new THREE.TorusGeometry(0.045, 0.012, 4, 7).translate(0.09, 0.015, 0),
          "#5a5a62",
        ),
      ),
    crate: () =>
      one(
        painted(box(0.4, 0.3, 0.3, 0, 0.09, 0.08), "#8d8478"),
        ...[-0.03, 0.2].map((y) =>
          painted(box(0.42, 0.05, 0.32, 0, y, 0.08), "#5a5a62"),
        ),
        ...[-0.17, 0.17].map((x) =>
          painted(box(0.05, 0.31, 0.32, x, 0.09, 0.08), "#a8823f"),
        ),
      ),
    book: () =>
      one(
        painted(box(0.26, 0.03, 0.2, 0, 0, 0.06), "#6a3a4a"),
        painted(box(0.24, 0.05, 0.18, 0, 0.035, 0.06), "#e8d9b0"),
        painted(box(0.26, 0.02, 0.2, 0, 0.07, 0.06), "#6a3a4a"),
      ),
    sack: () =>
      // Held by its neck, and hanging down behind the shoulder.
      one(
        painted(
          moulded(ball(9), ([x, y, z]) => [
            x * 0.2 * (1 - y * 0.2),
            y * 0.26 - 0.2,
            z * 0.16 - 0.24 + y * 0.09,
          ]),
          "#9a8258",
        ),
        painted(pole(0.06, -0.1, 0.05, 0.075, 7).rotateX(0.9), "#8a744e"),
      ),
    hammer: () =>
      one(
        painted(pole(0.02, -0.12, 0.36), "#7a5434"),
        painted(box(0.11, 0.12, 0.22, 0, 0.38, 0), "#6a6a72"),
      ),
    mallet: () =>
      one(
        painted(pole(0.02, -0.15, 0.42), "#7a5434"),
        painted(ball(8).scale(0.1, 0.1, 0.1).translate(0, 0.46, 0), "#c8b48a"),
      ),
    tongs: () =>
      one(
        ...[-1, 1].map((i) =>
          painted(pole(0.013, -0.1, 0.36).rotateZ(i * 0.05), "#4a4a52"),
        ),
        painted(box(0.05, 0.05, 0.12, 0, 0.38, 0), "#ff8a3a"),
      ),
    pick: () =>
      one(
        painted(pole(0.022, -0.35, 0.42), "#7a5434"),
        painted(
          horn(6)
            .scale(0.035, 0.28, 0.035)
            .rotateX(Math.PI / 2 + 0.2)
            .translate(0, 0.42, 0),
          "#7c828c",
        ),
        painted(
          horn(6)
            .scale(0.035, 0.22, 0.035)
            .rotateX(-Math.PI / 2 - 0.2)
            .translate(0, 0.42, 0),
          "#7c828c",
        ),
      ),
    sword: () =>
      one(
        painted(pole(0.02, -0.08, 0.08), "#5b3f2c"),
        painted(box(0.05, 0.03, 0.2, 0, 0.1, 0), BRASS),
        painted(box(0.014, 0.6, 0.075, 0, 0.42, 0), "#aeb4bc"),
        painted(
          new THREE.ConeGeometry(0.052, 0.1, 4)
            .scale(0.2, 1, 0.75)
            .translate(0, 0.77, 0),
          "#aeb4bc",
        ),
      ),
    poker: () =>
      one(
        painted(pole(0.016, -0.3, 0.55), "#4a4a52"),
        painted(box(0.15, 0.17, 0.03, 0, 0.62, 0.0), "#6a6a72"),
      ),
    ladle: () =>
      one(
        painted(pole(0.017, -0.16, 0.44), "#8a5a34"),
        painted(
          ball(7).scale(0.07, 0.05, 0.07).translate(0, 0.46, 0.03),
          "#8a5a34",
        ),
      ),
    rag: () =>
      painted(
        moulded(ball(7), ([x, y, z]) => [
          x * 0.1,
          y * 0.1 + 0.06,
          z * 0.035 + 0.05 + Math.sin(x * 5) * 0.012,
        ]),
        "#d8b45a",
      ),
    sticks: () =>
      one(
        painted(pole(0.013, -0.06, 0.3), "#b08a5a"),
        painted(
          ball(6).scale(0.03, 0.03, 0.03).translate(0, 0.31, 0),
          "#e8dcc0",
        ),
      ),
    quill: () =>
      one(
        painted(pole(0.007, -0.02, 0.1), "#4a3a2e"),
        painted(
          leaf(0.05).scale(0.04, 0.24, 0.06).translate(0, -0.26, 0),
          "#e8e0cc",
        ),
      ),
    spanner: () =>
      one(
        painted(box(0.035, 0.26, 0.02, 0, 0.1, 0), "#9aa0a8"),
        painted(
          new THREE.TorusGeometry(0.04, 0.017, 4, 8, 4.7)
            .rotateZ(-0.8)
            .translate(0, 0.27, 0),
          "#9aa0a8",
        ),
      ),
    blade: () =>
      one(
        painted(pole(0.02, -0.08, 0.05), "#5b3f2c"),
        painted(box(0.012, 0.42, 0.07, 0, 0.27, 0), "#aeb4bc"),
      ),
    bread: () =>
      painted(
        ball(8).scale(0.06, 0.05, 0.09).translate(0, 0.07, 0.03),
        "#c08a4a",
      ),
    /** over somebody in bed, from the waist to the toes, which stick up */
    blanket: () =>
      painted(
        moulded(new THREE.BoxGeometry(2, 1, 1, 10, 1, 10), ([x, y, z]) => {
          const f = z + 0.5;
          const top =
            Math.cos((x * Math.PI) / 2.15) ** 0.6 *
              (1 - 0.24 * Math.sin(clamp(f * 1.25) * Math.PI)) +
            Math.sin(f * 17 + x * 3) * 0.025;
          return [x, y > 0 ? top : -0.6, f];
        }),
        (x, _, z) =>
          (Math.floor((x + 1) * 2.99) + Math.floor(z * 5.99)) % 2 ? 0.76 : 1,
      ),
    // ── what goes through the streets. No wood: bone, hide, iron, brass and stone. ──
    /** over both shoulders, with a bucket on each side */
    yoke: () =>
      one(
        painted(pole(0.03, -0.72, 0.72, 0.03, 6).rotateZ(Math.PI / 2), BONE),
        ...[-0.68, 0.68].flatMap((x) => [
          painted(box(0.012, 0.36, 0.012, x, -0.18, 0), "#4a4a52"),
          painted(
            pole(0.12, -0.62, -0.36, 0.17, 9).translate(x, 0, 0),
            "#8a9298",
          ),
          painted(
            new THREE.CircleGeometry(0.15, 9)
              .rotateX(-Math.PI / 2)
              .translate(x, -0.352, 0),
            "#4fb4d8",
          ),
        ]),
      ),
    /** a slab of slate on the head, with loaves */
    tray: () =>
      one(
        painted(box(0.84, 0.04, 0.56, 0, 0.03, 0), "#5b6068"),
        ...Array.from({ length: 6 }, (_, i) =>
          painted(
            ball(7)
              .scale(0.12, 0.085, 0.1)
              .translate((i % 3) * 0.26 - 0.26, 0.1, i < 3 ? -0.13 : 0.13),
            i % 2 ? "#d79a4e" : "#c0813a",
          ),
        ),
      ),
    barrow: () => barrow(["#b8703c", "#7a8aa8", "#d8a04a", "#8a6a5a"]),
    ashes: () => barrow(["#b9b4ad", "#a19c96", "#cfcac2", "#8f8a86"]),
    keg: () =>
      one(
        ...[
          [0.15, -0.26],
          [0.15, 0.18],
        ].map(([r, z]) =>
          painted(
            pole(r + 0.012, 0, 0.07, r + 0.012, 10)
              .rotateX(Math.PI / 2)
              .translate(0.02, 0.12, z),
            BRASS,
          ),
        ),
        painted(
          pole(0.15, -0.3, 0.3, 0.15, 10)
            .rotateX(Math.PI / 2)
            .translate(0.02, 0.12, 0),
          "#7f5f4a",
        ),
      ),
    coal: () =>
      one(
        painted(
          moulded(ball(9), ([x, y, z]) => [
            x * 0.22 * (1 - y * 0.2),
            y * 0.28 - 0.16,
            z * 0.18 - 0.22 + y * 0.09,
          ]),
          "#4b4540",
        ),
        ...[-0.09, 0.05, 0.13].map((x, i) =>
          painted(
            ball(5)
              .scale(0.08, 0.07, 0.08)
              .translate(x, 0.1, -0.16 + i * 0.05),
            "#1b191c",
          ),
        ),
      ),
    /** cloth, spun from spider silk and dyed */
    roll: () =>
      one(
        painted(
          pole(0.13, -0.62, 0.62, 0.13, 9)
            .rotateX(Math.PI / 2)
            .translate(0, 0.13, 0),
          "#8f4f8a",
        ),
        ...[-0.4, 0.4].map((z) =>
          painted(
            pole(0.136, -0.05, 0.05, 0.136, 9)
              .rotateX(Math.PI / 2)
              .translate(0, 0.13, z),
            "#e0c070",
          ),
        ),
      ),
    blades: () =>
      one(
        ...[-0.09, 0, 0.09].flatMap((x, i) => [
          painted(
            box(0.05, 0.025, 1.0, x, 0.1 + (i % 2) * 0.05, -0.2),
            "#c3cad2",
          ),
          painted(box(0.07, 0.04, 0.05, x, 0.1 + (i % 2) * 0.05, 0.32), BRASS),
          painted(
            box(0.035, 0.035, 0.18, x, 0.1 + (i % 2) * 0.05, 0.43),
            LEATHER,
          ),
        ]),
        painted(box(0.27, 0.1, 0.07, 0, 0.12, 0.05), LEATHER),
      ),
    /** lying on the shoulder; whoever has the other end walks behind */
    ladder: () => rungs(3.4, true),
    /** and the short one, standing before whoever climbs it */
    climb: () => rungs(1.5, false),
    rungs: () => rungs(1.5, true),
    brush: () =>
      one(
        painted(pole(0.018, -0.75, 1.0), BONE),
        ...Array.from({ length: 7 }, (_, i) =>
          painted(
            box(0.03, 0.03, 0.46, 0, 0, 0)
              .rotateY((i / 7) * Math.PI)
              .translate(0, 1.0, 0),
            "#2a2628",
          ),
        ),
        painted(
          ball(6).scale(0.07, 0.07, 0.07).translate(0, 1.02, 0),
          "#3a3436",
        ),
      ),
    ingots: () =>
      one(
        ...[
          [-0.14, 0],
          [0, 0],
          [0.14, 0],
          [-0.07, 0.08],
          [0.07, 0.08],
        ].map(([x, y], i) =>
          painted(
            box(0.12, 0.075, 0.38, x, y, 0.1),
            i > 2 ? "#e3b45c" : "#c8964a",
          ),
        ),
      ),
    basket: () =>
      one(
        painted(
          pole(0.17, -0.08, 0.14, 0.25, 10).translate(0, 0, 0.12),
          "#a99468",
        ),
        ...[
          [-0.1, 0.06, "#7ff0dc"],
          [0.1, 0.06, "#c9f27a"],
          [0, 0.2, "#ff9fd0"],
          [0, 0.1, "#9ad7ff"],
        ].map(([x, z, col], i) =>
          painted(
            new THREE.SphereGeometry(
              0.105,
              8,
              4,
              0,
              Math.PI * 2,
              0,
              Math.PI / 2,
            ).translate(x as number, 0.15 + (i === 3 ? 0.07 : 0), z as number),
            col as string,
          ),
        ),
      ),
    bigcog: () =>
      cog()
        .scale(0.34, 0.34, 0.12)
        .rotateX(-Math.PI / 2 + 0.35)
        .translate(0, 0.02, 0.2),
    /** the letter in the hand, and the pennant that says: out of the way */
    letter: () =>
      one(
        painted(box(0.13, 0.09, 0.015, 0, 0.06, 0), "#f3ead0"),
        painted(
          ball(5).scale(0.022, 0.022, 0.012).translate(0, 0.06, 0.012),
          "#c03a2e",
        ),
      ),
    pennant: () =>
      one(
        painted(pole(0.012, 0, 0.95), BONE),
        painted(
          new THREE.ConeGeometry(0.17, 0.52, 3)
            .scale(1, 1, 0.12)
            .rotateZ(0)
            .rotateX(-Math.PI / 2)
            .rotateZ(Math.PI / 2)
            .translate(0, 0.84, -0.26),
          "#ff5a3c",
        ),
      ),
    map: () =>
      one(
        ...[-1.5, -0.5, 0.5, 1.5].map((i) =>
          painted(
            box(0.17, 0.008, 0.42, 0, 0, 0)
              .rotateZ(i % 2 === 0.5 || i % 2 === -1.5 ? 0.22 : -0.22)
              .rotateX(-0.5)
              .translate(i * 0.165, 0.06, 0.12),
            i > 0 ? "#efe2bd" : "#e2d2a4",
          ),
        ),
        painted(
          box(0.4, 0.006, 0.03, 0, 0, 0)
            .rotateY(0.5)
            .rotateX(-0.5)
            .translate(0, 0.095, 0.12),
          "#c0432f",
        ),
      ),
    /** held up, so that nobody gets lost behind it */
    brolly: () =>
      one(
        painted(pole(0.014, -0.2, 0.78), "#4a4a52"),
        painted(
          new THREE.SphereGeometry(
            0.5,
            10,
            4,
            0,
            Math.PI * 2,
            0,
            Math.PI * 0.42,
          )
            .scale(1, 0.62, 1)
            .translate(0, 0.5, 0),
          (x, _, z) =>
            Math.floor((Math.atan2(z, x) / Math.PI) * 5 + 10) % 2 ? 1 : 0.42,
        ),
      ),
    spear: () =>
      one(
        painted(pole(0.02, -0.75, 1.05), BONE),
        painted(
          new THREE.ConeGeometry(0.06, 0.28, 4)
            .scale(1, 1, 0.35)
            .translate(0, 1.18, 0),
          "#cfd6de",
        ),
        painted(box(0.05, 0.16, 0.02, 0, 0.94, 0.03), "#c03a2e"),
      ),
    shovel: () =>
      one(
        painted(pole(0.02, -0.5, 0.42), BONE),
        painted(box(0.24, 0.3, 0.03, 0, 0.55, 0), "#7c828c"),
      ),
    bag: () =>
      one(
        painted(box(0.13, 0.2, 0.32, 0, -0.2, 0), "#7a3436"),
        painted(box(0.135, 0.05, 0.13, 0, -0.18, 0), "#f0e8d8"),
        painted(box(0.03, 0.09, 0.14, 0, -0.06, 0), LEATHER),
      ),
    eye: () =>
      one(
        painted(ball(fine ? 9 : 4)),
        painted(
          ball(7).scale(0.5, 0.56, 0.34).translate(0, -0.02, 0.76),
          "#17120f",
        ),
        painted(
          ball(5).scale(0.13, 0.13, 0.1).translate(0.2, 0.24, 1.02),
          "#ffffff",
        ),
      ),
    lid: () =>
      painted(
        new THREE.SphereGeometry(1.1, 9, 4, 0, Math.PI * 2, 0, Math.PI * 0.42),
      ),
    mouth: () =>
      painted(
        moulded(
          new THREE.TorusGeometry(0.05, 0.011, 4, 8, Math.PI * 0.8).rotateZ(
            Math.PI * 1.1,
          ),
          ([x, y, z]) => [x, (y + 0.03) * 0.62, z - x * x * 4],
        ),
      ),
    cog,
    ring: () => painted(new THREE.TorusGeometry(1, 0.17, 6, wide)),
    helm: () =>
      painted(
        new THREE.SphereGeometry(
          1,
          wide,
          fine ? 7 : 4,
          0,
          Math.PI * 2,
          0,
          Math.PI * 0.5,
        ),
      ),
    lamp: () =>
      one(
        painted(
          moulded(ball(8), ([x, y, z]) => [x * 0.075, y * 0.095, z * 0.075]),
          "#5eead4",
        ),
      ),
    blot: () =>
      painted(
        new THREE.CircleGeometry(1, 14)
          .rotateX(-Math.PI / 2)
          .translate(0, 0.02, 0),
        "#000000",
      ),
  };
};
/** These shine. */
const METAL = new Set(["ring", "helm", "cog", "plate orc"]);
/** How many of a kind somebody may well have. There is room for more when it is needed. */
const EACH: Record<string, number> = {
  limb: 8,
  hand: 2,
  boot: 2,
  paw: 2,
  eye: 2,
  lid: 2,
  ball: 8,
  rod: 4,
  horn: 5,
  ear: 2,
};
/** How each big thing is carried. The rest is a tool in the hand. */
const LOADS: Partial<
  Record<Prop, "neck" | "head" | "push" | "shoulder" | "arms" | "stands">
> = {
  ...{ yoke: "neck", tray: "head", barrow: "push", ashes: "push" },
  ...{ keg: "shoulder", coal: "shoulder", roll: "shoulder" },
  ...{ blades: "shoulder", ladder: "shoulder", climb: "stands" },
  rungs: "shoulder",
  ...{ ingots: "arms", basket: "arms", wheel: "arms", map: "arms" },
};
const PROPS: Record<Prop, string> = {
  ...{ yoke: "yoke", tray: "tray", barrow: "barrow", ashes: "ashes" },
  ...{ keg: "keg", coal: "coal", roll: "roll", blades: "blades" },
  rungs: "rungs",
  ...{ ladder: "ladder", climb: "climb", brush: "brush", bag: "bag" },
  ...{ ingots: "ingots", basket: "basket", wheel: "bigcog", map: "map" },
  ...{ letter: "letter", brolly: "brolly", spear: "spear" },
  shovel: "shovel",
  ...{ mug: "mug", box: "crate", book: "book", sack: "sack", hammer: "hammer" },
  ...{ tongs: "tongs", pick: "pick", sword: "sword", poker: "poker" },
  ...{ ladle: "ladle", rag: "rag", sticks: "sticks", mallet: "mallet" },
  ...{ quill: "quill", spanner: "spanner", blade: "blade", bread: "bread" },
  blanket: "blanket",
};

/** One of them in one picture. */
export interface Doing {
  /** the floor under them */
  at: THREE.Vector3;
  /** round from +z */
  face: number;
  /** one of `walkers.ts`; one of the Mesh pages is put on their body first */
  pose: Pose | Theirs;
  size: number;
  /** how far the head is turned to the left, and how far it looks down at somebody smaller */
  turn?: number;
  nod?: number;
  prop?: Prop | null;
  /** a long load is carried by two: how far its middle is before the hand of this one */
  ahead?: number;
  /** how much higher the other end of it is, for each unit forward */
  rise?: number;
  /** so far over the ground, on a ladder */
  lift?: number;
  /** seconds into it: for the eyes and the mouth */
  t: number;
  talks?: boolean;
  /** no spot of shade under them: they sit, lie or are in the water */
  up?: boolean;
  /** in the tub: without clothes, and under water anyway */
  bare?: boolean;
}

const WHITE = new THREE.Color("#ffffff");
/** Directions and a place, as rows of numbers: the side to the left, up along it, and forward. */
interface Frame {
  x: V;
  y: V;
  z: V;
  o: V;
}
/** Up to `most` people, drawn with one call for each kind of solid. Each picture they are all put down anew. */
export class Crew {
  readonly group = new THREE.Group();
  private parts = new Map<string, THREE.InstancedMesh>();
  private own: THREE.Material[] = [];
  private make: Record<string, () => G>;
  private far: boolean;
  private stuffs: (name: string) => THREE.Material;
  many = 0;
  /** who they are, in the order they are drawn in */
  private seeds: number[] = [];

  constructor(
    readonly most: number,
    mats: Pick<Stuffs, "plain" | "glow"> & Partial<Pick<Stuffs, "metal">>,
    {
      pale = false,
      far = false,
      fine = !far,
    }: { pale?: boolean; far?: boolean; fine?: boolean } = {},
  ) {
    this.far = far;
    this.make = PARTS(fine);
    const pass = pale
      ? new THREE.MeshStandardMaterial({
          ...{ vertexColors: true, transparent: true, opacity: 0.42 },
          roughness: 0.8,
        })
      : mats.plain;
    const shade = new THREE.MeshBasicMaterial({
      ...{ color: "#000", transparent: true, opacity: pale ? 0.1 : 0.3 },
      depthWrite: false,
    });
    this.own.push(shade, ...(pale ? [pass] : []));
    this.stuffs = (name) =>
      name === "blot"
        ? shade
        : pale
          ? pass
          : name === "lamp"
            ? mats.glow
            : METAL.has(name) && mats.metal && !far
              ? mats.metal
              : pass;
    // What everybody has is made now, so that the card knows it before a house is opened. The rest when it is met.
    for (const name of ["limb", "hand", "ball", "ring", "lamp", "blot"])
      this.part(name);
  }
  private part(name: string): THREE.InstancedMesh {
    let it = this.parts.get(name);
    if (it) return it;
    const n = Math.max(1, this.most * (EACH[name] ?? 1));
    it = new THREE.InstancedMesh(this.make[name](), this.stuffs(name), n);
    it.name = name;
    it.frustumCulled = false;
    it.count = 0;
    it.setColorAt(0, WHITE); // so that all of them are drawn in the same way
    this.parts.set(name, it);
    this.group.add(it);
    return it;
  }
  begin() {
    this.many = 0;
    for (const m of this.parts.values()) m.count = 0;
  }
  /** Room for one more, and where it goes. */
  private next(name: string, col: THREE.Color): [Float32Array, number] {
    const m = this.part(name);
    const i = m.count++;
    let a = m.instanceMatrix.array as Float32Array;
    if ((i + 1) * 16 > a.length) {
      const more = (was: ArrayLike<number>, by: number) => {
        const big = new Float32Array(was.length * 2);
        big.set(was);
        return new THREE.InstancedBufferAttribute(big, by);
      };
      m.instanceColor = more(m.instanceColor!.array, 3);
      m.instanceMatrix = more(a, 16);
      a = m.instanceMatrix.array as Float32Array;
    }
    col.toArray(m.instanceColor!.array as Float32Array, i * 3);
    a[i * 16 + 15] = 1;
    return [a, i * 16];
  }
  private set(name: string, x: V, y: V, z: V, at: V, col: THREE.Color) {
    const [a, o] = this.next(name, col);
    a[o] = x[0];
    a[o + 1] = x[1];
    a[o + 2] = x[2];
    a[o + 4] = y[0];
    a[o + 5] = y[1];
    a[o + 6] = y[2];
    a[o + 8] = z[0];
    a[o + 9] = z[1];
    a[o + 10] = z[2];
    a[o + 12] = at[0];
    a[o + 13] = at[1];
    a[o + 14] = at[2];
  }
  /** A solid that is fixed to a part of the body goes where that is. */
  private bit(b: Bit, f: Frame) {
    const [a, o] = this.next(b.part, b.col);
    const { m } = b;
    const { x, y, z, o: at } = f;
    for (let c = 0; c < 4; c++) {
      const [p, q, r] = [m[c * 3], m[c * 3 + 1], m[c * 3 + 2]];
      for (let i = 0; i < 3; i++)
        a[o + c * 4 + i] =
          x[i] * p + y[i] * q + z[i] * r + (c === 3 ? at[i] : 0);
    }
  }
  add(who: Shape, how: Doing) {
    if (this.many >= this.most) return;
    this.seeds[this.many++] = who.seed;
    const { build: b } = who;
    const pose: Pose = "own" in how.pose ? how.pose : fit(b, how.pose);
    const k = how.size * who.tall;
    const [s, c] = [Math.sin(how.face), Math.cos(how.face)];
    // Forward, to the right and up, as in the pose; out in the world.
    const to = ([f, r, u]: V): V => [
      how.at.x + (f * s - r * c) * k,
      how.at.y + u * k,
      how.at.z + (f * c + r * s) * k,
    ];
    const left: V = [c, 0, -s];
    const [hip, chest, head] = [to(pose.hip), to(pose.chest), to(pose.head)];
    const lies = pose.nod < -1;
    const up = !!how.up;
    /** Along a line, with the side of it as near to the left as can be. */
    const along = (d: V, side: V, o: V, by = k): Frame => {
      const y = unit(d);
      const z = unit(cross(side, y));
      const x = cross(y, z);
      return { x: mul(x, by), y: mul(y, by), z: mul(z, by), o };
    };
    const across = unit(
      minus(to(shoulder(b, pose, 0)), to(shoulder(b, pose, 1))),
    );
    const back = along(minus(chest, hip), across, hip);

    // Arms and legs.
    const knees: V[] = [];
    const bar = (a: V, e: V, r: number, col: THREE.Color, side = left) => {
      const d = minus(e, a);
      const f = along(d, side, a, 1);
      this.set("limb", mul(f.x, r * k), d, mul(f.z, r * k), a, col);
      return f;
    };
    const [upper, fore, thigh, shin, hand] = b.thick;
    const cols = how.bare ? who.limbs.map(() => who.skin) : who.limbs;
    const hands: { at: V; f: Frame }[] = [];
    for (const i of [0, 1] as const) {
      const { arm, leg } = limbs(b, pose, i);
      const [a, e, h] = arm.map(to);
      bar(a, e, upper, cols[0]);
      const f = bar(e, h, fore, cols[1]);
      const g = hand * k;
      this.set("hand", mul(f.x, g), mul(f.y, g), mul(f.z, g), h, who.skin);
      hands.push({
        at: [
          h[0] + f.y[0] * g * 0.5,
          h[1] + f.y[1] * g * 0.5,
          h[2] + f.y[2] * g * 0.5,
        ],
        f,
      });
      const [p, n, an] = leg.map(to);
      knees.push(n);
      bar(p, n, thigh, cols[2]);
      bar(n, an, shin, cols[3]);
      const [ts, tc] = [Math.sin(pose.tip[i]), Math.cos(pose.tip[i])];
      const z: V = [s * tc, -ts, c * tc];
      const y: V = [s * ts, tc, c * ts];
      this.set(
        who.bare || how.bare ? "paw" : "boot",
        ...([
          mul(left, b.sole * k),
          mul(y, b.ankle * k),
          mul(z, b.foot * k),
        ] as const),
        ...([an, cols[4]] as const),
      );
    }
    // The head looks about, and up at whoever is taller.
    const turn = how.face + (how.turn ?? 0);
    const nod = pose.nod + (how.nod ?? 0);
    const [hs, hc] = [Math.sin(turn), Math.cos(turn)];
    const z: V = [hs * Math.cos(nod), -Math.sin(nod), hc * Math.cos(nod)];
    const x0: V = [hc, 0, -hs];
    const y0 = cross(z, x0);
    const [rs, rc] = [Math.sin(pose.roll * 0.7), Math.cos(pose.roll * 0.7)];
    const x: V = [0, 1, 2].map((i) => x0[i] * rc + y0[i] * rs) as V;
    const y: V = [0, 1, 2].map((i) => y0[i] * rc - x0[i] * rs) as V;
    const top: Frame = { x: mul(x, k), y: mul(y, k), z: mul(z, k), o: head };
    // The neck: from between the shoulders into the head.
    const neck = minus(head, chest);
    const nf = along(neck, left, chest, 1);
    const r = Math.min(b.head[0] * 0.62, upper * 1.15) * k;
    this.set("rod", mul(nf.x, r), neck, mul(nf.z, r), chest, who.skin);
    // What hangs from the hips goes where the thighs go, and never up.
    const thighs = unit(minus(mid(knees[0], knees[1], 0.5), hip));
    // Bent knees don't lift a skirt; a seat under one does.
    const f = mix(0.2, 1, smooth(0.45, 0.8, lies ? 1 : 1 + thighs[1]));
    const lap = along(
      [-thighs[0] * f, mix(1, -thighs[1], f), -thighs[2] * f],
      left,
      hip,
    );

    const frames: Record<On, Frame> = { head: top, back, lap };
    for (const i of who.bits) {
      if (i.stands && (up || lies)) continue;
      if (i.small && this.far) continue;
      // What hangs down from the belt would stand on end in bed.
      if (lies && i.on === "lap") continue;
      // And what is on the belt would come through the blanket.
      if (
        how.prop === "blanket" &&
        i.on === "back" &&
        i.m[10] < b.spine * 0.55 &&
        !i.part.startsWith("trunk")
      )
        continue;
      if (how.bare && i.worn && i.on !== "head") {
        // One bathes in a striped suit, without the stripes.
        if (i.part.startsWith("trunk")) this.bit({ ...i, col: who.coat }, back);
        continue;
      }
      this.bit(i, frames[i.on]);
    }
    if (!this.far) {
      const at = ([a, e, f]: V): V =>
        [0, 1, 2].map(
          (i) => head[i] + (x[i] * a + y[i] * e + z[i] * f) * k,
        ) as V;
      // Everybody blinks, each in their own time.
      const wink =
        pose.shut > 0.5 || (how.t * 0.31 + dice(who.seed)) % 1 > 0.965;
      const e = who.eyes;
      for (const i of [-1, 1]) {
        const o = at([i * e.at[0], e.at[1], e.at[2]]);
        const g = e.r * k;
        this.set("eye", mul(x, g), mul(y, g), mul(z, g), o, e.col);
        // Lids come down over them, in the colour of the skin.
        const [ls, lc] = wink ? [1, 0] : [0.34, 0.94];
        const ly: V = [0, 1, 2].map((n) => y[n] * lc + z[n] * ls) as V;
        const lz: V = [0, 1, 2].map((n) => z[n] * lc - y[n] * ls) as V;
        this.set("lid", mul(x, g), mul(ly, g), mul(lz, g), o, who.skin);
      }
      const m = who.mouth;
      const wide = how.talks ? 0.7 + Math.abs(Math.sin(how.t * 9)) * 1.9 : 1;
      this.set(
        "mouth",
        mul(x, m.w * k),
        mul(y, wide * k),
        mul(z, k),
        at(m.at),
        m.col,
      );
    }
    if (how.prop)
      this.hold(how.prop, who, pose, how, hands, back, lap, {
        ...{ s, c, k, left, to, hip, chest, head },
      });
    if (!up) {
      const w = Math.max(b.wide, b.belly[0]) * 1.35 * k;
      this.set(
        "blot",
        mul(left, w),
        [0, k, 0],
        [s * w, 0, c * w],
        [how.at.x, how.at.y - (how.lift ?? 0), how.at.z],
        WHITE,
      );
    }
  }
  private hold(
    prop: Prop,
    who: Shape,
    pose: Pose,
    { up, at: floor, ahead = 0, lift = 0, rise = 0 }: Doing,
    hands: { at: V; f: Frame }[],
    back: Frame,
    _lap: Frame,
    {
      s,
      c,
      k,
      left,
      to,
      hip,
      chest,
      head,
    }: Record<"s" | "c" | "k", number> &
      Record<"left" | "hip" | "chest" | "head", V> & { to: (v: V) => V },
  ) {
    const part = PROPS[prop];
    const b = who.build;
    // Things are made for hands of their own size.
    const g = k * mix(1, b.thick[4] / 0.062, 0.55);
    if (prop === "blanket") {
      const [w] = b.belly;
      const from = to([pose.hip[0] - b.spine * 0.4, 0, pose.hip[2]]);
      const long = b.spine * 0.4 + b.thigh + b.shin + b.ankle * 1.8;
      const high = Math.max(b.belly[1], b.foot * 0.72) + 0.06;
      const foot = to(pose.feet[0]);
      const heart = Math.max(foot[1] - hip[1], -0.01 * k);
      const d: V = [s, heart / (long * k), c];
      this.set(
        part,
        mul(left, (w + 0.13) * k),
        [0, high * k, 0],
        mul(d, long * k),
        from,
        who.coat,
      );
      return;
    }
    const load = LOADS[prop];
    if (load) {
      const hand = mid(hands[0].at, hands[1].at, 0.5);
      // A load is as big for a gnome as for a troll, more or less: the thing was made once.
      const f = mix(k, 0.95, 0.35);
      const at: V =
        load === "neck"
          ? [
              chest[0] - s * 0.1 * k,
              chest[1] + b.thick[0] * k,
              chest[2] - c * 0.1 * k,
            ]
          : load === "head"
            ? [head[0], head[1] + b.head[1] * k * 1.06, head[2]]
            : load === "push"
              ? [hand[0], floor.y, hand[2]]
              : load === "stands"
                ? [floor.x, floor.y - lift, floor.z]
                : load === "arms"
                  ? hand
                  : [
                      hands[1].at[0] + s * ahead,
                      hands[1].at[1] - 0.02 * k + ahead * rise,
                      hands[1].at[2] + c * ahead,
                    ];
      const high = load === "push" ? hand[1] - floor.y : f;
      this.set(
        part,
        mul(left, f),
        [0, high, 0],
        [s * f, rise * f, c * f],
        at,
        WHITE,
      );
      return;
    }
    if (prop === "box" || prop === "book") {
      const at = mid(hands[0].at, hands[1].at, 0.5);
      this.set(part, mul(left, g), [0, g, 0], [s * g, 0, c * g], at, WHITE);
      return;
    }
    if (prop === "sack") {
      const at = hands[1].at;
      this.set(
        part,
        mul(unit(back.x), g * 1.15),
        [0, g * 1.15, 0],
        [s * g * 1.15, 0, c * g * 1.15],
        at,
        WHITE,
      );
      return;
    }
    const put = (name: string, i: 0 | 1) => {
      const a = pose.tool[i];
      const [as, ac] = [Math.sin(a), Math.cos(a)];
      const y: V = [s * ac, as, c * ac];
      const z: V = [s * as, -ac, c * as];
      this.set(name, mul(left, g), mul(y, g), mul(z, g), hands[i].at, WHITE);
    };
    put(part, 1);
    if (prop === "sticks") put(part, 0);
    if (prop === "hammer" && !up) put("tongs", 0);
    // Seen from over the roofs, a runner is a little flag that goes faster than everybody else.
    if (prop === "letter") {
      const g_ = mul(left, k);
      this.set(
        "pennant",
        g_,
        [0, k, 0],
        [s * k, 0, c * k],
        [chest[0] - s * 0.16 * k, chest[1] - 0.1 * k, chest[2] - c * 0.16 * k],
        WHITE,
      );
    }
  }
  end() {
    for (const m of this.parts.values()) {
      m.visible = m.count > 0;
      if (!m.visible) continue;
      // Only what is drawn goes to the card: most crowds are far smaller than what there is room for.
      for (const a of [m.instanceMatrix, m.instanceColor!]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, m.count * a.itemSize);
        a.needsUpdate = true;
      }
      m.boundingSphere = null; // or a press would meet them where they were
    }
  }
  /** For checks: how many are drawn, how many of them with eyes and a mouth, and where their arms and legs are. */
  drawn() {
    const limb = this.part("limb");
    const a = limb.instanceMatrix.array;
    const of = (n: string) => this.parts.get(n)?.count ?? 0;
    return {
      many: this.many,
      who: this.seeds.slice(0, this.many),
      faces: Math.min(of("eye") / 2, of("mouth")),
      joints: Array.from({ length: this.many }, (_, n) =>
        Array.from({ length: 8 }, (_, i) =>
          [4, 5, 6, 12, 13, 14].map((o) => a[(n * 8 + i) * 16 + o]),
        ).flat(),
      ),
      /** calls this takes, without the shadows */
      calls: [...this.parts.values()].filter((m) => m.count).length,
    };
  }
  destroy() {
    for (const m of this.parts.values()) {
      m.geometry.dispose();
      m.dispose();
    }
    for (const m of this.own) m.dispose();
    this.group.removeFromParent();
  }
}
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const minus = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mid = (a: V, b: V, t: number): V => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const unit = (a: V): V => mul(a, 1 / (Math.hypot(...a) || 1));
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

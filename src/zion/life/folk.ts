/**
 * The Zionni out of doors: five callings one tells apart by their outline, near and far.
 *
 * A figure is a `Pose` (hip, chest, head, hands, feet in metres, from `../../figure/person`, the method of
 * the finished cities) dressed by its calling. 1 unit of the canyon is about 2 m, so a grown-up stands 0.85 units.
 *
 * - **Carvers**: broad and square, a stiff leather apron to the knee, a short hood; mallet or plumb line.
 * - **Riggers**: thin and long-limbed, a pointed knit cap, a coil of rope across the chest.
 * - **Wingfolk**: a long coat flaring to the calves, a high scarf, a big leather glove on the left arm, a feather.
 * - **Kettlers**: round in the belly, a puffed cap, a bib apron; ladle or pot.
 * - **Fogfolk**: a bell-shaped hooded cloak to the ankles, often a lantern on a pole.
 *
 * Everybody has bare or soft-shod feet, wind-knotted hair and a lifeline: a braided belt-rope with a hook.
 */
import * as THREE from "three";
import { limbs, type Pose } from "../../figure/person";
import { cos, dice, sin } from "../base";
import { ball, box, lathe, one, painted, ring, rod } from "./shapes";

export const CALLINGS = ["carver", "rigger", "wingfolk", "kettler", "fogfolk"] as const;
export type Calling = (typeof CALLINGS)[number];
/** What somebody holds or carries; each is a part of its own. */
export const LOADS = [
  "egg", "rope", "mallet", "plumb", "ladle", "pot", "lantern", "basket", "bundle", "barrel", "fish", "flag", "sticks", "paddle", "needle", "net", "pail", "tray", "book",
  "yoke", "letter", "splint", "saw", "brush", "broom", "jar", "balls", "cushion",
] as const;
export type Load = (typeof LOADS)[number];

/** How tall, how broad, how long in the limb: the outline before the clothes. */
const BUILD: Record<Calling, { tall: number; broad: number; limb: number; belly: number }> = {
  carver: { tall: 0.96, broad: 1.28, limb: 1.15, belly: 1.05 },
  rigger: { tall: 1.06, broad: 0.82, limb: 0.82, belly: 0.9 },
  wingfolk: { tall: 1.02, broad: 1.0, limb: 1.0, belly: 1 },
  kettler: { tall: 0.95, broad: 1.12, limb: 1.05, belly: 1.42 },
  fogfolk: { tall: 1.0, broad: 0.94, limb: 0.92, belly: 1 },
};
/** Layered bright cloth: a coat of the calling's colours and a sash of anybody's. */
const COATS: Record<Calling, string[]> = {
  carver: ["#b7793f", "#a8653a", "#c99a5c", "#8f5a34", "#b98a62"],
  rigger: ["#2f3f8f", "#2f8f78", "#3a5a9a", "#2a6f80", "#45509a"],
  wingfolk: ["#7a2f2f", "#5e2a36", "#8a3c28", "#4a2a2a", "#6a3a2a"],
  kettler: ["#e0a020", "#b8323a", "#d86a3a", "#c98a1a", "#a8283a"],
  // Not white (review 9): the fog's own colours, slate, sea-green, plum, lichen and dusk, with a bright hem.
  fogfolk: ["#5f7891", "#4f8a84", "#7a5f8a", "#8a8a5a", "#9a6a7a", "#5a6a9a"],
};
const SASHES = ["#e0a020", "#b8323a", "#2f8f78", "#7a2f6f", "#efe7d6", "#d86a3a", "#3a5fb0", "#e86a8a", "#5aa040", "#f0c040"];
/** They came from everywhere, and so do their faces. */
const SKINS = ["#f0cdb0", "#e3b48e", "#c98f66", "#a06a46", "#7a4a32", "#5a3826", "#f3d6c2", "#d9a37c"];
const HAIRS = ["#2a2026", "#4a3024", "#6e4a2e", "#b98a54", "#8d8f9c", "#8c4a2f", "#e0d8c8", "#1a1418"];
const LEGS: Record<Calling, string[]> = {
  carver: ["#5a4636", "#6a5440"],
  rigger: ["#24304a", "#2a3a3a"],
  wingfolk: ["#3a2a22", "#2e2420"],
  kettler: ["#4a3a30", "#5a2a2a"],
  fogfolk: ["#5a6474", "#4a5262"],
};
/** Bare feet, or soft shoes. */
const SOFT = ["#3a2a22", "#5a3a2a", "#6a5040"];

export interface Look {
  calling: Calling;
  seed: number;
  tall: number;
  coat: THREE.Color;
  sash: THREE.Color;
  skin: THREE.Color;
  hair: THREE.Color;
  legs: THREE.Color;
  feet: THREE.Color;
  /** 0, 1 or 2: three heads of wind-knotted hair */
  hairdo: number;
  /** a child: smaller, and no tools */
  child: boolean;
}
const pick = <T>(l: readonly T[], n: number) => l[Math.floor(dice(n) * l.length) % l.length];
/** A number that is always the same for the same id, so a person looks the same indoors and out. */
export const seedOf = (id: string) => {
  // Hashed twice (FNV, then mixed), so ids that differ in one letter give people who differ in everything.
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) % 99991;
};
/** How somebody with this id looks. */
export const lookFor = (id: string, calling: Calling, child = false) => lookOf(calling, seedOf(id), child);
const LOOKS = new Map<number, Look>();
/** How somebody looks: the same calling and number give the same person (kept, so riders cost nothing each picture). */
export const lookOf = (calling: Calling, seed: number, child = false): Look => {
  const key = seed * 16 + CALLINGS.indexOf(calling) * 2 + (child ? 1 : 0);
  const had = LOOKS.get(key);
  if (had) return had;
  const l = makeLook(calling, seed, child);
  LOOKS.set(key, l);
  return l;
};
const makeLook = (calling: Calling, seed: number, child: boolean): Look => {
  const skin = pick(SKINS, seed + 1.3);
  const bare = dice(seed + 8.1) < 0.45;
  return {
    calling,
    seed,
    child,
    tall: (child ? 0.62 : 1) * BUILD[calling].tall * (0.93 + 0.12 * dice(seed + 2.2)),
    coat: new THREE.Color(pick(COATS[calling], seed + 3.7)),
    sash: new THREE.Color(pick(SASHES, seed + 4.1)),
    skin: new THREE.Color(skin),
    hair: new THREE.Color(pick(HAIRS, seed + 5.3)),
    legs: new THREE.Color(pick(LEGS[calling], seed + 6.6)),
    feet: new THREE.Color(bare ? skin : pick(SOFT, seed + 7.9)),
    hairdo: Math.floor(dice(seed + 9.4) * 3),
  };
};

// ── the parts ────────────────────────────────────────────────────────
type G = THREE.BufferGeometry;
/** From joint to joint, round at both ends, so a bent arm has no gap. Goes from 0 to 1 along y. */
const limb = (n: number) => {
  const g = new THREE.CapsuleGeometry(1, 1, 2, n);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const over = Math.max(0, Math.abs(y) - 0.5) * Math.sign(y);
    p.setY(i, y - over + 0.5 + over * 0.17);
  }
  return painted(g);
};
/** The torso of a calling: from the hip (0) to the neck (1), drawn round its own middle; x is across, z forward. */
const torso = (c: Calling, n: number) => {
  const { broad, belly } = BUILD[c];
  const g = lathe(
    [[0.001, -0.3], [0.19, -0.3], [0.17 * belly, 0.05], [0.16 * belly, 0.35], [0.185, 0.78], [0.165, 0.98], [0.07, 1.08], [0.055, 1.25]],
    n,
  );
  return g.scale(broad, 1, 0.8 * (c === "kettler" ? 1.15 : 1));
};
/**
 * What a calling wears over the torso, set at the hip and turned with the body. One unit of the part is one unit of the
 * pose (metres), so it is scaled with the person.
 */
const garment = (c: Calling, n: number): G => {
  switch (c) {
    case "carver": // the stiff leather apron, to the knee, and a hood lying on the shoulders
      return one(
        box(0.46, 0.62, 0.035, 0, -0.18, 0.16, "#6e4a2e"),
        box(0.3, 0.3, 0.03, 0, 0.3, 0.155, "#6e4a2e"),
        ball(0, 0.56, -0.07, 0.2, 0.09, 0.15, n, "#8a5a34"),
      );
    case "rigger": // a coil of rope worn across the body like a sash, seen front and back, and a harness strap
      return one(
        painted(new THREE.TorusGeometry(0.2, 0.04, 5, 14).rotateX(Math.PI / 2).scale(1, 1, 0.8).rotateZ(0.75).translate(0, 0.3, 0), "#c9a56a"),
        painted(new THREE.TorusGeometry(0.21, 0.03, 5, 14).rotateX(Math.PI / 2).scale(1, 1, 0.8).rotateZ(0.7).translate(0.01, 0.27, 0), "#b8945a"),
        box(0.06, 0.6, 0.27, -0.09, 0.15, 0, "#3a2a1e"),
      );
    case "wingfolk": // a coat flaring to the calves, and a high scarf
      return one(
        lathe([[0.2, 0.02], [0.27, -0.3], [0.34, -0.62], [0.33, -0.66]], n, "#fff").scale(1, 1, 0.85),
        painted(new THREE.TorusGeometry(0.11, 0.05, 5, n).rotateX(Math.PI / 2).translate(0, 0.42, 0.01), "#e0c070"),
        box(0.06, 0.32, 0.03, 0.08, 0.26, 0.13, "#e0c070"),
      );
    case "kettler": // a bib apron, white with stains, and its strings tied in a big bow behind
      return one(
        box(0.38, 0.62, 0.04, 0, 0.0, 0.2, "#efe7d6"),
        box(0.14, 0.08, 0.042, 0.08, -0.08, 0.205, "#c9a080"),
        ...[-1, 1].map((sd) => ball(sd * 0.07, 0.06, -0.24, 0.07, 0.05, 0.03, 5, "#efe7d6")),
        box(0.03, 0.22, 0.02, 0.03, -0.06, -0.24, "#efe7d6"),
        box(0.03, 0.2, 0.02, -0.04, -0.05, -0.24, "#efe7d6"),
      );
    case "fogfolk": // a bell of a cloak from the shoulders to the ankles, a pale band at its hem and a lighter yoke
      return one(
        lathe([[0.17, 0.46], [0.24, 0.2], [0.3, -0.25], [0.36, -0.72], [0.37, -0.78], [0.3, -0.79]], n, "#fff").scale(1, 1, 0.9),
        painted(new THREE.TorusGeometry(0.36, 0.035, 4, n).rotateX(Math.PI / 2).scale(1, 1, 0.9).translate(0, -0.66, 0), "#ffe9b0"),
        painted(new THREE.TorusGeometry(0.2, 0.04, 4, n).rotateX(Math.PI / 2).scale(1, 1, 0.9).translate(0, 0.36, 0), "#d8e0f0"),
      );
  }
};
/**
 * The garment of someone seated (A31, 28 Dec: from behind, a kettler's apron strings hung down through the back of the
 * bench like two shins bent backwards; aprons, coats and cloaks went through the seat). From the hip up as standing;
 * what hung below the hip lies over the lap (the thighs run forward at about the hip's height) and falls in front of the
 * shins from the knees (0.43 ahead); the kettler's bow is tied higher, its strings short. Nothing goes below the seat
 * (0.08 under the hip) behind the knees: `seatedWearBelow` checks it.
 */
const LAP = 0.1;
const seatedGarment = (c: Calling, n: number): G => {
  switch (c) {
    case "carver": // the leather apron over the lap and down over the knees; its bib and the hood as standing
      return one(
        box(0.46, 0.035, 0.5, 0, LAP, 0.24, "#6e4a2e"),
        box(0.46, 0.2, 0.035, 0, LAP - 0.1, 0.5, "#6e4a2e"),
        box(0.3, 0.3, 0.03, 0, 0.3, 0.155, "#6e4a2e"),
        ball(0, 0.56, -0.07, 0.2, 0.09, 0.15, n, "#8a5a34"),
      );
    case "rigger": // the coil as standing; the strap ends at the belt
      return one(
        painted(new THREE.TorusGeometry(0.2, 0.04, 5, 14).rotateX(Math.PI / 2).scale(1, 1, 0.8).rotateZ(0.75).translate(0, 0.3, 0), "#c9a56a"),
        painted(new THREE.TorusGeometry(0.21, 0.03, 5, 14).rotateX(Math.PI / 2).scale(1, 1, 0.8).rotateZ(0.7).translate(0.01, 0.27, 0), "#b8945a"),
        box(0.06, 0.45, 0.27, -0.09, 0.225, 0, "#3a2a1e"),
      );
    case "wingfolk": // the coat to the hip, its skirts over the lap and falling to the calves in front, the tail on the seat
      return one(
        lathe([[0.2, 0.02], [0.24, -0.04], [0.235, -0.06]], n, "#fff").scale(1, 1, 0.85),
        box(0.44, 0.03, 0.52, 0, LAP, 0.24, "#fff"),
        box(0.44, 0.42, 0.03, 0, LAP - 0.21, 0.52, "#fff"),
        box(0.34, 0.03, 0.14, 0, -0.06, -0.12, "#fff"),
        painted(new THREE.TorusGeometry(0.11, 0.05, 5, n).rotateX(Math.PI / 2).translate(0, 0.42, 0.01), "#e0c070"),
        box(0.06, 0.32, 0.03, 0.08, 0.26, 0.13, "#e0c070"),
      );
    case "kettler": // the bib above the lap, the apron over it and down over the knees, the bow tied high behind
      return one(
        box(0.38, 0.3, 0.04, 0, 0.16, 0.2, "#efe7d6"),
        box(0.38, 0.035, 0.42, 0, LAP, 0.3, "#efe7d6"),
        box(0.38, 0.14, 0.035, 0, LAP - 0.07, 0.5, "#efe7d6"),
        box(0.14, 0.035, 0.08, 0.08, LAP + 0.002, 0.3, "#c9a080"),
        ...[-1, 1].map((sd) => ball(sd * 0.07, 0.16, -0.24, 0.07, 0.05, 0.03, 5, "#efe7d6")),
        box(0.03, 0.12, 0.02, 0.03, 0.08, -0.24, "#efe7d6"),
        box(0.03, 0.1, 0.02, -0.04, 0.09, -0.24, "#efe7d6"),
      );
    case "fogfolk": // the cloak to the hip, over the lap and down in front of the shins to the ankles, a fold on the seat
      return one(
        lathe([[0.17, 0.46], [0.24, 0.2], [0.27, -0.02], [0.26, -0.06]], n, "#fff").scale(1, 1, 0.9),
        box(0.5, 0.035, 0.54, 0, LAP, 0.24, "#fff"),
        box(0.5, 0.5, 0.035, 0, LAP - 0.25, 0.52, "#fff"),
        box(0.5, 0.06, 0.04, 0, LAP - 0.47, 0.54, "#ffe9b0"),
        box(0.44, 0.03, 0.16, 0, -0.06, -0.12, "#fff"),
        painted(new THREE.TorusGeometry(0.2, 0.04, 4, n).rotateX(Math.PI / 2).scale(1, 1, 0.9).translate(0, 0.36, 0), "#d8e0f0"),
      );
  }
};
/** Whoever sits with the hip lower than this (metres of the pose) sits: their seated garment, their cushion under them. */
export const SITS_BELOW = 0.7;
/**
 * What of each calling's seated garment goes below the seat (0.08 under the hip) where it is not in front of the knees
 * (0.35 ahead or more): through the bench. `standing` checks the standing garment instead (the planted fault: as before).
 */
export const seatedWearBelow = (standing = false): { calling: Calling; why: string }[] => {
  const out: { calling: Calling; why: string }[] = [];
  for (const c of CALLINGS) {
    const g = (standing ? garment : seatedGarment)(c, 6);
    const p = g.getAttribute("position");
    let worst = 0;
    for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0.35) worst = Math.min(worst, p.getY(i) + 0.08);
    if (worst < -0.005) out.push({ calling: c, why: `${(-worst).toFixed(2)} below the seat behind the knees` });
  }
  return out;
};
/** Hats, on the head's middle, looking along z. */
const hat = (c: Calling, n: number): G | null => {
  switch (c) {
    case "carver": // a dusty headwrap: a band round the brow, knotted behind, its ends hanging
      return one(
        ring(0.172, 0.04, "#d8c8a8", n).rotateX(-0.12).translate(0, 0.07, -0.005),
        ball(0, 0.06, -0.19, 0.05, 0.045, 0.04, 5, "#d8c8a8"),
        box(0.05, 0.16, 0.02, 0.02, -0.04, -0.2, "#cdbb98"),
        box(0.05, 0.13, 0.02, -0.03, -0.03, -0.2, "#cdbb98"),
      );
    case "rigger": // a soft knit cap whose long end flops over to one side
      return one(
        painted(new THREE.SphereGeometry(1, n, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.19, 0.2, 0.2).rotateX(-0.25).translate(0, 0.04, -0.01)),
        lathe([[0.085, 0], [0.06, 0.1], [0.03, 0.2], [0.012, 0.26]], 6).rotateZ(1.9).translate(0.06, 0.2, -0.04),
        ball(0.31, 0.12, -0.04, 0.035, 0.035, 0.035, 5),
      );
    case "wingfolk": // goggles on the brow, and a feather
      return one(
        ring(0.175, 0.018, "#3a2a1e", n).rotateX(-0.25).translate(0, 0.08, 0),
        ...[-1, 1].map((s) => painted(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 7).rotateX(Math.PI / 2).translate(s * 0.06, 0.12, 0.165), "#a8c8d8")),
        painted(new THREE.ConeGeometry(0.025, 0.32, 4).rotateZ(-0.5).translate(0.12, 0.28, -0.08), "#f0e0b0"),
      );
    case "kettler": // a puffed round cap, a little crooked
      return one(ball(0.02, 0.17, -0.02, 0.21, 0.13, 0.2, n, "#efe7d6"), ring(0.16, 0.03, "#b8323a", n).translate(0, 0.08, 0));
    case "fogfolk": // the hood, deep round the face
      return painted(new THREE.SphereGeometry(1, n, 7, 0, Math.PI * 2, 0, Math.PI * 0.7).scale(0.23, 0.25, 0.24).rotateX(-0.75).translate(0, 0.03, -0.03), "#fff");
  }
};
/** Wind-knotted hair: tufts that stand out, a tail, or a knot on top. */
const HAIRDOS = (n: number): G[] => {
  const cap = (more: G[]) =>
    one(
      painted(new THREE.SphereGeometry(1, n, 6, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(0.182, 0.2, 0.19).rotateX(-0.5).translate(0, 0.02, -0.012)),
      ...more,
    );
  return [
    cap([0, 1, 2, 3, 4].map((i) => ball(sin(i * 1.3) * 0.12, 0.16 + 0.03 * (i % 2), -0.06 + cos(i * 1.3) * 0.08, 0.06, 0.04, 0.06, 5))),
    cap([ball(0, -0.04, -0.17, 0.06, 0.06, 0.06, 5), ball(0.03, -0.16, -0.24, 0.045, 0.1, 0.045, 5)]),
    cap([ball(0, 0.21, -0.06, 0.08, 0.075, 0.08, 6), ball(0.04, 0.27, -0.09, 0.04, 0.05, 0.04, 5)]),
  ];
};
/** The lifeline: a braided belt-rope, its hook, and the loop of spare length at the hip. */
const lifeline = (n: number) =>
  one(
    painted(new THREE.TorusGeometry(0.175, 0.026, 4, n).rotateX(Math.PI / 2).scale(1, 1, 0.82), "#d8b878"),
    painted(new THREE.TorusGeometry(0.07, 0.018, 4, 8).scale(0.8, 1.3, 1).translate(0.19, -0.1, 0), "#d8b878"),
    painted(new THREE.TorusGeometry(0.035, 0.012, 4, 7, Math.PI * 1.3).rotateY(Math.PI / 2).translate(0.2, -0.2, 0.02), "#5a5a62"),
  );
/** Loads, at the hands' middle (both hands) or the right hand; z ahead. */
const LOAD_PARTS = (n: number): Record<Load, G> => ({
  // An egg in both hands, held out in front: big, warm, glowing a little (the glow is its colour).
  egg: one(ball(0, 0.06, 0.06, 0.1, 0.13, 0.1, n, "#ffb060"), ring(0.11, 0.025, "#efe7d6", n).translate(0, -0.02, 0.06)),
  rope: painted(new THREE.TorusGeometry(0.14, 0.04, 5, 10).translate(0, -0.05, 0.08), "#c9a56a"),
  mallet: one(rod([0, -0.05, 0], [0, 0.4, 0.05], 0.018, "#6b4a2e"), box(0.08, 0.08, 0.18, 0, 0.42, 0.06, "#8a8070")),
  plumb: one(rod([0, 0, 0], [0, -0.55, 0], 0.005, "#e8e0d0"), painted(new THREE.ConeGeometry(0.035, 0.08, 6).rotateX(Math.PI).translate(0, -0.6, 0), "#b08040")),
  ladle: one(rod([0, -0.05, 0], [0, 0.32, 0.12], 0.014, "#8a6a40"), ball(0, 0.34, 0.15, 0.06, 0.03, 0.06, 6, "#b87333")),
  pot: one(lathe([[0.001, -0.12], [0.15, -0.12], [0.17, 0], [0.15, 0.08], [0.12, 0.09]], n, "#b87333").translate(0, 0, 0.1), ring(0.13, 0.012, "#5a3a22", n).translate(0, 0.14, 0.1)),
  lantern: one(rod([0, -0.3, 0], [0, 0.9, 0.1], 0.016, "#6b4a2e"), rod([0, 0.9, 0.1], [0, 0.9, 0.3], 0.012, "#6b4a2e"), box(0.1, 0.14, 0.1, 0, 0.78, 0.3, "#ffd38a")),
  // On the head: its base at the part's origin, which is put on the crown of the head (`ON_HEAD`).
  basket: one(lathe([[0.12, 0], [0.2, 0.06], [0.22, 0.2], [0.21, 0.22]], n, "#c9a56a"), ball(0, 0.2, 0, 0.12, 0.06, 0.12, 6, "#e0a020")),
  bundle: one(box(0.34, 0.46, 0.22, 0, 0.12, -0.3, "#8a6a4a"), rod([-0.12, 0.4, -0.2], [-0.1, 0.1, 0.12], 0.012, "#c9a56a"), rod([0.12, 0.4, -0.2], [0.1, 0.1, 0.12], 0.012, "#c9a56a")),
  barrel: one(lathe([[0.17, -0.25], [0.21, 0], [0.17, 0.25]], n, "#8a5d38"), ring(0.2, 0.015, "#3a3430", n), ring(0.18, 0.015, "#3a3430", n).translate(0, 0.17, 0), ring(0.18, 0.015, "#3a3430", n).translate(0, -0.17, 0)).rotateZ(Math.PI / 2).translate(0, 0, 0.2),
  fish: painted(new THREE.SphereGeometry(1, 6, 4).scale(0.04, 0.06, 0.2).translate(0, -0.06, 0.06), "#9ab0c0"),
  flag: one(rod([0, -0.2, 0], [0, 0.85, 0], 0.012, "#6b4a2e"), box(0.02, 0.22, 0.32, 0, 0.72, 0.17, "#f0d020")),
  sticks: one(rod([0, -0.02, 0], [0, 0.18, 0.2], 0.012, "#efe3c8"), ball(0, 0.18, 0.21, 0.03, 0.03, 0.03, 5, "#b8323a")),
  paddle: one(rod([0, -0.1, 0], [0, 0.4, 0.1], 0.016, "#6b4a2e"), box(0.04, 0.22, 0.16, 0, 0.5, 0.12, "#a07548")),
  needle: one(rod([0, 0, 0], [0, 0.05, 0.08], 0.006, "#d0d0d0"), rod([0, 0.05, 0.08], [0.1, -0.3, 0.1], 0.004, "#e0c070")),
  net: one(rod([0, -0.1, 0], [0, 0.9, 0.2], 0.014, "#6b4a2e"), painted(new THREE.SphereGeometry(1, 7, 5, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5).scale(0.2, 0.25, 0.2).translate(0, 0.95, 0.3), "#f0ead8")),
  pail: one(lathe([[0.001, -0.14], [0.1, -0.14], [0.13, 0.05], [0.12, 0.06]], n, "#7a6a5a").translate(0, -0.18, 0), rod([-0.12, 0.05, 0], [0, 0.0, 0], 0.006, "#3a3430"), rod([0.12, 0.05, 0], [0, 0.0, 0], 0.006, "#3a3430")),
  book: one(box(0.22, 0.03, 0.16, 0, 0.02, 0.09, "#7b3f56"), box(0.2, 0.035, 0.14, 0, 0.035, 0.09, "#f6f0e0")),
  tray: one(box(0.42, 0.03, 0.28, 0, 0.02, 0.12, "#8a5d38"), ...[-0.1, 0.03, 0.14].map((x, i) => ball(x, 0.07, 0.12 + (i % 2) * 0.05, 0.05, 0.035, 0.05, 5, "#e0a050"))),
  // Across the shoulders (placed at the neck): a pole with a pail or a basket hanging at each end.
  yoke: one(rod([-0.75, 0, 0], [0.75, 0, 0], 0.025, "#8a6a40"), ...[-1, 1].flatMap((s) => [rod([s * 0.7, 0, 0], [s * 0.7, -0.55, 0], 0.008, "#c9a56a"), lathe([[0.001, -0.85], [0.14, -0.85], [0.17, -0.58], [0.16, -0.56]], n, "#9a7a5a").translate(s * 0.7, 0, 0)])),
  letter: one(box(0.05, 0.22, 0.03, 0, 0.02, 0.04, "#efe3c8"), box(0.03, 0.05, 0.02, 0, 0.1, 0.06, "#b8323a")),
  // A long bone over the shoulder, held at its lower end.
  splint: one(rod([0, -0.1, 0.05], [0, 0.5, -0.55], 0.05, "#efe3c8"), ball(0, 0.52, -0.57, 0.08, 0.08, 0.08, 5, "#efe3c8")),
  saw: one(rod([0, -0.05, 0], [0, 0.12, 0.08], 0.018, "#6b4a2e"), box(0.02, 0.1, 0.42, 0, 0.14, 0.3, "#b8b0a4")),
  brush: one(rod([0, -0.1, 0], [0, 0.5, 0.25], 0.016, "#6b4a2e"), box(0.16, 0.06, 0.1, 0, 0.53, 0.27, "#c9a56a")),
  broom: one(rod([0, -0.4, 0], [0, 0.8, 0.05], 0.016, "#6b4a2e"), lathe([[0.02, -0.38], [0.11, -0.7], [0.001, -0.72]], 6, "#e0c070")),
  // Eggshells in the air over the hands: three of them, the drawing moves them with the hands.
  balls: one(...[[-0.12, 0.35], [0.0, 0.62], [0.12, 0.45]].map(([x, y]) => ball(x, y, 0.05, 0.045, 0.055, 0.045, 5, "#f6f0e0"))),
  jar: one(lathe([[0.001, -0.12], [0.1, -0.1], [0.12, 0.05], [0.07, 0.12], [0.07, 0.15]], n, "#7a6a5a").translate(0, 0, 0.1), ball(0, 0.16, 0.1, 0.07, 0.03, 0.07, 6, "#3a3430")),
  // A hide cushion for the stands, carried by a corner in one hand; sat on, it lies under the hip (Folk.add).
  cushion: one(box(0.36, 0.07, 0.32, 0, 0.0, 0.17, "#c9763a"), box(0.3, 0.075, 0.26, 0, 0.004, 0.17, "#e0b070")),
});
/** Where the crown of the head is over its middle (the head is a ball 0.185 high). */
export const HEAD_TOP = 0.185;
/**
 * The top of each calling's head as drawn, cap, hood, wrap or knot of hair and all (the highest point of those solids
 * over the middle of the crown, within a hand of it): a basket's base sits there (review 10, 11). Measured from the very
 * geometry Folk draws.
 */
/** The top of each of the three heads of hair (a knot stands highest); a hood covers all hair. */
const HAIR_TOP: number[] = [];
export const CROWN_AT: Record<Calling, number> = (() => {
  const top = (g: G | null) => {
    if (!g) return 0;
    const p = g.getAttribute("position");
    let y = 0;
    for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) < 0.08) y = Math.max(y, p.getY(i));
    return y;
  };
  HAIR_TOP.push(...HAIRDOS(6).map(top));
  return Object.fromEntries(CALLINGS.map((c) => [c, Math.max(HEAD_TOP, top(hat(c, 6)))])) as Record<Calling, number>;
})();
/** Where a basket's base sits on this person's head. */
export const headTop = (who: Look) => Math.max(CROWN_AT[who.calling], who.calling === "fogfolk" ? 0 : HAIR_TOP[who.hairdo] ?? 0);
export const ON_HEAD = 0.2;
/**
 * How far each load rests from what holds it, in metres of the pose: a basket's base from the crown of the head (the
 * hair's cap is 0.2), what is held from the hand (the nearest point of the load's solid to the hand, at the part's origin),
 * a bundle from the back. Above 0.05 it floats (review 10); `onHead` may be changed to plant a fault.
 */
export const loadGaps = (raise = 0): { load: Load; gap: number }[] => {
  const parts = LOAD_PARTS(6);
  const out: { load: Load; gap: number }[] = [];
  for (const load of LOADS) {
    const g = parts[load];
    g.computeBoundingBox();
    const b = g.boundingBox!;
    let gap: number;
    // The basket on each calling's head: where Folk puts its base (CROWN_AT, `raise` a planted fault) over that head's
    // top as drawn; the worst of the five.
    if (load === "basket") gap = Math.max(...CALLINGS.map((c) => Math.abs(CROWN_AT[c] + raise + b.min.y - CROWN_AT[c])));
    // On the back, across the shoulders, and the juggler's shells (in the air on purpose): not held at one point.
    else if (load === "bundle" || load === "yoke" || load === "balls") continue;
    else {
      // the nearest point of the box to the hand
      const d = (lo: number, hi: number) => (lo > 0 ? lo : hi < 0 ? -hi : 0);
      gap = Math.hypot(d(b.min.x, b.max.x), d(b.min.y, b.max.y), d(b.min.z, b.max.z));
    }
    out.push({ load, gap });
  }
  return out;
};
const BLOT = () => painted(new THREE.CircleGeometry(0.3, 10).rotateX(-Math.PI / 2).translate(0, 0.02, 0), "#000");

/** One of them in one picture. */
export interface Doing {
  /** where the feet are, in the canyon's units */
  at: [number, number, number];
  /** round from +z */
  face: number;
  pose: Pose;
  /** seconds into it: eyes and mouth */
  t: number;
  load?: Load | null;
  /** the load hangs from the right hand only */
  one?: boolean;
  talks?: boolean;
  /** off the ground: no spot of shade */
  up?: boolean;
  /** turned head, to the left */
  turn?: number;
}
/** Metres to canyon units: a grown-up of 1.7 m stands 0.85. */
export const UNIT = 0.5;

type V = [number, number, number];
const by = (a: readonly number[], k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const unitV = (a: V): V => by(a, 1 / (Math.hypot(...a) || 1));
const crossV = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const square = (d: V, like: V): [V, V] => {
  const f = unitV(d);
  const z = unitV(crossV(like, f));
  return [crossV(f, z), z];
};
const WHITE = new THREE.Color("#fff");
const GLOVE = new THREE.Color("#5a3a26");

/**
 * Up to `most` people near the eye, drawn with one call per kind of part. Each picture they are all put down anew:
 * `begin()`, `add()` for each, `end()`.
 */
export class Folk {
  readonly group = new THREE.Group();
  private parts: Record<string, THREE.InstancedMesh> = {};
  many = 0;
  /** for checks: who was drawn, where their feet are */
  feet: number[] = [];
  constructor(readonly most: number, plain: THREE.Material, fine = true, glow?: THREE.Material) {
    const n = fine ? 9 : 6;
    const shade = new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.25, depthWrite: false });
    const add = (name: string, g: G, many: number, m: THREE.Material = plain) => {
      const it = new THREE.InstancedMesh(g, m, many);
      it.frustumCulled = false;
      it.count = 0;
      it.setColorAt(0, WHITE);
      this.parts[name] = it;
      this.group.add(it);
    };
    for (const c of CALLINGS) {
      add(`torso-${c}`, torso(c, n), most);
      add(`wear-${c}`, garment(c, n), most);
      add(`sat-${c}`, seatedGarment(c, n), most);
      const h = hat(c, n);
      if (h) add(`hat-${c}`, h, most);
    }
    add("limb", limb(fine ? 6 : 4), most * 8);
    add("hand", ball(0, 0, 0, 1, 1, 1, 5), most * 2);
    add("foot", painted(new THREE.BoxGeometry(0.09, 0.06, 0.24).translate(0, 0.0, 0.05)), most * 2);
    add("head", one(ball(0, 0, 0, 0.16, 0.185, 0.165, n), ball(0, -0.02, 0.165, 0.022, 0.032, 0.028, 5), ...[-1, 1].map((s) => ball(s * 0.16, -0.005, 0, 0.022, 0.04, 0.03, 4))), most);
    add("eyes", one(...[-1, 1].flatMap((s) => [ball(s * 0.062, 0, 0.136, 0.034, 0.032, 0.028, 6, "#ffffff"), ball(s * 0.06, -0.002, 0.158, 0.018, 0.021, 0.013, 5, "#22252f")])), most);
    add("mouth", painted(new THREE.TorusGeometry(0.048, 0.011, 3, 6, Math.PI * 0.8).rotateZ(Math.PI * 1.1).scale(1, 0.62, 1), "#7a3030"), most);
    HAIRDOS(n).forEach((g, i) => add(`hair-${i}`, g, most));
    add("lifeline", lifeline(n), most);
    add("sash", painted(new THREE.TorusGeometry(0.17, 0.04, 4, n).rotateX(Math.PI / 2).scale(1, 1, 0.82)), most);
    for (const [k, g] of Object.entries(LOAD_PARTS(n))) add(`load-${k}`, g, most);
    add("blot", BLOT(), most, shade);
    // The flame of a lantern, in the glow stuff: it lights up after dusk.
    if (glow) add("flame", box(0.1, 0.14, 0.1, 0, 0.78, 0.3, "#ffc060"), most, glow);
  }
  begin() {
    this.many = 0;
    this.feet.length = 0;
    for (const m of Object.values(this.parts)) m.count = 0;
  }
  private set(name: string, x: readonly number[], y: readonly number[], z: readonly number[], at: readonly number[], col: THREE.Color) {
    const m = this.parts[name];
    if (!m) return;
    const i = m.count++;
    const a = m.instanceMatrix.array as Float32Array;
    const o = i * 16;
    a[o] = x[0]; a[o + 1] = x[1]; a[o + 2] = x[2]; a[o + 3] = 0;
    a[o + 4] = y[0]; a[o + 5] = y[1]; a[o + 6] = y[2]; a[o + 7] = 0;
    a[o + 8] = z[0]; a[o + 9] = z[1]; a[o + 10] = z[2]; a[o + 11] = 0;
    a[o + 12] = at[0]; a[o + 13] = at[1]; a[o + 14] = at[2]; a[o + 15] = 1;
    col.toArray(m.instanceColor!.array as Float32Array, i * 3);
  }
  add(who: Look, how: Doing) {
    if (this.many >= this.most) return;
    this.many++;
    this.feet.push(...how.at);
    const k = who.tall * UNIT;
    const { pose } = how;
    const b = BUILD[who.calling];
    const [s, c] = [sin(how.face), cos(how.face)];
    const to = ([f, r, u]: readonly number[]): V => [how.at[0] + (f * s - r * c) * k, how.at[1] + u * k, how.at[2] + (f * c + r * s) * k];
    const ahead: V = [s, 0, c];
    const left: V = [c, 0, -s];
    const bar = (a: V, e: V, r: number, col: THREE.Color, name = "limb") => {
      const d: V = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
      const [x, z] = square(d, left);
      const w = name === "limb" ? r * k : k;
      this.set(name, by(x, w), d, by(z, w), a, col);
    };
    const [hip, chest, head] = [to(pose.hip), to(pose.chest), to(pose.head)];
    bar(hip, chest, 1, who.coat, `torso-${who.calling}`);
    // The garment hangs from the hip, upright, turned with the body.
    const flat: [V, V, V] = [by(left, -k), [0, k, 0], by(ahead, k)];
    // Aprons and rope keep their own colour; coat and cloak take the person's.
    this.set(`${pose.hip[2] < SITS_BELOW ? "sat" : "wear"}-${who.calling}`, ...flat, hip, who.calling === "wingfolk" || who.calling === "fogfolk" ? who.coat : WHITE);
    for (const i of [0, 1] as const) {
      const { arm, leg } = limbs(pose, i);
      const [a, e, h] = arm.map(to);
      const glove = who.calling === "wingfolk" && i === 0;
      bar(a, e, 0.06 * b.limb, who.coat);
      bar(e, h, (glove ? 0.075 : 0.048) * b.limb, glove ? GLOVE : who.coat);
      const hand = 0.055 * k;
      this.set("hand", [hand, 0, 0], [0, hand, 0], [0, 0, hand], h, who.skin);
      const [p, q, an, toe] = leg.map(to);
      bar(p, q, 0.082 * b.limb, who.legs);
      bar(q, an, 0.06 * b.limb, who.legs);
      const f = unitV([toe[0] - an[0], toe[1] - an[1] + 0.04 * k, toe[2] - an[2]]);
      const [side, up] = square(f, left);
      this.set("foot", by(side, k), by(up, -k), by(f, k), an, who.feet);
    }
    const turn = how.face + (how.turn ?? 0);
    const nod = Math.min(0.5, Math.max(-0.3, (pose.head[0] - pose.chest[0]) * 2));
    const [hs, hc] = [sin(turn), cos(turn)];
    const z: V = [hs * cos(nod), -sin(nod), hc * cos(nod)];
    const x: V = [hc, 0, -hs];
    const y = crossV(z, x);
    const [X, Y, Z] = [by(x, k), by(y, k), by(z, k)];
    this.set("head", X, Y, Z, head, who.skin);
    // A hood or a cap hides most of the hair; the fogfolk's hood all of it.
    if (who.calling !== "fogfolk") this.set(`hair-${who.hairdo}`, X, Y, Z, head, who.hair);
    const cap = this.parts[`hat-${who.calling}`];
    if (cap && (who.calling !== "carver" || dice(who.seed + 0.7) < 0.75)) this.set(`hat-${who.calling}`, X, Y, Z, head, who.calling === "fogfolk" ? who.coat : who.calling === "rigger" ? who.sash : WHITE);
    const wink = (how.t * 0.31 + dice(who.seed)) % 1 > 0.965 ? 0.12 : 1;
    const on = (u: number, out: number): V => [head[0] + y[0] * u * k + z[0] * out * k, head[1] + y[1] * u * k + z[1] * out * k, head[2] + y[2] * u * k + z[2] * out * k];
    this.set("eyes", X, by(Y, wink), Z, on(0.022, 0), WHITE);
    this.set("mouth", X, by(Y, how.talks ? 0.6 + Math.abs(sin(how.t * 9)) * 1.4 : 1), Z, on(-0.055, 0.15), WHITE);
    // Belt and sash at the waist, turned with the hips.
    const waist: V = [hip[0] + (chest[0] - hip[0]) * 0.1, hip[1] + (chest[1] - hip[1]) * 0.1, hip[2] + (chest[2] - hip[2]) * 0.1];
    const wide: [V, V, V] = [by(left, -k * b.broad), [0, k, 0], by(ahead, k * (who.calling === "kettler" ? b.belly : 1))];
    this.set("lifeline", ...wide, waist, WHITE);
    const sashAt: V = [waist[0], waist[1] + 0.12 * k, waist[2]];
    if (who.calling !== "fogfolk" && who.calling !== "wingfolk") this.set("sash", ...wide, sashAt, who.sash);
    if (how.load && !who.child) {
      const [l, r] = pose.hands.map(to);
      const at: V = how.one ? r : [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, (l[2] + r[2]) / 2];
      // A bundle rides on the back, a basket on the head; the rest is in the hands.
      // A cushion sat on lies flat under the seat of the trousers (0.08 under the hip joint), its middle under the hip.
      const sat = how.load === "cushion" && pose.hip[2] < SITS_BELOW;
      const place: V = how.load === "bundle" ? to([0, 0, 1.05]) : how.load === "basket" ? to([pose.head[0], 0, pose.head[2] + headTop(who)]) : how.load === "yoke" ? to([pose.chest[0] - 0.04, 0, pose.chest[2] + 0.02]) : sat ? to([pose.hip[0] - 0.17, 0, pose.hip[2] - 0.115]) : at;
      this.set(`load-${how.load}`, ...flat, place, WHITE);
      if (how.load === "lantern") this.set("flame", ...flat, place, WHITE);
    }
    if (!how.up) this.set("blot", ...flat, how.at, WHITE);
  }
  end() {
    for (const m of Object.values(this.parts)) {
      m.visible = m.count > 0;
      if (!m.visible) continue;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.needsUpdate = true;
      m.boundingSphere = null;
    }
  }
  dispose() {
    for (const m of Object.values(this.parts)) {
      m.geometry.dispose();
      m.dispose();
    }
    this.group.removeFromParent();
  }
}

/** Far off, the calling's gait in brief: how much the body bobs, rolls and the legs swing (gait.ts in full). */
const FAR_GAIT: Record<Calling, { bob: number; roll: number; swing: number }> = {
  carver: { bob: 1.4, roll: 0.05, swing: 0.85 },
  rigger: { bob: 1.1, roll: 0.02, swing: 1.25 },
  wingfolk: { bob: 0.7, roll: 0.01, swing: 1 },
  kettler: { bob: 1, roll: 0.13, swing: 0.75 },
  fogfolk: { bob: 0.3, roll: 0, swing: 0 },
};
/** Where the head sits on each calling's far body (up, and forward), in the body's units. */
const HEAD_AT: Record<Calling, number> = { carver: 1.6, rigger: 1.62, wingfolk: 1.64, kettler: 1.6, fogfolk: 1.63 };
const HEAD_Z: Record<Calling, number> = { carver: 0.02, rigger: 0, wingfolk: 0, kettler: 0, fogfolk: 0.01 };
/** The colour of a load seen from afar. */
const LOAD_TINT: Partial<Record<Load, THREE.Color>> & { pot: THREE.Color; yoke: THREE.Color } = {
  pot: new THREE.Color("#b87333"), yoke: new THREE.Color("#9a7a5a"), basket: new THREE.Color("#c9a56a"), bundle: new THREE.Color("#8a6a4a"),
  barrel: new THREE.Color("#8a5d38"), tray: new THREE.Color("#e0a050"), egg: new THREE.Color("#ffb060"), rope: new THREE.Color("#c9a56a"),
  pail: new THREE.Color("#7a6a5a"), jar: new THREE.Color("#7a6a5a"), lantern: new THREE.Color("#ffd38a"), net: new THREE.Color("#efe7d6"),
  flag: new THREE.Color("#f0d020"), broom: new THREE.Color("#e0c070"), splint: new THREE.Color("#efe3c8"), saw: new THREE.Color("#b8b0a4"),
  brush: new THREE.Color("#c9a56a"), paddle: new THREE.Color("#a07548"), cushion: new THREE.Color("#c9763a"),
};
/**
 * Far off, what is carried and the arms that hold it (FINISH 8b, overall lead 14:21: "a box that floats before the coat,
 * no arms are seen"). In the body's frame, in metres of a grown-up: x to the side, u up, f ahead. `pack` is the load's
 * box (0.34 x 0.3 x 0.3 times `size`), `pole` a pole held up before the body or a yoke across the shoulders, `hands`
 * where each hand grips (an arm runs to it from the shoulder). A bundle rides on the back on straps, no hands.
 */
export type FarHoldKind = "front" | "barrel" | "basket" | "pole" | "yoke";
export interface FarHold { kind: FarHoldKind; pack?: { f: number; u: number; size: number }; pole?: "up" | "across"; hands: [number, number, number][] }
export const FAR_HOLDS: Record<FarHoldKind, FarHold> = {
  front: { kind: "front", pack: { f: 0.3, u: 1.0, size: 1 }, hands: [[-0.17, 1.0, 0.3], [0.17, 1.0, 0.3]] },
  barrel: { kind: "barrel", pack: { f: 0.42, u: 0.95, size: 1.3 }, hands: [[-0.221, 0.95, 0.42], [0.221, 0.95, 0.42]] },
  basket: { kind: "basket", pack: { f: 0, u: 1.95, size: 1 }, hands: [[0.17, 1.95, 0]] },
  pole: { kind: "pole", pole: "up", hands: [[0.03, 1.2, 0.25]] },
  yoke: { kind: "yoke", pole: "across", hands: [[-0.35, 1.45 + 0.03, 0], [0.35, 1.45 + 0.03, 0]] },
};
/** The far figure's pole: up before the body (0.8 to 2.2) or across the shoulders (1.5 long); radius 0.03. */
export const FAR_POLE = { up: { f: 0.25, from: 0.8, to: 2.2 }, across: { u: 1.45, half: 0.75 }, r: 0.03 };
const FAR_SHOULDER = { x: 0.2, u: 1.36 };
/** How a load is held far off; null: too small to draw (a letter, a needle) or on the back (a bundle). */
export const farHoldOf = (load: Load | null): FarHold | null => {
  if (!load || load === "letter" || load === "needle" || load === "fish" || load === "sticks" || load === "mallet" || load === "bundle") return null;
  if (load === "yoke") return FAR_HOLDS.yoke;
  if (load === "lantern" || load === "net" || load === "flag" || load === "broom") return FAR_HOLDS.pole;
  return load === "basket" ? FAR_HOLDS.basket : load === "barrel" ? FAR_HOLDS.barrel : FAR_HOLDS.front;
};
/** The arms of a hold, from the shoulders to the hands, as one solid in the body's frame (z ahead). */
const farArms = (h: FarHold) => one(...h.hands.map(([x, u, f]) => rod([(x < 0 ? -1 : 1) * FAR_SHOULDER.x, FAR_SHOULDER.u, 0], [x, u, f], 0.045, "#fff", 4)));
/**
 * Every far load held where hands are: each hand within `tol` of the load's box or pole, and every load drawn in front
 * or on a pole held by at least one hand. Answers with what floats.
 */
export const farHoldGaps = (holds: Record<FarHoldKind, FarHold> = FAR_HOLDS, tol = 0.03): { kind: string; why: string }[] => {
  const out: { kind: string; why: string }[] = [];
  for (const h of Object.values(holds)) {
    if (!h.hands.length) out.push({ kind: h.kind, why: "carried with no hand on it" });
    for (const [x, u, f] of h.hands) {
      let gap: number;
      if (h.pack) {
        const [hx, hu, hf] = [0.17 * h.pack.size, 0.15 * h.pack.size, 0.15 * h.pack.size];
        const d = (v: number, half: number) => Math.max(0, Math.abs(v) - half);
        gap = Math.hypot(d(x, hx), d(u - h.pack.u, hu), d(f - h.pack.f, hf));
      } else if (h.pole === "up") {
        const along = Math.max(0, FAR_POLE.up.from - u, u - FAR_POLE.up.to);
        gap = Math.hypot(Math.max(0, Math.hypot(x, f - FAR_POLE.up.f) - FAR_POLE.r), along);
      } else {
        const along = Math.max(0, Math.abs(x) - FAR_POLE.across.half);
        gap = Math.hypot(Math.max(0, Math.hypot(u - FAR_POLE.across.u, f) - FAR_POLE.r), along);
      }
      if (gap > tol) out.push({ kind: h.kind, why: `a hand ${gap.toFixed(2)} from what it holds` });
    }
  }
  return out;
};
/** Columns of a matrix (x, y and z axes) and its place, into an instanced mesh. */
const put = (m: THREE.InstancedMesh, i: number, ax: number, ay: number, az: number, bx: number, by_: number, bz: number, cx: number, cy: number, cz: number, x: number, y: number, z: number) => {
  const e = m.instanceMatrix.array as Float32Array;
  const o = i * 16;
  e[o] = ax; e[o + 1] = ay; e[o + 2] = az; e[o + 3] = 0;
  e[o + 4] = bx; e[o + 5] = by_; e[o + 6] = bz; e[o + 7] = 0;
  e[o + 8] = cx; e[o + 9] = cy; e[o + 10] = cz; e[o + 11] = 0;
  e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
};
/**
 * The crowd far off: one small solid per calling, its outline that of the calling (apron, cone of a cap, flaring coat,
 * round belly, bell cloak) and two legs that swing. Drawn as two instanced meshes per calling, body and legs.
 */
export class Far {
  readonly group = new THREE.Group();
  private body: Record<Calling, THREE.InstancedMesh>;
  private legs: THREE.InstancedMesh[];
  /** fixed slots: one per person of the crowd, by calling and in all; after them a tail filled anew each picture */
  private fixed: Record<Calling, number>;
  private dyn: Record<Calling, number>;
  private dynLegs = 0;
  constructor(readonly perCalling: Record<Calling, number>, readonly total: number, readonly extra: number, plain: THREE.Material, glow?: THREE.Material) {
    // The body of each calling as one solid, coloured by the coat: what one knows them by from afar and from behind.
    // The head is drawn apart, in the skin's colour with a face; hats and hoods are the calling's.
    const outline: Record<Calling, G> = {
      // broad as a door, the stiff apron, a short hood lying on the shoulders, the headwrap's knot and tails behind
      carver: one(box(0.56, 0.52, 0.32, 0, 1.15, 0), box(0.5, 0.5, 0.05, 0, 0.78, 0.17, "#6e4a2e"), ball(0, 1.42, -0.1, 0.22, 0.1, 0.16, 5, "#8a5a34"), ring(0.172, 0.04, "#d8c8a8", 5).translate(0, 1.69, 0), box(0.06, 0.2, 0.03, 0.02, 1.58, -0.19, "#cdbb98")),
      // thin and long, the rope coil slung across the back, the knit cap's end flopping to one side
      rigger: one(box(0.3, 0.58, 0.22, 0, 1.16, 0), painted(new THREE.TorusGeometry(0.2, 0.05, 4, 8).rotateZ(0.7).translate(0, 1.2, -0.13), "#c9a56a"), ball(0, 1.72, -0.01, 0.16, 0.12, 0.16, 5, "#3a5a9a"), painted(new THREE.ConeGeometry(0.06, 0.32, 4).rotateZ(1.9).translate(0.18, 1.84, -0.02), "#3a5a9a")),
      // the coat flaring to the calves, a split tail behind, the high scarf, the feather up from the goggles
      wingfolk: one(box(0.36, 0.55, 0.24, 0, 1.18, 0), lathe([[0.2, 0.92], [0.36, 0.5], [0.35, 0.46]], 6), box(0.04, 0.4, 0.05, 0, 0.66, -0.3, "#2e2420"), ball(0.02, 1.47, 0.02, 0.15, 0.07, 0.15, 5, "#e0c070"), painted(new THREE.ConeGeometry(0.03, 0.34, 4).rotateZ(-0.5).translate(0.12, 1.92, -0.06), "#f0e0b0")),
      // round as a pot, the bib apron and its bow behind, the puffed cap
      kettler: one(ball(0, 1.1, 0.03, 0.32, 0.36, 0.31, 6), box(0.36, 0.5, 0.04, 0, 1.0, 0.32, "#efe7d6"), ball(0, 1.12, -0.31, 0.1, 0.06, 0.04, 5, "#efe7d6"), ball(0, 1.8, 0, 0.21, 0.13, 0.2, 5, "#efe7d6")),
      // a bell from the shoulders to the ground, and the deep hood
      fogfolk: one(lathe([[0.14, 1.5], [0.22, 1.25], [0.3, 0.6], [0.37, 0.12], [0.001, 0.12]], 7), painted(new THREE.SphereGeometry(1, 6, 5, 0, Math.PI * 2, 0, Math.PI * 0.72).scale(0.23, 0.25, 0.24).rotateX(-0.75).translate(0, 1.65, -0.04))),
    };
    const mesh = (g: G, n: number) => {
      const m = new THREE.InstancedMesh(g, plain, n);
      m.frustumCulled = false;
      m.setColorAt(0, WHITE);
      (m.instanceMatrix.array as Float32Array).fill(0);
      this.group.add(m);
      return m;
    };
    this.fixed = { ...perCalling };
    this.dyn = { carver: 0, rigger: 0, wingfolk: 0, kettler: 0, fogfolk: 0 };
    this.body = Object.fromEntries(CALLINGS.map((c) => [c, mesh(outline[c], perCalling[c] + extra)])) as Record<Calling, THREE.InstancedMesh>;
    // A leg hangs from the hip (0.9 up) down to the ground, so it swings round the hip.
    this.legs = [-1, 1].map((s) => mesh(box(0.12, 0.9, 0.13, s * 0.09, -0.45, 0), total + extra));
    // Heads in the skin's colour, with eyes and a nose: faces even in a crowd.
    this.heads = mesh(one(ball(0, 0, 0, 0.16, 0.18, 0.165, 6), ...[-1, 1].map((s) => ball(s * 0.062, 0.01, 0.145, 0.03, 0.03, 0.022, 4, "#20222a")), ball(0, -0.03, 0.165, 0.025, 0.035, 0.03, 4, "#d8a080"), box(0.07, 0.015, 0.02, 0, -0.085, 0.15, "#7a3030")), total + extra);
    // What is carried: a bundle or basket, and a pole (a yoke across the shoulders, a lantern's or a net's pole).
    this.packs = mesh(box(0.34, 0.3, 0.3, 0, 0, 0), total + extra);
    this.poles = mesh(painted(new THREE.CylinderGeometry(0.03, 0.03, 1, 4)), total + extra);
    // A lantern's light at the top of its pole.
    this.lights = mesh(box(0.16, 0.2, 0.16, 0, 0, 0, "#ffc060"), total + extra);
    // The arms that hold it, in the coat's colour, one solid for each way of holding.
    this.arms = (Object.keys(FAR_HOLDS) as FarHoldKind[]).map((kd) => mesh(farArms(FAR_HOLDS[kd]), total + extra));
    this.armOf = new Uint8Array(total + extra).fill(255);
    this.loaded = new Uint8Array(total + extra).fill(1);
    if (glow) this.lights.material = glow;
  }
  private lights: THREE.InstancedMesh;
  /** the arms of each way of holding (FAR_HOLDS' order), for the checks too */
  readonly arms: THREE.InstancedMesh[];
  /** which of `arms` each slot has drawn (index), 255 none (all start empty) */
  private armOf: Uint8Array;
  private heads: THREE.InstancedMesh;
  private packs: THREE.InstancedMesh;
  private poles: THREE.InstancedMesh;
  /** The tail is emptied; the fixed slots keep what they had. */
  begin() {
    for (const c of CALLINGS) this.dyn[c] = 0;
    this.dynLegs = 0;
  }
  private write(m: THREE.InstancedMesh, legs: THREE.InstancedMesh[], slot: number, legSlot: number, who: Look, at: readonly number[], face: number, step: number | null, seated: boolean, load: Load | null) {
    const k = who.tall * UNIT;
    const g = FAR_GAIT[who.calling];
    const bob = step === null ? 0 : Math.abs(Math.sin(step * Math.PI * 2)) * 0.04 * g.bob;
    const [sf, cf] = [Math.sin(face), Math.cos(face)];
    const y0 = at[1] + (seated ? -0.45 * k : bob * k);
    // A waddle or a sway: the body leans to the foot that is down.
    const lean = step === null ? 0 : Math.sin(step * Math.PI * 2) * g.roll;
    const [sl, cl] = [Math.sin(lean), Math.cos(lean)];
    put(m, slot, cf * k * cl, sl * k, -sf * k * cl, -cf * k * sl, k * cl, sf * k * sl, sf * k, 0, cf * k, at[0], y0, at[2]);
    who.coat.toArray(m.instanceColor!.array as Float32Array, slot * 3);
    // The head, where the calling's neck puts it, and its face to the front.
    const hy = HEAD_AT[who.calling];
    const hx = Math.sin(lean) * hy * k;
    put(this.heads, legSlot, cf * k, 0, -sf * k, 0, k, 0, sf * k, 0, cf * k, at[0] + cf * hx + sf * HEAD_Z[who.calling] * k, y0 + hy * k * cl, at[2] - sf * hx + cf * HEAD_Z[who.calling] * k);
    who.skin.toArray(this.heads.instanceColor!.array as Float32Array, legSlot * 3);
    // The load: a basket on the head, a bundle on the back, a yoke across the shoulders, a pole held up, else in front.
    // Who carried nothing last time and carries nothing now needs nothing written.
    if (!load && !this.loaded[legSlot]) return this.legsOf(legs, legSlot, who, at, y0, face, step, seated, g);
    this.loaded[legSlot] = load ? 1 : 0;
    const pole = load === "yoke" || load === "lantern" || load === "net" || load === "flag" || load === "broom";
    const pack = !!load && !pole && load !== "letter" && load !== "needle" && load !== "fish" && load !== "sticks" && load !== "mallet";
    const off = (f: number, u: number): [number, number, number] => [at[0] + sf * f * k, y0 + u * k, at[2] + cf * f * k];
    const hold = farHoldOf(load);
    // the arms: the hold's own in the coat's colour, the one before taken away
    const arm = hold ? (Object.keys(FAR_HOLDS) as FarHoldKind[]).indexOf(hold.kind) : 255;
    if (this.armOf[legSlot] !== arm && this.armOf[legSlot] !== 255) put(this.arms[this.armOf[legSlot]], legSlot, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -999, 0);
    this.armOf[legSlot] = arm;
    if (hold) {
      put(this.arms[arm], legSlot, cf * k, 0, -sf * k, 0, k, 0, sf * k, 0, cf * k, at[0], y0, at[2]);
      who.coat.toArray(this.arms[arm].instanceColor!.array as Float32Array, legSlot * 3);
    }
    if (pack) {
      const h = hold?.pack;
      const [x, y, z] = h ? off(h.f, h.u) : off(-0.32, 1.2);
      const sz = h ? h.size : 1.3;
      put(this.packs, legSlot, cf * k * sz, 0, -sf * k * sz, 0, k * sz, 0, sf * k * sz, 0, cf * k * sz, x, y, z);
      (LOAD_TINT[load!] ?? LOAD_TINT.pot).toArray(this.packs.instanceColor!.array as Float32Array, legSlot * 3);
    } else put(this.packs, legSlot, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -999, 0);
    if (pole) {
      if (load === "yoke") {
        // across the shoulders: the pole's length along the body's left-right
        // across the shoulders: the pole's length along the body's left-right, its thickness up and ahead
        const [x, y, z] = off(0, FAR_POLE.across.u);
        put(this.poles, legSlot, 0, k, 0, cf * FAR_POLE.across.half * 2 * k, 0, -sf * FAR_POLE.across.half * 2 * k, sf * k, 0, cf * k, x, y, z);
        put(this.packs, legSlot, cf * k * 1.9, 0, -sf * k * 1.9, 0, k * 0.8, 0, sf * k * 0.6, 0, cf * k * 0.6, x, y - 0.55 * k, z);
        LOAD_TINT.yoke.toArray(this.packs.instanceColor!.array as Float32Array, legSlot * 3);
      } else {
        const [x, y, z] = off(FAR_POLE.up.f, (FAR_POLE.up.from + FAR_POLE.up.to) / 2);
        put(this.poles, legSlot, k, 0, 0, 0, (FAR_POLE.up.to - FAR_POLE.up.from) * k, 0, 0, 0, k, x, y, z);
      }
      if (load === "lantern") {
        const [x, y, z] = off(0.25, 2.25);
        put(this.lights, legSlot, k, 0, 0, 0, k, 0, 0, 0, k, x, y, z);
        WHITE.toArray(this.lights.instanceColor!.array as Float32Array, legSlot * 3);
      } else put(this.lights, legSlot, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -999, 0);
      (LOAD_TINT[load!] ?? LOAD_TINT.pot).toArray(this.poles.instanceColor!.array as Float32Array, legSlot * 3);
    } else {
      put(this.poles, legSlot, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -999, 0);
      put(this.lights, legSlot, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -999, 0);
    }
    this.legsOf(legs, legSlot, who, at, y0, face, step, seated, g);
  }
  private loaded = new Uint8Array(0);
  private legsOf(legs: THREE.InstancedMesh[], legSlot: number, who: Look, at: readonly number[], y0: number, face: number, step: number | null, seated: boolean, g: { swing: number }) {
    const k = who.tall * UNIT;
    const [sf, cf] = [Math.sin(face), Math.cos(face)];
    const noLegs = who.calling === "fogfolk" || seated;
    // Legs swing from the hip, one forward as the other goes back: a turn round x, then round y.
    const swing = step === null ? 0 : Math.sin(step * Math.PI * 2) * 0.38 * g.swing;
    for (let s = 0; s < 2; s++) {
      const l = legs[s];
      if (noLegs) {
        put(l, legSlot, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -999, 0);
        continue;
      }
      const a = s ? swing : -swing;
      const [sa, ca] = [Math.sin(a), Math.cos(a)];
      put(l, legSlot, cf * k, 0, -sf * k, sa * sf * k, ca * k, sa * cf * k, ca * sf * k, -sa * k, ca * cf * k, at[0], y0 + 0.9 * k, at[2]);
      who.legs.toArray(l.instanceColor!.array as Float32Array, legSlot * 3);
    }
  }
  /** Person `slot` of their calling (and `i` of all) is here now. */
  place(i: number, slot: number, who: Look, at: readonly number[], face: number, step: number | null, seated = false, load: Load | null = null) {
    this.write(this.body[who.calling], this.legs, slot, i, who, at, face, step, seated, load);
  }
  /** Person `slot` is not drawn far off: indoors, or near enough to be drawn whole. */
  hide(i: number, slot: number, calling: Calling) {
    put(this.body[calling], slot, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -999, 0);
    for (const l of [...this.legs, this.heads, this.packs, this.poles, this.lights, ...this.arms]) put(l, i, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -999, 0);
    this.loaded[i] = 0;
    this.armOf[i] = 255;
  }
  /** Somebody not in the crowd (a rider, one too many near the eye), for this picture only. */
  add(who: Look, at: readonly number[], face: number, step: number | null, seated = false, load: Load | null = null) {
    const c = who.calling;
    if (this.dyn[c] >= this.extra || this.dynLegs >= this.extra) return;
    this.write(this.body[c], this.legs, this.fixed[c] + this.dyn[c]++, this.total + this.dynLegs++, who, at, face, step, seated, load);
  }
  end() {
    for (const c of CALLINGS) {
      const m = this.body[c];
      m.count = this.fixed[c] + this.dyn[c];
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.needsUpdate = true;
      m.boundingSphere = null;
    }
    for (const l of [...this.legs, this.heads, this.packs, this.poles, this.lights, ...this.arms]) {
      l.count = this.total + this.dynLegs;
      l.instanceMatrix.needsUpdate = true;
      l.instanceColor!.needsUpdate = true;
      l.boundingSphere = null;
    }
  }
}

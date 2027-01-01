/**
 * The outsides of the homes in the register (homes.ts), so that one can tell by its outline who built it (section 10):
 *
 * - **Carvers**: deep fronts cut in the rock: a heavy brow, a stepped doorway, small windows, a gallery along the bed.
 * - **Kettlers**: fat round kitchens bulging from the rock, many chimneys, stained by coloured steam.
 * - **Fogfolk**: bell-shaped houses near the tide, sealed round doors, a horn, hanging lamps.
 * - **Wingfolk**: rookeries on the crowns: a low hall, wide sliding doors, perches out over the drop, a scorched chimney.
 * - **Riggers**: small peaked tents on high crowns, and cabins slung beside the bridges on outriggers and ropes.
 *
 * Each is drawn in its own frame: the sill at the origin, +z out of the rock (towards the street), y up. When the rooms
 * lane's `shapeOf` is merged, doorways and windows are cut where it puts them (the city's design).
 */
import * as THREE from "three";
import { cos, dice, mix, sin, TAU } from "./base";
import type { Shine } from "./cloth";
import type { HomeSpec } from "./homes";
import { RIB_STREET } from "./ways";
import { signBoard } from "./letters";
import { Kit, type V3 } from "./kit";
import { stopHouse } from "./stophouse";

const STONE = ["#b8704f", "#c07a56", "#a9644a", "#c48a62"];
const DARK = "#24150d";
const WOOD = ["#8a5a36", "#a06d42", "#74492e"];
const CLOTH = ["#eda323", "#2c3c8c", "#b3214a", "#f3e6cd", "#2f9e8f", "#e07a72", "#6d2c73"];
const STEAM = ["#d77fae", "#5fb8a8", "#8f7ad1", "#e0b85a"];
const pick = (l: string[], n: number) => l[Math.floor(dice(n) * l.length) % l.length];

/** A lit lamp: a glowing ball and the light it throws at night. */
const lampAt = (glow: Kit, lamps: Shine[], w: [number, number, number], r: number, col = "#ffb258") => {
  glow.ball("glow", w[0], w[1], w[2], r, col, 6);
  lamps.push({ x: w[0], y: w[1], z: w[2], r: 10, colour: new THREE.Color(col), power: 0.12 });
};

function carved(k: Kit, h: HomeSpec, s: number, world: (x: number, y: number, z: number) => [number, number, number], glow: Kit, lamps: Shine[]) {
  const st = pick(STONE, s);
  const z0 = -(h.back ?? 1.4);
  const W = h.wide;
  const H = Math.max(3.4, h.floors * 3.4);
  // The face, dressed flat over the rock's curve, set back into it.
  k.box("plain", 0, -0.2, z0 - 1.4, W, H + 0.6, 1.6, st);
  // The stepped doorway: three frames, each a step deeper, and the dark door in the deepest.
  const [dw, dh] = [1.5 + h.wealth * 0.25, 2.5 + h.wealth * 0.2];
  for (let j = 0; j < 3; j++) {
    const [fw, fh, z] = [dw + 0.75 * (3 - j), dh + 0.45 * (3 - j), z0 + 0.35 - j * 0.35];
    k.box("plain", -fw / 2 + 0.2, 0, z, 0.4, fh, 0.36, st);
    k.box("plain", fw / 2 - 0.2, 0, z, 0.4, fh, 0.36, st);
    k.box("plain", 0, fh - 0.4, z, fw, 0.4, 0.36, st);
  }
  k.box("plain", 0, 0, z0 - 0.75, dw, dh, 0.2, DARK);
  // The heavy brow over it all.
  k.box("plain", 0, dh + 1.5, z0 - 0.3, W + 0.8, 0.9 + 0.2 * h.wealth, 2.2, "#9c5a40");
  // Small deep windows on every floor above, and a gallery along the bed on the second.
  for (let f = 1; f < h.floors; f++) {
    const y = f * 3.4 + 0.9;
    for (const x of [-W * 0.3, W * 0.3]) {
      k.box("plain", x, y, z0 - 0.1, 0.9, 1.3, 0.25, dice(s + f + x) < 0.55 ? "#3a2416" : "#e6b060");
      k.box("plain", x, y - 0.2, z0 + 0.1, 1.3, 0.2, 0.5, st);
    }
    if (f === 1 && h.wealth > 0) {
      k.box("plain", 0, y - 1.1, z0 + 0.6, W, 0.3, 1.4, "#a7603f");
      for (let i = 0; i <= 4; i++) k.beam("plain", [-W / 2 + (i * W) / 4, y - 0.8, z0 + 1.2], [-W / 2 + (i * W) / 4, y + 0.3, z0 + 1.2], 0.07, WOOD[0], 4);
      k.beam("plain", [-W / 2, y + 0.3, z0 + 1.2], [W / 2, y + 0.3, z0 + 1.2], 0.08, WOOD[1], 4);
    }
  }
  // A worn figure beside the door of the richer, and a lamp by most doors.
  if (h.wealth === 2) k.ball("plain", dw / 2 + 1.1, dh + 0.4, z0 + 0.4, 0.55, "#c99a78", 7, 1.5);
  if (dice(s + 0.31) < 0.7) lampAt(glow, lamps, world(-dw / 2 - 0.7, dh - 0.3, z0 + 0.6), 0.18);
}

function kettle(k: Kit, h: HomeSpec, s: number, world: (x: number, y: number, z: number) => [number, number, number], glow: Kit, lamps: Shine[]) {
  const r = h.wide / 2;
  const z = -(h.back ?? 1.4) - r * 0.75;
  // The fat round body, half out of the rock, and a second, smaller bulge beside it.
  k.ball("plain", 0, r * 0.55, z, r, "#c98d5e", 14, 0.8);
  k.ball("plain", r * 0.8 * (dice(s) < 0.5 ? -1 : 1), r * 1.05, z - r * 0.4, r * 0.55, "#b97d52", 10, 0.85);
  // Its door, arched and singed.
  k.box("plain", 0, 0, z + r * 0.82, 1.5, 2.4, 0.5, DARK);
  k.box("plain", 0, 2.4, z + r * 0.8, 2.1, 0.35, 0.6, "#3a2a22");
  // Chimneys, three to six, each stained by its own steam, and a puff over some.
  const n = 3 + h.wealth + (dice(s + 2) < 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU * 0.6 - 0.9 + dice(s + i) * 0.3;
    const [x, y, zz] = [r * 0.55 * Math.sign(a) * Math.min(1, Math.abs(a)), r * 1.1 + dice(s + i + 4) * 0.6, z - r * 0.2 + i * 0.3];
    const top = 2.4 + dice(s + i + 7) * 2.5;
    const c = pick(STEAM, s + i * 1.7);
    k.tube("plain", [[x, y, zz], [x, y + top, zz]], [0.42, 0.34], "#6b4a3a", 6);
    k.drum("plain", x, y + top, zz, 0.5, 0.35, 6, c);
    // the stain running down the bulge
    k.quad("plain", [[x - 0.35, y + 0.2, zz + 0.45], [x + 0.35, y + 0.2, zz + 0.45], [x + 0.6, y - r * 0.6, zz + r * 0.5], [x - 0.6, y - r * 0.6, zz + r * 0.5]], c);
    if (dice(s + i + 9) < 0.5) k.ball("plain", x, y + top + 1, zz, 0.7, "#efe9e2", 6);
  }
  lampAt(glow, lamps, world(1.1, 2.2, z + r * 0.9), 0.2, "#ff9a5a");
}

function bell(k: Kit, h: HomeSpec, s: number, world: (x: number, y: number, z: number) => [number, number, number], glow: Kit, lamps: Shine[]) {
  const r = h.wide / 2;
  const zc = -(r + 0.8);
  const H = 3.2 + h.floors * 2.4;
  // The bell: flared at the foot, a waist, a round crown and a knob.
  k.lathe("plain", 0, 0, zc, [[r * 1.08, 0], [r, 0.5], [r * 0.82, 1.6], [r * 0.7, H * 0.55], [r * 0.66, H * 0.78], [r * 0.45, H * 0.95], [0.3, H * 1.02], [0, H * 1.04]], 16, "#d9d2c4");
  k.ball("plain", 0, H * 1.08, zc, 0.35, "#8a7a68", 6);
  // The sealed round door with its wheel, facing the street.
  k.drum("plain", 0, 0.3, zc + r * 0.95, 0.95, 2.2, 10, "#5e6f78");
  k.hoop("plain", 0, 1.4, zc + r * 0.98 + 0.25, 0.45, 0.07, "#3a3a3a", false, 8);
  // A horn out of one side, turned to the fog.
  const sd = dice(s) < 0.5 ? -1 : 1;
  k.tube("plain", [[sd * r * 0.7, H * 0.6, zc], [sd * (r + 1.2), H * 0.7, zc + 0.6], [sd * (r + 2.4), H * 0.62, zc + 1.6]], [0.25, 0.4, 0.8], "#b08a4a", 8);
  // Lamps hanging on arms from the waist.
  for (const a of [0.6, -0.6]) {
    const [x, z] = [sin(a) * (r * 0.75 + 0.9), zc + cos(a) * (r * 0.75 + 0.9)];
    k.beam("plain", [sin(a) * r * 0.7, H * 0.6, zc + cos(a) * r * 0.7], [x, H * 0.6, z], 0.06, "#3a3a3a", 4);
    k.beam("plain", [x, H * 0.6, z], [x, H * 0.6 - 0.8, z], 0.03, "#3a3a3a", 3);
    lampAt(glow, lamps, world(x, H * 0.6 - 1, z), 0.22, "#ffd9a0");
  }
}

function rookery(k: Kit, h: HomeSpec, s: number, world: (x: number, y: number, z: number) => [number, number, number], glow: Kit, lamps: Shine[]) {
  const [W, D] = [h.wide, h.deep];
  const zc = -(W / 2 + 0.8);
  const H = 3.4 * h.floors;
  // A low, long hall of stone and timber, held by bone buttresses, under a vault of scale shingle with nests along its
  // ridge, and a lean-to for the saddles on one side (stranger, 28 Dec: no house a plain box).
  k.box("plain", 0, 0, zc, W, H, D, "#9a6a4a");
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const z = zc - D / 2 + ((i + 0.5) * D) / 4;
      k.beam("plain", [side * (W / 2 + 1.1), 0, z], [side * (W / 2 + 0.05), H * 0.95, z], 0.22, "#e3d6b8", 5);
    }
  const vault = (t: number): [number, number] => [cos(t) * (W / 2 + 0.6), H + sin(t) * Math.min(3, W * 0.35)];
  for (let i = 0; i < 8; i++) {
    const [x0, y0_] = vault((i / 8) * Math.PI);
    const [x1, y1] = vault(((i + 1) / 8) * Math.PI);
    k.quad("plain", [[x0, y0_, zc + D / 2 + 0.6], [x0, y0_, zc - D / 2 - 0.6], [x1, y1, zc - D / 2 - 0.6], [x1, y1, zc + D / 2 + 0.6]], i % 2 ? "#5a4a44" : "#4a3a32");
  }
  for (const z of [zc + D / 2 + 0.6, zc - D / 2 - 0.6])
    for (let i = 0; i < 8; i++) {
      const [x0, y0_] = vault((i / 8) * Math.PI);
      const [x1, y1] = vault(((i + 1) / 8) * Math.PI);
      k.tri("plain", [[0, H, z], [x0, y0_, z], [x1, y1, z]], "#8a5a3a");
    }
  for (let i = 0; i < 3; i++) {
    const z = zc - D * 0.3 + i * D * 0.3;
    k.lathe("plain", 0, H + Math.min(3, W * 0.35) - 0.1, z, [[0.3, 0], [0.75, 0.25], [0.65, 0.5], [0.45, 0.45]], 9, "#c9a85a");
  }
  // its walls are timber and stone: a plinth of stone courses, posts and a rail of timber on every face, feathers and
  // strings of shells hung from the eaves
  for (const [w, out, along] of [[W, D / 2, "x"], [W, -D / 2, "x"], [D, W / 2, "z"], [D, -W / 2, "z"]] as const) {
    const n = Math.max(3, Math.round(w / 1.6));
    const P = (u: number, y: number, o = 0.06): [number, number, number] => (along === "x" ? [u, y, zc + out + Math.sign(out) * o] : [out + Math.sign(out) * o, y, zc + u]);
    for (let i = 0; i <= n; i++) k.beam("plain", P(-w / 2 + (i * w) / n, 0.9), P(-w / 2 + (i * w) / n, H), 0.09, WOOD[2], 4);
    k.beam("plain", P(-w / 2, H * 0.55), P(w / 2, H * 0.55), 0.08, WOOD[2], 4);
    for (const y of [0.3, 0.6]) k.beam("plain", P(-w / 2, y, 0.1), P(w / 2, y, 0.1), 0.16, y < 0.5 ? "#8a7a6a" : "#9a8a78", 4);
    for (let i = 0; i < n * 2; i++) {
      const u = -w / 2 + ((i + 0.5) * w) / (n * 2);
      k.beam("plain", P(u, H - 0.05, 0.2), P(u, H - 0.5 - (i % 3) * 0.25, 0.2), 0.012, "#e8dcc0", 3);
      k.ball("plain", ...P(u, H - 0.55 - (i % 3) * 0.25, 0.2), 0.07, ["#e8e0d0", "#b34a2a", "#e0a040"][i % 3], 4, 1.8);
    }
  }
  const sd = dice(s + 0.61) < 0.5 ? 1 : -1;
  k.box("plain", sd * (W / 2 + 1.0), 0, zc, 2.0, H * 0.6, D * 0.55, pick(WOOD, s + 2));
  k.quad("plain", sd > 0
    ? [[W / 2, H * 0.8, zc + D * 0.3], [W / 2, H * 0.8, zc - D * 0.3], [W / 2 + 2.2, H * 0.55, zc - D * 0.3], [W / 2 + 2.2, H * 0.55, zc + D * 0.3]]
    : [[-W / 2, H * 0.8, zc - D * 0.3], [-W / 2, H * 0.8, zc + D * 0.3], [-W / 2 - 2.2, H * 0.55, zc + D * 0.3], [-W / 2 - 2.2, H * 0.55, zc - D * 0.3]], "#6a4a32");
  // Wide sliding doors on the front, one half slid aside.
  k.box("plain", 0, 0, zc + D / 2 + 0.05, W * 0.62, 3.4, 0.15, DARK);
  k.box("plain", W * 0.33, 0, zc + D / 2 + 0.25, W * 0.32, 3.4, 0.2, pick(WOOD, s));
  k.box("plain", 0, 3.4, zc + D / 2 + 0.3, W * 0.95, 0.25, 0.4, "#3a2a20");
  // Perches out over the drop: long beams from the roof, each with a crossbar at its end.
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * 0.7 + Math.PI + dice(s + i) * 0.3;
    const [x, z] = [sin(a), cos(a)];
    const from: [number, number, number] = [x * W * 0.4, H + 0.3, zc + z * D * 0.4];
    const to: [number, number, number] = [x * (W * 0.4 + 5.5), H + 1.2, zc + z * (D * 0.4 + 5.5)];
    k.beam("plain", from, to, 0.28, WOOD[2], 6);
    k.beam("plain", [to[0] - z * 1.2, to[1], to[2] + x * 1.2], [to[0] + z * 1.2, to[1], to[2] - x * 1.2], 0.18, WOOD[0], 5);
  }
  // The scorched chimney, black at the top, and feathers on the roof.
  k.tube("plain", [[-W * 0.3, H, zc - D * 0.2], [-W * 0.3, H + 3.5, zc - D * 0.2]], [0.8, 0.7], "#5a4a42", 8);
  k.drum("plain", -W * 0.3, H + 3.5, zc - D * 0.2, 0.75, 0.8, 8, "#1e1814");
  for (let i = 0; i < 10; i++) {
    const [x, z] = [(dice(s + i * 1.3) - 0.5) * W, zc + (dice(s + i * 2.1) - 0.5) * D];
    const c = ["#e8e0d0", "#b34a2a", "#2a2a2a", "#e0a040"][i % 4];
    k.quad("plain", [[x, H + 0.55, z], [x + 0.5, H + 0.55, z + 0.15], [x + 0.55, H + 0.56, z + 0.3], [x + 0.05, H + 0.56, z + 0.15]], c);
  }
  lampAt(glow, lamps, world(-W * 0.3, H + 2.2, zc + D / 2 + 0.6), 0.25, "#ff8a3a");
}

function peaked(k: Kit, h: HomeSpec, s: number) {
  const r = h.wide / 2;
  const zc = -(r + 0.8);
  const c = [pick(CLOTH, s), pick(CLOTH, s + 1)];
  // A small peaked tent of two cloths, a pole through it and a pennant.
  k.lathe(
    "plain",
    0,
    0,
    zc,
    [
      [r, 0],
      [r * 0.92, 0.9],
      [r * 0.45, r * 0.9],
      [0.06, r * 1.55],
    ],
    8,
    c,
  );
  k.beam("plain", [0, r * 1.5, zc], [0, r * 1.5 + 1.2, zc], 0.05, WOOD[0], 3);
  k.quad(
    "plain",
    [
      [0, r * 1.5 + 1.2, zc],
      [0.9, r * 1.5 + 1.0, zc],
      [0.9, r * 1.5 + 0.8, zc],
      [0, r * 1.5 + 0.7, zc],
    ],
    c[1],
  );
  // The octagon reaches z = -0.8. Bring the flap out past it and join the
  // sloping cloth with two side panels and an awning, clear of the sill.
  const lip = -0.2 - r * 0.08; // same opening as rooms/shape.ts
  k.box("plain", 0, 0, lip - 0.05, 0.9, 1.6, 0.1, DARK);
  for (const side of [-1, 1]) {
    const x = side * 0.45;
    const near = side > 0 ? lip : zc;
    const far = side > 0 ? zc : lip;
    k.quad("plain", [[x, 0, near], [x, 0, far], [x, 1.6, far], [x, 1.6, near]], c[0]);
    k.beam("plain", [x, 0, lip], [x, 1.6, lip], 0.055, "#efb557", 6);
  }
  k.quad(
    "plain",
    [
      [-0.45, 1.6, lip],
      [0.45, 1.6, lip],
      [0.45, 1.6, zc],
      [-0.45, 1.6, zc],
    ],
    c[1],
  );
  k.beam("plain", [-0.52, 1.6, lip], [0.52, 1.6, lip], 0.085, "#efb557", 8);
}

function cabin(k: Kit, h: HomeSpec, s: number, world: (x: number, y: number, z: number) => [number, number, number], glow: Kit, lamps: Shine[]) {
  const [W, D] = [h.wide, h.deep];
  const zc = -(D / 2 + 0.9);
  const y0 = -1.6;
  // A gangplank from the deck down to its door, the cabin, its pitched roof.
  k.quad("plain", [[-0.5, 0.05, 0], [0.5, 0.05, 0], [0.5, y0 + 0.05, -0.9], [-0.5, y0 + 0.05, -0.9]], WOOD[1]);
  k.box("plain", 0, y0, zc, W, 2.5, D, pick(WOOD, s));
  k.gable("plain", 0, y0 + 2.5, zc, W + 0.5, 1.4, D + 0.5, pick(["#b3214a", "#2c3c8c", "#2f9e8f", "#eda323"], s + 3), pick(WOOD, s + 1));
  const front = zc + D / 2;
  k.box("plain", 0, y0, front + 0.03, 0.9, 1.9, 0.1, DARK);
  // Review 9/10: not a plain box. Battens across the boards, a frame round the door, framed windows with their shutters
  // open on the front and on each side, a washing line between the outriggers, a pot by the door.
  // Review 13: boards, not one flat brown. Upright boards a hand apart in three tones on every wall, a dark weathered foot
  // and a paler sun-bleached top, a beam at each corner, a coil of rope and a basket hung outside.
  const BOARD = ["#7a4c2c", "#8c5a34", "#6a4226", "#946240"];
  const boards = (w: number, d: number, at: (u: number) => [number, number, number], across: [number, number]) => {
    const n = Math.max(3, Math.round(w / 0.36));
    for (let i = 0; i < n; i++) {
      const u = -w / 2 + (i + 0.5) * (w / n);
      const [x, , z] = at(u);
      k.box("plain", x, y0, z, across[0] ? (w / n) * 0.9 : d, 2.5, across[0] ? d : (w / n) * 0.9, BOARD[Math.floor(dice(s + i * 1.37 + w) * BOARD.length)]);
    }
  };
  boards(W, 0.05, (u) => [u, 0, front - 0.005], [1, 0]);
  boards(W, 0.05, (u) => [u, 0, zc - D / 2 + 0.005], [1, 0]);
  for (const side of [-1, 1]) boards(D, 0.05, (u) => [side * (W / 2 - 0.005), 0, zc + u], [0, 1]);
  for (const [x, z] of [[-W / 2, front], [W / 2, front], [-W / 2, zc - D / 2], [W / 2, zc - D / 2]]) k.box("plain", x, y0 - 0.05, z, 0.22, 2.6, 0.22, "#4e3020");
  k.box("plain", 0, y0, front + 0.07, W + 0.1, 0.35, 0.03, "#4a3424");
  k.box("plain", 0, y0 + 2.25, front + 0.07, W + 0.1, 0.25, 0.03, "#a8825a");
  k.hoop("plain", -W / 2 - 0.12, y0 + 1.5, zc + 0.6, 0.32, 0.07, "#c9a56a", true, 14);
  k.drum("plain", W / 2 + 0.3, y0 + 0.9, front - 0.6, 0.3, 0.45, 7, "#b08a50");
  k.beam("plain", [W / 2 + 0.3, y0 + 1.35, front - 0.6], [W / 2 + 0.05, y0 + 2.1, front - 0.6], 0.025, "#c9a56a", 3);
  for (const x of [-0.5, 0.5]) k.box("plain", x, y0, front + 0.06, 0.12, 2.05, 0.08, WOOD[0]);
  k.box("plain", 0, y0 + 1.95, front + 0.06, 1.12, 0.12, 0.08, WOOD[0]);
  const window = (x: number, z: number, out: number, along: [number, number]) => {
    // a dark pane, its frame and cross, two shutters folded back; `out` is which way the wall faces (x or z)
    const at = (u: number, v: number, o = 0): [number, number, number] => (out === 0 ? [x + u, y0 + v, z + o] : [x + o * out, y0 + v, z + u]);
    const [u0, u1] = along;
    k.quad("plain", [at(u0, 1.1, 0.04), at(u1, 1.1, 0.04), at(u1, 1.8, 0.04), at(u0, 1.8, 0.04)] as [V3, V3, V3, V3], "#1c1410");
    for (const [a, b] of [[[u0, 1.1], [u1, 1.1]], [[u1, 1.1], [u1, 1.8]], [[u1, 1.8], [u0, 1.8]], [[u0, 1.8], [u0, 1.1]], [[(u0 + u1) / 2, 1.1], [(u0 + u1) / 2, 1.8]], [[u0, 1.45], [u1, 1.45]]] as const)
      k.beam("plain", at(a[0], a[1], 0.07), at(b[0], b[1], 0.07), 0.04, "#e8dcc0", 3);
    const sh = pick(["#2f6f5a", "#2c3c8c", "#b3214a", "#a0782e"], s + x + z);
    for (const [e, f] of [[u0, u0 - 0.35], [u1, u1 + 0.35]])
      k.quad("plain", [at(e, 1.1, 0.05), at(f, 1.1, 0.25), at(f, 1.8, 0.25), at(e, 1.8, 0.05)] as [V3, V3, V3, V3], sh);
  };
  if (W > 3.2) for (const x of [-W * 0.32, W * 0.32]) window(x, front, 0, [-0.35, 0.35]);
  for (const side of [-1, 1]) window(side * (W / 2), zc, side, [-0.35, 0.35]);
  // A slung balcony on one side with a rope rail and its own little roof, and a copper stovepipe that smokes (stranger,
  // 28 Dec: no house a plain box).
  {
    const sd = dice(s + 0.47) < 0.5 ? 1 : -1;
    const bx = sd * (W / 2 + 0.6);
    k.box("plain", bx, y0 + 0.05, zc, 1.2, 0.1, D * 0.7, WOOD[2]);
    for (const z of [zc - D * 0.33, zc, zc + D * 0.33]) k.beam("plain", [bx + sd * 0.55, y0 + 0.1, z], [bx + sd * 0.55, y0 + 1.0, z], 0.04, WOOD[0], 4);
    for (const y of [y0 + 0.55, y0 + 1.0]) k.beam("plain", [bx + sd * 0.55, y, zc - D * 0.33], [bx + sd * 0.55, y, zc + D * 0.33], 0.025, "#c9a56a", 3);
    for (const z of [zc - D * 0.33, zc + D * 0.33]) k.beam("plain", [sd * W / 2, y0 + 2.2, z], [bx + sd * 0.6, y0 + 0.1, z], 0.035, "#c9a56a", 3);
    k.quad("plain", sd > 0
      ? [[W / 2, y0 + 2.3, zc + D * 0.38], [W / 2, y0 + 2.3, zc - D * 0.38], [bx + 0.7, y0 + 1.8, zc - D * 0.38], [bx + 0.7, y0 + 1.8, zc + D * 0.38]]
      : [[-W / 2, y0 + 2.3, zc - D * 0.38], [-W / 2, y0 + 2.3, zc + D * 0.38], [bx - 0.7, y0 + 1.8, zc + D * 0.38], [bx - 0.7, y0 + 1.8, zc - D * 0.38]], pick(CLOTH, s + 5));
    const px = -sd * W * 0.25;
    k.tube("plain", [[px, y0 + 3.0, zc - D * 0.15], [px, y0 + 4.6, zc - D * 0.15]], [0.13, 0.11], "#b87333", 6);
    k.ball("plain", px + 0.1, y0 + 5.0, zc - D * 0.15, 0.3, "#e9e4dc", 5);
  }
  k.drum("plain", 0.85, 0.05 - 0.9 * 0, -0.25, 0.22, 0.3, 6, "#a8583a");
  k.ball("plain", 0.85, 0.48, -0.25, 0.26, "#4a7a3a", 7);
  // Two outriggers lashed to the deck lean out over it; a rope from each down to a ridge ring; washing between them.
  const tops: V3[] = [];
  for (const x of [-W * 0.4, W * 0.4]) {
    const top: V3 = [x, 3.2, zc + 0.6];
    tops.push(top);
    k.beam("plain", [x, 0, 0.4], top, 0.14, WOOD[2], 5);
    k.beam("plain", top, [x, y0 + 3.6, zc], 0.05, "#c9a56a", 3);
  }
  const line = (t: number): V3 => [mix(tops[0][0], tops[1][0], t), 3.05 - 0.35 * 4 * t * (1 - t), zc + 0.6];
  for (let i = 0; i < 8; i++) k.beam("plain", line(i / 8), line((i + 1) / 8), 0.02, "#e8dcc0", 3);
  for (let i = 1; i < 5; i++) {
    const [a, b] = [line(i / 5 - 0.06), line(i / 5 + 0.06)];
    const h = 0.45 + dice(s + i) * 0.35;
    k.quad("plain", [a, b, [b[0], b[1] - h, b[2] + 0.02], [a[0], a[1] - h, a[2] + 0.02]], pick(["#efe7d6", "#b3214a", "#2c3c8c", "#eda323", "#2f9e8f"], s + i * 1.7));
  }
  lampAt(glow, lamps, world(W / 2 - 0.3, y0 + 2, zc + D / 2 + 0.2), 0.16);
}

/** Draws every home of the register that has an outline of its own (bones and great tents are drawn elsewhere). */
/**
 * The ten places of section 13, each with an outline of its own and one thing found nowhere else. In the home's frame:
 * the door at the origin, the place behind it (−z), on its crown.
 */
function place(k: Kit, h: HomeSpec, s: number, world: (x: number, y: number, z: number) => [number, number, number], glow: Kit, lamps: Shine[]) {
  const W = h.wide;
  const zc = -(W / 2 + 1);
  const id = h.id.replace("place:", "");
  if (id === "knuckle") {
    // The Knuckle: a round tavern under the claw's toes, round windows looking out between them, a knuckle-bone sign.
    k.drum("plain", 0, 0, zc, W / 2, 5.5, 16, "#b07a52");
    k.dome("plain", 0, 5.5, zc, W / 2 + 0.4, 2.2, "#7a4a30", 16);
    // Windows all round, each its own height and size, looking out between the toes (audit A21: a ring of round windows
    // with lamps in them read as a smiling face from above).
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.2 + dice(s + i) * 0.2;
      const [x, z] = [sin(a) * (W / 2 + 0.05), zc + cos(a) * (W / 2 + 0.05)];
      const [ww, hh, y] = [0.8 + dice(s + i * 2) * 0.6, 1.1 + dice(s + i * 3) * 0.9, 1.4 + dice(s + i * 5) * 2];
      k.at(x, y, z, a, () => k.box("plain", 0, 0, 0, ww, hh, 0.25, i % 3 ? "#2a1a10" : "#d9a457"));
    }
    lampAt(glow, lamps, world(1.2, 2.6, zc + W / 2 + 0.3), 0.3, "#ffb862");
    k.box("plain", 0, 0, zc + W / 2, 1.6, 2.6, 0.4, DARK);
    k.beam("plain", [1.4, 3.6, zc + W / 2 + 0.2], [3.2, 3.6, zc + W / 2 + 1.2], 0.08, WOOD[2], 4);
    k.ball("plain", 3.2, 2.9, zc + W / 2 + 1.2, 0.45, "#f0e2c4", 8);
    k.ball("plain", 3.2, 2.3, zc + W / 2 + 1.2, 0.38, "#f0e2c4", 8);
    signBoard(k, "The Knuckle", 3.2, 1.85, zc + W / 2 + 1.2, 1.7, 0.5, "#6b4a3a", "#f0e2c4", false, true);
  } else if (id === "knots") {
    // The Museum of Knots (section 12): a low carved hall on the lowest ledge, its front hung with knotted ropes, each a
    // knot the Long Line brought up that nobody taught anyone; its name over the door.
    const H = 3.4 * h.floors;
    // a carved front like the fogfolk's own homes on the ledges (review 14: no clean box), its wall then hung with knots
    carved(k, h, s, world, glow, lamps);
    const fz = -(h.back ?? 1.4) + 0.08;
    for (let i = 0; i < 18; i++) {
      const x = -W / 2 + 0.5 + (i % 9) * ((W - 1) / 8);
      if (Math.abs(x) < 0.9 && i < 9) continue;
      const y = H - 0.4 - Math.floor(i / 9) * (H / 2);
      k.beam("plain", [x, y, fz + 0.12], [x, y - 1.4, fz + 0.12], 0.035, "#c9a56a", 3);
      k.ball("plain", x, y - 0.5 - dice(s + i) * 0.6, fz + 0.15, 0.13, "#a87f4c", 5);
    }
    signBoard(k, "Museum of Knots", 0, H + 0.2, fz + 0.12, 2.8, 0.7, "#e2d2b0", "#3a2414");
  } else if (id === "no-side") {
    // The House on No Particular Side, built in the gap between two Leaners and taxed by both (homes.ts; audit A20): a
    // long house on two great beams across the gap, its front half in one Leaner's colour and its back half in the
    // other's, a door and a tax plaque at each end, struts down to both rocks, a crooked chimney over the middle.
    const D = h.deep;
    const H = 3.4 * h.floors;
    const drop = h.drop ?? 0;
    const z0 = -0.6;
    const z1 = z0 - D;
    for (const [a, b, c] of [[z0, (z0 + z1) / 2, "#c9553a"], [(z0 + z1) / 2, z1, "#3e6fa3"]] as const) k.box("plain", 0, 0, (a + b) / 2, W, H, Math.abs(b - a), c);
    k.at(0, H, (z0 + z1) / 2, TAU / 4, () => k.gable("plain", 0, 0, 0, D + 0.6, 2.4, W + 0.6, "#6b3a2a", "#8a5a3a"));
    for (const x of [-W * 0.35, W * 0.35]) {
      k.beam("plain", [x, -0.35, z0 + 1.5], [x, -0.35, z1 - 1], 0.45, WOOD[2], 6);
      k.beam("plain", [x, -0.6, z0 - 1], [x, -4.5, z0 + 1.6], 0.25, WOOD[0], 5);
      k.beam("plain", [x, -0.6, z1 + 1], [x, -0.6 - Math.max(3, drop + 2), z1 - 1.5], 0.25, WOOD[0], 5);
    }
    // a door and two letterboxes at each end, each end its own Leaner's tax plaque
    for (const [z, out, plaque] of [[z0, 1, "#b08a3a"], [z1, -1, "#9aa0a6"]] as const) {
      k.box("plain", 0, 0, z + out * 0.05, 1.2, 2.4, 0.2, DARK);
      for (const x of [-1.4, 1.4]) k.box("plain", x, 1.2, z + out * 0.25, 0.5, 0.4, 0.3, x < 0 ? "#e0b040" : "#e8e0d0");
      signBoard(k, "Tax", 0, 3.5, z + out * 0.1, 0.9, 0.6, plaque, "#2a1a10", false, true);
    }
    if (drop > 0.6)
      for (let i = 0; i < Math.ceil(drop / 0.5); i++) k.box("plain", 0, -0.5 - i * 0.5, z1 - 0.6 - i * 0.45, 1.4, 0.5, 0.45, WOOD[1]);
    // Not a plain box (stranger, 28 Dec): each half framed in its own Leaner's way, timber posts and braces on the front
    // half, bone ribs on the back; a bay window jutting out on each long side; a little balcony over the front door.
    for (const side of [-1, 1]) {
      for (let z = z0 - 0.4; z > z1; z -= 2.2) {
        const front = z > (z0 + z1) / 2;
        k.beam("plain", [side * (W / 2 + 0.08), 0, z], [side * (W / 2 + 0.08), H, z], 0.1, front ? WOOD[2] : "#e3d6b8", 5);
        if (front && z - 2.2 > (z0 + z1) / 2) k.beam("plain", [side * (W / 2 + 0.1), 0.2, z], [side * (W / 2 + 0.1), H - 0.3, z - 2.1], 0.07, WOOD[2], 4);
      }
      const zb = (z0 + z1) / 2 + side * D * 0.2;
      k.box("plain", side * (W / 2 + 0.55), H * 0.45, zb, 1.1, 1.4, 2.2, side > 0 ? "#c9553a" : "#3e6fa3");
      k.hip("plain", side * (W / 2 + 0.55), H * 0.45 + 1.4, zb, 1.3, 0.5, 2.4, "#6b3a2a");
      k.box("plain", side * (W / 2 + 1.11), H * 0.45 + 0.35, zb, 0.04, 0.8, 1.6, "#2a1a10");
    }
    // the ends too: corner posts and a middle rail, and windows on the floors above the door
    for (const [z, out] of [[z0, 1], [z1, -1]] as const) {
      for (const x of [-W / 2, -W / 4, W / 4, W / 2]) k.beam("plain", [x, 0, z + out * 0.08], [x, H, z + out * 0.08], 0.1, out > 0 ? WOOD[2] : "#e3d6b8", 5);
      k.beam("plain", [-W / 2, H * 0.5, z + out * 0.09], [W / 2, H * 0.5, z + out * 0.09], 0.08, out > 0 ? WOOD[2] : "#e3d6b8", 4);
      for (let f = 1; f < h.floors; f++) for (const x of [-W * 0.3, W * 0.3]) {
        k.box("plain", x, f * 3.4 + 0.9, z + out * 0.06, 0.9, 1.2, 0.1, "#3a2416");
        k.box("plain", x, f * 3.4 + 0.75, z + out * 0.18, 1.2, 0.12, 0.3, out > 0 ? WOOD[1] : "#e3d6b8");
        k.ball("plain", x, f * 3.4 + 1.0, z + out * 0.3, 0.2, "#4a7a3a", 6);
      }
    }
    k.box("plain", 0, 2.6, z0 + 0.6, W * 0.6, 0.12, 1.2, WOOD[1]);
    for (const x of [-W * 0.3, W * 0.3]) k.beam("plain", [x, 2.7, z0 + 1.2], [x, 3.5, z0 + 1.2], 0.04, WOOD[0], 4);
    k.beam("plain", [-W * 0.3, 3.4, z0 + 1.2], [W * 0.3, 3.4, z0 + 1.2], 0.03, "#c9a56a", 3);
    // windows down each long side, square on the front half, tall on the back
    for (const side of [-1, 1])
      for (let f = 0; f < h.floors; f++)
        for (let z = z0 - 2; z > z1 + 1.5; z -= 3) {
          const front = z > (z0 + z1) / 2;
          const x = side * (W / 2 + 0.03);
          if (front) k.box("plain", x, f * 3.4 + 1.1, z, 0.08, 0.9, 0.9, "#2a1a10");
          else k.box("plain", x, f * 3.4 + 0.8, z, 0.08, 1.5, 0.6, "#2a1a10");
        }
    k.tube("plain", [[0, H + 1.2, (z0 + z1) / 2], [0.5, H + 3, (z0 + z1) / 2 - 0.4], [-0.2, H + 4.6, (z0 + z1) / 2]], [0.45, 0.42, 0.38], "#6b4a3a", 6);
  } else if (id === "yolk") {
    // The Yolk: a public bath in half a giant eggshell, golden water glowing in it, steps up its rim.
    k.lathe("plain", 0, 0, zc, [[W / 2, 0], [W / 2 * 1.02, 1.5], [W / 2 * 0.98, 3.4], [W / 2 * 0.9, 4.4], [W / 2 * 0.86, 4.6], [W / 2 * 0.84, 4.2]], 24, "#f4ecdc");
    glow.drum("glow", ...world(0, 3.6, zc), W / 2 * 0.86, 0.15, 20, "#ffc23a");
    lamps.push({ x: world(0, 4, zc)[0], y: world(0, 4, zc)[1], z: world(0, 4, zc)[2], r: 22, colour: new THREE.Color("#ffb83a"), power: 0.3 });
    for (let i = 0; i < 6; i++) k.box("plain", 0, i * 0.7, zc + W / 2 + 0.4 + (5 - i) * 0.55, 2, 0.7, 0.55, "#c99a6a");
  } else if (id === "lost-luggage") {
    // Madam Oriel's Lost Luggage: a bell house hung round with nets full of trunks, crates and a birdcage.
    k.lathe("plain", 0, 0, zc, [[W / 2, 0], [W * 0.45, 1.5], [W * 0.36, 4.5], [W * 0.3, 6.5], [0, 7.4]], 16, "#d9d2c4");
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      const [x, z] = [sin(a) * (W / 2 + 0.6), zc + cos(a) * (W / 2 + 0.6)];
      const y = 1 + (i % 3) * 1.6;
      k.box("plain", x, y, z, 1.1 + dice(s + i) * 0.6, 0.8, 0.8, ["#6b4a2e", "#2c3c8c", "#8f3f3a", "#c9a24a"][i % 4]);
      k.beam("plain", [x, y + 0.8, z], [x * 0.7, 6.5, zc + (z - zc) * 0.7], 0.03, "#c9a56a", 3);
    }
  } else if (id === "library") {
    // The Tightrope Library: books hung on lines between tall posts, hundreds of them, in every colour.
    const posts: [number, number][] = [[-W / 2, zc - W / 2], [W / 2, zc - W / 2], [W / 2, zc + W / 2], [-W / 2, zc + W / 2]];
    for (const [x, z] of posts) k.beam("plain", [x, 0, z], [x, 9, z], 0.18, WOOD[2], 6);
    for (let row = 0; row < 4; row++)
      for (let side = 0; side < 4; side++) {
        const [a, b] = [posts[side], posts[(side + 1) % 4]];
        const y = 2.4 + row * 1.8;
        k.beam("plain", [a[0], y, a[1]], [b[0], y, b[1]], 0.03, "#c9a56a", 3);
        for (let i = 1; i < 10; i++) {
          const [x, z] = [a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10];
          k.box("plain", x, y - 0.75, z, 0.32, 0.7, 0.24, CLOTH[(i + row * 3 + side) % CLOTH.length]);
        }
      }
  } else if (id === "observatory") {
    // The Observatory of Down: a domed tower whose great telescope points down, at the fog.
    k.drum("plain", 0, 0, zc, W / 2, 6, 14, "#b98a64");
    k.dome("plain", 0, 6, zc, W / 2 + 0.3, W / 2, "#7f8a96", 18);
    k.tube("plain", [[0, 7.5, zc + W * 0.2], [0, 5.5, zc + W / 2 + 3], [0, 2.4, zc + W / 2 + 6]], [0.9, 0.8, 1.15], "#9a7a3a", 12);
    k.hoop("plain", 0, 2.4, zc + W / 2 + 6, 1.15, 0.12, "#3a3a3a", true, 14);
  } else if (id === "bell") {
    // The Bell That Is Not Rung: a huge bell in a frame of beams, its clapper tied fast with rope.
    k.beam("plain", [-W / 2, 0, zc], [-W / 2, 8, zc], 0.3, WOOD[2], 6);
    k.beam("plain", [W / 2, 0, zc], [W / 2, 8, zc], 0.3, WOOD[2], 6);
    k.beam("plain", [-W / 2 - 0.4, 8, zc], [W / 2 + 0.4, 8, zc], 0.35, WOOD[2], 6);
    k.lathe("plain", 0, 2.2, zc, [[W * 0.36, 0], [W * 0.33, 0.6], [W * 0.24, 3.2], [W * 0.18, 5.2], [0, 5.6]], 20, "#a87a3a");
    for (let i = 0; i < 4; i++) k.beam("plain", [0, 2.6, zc], [(i % 2 ? 1 : -1) * W * 0.36, 2.2 + (i < 2 ? 0 : 3), zc + (i < 2 ? 0.4 : -0.4)], 0.06, "#c9a56a", 3);
  } else if (id === "sulking") {
    // The Sulking Perch: a great ring of logs open to the sky, for dragons who lost a match, with a sign that says nothing.
    for (let i = 0; i < 14; i++) {
      const [a, b] = [(i / 14) * TAU, ((i + 1) / 14) * TAU];
      const R = W * 0.38;
      k.beam("plain", [sin(a) * R, 1 + (i % 2) * 0.5, zc + cos(a) * R], [sin(b) * R, 1 + ((i + 1) % 2) * 0.5, zc + cos(b) * R], 0.45, WOOD[i % 3], 6);
    }
    k.beam("plain", [W / 2 + 1, 0, zc], [W / 2 + 1, 3, zc], 0.1, WOOD[0], 4);
    signBoard(k, "Nothing", W / 2 + 1, 3.4, zc, 1.6, 0.8, "#e8e0d0", "#2a1a10", false, true);
  } else if (id === "nursery") {
    // The Nursery Chimney: a tall chimney with forty young phoenixes round its top, and the keeper's little hut.
    k.tube("plain", [[0, 0, zc], [0, 16, zc]], [W * 0.3, W * 0.22], "#8a5a42", 12);
    k.drum("plain", 0, 16, zc, W * 0.24, 0.8, 12, "#1e1814");
    // Not a bare tower (stranger, 28 Dec): courses of darker brick, iron bands, soot down from the top, roost ledges with
    // perches and nest baskets at three heights, the keeper's ladder up the side to a platform under the rim.
    const rAt = (y: number) => W * 0.3 - (W * 0.08 * y) / 16;
    for (let y = 1.2; y < 16; y += 1.2) k.hoop("plain", 0, y, zc, rAt(y) + 0.02, 0.06, y % 3.6 < 1.3 ? "#3a3a3a" : "#6a4232", false, 12);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      k.quad("plain", [[sin(a - 0.12) * (rAt(16) + 0.03), 16, zc + cos(a - 0.12) * (rAt(16) + 0.03)], [sin(a + 0.12) * (rAt(16) + 0.03), 16, zc + cos(a + 0.12) * (rAt(16) + 0.03)], [sin(a + 0.08) * (rAt(10) + 0.03), 10 + dice(s + i) * 2, zc + cos(a + 0.08) * (rAt(10) + 0.03)], [sin(a - 0.08) * (rAt(10) + 0.03), 10 + dice(s + i) * 2, zc + cos(a - 0.08) * (rAt(10) + 0.03)]], "#2a1e1a");
    }
    for (const y of [5, 9, 13]) {
      k.hoop("plain", 0, y, zc, rAt(y) + 0.5, 0.12, WOOD[2], false, 14);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + y;
        const [x, z] = [sin(a) * (rAt(y) + 0.6), zc + cos(a) * (rAt(y) + 0.6)];
        k.beam("plain", [sin(a) * rAt(y), y, zc + cos(a) * rAt(y)], [sin(a) * (rAt(y) + 1.2), y + 0.1, zc + cos(a) * (rAt(y) + 1.2)], 0.06, WOOD[0], 4);
        if (i % 2) k.lathe("plain", x, y + 0.05, z, [[0.15, 0], [0.4, 0.15], [0.35, 0.3]], 7, "#c9a85a");
      }
    }
    const la = Math.PI * 0.8;
    for (const u of [-0.3, 0.3]) k.beam("plain", [sin(la) * (rAt(0) + 0.2) + cos(la) * u, 0, zc + cos(la) * (rAt(0) + 0.2) - sin(la) * u], [sin(la) * (rAt(15) + 0.2) + cos(la) * u, 15, zc + cos(la) * (rAt(15) + 0.2) - sin(la) * u], 0.04, WOOD[0], 4);
    for (let y = 0.5; y < 15; y += 0.5) {
      const r = rAt(y) + 0.2;
      k.beam("plain", [sin(la) * r + cos(la) * -0.3, y, zc + cos(la) * r - sin(la) * -0.3], [sin(la) * r + cos(la) * 0.3, y, zc + cos(la) * r - sin(la) * 0.3], 0.03, WOOD[1], 3);
    }
    k.lathe("plain", 0, 14.6, zc, [[rAt(15) + 0.05, 0], [rAt(15) + 1.3, 0], [rAt(15) + 1.3, 0.12], [rAt(15) + 0.05, 0.12]], 14, WOOD[2], 1);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU * 3;
      const [x, y, z] = [sin(a) * (W * 0.3 + 0.6 + (i % 3) * 0.4), 14 + (i % 5) * 0.9, zc + cos(a) * (W * 0.3 + 0.6 + (i % 3) * 0.4)];
      glow.ball("glow", ...world(x, y, z), 0.22, ["#ff8a2a", "#ffc23a", "#ff5a1a"][i % 3], 5);
    }
    lamps.push({ x: world(0, 16, zc)[0], y: world(0, 16, zc)[1], z: world(0, 16, zc)[2], r: 20, colour: new THREE.Color("#ff8a3a"), power: 0.3 });
    // the keeper's hut between the door and the chimney, well on the crown (audit A19: it hung past the rim)
    // a round hut of hide on a timber ring, its smoke-hole and stovepipe, the keeper's washing to the chimney
    k.lathe("plain", W * 0.18, 0, -W * 0.18, [[1.25, 0], [1.25, 1.5], [1.4, 1.55], [0.25, 2.6]], 10, ["#b08a5a", "#8a5a3a", "#8a5a3a"]);
    k.box("plain", W * 0.18, 0, -W * 0.18 + 1.2, 0.8, 1.35, 0.1, DARK);
    k.tube("plain", [[W * 0.18 + 0.4, 2.0, -W * 0.18 - 0.3], [W * 0.18 + 0.4, 3.2, -W * 0.18 - 0.3]], 0.08, "#b87333", 6);
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) / 4;
      const [x, z] = [mix(W * 0.18, 0, t), mix(-W * 0.18, zc, t)];
      k.quad("plain", [[x - 0.2, 1.4, z], [x + 0.2, 1.4, z], [x + 0.2, 2.1, z], [x - 0.2, 2.1, z]], pick(CLOTH, s + i));
    }
    k.beam("plain", [W * 0.18, 2.1, -W * 0.18], [0, 2.2, zc], 0.02, "#e8dcc0", 3);
  } else if (h.id === "stop:table" && h.floors === 1) {
    // The Long Table down the street under the Ribs (homes.ts, audit A27): one table along the middle of the street,
    // following it as it falls from rib to rib, benches both sides with a cushion at every place and one laid in gold for
    // the stranger, bowls and jugs, lanterns from above, the sign at the near end. No walls: the street is the hall.
    const path = tablePath(h);
    // in a person's measure here (life, 28 Dec: a grown-up is 0.85 tall): table top 0.4, bench 0.22
    const top = 0.4;
    let at = 0;
    for (let j = 0; j + 1 < path.length; j++) {
      const [a, b] = [path[j], path[j + 1]];
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      for (let u = 0.4; u < len - 0.2; u += 0.9, at++) {
        const f = u / len;
        const [x, y, z] = [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)];
        k.box("plain", x, y + top - 0.04, z, 0.55, 0.04, 0.92, "#7a4c2c");
        if (at % 3 === 0) for (const lx of [-0.22, 0.22]) k.box("plain", x + lx, y, z, 0.05, top - 0.04, 0.05, "#4e3020");
        k.drum("plain", x + (at % 2 ? 0.13 : -0.13), y + top, z, 0.07, at % 3 ? 0.04 : 0.15, 6, at % 3 ? "#c08a5a" : "#8a4a2a");
        for (const side of [-1, 1]) {
          k.box("plain", x + side * 0.55, y + 0.19, z, 0.2, 0.03, 0.92, "#8c5a34");
          if (at % 3 === 0) k.box("plain", x + side * 0.55, y, z, 0.16, 0.19, 0.04, "#4e3020");
          k.box("plain", x + side * 0.55, y + 0.22, z, 0.18, 0.03, 0.4, at % 11 === 5 && side > 0 ? "#e0b040" : pick(["#b3214a", "#2c3c8c", "#2f9e8f", "#d8c4a0"], s + at * 1.3 + side));
        }
        // The street's other half is the kitchen of the Table (stranger, 28 Dec: half the street stood empty): every
        // third place a hearth of stones with a kettle on its tripod, and between them serving trestles with bread,
        // jugs and baskets, barrels and crates of what is to be eaten; they stand 3.2 out from the table, on one side
        // then the other, so the walk beside the benches stays free.
        {
          const sd = Math.floor(at / 3) % 2 ? 1 : -1;
          const xs = x + sd * 3.2;
          if (at % 3 === 1) {
            k.hoop("plain", xs, y + 0.08, z, 0.42, 0.1, "#7a6a5a", false, 8);
            glow.ball("glow", ...world(xs, y + 0.12, z), 0.22, "#ff6a1a", 6, 0.45);
            for (let i = 0; i < 3; i++) k.beam("plain", [xs + sin(i * 2.1) * 0.5, y, z + cos(i * 2.1) * 0.5], [xs, y + 1.35, z], 0.03, "#4e3020", 4);
            k.beam("plain", [xs, y + 1.35, z], [xs, y + 0.85, z], 0.012, "#3a3430", 3);
            k.lathe("plain", xs, y + 0.45, z, [[0.001, 0], [0.22, 0.04], [0.26, 0.24], [0.16, 0.4]], 8, "#b87333");
            k.ball("plain", xs + 0.06, y + 1.1, z, 0.17, "#eeeae4", 5);
          } else if (at % 3 === 2) {
            k.box("plain", xs, y + 0.42, z, 0.5, 0.04, 0.85, "#8a5d38");
            for (const dz of [-0.35, 0.35]) k.box("plain", xs, y, z + dz, 0.45, 0.42, 0.04, "#5e3c24");
            k.drum("plain", xs - 0.1, y + 0.46, z - 0.2, 0.08, 0.18, 6, "#a8583a");
            k.ball("plain", xs + 0.1, y + 0.52, z + 0.15, 0.1, "#d8a860", 6, 0.6);
            k.lathe("plain", xs + 0.1, y + 0.46, z - 0.25, [[0.06, 0], [0.12, 0.08], [0.11, 0.1]], 6, "#c9a85a");
            k.drum("plain", xs + sd * 0.75, y, z + 0.3, 0.2, 0.42, 7, "#6b4a2e");
            k.box("plain", xs + sd * 0.75, y, z - 0.3, 0.38, 0.3, 0.38, "#a87a4a");
          }
        }
        if (at % 5 === 2) {
          k.beam("plain", [x, y + 3.2, z], [x, y + 2.3, z], 0.02, "#3a3430", 3);
          glow.ball("glow", ...world(x, y + 2.15, z), 0.16, "#ffb258", 6);
          if (at % 15 === 2) lamps.push({ x: world(x, y + 2.2, z)[0], y: world(x, y + 2.2, z)[1], z: world(x, y + 2.2, z)[2], r: 10, colour: new THREE.Color("#ff9a48"), power: 0.2 });
        }
      }
    }
    signBoard(k, "The Long Table", 0, 1.8, 0.3, 1.9, 0.7, "#c9a46a", "#5a2a16", false, true);
    k.box("plain", 0, 0, 0.3, 0.08, 1.5, 0.08, "#4e3020");
  } else if (h.id.startsWith("stop:")) {
    // A stop of the eggline: its own outside by its trade, standing on the floors rooms has inside (stophouse.ts, rules
    // lane, stage 3).
    stopHouse(k, h, glow, lamps, world);
  } else if (id === "last-tent") {
    // The Last Tent: the caravan's first, patched so often that it is all patches, every one another cloth.
    const patches = Array.from({ length: 12 }, (_, i) => CLOTH[(i * 5 + 3) % CLOTH.length]);
    const prof: [number, number][] = [[W / 2, 0], [W * 0.46, 1.2], [W * 0.25, W * 0.5], [0.08, W * 0.75]];
    k.lathe("plain", 0, 0, zc, prof, 12, patches);
    // Patches over patches, each a cloth of its own, sewn on all over the cone (audit A20: three plain bands showed).
    for (let i = 0; i < 46; i++) {
      const a = dice(s + i * 1.3) * TAU;
      const t = 0.08 + dice(s + i * 2.1) * 0.8;
      const y = t * W * 0.75;
      const r = (y < 1.2 ? W / 2 - (W / 2 - W * 0.46) * (y / 1.2) : y < W * 0.5 ? W * 0.46 - (W * 0.21 * (y - 1.2)) / (W * 0.5 - 1.2) : W * 0.25 - ((W * 0.25 - 0.08) * (y - W * 0.5)) / (W * 0.25)) + 0.06;
      const [ox, oz] = [sin(a), cos(a)];
      const [sx, sz] = [cos(a), -sin(a)];
      const h = 0.5 + dice(s + i) * 0.7;
      const P = (u: number, v: number): [number, number, number] => [ox * r + sx * u, y + v, zc + oz * r + sz * u];
      k.quad("plain", [P(-h, -h * 0.6), P(h, -h * 0.6), P(h * 0.8, h * 0.6), P(-h * 0.8, h * 0.6)], CLOTH[(i * 3 + 1) % CLOTH.length]);
    }
    // its door at the foot of the cloth, on the crown
    k.box("plain", 0, 0, zc + W * 0.47, 1.2, 2, 0.2, DARK);
  }
}
export function fronts(k: Kit, glow: Kit, lamps: Shine[], homes: readonly HomeSpec[]) {
  for (const h of homes) {
    if (h.build === "bone" || h.build === "skull" || h.id.startsWith("tent:")) continue;
    const seedSill = h.seedSill ?? h.sill;
    const s = seedSill[0] * 0.37 + seedSill[2] * 0.11;
    const [c, n] = [cos(h.face), sin(h.face)];
    // Local to world, for lights (Kit.at turns what is drawn inside it the same way).
    const world = (x: number, y: number, z: number): [number, number, number] => [h.sill[0] + x * c + z * n, h.sill[1] + y, h.sill[2] - x * n + z * c];
    k.at(h.sill[0], h.sill[1], h.sill[2], h.face, () => {
      if (h.place) place(k, h, s, world, glow, lamps);
      else if (h.build === "carved" || h.build === "leaner" || h.build === "nod") carved(k, h, s, world, glow, lamps);
      else if (h.build === "kettle") kettle(k, h, s, world, glow, lamps);
      else if (h.build === "bell") bell(k, h, s, world, glow, lamps);
      else if (h.build === "rookery") rookery(k, h, s, world, glow, lamps);
      else if (h.build === "tent") peaked(k, h, s);
      else if (h.build === "hung") cabin(k, h, s, world, glow, lamps);
    });
  }

}

/** The Long Table's line in its own frame: the street under the Ribs from the sill on, as far as the house is deep. */
function tablePath(h: HomeSpec): V3[] {
  const [c, n] = [cos(h.face), sin(h.face)];
  const local = (p: readonly number[]): V3 => {
    const [dx, dz] = [p[0] - h.sill[0], p[2] - h.sill[2]];
    return [dx * c - dz * n, p[1] - h.sill[1], dx * n + dz * c];
  };
  const path: V3[] = [];
  const far0 = RIB_STREET.map((p) => Math.hypot(p[0] - h.sill[0], p[2] - h.sill[2]));
  const i0 = far0.indexOf(Math.min(...far0));
  const dir = i0 > RIB_STREET.length / 2 ? -1 : 1;
  for (let i = i0; i >= 0 && i < RIB_STREET.length; i += dir) {
    const p = local(RIB_STREET[i]);
    if (-p[2] > h.deep + 0.5) break;
    path.push(p);
  }
  return path;
}
/**
 * The Long Table's places for life (review 15: 40 or more guests at noon and at dusk): where each sits on the benches,
 * in the world, facing the table, the same 0.9 apart the table is laid with; the stranger's place (gold) is marked.
 */
export function longTableSeats(h: HomeSpec): { at: [number, number, number]; face: number; stranger: boolean }[] {
  const path = tablePath(h);
  const [c, n] = [cos(h.face), sin(h.face)];
  const world = (x: number, y: number, z: number): [number, number, number] => [h.sill[0] + x * c + z * n, h.sill[1] + y, h.sill[2] - x * n + z * c];
  const out: { at: [number, number, number]; face: number; stranger: boolean }[] = [];
  let at = 0;
  for (let j = 0; j + 1 < path.length; j++) {
    const [a, b] = [path[j], path[j + 1]];
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    for (let u = 0.4; u < len - 0.2; u += 0.9, at++) {
      const f = u / len;
      const [x, y, z] = [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)];
      for (const side of [-1, 1]) {
        const p = world(x + side * 0.55, y + 0.23, z);
        const t = world(x, y, z);
        out.push({ at: p, face: Math.atan2(t[0] - p[0], t[2] - p[2]), stranger: at % 11 === 5 && side > 0 });
      }
    }
  }
  return out;
}

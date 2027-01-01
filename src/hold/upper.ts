/** The places of Northbod and Northhead, each in its own directions: right is x, out to the plain is z. */
import * as THREE from "three";
import { choose, dice, mix, type P3 } from "./base";
import { ARCADE, BARE, Kit, SHOP, TALL, WINDOWS, type V3 } from "./kit";
import { BASALT, BONE, COLD, column, COPPER, horn, IRON, LARCH, PATINA, ROSE, shade, shard } from "./rock";
import { PLUMES } from "./sky";
import { barrel as vault, door, steep } from "./town";
import { LENS } from "./castle";
import { teethOf, type Wheel } from "./train";
import { banner, barrel, bench, bundle, crate, hall, lampstand, pool, post, rail, ring, round, stage, type Place } from "./works";

const PALE = "#cfd6de";
const GILT = "#e0b060";
const steam = (k: Kit, p: V3, size = 1.6, alpha = 0.3) => PLUMES.push({ at: k.to(p) as P3, size, alpha, kind: 1 });
const colonnade = (k: Kit, pts: readonly V3[], h: number, r: number, col: string, cap: string) => {
  for (const [x, y, z] of pts) {
    k.lathe("stone", x, y, z, [[r * 1.5, 0], [r * 1.5, 0.16], [r, 0.26], [r * 0.84, h - 0.3], [r * 1.5, h], [0, h]], 8, col);
    k.hoop("gold", x, y + h - 0.32, z, r * 1.05, 0.035, cap, false, 8);
  }
};

// ── The Pit: an arena cut into the side of the mountain ──────────────
const RAKE = 7;
const arena: Place = {
  draw(k) {
    k.folk = 0;
    const c = "#747b88";
    const mid = -2.4;
    // Seven rows of rock, three quarters of the way round, and higher where it was cut out of the cliff.
    // The rows leave a gap at the front as wide as the gatehouse, so its halls stand outside the bowl, not in its rows.
    const [a0, a1] = [0.58, Math.PI * 2 - 0.58];
    const N = 40;
    for (let i = 0; i < RAKE; i++) {
      const [r0, r1] = [5.8 + i * 0.86, 5.8 + (i + 1) * 0.86];
      const y = 1.5 + i * 0.72;
      for (let j = 0; j < N; j++) {
        const [a, b] = [mix(a0, a1, j / N), mix(a0, a1, (j + 1) / N)];
        const P = (t: number, r: number, h: number): V3 => [Math.sin(t) * r, h, mid + Math.cos(t) * r];
        const stair = j % 8 === 4;
        const col = shade(stair ? "#9aa0aa" : c, 0.9 + ((i + j) % 2) * 0.08 + dice(i * 41 + j) * 0.08);
        k.quad("stone", [P(a, r0, y), P(b, r0, y), P(b, r1, y), P(a, r1, y)], col);
        k.quad("stone", [P(b, r0, y - 0.72 - (i ? 0 : 0.8)), P(a, r0, y - 0.72 - (i ? 0 : 0.8)), P(a, r0, y), P(b, r0, y)], shade(col, 0.72));
        if (stair) k.quad("stone", [P(a, r0 - 0.4, y - 0.36), P(b, r0 - 0.4, y - 0.36), P(b, r0, y - 0.36), P(a, r0, y - 0.36)], "#aab0ba");
        if (i === RAKE - 1) {
          k.quad("stone", [P(a, r1, -2), P(b, r1, -2), P(b, r1, y + 0.7), P(a, r1, y + 0.7)], shade(BASALT[2], 0.9 + dice(j) * 0.2));
          k.quad("stone", [P(b, r1, y), P(a, r1, y), P(a, r1, y + 0.7), P(b, r1, y + 0.7)], shade(BASALT[2], 1.1));
        }
      }
    }
    for (const e of [a0, a1]) {
      const s = Math.sin(e) > 0 ? 1 : -1;
      const pts: V3[] = [];
      const P = (r: number, h: number): V3 => [Math.sin(e) * r, h, mid + Math.cos(e) * r];
      for (let i = 0; i < RAKE; i++) pts.push(P(5.8 + i * 0.86, 1.5 + i * 0.72), P(5.8 + (i + 1) * 0.86, 1.5 + i * 0.72));
      const all: V3[] = [P(5.8, -0.2), ...pts, P(5.8 + RAKE * 0.86, -0.2)];
      k.lid("stone", s > 0 ? all : all.reverse(), shade(c, 0.86));
      bundle(k, Math.sin(e) * 12.2, -0.5, mid + Math.cos(e) * 12.2, 0.8, 8.6, s + 3);
      banner(k, Math.sin(e) * 12.2, 7.4, mid + Math.cos(e) * 12.2 + 0.9, 1, 3.4, "#2f7f86");
    }
    // The coping along the top of the bowl's outer wall: one stone deep, too narrow to sit on.
    {
      const [r1, r2, top] = [5.8 + RAKE * 0.86, 5.8 + RAKE * 0.86 + 0.6, 1.5 + (RAKE - 1) * 0.72 + 0.7];
      for (let j = 0; j < N; j++) {
        const [a, b] = [mix(a0, a1, j / N), mix(a0, a1, (j + 1) / N)];
        const P = (t: number, r: number, h: number): V3 => [Math.sin(t) * r, h, mid + Math.cos(t) * r];
        const col = shade(BASALT[2], 1.15 + dice(j * 7) * 0.1);
        k.quad("stone", [P(a, r1, top + 0.5), P(b, r1, top + 0.5), P(b, r2, top + 0.5), P(a, r2, top + 0.5)], col);
        k.quad("stone", [P(b, r2, top - 0.4), P(a, r2, top - 0.4), P(a, r2, top + 0.5), P(b, r2, top + 0.5)], shade(col, 0.8));
        k.quad("stone", [P(a, r2, top - 0.4), P(b, r2, top - 0.4), P(b, r1, top - 0.4), P(a, r1, top - 0.4)], shade(col, 0.6));
        k.quad("stone", [P(a, r1, top + 0.5), P(a, r1, top), P(b, r1, top), P(b, r1, top + 0.5)], shade(col, 0.9));
      }
    }
    // Teeth of the rock along the rim, tallest at the back.
    for (let j = 0; j < 46; j++) {
      const a = mix(a0 + 0.1, a1 - 0.1, j / 45);
      const back = (1 - Math.cos(a)) / 2;
      // Each stands on the coping of the bowl's outer wall: none hangs before the wall, and none stands on the ground
      // round the bowl, where people walk.
      const r = 5.8 + RAKE * 0.86 + 0.3;
      const rim = 1.5 + (RAKE - 1) * 0.72 + 0.7;
      horn(k, [Math.sin(a) * r, rim + 0.45, mid + Math.cos(a) * r], a, 0.3, 2.2 + back * 4.6 + dice(j * 3) * 1.6, 0.2, shade(BASALT[j % 5], 1.05));
    }
    // The sand, with the ring worn in it where they walk round one another.
    k.lathe("plain", 0, 0.02, mid, [[5.8, -0.5], [5.8, 0.1], [0, 0.1]], 32, "#d0b88c");
    k.hoop("plain", 0, 0.12, mid, 3.1, 0.05, "#a8905f", false, 32);
    // The lord's box, and below it the doors the fighters come out of. It stands on a block of the rock, cut square
    // through the seats with the doors in its face: a hall of carved stone with arches, a loggia of four columns before
    // it on the block's edge with a balustrade between them, and a roof of copper with thickness over both.
    k.folk = 1;
    const carved = "#c9c2b6";
    k.box("stone", 0, -0.5, mid - 7.2, 5.6, 2.02, 3.44, shade(BASALT[2], 1.15));
    k.box("stone", 0, 1.45, mid - 5.6, 5.8, 0.16, 0.3, shade(carved, 1.05));
    hall(k, 0, 1.5, mid - 7.6, 5, 3.6, 2.6, carved, ARCADE);
    // A dais in the loggia, so that whoever stands at the balustrade shows from the waist up over it; behind the lord's
    // place a hanging of the house's red with a gold border on the hall's front.
    k.box("stone", 0, 1.52, mid - 6.085, 4.9, 0.3, 0.43, shade(carved, 0.98));
    k.box("plain", 0, 1.95, mid - 6.27, 1.3, 2.3, 0.04, "#7a2f3a");
    k.box("gold", 0, 1.95, mid - 6.25, 1.42, 0.08, 0.03, "#e0b060");
    k.box("gold", 0, 4.17, mid - 6.25, 1.42, 0.08, 0.03, "#e0b060");
    for (const x of [-0.68, 0.68]) k.box("gold", x, 1.95, mid - 6.25, 0.06, 2.3, 0.03, "#e0b060");
    for (const x of [-2.2, -0.75, 0.75, 2.2]) {
      k.lathe("stone", x, 1.6, mid - 5.75, [[0.26, 0], [0.26, 0.2], [0.16, 0.32], [0.14, 3.1], [0.24, 3.3], [0.24, 3.5]], 8, shade(carved, 1.08));
    }
    for (const x of [-1.5, 0, 1.5]) {
      k.box("stone", x, 1.61, mid - 5.75, 1.2, 0.12, 0.22, shade(carved, 1.1));
      for (let i = 0; i < 4; i++) k.lathe("stone", x - 0.42 + i * 0.28, 1.73, mid - 5.75, [[0.06, 0], [0.09, 0.2], [0.05, 0.42], [0.07, 0.5]], 6, carved);
      k.box("stone", x, 2.23, mid - 5.75, 1.25, 0.1, 0.26, shade(carved, 1.12));
    }
    k.box("stone", 0, 5.1, mid - 6.95, 5.9, 0.42, 3.75, shade(carved, 0.95));
    k.at(0, 5.52, mid - 6.95, Math.PI / 2, () => {
      const [w, h, d, over, flare] = [3.75, 2.1, 5.9, 0.3, 0.22];
      steep(k, "metal", 0, w, h, d, PATINA, shade(carved, 0.9), { over, boards: COPPER });
      // Snow lies on it, but the copper shows: a roll along the ridge and standing seams down the slopes, whose sides
      // stay bare; at the eaves the snow ends in a soft rounded lip, and icicles hang under it.
      const D = d / 2 + over;
      k.beam("gold", [0, h + 0.05, -D], [0, h + 0.05, D], 0.1, COPPER, 6);
      // A pennant of the house on a pole at the ridge's end.
      const pz = D - 0.25;
      k.beam("metal", [0, h, pz], [0, h + 1.9, pz], 0.04, IRON, 5);
      k.ball("gold", 0, h + 1.93, pz, 0.07, COPPER, 6);
      const flag: V3[] = [[0, h + 1.85, pz], [1.3, h + 1.6, pz + 0.12], [1.3, h + 1.56, pz + 0.12], [0, h + 1.35, pz]];
      k.quad("plain", flag as [V3, V3, V3, V3], "#7a2f3a");
      k.quad("plain", [...flag].reverse() as [V3, V3, V3, V3], "#7a2f3a");
      const line: V3[] = [[0, h], [w * 0.27, h * 0.44], [w / 2 + 0.02, 0.04], [w / 2 + over, -flare]].map(([x, y]) => [x, y + 0.05, 0]);
      for (const s of [-1, 1]) {
        for (let z = -D + 0.35; z < D - 0.2; z += 0.58)
          for (let i = 0; i < 3; i++) k.beam("gold", [s * line[i][0], line[i][1], z], [s * line[i + 1][0], line[i + 1][1], z], 0.035, COPPER, 4);
        const ex = s * (w / 2 + over - 0.04);
        k.beam("plain", [ex, -flare + 0.06, -D + 0.05], [ex, -flare + 0.06, D - 0.05], 0.09, "#eef2f7", 6);
        for (let i = 0, z = -D + 0.2; z < D - 0.1; i++, z += 0.18 + dice(i * 3.1 + s) * 0.3)
          shard(k, [ex, -flare - 0.01, z], [0, -1, 0], 0.18 + dice(i * 7.7 + s * 2) ** 2 * 0.55, 0.035 + dice(i * 1.9) * 0.02, "#d4ecf6");
      }
    });
    banner(k, 0, 5.05, mid - 5.02, 1.3, 1.9, "#7a2f3a");
    for (const x of [-1.4, 1.4]) {
      k.box("metal", x, 0, mid - 5.44, 1.5, 1.4, 0.12, "#3a3f48");
      for (let i = 0; i < 5; i++) k.beam("metal", [x - 0.6 + i * 0.3, 0, mid - 5.34], [x - 0.6 + i * 0.3, 1.4, mid - 5.34], 0.035, IRON, 4);
    }
    // The gatehouse one comes in by: fighters to the left, everybody else to the right.
    const g = 8.6;
    k.box("stone", 0, -1.6, g, 9.6, 1.9, 3.6, shade(c, 0.8));
    for (const s of [-1, 1]) {
      hall(k, s * 3.15, 0.3, g, 2.5, 5.2, 3, PALE, WINDOWS, 0.94);
      k.box("stone", s * 3.15, 5.5, g, 2.8, 0.4, 3.3, shade(PALE, 1.1));
      k.lathe("metal", s * 3.15, 5.9, g, [[1.7, 0], [0.9, 0.9], [0, 2.4]], 6, PATINA);
      lampstand(k, s * 1.5, 0, g + 2.2, "#ffc48a", 1.9);
    }
    hall(k, 0, 3.6, g, 4, 2.4, 2.6, shade(PALE, 0.94), TALL);
    k.box("stone", 0, 6, g, 4.4, 0.36, 3, shade(PALE, 1.12));
    for (const [i, t] of [-1.2, -0.4, 0.4, 1.2].entries()) horn(k, [t, 6.3, g], 0, 0.3, 1.5 + (i % 3 ? 0.7 : 0), 0, BASALT[2]);
    k.at(-3.3, 0, g + 1.5, 0, () => door(k, 0, 0, "human", 2, 0.3, 1.3));
    k.at(3.3, 0, g + 1.5, 0, () => door(k, 0, 0, "elf", 2, 0.3, 1.1));
  },
};

// ── The Steaming Halls ───────────────────────────────────────────────
const baths: Place = {
  draw(k) {
    k.folk = 4;
    const c = PALE;
    k.box("stone", 0, -1.6, -5, 15, 1.95, 7.4, "#98a2b0");
    hall(k, 0, 0.35, -5.4, 13.6, 4.6, 5.8, c, TALL);
    k.box("stone", 0, 4.95, -5.4, 14.1, 0.36, 6.3, shade(c, 1.12));
    // A long roof of glass on ribs like the keel of a boat turned over.
    k.at(0, 5.3, -5.4, Math.PI / 2, () => vault(k, "glass", 0, 5.4, 2.6, 13.2, "#c4ecf0", "#dfe8f0"));
    round(k, 0, 5.3, -5.4, 2.6, 4.4, 12, shade(c, 1.06), TALL);
    k.lathe("stone", 0, 9.7, -5.4, [[2.6, 0], [3, 0.24], [3, 0.5], [0, 0.5]], 12, shade(c, 1.14));
    k.dome("glass", 0, 10.2, -5.4, 2.7, 2.6, "#bfe8ff", 16);
    for (let i = 0; i < 6; i++) k.tube("gold", Array.from({ length: 6 }, (_, j): V3 => [Math.sin(i * 1.047) * 2.72 * Math.cos(j * 0.314), 10.2 + 2.62 * Math.sin(j * 0.314), -5.4 + Math.cos(i * 1.047) * 2.72 * Math.cos(j * 0.314)]), 0.06, GILT, 5);
    shard(k, [0, 12.7, -5.4], [0, 1, 0], 1.8, 0.2, COLD);
    door(k, 0, -2.5, "elf", 2, 0.35, 1.7);
    // Pools one below the other, each spilling into the next, the hottest at the top.
    const pools: [number, number, number, number][] = [[0, 2.1, 0.6, 1.7], [-3.5, 1.4, 2.4, 1.9], [3.5, 1.4, 2.4, 1.9], [0, 0.6, 4.9, 2.8]];
    for (const [x, y, z, r] of pools) {
      k.lathe("stone", x, -0.6, z, [[r + 0.5, 0], [r + 0.42, y + 0.6 - 0.35], [0, y + 0.25]], 14, "#a8b2c0");
      pool(k, x, y - 0.35, z, r, shade(c, 1.05), 14, 0.5);
      steam(k, [x, y + 0.4, z], 2 + r * 0.3, 0.34);
      steam(k, [x + r * 0.5, y + 0.3, z - 0.4], 1.6, 0.26);
    }
    for (const s of [-1, 1]) {
      k.tube("water", [[s * 1.7, 2.1, 1], [s * 2.05, 2.05, 1.3], [s * 2.2, 1.45, 1.6]], [0.34, 0.32, 0.4], "#a8ece8", 6);
      k.tube("water", [[s * 2.6, 1.4, 3.9], [s * 2.3, 1.3, 4.1], [s * 2.1, 0.7, 4.3]], [0.36, 0.34, 0.42], "#a8ece8", 6);
      colonnade(k, [[s * 6.6, 0, -1.4], [s * 6.6, 0, 1], [s * 6.6, 0, 3.4]], 3.2, 0.24, c, GILT);
      k.box("stone", s * 6.6, 3.2, 1, 0.7, 0.32, 5.8, shade(c, 1.1));
      k.quad("plain", [[s * 6.6, 3.1, -1], [s * 6.6, 3.1, 0.8], [s * 6.5, 0.9, 0.7], [s * 6.5, 0.9, -0.9]], s > 0 ? "#8a3a6a" : "#2f7f86");
      bench(k, s * 5.6, 0, 5.6, 1.6, -s * 0.8, "#c8d0dc");
    }
  },
};

// ── The Perch: where flying boats come down ──────────────────────────
/** Its three decks: how high over the place, how far out and which way, and how wide. The flyers come down on these. */
export const DECKS = [
  { y: 9.2, turn: 0.55, out: 4.4, r: 2.7 },
  { y: 11.6, turn: -1.55, out: 4.4, r: 2.6 },
  { y: 14, turn: 2.75, out: 4.2, r: 2.5 },
] as const;
const landing: Place = {
  draw(k) {
    k.folk = 3;
    const c = "#c08a58";
    k.lathe("stone", 0, -1.6, 0, [[4.4, 0], [4.4, 1.95], [0, 1.95]], 12, "#98938c");
    round(k, 0, 0.35, 0, 3.7, 3.4, 12, "#c8b498", SHOP);
    k.lathe("gold", 0, 3.7, 0, [[3.7, 0], [4.1, 0.2], [4.1, 0.4], [0, 0.4]], 12, COPPER);
    round(k, 0, 4, 0, 2, 11.6, 10, c, WINDOWS, 0.9);
    for (let i = 0; i < 4; i++) k.hoop("gold", 0, 5.4 + i * 2.9, 0, 2.04 - i * 0.05, 0.09, GILT, false, 16);
    // Round its neck a room of glass, where they watch the sky and the snow.
    k.lathe("gold", 0, 15.5, 0, [[1.7, 0], [2.7, 0.7], [2.7, 0.9], [0, 0.9]], 12, COPPER);
    round(k, 0, 16.4, 0, 2.3, 1.7, 12, "#d8c8a8", TALL);
    k.lathe("metal", 0, 18.1, 0, [[2.8, -0.1], [2.2, 0.4], [0.7, 1.5], [0.3, 2.6], [0, 2.7]], 12, PATINA);
    k.beam("gold", [0, 20.7, 0], [0, 22.6, 0], 0.06, GILT, 5);
    for (const d of DECKS) {
      const [s, co] = [Math.sin(d.turn), Math.cos(d.turn)];
      const at = (r: number, y: number, side = 0): V3 => [s * r + co * side, y, co * r - s * side];
      const p = at(d.out, d.y);
      // Each on struts that stand on the tower, and a way to it from a door.
      k.lathe("plain", p[0], d.y - 0.3, p[2], [[d.r * 0.94, 0], [d.r, 0.12], [d.r, 0.3], [0, 0.3]], 16, "#9a7448");
      k.hoop("gold", p[0], d.y - 0.12, p[2], d.r + 0.02, 0.09, GILT, false, 24);
      k.hoop("plain", p[0], d.y + 0.03, p[2], d.r * 0.6, 0.05, "#f0e4c8", false, 20);
      k.hoop("plain", p[0], d.y + 0.03, p[2], d.r * 0.2, 0.05, "#c8503a", false, 12);
      for (const e of [-1, 0, 1]) k.beam("metal", at(1.8, d.y - 3.4, e * 0.5), at(d.out + (e ? 0.4 : 1.6), d.y - 0.26, e * d.r * 0.62), 0.11, IRON, 5);
      k.box("glow", ...(at(1.93, d.y) as [number, number, number]), 0.7, 1.3, 0.7, "#ffcf88");
      const n = 9;
      for (let i = 0; i <= n; i++) {
        // Open where boats come in.
        const a = d.turn + Math.PI + mix(-1.5, 1.5, i / n);
        const [x, z] = [p[0] + Math.sin(a) * d.r * 0.96, p[2] + Math.cos(a) * d.r * 0.96];
        if (Math.hypot(x, z) < 2.2) continue;
        k.beam("gold", [x, d.y, z], [x, d.y + 0.5, z], 0.035, GILT, 4);
      }
      for (let i = 0; i < 6; i++) {
        const a = d.turn + mix(-1.3, 1.3, i / 5);
        shard(k, [p[0] + Math.sin(a) * d.r * 0.95, d.y, p[2] + Math.cos(a) * d.r * 0.95], [0, 1, 0], 0.4, 0.09, i % 2 ? COLD : "#ffc48a", "glow");
      }
      crate(k, ...(at(d.out - 1.2, d.y, d.r * 0.66) as [number, number, number]), 0.42);
      barrel(k, ...(at(d.out - 0.7, d.y, d.r * 0.74) as [number, number, number]), 0.18, 0.46);
    }
    // A stair winds up outside from deck to deck.
    const steps = 74;
    for (let i = 0; i < steps; i++) {
      const a = 1.4 + (i / steps) * Math.PI * 5.2;
      const y = 4.1 + (i / steps) * 10;
      const r = 2.3;
      k.at(Math.sin(a) * r, y, Math.cos(a) * r, a, () => k.box("plain", 0, -0.08, 0, 0.5, 0.08, 0.9, i % 2 ? LARCH : shade(LARCH, 1.15)));
      if (i % 3 === 0) k.beam("gold", [Math.sin(a) * 2.72, y, Math.cos(a) * 2.72], [Math.sin(a) * 2.72, y + 0.5, Math.cos(a) * 2.72], 0.025, GILT, 3);
    }
    door(k, 0, 3.6, "gnome", 2, 0.35, 1.9);
    for (let i = 0; i < 5; i++) crate(k, 4.8 + (i % 2) * 0.5, i > 3 ? 0.4 : 0, -2 + i * 0.55, 0.5);
  },
};

// ── The House of Levers: one eats while the city goes by ─────────────
/** Its platforms go round the tower. Their rims are toothed, and one upright shaft beside them turns all three. */
export const TABLES = [
  { y: 6.4, r: 5.2 },
  { y: 11.4, r: 4.5 },
  { y: 16.2, r: 3.8 },
] as const;
const STEM = 5.95;
const TOP = 19.3;
const trays: Wheel[] = [
  { id: "turbine", at: [STEM, 1.3, 0], axis: "y", r: 0.8, look: "drum", thick: 0.3, col: PATINA, power: { by: "steam", round: 1 }, pace: 0.4, rests: [-0.6, TOP - 1.3] },
  ...TABLES.flatMap((t, i): Wheel[] => [
    { id: `pinion${i}`, at: [STEM, t.y - 0.12, 0], axis: "y", r: STEM - t.r, look: "gear", from: { id: "turbine", how: "shaft" }, rests: [0.2] },
    { id: `ring${i}`, at: [0, t.y - 0.12, 0], axis: "y", r: t.r, look: "none", from: { id: `pinion${i}`, how: "mesh" }, rests: [0] },
  ]),
];
const levers: Place = {
  wheels: trays,
  draw(k) {
    k.folk = 3;
    const c = "#c98a58";
    k.lathe("stone", 0, -1.6, 0, [[5.4, 0], [5.4, 1.95], [0, 1.95]], 12, "#98938c");
    round(k, 0, 0.35, 0, 4.9, 3.6, 12, "#c8b498", SHOP);
    k.lathe("gold", 0, 3.9, 0, [[4.9, 0], [5.3, 0.2], [5.3, 0.44], [0, 0.44]], 12, COPPER);
    round(k, 0, 4.3, 0, 2.1, 15.4, 10, c, WINDOWS, 0.86);
    // Under each platform a collar that carries it, on brackets out of the wall.
    for (const t of TABLES) {
      k.lathe("gold", 0, t.y - 1.3, 0, [[1.9, 0], [t.r * 0.62, 0.72], [t.r * 0.62, 1.04], [0, 0.74]], 16, COPPER);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        k.beam("metal", [Math.sin(a) * 1.95, t.y - 2.7, Math.cos(a) * 1.95], [Math.sin(a) * t.r * 0.6, t.y - 0.6, Math.cos(a) * t.r * 0.6], 0.08, IRON, 5);
      }
    }
    // The upright shaft stands on its engine, and an arm from under the hat holds its head.
    for (const e of [-1, 1]) k.beam("metal", [1.6, TOP + 0.2, e * 0.7], [STEM, TOP, 0], 0.09, IRON, 5);
    k.box("metal", STEM, TOP - 0.16, 0, 0.7, 0.32, 0.7, COPPER);
    k.box("metal", STEM, 0, 0, 2, 0.7, 2, IRON);
    k.tube("gold", [[STEM + 0.9, 0.9, 0], [STEM + 2, 0.9, 0], [STEM + 2, 0.3, -2], [STEM + 1, 0.2, -4]], 0.16, COPPER, 7);
    steam(k, [STEM + 1, 1.9, 0.6], 0.9, 0.3);
    // The hat, and the kitchen's chimney through it.
    k.lathe("gold", 0, 19.5, 0, [[1.8, 0], [2.9, 0.4], [2.9, 0.6], [0, 0.6]], 12, COPPER);
    round(k, 0, 20.1, 0, 2.2, 1.9, 12, "#d8c8a8", TALL);
    k.lathe("metal", 0, 22, 0, [[2.9, -0.1], [2.1, 0.5], [0.8, 1.3], [0.4, 2.4], [0, 2.5]], 12, PATINA);
    k.tube("gold", [[0.8, 22.4, 0.5], [1.2, 23.6, 0.7], [1.0, 24.6, 0.6]], 0.16, COPPER, 7);
    PLUMES.push({ at: k.to([1, 24.9, 0.6]) as P3, size: 1, alpha: 0.3, kind: 0 });
    door(k, 0, 4.8, "gnome", 2, 0.35, 2);
    // The levers, a whole bank of them, before the door: everybody may pull one, and one of them does something.
    k.box("gold", -3.6, 0, 5.4, 2.6, 0.7, 0.6, COPPER);
    for (let i = 0; i < 7; i++) {
      const l = (dice(i * 3) - 0.5) * 0.7;
      k.beam("gold", [-4.6 + i * 0.34, 0.7, 5.4], [-4.6 + i * 0.34, 1.5, 5.4 + l], 0.035, GILT, 4);
      k.ball("plain", -4.6 + i * 0.34, 1.54, 5.4 + l, 0.09, choose(["#c8503a", "#2f7f86", "#e0c060"], i), 6);
    }
  },
  moves: (make, train) => {
    const group = new THREE.Group();
    const all = TABLES.map((t, i) => {
      const o = make((k) => {
        for (let j = 0, n = teethOf(t); j < n; j++) {
          const a = (j / n) * Math.PI * 2;
          k.beam("gold", [Math.sin(a) * (t.r - 0.12), -0.12, Math.cos(a) * (t.r - 0.12)], [Math.sin(a) * (t.r + 0.04), -0.12, Math.cos(a) * (t.r + 0.04)], 0.07, GILT, 3);
        }
        // The deck: a ring round the tower, with tables, lamps and a rail.
        const inner = 2.25;
        k.lathe("plain", 0, -0.24, 0, [[inner, 0], [t.r, 0], [t.r, 0.24], [inner, 0.24], [inner, 0]], 24, "#a87c50");
        k.hoop("gold", 0, -0.12, 0, t.r - 0.1, 0.11, COPPER, false, 28);
        rail(k, ring(t.r * 0.97, 0, 26), GILT, 0.48);
        const n = 7 - i;
        for (let j = 0; j < n; j++) {
          const a = (j / n) * Math.PI * 2;
          const r = (inner + t.r) / 2 + 0.25;
          const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
          k.lathe("plain", x, 0, z, [[0.18, 0], [0.05, 0.08], [0.05, 0.38], [0.42, 0.4], [0.42, 0.45], [0, 0.45]], 9, "#e8dcc4");
          k.ball("glow", x, 0.56, z, 0.06, "#ffcf88", 5);
          for (const e of [-1, 1]) k.lathe("plain", x + Math.cos(a) * e * 0.62, 0, z - Math.sin(a) * e * 0.62, [[0.14, 0], [0.16, 0.26], [0, 0.26]], 7, "#8a3a4a");
        }
        // A roof of cloth over half of it, so that one sits by turns in the sun.
        const g = 12;
        for (let j = 0; j < g / 2; j++) {
          const [a, b] = [(j / g) * Math.PI * 2, ((j + 1) / g) * Math.PI * 2];
          k.quad("plain", [[Math.sin(a) * t.r, 1.5, Math.cos(a) * t.r], [Math.sin(b) * t.r, 1.5, Math.cos(b) * t.r], [Math.sin(b) * inner, 2.2, Math.cos(b) * inner], [Math.sin(a) * inner, 2.2, Math.cos(a) * inner]], j % 2 ? "#e8dcc4" : ["#2f7f86", "#8a3a6a", "#c89a3a"][i]);
          k.beam("gold", [Math.sin(a) * t.r * 0.97, 0, Math.cos(a) * t.r * 0.97], [Math.sin(a) * t.r * 0.97, 1.52, Math.cos(a) * t.r * 0.97], 0.035, GILT, 4);
        }
      });
      o.position.y = t.y;
      group.add(o);
      return o;
    });
    const shaft = make((k) => {
      k.lathe("metal", 0, 1.3, 0, [[0.2, 0], [0.2, TOP - 1.4], [0, TOP - 1.4]], 6, "#8a929e");
      for (let y = 2.4; y < TOP - 1; y += 2.4) k.hoop("gold", 0, y, 0, 0.22, 0.05, GILT, false, 10);
    });
    shaft.position.x = STEM;
    group.add(shaft);
    return {
      group,
      move() {
        shaft.rotation.y = train.at("turbine");
        all.forEach((o, i) => (o.rotation.y = train.at(`ring${i}`)));
      },
    };
  },
};

// ── The Deep Purse ───────────────────────────────────────────────────
const vaultPlace: Place = {
  draw(k) {
    k.folk = 2;
    const c = "#a8a096";
    k.box("stone", 0, -1.6, -1.4, 10.6, 2, 9.4, shade(c, 0.8));
    hall(k, 0, 0.4, -1.6, 9.6, 5.4, 8.2, c, WINDOWS, 0.92);
    k.box("stone", 0, 5.8, -1.6, 9.4, 0.7, 8.1, shade(c, 1.18));
    hall(k, 0, 6.5, -1.8, 6.6, 3.4, 5.4, shade(c, 1.06), WINDOWS, 0.92);
    k.box("stone", 0, 9.9, -1.8, 6.6, 0.6, 5.5, shade(c, 1.2));
    k.at(0, 10.5, -1.8, 0, () => k.hip("metal", 0, 0, 0, 5.4, 2, 4.4, COPPER));
    // A round door as thick as a house wall. It opens once a day, and it takes four to do it.
    k.at(0, 2.5, 2.42, 0, () => {
      k.tube("stone", [[0, 0, -0.6], [0, 0, 0.2]], 2.5, shade(c, 1.12), 20);
      k.tube("metal", [[0, 0, -0.2], [0, 0, 0.42]], 2, "#5a616c", 24);
      k.hoop("gold", 0, 0, 0.44, 1.72, 0.09, GILT, true, 28);
      k.hoop("gold", 0, 0, 0.5, 0.62, 0.08, GILT, true, 18);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        k.beam("metal", [Math.cos(a) * 1.3, Math.sin(a) * 1.3, 0.44], [Math.cos(a) * 1.96, Math.sin(a) * 1.96, 0.44], 0.09, "#c4ccd4", 6);
        if (i % 3 === 0) k.beam("gold", [0, 0, 0.5], [Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0.5], 0.06, GILT, 5);
      }
    });
    for (const s of [-1, 1]) {
      column(k, s * 4.4, 3.2, 0, 7.6, 0.66, BASALT[2], { tilt: 0.3 });
      column(k, s * 5.4, 2.4, 0, 5.4, 0.5, BASALT[1], { tilt: 0.3 });
      lampstand(k, s * 3.2, 0, 4.7, "#ffc48a", 1.7);
      banner(k, s * 3.4, 5.3, 2.7, 0.9, 2.8, "#c89a3a");
    }
    for (let i = 0; i < 5; i++) k.box("gold", -2 + i, 6, 2.48, 0.6, 0.34, 0.06, GILT);
  },
};

// ── The Singing Glacier: an opera in three shells ────────────────────
const opera: Place = {
  draw(k) {
    k.folk = 4;
    const c = "#d4d8ea";
    k.lathe("stone", 0, -1.6, -1.4, [[7, 0], [7, 1.95], [0, 1.95]], 16, "#98a2b4");
    round(k, 0, 0.35, -1.6, 6.2, 4, 16, c, TALL);
    k.lathe("stone", 0, 4.35, -1.6, [[6.2, 0], [6.6, 0.2], [6.6, 0.46], [0, 0.46]], 16, shade(c, 1.1));
    round(k, 0, 4.8, -2.2, 4.4, 4.2, 14, shade(c, 1.04), TALL);
    // The shells stand in one another and open to the front: ice outside, and within the colour of a throat.
    [[6.4, 11.2, -0.4, 0], [5, 14.4, -1.8, 0.16], [3.5, 17, -3.2, 0.3]].forEach(([r, h, z, tilt], n) => {
      const M = 12;
      const N = 8;
      const P = (i: number, j: number, o: number): V3 => {
        const a = mix(-1.95, 1.95, i / M) + Math.PI;
        const t = j / N;
        const w = r * Math.cos(t * 1.42) ** 0.62 + o;
        return [Math.sin(a) * w * (1 - t * 0.1), 4.7 + (h - 4.7) * Math.sin(t * 1.5), z - 1.2 + Math.cos(a) * w * 0.8 + t * (3.4 + tilt * 6)];
      };
      for (let i = 0; i < M; i++)
        for (let j = 0; j < N; j++) {
          k.quad(n === 1 ? "metal" : "glass", [P(i, j, 0.12), P(i + 1, j, 0.12), P(i + 1, j + 1, 0.12), P(i, j + 1, 0.12)], n === 1 ? (i % 2 ? "#b8a8e4" : "#c8bcec") : "#c8e8ff");
          k.quad("metal", [P(i + 1, j, 0), P(i, j, 0), P(i, j + 1, 0), P(i + 1, j + 1, 0)], shade(["#d8a0b8", "#c88aa8", "#b87898"][n], 0.95 + (i % 2) * 0.1));
        }
      for (const i of [0, M / 2, M]) k.tube("ice", Array.from({ length: N + 1 }, (_, j) => P(i, j, 0.16)), 0.13, "#dff4ff", 5);
    });
    door(k, 0, 4.6, "elf", 2, 0.35, 1.9);
    for (let i = 0; i < 9; i++) {
      const a = mix(-1.25, 1.25, i / 8);
      if (Math.abs(a) < 0.2) continue;
      column(k, Math.sin(a) * 7.5, -1.4 + Math.cos(a) * 7.5, -0.3, 1.6 + Math.abs(a) * 1.4, 0.24, "#a8b0c8", { tilt: 0.12 });
      shard(k, [Math.sin(a) * 7.5, 1.6 + Math.abs(a) * 1.4, -1.4 + Math.cos(a) * 7.5], [0, 1, 0], 0.7, 0.14, i % 2 ? "#d8c0ff" : "#ffd0c0", "glow");
    }
  },
};

// ── The Winter Garden ────────────────────────────────────────────────
const glasshouse: Place = {
  draw(k) {
    k.folk = 4;
    const c = PALE;
    k.lathe("stone", 0, -1.6, 0.6, [[5.2, 0], [5.2, 2.6], [4.8, 2.6], [4.8, 1.7], [0, 1.7]], 16, "#a0aab8");
    k.lathe("plain", 0, 0.12, 0.6, [[4.8, 0], [0, 0.05]], 16, "#5a4a38");
    // Its house, where one waters at night and keeps the seeds.
    hall(k, 0, 0.3, -4.2, 5.6, 5.8, 2.8, c, TALL);
    k.box("stone", 0, 6.1, -4.2, 5.9, 0.3, 3.1, shade(c, 1.12));
    k.at(0, 6.4, -4.2, 0, () => k.hip("metal", 0, 0, 0, 5.8, 2.2, 3, "#7fb09a"));
    k.at(2.9, 0, -4.2, Math.PI / 2, () => door(k, 0, 0, "elf", 2, 0.3, 1));
    const R = 5;
    const N = 16;
    for (let i = 0; i < N; i++) {
      const [a, b] = [(i / N) * Math.PI * 2, ((i + 1) / N) * Math.PI * 2];
      const P = (t: number, h: number, o = 1): V3 => [Math.sin(t) * R * o, h, 0.6 + Math.cos(t) * R * o];
      const rows = [[1, 0.9], [1, 3.2], [0.82, 5.5], [0.48, 7.2], [0.12, 8.2]];
      for (let j = 0; j < 4; j++) {
        if (j < 2 && Math.cos((a + b) / 2) < -0.84) continue;
        k.quad("glass", [P(a, rows[j][1], rows[j][0]), P(b, rows[j][1], rows[j][0]), P(b, rows[j + 1][1], rows[j + 1][0]), P(a, rows[j + 1][1], rows[j + 1][0])], "#d0f0e8");
      }
      k.tube("gold", rows.map(([o, h]) => P(a, h, o)), 0.055, PATINA, 4);
    }
    for (const [h, o] of [[0.9, 1], [3.2, 1], [5.5, 0.82], [7.2, 0.48]]) k.hoop("gold", 0, h, 0.6, R * o, 0.05, PATINA, false, 16);
    k.lathe("gold", 0, 8.1, 0.6, [[0.7, 0], [0.5, 0.4], [0.1, 1.4], [0, 1.5]], 8, GILT);
    // An orange tree, palms, and vines: the only place where it has never snowed.
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const r = i ? 1.2 + (i % 3) * 1.05 : 0;
      const [x, z] = [Math.sin(a) * r, 0.6 + Math.cos(a) * r];
      const h = i ? 1.4 + dice(i * 3) * 2 : 4.6;
      k.tube("plain", [[x, 0.1, z], [x + 0.1, h * 0.6, z], [x + 0.05, h, z + 0.1]], [0.14, 0.1, 0.06], "#7a5a40", 5);
      if (i % 3 === 1)
        for (let j = 0; j < 7; j++) {
          const b = j * 0.9;
          k.tube("plain", [[x, h, z], [x + Math.sin(b) * 0.6, h + 0.3, z + Math.cos(b) * 0.6], [x + Math.sin(b) * 1.1, h - 0.25, z + Math.cos(b) * 1.1]], [0.09, 0.12, 0.02], "#4f9a4a", 4);
        }
      else {
        for (let j = 0; j < 4; j++) k.ball("plain", x + (dice(i + j) - 0.5) * h * 0.4, h + (dice(j * 3 + i) - 0.3) * 0.7, z + (dice(j * 5 + i) - 0.5) * h * 0.4, 0.42 + h * 0.12, choose(["#4a8a3f", "#5fa04a", "#3f7a44"], i + j), 7, 0.85);
        for (let j = 0; j < 6; j++) k.ball("plain", x + (dice(i * 7 + j) - 0.5) * h * 0.6, h + (dice(j * 9 + i) - 0.2) * 0.8, z + (dice(j * 11 + i) - 0.5) * h * 0.6 + 0.3, 0.1, i % 2 ? "#f09a30" : "#e8608a", 5);
      }
    }
    pool(k, 1.4, 0.1, 3.2, 0.8, c, 10, 0.4);
  },
};

// ── Northhead ────────────────────────────────────────────────────────
const ballroom: Place = {
  draw(k) {
    k.folk = 4;
    const c = "#d8d4e4";
    k.lathe("stone", 0, -1.6, -0.6, [[6.9, 0], [6.9, 2.2], [0, 2.2]], 8, "#8f98ac", BARE, Math.PI / 8);
    round(k, 0, 0.6, -0.8, 6, 6.2, 8, c, TALL, 1, Math.PI / 8);
    k.lathe("stone", 0, 6.8, -0.8, [[6, 0], [6.6, 0.3], [6.6, 0.7], [0, 0.7]], 8, shade(c, 1.1), BARE, Math.PI / 8);
    round(k, 0, 7.5, -0.8, 4.4, 2.6, 8, shade(c, 1.05), TALL, 1, Math.PI / 8);
    k.lathe("glass", 0, 10.1, -0.8, [[4.7, 0], [4.2, 1], [2.6, 2.3], [0.5, 3.2], [0, 3.3]], 16, "#ffe4ee");
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + i * 0.7854;
      k.tube("gold", ([[4.7, 10.1], [4.2, 11.1], [2.6, 12.4], [0.5, 13.3]] as const).map(([r, y]): V3 => [Math.sin(a) * r, y, -0.8 + Math.cos(a) * r]), 0.07, GILT, 5);
      column(k, Math.sin(a) * 6.3, -0.8 + Math.cos(a) * 6.3, -0.4, 9.2, 0.42, BASALT[1], { tilt: 0.1 });
      horn(k, [Math.sin(a) * 6.3, 9.1, -0.8 + Math.cos(a) * 6.3], a, 0.4, 2.6, -0.1, BASALT[2]);
    }
    shard(k, [0, 13.2, -0.8], [0, 1, 0], 2.6, 0.24, "#ffc0d4");
    // Two stairs that meet before the door, for one comes to be seen.
    for (const s of [-1, 1])
      for (let i = 0; i < 9; i++) {
        const a = s * (1.05 - i * 0.1);
        k.at(Math.sin(a) * 6.9, 0, -0.8 + Math.cos(a) * 6.9, a, () => k.box("stone", 0, -0.4, 0, 0.9, 0.46 + i * 0.07, 1.5, shade(PALE, 1 - (i % 2) * 0.06)));
      }
    door(k, 0, 4.76, "elf", 2, 0.6, 2.3);
  },
};
const royalbaths: Place = {
  draw(k) {
    k.folk = 4;
    const c = "#cfe0e4";
    k.lathe("stone", 0, -1.6, -1, [[6.6, 0], [6.6, 2], [0, 2]], 12, "#8f9cac");
    round(k, 0, 0.4, -2.2, 4.4, 4.6, 12, c, TALL);
    k.lathe("stone", 0, 5, -2.2, [[4.4, 0], [4.9, 0.3], [4.9, 0.6], [0, 0.6]], 12, shade(c, 1.12));
    k.dome("glass", 0, 5.6, -2.2, 4.3, 3.6, "#c4f0ec", 18);
    for (let i = 0; i < 6; i++) k.tube("gold", Array.from({ length: 6 }, (_, j): V3 => [Math.sin(i * 1.047) * 4.32 * Math.cos(j * 0.314), 5.6 + 3.62 * Math.sin(j * 0.314), -2.2 + Math.cos(i * 1.047) * 4.32 * Math.cos(j * 0.314)]), 0.07, GILT, 5);
    shard(k, [0, 9.1, -2.2], [0, 1, 0], 1.8, 0.22, ROSE);
    steam(k, [0, 9.4, -2.2], 2, 0.3);
    door(k, 0, 2.05, "elf", 2, 0.4, 1.6);
    colonnade(k, ring(5.6, 0.3, 9, 0, -1.2, -1.5, 1.5), 3, 0.2, c, GILT);
    k.tube("stone", ring(5.6, 3.45, 18, 0, -1.2, -1.5, 1.5), 0.22, shade(c, 1.1), 4);
    pool(k, 0, 0, 4, 1.7, c, 12, 0.5);
    for (const s of [-1, 1]) pool(k, s * 3.6, 0, 3.4, 1.2, c, 10, 0.5);
    for (const [x, z] of [[0, 4], [3.6, 3.4], [-3.6, 3.4]]) steam(k, [x, 0.6, z], 1.9, 0.36);
  },
};
const court = (lances: boolean): Place => ({
  draw(k) {
    const r = lances ? 5 : 5.6;
    k.folk = lances ? 2 : 1;
    k.lathe("plain", 0, 0.02, 0, [[r, -0.5], [r, 0.12], [0, 0.12]], 6, "#c0ac88");
    for (let i = 0; i < 6; i++) {
      const [a, b] = [(i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2];
      if (i !== 5 && i !== 0) k.beam("stone", [Math.sin(a) * r, 0.24, Math.cos(a) * r], [Math.sin(b) * r, 0.24, Math.cos(b) * r], 0.2, PALE, 5);
      column(k, Math.sin(a) * r, Math.cos(a) * r, -0.2, 1.8 + (i % 2) * 0.7, 0.3, BASALT[2], { tilt: 0.1 });
      shard(k, [Math.sin(a) * r, 1.8 + (i % 2) * 0.7, Math.cos(a) * r], [0, 1, 0], 0.6, 0.13, "#ffc48a", "glow");
    }
    // The armoury at its back.
    const c = "#8f98a8";
    k.box("stone", 0, -1.2, -r + 0.6, 4.6, 1.5, 2.2, shade(c, 0.8));
    hall(k, 0, 0.3, -r + 0.6, 4.2, 3.2, 1.9, c);
    k.box("stone", 0, 3.5, -r + 0.6, 4.5, 0.3, 2.2, shade(c, 1.2));
    for (let i = 0; i < 5; i++) horn(k, [-1.8 + i * 0.9, 3.8, -r + 0.6], 0, 0.26, 0.9 + (i % 2) * 0.6, 0, BASALT[2]);
    door(k, 1.1, -r + 1.55, k.folk === 2 ? "dwarf" : "human", 2, 0.3, 1.1);
    banner(k, -1, 3.2, -r + 1.6, 0.9, 2.2, "#7a5fd0");
    if (lances) {
      // A rail to ride along, and at its end a ring to catch on a lance.
      k.box("plain", 0, 0.7, 0.8, 6.6, 0.12, 0.12, "#a8323a");
      for (let i = 0; i < 5; i++) post(k, -3.2 + i * 1.6, 0, 0.8, 0.9, 0.07, BONE);
      for (const s of [-1, 1]) {
        post(k, s * 3.4, 0, 2, 2.4, 0.08);
        k.beam("plain", [s * 3.4, 2.3, 2], [s * 2.4, 2.3, 2], 0.05, LARCH, 4);
        k.hoop("gold", s * 2.4, 2, 2, 0.2, 0.03, GILT, true, 10);
        k.beam("plain", [s * 2.4, 2.3, 2], [s * 2.4, 2.2, 2], 0.015, BONE, 3);
      }
    } else {
      for (let i = 0; i < 5; i++) {
        const a = -1.2 + i * 0.6;
        const [x, z] = [Math.sin(a) * 3.8, 0.4 + Math.cos(a) * 3];
        post(k, x, 0, z, 1.5, 0.09);
        for (const [h, t] of [[0.9, 0.4], [1.25, 2]]) k.beam("plain", [x, h, z], [x + Math.sin(t) * 0.5, h, z + Math.cos(t) * 0.5], 0.04, LARCH, 4);
      }
    }
    // Racks at both sides.
    for (const s of [-1, 1])
      k.at(s * (r - 1), 0, -1.4, -s * 1.57, () => {
        k.box("plain", 0, 0.6, 0, 1.8, 0.07, 0.1, LARCH);
        for (const x of [-0.8, 0.8]) post(k, x, 0, 0, 0.7, 0.05);
        for (let i = 0; i < 6; i++) k.beam("metal", [-0.7 + i * 0.28, 0.05, 0.14], [-0.7 + i * 0.28, lances ? 2.3 : 1.2, -0.1], 0.022, lances ? LARCH : "#c4ccd6", 3);
      });
  },
});
// ── the two lenses, on rings that a clerk of the tower winds round ───
/** A lens as wide as a gate, that hangs between two arms: it looks slowly from one road to the next. */
export const lens = (cold: boolean) => (k: Kit) => {
  const [ice, gleam] = cold ? ["#9fe0ff", "#d8f8ff"] : ["#ffa8b4", "#ffd0c0"];
  k.lathe("gold", 0, 0, 0, [[1.9, 0], [1.9, 0.2], [1.5, 0.3], [0, 0.3]], 20, COPPER);
  for (const s of [-1, 1]) k.tube("gold", [[s * 1.3, 0.2, 0], [s * 1.8, 1.4, 0], [s * 1.72, 2.6, 0]], [0.16, 0.13, 0.1], GILT, 6);
  k.at(0, 2.6, 0, 0, () => {
    k.hoop("gold", 0, 0, 0, 1.62, 0.12, GILT, true, 28);
    const R = 1.5;
    for (let i = 0; i < 12; i++) {
      const [a, b] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
      for (const z of [0.42, -0.42]) {
        const t: V3[] = [[0, 0, z], [Math.cos(a) * R, Math.sin(a) * R, 0], [Math.cos(b) * R, Math.sin(b) * R, 0]];
        k.tri("ice", z > 0 ? t : t.reverse(), i % 2 ? ice : shade(ice, 1.15));
      }
    }
    k.ball("glow", 0, 0, 0.44, 0.3, gleam, 10);
    // And behind it the rods with stones, set for near and far.
    for (let i = 0; i < 3; i++) shard(k, [0, 0, -0.6 - i * 0.42], [0, 1, 0], 0.5 - i * 0.12, 0.12, gleam, "ice");
    k.beam("gold", [0, 0, -0.4], [0, 0, -1.9], 0.05, GILT, 5);
  });
};
/**
 * The lens stands on the walking ring at the head of its spire, on a turntable with a bar. The tower's clerk walks round
 * with the bar and so turns it: that is its drive. Frost turns against the clock seen from above, Ember with it.
 */
export const LENS_RING = 1.7;
const lensPlace = (id: keyof typeof LENS): Place => {
  const cold = id === "frostspire";
  const y = LENS[id] - LENS_RING;
  const wheels: Wheel[] = [{ id: "lens", at: [0, y, 0], axis: "y", r: 2.9, look: "none", power: { by: "beast", round: cold ? 1 : -1 }, pace: 0.035, rests: [0] }];
  return {
    draw() {},
    wheels,
    moves(make) {
      const o = make((k) => {
        lens(cold)(k);
        // The bar the clerk pushes, out of the turntable over the walk.
        k.beam("plain", [1.6, 0.95, 0], [3.05, 0.95, 0], 0.06, LARCH, 5);
        k.ball("gold", 3.08, 0.95, 0, 0.08, COPPER, 6);
      });
      o.position.set(0, y, 0);
      return { group: o, move: (t) => void (o.rotation.y = t.at("lens")) };
    },
  };
};
export const UPPER: Record<string, Place> = {
  frostspire: lensPlace("frostspire"),
  emberspire: lensPlace("emberspire"),
  ...{ arena, baths, landing, levers, vault: vaultPlace, opera, glasshouse },
  ...{ ballroom, royalbaths, swords: court(false), lances: court(true) },
};
export { stage };

/**
 * The mouths of the mines, cut into the cliffs at both ends of Northfoot. Dwarves cut them: two columns of the mountain's
 * own basalt left standing at each side, one stone over them as heavy as the rock it holds, timber sets going back into
 * the dark, and rails coming out to where the carts are tipped. Gold, silver and gems lie in the heaps in their colours.
 */
import { choose, dice, RAD, type P3 } from "./base";
import type { Kit } from "./kit";
import { BOUNDS, at, floorOf } from "./land";
import { MOUTHS } from "./errands";
import { BASALT, column, IRON, LARCH, shade, shard } from "./rock";
import { crate, heap } from "./works";

/** Where a mouth is and which way it looks: into the terrace, along the cliff at the terrace's end. */
export const mouthAt = (m: (typeof MOUTHS)[number]): { p: P3; yaw: number } => {
  const left = m.turn < 0;
  const end = left ? BOUNDS[0][0] : BOUNDS[0][1];
  const [x, z] = at(0, end + (left ? 0.15 : -0.15), m.off);
  const t = end * RAD;
  // Along the terrace, toward its middle.
  const [fx, fz] = left ? [Math.cos(t), -Math.sin(t)] : [-Math.cos(t), Math.sin(t)];
  return { p: [x, floorOf(0, x + fx * 3, z + fz * 3), z], yaw: Math.atan2(fx, fz) };
};
/** What comes out of each: ore of one kind, and its colour in the heap. */
const ORE: Record<string, { rock: string; glint: string }> = {
  deeplode: { rock: "#6f6458", glint: "#ffd36a" },
  coldvein: { rock: "#7d8590", glint: "#e8eef8" },
  starshaft: { rock: "#5f5a66", glint: "#b48cff" },
};
const W = 1.5; // half the opening
const H = 2.9;
export function mines(k: Kit) {
  MOUTHS.forEach((m, n) => {
    const { p, yaw } = mouthAt(m);
    const ore = ORE[m.id];
    const q = (i: number) => dice(n * 7.3 + i);
    k.at(p[0], p[1], p[2], yaw, () => {
      // The dark going in: walls, floor and roof of a short hall into the rock, so one never sees through.
      k.box("stone", 0, -0.3, -4.2, W * 2 + 0.6, H + 0.9, 0.4, "#0c0b0d");
      for (const s of [-1, 1]) k.box("stone", s * (W + 0.1), -0.3, -4.2, 0.4, H + 0.6, 4.4, "#1a181c");
      k.box("stone", 0, H, -4.2, W * 2 + 0.6, 0.6, 4.4, "#141216");
      // Timber sets every metre going in, lower and darker the further.
      for (let i = 0; i < 4; i++) {
        const z = -0.6 - i * 1.05;
        const c = shade(LARCH, 0.95 - i * 0.18);
        for (const s of [-1, 1]) k.beam("plain", [s * (W - 0.12), 0, z], [s * (W - 0.2), H - 0.1, z], 0.11, c, 5);
        k.box("plain", 0, H - 0.22, z - 0.1, W * 2 - 0.1, 0.22, 0.22, c);
      }
      // The columns left standing, unlike each other, and the stone over them.
      for (const s of [-1, 1]) {
        column(k, s * (W + 0.55), 0.1, -0.6, H + 0.4 + q(s + 2) * 0.8, 0.62 + q(s + 5) * 0.12, shade(BASALT[(n + s + 3) % 5], 1.05), { turn: q(s + 8) });
        column(k, s * (W + 1.35), -0.5, -0.6, H + 1.6 + q(s + 11) * 1.4, 0.7, shade(BASALT[(n + s + 4) % 5], 0.95), { turn: q(s + 13) });
      }
      k.box("stone", q(20) * 0.3 - 0.15, H + 0.2, -0.3, W * 2 + 2.6, 1.05, 1.5, shade(BASALT[n % 5], 1.12));
      // A dwarf's mark cut over it: the pick and the gem.
      k.box("stone", 0, H + 0.5, 0.46, 0.9, 0.5, 0.06, shade(BASALT[2], 1.4));
      shard(k, [0, H + 0.6, 0.52], [0, 1, 0.2], 0.36, 0.11, ore.glint, "glow");
      // Rails from the dark out to the tip, and a cart on them with its load.
      for (const s of [-0.46, 0.46]) k.beam("metal", [s, 0.08, -4.1], [s, 0.08, 6.2], 0.045, "#9aa2ac", 4);
      for (let z = -3.9; z < 6.2; z += 0.6) k.box("plain", 0, 0, z, 1.4, 0.08, 0.2, shade(LARCH, 0.75 + dice(z * 3 + n) * 0.2));
      k.box("stone", 0, 0, 6.3, 1.5, 0.5, 0.4, shade(BASALT[1], 1.1));
      const cz = 1.6 + q(21) * 2.2;
      k.box("metal", 0, 0.28, cz, 1.0, 0.62, 1.3, IRON);
      for (const s of [-0.45, 0.45]) for (const e of [-0.42, 0.42]) k.drum("metal", s, 0.13, cz + e, 0.14, 0.08, 8, "#3a3e46");
      heap(k, 0, 0.88, cz, 0.42, ore.rock, n * 3 + 1);
      for (let i = 0; i < 4; i++) shard(k, [(q(30 + i) - 0.5) * 0.6, 1.04, cz + (q(40 + i) - 0.5) * 0.8], [q(50 + i) - 0.5, 1, 0], 0.16, 0.06, ore.glint, "glow");
      // What came out: the waste on one side, sorted ore in crates on the other, a lamp by the mouth.
      const side = n % 2 ? 1 : -1;
      heap(k, side * 3.4, 0, 3.6, 1.5 + q(22) * 0.5, "#4a464c", n * 5 + 2);
      for (let i = 0; i < 3; i++) crate(k, -side * (2.6 + (i % 2) * 0.62), i > 1 ? 0.5 : 0, 2.2 + i * 0.3, 0.5);
      heap(k, -side * 2.9, 0, 4.4, 0.7, ore.rock, n * 5 + 3);
      for (let i = 0; i < 5; i++) shard(k, [-side * 2.9 + (q(60 + i) - 0.5) * 0.9, 0.35 + q(70 + i) * 0.2, 4.4 + (q(80 + i) - 0.5) * 0.9], [0, 1, 0], 0.2, 0.07, choose([ore.glint, "#ff7a8a", "#7fe0c8"], n + i), "glow");
      const lx = side * (W + 0.2);
      k.beam("metal", [lx, 0, 0.7], [lx, 2.3, 0.7], 0.05, IRON, 4);
      k.lathe("glow", lx, 2.05, 0.7, [[0.03, 0], [0.12, 0.1], [0.08, 0.3], [0, 0.34]], 6, "#ffbf72");
      k.box("metal", lx, 2.38, 0.7, 0.3, 0.05, 0.3, IRON);
    });
  });
}

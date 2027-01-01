/**
 * The hills the houses are dug into. Between two streets the stone was never taken away: it stands there in steps as
 * high as the rooms in it, the houses look out of its sides with their fronts, and what is on top belongs to whoever
 * lives under it. Drawn from the lots, so it follows them: never before a front, in a street, or as high as a trough.
 */
import { choose, clamp, dice, mix, reach } from "./base";
import { facesOf, RISES, type Rise } from "./crests";
import { CAPS, crag, entrance, isDug, sprout } from "./homes";
import type { Kit, V3 } from "./kit";
import { houseOn } from "./plan";
import { blend, shade } from "./rock";
import { at, ground } from "./stone";

export function hills(k: Kit) {
  for (const r of RISES) hill(k, r);
}
function hill(k: Kit, r: Rise) {
  const { b, seed, mine, whole, great, wide, one, own, moss, highAt, P } = r;
  const lives = (x: number, z: number) =>
    mine.reduce((a, c) => (reach(c.l, x, z) < reach(a.l, x, z) ? c : a));
  const lit: V3[] = [];
  const face = (a: V3, c: V3, d: V3, q: number) => {
    const base = (p: V3) => ground(p[0], p[2]);
    if ([a, c, d].every((p) => p[1] < base(p))) return;
    const [e, f] = [c.map((v, i) => v - a[i]), d.map((v, i) => v - a[i])];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; // prettier-ignore
    const flat = Math.abs(n[1]) / (Math.hypot(...n) || 1);
    // Trodden and green where one can stand, bare in layers where one can't.
    const layer = 0.84 + 0.22 * dice(Math.round((a[1] + c[1] + d[1]) / (great ? 4.2 : 1.4)) + one); // prettier-ignore
    const col =
      flat > 0.8
        ? blend(
            shade(own, great ? 1.4 : 1.16),
            dice(q) < 0.6 ? moss : "#a08a6a",
            0.35 + dice(q + 1) * 0.4,
          )
        : shade(own, (great ? 1.25 : 1) * layer * (0.92 + dice(q + 2) * 0.16));
    k.tri("plain", n[1] >= 0 ? [a, c, d] : [a, d, c], col);
    // The rock face over the roofs is lived in, too: a window here and there, each with a sill cut into the stone.
    if (!whole || flat > 0.62) return;
    const high = Math.max(a[1], c[1], d[1]) - Math.min(a[1], c[1], d[1]);
    for (let i = 0; i < high / 1.6; i++) window(a, c, d, n, q + i * 0.37);
  };
  const window = (a: V3, c: V3, d: V3, n: number[], q: number) => {
    // Somewhere on it, not in its very corners.
    const f = [dice(q + 7), dice(q + 8), dice(q + 9)].map((v) => 0.25 + v);
    const all = f[0] + f[1] + f[2];
    const [x, y, z] = [0, 1, 2].map((i) => (a[i] * f[0] + c[i] * f[1] + d[i] * f[2]) / all); // prettier-ignore
    if (dice(q + 3) > 0.55 || y < ground(x, z) + 3) return; // prettier-ignore
    if (mine.some(({ l }) => reach(l, x, z) < 0.5 && houseOn(l).y + houseOn(l).high > y - 0.9)) return; // prettier-ignore
    if (lit.some((p) => Math.hypot(p[0] - x, (p[1] - y) * 0.8, p[2] - z) < 1.5)) return; // prettier-ignore
    lit.push([x, y, z]);
    const s = n[1] >= 0 ? 1 : -1;
    k.at(x, y, z, Math.atan2(n[0] * s, n[2] * s), () => {
      const h = 0.62 + dice(q + 4) * 0.3;
      const w = h * (0.62 + dice(q + 5) * 0.3);
      k.box("plain", 0, -h * 0.72, -0.42, w * 1.7, h * 1.5, 1.05, shade(own, 0.72), 0, 0.82); // prettier-ignore
      k.at(0, 0, 0.13, 0, () => {
        k.lid("glow", [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w * 0.46, h * 0.2, 0], [0, h * 0.5, 0], [-w * 0.46, h * 0.2, 0]], choose(["#ffb45e", "#ffc873", "#ff9a4a", "#8fe8e0"], dice(q + 6) ** 1.6)); // prettier-ignore
        k.beam("plain", [0, -h / 2, 0.03], [0, h * 0.45, 0.03], 0.035, "#3a3036", 4); // prettier-ignore
      });
    });
  };
  for (const [a, c, d, q] of facesOf(P)) face(a, c, d, seed + q);
  // Who lives on a step goes in from it; the rest of the wall there is windows.
  const used: [number, number][] = [];
  const room = (x: number, z: number, by: number) =>
    used.every(([a, c]) => Math.hypot(a - x, c - z) > by) &&
    mine.every(({ l, m }) => reach(l, x, z) > (m === "gnome" ? 0.5 : 0.1) || m === "troll" || isDug(m, l.seed)); // prettier-ignore
  for (let tries = 0; tries < 90; tries++) {
    const q = (n: number) => dice(seed * 1.9 + tries * 17.3 + n);
    const [t, u] = [mix(b.t0, b.t1, q(1)), mix(b.u0, b.u1, q(2))];
    const [x, z] = at(t, u);
    const y = highAt(t, u);
    if (y < ground(x, z) + 1) continue;
    // The way down, if there is one next to it.
    let best = { drop: 0, a: 0 };
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const [px, pz] = [x + Math.sin(a) * 1.25, z + Math.cos(a) * 1.25];
      const drop = y - over(P, px, pz);
      if (drop > best.drop) best = { drop, a };
    }
    const { m } = lives(x, z);
    if (best.drop > 1.5 && best.drop < 3.6 && room(x, z, 1.7)) {
      used.push([x, z]);
      const [ox, oz] = [x + Math.sin(best.a) * 0.75, z + Math.cos(best.a) * 0.75]; // prettier-ignore
      const foot = y - best.drop;
      k.at(ox, foot, oz, best.a, () => {
        if (q(3) < 0.45) {
          entrance(k, m, 0, 0, 0.02, q(4));
          k.box("plain", 0, -0.5, -0.45, 1.5, best.drop * 0.94 + 0.5, 0.9, shade(own, 0.92), 0, 0.9); // prettier-ignore
        } else {
          const r = 0.3 + q(5) * 0.16;
          const mid = best.drop * 0.52;
          k.box("plain", 0, -0.5, -0.5, 1.6, best.drop * 0.92 + 0.5, 1, shade(own, 1.02), 0, 0.88); // prettier-ignore
          for (const s of q(6) < 0.5 ? [0] : [-0.42, 0.42]) {
            k.pane("plain", s, mid, 0.03, r * 1.28, shade(own, 0.55), 7);
            k.pane("glow", s, mid, 0.05, r, "#ffb45e", 7);
            k.beam("plain", [s, mid - r, 0.07], [s, mid + r, 0.07], 0.035, "#3a3036", 4); // prettier-ignore
          }
        }
      });
    } else if (best.drop < 0.6 && room(x, z, 1.5) && used.length < 26) {
      used.push([x, z]);
      const s = clamp(wide / 14, 0.7, 1.2);
      if (q(3) < 0.4)
        sprout(k, x, y - 0.1, z, 0.7 + q(4) * 1.3 * s, choose(CAPS, seed + tries), q(5)); // prettier-ignore
      else if (q(3) < 0.62)
        crag(k, x, y - 0.4, z, 0.4 + q(4) * 0.5, 0.9 + q(5) * 1.1, shade(own, 0.9 + q(6) * 0.2), seed + tries, [0, 0], moss); // prettier-ignore
      else if (q(3) < 0.8) {
        // Where the smoke of a room below comes out.
        k.tube("metal", [[x, y - 0.3, z], [x, y + 0.7, z], [x + 0.2, y + 1.1, z]], 0.13, "#5d5560", 6); // prettier-ignore
        k.lathe("metal", x + 0.2, y + 1.1, z, [[0.28, 0], [0, 0.24]], 7, "#7a5a48"); // prettier-ignore
      } else {
        // A lamp, and washing on a line to the next pole.
        const a = q(4) * Math.PI * 2;
        const to: V3 = [x + Math.sin(a) * 1.7, 0, z + Math.cos(a) * 1.7];
        to[1] = over(P, to[0], to[2]);
        k.beam("metal", [x, y - 0.3, z], [x, y + 1.15, z], 0.04, "#5a4f4c", 4);
        k.ball("glow", x, y + 1.22, z, 0.11, "#ffb45e", 5);
        if (Math.abs(to[1] - y) < 0.7) {
          k.beam("metal", [to[0], to[1] - 0.3, to[2]], [to[0], y + 1.05, to[2]], 0.04, "#5a4f4c", 4); // prettier-ignore
          for (let i = 0; i < 3; i++) {
            const [f, g] = [0.16 + i * 0.26, 0.34 + i * 0.26];
            const on = (h: number, down: number): V3 => [mix(x, to[0], h), y + 1.02 - down, mix(z, to[2], h)]; // prettier-ignore
            const cloth = choose(["#b8a88a", "#8a5a4a", "#5f7a7a", "#a8843c"], q(6 + i)); // prettier-ignore
            const long = 0.42 + q(9 + i) * 0.25;
            k.quad("plain", [on(f, long), on(g, long), on(g, 0), on(f, 0)], cloth); // prettier-ignore
            k.quad("plain", [on(g, long), on(f, long), on(f, 0), on(g, 0)], cloth); // prettier-ignore
          }
        }
      }
    }
  }
}
/** How high the drawn rock is there: that of its nearest corner. */
const over = (P: readonly V3[][], x: number, z: number) => {
  let [best, y] = [Infinity, 0];
  for (const row of P)
    for (const p of row) {
      const d = (p[0] - x) ** 2 + (p[2] - z) ** 2;
      if (d < best) [best, y] = [d, p[1]];
    }
  return Math.max(y, ground(x, z));
};

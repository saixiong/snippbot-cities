/** The hides and the tents over them: their pictures, their shapes, and what light does in cloth. */
import * as THREE from "three";
import { clamp, cos, dice, mix, sin, smooth, TAU, type P3 } from "./base";
import { Kit, type V3 } from "./kit";
import { lit, SPAN, TENT_TOP, type Shared } from "./look";
import { fromSkin, onSkin, SKINS, type Skin } from "./plan";
import { hem, tentAt, TENTS, type Tent } from "./ropes";

const SAFFRON = "#eda323",
  INDIGO = "#2c3c8c",
  POMEGRANATE = "#b3214a",
  BONE = "#f3e6cd",
  SEA = "#2f9e8f",
  NIGHT = "#1b1722",
  GOLD = "#e2b04a",
  ROSE = "#e07a72",
  SKYISH = "#6fb3d9",
  PLUM = "#6d2c73",
  LEAF = "#7f9e3a";
/** The two or three colours of a tent, by what goes on below it, and never the same twice. */
export const coloursOf = (s: Skin): string[] => {
  const trade = [[SAFFRON, POMEGRANATE], [INDIGO, BONE], [SEA, BONE], [POMEGRANATE, BONE], [SAFFRON, INDIGO], [PLUM, SAFFRON]];
  const other = [[SEA, SAFFRON], [ROSE, INDIGO], [SAFFRON, SEA], [INDIGO, SEA], [POMEGRANATE, ROSE], [LEAF, BONE], [SKYISH, POMEGRANATE], [PLUM, SKYISH], [BONE, SEA], [SAFFRON, PLUM], [ROSE, BONE], [SEA, PLUM]];
  if (s.id === "vermeil") return [SAFFRON, POMEGRANATE, BONE];
  if (s.id === "cousin") return [INDIGO, SAFFRON, POMEGRANATE];
  if (s.id === "hush") return [BONE, "#e9d9c4", SKYISH];
  if (s.id === "asa") return [NIGHT, GOLD, GOLD];
  if (s.id === "bellyful") return [POMEGRANATE, SAFFRON, BONE];
  if (s.id === "apron") return [SEA, BONE, SAFFRON];
  if (s.id === "thunder") return [SKYISH, ROSE, SAFFRON];
  if (s.use === "law") return [NIGHT, GOLD, BONE];
  if (s.use === "healing") return s.n % 2 ? ["#dfe9df", BONE, SEA] : ["#f0dccb", BONE, ROSE];
  if (s.use === "theatre") return s.n % 2 ? [PLUM, GOLD, BONE] : ["#7c1f3b", BONE, SAFFRON];
  const l = s.use === "trade" ? trade[s.n % trade.length] : other[(s.n * 5 + 3) % other.length];
  return [...l, [BONE, SAFFRON, INDIGO][s.n % 3]];
};
const TILE = 340;
const ROW = 6;
const canvas = (w: number, h = w) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
type G = CanvasRenderingContext2D;
/** Room round the hide in its picture. */
const EXTENT = 1.14;
const star = (g: G, x: number, y: number, r: number, n = 5) => {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / n) * Math.PI - Math.PI / 2;
    const q = i % 2 ? r * 0.42 : r;
    g.lineTo(x + cos(a) * q, y + sin(a) * q);
  }
  g.fill();
};
function tentTile(g: G, s: Skin, t: Tent, n: number) {
  const [a, b, c] = coloursOf(s);
  const T = TILE;
  const d = (k: number) => dice(s.seed * 3.1 + k);
  g.fillStyle = a;
  g.fillRect(0, 0, T, T);
  g.fillStyle = b;
  const fan = (many: number, x = T / 2, y = T / 2) => {
    for (let i = 0; i < many; i += 2) {
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y, T, (i / many) * TAU + d(1), ((i + 1) / many) * TAU + d(1));
      g.fill();
    }
  };
  const bars = (many: number, turn: number, share = 0.5) => {
    g.save();
    g.translate(T / 2, T / 2);
    g.rotate(turn);
    for (let i = -many; i < many; i++) g.fillRect((i / many) * T, -T, (T / many) * share, T * 2);
    g.restore();
  };
  const rings = (many: number) => {
    for (let i = many; i > 0; i--) {
      g.fillStyle = i % 2 ? a : b;
      g.beginPath();
      g.arc(T / 2, T / 2, (i / many) * T * 0.62, 0, TAU);
      g.fill();
    }
  };
  if (s.use === "trade") {
    if (n % 3 === 0) fan(t.scallops * 2);
    else bars(9 + Math.floor(d(2) * 6), d(3) * Math.PI, 0.35 + d(4) * 0.25);
    g.fillStyle = c;
    if (n % 2) bars(4 + (n % 5), d(3) * Math.PI, 0.06);
  } else if (s.use === "theatre") {
    if (n % 2) fan(12);
    g.fillStyle = n % 2 ? c : b;
    for (let i = 0; i < 70; i++) star(g, d(i + 9) * T, d(i + 99) * T, 4 + d(i + 199) * 11, 5 + (n % 3));
  } else if (s.use === "law") {
    rings(5 + (n % 3));
    g.strokeStyle = GOLD;
    g.lineWidth = 5;
    for (let i = 0; i < 16; i++) {
      const q = (i / 16) * TAU;
      g.beginPath();
      g.moveTo(T / 2, T / 2);
      g.lineTo(T / 2 + cos(q) * T, T / 2 + sin(q) * T);
      g.stroke();
    }
  } else if (s.use === "healing") {
    g.globalAlpha = 0.5;
    fan(t.scallops);
    g.globalAlpha = 1;
  } else if (s.use === "food") {
    rings(9 + (n % 4));
    g.fillStyle = c;
    for (let i = 0; i < 40; i++) {
      const q = (i / 40) * TAU;
      g.beginPath();
      g.arc(T / 2 + cos(q) * T * 0.37, T / 2 + sin(q) * T * 0.37, 4, 0, TAU);
      g.fill();
    }
  } else if (s.use === "flyers") {
    for (let i = -6; i < 14; i++) {
      g.fillStyle = [b, a, c, a][((i % 4) + 4) % 4];
      g.beginPath();
      const y = (i / 8) * T;
      g.moveTo(0, y);
      g.lineTo(T / 2, y + T * 0.24);
      g.lineTo(T, y);
      g.lineTo(T, y + T / 8);
      g.lineTo(T / 2, y + T * 0.24 + T / 8);
      g.lineTo(0, y + T / 8);
      g.fill();
    }
  } else if (s.use === "children") {
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 9; j++) {
        g.fillStyle = [a, b, c, SEA, POMEGRANATE, BONE][Math.floor(d(i * 9 + j) * 6)];
        g.fillRect((i / 9) * T, (j / 9) * T, T / 9, T / 9);
      }
  } else if (s.use === "work") {
    bars(4 + (n % 4), d(3) * Math.PI, 0.5);
    g.fillStyle = c;
    g.beginPath();
    g.arc(T / 2, T / 2, T * (0.12 + d(5) * 0.1), 0, TAU);
    g.fill();
  } else {
    fan(4 + (n % 5) * 2);
    g.globalAlpha = 0.85;
    g.fillStyle = c;
    for (let i = 0; i < 6 + (n % 6); i++) {
      const q = (i / (6 + (n % 6))) * TAU;
      const [x, y] = [T / 2 + cos(q) * T * 0.3, T / 2 + sin(q) * T * 0.3];
      g.beginPath();
      if (n % 2) g.arc(x, y, 13, 0, TAU);
      else {
        g.moveTo(x, y - 16);
        g.lineTo(x + 12, y);
        g.lineTo(x, y + 16);
        g.lineTo(x - 12, y);
      }
      g.fill();
    }
    g.globalAlpha = 1;
  }
  // Mended everywhere: patches sewn on, seams between the lengths of cloth, and years of sun and soot.
  const patches = [BONE, SAFFRON, ROSE, SEA, "#a8794c", INDIGO, "#c9b28a"];
  for (let i = 0; i < 9 + Math.floor(d(6) * 10); i++) {
    const [x, y, w, h] = [d(i + 300) * T, d(i + 320) * T, 9 + d(i + 340) * 25, 8 + d(i + 360) * 20];
    g.save();
    g.translate(x, y);
    g.rotate(d(i + 380) * 3);
    g.globalAlpha = 0.86;
    g.fillStyle = patches[Math.floor(d(i + 400) * patches.length)];
    g.fillRect(-w / 2, -h / 2, w, h);
    g.globalAlpha = 0.8;
    g.strokeStyle = "#3a2420";
    g.setLineDash([2, 2.4]);
    g.strokeRect(-w / 2, -h / 2, w, h);
    g.restore();
  }
  g.strokeStyle = "rgba(40,20,20,.35)";
  g.lineWidth = 1;
  for (let i = 0; i < t.scallops; i++) {
    const q = (i / t.scallops) * TAU;
    g.beginPath();
    g.moveTo(T / 2 + cos(q) * 12, T / 2 + sin(q) * 12);
    g.lineTo(T / 2 + cos(q) * T, T / 2 + sin(q) * T);
    g.stroke();
  }
  for (const p of t.poles) {
    const [dx, dz] = [p.top[0] - s.x, p.top[2] - s.z];
    const [u, v] = [dx * cos(s.face) + dz * sin(s.face), -dx * sin(s.face) + dz * cos(s.face)];
    const [x, y] = [(u / s.a / EXTENT / 2 + 0.5) * T, (v / s.b / EXTENT / 2 + 0.5) * T];
    const soot = g.createRadialGradient(x, y, 2, x, y, 30);
    soot.addColorStop(0, "rgba(30,15,20,.6)");
    soot.addColorStop(1, "rgba(30,15,20,0)");
    g.fillStyle = soot;
    g.fillRect(x - 30, y - 30, 60, 60);
  }
}
const HIDES = ["#8a7a4a", "#6d5a3e", "#5c6f63", "#7d4a3c", "#8e6b3a", "#5d6478", "#8b5f58", "#77803f"];
function hideTile(g: G, s: Skin) {
  const T = TILE;
  const d = (k: number) => dice(s.seed * 5.3 + k);
  g.fillStyle = HIDES[Math.floor(d(1) * HIDES.length)];
  g.fillRect(0, 0, T, T);
  // Scales, larger towards the spine.
  for (let j = 0; j < 46; j++) {
    const y = (j / 46) * T;
    const near_ = 1 - Math.abs(j / 23 - 1);
    const w = 7 + 8 * near_;
    for (let x = (j % 2) * w * 0.5 - w; x < T + w; x += w) {
      g.strokeStyle = `rgba(25,12,10,${0.22 + 0.2 * d(Math.floor(x) + j)})`;
      g.fillStyle = `rgba(255,225,170,${0.05 + 0.12 * d(Math.floor(x * 3) + j * 7)})`;
      g.beginPath();
      g.arc(x, y, w * 0.55, 0, Math.PI);
      g.fill();
      g.stroke();
    }
  }
  const side = g.createLinearGradient(0, 0, 0, T);
  side.addColorStop(0, "rgba(240,205,150,.5)");
  side.addColorStop(0.32, "rgba(240,205,150,0)");
  side.addColorStop(0.68, "rgba(240,205,150,0)");
  side.addColorStop(1, "rgba(240,205,150,.5)");
  g.fillStyle = side;
  g.fillRect(0, 0, T, T);
  // The seam of the spine, and where the plates sat.
  g.fillStyle = "rgba(40,22,18,.75)";
  g.fillRect(0, T / 2 - 3, T, 6);
  for (let x = 6; x < T; x += 13) {
    g.beginPath();
    g.moveTo(x, T / 2 - 11);
    g.lineTo(x + 6, T / 2);
    g.lineTo(x, T / 2 + 11);
    g.lineTo(x - 5, T / 2);
    g.fill();
  }
  // Old scars, and what was sewn since.
  g.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const [x, y, q] = [d(i + 20) * T, d(i + 30) * T, d(i + 40) * 6];
    g.strokeStyle = "rgba(245,205,175,.75)";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + cos(q) * 30, y + sin(q) * 14, x + cos(q) * 62, y + sin(q) * 62);
    g.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const [x, y, w, h] = [d(i + 50) * T, d(i + 60) * T, 16 + d(i + 70) * 24, 13 + d(i + 80) * 20];
    g.save();
    g.translate(x, y);
    g.rotate(d(i + 90) * 3);
    g.fillStyle = HIDES[Math.floor(d(i + 100) * HIDES.length)];
    g.fillRect(-w / 2, -h / 2, w, h);
    g.strokeStyle = "#e8cfa0";
    g.lineWidth = 1.4;
    g.setLineDash([3, 3]);
    g.strokeRect(-w / 2, -h / 2, w, h);
    g.restore();
  }
}
export interface Shine {
  x: number;
  y: number;
  z: number;
  r: number;
  colour: THREE.Color;
  power: number;
}
/** Where the phoenixes sit that light and warm each tent: on its poles, under the cloth. */
export const ROOSTS: { skin: Skin; at: P3 }[] = TENTS.flatMap((t) =>
  t.poles.filter((_, i) => i < 4).map((p) => ({ skin: t.skin, at: [p.top[0], mix(t.skin.y, p.top[1], 0.62), p.top[2]] as P3 })),
);

export class Cloth {
  group = new THREE.Group();
  shines: Shine[] = [];
  /** the pictures from above: which colour the light has under a tent */
  tints: THREE.DataTexture;
  /** milliseconds the painting and the shaping took (world.ts reports them) */
  took: Record<string, number> = {};
  constructor(s: Shared, sun: THREE.DirectionalLight, small: boolean) {
    const tc = performance.now();
    const size = TILE * ROW;
    const [tents, hides] = [canvas(size), canvas(size)];
    const [gt, gh] = [tents.getContext("2d", { willReadFrequently: true })!, hides.getContext("2d")!];
    TENTS.forEach((t, i) => {
      const [x, y] = [(i % ROW) * TILE, Math.floor(i / ROW) * TILE];
      for (const [g, draw] of [[gt, () => tentTile(gt, t.skin, t, i)], [gh, () => hideTile(gh, t.skin)]] as const) {
        g.save();
        g.beginPath();
        g.rect(x, y, TILE, TILE);
        g.clip();
        g.translate(x, y);
        draw();
        g.restore();
      }
    });
    const tex = (c: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };
    const uv = (sk: Skin, i: number, x: number, z: number): [number, number] => {
      const [dx, dz] = [x - sk.x, z - sk.z];
      const u = (dx * cos(sk.face) + dz * sin(sk.face)) / sk.a;
      const v = (-dx * sin(sk.face) + dz * cos(sk.face)) / sk.b;
      const e = 0.004;
      return [
        ((i % ROW) + clamp(u / EXTENT / 2 + 0.5, e, 1 - e)) / ROW,
        1 - (Math.floor(i / ROW) + clamp(v / EXTENT / 2 + 0.5, e, 1 - e)) / ROW,
      ];
    };
    const sheet = () => ({ pos: [] as number[], uv: [] as number[], soft: [] as number[], idx: [] as number[] });
    const [T, H] = [sheet(), sheet()];
    const trim = new Kit();
    this.took.paint = Math.round(performance.now() - tc);
    const tr = performance.now();
    const pixels = gt.getImageData(0, 0, size, size).data;
    this.took.read = Math.round(performance.now() - tr);
    TENTS.forEach((t, i) => {
      const sk = t.skin;
      const roosts = ROOSTS.filter((r) => r.skin === sk);
      const warm = (x: number, y: number, z: number) => {
        let h = 0;
        for (const r of roosts) h += Math.exp(-((x - r.at[0]) ** 2 + (z - r.at[2]) ** 2 + (y - r.at[1]) ** 2) / (sk.a * 0.42 + 6) ** 2);
        return Math.min(1, h);
      };
      const around = t.scallops * (small ? 6 : 8);
      const rings = Math.round((small ? 9 : 13) * mix(0.7, 1.15, clamp(sk.a / 70)));
      const grid: P3[] = [];
      for (let k = 0; k <= rings; k++)
        for (let j = 0; j < around; j++) {
          const q = (j / around) * TAU;
          const p = onSkin(sk, q, (k / rings) * hem(t, q));
          grid.push(p);
        }
      // The nearest corner goes to the pole itself, so that each peak is a peak.
      for (const p of t.poles) {
        let [best, least] = [0, 1e9];
        grid.forEach((g, n) => {
          const d = Math.hypot(g[0] - p.top[0], g[2] - p.top[2]);
          if (d < least && n < rings * around && n >= around) [best, least] = [n, d];
        });
        grid[best] = [p.top[0], 0, p.top[2]];
      }
      const o = T.pos.length / 3;
      grid.forEach((g) => {
        const { y, k } = tentAt(t, g[0], g[2]);
        T.pos.push(g[0], y, g[2]);
        T.uv.push(...uv(sk, i, g[0], g[2]));
        T.soft.push(0.25 + 0.75 * Math.min(1, k), warm(g[0], y, g[2]), i);
      });
      for (let k = 0; k < rings; k++)
        for (let j = 0; j < around; j++) {
          const [a, b] = [o + k * around + j, o + k * around + ((j + 1) % around)];
          if (k) T.idx.push(a, b, b + around);
          T.idx.push(a, b + around, a + around);
        }
      // The hem is corded, its tips have tassels.
      const c = coloursOf(sk);
      const n = around;
      trim.tube("plain", Array.from({ length: n + 1 }, (_, j): V3 => {
        const p = grid[rings * around + (j % n)];
        return [p[0], tentAt(t, p[0], p[2]).y, p[2]];
      }), 0.28, c[2] ?? BONE, 4);
      for (let j = 0; j < t.scallops; j++) {
        const q = ((j + 0.5) / t.scallops) * TAU;
        const p = onSkin(sk, q, hem(t, q));
        const y = tentAt(t, p[0], p[2]).y;
        trim.lathe("plain", p[0], y - 1.7, p[2], [[0.02, 0], [0.36, 0.3], [0.14, 1.2], [0.05, 1.8]], 5, c[1]);
      }
      // Hide.
      const [hr, ha] = [small ? 5 : 8, small ? 48 : 84];
      const h0 = H.pos.length / 3;
      for (let k = 0; k <= hr; k++)
        for (let j = 0; j < ha; j++) {
          const p = onSkin(sk, (j / ha) * TAU, k / hr);
          H.pos.push(...p);
          H.uv.push(...uv(sk, i, p[0], p[2]));
          H.soft.push(1 - k / hr, warm(...p) * 0.4, i);
        }
      for (let k = 0; k < hr; k++)
        for (let j = 0; j < ha; j++) {
          const [a, b] = [h0 + k * ha + j, h0 + k * ha + ((j + 1) % ha)];
          if (k) H.idx.push(a, b, b + ha);
          H.idx.push(a, b + ha, a + ha);
        }
      // Laced round with cord as thick as a person, and ribbed with rope below.
      trim.tube("plain", Array.from({ length: 73 }, (_, j): V3 => onSkin(sk, ((j % 72) / 72) * TAU, 1)), 0.62, "#c9a56a", 6);
      for (let j = 0; j < 72; j += 1) {
        const q = ((j + 0.5) / 72) * TAU;
        trim.beam("plain", onSkin(sk, q, 0.965), onSkin(sk, q + 0.03, 1.012), 0.16, "#5a3524", 3);
      }
      const ribs = sk.a > 50 ? 8 : 5;
      for (let j = 0; j < ribs; j++) {
        const q = (j / ribs) * Math.PI;
        const line = Array.from({ length: 9 }, (_, m): V3 => {
          const u = m / 4 - 1;
          const p = onSkin(sk, q + (u < 0 ? Math.PI : 0), Math.abs(u));
          return [p[0], p[1] - 0.7, p[2]];
        });
        trim.tube("plain", line, 0.3, "#a88753", 4);
      }
      // What each household couldn't fit in: nets of goods under the hide.
      for (let j = 0; j < Math.round(sk.a / 5); j++) {
        const p = onSkin(sk, dice(sk.seed + j) * TAU, 0.2 + 0.65 * dice(sk.seed + j + 40));
        const l = 1.5 + dice(j) * 2.5;
        trim.beam("plain", [p[0], p[1] - 0.6, p[2]], [p[0], p[1] - l, p[2]], 0.07, "#a88753", 3);
        const r = 0.8 + dice(sk.seed + j * 3) * 0.9;
        trim.ball("plain", p[0], p[1] - l - r * 0.9, p[2], r, ["#8a5a32", "#c08b45", "#6b7d4d", "#9c4636"][j % 4], 7, 1.15);
      }
      // Poles, with a cap over the vent and a pennant.
      t.poles.forEach((p, j) => {
        trim.tube("plain", [p.foot, p.top], [0.55, 0.3], "#e9dcc0", 7);
        // its collar lies on the hide where the pole comes through it (stranger, 28 Dec: at the skin's rim height it
        // floated over the dipped middle)
        trim.hoop("plain", p.foot[0], fromSkin(sk, p.foot[0], p.foot[2]).y + 0.2, p.foot[2], 0.95, 0.25, "#5a3524", false, 10);
        trim.lathe("plain", p.top[0], p.top[1] + 0.5, p.top[2], [[1.7, 0], [0.9, 0.9], [0.25, 2.2], [0.06, 5.2]], 9, c[(j + 1) % 3]);
        const way = 0.6 + dice(j + sk.seed) * 0.3;
        const l = 5 + sk.a * 0.05;
        const [fx, fz] = [cos(way), sin(way) * 0.4];
        const y = p.top[1] + 5.4;
        trim.tri("plain", [[p.top[0], y, p.top[2]], [p.top[0] + fx * l, y - 1.1, p.top[2] + fz * l], [p.top[0], y - 1.9, p.top[2]]], c[j % 3]);
      });
      for (const r of roosts) {
        trim.hoop("plain", r.at[0], r.at[1] - 0.9, r.at[2], 1.5, 0.16, "#7a4a2a", false, 12);
        trim.ball("glow", r.at[0], r.at[1] + 0.2, r.at[2], 0.95, "#ff9a3c", 8, 1.1);
        trim.tube("glow", [[r.at[0], r.at[1] + 0.2, r.at[2]], [r.at[0] + 1.3, r.at[1] - 0.4, r.at[2] + 0.5], [r.at[0] + 2.6, r.at[1] - 1.9, r.at[2] + 0.8]], [0.6, 0.35, 0.05], "#ff6a2a", 5);
      }
      const col = new THREE.Color(c[0]).lerp(new THREE.Color(c[1]), 0.4).lerp(new THREE.Color("#ff9a48"), 0.55);
      this.shines.push({ x: sk.x, y: sk.y + 4, z: sk.z, r: sk.a * 1.05, colour: col, power: 1 });
    });
    this.took.tents = Math.round(performance.now() - tc) - this.took.paint;
    const put = (q: ReturnType<typeof sheet>, m: THREE.Material, shade: boolean) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(q.pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(q.uv, 2));
      g.setAttribute("soft", new THREE.Float32BufferAttribute(q.soft, 3));
      g.setIndex(q.idx);
      g.computeVertexNormals();
      const o = new THREE.Mesh(g, m);
      o.castShadow = shade;
      o.receiveShadow = true;
      this.group.add(o);
      return o;
    };
    const cloth = (map: THREE.Texture, name: string, through: number, blow: number) => {
      const m = new THREE.MeshStandardMaterial({ map, roughness: name === "hide" ? 0.62 : 0.9, metalness: 0, side: THREE.DoubleSide });
      m.onBeforeCompile = (o) => {
        Object.assign(o.uniforms, { uTime: s.time, uWind: s.wind, uWindT: s.windT, uSunCol: { value: sun.color }, uSunTo2: s.sunAt, uDay: s.night });
        o.vertexShader = o.vertexShader
          .replace("#include <common>", "#include <common>\nattribute vec3 soft; varying vec3 vSoft; uniform float uTime,uWind,uWindT;")
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
            vSoft=soft;
            { float w=uTime*1.1+uWindT*1.6+soft.z*1.7; vec2 q=transformed.xz;
              float b=sin(q.x*.16+w)*sin(q.y*.13-w*.7)+.5*sin(q.x*.33-q.y*.29+w*1.9);
              transformed.y+=b*soft.x*${blow.toFixed(2)}*(.4+uWind); }`,
          );
        if (name === "hide") {
          // Near to, a hide is hide, not a stretched picture (review 9: blurred smears of brown): in the canyon's own
          // measure, the lengths of hide sewn together with pale stitches, small scales, and paths worn lighter where
          // people walk. It fades out with distance, where the picture is enough.
          o.vertexShader = o.vertexShader
            .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
            .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;");
          o.fragmentShader = o.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace(
            "#include <map_fragment>",
            `#include <map_fragment>
            {
              vec2 q=vWP.xz;
              float near_=1.-smoothstep(.15,.6,fwidth(q.x)+fwidth(q.y));
              float sx=q.x*.105+q.y*.035, f=fract(sx);
              float seam=1.-smoothstep(.0,.025,min(f,1.-f));
              float stitch=step(.55,fract(q.y*1.1-q.x*.37+floor(sx)*.5));
              vec2 c=q*vec2(1.5,1.8)+vec2(0.,floor(q.x*1.5)*.5); vec2 g=fract(c)-.5;
              float scale=smoothstep(.34,.5,length(g*vec2(1.,1.25)));
              float n=sin(q.x*.05+sin(q.y*.07)*2.)*sin(q.y*.043+1.7);
              float worn=smoothstep(.6,.92,abs(n));
              vec3 col=diffuseColor.rgb*(1.-.3*seam)*(1.-.14*scale);
              col=mix(col,col*1.3+vec3(.05,.035,.02),worn*.4);
              col=mix(col,vec3(.88,.78,.6),seam*stitch*.65);
              diffuseColor.rgb=mix(diffuseColor.rgb,col,near_);
            }`,
          );
        }
        o.fragmentShader = o.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vSoft; uniform vec3 uSunCol,uSunTo2; uniform float uDay;")
          .replace(
            "#include <lights_fragment_end>",
            `#include <lights_fragment_end>
            {
              vec3 wn=inverseTransformDirection(normal,viewMatrix);
              reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*max(-dot(wn,uSunTo2),0.)*${through.toFixed(2)}*(1.-uDay);
              // By night the phoenixes behind it burn through the cloth.
              reflectedLight.indirectDiffuse+=(diffuseColor.rgb*vec3(1.,.74,.46)*.62+vec3(.05,.015,.003))*(.25+vSoft.y)*uDay*${(through * 1.15).toFixed(2)};
            }`,
          );
      };
      const l = lit(m, s, name);
      if (name === "tent") {
        // A tent doesn't look for the colour of the tent over it.
        const was = l.onBeforeCompile;
        l.onBeforeCompile = (o, r) => {
          was.call(l, o, r);
          o.fragmentShader = o.fragmentShader.replace("directLight.color*=throughTent(vAt);", "");
        };
      }
      return l;
    };
    put(T, cloth(tex(tents), "tent", 1.5, 0.55), false);
    put(H, cloth(tex(hides), "hide", 0.8, 0.12), true);
    const g = trim.meshes({ plain: lit(new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true, side: THREE.DoubleSide }), s, "trim"), glow: new THREE.MeshBasicMaterial({ vertexColors: true, color: "#ffffff" }) } as never);
    g.traverse((o) => ((o as THREE.Mesh).receiveShadow = true));
    this.group.add(g);

    // From above: tint and height.
    const [w, h] = [1024, 746];
    const d = new Uint8Array(w * h * 4);
    // Tent by tent over only the pixels of its own square, in the same order as before (a later tent over an earlier
    // one), the same numbers: 28 Dec, every pixel asked all 36 tents and this took about 2 s of the build.
    for (let n = 0; n < TENTS.length; n++) {
      const t = TENTS[n];
      const R = t.skin.a * 1.1;
      const col = (x: number) => Math.round(((x / SPAN[0]) + 0.5) * w - 0.5);
      const row = (z: number) => Math.round(((z / SPAN[1]) + 0.5) * h - 0.5);
      const [i0, i1] = [Math.max(0, col(t.skin.x - R) - 1), Math.min(w - 1, col(t.skin.x + R) + 1)];
      const [j0, j1] = [Math.max(0, row(t.skin.z - R) - 1), Math.min(h - 1, row(t.skin.z + R) + 1)];
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const [x, z] = [((i + 0.5) / w - 0.5) * SPAN[0], ((j + 0.5) / h - 0.5) * SPAN[1]];
          if (Math.hypot(x - t.skin.x, z - t.skin.z) > R) continue;
          const o = (j * w + i) * 4;
          const { y, k } = tentAt(t, x, z);
          if (k > 0.93) continue;
          const [u, v] = uv(t.skin, n, x, z);
          const at = (Math.floor((1 - v) * size) * size + Math.floor(u * size)) * 4;
          // Cloth keeps most of the light to itself: what comes through is the colour, deepened.
          for (let c = 0; c < 3; c++) d[o + c] = 255 * mix(0.16, 1, Math.pow(pixels[at + c] / 255, 1.7)) * 0.72;
          d[o + 3] = Math.round((y / TENT_TOP) * 255);
        }
    }
    this.tints = new THREE.DataTexture(d, w, h);
    this.tints.magFilter = this.tints.minFilter = THREE.NearestFilter;
    this.tints.needsUpdate = true;
    this.took.shape = Math.round(performance.now() - tc) - this.took.paint;
  }
}
/** Lamps, roosts and tents as a picture from above, for rock and fog. Its fourth number is how high the light hangs. */
export function glowPicture(list: readonly Shine[]) {
  const [w, h] = [384, 280];
  const d = new Float32Array(w * h * 4);
  const sum = new Float32Array(w * h);
  for (const l of list) {
    const [u, v] = [(l.x / SPAN[0] + 0.5) * w, (l.z / SPAN[1] + 0.5) * h];
    const r = (l.r / SPAN[0]) * w * 1.5;
    for (let j = Math.max(0, Math.floor(v - r)); j <= Math.min(h - 1, v + r); j++)
      for (let i = Math.max(0, Math.floor(u - r)); i <= Math.min(w - 1, u + r); i++) {
        const q = Math.hypot(i - u, j - v) / r;
        const k = l.power * smooth(1, 0, q) ** 1.6;
        if (k <= 0) continue;
        const o = j * w + i;
        d[o * 4] += l.colour.r * k;
        d[o * 4 + 1] += l.colour.g * k;
        d[o * 4 + 2] += l.colour.b * k;
        d[o * 4 + 3] += l.y * k;
        sum[o] += k;
      }
  }
  const half = new Uint16Array(d.length);
  for (let i = 0; i < d.length; i++) {
    const v = i % 4 === 3 ? (sum[i >> 2] ? d[i] / sum[i >> 2] / TENT_TOP : 0) : d[i];
    half[i] = THREE.DataUtils.toHalfFloat(v);
  }
  const t = new THREE.DataTexture(half, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
export { SKINS };

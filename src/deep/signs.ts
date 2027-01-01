/**
 * A board with its name over every shop, made the way the people who keep it make things: goblins paint crooked
 * planks, gnomes engrave brass, trolls cut stone, orcs weld iron. All of them are on one sheet and one mesh.
 */
import * as THREE from "three";
import { dice } from "./base";
import { Kit, type V3 } from "./kit";
import { BUILDINGS, type Building } from "./register";
import type { Folk } from "./stone";

const [ACROSS, DOWN] = [8, 40];
const [CW, CH] = [512, 72];
const HIGH = 0.56;
type G = CanvasRenderingContext2D;
/** The outline of a board, and what is on it before its letters. Room is `w` by `CH`. */
const BOARD: Record<Folk, (g: G, w: number, n: number) => void> = {
  goblin(g, w, n) {
    // Two planks that were not meant for each other.
    const paint = ["#2f5a46", "#7a3a52", "#8a5a22", "#3c4a7a", "#6a3a28"];
    const c = paint[Math.floor(dice(n) * paint.length)];
    const s = (dice(n + 1) - 0.5) * 9;
    g.beginPath();
    g.moveTo(3, 6 + s);
    g.lineTo(w * 0.4, 3);
    g.lineTo(w - 4, 7 - s);
    g.lineTo(w - 9, CH / 2);
    g.lineTo(w - 3, CH - 6 - s);
    g.lineTo(w * 0.6, CH - 3);
    g.lineTo(5, CH - 7 + s * 0.6);
    g.lineTo(9, CH / 2 + 3);
    g.closePath();
    g.fillStyle = c;
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = "rgba(0,0,0,.22)";
    g.fillRect(0, CH / 2 - 1, w, 3);
    for (let i = 0; i < 9; i++) {
      g.fillStyle = `rgba(${i % 2 ? "0,0,0" : "255,240,210"},.08)`;
      g.fillRect(0, dice(n + i * 3) * CH, w, 2 + dice(n + i) * 4);
    }
    g.restore();
    g.strokeStyle = "#2a1b14";
    g.lineWidth = 4;
    g.stroke();
    g.fillStyle = "#c9b48a";
    for (const x of [16, w - 18])
      for (const y of [CH * 0.28, CH * 0.74]) g.fillRect(x, y, 5, 5);
  },
  gnome(g, w) {
    g.beginPath();
    g.roundRect(3, 5, w - 6, CH - 10, (CH - 10) / 2);
    const m = g.createLinearGradient(0, 5, 0, CH - 5);
    m.addColorStop(0, "#e9c978");
    m.addColorStop(0.45, "#b98a3c");
    m.addColorStop(1, "#7d5722");
    g.fillStyle = m;
    g.fill();
    g.strokeStyle = "#4d3414";
    g.lineWidth = 4;
    g.stroke();
    g.beginPath();
    g.roundRect(12, 13, w - 24, CH - 26, (CH - 26) / 2);
    g.fillStyle = "#33240f";
    g.fill();
  },
  troll(g, w, n) {
    // A slab with its corners knocked off.
    const k = (i: number) => 5 + dice(n + i * 7) * 14;
    g.beginPath();
    g.moveTo(k(1), 4);
    g.lineTo(w - k(2), 5);
    g.lineTo(w - 3, k(3));
    g.lineTo(w - 5, CH - k(4));
    g.lineTo(w - k(5), CH - 4);
    g.lineTo(k(6), CH - 5);
    g.lineTo(4, CH - k(7));
    g.lineTo(3, k(8));
    g.closePath();
    g.fillStyle = "#b9ab98";
    g.fill();
    g.save();
    g.clip();
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(${i % 3 ? "60,48,42" : "250,240,225"},.12)`;
      g.fillRect(dice(n + i) * w, dice(n + i * 2.3) * CH, 3 + dice(i) * 16, 2);
    }
    g.fillStyle = "rgba(40,30,26,.35)";
    g.fillRect(0, CH - 13, w, 13);
    g.restore();
    g.strokeStyle = "#544840";
    g.lineWidth = 4;
    g.stroke();
  },
  orc(g, w) {
    // Sheet iron with notched ends and rivets.
    g.beginPath();
    g.moveTo(4, 5);
    g.lineTo(w - 4, 5);
    g.lineTo(w - 16, CH / 2);
    g.lineTo(w - 4, CH - 5);
    g.lineTo(4, CH - 5);
    g.lineTo(16, CH / 2);
    g.closePath();
    const m = g.createLinearGradient(0, 0, 0, CH);
    m.addColorStop(0, "#54505a");
    m.addColorStop(1, "#2c2930");
    g.fillStyle = m;
    g.fill();
    g.strokeStyle = "#a3482a";
    g.lineWidth = 5;
    g.stroke();
    g.fillStyle = "#c9a08a";
    for (let x = 28; x < w - 20; x += 44)
      for (const y of [13, CH - 13]) {
        g.beginPath();
        g.arc(x, y, 2.6, 0, 7);
        g.fill();
      }
  },
};
/** Its letters: how they look, and how light or dark they are on that board. */
const LETTERS: Record<Folk, [string, string, string]> = {
  goblin: ['700 $px "Trebuchet MS", Verdana, sans-serif', "#ffeec2", "#1c100a"],
  gnome: ['600 $px Georgia, "Times New Roman", serif', "#ffe3a0", "#120b04"],
  troll: ['900 $px "Arial Black", Impact, sans-serif', "#2e2420", "#e6dccb"],
  orc: ['800 $px "Arial Narrow", Impact, sans-serif', "#ffd2a8", "#140d0c"],
};
const wideOf = (b: Building) => Math.min(b.w * 0.88, (HIGH * CW) / CH);

export function signs(small: boolean, night: { value: number }) {
  const shops = BUILDINGS.filter((b) => b.house?.shop).slice(0, ACROSS * DOWN);
  const scale = small ? 0.5 : 1;
  const c = document.createElement("canvas");
  c.width = ACROSS * CW * scale;
  c.height = DOWN * CH * scale;
  const g = c.getContext("2d")!;
  g.scale(scale, scale);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const [pos, uv, nor]: number[][] = [[], [], []];
  const k = new Kit();
  shops.forEach((b, i) => {
    const [cx, cy] = [(i % ACROSS) * CW, Math.floor(i / ACROSS) * CH];
    const wide = wideOf(b);
    const px = (wide / HIGH) * CH;
    const x0 = cx + (CW - px) / 2;
    g.save();
    g.translate(x0, cy);
    BOARD[b.folk](g, px, i * 3.7);
    g.restore();
    const [face, light, edge] = LETTERS[b.folk];
    // From near one reads it, and from afar it is a board with something on it: so as big as it goes.
    let font = 44;
    const set = () => (g.font = face.replace("$", String(font)));
    set();
    const long = g.measureText(b.name).width;
    font = Math.min(44, Math.floor((font * (px - 40)) / long));
    set();
    const at = [cx + CW / 2, cy + CH / 2 + 2, px - 34] as const;
    g.lineJoin = "round";
    g.strokeStyle = edge;
    g.lineWidth = Math.max(2, font * 0.13);
    g.strokeText(b.name, ...at);
    g.fillStyle = light;
    g.fillText(b.name, ...at);
    // Over the cloth or the iron in front, and a little crooked where a goblin put it up.
    const y = b.folk === "troll" ? 2.12 : 2.08;
    const z = b.d / 2 + (b.folk === "troll" ? 0.42 : 0.12);
    const tip = b.folk === "goblin" ? (dice(i * 1.7) - 0.5) * 0.09 : 0;
    const w = wide / 2;
    const [u0, u1] = [x0 / (ACROSS * CW), (x0 + px) / (ACROSS * CW)];
    const [v0, v1] = [(cy + CH) / (DOWN * CH), cy / (DOWN * CH)];
    k.at(b.x, b.y, b.z, b.face, () => {
      const p = (
        [
          [-w, y - tip * w, z],
          [w, y + tip * w, z],
          [w, y + HIGH + tip * w, z + 0.05],
          [-w, y + HIGH - tip * w, z + 0.05],
        ] as V3[]
      ).map((q) => k.to(q));
      const t = [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ];
      for (const j of [0, 1, 2, 0, 2, 3]) {
        pos.push(...p[j]);
        uv.push(...t[j]);
        nor.push(Math.sin(b.face), 0, Math.cos(b.face));
      }
    });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  const map = new THREE.CanvasTexture(c);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({
    ...{ map, emissiveMap: map, emissive: new THREE.Color("#ffd9b0") },
    // The outline is cut out of the sheet. With four samples a pixel its edge stays calm from afar.
    ...{ alphaTest: 0.4, alphaToCoverage: true, roughness: 0.7 },
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.userData.of = shops.map((b) => b.id);
  return {
    mesh,
    /** a material doesn't let go of its picture by itself */
    picture: map,
    /** a lamp hangs over each of them, whatever the hour */
    night: () => {
      m.emissiveIntensity = 0.2 + night.value * 0.18;
    },
  };
}

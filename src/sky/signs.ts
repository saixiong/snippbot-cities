/** A painted board with its name over the door of every shop. */
import * as THREE from "three";
import { Kit, type V3 } from "./kit";
import { dice } from "./plan";
import { BUILDINGS } from "./register";

const [ACROSS, DOWN] = [8, 32];
const [CW, CH] = [512, 64];
const HIGH = 0.5;
const BOARDS = [
  "#1f2f4d",
  "#4a2130",
  "#1f4038",
  "#3b2a4f",
  "#4a3420",
  "#20303a",
];

export function signs(small: boolean, night: { value: number }) {
  const shops = BUILDINGS.filter((b) => b.house?.shop);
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
  // More shops than boards would only leave the last without one.
  shops.slice(0, ACROSS * DOWN).forEach((b, i) => {
    const [cx, cy] = [(i % ACROSS) * CW, Math.floor(i / ACROSS) * CH];
    // The tower on its corner stands before the wall there.
    const spire = b.house!.spire;
    const wide = Math.min(b.w * (spire ? 0.62 : 0.86), (HIGH * CW) / CH);
    const px = (wide / HIGH) * CH;
    const x0 = cx + (CW - px) / 2;
    g.fillStyle = BOARDS[Math.floor(dice(b.x * 3 + b.z) * BOARDS.length)];
    g.fillRect(cx, cy, CW, CH);
    g.strokeStyle = "#e2b45a";
    g.lineWidth = 4;
    g.strokeRect(x0 + 5, cy + 5, px - 10, CH - 10);
    let font = 40;
    const set = () =>
      (g.font = `600 ${font}px Georgia, "Times New Roman", serif`);
    set();
    const long = g.measureText(b.name).width;
    font = Math.min(40, Math.floor((40 * (px - 30)) / long));
    set();
    g.fillStyle = "#ffe2a3";
    g.fillText(b.name, cx + CW / 2, cy + CH / 2 + 2, px - 24);
    const [w, y, z] = [wide / 2, 2.1, b.d / 2 + 0.09];
    const x = -spire * b.w * 0.16;
    const [u0, u1] = [x0 / (ACROSS * CW), (x0 + px) / (ACROSS * CW)];
    const [v0, v1] = [(cy + CH) / (DOWN * CH), cy / (DOWN * CH)];
    k.at(b.x, b.y, b.z, b.face, () => {
      const p = (
        [
          [x - w, y, z],
          [x + w, y, z],
          [x + w, y + HIGH, z],
          [x - w, y + HIGH, z],
        ] as V3[]
      ).map((q) => k.to(q));
      const at = [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ];
      for (const j of [0, 1, 2, 0, 2, 3]) {
        pos.push(...p[j]);
        uv.push(...at[j]);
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
    map,
    emissiveMap: map,
    emissive: new THREE.Color("#ffffff"),
    roughness: 0.6,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.userData.of = shops.slice(0, ACROSS * DOWN).map((b) => b.id);
  return {
    mesh,
    /** a material doesn't let go of its picture by itself */
    picture: map,
    night: () => {
      m.emissiveIntensity = 0.12 + night.value * 0.3;
    },
  };
}

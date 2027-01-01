/** The mountain: the cavern and its crystals, the leaning ring of loadstone, its painted ground, and the bed of lava. */
import * as THREE from "three";
import { choose, clamp, dice, mix, RAD, smooth, type P3 } from "./base";
import { Kit, type V3 } from "./kit";
import { TROUGHS } from "./lava";
import { AVENUE, AVENUES, BRIDGES, LANES, LOTS, RINGS, STREET } from "./plan";
import {
  at,
  BED,
  cave,
  CRYSTALS,
  districtAt,
  FALL_TOP,
  from,
  ground,
  hole,
  rim,
  ROOF,
  roofAt,
  SHAFT,
  SPOTS,
  under,
} from "./stone";
import { caved, cutaway, HASH, SPAN, type Weather } from "./stuff";

export const shade = (c: string, k: number) =>
  `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;
export const blend = (a: string, b: string, t: number) =>
  `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

/** Lamps along every street, on both sides of the avenues and round the edge. */
export const LAMPS: V3[] = (() => {
  const out: V3[] = [];
  const put = (x: number, z: number) => {
    if (SPOTS.some((s) => s.room && Math.hypot(s.x - x, s.z - z) < s.room - 1))
      return;
    out.push([x, ground(x, z), z]);
  };
  for (const u of RINGS)
    for (let t = 0; t < 360; t += 6.4)
      put(...at(t + u * 11, u + (u > 0.5 ? -0.0185 : 0.0185)));
  for (const t of AVENUES)
    for (let u = 0.06; u < 0.96; u += 0.09)
      for (const side of [-1, 1]) {
        const [x, z] = at(t, u);
        const a = t * RAD;
        put(x + Math.cos(a) * 2.3 * side, z - Math.sin(a) * 2.3 * side);
      }
  for (let t = 0; t < 360; t += 4.5) put(...at(t, 0.988));
  return out;
})();

// ── the ground of the city ───────────────────────────────────────────
const canvas = (size: number) => {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.setTransform(size / SPAN, 0, 0, size / SPAN, size / 2, size / 2);
  return [c, g] as const;
};
type G = CanvasRenderingContext2D;
const line = (
  g: G,
  pts: readonly (readonly number[])[],
  w: number,
  col: string,
  dash: number[] = [],
) => {
  g.beginPath();
  pts.forEach((p, i) =>
    i ? g.lineTo(p[0], p[p.length - 1]) : g.moveTo(p[0], p[p.length - 1]),
  );
  g.lineWidth = w;
  g.strokeStyle = col;
  g.setLineDash(dash);
  g.stroke();
  g.setLineDash([]);
};
const arc = (u: number) => Array.from({ length: 361 }, (_, i) => at(i, u));
/** What lies on the ground, part by part. Nobody ever paved it: this is the stone itself, and what was dropped on it. */
const SOIL: Record<string, string[]> = {
  goblin: ["#6b6062", "#7a6a62", "#5e565c", "#84725f"],
  gnome: ["#656975", "#70707a", "#5b606c", "#687a74"],
  troll: ["#74736c", "#807d74", "#676561", "#76825f"],
  orc: ["#625a64", "#6d6062", "#565058", "#7a6054"],
};
/** A line that wanders a little, as a path does that was never drawn. */
const worn = (pts: readonly (readonly number[])[], by: number, q: number) =>
  pts.map((p, i) => {
    const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]]; // prettier-ignore
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dz) || 1;
    const s =
      (Math.sin(i * 0.71 + q) + Math.sin(i * 0.29 + q * 2.3)) * by * 0.5;
    return [p[0] - (dz / l) * s, p[1] + (dx / l) * s];
  });
function streetsPicture(size: number) {
  const [c, g] = canvas(size);
  g.lineJoin = "round";
  g.lineCap = "round";
  g.fillStyle = "#5e5860";
  g.fillRect(-SPAN, -SPAN, SPAN * 2, SPAN * 2);
  const blot = (x: number, z: number, r: number, q: number) => {
    g.beginPath();
    for (let j = 0; j < 7; j++) {
      const a = (j / 7) * Math.PI * 2 + q;
      const e = r * (0.6 + dice(q * 9 + j) * 0.55);
      g.lineTo(x + Math.cos(a) * e, z + Math.sin(a) * e);
    }
    g.closePath();
    g.fill();
  };
  for (let i = 0; i < 9000; i++) {
    const [x, z] = at(dice(i) * 360, dice(i * 3 + 1));
    g.fillStyle = choose(SOIL[districtAt(from(x, z).turn).folk], i);
    g.globalAlpha = 0.5;
    blot(x, z, 0.4 + dice(i * 7) ** 2 * 2.8, dice(i * 11) * 6);
  }
  // Cracks in the rock, thin and long.
  for (let i = 0; i < 1500; i++) {
    let [x, z] = at(dice(i * 1.3) * 360, dice(i * 2.9));
    let a = dice(i * 5.3) * 6.3;
    const pts = [[x, z]];
    for (let j = 0; j < 6; j++) {
      a += (dice(i * 7 + j) - 0.5) * 1.5;
      x += Math.cos(a) * 0.7;
      z += Math.sin(a) * 0.7;
      pts.push([x, z]);
    }
    g.globalAlpha = 0.55;
    line(g, pts, 0.05 + dice(i) * 0.07, i % 4 ? "#28242c" : "#7a5a48");
  }
  g.globalAlpha = 1;
  // Where feet, hooves and wheels go, the stone is lighter: thousands of dabs, so that no edge is a line.
  let dab = 1;
  const way = (
    pts: readonly (readonly number[])[],
    wide: number,
    q: number,
  ) => {
    const path = worn(pts, 0.25, q);
    g.globalAlpha = 0.55;
    line(g, path, wide * 0.86, "#8b7f78");
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      for (let j = 0; j < l * wide * 2.6; j++) {
        const [t, s] = [dice(dab), (dice(dab + 0.31) + dice(dab + 0.77) - 1) * 1.15]; // prettier-ignore
        dab += 1.37;
        const x = mix(a[0], b[0], t) - ((b[1] - a[1]) / l) * s * wide * 0.5;
        const z = mix(a[1], b[1], t) + ((b[0] - a[0]) / l) * s * wide * 0.5;
        // Most polished in the middle.
        const bright = 1 - Math.abs(s);
        g.fillStyle = choose(bright > 0.55 ? ["#b8a893", "#c2b19a", "#aa9c8c"] : ["#90857c", "#9d9084", "#786e6c", "#867d80"], dab); // prettier-ignore
        g.globalAlpha = 0.24 + bright * 0.22;
        blot(x, z, 0.12 + dice(dab * 3) * 0.36, dab);
      }
    }
    // Ruts, in pieces, and never quite side by side; here and there water stands in one.
    for (const s of [-0.42, 0.42]) {
      const rut = worn(pts, 0.2, q + s * 3).map((p, i, all) => {
        const n = all[Math.min(all.length - 1, i + 1)];
        const m = all[Math.max(0, i - 1)];
        const l = Math.hypot(n[0] - m[0], n[1] - m[1]) || 1;
        return [p[0] - ((n[1] - m[1]) / l) * s, p[1] + ((n[0] - m[0]) / l) * s];
      });
      for (let i = 0; i < rut.length - 3; i += 3) {
        if (dice(i * 1.7 + q + s) < 0.3) continue;
        g.globalAlpha = 0.25 + dice(i + q) * 0.35;
        line(g, rut.slice(i, i + 4), 0.1 + dice(i * 3 + q) * 0.12, "#453c3e");
      }
    }
    g.globalAlpha = 1;
  };
  for (const [i, u] of RINGS.entries()) way(arc(u), STREET, i * 5.1);
  g.globalAlpha = 0.6;
  line(g, worn(arc(0.99), 0.3, 2), 1.8, "#80736c");
  line(g, worn(arc(0.012), 0.3, 7), 1.8, "#8a7a6c");
  g.globalAlpha = 1;
  for (const l of LANES) {
    const n = Math.max(8, Math.round((l.to - l.from) * 70));
    way(
      Array.from({ length: n }, (_, i) =>
        at(l.turn, mix(l.from, l.to, i / (n - 1))),
      ),
      l.wide,
      l.turn,
    );
  }
  for (const s of SPOTS) {
    if (!s.room) continue;
    // A yard, trodden flat all round what stands in it.
    const r = s.room + 0.5;
    for (const [f, col, much] of [
      [1.06, "#2e2a32", 0.6],
      [1, "#857a74", 0.8],
      [0.86, "#9c8e80", 0.6],
      [0.66, "#b09f8c", 0.4],
    ] as const) {
      g.globalAlpha = much;
      g.fillStyle = col;
      g.beginPath();
      for (let j = 0; j < 40; j++) {
        const a = (j / 40) * Math.PI * 2;
        const e = r * f * (0.96 + 0.05 * Math.sin(a * 5 + s.x) + 0.04 * dice(j + s.z)); // prettier-ignore
        g.lineTo(s.x + Math.cos(a) * e, s.z + Math.sin(a) * e);
      }
      g.closePath();
      g.fill();
    }
  }
  // Slag gravel, ore that fell off a cart, and puddles of warm water.
  const onWay = () => {
    const i = Math.floor(n++ * 1.0);
    const u = choose(RINGS, i * 1.7) + (dice(i * 2.3) - 0.5) * 0.024;
    return at(dice(i * 3.7) * 360, u);
  };
  let n = 1;
  for (let i = 0; i < 9000; i++) {
    const [x, z] = i % 2 ? onWay() : at(dice(i * 1.9) * 360, dice(i * 4.3));
    g.globalAlpha = 0.75;
    g.fillStyle = choose(["#2c2830", "#9a8c7a", "#6a4a3a", "#55606a", "#37323a"], i); // prettier-ignore
    blot(x, z, 0.05 + dice(i * 3) * 0.1, i);
  }
  for (let i = 0; i < 260; i++) {
    const [x, z] = onWay();
    const r = 0.25 + dice(i * 7) * 0.5;
    g.globalAlpha = 0.6;
    g.fillStyle = "#25303c";
    blot(x, z, r * 1.1, i * 0.7);
    g.globalAlpha = 0.5;
    g.fillStyle = "#4a6672";
    blot(x, z, r * 0.75, i * 0.7);
  }
  g.globalAlpha = 1;
  g.lineCap = "butt";
  return c;
}
/** Seen from above, where lava (red) and lamps (green) throw light. Drawn again when a trough goes dark. */
export function glowsPicture(size: number) {
  const [c, g] = canvas(size);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.colorSpace = THREE.NoColorSpace;
  const pool = (x: number, z: number, r: number, k: number, lava: boolean) => {
    const f = g.createRadialGradient(x, z, 0, x, z, r);
    const col = lava ? "255,0,0" : "0,255,0";
    f.addColorStop(0, `rgba(${col},${k})`);
    f.addColorStop(0.4, `rgba(${col},${k * 0.42})`);
    f.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = f;
    g.fillRect(x - r, z - r, r * 2, r * 2);
  };
  const draw = (hot: ReadonlyMap<string, number> | null) => {
    // As much light as there is lava, and none from a pit that has gone dark.
    const much = (id: string) => (hot ? (hot.get(id) ?? 0) : 1);
    const lit = (x: number, z: number, r: number, k: number) =>
      k > 0 && pool(x, z, r, k, true);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#000";
    g.fillRect(-SPAN, -SPAN, SPAN * 2, SPAN * 2);
    g.globalCompositeOperation = "lighter";
    for (const [x, , z] of LAMPS) pool(x, z, 4, 0.5, false);
    for (const s of SPOTS) if (s.room) pool(s.x, s.z, s.room * 1.5, 0.4, false);
    for (const r of TROUGHS)
      for (let i = 0; i < r.pts.length; i += 2)
        lit(r.pts[i][0], r.pts[i][2], 8.5, 0.24 * much(r.id));
    for (const s of SPOTS)
      if (s.hot) lit(s.x, s.z, s.room * 1.9, 0.6 * much(`in ${s.id}`));
    for (const l of LOTS)
      if (l.tap) lit(l.x, l.z, 5, 0.3 * much(`tap ${l.tap}`));
    t.needsUpdate = true;
  };
  draw(null);
  return { texture: t, draw };
}

/** The top of the stone, as one mesh with a painted picture. */
export function land(small: boolean, w: Weather) {
  const [A, M] = [420, 70];
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= A; i++) {
    const a = (i / A) * Math.PI * 2;
    for (let j = 0; j <= M; j++) {
      const d = mix(hole(a), rim(a), j / M);
      const [x, z] = [Math.sin(a) * d, Math.cos(a) * d];
      pos.push(x, ground(x, z), z);
      uv.push(x / SPAN + 0.5, z / SPAN + 0.5);
      if (i < A && j < M) {
        const o = i * (M + 1) + j;
        idx.push(o, o + 1, o + M + 1, o + 1, o + M + 2, o + M + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const map = new THREE.CanvasTexture(streetsPicture(small ? 2048 : 4096));
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = caved(
    new THREE.MeshStandardMaterial({
      ...{ map, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide },
      // Trodden rock and slag: any lighter and it is taken for snow.
      color: "#d6c2ae",
      ...{ bumpMap: map, bumpScale: small ? 1 : 2 },
    }),
    w,
    "ground",
  );
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  return { mesh, pictures: [map] };
}

/** The stone itself, from below and at both edges: black loadstone with iron in it, and its field frozen in ribs. */
export function loadstone(k: Kit) {
  const [N, M] = [168, 22];
  const P = (i: number, j: number): V3 => {
    const a = ((i % N) / N) * Math.PI * 2;
    // Along the underside, from the hole to the edge; the ends stand up to the ground.
    const u = j / M;
    const x0 = Math.sin(a);
    const z0 = Math.cos(a);
    const d = mix(hole(a) - 0.25, rim(a) + 0.35, u);
    const top = j === 0 || j === M;
    const n = dice((i % N) * 13.1 + j * 71.7);
    const y = top
      ? ground(x0 * d, z0 * d) + 0.03
      : under(x0 * d, z0 * d) + (n - 0.5) * 3.6;
    // It bulges: the sides are not straight walls.
    const b = top ? 0 : Math.cos(u * Math.PI) * -2.6 + (n - 0.5) * 1.6;
    return [x0 * (d + b), y, z0 * (d + b)];
  };
  const tones = ["#3b3842", "#45414b", "#33313b", "#4c4650", "#3f3b41"];
  for (let i = 0; i < N; i++)
    for (let j = 0; j < M; j++) {
      const [a, b, c, d] = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
      const n = dice(i * 7 + j * 3);
      const col = shade(choose(tones, i * 3 + j), 0.86 + n * 0.28);
      k.tri("plain", [a, b, d], col);
      k.tri("plain", [b, c, d], shade(col, 0.95));
    }
  // Spikes of iron filings stand along the field, all pointing the same way round.
  for (let i = 0; i < 420; i++) {
    const [turn, u] = [dice(i * 1.7) * 360, 0.08 + dice(i * 5) * 0.86];
    const [x, z] = at(turn, u);
    const y = under(x, z) + 0.8;
    const a = turn * RAD;
    const long = 2 + dice(i * 3) ** 2 * 9;
    k.tube(
      "metal",
      [
        [x, y, z],
        [
          x + Math.cos(a) * long * 0.22,
          y - long * 0.55,
          z - Math.sin(a) * long * 0.22,
        ],
        [
          x + Math.cos(a) * long * 0.55,
          y - long,
          z - Math.sin(a) * long * 0.55,
        ],
      ],
      [0.5 + dice(i) * 0.7, 0.3, 0.02],
      choose(["#54505c", "#6b5348", "#46434f"], i),
      5,
    );
  }
  // Broken rock left standing round the edge and round the hole, and a chain from stake to stake.
  for (const [at_, tall] of [
    [rim, 1.2],
    [hole, 1.4],
  ] as const) {
    const R = 260;
    for (let i = 0; i < R; i++) {
      const [p, q] = [i, i + 1].map((n) => {
        const a = (n / R) * Math.PI * 2;
        const d = at_(a) + (at_ === rim ? -0.25 : 0.25);
        return [Math.sin(a) * d, Math.cos(a) * d];
      });
      const [x, z] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const turn = Math.atan2(x, z) / RAD;
      if (
        at_ === rim &&
        BRIDGES.some(
          (b) => Math.abs(b.turn - turn) * RAD * 105 < b.wide / 2 + 0.5,
        )
      )
        continue;
      k.at(
        x,
        ground(x, z),
        z,
        Math.atan2(q[0] - p[0], q[1] - p[1]) - Math.PI / 2,
        () => {
          const l = Math.hypot(p[0] - q[0], p[1] - q[1]);
          const n = i * 3.7 + (at_ === rim ? 0 : 900);
          k.box("plain", 0, -1.2, 0, l + 0.1, 1.36, 0.5, choose(tones, i));
          for (let j = 0; j < 2; j++) {
            const h = tall * (0.3 + dice(n + j) * 0.4);
            const r = l * (0.26 + dice(n + j * 2.3) * 0.08);
            k.lathe("plain", (j - 0.5) * l * 0.52, -0.1, (dice(n + j * 5) - 0.5) * 0.1, [[r, 0], [r * 0.92, h * 0.6], [r * 0.45, h], [0, h * 1.04]], 5, shade("#7f7678", 0.7 + dice(n + j * 7) * 0.5), 0, n + j); // prettier-ignore
          }
          if (i % 3 === 0)
            k.beam("metal", [0, 0, 0], [0, tall, 0], 0.07, "#4a4550", 5);
          // It sags between its stakes.
          const sag = (e: number) => tall - 0.1 - 0.24 * Math.sin((((i + 3000 + e) % 3) / 3) * Math.PI); // prettier-ignore
          k.beam("metal", [-l / 2, sag(-0.5), 0], [l / 2, sag(0.5), 0], 0.05, "#5d5560", 4); // prettier-ignore
        },
      );
    }
  }
}

/** The stone's own skin: ribs of iron in it, and its field, a cold light that runs along them. */
export function magnetic(m: THREE.Material, w: Weather) {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    s.uniforms.uField = w.time;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRib;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvRib=position;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vRib; uniform float uField;${HASH}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float ra=atan(vRib.x,vRib.z), rd=length(vRib.xz);
        float bend=fbm(vec2(ra*5.,vRib.y*.07))*2.4+fbm(vec2(rd*.12,ra*9.))*1.3;
        float rib=abs(fract(ra*8.+bend)-.5)*2.;
        float ore=smoothstep(.86,.97,1.-rib);
        diffuseColor.rgb*=.8+.5*fbm(vec2(ra*46.,vRib.y*.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.15,.09),ore*.75);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        { float seam=smoothstep(.955,1.,rib); float run=pow(.5+.5*sin(vRib.y*.22+uField*1.1+floor(ra*8.+bend)*2.1),6.);
          totalEmissiveRadiance+=vec3(.12,.42,1.)*seam*(.12+1.5*run)*smoothstep(8.,-6.,vRib.y+18.*vRib.z/110.); }`,
      );
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `field ${key()}`;
  return m;
}

// ── the cavern ───────────────────────────────────────────────────────
const noise3 = (x: number, y: number, z: number) =>
  Math.sin(x * 0.11 + Math.sin(z * 0.07 + 1.3) * 1.7) *
    Math.sin(y * 0.13 + Math.sin(x * 0.05) * 1.4) *
    0.6 +
  Math.sin(z * 0.21 + y * 0.17 + 2) * Math.sin(x * 0.19 - y * 0.11) * 0.4;
export const wallAt = (a: number, y: number): P3 => {
  const d = cave(a, y);
  const [x, z] = [Math.sin(a) * d, Math.cos(a) * d];
  const n = noise3(x, y, z);
  const ledge = 2.6 * Math.sin(y * 0.21 + Math.sin(a * 6) * 2.4);
  const k = smooth(ROOF + 4, ROOF - 14, y) * 0.8 + 0.2;
  const r = d + (n * 7 + ledge) * k;
  return [Math.sin(a) * r, y, Math.cos(a) * r];
};
const TONES = ["#2fb4e8", "#35d3b4", "#8a5cf0", "#3f7cf0"];
export function cavern(w: Weather) {
  const [A, H] = [260, 92];
  const top = FALL_TOP + 16;
  const Y = (j: number) => mix(BED - 5, top, (j / H) ** 1.02);
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  const strata = [
    "#4a4a62",
    "#3c4058",
    "#5a5168",
    "#454a5e",
    "#57495a",
    "#38394e",
  ];
  for (let j = 0; j <= H; j++)
    for (let i = 0; i <= A; i++) {
      const a = (i / A) * Math.PI * 2;
      const [x, y, z] = wallAt(a, Y(j));
      const jag = (dice((i % A) * 3.7 + j * 19.3) - 0.5) * (y > ROOF ? 2 : 5);
      const d = Math.hypot(x, z) || 1;
      pos.push(x * (1 + jag / d), y + jag * 0.5, z * (1 + jag / d));
      const s = (y + noise3(x, y, z) * 9) / 9;
      const f = ((s % 6) + 6) % 6;
      c.set(strata[Math.floor(f)]).lerp(
        new THREE.Color(strata[(Math.floor(f) + 1) % 6]),
        smooth(0.55, 1, f % 1),
      );
      // Veins of ore, and moss where daylight comes down the shaft.
      if (dice((i % A) * 5.3 + j * 7.1) > 0.972)
        c.lerp(new THREE.Color("#b07a4c"), 0.7);
      if (y > ROOF - 8)
        c.lerp(new THREE.Color("#5f8a52"), clamp((y - ROOF + 8) / 60) * 0.8);
      c.multiplyScalar(0.86 + dice(i * 1.1 + j) * 0.28);
      col.push(c.r, c.g, c.b);
      if (i < A && j < H) {
        const o = j * (A + 1) + i;
        idx.push(o, o + A + 1, o + 1, o + 1, o + A + 1, o + A + 2);
      }
    }
  // The light a crystal throws on the rock about it, once and for all.
  const gem = new Float32Array(pos.length);
  const tones = TONES.map((t) => new THREE.Color(t));
  for (const q of CRYSTALS) {
    const reach = q.size * 3.4 + 8;
    for (let i = 0; i < pos.length; i += 3) {
      const [dx, dy, dz] = [
        pos[i] - q.at[0],
        pos[i + 1] - q.at[1],
        pos[i + 2] - q.at[2],
      ];
      if (Math.abs(dy) > reach || Math.abs(dx) > reach || Math.abs(dz) > reach)
        continue;
      const l =
        Math.max(0, 1 - Math.hypot(dx, dy, dz) / reach) ** 2 *
        (0.7 + q.size * 0.09);
      const t = tones[q.tone];
      gem[i] += t.r * l;
      gem[i + 1] += t.g * l;
      gem[i + 2] += t.b * l;
    }
  }
  const flat = new THREE.BufferGeometry();
  flat.setAttribute("gem", new THREE.BufferAttribute(gem, 3));
  flat.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  flat.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  flat.setIndex(idx);
  const g = flat.toNonIndexed();
  flat.dispose();
  g.computeVertexNormals();
  const own = new THREE.MeshStandardMaterial({
    ...{ vertexColors: true, roughness: 0.93, metalness: 0, flatShading: true },
    side: THREE.DoubleSide,
  });
  own.onBeforeCompile = (s) => {
    s.uniforms.uNightly = w.night;
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec3 gem; varying vec3 vGem;",
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGem=gem;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vGem; uniform float uNightly;",
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vGem*(diffuseColor.rgb*2.2+.05)*(.5+.7*uNightly);",
      );
  };
  const m = cutaway(caved(own, w, "cavern"), "cavern");
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.name = "cavern";
  return mesh;
}
/** Needles of rock from the roof and up from the bed, on the cavern's wall. */
export function needles(k: Kit) {
  for (let i = 0; i < 300; i++) {
    const a = dice(i * 1.9) * Math.PI * 2;
    const d = mix(SHAFT + 5, cave(a, 78) - 6, dice(i * 4.1) ** 0.75);
    const [x, z] = [Math.sin(a) * d, Math.cos(a) * d];
    const y = roofAt(x, z) + 5;
    const long = 9 + dice(i * 2.7) ** 2.6 * 34;
    const r = 0.8 + long * 0.075;
    k.lathe(
      "plain",
      ...([x, y - long, z] as const),
      [
        [0, 0],
        [r * 0.24, long * 0.26],
        [r * 0.55, long * 0.62],
        [r * 1.2, long * 0.86],
        [r * 2.4, long],
      ],
      7,
      choose(["#4a4860", "#5a5064", "#3f425a"], i),
    );
  }
}
/** Clusters of crystal in the roof, which is what the city calls its stars. */
export function crystals(k: Kit) {
  for (const c of CRYSTALS) {
    const [x, y, z] = c.at;
    const tone = TONES[c.tone];
    // They grow out of the rock towards the middle and down.
    const [nx, ny, nz] = (() => {
      const l = Math.hypot(x, z);
      const down = smooth(50, 120, y);
      const v = [
        (-x / l) * (1 - down * 0.72),
        -0.25 - down,
        (-z / l) * (1 - down * 0.72),
      ];
      const n = Math.hypot(...v);
      return v.map((q) => q / n);
    })();
    const many = 4 + Math.floor(dice(c.seed) * 5);
    for (let i = 0; i < many; i++) {
      const [p, q, s] = [1, 2, 3].map(
        (n) => dice(c.seed * 9.7 + i * 3.1 + n) - 0.5,
      );
      const long = c.size * (i ? 0.35 + dice(c.seed + i) * 0.5 : 1);
      const v = [nx + p * 0.9, ny + q * 0.7, nz + s * 0.9];
      const l = Math.hypot(...v);
      const e = v.map((u) => u / l);
      const o: V3 = [x + p * c.size * 0.4, y + 0.8, z + s * c.size * 0.4];
      const to = (f: number): V3 => [
        o[0] + e[0] * long * f,
        o[1] + e[1] * long * f,
        o[2] + e[2] * long * f,
      ];
      const r = long * 0.115 + 0.22;
      // Six flat sides, each with a light of its own, and a point that is brighter.
      const u = new THREE.Vector3(e[1], e[2], e[0])
        .cross(new THREE.Vector3(...e))
        .normalize();
      const v2 = new THREE.Vector3(...e).cross(u);
      const at_ = (f: number, w_: number, n: number): V3 => {
        const [c0, s0] = [
          Math.cos((n / 6) * Math.PI * 2),
          Math.sin((n / 6) * Math.PI * 2),
        ];
        const o_ = to(f);
        return [0, 1, 2].map(
          (j) =>
            o_[j] + (u.getComponent(j) * c0 + v2.getComponent(j) * s0) * w_ * r,
        ) as V3;
      };
      for (let n = 0; n < 6; n++) {
        const k0 =
          0.34 +
          0.66 * (0.5 + 0.5 * Math.cos((n / 6) * Math.PI * 2 + i)) ** 1.4;
        k.quad(
          "glow",
          [
            at_(-0.1, 0.7, n),
            at_(-0.1, 0.7, n + 1),
            at_(0.36, 1, n + 1),
            at_(0.36, 1, n),
          ],
          shade(tone, k0 * 0.5),
        );
        k.quad(
          "glow",
          [
            at_(0.36, 1, n),
            at_(0.36, 1, n + 1),
            at_(0.76, 0.9, n + 1),
            at_(0.76, 0.9, n),
          ],
          shade(tone, k0 * 0.85),
        );
        k.tri(
          "glow",
          [at_(0.76, 0.9, n), at_(0.76, 0.9, n + 1), to(1)],
          blend(shade(tone, k0), "#e8ffff", 0.3 * k0),
        );
      }
    }
  }
}

// ── the bed ──────────────────────────────────────────────────────────
/** It boils and churns: crust that tears, bright seams, and arcs of lava thrown up and falling back, as on the sun. */
export function lavaBed(w: Weather, small: boolean) {
  const group = new THREE.Group();
  const g = new THREE.RingGeometry(0.5, 215, small ? 90 : 150, small ? 34 : 60);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: w.time, uBed: w.bed },
    vertexShader: `uniform float uTime; varying vec3 vP; varying float vUp;${HASH}
      void main(){ vec3 p=position; float t=uTime;
        float n=fbm(p.xz*.021+vec2(t*.021,-t*.017)); float m=noise2(p.xz*.06+vec2(-t*.09,t*.07));
        float l=length(p.xz); float well=exp(-l*l/260.);
        vUp=n*9.+m*3.4-6.+well*(3.+1.4*sin(t*3.)); p.y+=vUp; vP=p;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform float uTime,uBed; varying vec3 vP; varying float vUp;${HASH}
      void main(){ vec2 p=vP.xz*.032; float t=uTime*.05;
        vec2 q=vec2(fbm(p+t),fbm(p*1.1-t*.8+4.7)); vec2 r=vec2(fbm(p*1.7+q*2.6+vec2(1.7,9.2)+t*1.6),fbm(p*1.7+q*2.6+vec2(8.3,2.8)-t*1.3));
        float f=fbm(p*1.4+r*2.9);
        float seam=1.-abs(fbm(p*3.4+r*3.6-t)*2.-1.); seam=smoothstep(.72,.98,seam);
        float heat=smoothstep(.34,.82,f)*.5+seam*.6+max(0.,vUp)*.04;
        heat+=exp(-dot(vP.xz,vP.xz)/700.)*.6; heat*=mix(.55,1.12,smoothstep(.3,.62,fbm(vP.xz*.013+uTime*.006)));
        heat*=.82+.18*sin(uTime*.7+f*9.);
        vec3 c=mix(vec3(.05,.012,.01),vec3(.42,.045,.012),smoothstep(0.,.35,heat));
        c=mix(c,vec3(1.,.24,.03),smoothstep(.3,.72,heat)); c=mix(c,vec3(1.,.72,.24),smoothstep(.72,1.2,heat));
        gl_FragColor=vec4(c*(.75+heat*.5)*uBed,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sea = new THREE.Mesh(g, m);
  sea.position.y = BED;
  sea.name = "bed";
  group.add(sea);
  // Flares: half rings that rise out of the bed, hang, and tear.
  const N = small ? 16 : 30;
  const arc_ = new THREE.TorusGeometry(1, 0.055, 7, 34, Math.PI);
  const flares = new THREE.InstancedMesh(
    arc_,
    new THREE.ShaderMaterial({
      ...{
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      },
      side: THREE.DoubleSide,
      uniforms: { uTime: w.time, uBed: w.bed },
      vertexShader: `attribute vec4 own; uniform float uTime; varying float vA; varying float vS; varying float vL;${HASH}
        void main(){ float life=fract(uTime*own.y+own.x); vL=life; float a=atan(position.y,position.x); vS=a/3.14159;
          float up=sin(life*3.14159); float grow=pow(up,.6);
          vec3 p=position; float th=mix(.55,1.5,noise2(vec2(a*4.+own.x*40.,uTime*1.3)));
          vec3 mid=vec3(cos(a),sin(a),0.); p=mid+(p-mid)*th*(1.-.5*life);
          p.y=p.y*grow*own.z*(1.+.2*noise2(vec2(a*3.,uTime+own.x*9.)))-.06; p.x*=.75+.35*life; p.z+=sin(a*2.+own.x*7.)*.14*own.w;
          vA=smoothstep(0.,.12,life)*(1.-smoothstep(.62,1.,life));
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uTime,uBed; varying float vA,vS,vL;${HASH}
        void main(){ float n=noise2(vec2(vS*16.-uTime*2.2,vL*6.)); float tear=smoothstep(vL*1.1-.35,vL*1.1,n+.25);
          vec3 c=mix(vec3(1.,.16,.02),vec3(1.,.7,.25),n*(1.-vL*.7)); gl_FragColor=vec4(c*.95*uBed,vA*tear*.85);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
    N,
  );
  const own = new Float32Array(N * 4);
  const M = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    const [a, d] = [
      dice(i * 2.3) * Math.PI * 2,
      26 + dice(i * 5.7) ** 0.6 * 140,
    ];
    const size = 7 + dice(i * 3.9) ** 1.6 * 17;
    M.compose(
      new THREE.Vector3(Math.sin(a) * d, BED - 1, Math.cos(a) * d),
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        dice(i * 8.1) * 6.3,
      ),
      new THREE.Vector3(size, size, size),
    );
    flares.setMatrixAt(i, M);
    own.set(
      [
        dice(i * 1.7),
        0.045 + dice(i * 6.1) * 0.06,
        0.8 + dice(i) * 0.9,
        dice(i * 9),
      ],
      i * 4,
    );
  }
  arc_.setAttribute("own", new THREE.InstancedBufferAttribute(own, 4));
  flares.frustumCulled = false;
  flares.renderOrder = 2;
  group.add(flares);
  return group;
}
/** Daylight, from the hole down: a slanted column one can see, and the bright sky at its upper end. */
export function daylight(
  w: Weather,
  tone: { value: THREE.Color },
  power: { value: number },
) {
  const group = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 1, 48, 1, true),
    new THREE.ShaderMaterial({
      ...{ transparent: true, depthWrite: false, side: THREE.DoubleSide },
      blending: THREE.AdditiveBlending,
      uniforms: { uSun: w.sun, uTime: w.time, uTone: tone, uPower: power },
      vertexShader: `uniform vec3 uSun; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vY;
        void main(){ vUv=uv; float y=mix(${(BED + 60).toFixed(1)},${(FALL_TOP + 8).toFixed(1)},uv.y); vY=y;
          vec3 p=vec3(position.x*41.,y,position.z*41.); p.xz-=uSun.xz*(${ROOF.toFixed(1)}-y)/max(.05,uSun.y);
          vN=normalize(vec3(position.x,0.,position.z)); vec4 v=viewMatrix*vec4(p,1.); vN=(viewMatrix*vec4(vN,0.)).xyz; vV=normalize(-v.xyz); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `uniform float uTime,uPower; uniform vec3 uTone; varying vec2 vUv; varying vec3 vN,vV; varying float vY;${HASH}
        void main(){ float rim_=abs(dot(normalize(vN),vV)); float soft=smoothstep(0.,.85,rim_);
          float ray=.6+.4*noise2(vec2(vUv.x*34.,uTime*.05)); ray*=.75+.25*noise2(vec2(vUv.x*90.,vY*.01-uTime*.03));
          float a=soft*soft*ray*smoothstep(${(BED + 60).toFixed(1)},60.,vY)*.085*uPower;
          gl_FragColor=vec4(uTone*a,1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  shaft.frustumCulled = false;
  shaft.renderOrder = 6;
  const sky = new THREE.Mesh(
    new THREE.CircleGeometry(64, 48).rotateX(Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { uTone: tone, uPower: power, uTime: w.time },
      side: THREE.DoubleSide,
      vertexShader:
        "varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `uniform vec3 uTone; uniform float uPower,uTime; varying vec2 vP;${HASH}
        void main(){ float c=fbm(vP*.05+uTime*.012); vec3 blue=mix(vec3(.015,.03,.09),vec3(.26,.5,.86),clamp(uPower,0.,1.));
          vec3 col=mix(blue,mix(blue,uTone,.8)*1.15,smoothstep(.45,.75,c));
          float s=step(.9975,hash21(floor(vP*3.)))*(1.-clamp(uPower*2.,0.,1.)); gl_FragColor=vec4(col+s,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.position.y = FALL_TOP + 14;
  group.add(shaft, sky);
  return group;
}
export { AVENUE };

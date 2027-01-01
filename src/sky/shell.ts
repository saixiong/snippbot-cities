/**
 * The outside of a building as something one can open: walls that make way for the eye wherever it is,
 * with their papered inside showing behind the rooms. Its shape and the rooms' come from the same drawing.
 */
import * as THREE from "three";
import type { Stuff } from "./kit";
import type { Level } from "./levels";
import { clip, depth, type Body, type Loop, type P2 } from "./shape";
import type { Stuffs } from "./stuff";

/** What the card has to know to open a house. One for all the materials of a building. */
export interface Opening {
  /** 0 is shut, 1 is open: the front goes from the roof down */
  open: { value: number };
  /** the roof and the lowest floor, in the world */
  top: { value: number };
  foot: { value: number };
  /** over this height the walls stay: the roof */
  roof: { value: number };
  /** nothing over this is drawn: one floor is looked at from above */
  lid: { value: number };
  /** the floor looked at by itself: the edges of its outline in the world, how many there are, and its middle */
  edges: { value: THREE.Vector4[] };
  round: { value: number };
  mid: { value: THREE.Vector2 };
  /** the height from which something is in the way of it, and how far it has come (0 to 1): nothing of the
   * outside stands between that floor and the eye */
  seen: { value: THREE.Vector2 };
  /** where each floor begins, and the paper on its walls */
  floors: { value: number[] };
  papers: { value: THREE.Color[] };
  many: { value: number };
  /** how big one of the rooms' units is */
  unit: { value: number };
  /** the way to the eye, over the ground */
  eye: { value: THREE.Vector2 };
}
export const MOST = 40;
export const EDGES = 48;
export const opening = (): Opening => ({
  ...{ open: { value: 0 }, top: { value: 1 }, foot: { value: 0 } },
  ...{ roof: { value: 1 }, lid: { value: 1e6 }, many: { value: 0 } },
  edges: { value: Array.from({ length: EDGES }, () => new THREE.Vector4()) },
  ...{ round: { value: 0 }, mid: { value: new THREE.Vector2() } },
  seen: { value: new THREE.Vector2(0, 0) },
  floors: { value: new Array(MOST + 1).fill(1e6) },
  papers: { value: Array.from({ length: MOST }, () => new THREE.Color()) },
  ...{ unit: { value: 1 }, eye: { value: new THREE.Vector2(0, 1) } },
});
const NAMES: Record<keyof Opening, string> = {
  ...{ open: "uOpen", top: "uTop", foot: "uFoot", roof: "uRoof" },
  ...{ lid: "uLid", floors: "uFloors", papers: "uPapers", many: "uMany" },
  ...{ unit: "uUnit", eye: "uEye" },
  ...{ edges: "uEdges", round: "uRound", mid: "uMid", seen: "uSeen" },
};
const HEAD = `
uniform float uOpen,uTop,uFoot,uRoof,uLid,uUnit; uniform vec2 uEye,uMid,uSeen; uniform vec4 uEdges[${EDGES}]; uniform int uMany,uRound;
uniform float uFloors[${MOST + 1}]; uniform vec3 uPapers[${MOST}]; varying vec3 vCutAt; varying vec3 vAway;
int floorAt(float y){ int n=0; for(int i=0;i<${MOST};i++){ if(i>=uMany) break; if(y>=uFloors[i]-.001) n=i; } return n; }
bool before(){
  float y=vCutAt.y;
  if(vAway.z<.1||uSeen.y<=0.||y<uSeen.x||cameraPosition.y<=y) return false;
  // Where the look goes on through this and meets the floor.
  vec2 p=mix(cameraPosition.xz,vCutAt.xz,(cameraPosition.y-uSeen.x)/(cameraPosition.y-y));
  p=uMid+(p-uMid)/uSeen.y;
  int n=0;
  for(int i=0;i<${EDGES};i++){
    if(i>=uRound) break;
    vec4 e=uEdges[i];
    if((e.y>p.y)==(e.w>p.y)) continue;
    if(p.x<e.x+(p.y-e.y)*(e.z-e.x)/(e.w-e.y)) n+=e.w>e.y?1:-1;
  }
  return n!=0;
}
bool gone(){
  float y=vCutAt.y;
  if(y>uLid||before()) return true;
  // The underside of what is over the floor next to it.
  if(vAway.z>.1&&uSeen.y>.5&&!gl_FrontFacing&&abs(normalize(cross(dFdx(vCutAt),dFdy(vCutAt))).y)>.98) return true;
  if(vAway.z<.5||uOpen<=0.) return false;
  if(y<mix(uTop+.05,uFoot-.05,uOpen)||y>uRoof||y<uFoot) return false;
  if(vAway.z>1.5) return dot(vAway.xy,uEye)>.12;
  // A wall that turns to the eye goes down floor by floor, so nothing is gone from one picture to the next.
  float d=dot(vAway.xy,normalize(cameraPosition.xz-vCutAt.xz));
  if(d<=0.) return false;
  int n=floorAt(y);
  return y-uFloors[n]>(uFloors[n+1]-uFloors[n])*(1.-smoothstep(0.,.25,d));
}`;
/** Makes a stuff one that can be opened. The other changes to it stay. */
export function openable(mats: Stuffs, o: Opening): Stuffs {
  for (const [name, m] of Object.entries(mats)) {
    const was = m.onBeforeCompile;
    const key = m.customProgramCacheKey.bind(m);
    const paper = name === "stone" || name === "metal" || name === "plain";
    m.onBeforeCompile = (s, r) => {
      was.call(m, s, r);
      vertex(s, o);
      s.fragmentShader = s.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>${HEAD}\nbool vIn=false;`,
        )
        .replace(
          "#include <clipping_planes_fragment>",
          "#include <clipping_planes_fragment>\nif(gone()) discard;",
        );
      if (!paper) return;
      // Seen from within, a wall has the paper of its floor, a panel at its foot, and its own windows.
      s.fragmentShader = s.fragmentShader
        .replace(
          "#include <roughnessmap_fragment>",
          /* glsl */ `#include <roughnessmap_fragment>
          vIn=uOpen>0.&&vAway.z>.5&&vAway.z<1.5&&!gl_FrontFacing&&vCutAt.y>uFoot-.01&&vCutAt.y<uRoof+.01;
          if(vIn){
            int n=floorAt(vCutAt.y);
            float up=(vCutAt.y-uFloors[n])/uUnit;
            float glassy=${name === "stone" ? "gWin" : "0."};
            vec3 c=uPapers[n]*(up<1.?.62:1.);
            c=mix(c,vec3(.8,.55,.2),smoothstep(.96,1.,up)*(1.-smoothstep(1.05,1.09,up)));
            diffuseColor.rgb=mix(c,vec3(.5,.62,.9),glassy*.9);
            roughnessFactor=.85;${name === "stone" ? "gLit=0.;" : ""}
          }`,
        )
        .replace(
          "#include <metalnessmap_fragment>",
          "#include <metalnessmap_fragment>\nif(vIn) metalnessFactor=0.;",
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>\nif(vIn) totalEmissiveRadiance=diffuseColor.rgb*.16+${name === "stone" ? "vec3(.3,.4,.7)*gWin*.35" : "vec3(0.)"};`,
        );
    };
    m.customProgramCacheKey = () => `${key()} open ${name}`;
  }
  return mats;
}
const vertex = (
  s: { uniforms: Record<string, unknown>; vertexShader: string },
  o: Opening,
) => {
  for (const [k, n] of Object.entries(NAMES))
    s.uniforms[n] = o[k as keyof Opening];
  s.vertexShader = s.vertexShader
    .replace(
      "#include <common>",
      "#include <common>\nattribute vec3 away; varying vec3 vCutAt; varying vec3 vAway;",
    )
    .replace(
      "#include <project_vertex>",
      /* glsl */ `#include <project_vertex>
      vec4 cutAt=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        cutAt=instanceMatrix*cutAt;
      #endif
      vCutAt=(modelMatrix*cutAt).xyz; vAway=vec3((modelMatrix*vec4(away.x,0.,away.y,0.)).xz,away.z);`,
    );
};
/** The shadow of the outside goes with it, from the roof down, whichever side the light is on. */
export function shadowOf(o: Opening): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (s) => {
    vertex(s, o);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>${HEAD}`)
      .replace(
        "#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\nif(vCutAt.y>uLid||(vAway.z>.1&&uSeen.y>.5&&vCutAt.y>uSeen.x)||(vAway.z>.5&&vCutAt.y>uFoot&&vCutAt.y>mix(uTop+.05,uFoot-.05,uOpen))) discard;",
      );
  };
  return m;
}

/** A corner with everything that goes with it. */
type Corner = {
  p: [number, number, number];
  n: [number, number, number];
  c: [number, number, number];
  w: [number, number, number, number];
};
const mix = (a: Corner, b: Corner, t: number): Corner => {
  const m = <T extends number[]>(x: T, y: T) =>
    x.map((v, i) => v + (y[i] - v) * t) as T;
  return { p: m(a.p, b.p), n: m(a.n, b.n), c: m(a.c, b.c), w: m(a.w, b.w) };
};
/** Of the outside, but no wall. What is in the rooms has nothing here at all. */
const STAYS: [number, number, number] = [0, 0, 0.25];
const BLANK: Corner["w"] = [0, 0, 0, 0];

/** Its outside without whatever lies within its rooms, and with what each part of it has to make way for. */
export function shellOf(
  body: Body,
  levels: readonly Level[],
): Map<Stuff, THREE.BufferGeometry> {
  const closed = levels.filter((l) => !l.open && l.loops.length);
  const foot = levels[0].y;
  const walls = new Set(
    closed
      .flatMap((l) => [...l.loops, ...l.heads])
      .flatMap((l) => [l.of, ...(l.parts ?? [])]),
  );
  const box = (l: Loop) => {
    const xs = l.pts.map((p) => p[0]);
    const zs = l.pts.map((p) => p[1]);
    return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  };
  const rooms = closed.flatMap((v) =>
    v.loops.map((l) => ({ l, y0: v.y - 0.02, y1: v.y + v.h, b: box(l) })),
  );
  const axis = middleOf(closed[0]?.loops[0]?.pts ?? [[0, 0]]);
  /** How far within the nearest room of that height a spot is, and which way its wall looks. */
  const outside = (x: number, y: number, z: number) => {
    let best = -Infinity;
    let side: P2 = [0, 0];
    for (const l of closed) {
      const up = y < l.y ? l.y - y : Math.max(0, y - l.y - l.h);
      for (const { pts } of l.loops) {
        const d = depth(pts, x, z) - up * 3;
        if (d <= best) continue;
        best = d;
        side = sideOf(pts, x, z);
      }
    }
    return { d: best, side };
  };
  // Of what is no wall: a roof stays, a cup beside the house stays, a spout goes when one looks at it
  // from its end, and what is on a wall goes with that wall.
  const kinds = new Map<number, "stays" | "side" | P2>();
  {
    const all = new Map<
      number,
      {
        x: number;
        z: number;
        n: number;
        far: number;
        near: number;
        y0: number;
        y1: number;
      }
    >();
    body.soups.forEach(({ pos }, s) => {
      for (let t = 0; t < pos.length / 9; t++) {
        const of = body.of[s][t];
        if (walls.has(of)) continue;
        const v = all.get(of) ?? {
          x: 0,
          z: 0,
          n: 0,
          far: Infinity,
          near: -Infinity,
          y0: Infinity,
          y1: -Infinity,
        };
        for (let j = 0; j < 9; j += 3) {
          const [x, y, z] = pos.subarray(t * 9 + j, t * 9 + j + 3);
          v.x += x;
          v.z += z;
          v.n++;
          v.y0 = Math.min(v.y0, y);
          v.y1 = Math.max(v.y1, y);
        }
        const [x, y, z] = [0, 1, 2].map(
          (j) => (pos[t * 9 + j] + pos[t * 9 + 3 + j] + pos[t * 9 + 6 + j]) / 3,
        );
        const { d } = outside(x, y, z);
        v.far = Math.min(v.far, d);
        v.near = Math.max(v.near, d);
        all.set(of, v);
      }
    });
    const high = closed[0] ? closed[0].y + closed[0].h : 0;
    for (const [of, v] of all) {
      const [x, z] = [v.x / v.n, v.z / v.n];
      // Whatever begins where the rooms under it end is a roof, unless there is a room in it.
      const over = closed.some(
        (l) =>
          v.y0 > l.y + l.h * 0.6 && l.loops.some((o) => depth(o.pts, x, z) > 0),
      );
      const within = closed.some(
        (l) =>
          l.y + l.h * 0.5 > v.y0 &&
          l.y + l.h * 0.5 < v.y1 &&
          l.loops.some((o) => depth(o.pts, x, z) > -0.6),
      );
      const [a, b] = [x - axis[0], z - axis[1]];
      const l = Math.hypot(a, b);
      // What the house stands on stays, too.
      if (v.y1 < foot + 0.05) kinds.set(of, "stays");
      else if (over && !within) kinds.set(of, "stays");
      else if (v.near < -0.3 && v.y1 < high) kinds.set(of, "stays");
      else if (v.far < -1.4 && l > 2)
        kinds.set(of, [(a / l) * 0.18, (b / l) * 0.18]);
      // A slab at one side goes as a whole; what goes round the house, wherever one looks at it.
      else if (l > 1.2) kinds.set(of, outside(x, (v.y0 + v.y1) / 2, z).side);
      else kinds.set(of, "side");
    }
  }
  const out = new Map<Stuff, THREE.BufferGeometry>();
  const top = Math.max(...levels.map((l) => l.y + l.h));
  body.soups.forEach(({ stuff, pos, nor, col, win }, s) => {
    const [P, N, C, W, A]: number[][] = [[], [], [], [], []];
    const put = (c: Corner, away: [number, number, number]) => {
      P.push(...c.p);
      N.push(...c.n);
      C.push(...c.c);
      W.push(...c.w);
      A.push(...away);
    };
    for (let t = 0; t < pos.length / 9; t++) {
      const of = body.of[s][t];
      const v3 = (a: Float32Array, i: number) =>
        [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]] as Corner["p"];
      let pieces: Corner[][] = [
        [0, 1, 2].map((j): Corner => {
          const i = t * 3 + j;
          return {
            ...{ p: v3(pos, i), n: v3(nor, i), c: v3(col, i) },
            w: win?.length
              ? ([...win.slice(i * 4, i * 4 + 4)] as Corner["w"])
              : BLANK,
          };
        }),
      ];
      const tri = pieces[0].map((c) => c.p);
      const [y0, y1] = [
        Math.min(...tri.map((p) => p[1])),
        Math.max(...tri.map((p) => p[1])),
      ];
      // Where a wall begins or ends it is closed, just where a floor lies now.
      if (y1 - y0 < 0.004 && walls.has(of)) {
        for (const r of rooms)
          if (Math.abs(r.y0 + 0.02 - y0) < 0.06)
            pieces = pieces.flatMap((one) =>
              without(one, r.l.pts, y0 - 1, y0 + 1, 0),
            );
        if (!pieces.length) continue;
      }
      if (y1 > foot && y0 < top)
        for (const r of rooms) {
          if (r.l.of === of || y1 <= r.y0 || y0 >= r.y1) continue;
          if (
            tri.every((p) => p[0] < r.b[0]) ||
            tri.every((p) => p[0] > r.b[1])
          )
            continue;
          if (
            tri.every((p) => p[2] < r.b[2]) ||
            tri.every((p) => p[2] > r.b[3])
          )
            continue;
          const by = r.l.of === -2 ? 0.5 : r.l.of === -1 ? 0.25 : 0.03;
          pieces = pieces.flatMap((one) =>
            without(one, r.l.pts, r.y0, r.y1, by),
          );
          if (!pieces.length) break;
        }
      if (!pieces.length) continue;
      const u = tri[1].map((v, i) => v - tri[0][i]);
      const v = tri[2].map((x, i) => x - tri[0][i]);
      const face: P2 = [u[1] * v[2] - u[2] * v[1], u[0] * v[1] - u[1] * v[0]];
      const flat =
        Math.hypot(...face) /
        (Math.hypot(face[0], face[1], u[2] * v[0] - u[0] * v[2]) || 1);
      const kind = kinds.get(of);
      for (const one of pieces) {
        const away = (c: Corner): [number, number, number] => {
          const [x, y, z] = c.p;
          if (!closed.length || kind === "stays") return STAYS;
          if (!kind) {
            // A wall is gone when one looks at its outside.
            if (flat < 0.12) return STAYS;
            const l = Math.hypot(...face) || 1;
            // The inner side of a thick wall goes with its outer side.
            const { side } = outside(x, y, z);
            const by =
              (side[0] * face[0] + side[1] * face[1]) / l < -0.5 ? -l : l;
            return [face[0] / by, face[1] / by, 1];
          }
          if (kind !== "side") return [...kind, 2];
          return [...outside(x, y, z).side, 2];
        };
        const as = one.map(away);
        for (let i = 1; i < one.length - 1; i++)
          for (const j of [0, i, i + 1]) put(one[j], as[j]);
      }
    }
    if (!P.length) return;
    const g = out.get(stuff);
    const all: [string, number[], number][] = [
      ...([
        ["position", P, 3],
        ["normal", N, 3],
        ["color", C, 3],
      ] as [string, number[], number][]),
      ["away", A, 3],
      ...(stuff === "stone"
        ? ([["win", W, 4]] as [string, number[], number][])
        : []),
    ];
    const next = new THREE.BufferGeometry();
    for (const [name, a, n] of all) {
      const was = g?.getAttribute(name)?.array as Float32Array | undefined;
      const b = new Float32Array((was?.length ?? 0) + a.length);
      if (was) b.set(was);
      b.set(a, was?.length ?? 0);
      next.setAttribute(name, new THREE.BufferAttribute(b, n));
    }
    out.set(stuff, next);
  });
  return out;
}
const middleOf = (p: readonly P2[]): P2 => [
  p.reduce((a, q) => a + q[0], 0) / p.length,
  p.reduce((a, q) => a + q[1], 0) / p.length,
];
/** Which way the nearest wall of an outline looks. */
const sideOf = (pts: readonly P2[], x: number, z: number): P2 => {
  let least = Infinity;
  let out: P2 = [0, 1];
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dz);
    if (l < 1e-6) continue;
    const d = (dx * (z - a[1]) - dz * (x - a[0])) / l;
    if (d < least) [least, out] = [d, [dz / l, -dx / l]];
  }
  return out;
};
/** What of a flat piece isn't within the walls of a room. */
function without(
  one: Corner[],
  pts: readonly P2[],
  y0: number,
  y1: number,
  by: number,
): Corner[][] {
  const kept: Corner[][] = [];
  let rest = one;
  const cut = (f: (c: Corner) => number) => {
    const off = clip(rest, (c) => -f(c), mix);
    if (off.length) kept.push(off);
    rest = clip(rest, f, mix);
  };
  // Nothing is cut that lies wholly outside.
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dz);
    if (l < 1e-6) continue;
    if (
      one.every((c) => (dx * (c.p[2] - a[1]) - dz * (c.p[0] - a[0])) / l <= by)
    )
      return [one];
  }
  cut((c) => c.p[1] - y0);
  if (rest.length) cut((c) => y1 - c.p[1]);
  for (let i = 0; i < pts.length && rest.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dz);
    if (l < 1e-6) continue;
    cut((c) => (dx * (c.p[2] - a[1]) - dz * (c.p[0] - a[0])) / l - by);
  }
  return kept;
}

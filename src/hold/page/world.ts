/**
 * Every call the page makes to the drawn city, in one file. The page knows only `Screen`; this file knows the lead's
 * `World` (`../world.ts`), its register (`../register.ts`), the places (`../land.ts`) and the rooms (`world.rooms`).
 * With `?stand` in the address, or when the world can't be built, a simple stand-in is drawn instead: the four
 * tiers as stepped plates and each building as a box where the register has it. Picking, the camera and the rides
 * work on the register's numbers, so they are the same over both.
 */
import * as THREE from "three";
import type { HoldSeen, Weather } from "./types";
import { cityControls, PACE, TILT, TURN } from "../../controls";
import { follow } from "../../over";
import { Steer } from "./steer";
import type { World } from "../world";
import type { Free } from "../rooms/view";

/** A building or place the page can hover, click and open: the register's numbers, nothing drawn. */
export interface Box {
  id: string;
  kind: "house" | "landmark" | "place";
  tier: number;
  x: number;
  y: number;
  z: number;
  face: number;
  w: number;
  d: number;
  high: number;
  floors: number;
}
export type Ride = "trolley" | "boat" | "caravan" | "walk";
export type View = { what: "city" | "outside" | "inside"; id: string; floor: number | "all"; level: number | null; from: Ride | null };
export interface ScreenEvents {
  /** a building under the pointer (x, y: over its top, where its name and "See Inside" go), or somebody (at the pointer) */
  onHover(id: string | null, x: number, y: number): void;
  /** a building or place was pressed: it is open now */
  onPick(id: string | null): void;
  /** somebody in the street was pressed: who they are and what they do; null when the camera leaves them */
  onTell?(words: string | null, x: number, y: number): void;
  /** a point was pressed that becomes the middle */
  onMark?(x: number, y: number): void;
  /** where the name and the button of the building under the pointer are drawn now */
  tag?(): DOMRect | null;
  onView(v: View): void;
}
export interface Screen {
  /** what kind of drawing this is */
  readonly real: boolean;
  /** the camera is still on its way */
  readonly moving: boolean;
  /** pictures a second, over the last second */
  readonly fps: number;
  /** flies to a building or place and keeps it in the middle */
  focus(id: string): void;
  /** "See Inside": opens it, every floor or one */
  show(id: string, floor: number | "all"): void;
  /** back outside, to the building that was open */
  exterior(): void;
  /** out of the building or the ride, to the city round it (Escape does the same) */
  back(): boolean;
  /** nearer (under 1) or further, and round by radians: the buttons */
  zoomBy(by: number): void;
  turnBy(yaw: number): void;
  /** looks from higher (more than nothing) or lower, by radians */
  tiltBy(pitch: number): void;
  /** For checks: the eye, what it looks at, and where on the screen the top of a building is. */
  camera(): { eye: number[]; to: number[]; lens: number };
  topAt(id: string): [number, number] | null;
  /** looks at one tier, or the whole city */
  level(tier: number | null): void;
  /** the hour of the city (where its people are) and the hour it is lit as, when a light was asked for */
  hour(h: number, light?: number): void;
  weather(w: Weather): void;
  /** whether the trolley runs: it comes to rest and starts again softly */
  trolley(on: boolean): void;
  ride(kind: Ride | null): void;
  /** what is on the screen, for the chat */
  seen(): Pick<HoldSeen, "what" | "id" | "floor" | "near" | "light" | "level" | "from" | "floors">;
  /** a small picture of the screen, as a JPEG data address */
  shot(): string;
  destroy(): void;
}

// ── numbers only: tested without a canvas ──

export const TIERS = ["Northfoot", "Northleg", "Northbod", "Northhead"] as const;
/** The middle of the city and where one sees all of it from. One unit is about two metres; +y is up. */
export const MIDDLE: [number, number, number] = [0, 36, -70];
export const OVERVIEW: [number, number, number] = [0, 165, 210];

/** Where a ray from the eye first meets a box, or null. The box stands on its foot and is turned by `face`. */
export function hitBox(o: THREE.Vector3, d: THREE.Vector3, b: Box): number | null {
  const c = Math.cos(-b.face);
  const s = Math.sin(-b.face);
  const px = o.x - b.x;
  const pz = o.z - b.z;
  const lo = [px * c + pz * s, o.y - b.y, -px * s + pz * c];
  const ld = [d.x * c + d.z * s, d.y, -d.x * s + d.z * c];
  const min = [-b.w / 2, 0, -b.d / 2];
  const max = [b.w / 2, Math.max(1, b.high), b.d / 2];
  let near = -Infinity;
  let far = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-9) {
      if (lo[i] < min[i] || lo[i] > max[i]) return null;
      continue;
    }
    let a = (min[i] - lo[i]) / ld[i];
    let b2 = (max[i] - lo[i]) / ld[i];
    if (a > b2) [a, b2] = [b2, a];
    near = Math.max(near, a);
    far = Math.min(far, b2);
    if (near > far) return null;
  }
  return far < 0 ? null : Math.max(0, near);
}

/**
 * The nearest building along a ray, among those of the tier looked at (all, when none is). A place's box is its whole
 * round of ground, so a house standing in it would never be pointed at: a place only where no house is hit.
 */
export function pick(o: THREE.Vector3, d: THREE.Vector3, boxes: readonly Box[], tier: number | null = null): string | null {
  let best: string | null = null;
  let at = Infinity;
  const places: { b: Box; t: number }[] = [];
  for (const b of boxes) {
    if (tier !== null && b.tier !== tier) continue;
    const t = hitBox(o, d, b);
    if (t === null) continue;
    if (b.kind === "place") places.push({ b, t });
    else if (t < at) [best, at] = [b.id, t];
  }
  if (best) return best;
  // A place standing within another's ground (a castle tower in the High Keep's) is the one meant when both are hit.
  const within = (a: Box, o2: Box) => a !== o2 && Math.abs(a.x - o2.x) < o2.w / 2 && Math.abs(a.z - o2.z) < o2.d / 2 && a.w * a.d < o2.w * o2.d;
  const inner = places.filter((p) => !places.some((q) => within(q.b, p.b)));
  return inner.sort((p, q) => p.t - q.t)[0]?.b.id ?? null;
}

/**
 * How far along a ray the first solid thing is: the ground and the rock (`ground` of the land), or a house or landmark
 * by its box. Places are left out: their boxes are their whole round of open ground. Null when nothing is within `far`.
 */
export function solidAlong(ground: (x: number, z: number) => number, boxes: readonly Box[], o: THREE.Vector3, d: THREE.Vector3, far: number, tops?: Tops, skip?: ReadonlySet<string>): number | null {
  let best: number | null = null;
  // The open building (its roof off) and the neighbours folded out of the eye's way are no wall: one looks into them.
  const gone = skip?.size ? boxes.filter((b) => skip.has(b.id)) : [];
  const inGone = (x: number, z: number) =>
    gone.some((b) => {
      const [c, s] = [Math.cos(-b.face), Math.sin(-b.face)];
      const [px, pz] = [x - b.x, z - b.z];
      return Math.abs(px * c + pz * s) < b.w / 2 + 0.6 && Math.abs(-px * s + pz * c) < b.d / 2 + 0.6;
    });
  for (const b of boxes) {
    if (b.kind === "place" || skip?.has(b.id)) continue;
    const t = hitBox(o, d, b);
    if (t !== null && t <= far && (best === null || t < best)) best = t;
  }
  const end = best ?? far;
  for (let t = 0; t <= end; t += 0.5) {
    const [x, z] = [o.x + d.x * t, o.z + d.z * t];
    const y = o.y + d.y * t;
    if (y < ground(x, z) || (tops && y < tops(x, z) && !inGone(x, z))) return t;
  }
  return best;
}
/** How far along a ray the ground begins, or null when it doesn't within `end`. It asks at every half unit, so `ground` has to
 * be a table (`topsOf`): the land's own `ground` takes a tenth of a second for one line of sight. */
export function groundAlong(ground: Tops, o: THREE.Vector3, d: THREE.Vector3, end: number): number | null {
  const under = (t: number) => o.y + d.y * t < ground(o.x + d.x * t, o.z + d.z * t) - 0.1;
  for (let t = 0.5; t <= end; t += 0.5) {
    if (!under(t)) continue;
    let [low, high] = [t - 0.5, t];
    for (let i = 0; i < 4; i++) {
      const mid = (low + high) / 2;
      if (under(mid)) high = mid;
      else low = mid;
    }
    return high;
  }
  return null;
}
/** How high what is drawn stands, seen from straight above: x, z to the top of whatever stands there. */
export type Tops = (x: number, z: number) => number;
/**
 * The top of everything the city is drawn with, from one picture taken straight down (walls, wall towers, the castle,
 * the terraces' rock columns, houses, bridges): each texel holds the height of the highest surface over it, in two
 * bytes. Asked for the highest of a texel and its neighbours (`round`), so a narrow tower is never missed between two.
 */
export function topsOf(renderer: THREE.WebGLRenderer, geos: Iterable<THREE.BufferGeometry>, span = { x0: -300, x1: 300, z0: -340, z1: 260 }, n = 1024, round = 1): Tops {
  const [LO, HI] = [-60, 340];
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: "varying float vY; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `varying float vY; void main(){ float v = clamp((vY - (${LO.toFixed(1)})) / ${(HI - LO).toFixed(1)}, 0.0, 1.0) * 255.0; gl_FragColor = vec4(floor(v) / 255.0, fract(v), 0.0, 1.0); }`,
  });
  const scene = new THREE.Scene();
  for (const g of geos) scene.add(new THREE.Mesh(g, mat));
  const cam = new THREE.OrthographicCamera(span.x0, span.x1, -span.z0, -span.z1, 1, HI - LO + 20);
  cam.position.set(0, HI + 10, 0);
  cam.up.set(0, 0, -1);
  cam.lookAt(0, 0, 0);
  const rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true });
  const was = renderer.getRenderTarget();
  const clear = renderer.getClearColor(new THREE.Color()).clone();
  const alpha = renderer.getClearAlpha();
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  renderer.render(scene, cam);
  const px = new Uint8Array(n * n * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, n, n, px);
  renderer.setRenderTarget(was);
  renderer.setClearColor(clear, alpha);
  rt.dispose();
  mat.dispose();
  const h = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) h[i] = px[i * 4] === 0 && px[i * 4 + 1] === 0 ? -Infinity : LO + ((px[i * 4] + px[i * 4 + 1] / 255) / 255) * (HI - LO);
  return (x, z) => {
    const u = Math.floor(((x - span.x0) / (span.x1 - span.x0)) * n);
    // The picture's rows go from z1 (its foot) to z0.
    const v = Math.floor(((span.z1 - z) / (span.z1 - span.z0)) * n);
    let top = -Infinity;
    for (let a = -round; a <= round; a++)
      for (let b = -round; b <= round; b++) {
        const [i, j] = [u + a, v + b];
        if (i >= 0 && j >= 0 && i < n && j < n) top = Math.max(top, h[j * n + i]);
      }
    return top;
  };
}
export interface Shot {
  eye: [number, number, number];
  to: [number, number, number];
}
/** Where the camera stands for one building: before its front, a little above, far enough to see all of it. */
export function viewOf(b: Box, inside = false): Shot {
  const size = Math.max(b.w, b.d, b.high, 4);
  const far = inside ? size * 1.6 + 4 : size * 2.4 + 8;
  // From outside it looks down over the street, so that a taller neighbour in front doesn't hide what was picked.
  const up = inside ? 0.55 : 0.85;
  const a = b.face + 0.35;
  const y = b.y + b.high * 0.45;
  return {
    eye: [b.x + Math.sin(a) * far, y + far * up, b.z + Math.cos(a) * far],
    to: [b.x, y, b.z],
  };
}
/** Where the camera stands for a whole tier. */
export function viewOfTier(boxes: readonly Box[], tier: number | null): Shot {
  if (tier === null) return { eye: OVERVIEW, to: MIDDLE };
  const mine = boxes.filter((b) => b.tier === tier);
  if (!mine.length) return { eye: OVERVIEW, to: MIDDLE };
  const m = mine.reduce((a, b) => [a[0] + b.x / mine.length, a[1] + b.y / mine.length, a[2] + b.z / mine.length], [0, 0, 0]);
  const spread = Math.max(...mine.map((b) => Math.hypot(b.x - m[0], b.z - m[2])), 20);
  return { eye: [m[0], m[1] + spread * 0.75 + 12, m[2] + spread * 1.25 + 20], to: [m[0], m[1], m[2]] };
}
/** A path for a ride: points the eye goes through, and where it looks. */
export function ridePath(kind: Ride, boxes: readonly Box[]): Shot[] {
  const at = (id: string) => boxes.find((b) => b.id === id);
  const p = (b: Box | undefined, up = 3, out = 0): [number, number, number] =>
    b ? [b.x + Math.sin(b.face) * out, b.y + up, b.z + Math.cos(b.face) * out] : MIDDLE;
  const low = at("lowstation");
  const leg = at("exchange");
  const bod = at("landing");
  const head = at("castle");
  if (kind === "trolley") {
    return [p(low, 3, 6), p(leg, 4, 8), p(bod, 5, 8), p(head, 8, 30)].map((e, i, all) => ({ eye: e, to: all[Math.min(i + 1, all.length - 1)] }));
  }
  if (kind === "boat") {
    const out: Shot[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 1.5 - Math.PI / 4;
      const r = 230 - i * 20;
      out.push({ eye: [MIDDLE[0] + Math.sin(a) * r, 150 - i * 9, MIDDLE[2] + Math.cos(a) * r], to: i === 8 ? p(bod, 0) : MIDDLE });
    }
    out.push({ eye: p(bod, 10, 14), to: p(bod, 2) });
    return out;
  }
  if (kind === "caravan") {
    const yard = at("yard");
    const market = at("market");
    return [
      { eye: [0, 30, 330], to: [0, 10, 160] },
      { eye: [0, 18, 210], to: [0, 8, 90] },
      { eye: [0, 12, 130], to: p(market, 2) },
      { eye: p(market, 8, 22), to: p(yard, 2) },
      { eye: p(yard, 8, 22), to: p(yard, 2) },
    ];
  }
  const tour = ["market", "ribhall", "smithy", "exchange", "barracks", "levers", "baths", "arena"].map(at).filter(Boolean) as Box[];
  return tour.map((b, i) => ({ eye: p(b, 4, Math.max(b.w, 8) * 1.2 + 6), to: p(tour[Math.min(i + 1, tour.length - 1)], 2) }));
}
/** Smooth between points: a Catmull-Rom curve, and 0 to 1 along it. */
export function along(path: Shot[], t: number): Shot {
  const curve = (key: "eye" | "to") => new THREE.CatmullRomCurve3(path.map((q) => new THREE.Vector3(...q[key])), false, "centripetal");
  const [e, l] = [curve("eye").getPoint(t), curve("to").getPoint(t)];
  return { eye: [e.x, e.y, e.z], to: [l.x, l.y, l.z] };
}

// ── the drawing ──

/** The register, from the lead's file. */
export async function boxes(): Promise<Box[]> {
  const { BUILDINGS } = await import("../register");
  return BUILDINGS.map((b) => {
    const [w, d] = sizeOf(b, BUILDINGS);
    // A house's height in the register is its walls': its roof stands above, and one points at the roof as well.
    const high = b.kind === "house" ? b.high * 1.4 + 0.4 : b.high;
    return { id: b.id, kind: b.kind, tier: b.tier, x: b.x, y: b.y, z: b.z, face: b.face, w, d, high, floors: b.floors };
  });
}
/**
 * How wide and deep a building is for pointing at it. A place the register gives no ground of its own (the High Keep:
 * its round is 0) covers its parts round it (the castle's towers, `castle-*`), so the city's greatest building can be
 * pointed at (tour: its name never showed).
 */
export function sizeOf(b: { id: string; x: number; z: number; w: number; d: number }, all: readonly { id: string; x: number; z: number; w: number }[]): [number, number] {
  if (b.w >= 1 && b.d >= 1) return [b.w, b.d];
  const parts = all.filter((p) => p.id.startsWith(`${b.id}-`));
  const r = Math.max(4, ...parts.map((p) => Math.hypot(p.x - b.x, p.z - b.z) - p.w / 2));
  return [Math.max(b.w, r * 2), Math.max(b.d, r * 2)];
}

type Floors = HoldSeen["floors"];
export interface Drawing {
  scene: THREE.Scene;
  /** the lead's own city, for whoever has to know more of it than this (`desk.ts`) */
  city?: World;
  /** the hour of the city, and the hour it is lit as (the chat's "light" order changes only that) */
  hour(h: number, light: number): void;
  weather(w: Weather): void;
  move(dt: number, eye: THREE.Vector3): void;
  open(id: string | null, floor: number | "all"): void;
  /** where the camera stands for a building opened at a floor, if the drawing knows better than `viewOf` */
  aim?(id: string, floor: number | "all" | "out", aspect: number): Shot | null;
  /** how bad a view from outside is (`clear.ts`): 0 clear */
  judge?(id: string, shot: Shot, aspect: number): number;
  /** before each picture */
  frame?(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void;
  /** the open building's floors and who is on them, for the chat */
  floors?(): Floors;
  /** whether the trolley runs (lead's World.trolleyRuns), and reduced motion for what moves (World.calm) */
  trolley?(on: boolean): void;
  calm?(on: boolean): void;
  /** the buildings that are no wall just now: the open one and those folded out of the eye's way */
  skipped?(): readonly string[];
  /** the geometries of all that stands still, for the picture from above that keeps the eye out of stone */
  still?(): Iterable<THREE.BufferGeometry>;
  /** who is in the street under the pointer, in words, and how far along the line of sight */
  person?(origin: THREE.Vector3, dir: THREE.Vector3): { words: string; far: number } | null;
  /** whether rock, a terrace's wall or the trolley's track stands in a line of sight, up to so far */
  behind?(origin: THREE.Vector3, dir: THREE.Vector3, far: number): boolean;
  /** what a line of sight meets in the open building, and on which floor that is */
  struck?(origin: THREE.Vector3, dir: THREE.Vector3): { p: THREE.Vector3; floor: number } | null;
  destroy(): void;
}

/** Four plates and a box for each building: what the page shows until the real city loads, or with `?stand`. */
function standIn(all: readonly Box[]): Drawing {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#c9d8ee");
  scene.fog = new THREE.Fog("#c9d8ee", 260, 700);
  const sun = new THREE.DirectionalLight("#fff", 2.2);
  sun.position.set(80, 200, 140);
  const fill = new THREE.HemisphereLight("#bcd4f4", "#3a3640", 0.9);
  scene.add(sun, fill);
  const snow = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshLambertMaterial({ color: "#eef2f8" }));
  snow.rotation.x = -Math.PI / 2;
  snow.position.y = -2;
  scene.add(snow);
  const tones = ["#4a4038", "#5a5450", "#6a6470", "#7c7a8c"];
  for (let t = 0; t < 4; t++) {
    const mine = all.filter((b) => b.tier === t);
    if (!mine.length) continue;
    const xs = mine.map((b) => b.x);
    const zs = mine.map((b) => b.z);
    const y = Math.min(...mine.map((b) => b.y));
    const w = Math.max(...xs) - Math.min(...xs) + 24;
    const d = Math.max(...zs) - Math.min(...zs) + 24;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(w, Math.max(2, y + 2), d), new THREE.MeshLambertMaterial({ color: "#26262c" }));
    plate.position.set((Math.max(...xs) + Math.min(...xs)) / 2, (y - 2) / 2 - 1, (Math.max(...zs) + Math.min(...zs)) / 2);
    scene.add(plate);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const many = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: tones[t] }), mine.length);
    const m = new THREE.Matrix4();
    mine.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, b.y, b.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.face), new THREE.Vector3(b.w, Math.max(1, b.high), b.d));
      many.setMatrixAt(i, m);
      if (b.kind === "place") many.setColorAt(i, new THREE.Color("#d8a860"));
    });
    scene.add(many);
  }
  let cut: THREE.Group | null = null;
  return {
    scene,
    // The stand-in has no people: only the light matters.
    hour(_h, light) {
      const day = Math.max(0, Math.sin(((light - 6) / 12) * Math.PI));
      sun.intensity = 0.3 + day * 2;
      fill.intensity = 0.35 + day * 0.6;
      (scene.background as THREE.Color).set(day > 0.2 ? "#c9d8ee" : "#1a2236");
    },
    weather(w) {
      (scene.fog as THREE.Fog).near = w === "blizzard" ? 60 : w === "snow" ? 160 : 260;
    },
    move() {},
    open(id, floor) {
      if (cut) scene.remove(cut);
      cut = null;
      const b = all.find((x) => x.id === id);
      if (!b) return;
      // The building cut open: a slab for each floor, the one looked at lit.
      cut = new THREE.Group();
      const n = Math.max(1, b.floors || 3);
      for (let f = 0; f < n; f++) {
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(b.w * 1.02, 0.25, b.d * 1.02),
          new THREE.MeshLambertMaterial({ color: floor === "all" || floor === f ? "#f0c878" : "#5a5048" }),
        );
        slab.position.set(0, (f * Math.max(1, b.high)) / n + 0.15, 0);
        cut.add(slab);
      }
      cut.position.set(b.x, b.y, b.z);
      cut.rotation.y = b.face;
      scene.add(cut);
    },
    destroy() {
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
    },
  };
}

/** The lead's city, with its rooms when they are there. `free`: the part of the picture a building is shown in; without
 * it, what this city's own page leaves free. */
export async function real(small: boolean, free?: Free): Promise<Drawing> {
  const [{ World }, { clearAim, eyeOf, rocky }, { BUILDING }, { badness }] = await Promise.all([import("../world"), import("../rooms/view"), import("../register"), import("./clear")]);
  const world = new World(small);
  const rooms = world.rooms;
  return {
    scene: world.scene,
    city: world,
    // World.hour(hour, light): the people go by the first, the sun and lamps by the second (lead's world.ts).
    hour: (h, light) => world.hour(h, light),
    // The lead's World: weather goes over smoothly, the trolley rests and starts softly, calm for reduced
    // motion.
    weather: (w) => world.setWeather(w),
    trolley: (on) => world.trolleyRuns(on),
    calm: (on) => world.calm(on),
    move: (dt, eye) => world.move(dt, eye),
    still: () => world.drawn.geo.values(),
    skipped: () => (rooms.open ? [rooms.open.id, ...rooms.folded] : rooms.folded),
    open: (id, floor) => (id ? rooms.show(id, floor) : rooms.exterior()),
    aim(id, floor, aspect) {
      const b = BUILDING.get(id);
      if (!b) return null;
      const where = rooms.where();
      // What moves but stands in the way as much as stone: the places' machines (water wheels, cranes) and the goods lift.
      // Their boxes as they stand now (tour on a phone: Pie Corner and the Hall of Lanterns behind them).
      const solid = [...world.machines.values()].map((m) => m.group).concat(world.lift.group).map((g) => new THREE.Box3().setFromObject(g));
      const hit = new THREE.Vector3();
      // And the trolley's cars where they stand, by their own triangles (a car is a long stair on a slope, so its box would
      // hide half a street): on a phone Footstop's floor was looked at past the car at its platform (rooms tour, 45%).
      const cars = world.trolley.group.children;
      const caster = new THREE.Raycaster();
      const byCar = (ray: THREE.Ray, far: number) => {
        caster.set(ray.origin, ray.direction);
        caster.far = far;
        return caster.intersectObjects(cars, true).length > 0;
      };
      // (A car counts up to the floor itself, less a stride: it stands beside the platform, inside what is left out as the
      // building's own neighbourhood.)
      const blocked = (ray: THREE.Ray, far: number, whole = far) => solid.some((bx) => ray.intersectBox(bx, hit) !== null && hit.distanceTo(ray.origin) < far) || byCar(ray, Math.max(far, whole - 1));
      const a = clearAim(b, where && where.b.id === id ? where.levels : null, floor, 40, aspect, blocked, free);
      const e = eyeOf(a);
      // For the checks: where the last flight was sent (dev/hold-phone.mjs reads it).
      (globalThis as { holdLastAim?: unknown }).holdLastAim = { id, floor, aspect, eye: e.toArray(), to: a.at.toArray(), far: a.far, yaw: a.yaw, pitch: a.pitch, at: [b.x, b.y, b.z], levels: !!(where && where.b.id === id) };
      return { eye: [e.x, e.y, e.z], to: [a.at.x, a.at.y, a.at.z] };
    },
    judge: (id, shot, aspect) => badness(id, shot.eye, shot.to, aspect),
    frame: (renderer, camera) => rooms.frame(renderer, camera),
    floors() {
      const here = rooms.people();
      return rooms.floors().map((f, i) => ({
        name: f.name, use: f.use, rooms: [], things: [],
        people: here.filter((p) => p.floor === i).map((p) => ({ name: p.id, does: p.does, out: false, folk: p.look.folk, staff: p.staff })),
      }));  // prettier-ignore
    },
    person(origin, dir) {
      const r = new THREE.Ray(origin.clone(), dir.clone().normalize());
      const who = world.life.pick(r, 160);
      if (!who) return null;
      const far = new THREE.Vector3(...who.p).sub(origin).dot(r.direction);
      return { words: `${who.name ? `${who.name}: ` : ""}${who.does}`, far };
    },
    behind: (origin, dir, far) => rocky(new THREE.Ray(origin.clone(), dir.clone()), far),
    struck(origin, dir) {
      const caster = new THREE.Raycaster(origin.clone(), dir.clone().normalize());
      const hit = caster.intersectObject(rooms.group, true).find((h) => (h.object as THREE.Mesh).isMesh && h.object.visible);
      return hit ? { p: hit.point, floor: rooms.floorAt(hit.point) } : null;
    },
    destroy: () => world.destroy(),
  };
}

export async function mountScreen(canvas: HTMLCanvasElement, on: ScreenEvents, opts: { stand?: boolean; fast?: boolean } = {}): Promise<Screen> {
  const all = await boxes();
  const small = Math.min(innerWidth, innerHeight) < 700;
  let drawing: Drawing;
  let isReal = false;
  try {
    drawing = opts.stand ? standIn(all) : await real(small);
    isReal = !opts.stand;
  } catch (e) {
    console.warn("The city couldn't be drawn; a stand-in is shown.", e);
    drawing = standIn(all);
  }
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = isReal;
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 2000);
  const eye = new THREE.Vector3(...OVERVIEW);
  const to = new THREE.Vector3(...MIDDLE);
  let lit = 10;
  let light = 10;
  // The eye never goes into the rock or a house, by wheel, fingers or keys (audit A45).
  const { ground } = await import("../land");
  // And with the real city, the top of all that is drawn (castle, walls, towers, the terraces' columns), taken once.
  let tops: Tops | undefined;
  const standing = drawing.still?.();
  if (standing) {
    try {
      tops = topsOf(renderer, standing);
    } catch (e) {
      console.warn("No picture from above; the eye keeps to the ground and the houses only.", e);
    }
  }
  const steer = new Steer(all, drawing, (v) => on.onView(v), { aspect: () => camera.aspect, narrow: () => (canvas.clientWidth || 1000) <= 700 }, (o, d, far) => solidAlong(ground, all, o, d, far, tops, new Set(drawing.skipped?.() ?? [])));
  const size = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const watch = new ResizeObserver(size);
  watch.observe(canvas);
  size();
  const rayAt = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    const c = new THREE.Raycaster();
    c.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
    return c.ray;
  };
  /** What is under a point, and how far off: right there, or for a finger also a little way round it. */
  const ray = (x: number, y: number, slack = 0): { id: string; far: number } | null => {
    // Houses folded down out of the eye's way aren't there to be pressed; the open one is.
    const down = new Set(drawing.skipped?.() ?? []);
    down.delete(steer.view.id);
    const there = down.size ? all.filter((b) => !down.has(b.id)) : all;
    for (const [dx, dy] of slack ? [[0, 0], [slack, 0], [-slack, 0], [0, slack], [0, -slack]] : [[0, 0]]) {
      const r = rayAt(x + dx, y + dy);
      // Every building there is to see can be pressed, also one of another level than the one last looked at.
      const id = pick(r.origin, r.direction, there, null);
      const b = there.find((x) => x.id === id);
      const far = b ? hitBox(r.origin, r.direction, b)! : 0;
      // The castle is a place by its register, but it is stone: what stands behind it isn't seen.
      const keep = b && b.kind !== "place" && there.find((k) => k.id.startsWith("castle") && (hitBox(r.origin, r.direction, k) ?? Infinity) < far && !(Math.abs(k.x - b.x) < k.w / 2 && Math.abs(k.z - b.z) < k.d / 2));
      if (keep) return { id: keep.id, far: hitBox(r.origin, r.direction, keep)! };
      // What stands behind the rock isn't seen, so it isn't what was meant.
      if (id && !drawing.behind?.(r.origin, r.direction, far)) return { id, far };
    }
    return null;
  }; // prettier-ignore
  /** Somebody in the street under a point, unless a building stands before them. */
  const passer = (x: number, y: number, found: { id: string; far: number } | null) => {
    // In a square or a market people stand within the place; only a house or stone hides them.
    const wall = found && (found.id.startsWith("castle") || all.find((b) => b.id === found.id)?.kind !== "place") ? found.far : Infinity;
    const r = rayAt(x, y);
    const who = steer.view.what === "inside" || steer.riding ? null : drawing.person?.(r.origin, r.direction);
    return who && who.far < wall + 1 && !drawing.behind?.(r.origin, r.direction, who.far) ? who : null;
  };
  /** Where on the page the top of a building is: its name and "See Inside" show there, held inside the picture. Null when
   * the building isn't in the picture. */
  const topAt = (id: string): [number, number] | null => {
    const b = all.find((x) => x.id === id);
    if (!b) return null;
    const r = canvas.getBoundingClientRect();
    const at = (y: number): [number, number, number] => {
      const p = new THREE.Vector3(b.x, y, b.z).project(camera);
      return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height, p.z];
    };
    const inside = ([x, y, z]: [number, number, number]) => z < 1 && x > r.left && x < r.right && y > r.top && y < r.bottom;
    const top = at(b.y + b.high);
    if (![0, 0.5, 1].some((k) => inside(at(b.y + b.high * k)))) return null;
    return [THREE.MathUtils.clamp(top[0], r.left + 80, r.right - 80), THREE.MathUtils.clamp(top[1], r.top + 70, r.bottom - 10)];
  };
  let over: string | null = null; // whose name shows
  let at_: [number, number] = [0, 0]; // and where
  let opened = -1e9; // when a building was opened: a second press of a double click means nothing
  /** On the way from the building up to its button nothing else is meant. */
  const onWay = (x: number, y: number) => {
    const t = over ? on.tag?.() : null;
    return !!t && x > t.left - 14 && x < t.right + 14 && y > t.top - 14 && y < t.bottom + 26;
  };
  const enter = (id: string) => {
    opened = performance.now();
    over = null;
    on.onHover(null, 0, 0);
    steer.show(id, "all");
    on.onPick(id);
  };
  /** The camera goes: whoever was telling something is somewhere else on the screen now. */
  const gone = () => on.onTell?.(null, 0, 0);
  const turnBy = (yaw: number, pitch: number, pace: number) => {
    gone();
    // A drag turns the head with the hand; a key or a button by its own measure.
    if (steer.riding) return pace === PACE.hand ? steer.look((-yaw / TURN) * lookBy(), (pitch / TILT) * lookBy()) : steer.look(-yaw, pitch);
    steer.turn(-yaw / TURN, pitch / TILT);
    steer.pace = pace;
  };
  const zoomBy = (by: number, pace: number) => {
    gone();
    if (steer.riding) return steer.look(0, 0, by);
    steer.turn(0, 0, by);
    steer.pace = pace;
  };
  // The controls are the same in every city (`src/controls.ts`); this is what they do here.
  const off = cityControls(canvas, {
    turn: turnBy,
    move(dx, dy, pace) {
      gone();
      if (steer.riding) steer.look(dx * lookBy(), dy * lookBy());
      else steer.move(dx, dy, canvas.clientHeight, pace);
    },
    riding: () => !!steer.riding,
    zoom: zoomBy,
    hover(at) {
      const free = at && !steer.riding;
      // (the house that stands open isn't another one to go into; those round it are)
      const own = steer.view.what === "inside" && steer.view.id;
      if (free && onWay(...at)) return true;
      const found = free ? ray(...at) : null;
      // Somebody in the street before a building is named first: who they are and what they do.
      const who = free ? passer(...at, found) : null;
      over = who || found?.id === own ? null : (found?.id ?? null);
      if (who) on.onHover(`person:${who.words}`, ...at!);
      else on.onHover(over, ...(at_ = (over && topAt(over)) || [0, 0]));
      return !!who || !!found;
    },
    press(x, y, slack) {
      if (steer.riding || performance.now() - opened < 450) return;
      // What the pointer showed is what a press opens, also when the camera has moved under it since.
      if (over && !slack) return enter(over);
      const r = rayAt(x, y);
      const found = ray(x, y, slack);
      if (steer.view.what === "inside" && (!found || found.id === steer.view.id)) {
        // In the house cut open a press goes to that floor, on a floor to what was pressed.
        const hit = drawing.struck?.(r.origin, r.direction);
        if (!hit) return;
        if (steer.view.floor === "all" && (drawing.floors?.().length ?? 1) > 1) return steer.show(steer.view.id, hit.floor);
        gone();
        on.onMark?.(x, y);
        return steer.aimAt(hit.p);
      }
      const who = passer(x, y, found);
      if (who) return on.onTell?.(who.words, x, y);
      if (found) return enter(found.id);
      const far = solidAlong(ground, all, r.origin, r.direction, 700, tops);
      if (far === null) return;
      gone();
      on.onMark?.(x, y);
      steer.aimAt(r.origin.clone().addScaledVector(r.direction, far));
    },
    climb: (by) => steer.climb(by, drawing.floors?.().length ?? 0),
    back: () => steer.back(),
  });
  /** One turns one's head so far for each pixel that the city goes with the hand. */
  const lookBy = () => THREE.MathUtils.degToRad(40 * steer.lens) / Math.max(1, canvas.clientHeight);
  // Reduced motion (the system's setting, and its changes): camera moves end at once, rides go in steps, the world is calm.
  const still = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  const calmNow = () => {
    steer.calm = !!still?.matches;
    drawing.calm?.(steer.calm);
  };
  calmNow();
  still?.addEventListener?.("change", calmNow);
  let last = performance.now();
  let frame = 0;
  const frames: number[] = [];
  const tick = (now: number) => {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    frames.push(now);
    while (frames.length && frames[0] < now - 1000) frames.shift();
    steer.tick(dt);
    // Smooth: the camera goes a share of the way each frame, never jumps.
    // `fast` (the tour, `?fast` in the address): every move ends at once.
    // With reduced motion asked for by the system, too: no flight, the camera is there at once.
    const k = opts.fast || steer.calm ? 1 : 1 - Math.exp(-dt * (steer.riding ? 10 : steer.pace));
    // A flight that would go through the rock goes over it (steer.goal); fast and calm are there at once.
    // With the hand it stays with the hand: round what it looks at, up over a rock's edge no faster than one can follow.
    if (k < 1 && !steer.riding && steer.pace === PACE.hand) follow(eye, to, { eye: new THREE.Vector3(...steer.want.eye), to: new THREE.Vector3(...steer.want.to) }, k, Math.min(dt, 0.05));
    else {
      eye.lerp(k === 1 ? new THREE.Vector3(...steer.want.eye) : steer.goal(eye), k);
      to.lerp(new THREE.Vector3(...steer.want.to), k);
    }
    camera.position.copy(eye);
    camera.lookAt(to);
    const fov = steer.riding ? 40 * steer.lens : 40;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    // The name stays over its building while the camera goes; off the screen it is gone.
    if (over) {
      const p = topAt(over);
      if (!p || Math.abs(p[0] - at_[0]) + Math.abs(p[1] - at_[1]) > 0.5) on.onHover((over = p ? over : null), ...(at_ = p ?? [0, 0]));
    }
    drawing.move(dt, eye);
    drawing.frame?.(renderer, camera);
    renderer.render(drawing.scene, camera);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  drawing.hour(lit, light);
  const screen: Screen = {
    real: isReal,
    get moving() {
      return !!steer.riding || eye.distanceTo(new THREE.Vector3(...steer.want.eye)) > 0.5 || to.distanceTo(new THREE.Vector3(...steer.want.to)) > 0.5;
    },
    get fps() {
      return frames.length;
    },
    focus: (id) => steer.focus(id),
    show: (id, floor) => steer.show(id, floor),
    exterior: () => steer.exterior(),
    back: () => steer.back(),
    zoomBy: (by) => zoomBy(by, PACE.wheel),
    turnBy: (yaw) => turnBy(yaw, 0, PACE.turn),
    tiltBy: (pitch) => turnBy(0, pitch, PACE.turn),
    camera: () => ({ eye: eye.toArray(), to: to.toArray(), lens: camera.fov / 40 }),
    topAt,
    level: (tier) => steer.level(tier),
    hour(h, l = h) {
      lit = h;
      light = l;
      drawing.hour(h, l);
    },
    weather: (w) => drawing.weather(w),
    trolley: (on) => drawing.trolley?.(on),
    ride: (kind) => steer.ride(kind),
    seen() {
      const near = all
        .filter((b) => b.kind === "place")
        .map((b) => ({ b, p: new THREE.Vector3(b.x, b.y + b.high / 2, b.z).project(camera) }))
        .filter(({ p }) => Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1)
        .slice(0, 24)
        .map(({ b }) => b.id);
      const view = steer.view;
      return { what: view.what, id: view.id, floor: view.floor, near, light, level: view.level, from: view.from, floors: view.what === "inside" ? (drawing.floors?.() ?? []) : [] };
    },
    shot() {
      const out = document.createElement("canvas");
      const w = 1000;
      out.width = w;
      out.height = Math.round((w * canvas.height) / Math.max(1, canvas.width));
      out.getContext("2d")?.drawImage(canvas, 0, 0, out.width, out.height);
      return out.toDataURL("image/jpeg", 0.82);
    },
    destroy() {
      cancelAnimationFrame(frame);
      watch.disconnect();
      off();
      still?.removeEventListener?.("change", calmNow);
      drawing.destroy();
      renderer.dispose();
    },
  };
  return screen;
}

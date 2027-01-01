/**
 * Northhold's drawing under the one interface of all cities (`src/city`): it answers what is at a point of the picture,
 * goes where it is told, and has no pointer, wheel, key or name of its own. The city, its camera and its open houses
 * are the same as on its own page (`world.ts`, `steer.ts`, `../rooms`).
 */
import * as THREE from "three";
import { alive } from "../../alive";
import { nearest, Sight } from "../../city/names";
import { NoThreeD, type CityScene, type Floor, type Hit, type Inset, type Point, type SceneOptions, type Somebody } from "../../city/types";
import { PACE, TILT, TURN } from "../../controls";
import { compiled } from "../../compiled";
import { follow } from "../../over";
import { BODY } from "../figure";
import { MOUTHS } from "../errands";
import { edge, ground, radial } from "../land";
import { mouthAt } from "../mines";
import { blockers, stillStone } from "../rooms/view";
import { kindOf, whoSays } from "../words";
import { selfOf } from "./clear";
import { Hits } from "./hits";
import { listed, type Drawn, type Listed } from "./listed";
import { Probe } from "./probe";
import { trip } from "./rides";
import { Steer, type Drawer } from "./steer";
import type { HoldInside, HoldSeen, HoldState } from "./types";
import { boxes, groundAlong, MIDDLE, OVERVIEW, real, solidAlong, topsOf, viewOf, viewOfTier, type Box, type Ride, type Shot, type Tops } from "./world";

/** The levels by their names here, the lowest first, as the drawing counts them. */
export const LEVELS = ["foot", "leg", "bod", "head"] as const;
/** An open house keeps so much of the free picture clear round it. */
const ROOM = { x0: 0.04, x1: 0.96, y0: 0.05, y1: 0.95 };
const FOV = 40;
/** From further off a person is a few pixels, and one means the house. */
const FOLK_FAR = 160;
/** The weather looks as thick as from here, however far off a narrow picture has to stand for the whole city. */
const HAZE = Math.hypot(OVERVIEW[1] - MIDDLE[1], OVERVIEW[2] - MIDDLE[2]);
/** Out there is only the mountain: nothing to make the middle of a picture. */
const EDGE = 300;

export interface HoldScene extends CityScene {
  /** how the city stands now */
  set(s: HoldState): void;
  /** who belongs into the open building, by the city's books */
  fill(inside: HoldInside): void;
  /** Who is drawn in the open building, once they are there, and its floors by name: null when it isn't open, or nobody
   * came in time. */
  folk(id: string): Promise<{ people: Drawn[]; floors: string[] } | null>;
  seen(): HoldSeen;
  /** tells when what one hears changes: another hour or weather, in or out of a house */
  onHear(f: (inside: boolean) => void): void;
}
/** The mines have no rooms to look into: only their mouths can be seen. */
export const MINES: readonly Box[] = MOUTHS.map((m) => {
  const { p, yaw } = mouthAt(m);
  return { id: m.id, kind: "place", tier: 0, x: p[0], y: p[1], z: p[2], face: yaw, w: 7, d: 7, high: 5, floors: 0 };
});
export const hasRooms = (b?: Box) => !!b && !MINES.includes(b);

/** The view from the side `from` looks from that shows all these points, as near as a picture so wide for its height
 * allows. What it looks at stays on the city's axis when `axis` says where that is, so that a turn goes round it. */
export function fitted(points: readonly THREE.Vector3[], from: Shot, aspect: number, axis?: readonly number[], fill = 0.93): Shot {
  const cam = new THREE.PerspectiveCamera(FOV, aspect, 0.5, 5000);
  const to = new THREE.Vector3(...from.to);
  const way = new THREE.Vector3(...from.eye).sub(to);
  let far = way.length();
  way.normalize();
  const tall = Math.tan((FOV * Math.PI) / 360);
  const v = new THREE.Vector3();
  for (let i = 0; i < 24 && points.length; i++) {
    cam.position.copy(to).addScaledVector(way, far);
    cam.lookAt(to);
    cam.updateMatrixWorld(true);
    let [x0, x1, y0, y1, behind] = [Infinity, -Infinity, Infinity, -Infinity, false];
    for (const p of points) {
      v.copy(p).applyMatrix4(cam.matrixWorldInverse);
      if (v.z > -1) behind = true;
      v.applyMatrix4(cam.projectionMatrix);
      [x0, x1, y0, y1] = [Math.min(x0, v.x), Math.max(x1, v.x), Math.min(y0, v.y), Math.max(y1, v.y)];
    }
    if (behind) {
      far *= 1.5;
      continue;
    }
    const by = Math.max(x1 - x0, y1 - y0) / 2 / fill;
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    to.addScaledVector(v.setFromMatrixColumn(cam.matrixWorld, 0), cx * far * tall * aspect);
    to.addScaledVector(v.setFromMatrixColumn(cam.matrixWorld, 1), cy * far * tall);
    far *= by;
    if (Math.abs(by - 1) < 0.002 && Math.abs(cx) + Math.abs(cy) < 0.004) break;
  }
  const eye = to.clone().addScaledVector(way, far);
  if (axis) {
    // along the line of sight to where it passes the axis
    const flat = way.x ** 2 + way.z ** 2;
    if (flat > 1e-6) to.addScaledVector(way, ((axis[0] - to.x) * way.x + (axis[2] - to.z) * way.z) / flat);
  }
  return { eye: [eye.x, eye.y, eye.z], to: [to.x, to.y, to.z] };
}
/** A place has its floors' names with what they are for in one: "Ground floor: Harness hall of Tusk Yard". */
const floorWords = (name: string, use: string) => {
  const [floor, of] = name.split(/: (.*)/);
  return { name: floor, use: of ?? use };
};
/** The foot of the city's outer wall, from side to side: the whole city stands on it. */
const FOOT = Array.from({ length: 13 }, (_, i) => {
  const turn = -84 + i * 14;
  const [x, z] = radial(turn, edge(0, turn) + 4);
  return new THREE.Vector3(x, ground(x, z), z);
});
/** The corners of these buildings, at their feet and their tops. */
const corners = (all: readonly Box[]) =>
  all.flatMap((b) => {
    const [c, s] = [Math.cos(b.face), Math.sin(b.face)];
    return [-0.5, 0.5].flatMap((u) => [-0.5, 0.5].flatMap((w) => [0, b.high].map((y) => new THREE.Vector3(b.x + u * b.w * c + w * b.d * s, b.y + y, b.z - u * b.w * s + w * b.d * c))));
  });

export async function mountDesk(canvas: HTMLCanvasElement, o: SceneOptions): Promise<HoldScene> {
  const test = document.createElement("canvas").getContext("webgl2");
  if (!test) throw new NoThreeD("This browser can't draw in 3D.");
  test.getExtension("WEBGL_lose_context")?.loseContext();
  const all = await boxes();
  const byId = new Map([...all, ...MINES].map((b) => [b.id, b]));
  const drawing = await real(Math.min(innerWidth, innerHeight) < 700, ROOM);
  const world = drawing.city!;
  const { rooms, scene } = world;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 2400);
  let tops: Tops | undefined;
  let floor: Tops | undefined;
  try {
    tops = topsOf(renderer, drawing.still!());
    floor = topsOf(renderer, world.floor, undefined, undefined, 0);
  } catch (e) {
    console.warn("No picture from above; the eye keeps to the ground and the houses only.", e);
  }
  const hits = new Hits(world.drawn, (stuff) => world.stuffs[stuff].side === THREE.DoubleSide, (attr) => rooms.asDrawn(attr));

  // ------------------------------------------------------------ the picture, and what of it is free
  let [W, H] = [canvas.clientWidth || 1, canvas.clientHeight || 1];
  let asked: Inset = o.inset;
  /** what is covered now: it goes to what is asked in a moment, so the city doesn't jump when a list comes or goes */
  const cover: Inset = { ...asked };
  /** the free part of the canvas: from the left and the top, and how big */
  const free = (i: Inset = cover) => ({ x: i.left, y: i.top, w: Math.max(120, W - i.left - i.right), h: Math.max(120, H - i.top - i.bottom) });
  /** How the free part will be when everything has come to rest: what a view has to fit into. */
  const shape = () => {
    const f = free(asked);
    return f.w / f.h;
  };
  /** The camera's picture is the free part, and the canvas shows as much more round it as it has. */
  const look = (x = 0, y = 0, w = W, h = H) => {
    const f = free();
    camera.setViewOffset(f.w, f.h, x - f.x, y - f.y, w, h);
  };
  const size = () => {
    [W, H] = [canvas.clientWidth || W, canvas.clientHeight || H];
    renderer.setSize(W, H, false);
    look();
  };

  // ------------------------------------------------------------ the camera
  /**
   * The view into an open house is into its highest floor. With all floors open one sees all of them: from the same side, only
   * so much further off, or as far as nothing that stays gets into the way.
   */
  const wholeHouse = (id: string, near: Shot, aspect: number): Shot => {
    const at = rooms.where();
    if (!at || at.b.id !== id || at.levels.length < 2) return near;
    const [c, s] = [Math.cos(at.b.face), Math.sin(at.b.face)];
    const last = at.levels[at.levels.length - 1];
    const pts = at.levels.flatMap((l) =>
      l.loops.flatMap((q) => q.pts).flatMap(([x, z]) => (l === last ? [l.y, l.y + l.h * 0.5] : [l.y]).map((y) => new THREE.Vector3(at.b.x + x * c + z * s, at.b.y + y, at.b.z - x * s + z * c))),
    );
    if (!pts.length) return near;
    const all = fitted(pts, near, aspect, undefined, 0.92);
    const bad = drawing.judge!(id, near, aspect);
    for (const k of [1, 0.75, 0.5, 0.25]) {
      const mix = (a: readonly number[], b: readonly number[]) => a.map((v, i) => v + (b[i] - v) * k) as [number, number, number];
      const shot = { eye: mix(near.eye, all.eye), to: mix(near.to, all.to) };
      if (drawing.judge!(id, shot, aspect) <= bad) return shot;
    }
    return near;
  };
  const drawer: Drawer = {
    open: (id, floor) => drawing.open(id, floor),
    aim(id, floor, aspect) {
      const shot = drawing.aim!(id, floor, aspect);
      return shot && floor === "all" ? wholeHouse(id, shot, aspect) : shot;
    },
    judge: (id, shot, aspect) => drawing.judge!(id, shot, aspect),
  };
  const eye = new THREE.Vector3(...OVERVIEW);
  const to = new THREE.Vector3(...MIDDLE);
  let within = false;
  let hear = (_: boolean) => {};
  let riding = false;
  const steer = new Steer(
    [...all, ...MINES],
    drawer,
    (v) => {
      if (within !== (v.what === "inside")) hear((within = v.what === "inside"));
      // By itself: whoever ends a ride with a button has set `riding` before.
      if (riding && !v.from) {
        riding = false;
        o.onRideOver();
      }
    },
    { aspect: shape, narrow: () => false },
    (p, d, far) => solidAlong(ground, all, p, d, far, tops, new Set(drawing.skipped!())),
  );
  const known = new Map<string, Shot>();
  /** The lower levels are rings: one sees their streets from high over them. The castle is looked at from before it. */
  const overTier = (tier: number): Shot => {
    const { eye, to } = viewOfTier(all, tier);
    if (tier === 3) return { eye, to };
    const far = Math.hypot(eye[0] - to[0], eye[1] - to[1], eye[2] - to[2]);
    return { eye: [to[0], to[1] + Math.sin(0.95) * far, to[2] + Math.cos(0.95) * far], to };
  };
  /** The whole city, or a level, in a picture of the shape there is now. */
  const view = (tier: number | null): Shot => {
    const key = `${tier} ${shape().toFixed(3)}`;
    const had = known.get(key);
    if (had) return had;
    const made =
      tier === null
        ? fitted([...corners(all), ...FOOT], { eye: OVERVIEW, to: MIDDLE }, shape(), MIDDLE)
        : fitted(corners(all.filter((b) => b.tier === tier)), overTier(tier), shape(), undefined, 0.9);
    known.set(key, made);
    return made;
  };
  /** The view that was worked out for the picture's shape, for as long as no hand has moved it: another shape, another view. */
  let home: { make: () => Shot; shape: number } | null = null;
  const settle = (make: () => Shot) => {
    home = { make, shape: shape() };
    steer.want = make();
    // Narrow or not, one may go a good way further off than the whole city needs.
    const { eye: e, to: t } = view(null);
    steer.most = Math.max(520, 1.25 * Math.hypot(e[0] - t[0], e[1] - t[1], e[2] - t[2]));
  };
  /** The free part is another now: the whole city, a level or a house still has to be in it. */
  const refit = () => {
    if (!home || steer.riding) return;
    const now = shape();
    // (a house in a wider picture stands well as it is, and working out its view takes a moment)
    if (now < home.shape * 0.97 || (now > home.shape * 1.03 && steer.view.what === "city")) settle(home.make);
  };
  /** One turns one's head so far for each pixel that the city goes with the hand. */
  const lookBy = () => THREE.MathUtils.degToRad(FOV * steer.lens) / free().h;

  // ------------------------------------------------------------ what is drawn where
  const probe = new Probe(
    renderer,
    scene,
    camera,
    (x, y, n) => look(x - n / 2, y - n / 2, n, n),
    () => look(),
    // People are asked for by themselves, and stand in nobody's way.
    () => [world.life.crowd.mesh, world.life.beasts.batch.mesh],
  );
  const rayAt = (x: number, y: number) => {
    const c = new THREE.Raycaster();
    c.setFromCamera(new THREE.Vector2((x / W) * 2 - 1, 1 - (y / H) * 2), camera);
    return c.ray;
  };
  /** The place whose ground this is: the smallest of those round it. */
  const placeAt = (p: THREE.Vector3): string | null => {
    let best: Box | null = null;
    for (const b of all) {
      if (b.kind !== "place" || p.y < b.y - 1.5 || p.y > b.y + b.high + 1) continue;
      const [c, s, dx, dz] = [Math.cos(b.face), Math.sin(b.face), p.x - b.x, p.z - b.z];
      if (Math.abs(dx * c - dz * s) > b.w / 2 || Math.abs(dx * s + dz * c) > b.d / 2) continue;
      if (!best || b.w * b.d < best.w * best.d) best = b;
    }
    return best?.id ?? null;
  };
  /** The house that stands open, as a box in its own frame: where its floors are, and a wall's breadth more. */
  const house = () => {
    const at = rooms.where();
    if (steer.view.what !== "inside" || !at || at.b.id !== steer.view.id) return null;
    const pts = at.levels.flatMap((l) => l.loops.flatMap((q) => q.pts));
    const [xs, zs] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
    const last = at.levels[at.levels.length - 1];
    const box = pts.length ? [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] : [-at.b.w / 2, at.b.w / 2, -at.b.d / 2, at.b.d / 2];
    return { ...at, x0: box[0] - 0.5, x1: box[1] + 0.5, z0: box[2] - 0.5, z1: box[3] + 0.5, low: at.levels[0].y - 0.4, top: last.y + last.h + 0.2 };
  };
  type House = NonNullable<ReturnType<typeof house>>;
  const own = (h: House, p: THREE.Vector3) => {
    const [c, s, dx, dz] = [Math.cos(h.b.face), Math.sin(h.b.face), p.x - h.b.x, p.z - h.b.z];
    return new THREE.Vector3(dx * c - dz * s, p.y - h.b.y, dx * s + dz * c);
  };
  const inHouse = (h: House, p: THREE.Vector3) => {
    const q = own(h, p);
    return q.x > h.x0 && q.x < h.x1 && q.z > h.z0 && q.z < h.z1 && q.y > h.low && q.y < h.top;
  };
  /** How far along a line of sight goes into the open house, or null. */
  const intoHouse = (h: House, r: THREE.Ray) => {
    const from = own(h, r.origin);
    const d = own(h, r.origin.clone().add(r.direction)).sub(from);
    const box = new THREE.Box3(new THREE.Vector3(h.x0, h.low, h.z0), new THREE.Vector3(h.x1, h.top, h.z1));
    if (box.containsPoint(from)) return 0;
    const p = new THREE.Ray(from, d).intersectBox(box, new THREE.Vector3());
    return p ? p.distanceTo(from) : null;
  };
  /** Several floors are shown at once: a press chooses one. */
  const many = () => steer.view.floor === "all" && (rooms.floors().length || 1) > 1;

  let books: HoldInside | null = null;
  let state: HoldState | null = null;
  /** Everybody drawn in the open house, by the names the panel gives them. */
  const names = (): Map<string, Listed> => {
    const here = drawnNow();
    const list = listed(here, books?.id === steer.view.id ? books.people : [], kindOf(steer.view.id));
    return new Map(here.map((d, i) => [d.id, list[i]]));
  };
  const drawnNow = (): Drawn[] => rooms.people().map((p) => ({ id: p.id, folk: p.look.folk, does: p.does, floor: p.floor, staff: p.staff }));
  /** Whether somebody `high` tall stands at `p` on the line, no further than what is drawn there. How far beside them it goes. */
  const beside = (r: THREE.Ray, p: THREE.Vector3, high: number, far: number) => {
    const along = p.clone().sub(r.origin).dot(r.direction);
    return along < 0 || along > far + 1.2 ? 1 : r.distanceToPoint(p) / (high * 0.6 + along * 0.004);
  };
  const indoors = (r: THREE.Ray, far: number): Hit => {
    const h = house();
    if (!h) return null;
    let [who, least]: [ReturnType<typeof rooms.walking>[number] | null, number] = [null, 1];
    const [c, s] = [Math.cos(h.b.face), Math.sin(h.b.face)];
    for (const w of rooms.walking()) {
      if (w.state === "stair" || w.state === "out" || (steer.view.floor !== "all" && w.floor !== steer.view.floor)) continue;
      const [x, z, high] = [w.x * h.k, w.z * h.k, BODY[w.look.folk].high];
      const p = new THREE.Vector3(h.b.x + x * c + z * s, h.b.y + (h.levels[w.floor]?.y ?? 0) + high * 0.5, h.b.z - x * s + z * c);
      const off = beside(r, p, high, far);
      if (off < least) [who, least] = [w, off];
    }
    return who ? { kind: "person", ...told(who, names()) } : watcher(r, far);
  };
  /** What a press on somebody in the open house tells. */
  const told = (who: ReturnType<typeof rooms.walking>[number], all: Map<string, Listed>) => {
    const them = all.get(who.id);
    const does = (who.to as { does?: string } | undefined)?.does ?? them?.what ?? "Is here";
    return { words: whoSays(them?.name, who.look.folk, does), id: paged(them?.id) };
  };
  /** Their page, when they have one. */
  const paged = (id: string | null | undefined) => (id && state?.people.some((p) => p.id === id) ? id : undefined);
  /** Somebody on the Pit's rows, or on its sand. */
  const watcher = (r: THREE.Ray, far: number): Hit => {
    let [who, least]: [(typeof rooms.arena)[number] | null, number] = [null, 1];
    const p = new THREE.Vector3();
    for (const w of rooms.arena) {
      const high = BODY[w.look.folk].high;
      const off = beside(r, p.set(w.at[0], w.at[1] + high * 0.45, w.at[2]), high, Math.min(far, FOLK_FAR));
      if (off < least) [who, least] = [w, off];
    }
    return who && { kind: "person", words: whoSays(undefined, who.look.folk, who.does) };
  };
  /** Somebody in the street, no further off than what is drawn there. */
  const passer = (r: THREE.Ray, far: number): Hit => {
    const who = world.life.pick(r, Math.min(far, FOLK_FAR));
    return who ? { kind: "person", words: whoSays(who.name, who.look.folk, who.does), id: paged(who.id) } : watcher(r, far);
  };
  /** One that was left and whose walls are still closing (half a second, on a busy computer several): it is a building again. */
  const closing = () => (steer.view.what === "inside" ? null : (rooms.where()?.b.id ?? null));
  /** What a line of sight meets first where nothing stands open: whose wall or ground, and how far off. */
  const met = (r: THREE.Ray): { id: string | null; far: number } | null => {
    const shut = closing();
    const wall = hits.first(r, new Set(drawing.skipped!().filter((id) => id !== shut)), shut);
    let far = Infinity;
    stillStone().hit(r, wall ? wall.far - 0.3 : 900, wall ? selfOf(wall.id) : "", (_, t) => ((far = Math.min(far, t)), false));
    // Streets and slopes hide what stands behind or under them, too.
    if (floor) far = groundAlong(floor, r.origin, r.direction, Math.min(far, wall ? wall.far - 0.3 : 900)) ?? far;
    if (far === Infinity) return wall;
    return { id: placeAt(r.at(far, new THREE.Vector3())), far };
  };
  /** where the eye is, roughly: from there the same things hide each other */
  const from = () => [eye.x, eye.y, eye.z].map((v) => Math.round(v / 2)).join() + ` ${rooms.folded.length}`;
  /** A house that was just pointed at from there is to be seen, and so is the one with its name over it. */
  let pointed = { id: "", from: "" };
  let tagged = "";
  const answer = (hit: Hit): Hit => {
    if (hit?.kind === "building") pointed = { id: hit.id, from: from() };
    return hit;
  };
  /** What is at a point, from what is drawn there: `p`, or null for the sky. */
  const found = (x: number, y: number, p: THREE.Vector3 | null): Hit => {
    const r = rayAt(x, y);
    const far = p ? p.distanceTo(r.origin) : Infinity;
    const h = house();
    if (h) {
      const home_ = p && inHouse(h, p);
      if (home_ && many()) return { kind: "floor", floor: rooms.floorAt(p) };
      const who = many() ? null : indoors(r, far);
      if (who) return who;
      if (home_) return { kind: "ground" };
    } else {
      // (one that is closing counts as it stands then, whatever is drawn there until it has: nobody is meant through its walls)
      const shut = closing();
      const wall = shut ? met(r) : null;
      const its = wall?.id === shut ? wall : null;
      const who = passer(r, its ? Math.min(far, its.far) : far);
      if (who) return who;
      if (its) return { kind: "building", id: its.id! };
    }
    if (!p) return null;
    const id = hits.of(r, far, new Set(rooms.folded)) ?? placeAt(p);
    if (h && id === h.b.id) return many() ? { kind: "floor", floor: rooms.floorAt(p) } : { kind: "ground" };
    return id ? { kind: "building", id } : { kind: "ground" };
  };
  const at = (x: number, y: number, slack: number): Hit => {
    if (steer.riding) return null;
    const near = Math.min(24, Math.round(slack));
    const n = near * 2 + 1;
    const drawn = probe.points(x, y, n);
    const there = (dx: number, dy: number) => found(x + dx, y + dy, drawn[(near + dy) * n + near + dx]);
    const right = there(0, 0);
    if (!near || (right && right.kind !== "ground")) return answer(right);
    // (on the floor of the open house, somebody beside it is meant, never the house next door)
    const [h, mid] = [house(), drawn[near * n + near]];
    const within = !!h && !!mid && inHouse(h, mid);
    for (const k of [0.5, 1])
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const hit = there(Math.round(Math.sin(a) * near * k), Math.round(-Math.cos(a) * near * k));
        if (hit && hit.kind !== "ground" && !(within && hit.kind === "building")) return answer(hit);
      }
    return right;
  };
  /** The same for a pointer that rests there: from the triangles, without drawing anything. */
  const over = (x: number, y: number): Hit => {
    if (steer.riding) return null;
    const r = rayAt(x, y);
    const h = house();
    const hit = met(r);
    if (h) {
      const into = intoHouse(h, r);
      if (into !== null && (!hit || into < hit.far + 0.5)) {
        if (many()) return { kind: "floor", floor: rooms.floors().length - 1 };
        return indoors(r, Infinity) ?? { kind: "ground" };
      }
    } else {
      const who = passer(r, hit?.far ?? Infinity);
      if (who) return who;
    }
    if (!hit) return null;
    return hit.id && hit.id !== h?.b.id ? answer({ kind: "building", id: hit.id }) : { kind: "ground" };
  };

  // ------------------------------------------------------------ names go over the roofs
  const spot = (p: THREE.Vector3): [number, number, number] => {
    const v = p.clone().project(camera);
    return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H, v.z];
  };
  /** What is drawn at a point and may be the middle of a picture. */
  const drawnAt = (x: number, y: number) => {
    const [p] = steer.riding ? [] : probe.points(x, y);
    return p && Math.hypot(p.x - MIDDLE[0], p.z - MIDDLE[2]) <= EDGE ? p : null;
  };
  const kept = new Map<string, { from: string; hidden: boolean }>();
  /** Whether rock, a wall or another house stands before a building: asked again when the eye is somewhere else. */
  const hidden = (b: Box) => {
    const key = from();
    const had = kept.get(b.id);
    if (had?.from === key) return had.hidden;
    const is = [1, 0.6, 0.3].every((k) => {
      const p = new THREE.Vector3(b.x, b.y + b.high * k, b.z);
      const r = new THREE.Ray(eye.clone(), p.clone().sub(eye).normalize());
      const far = p.distanceTo(eye) - Math.max(b.w, b.d) * 0.55 - 0.5;
      if (far > 0 && stillStone().hit(r, far, selfOf(b.id))) return true;
      const gone = drawing.skipped!();
      return blockers(eye, [p], b.id).some((x) => !gone.includes(x));
    });
    kept.set(b.id, { from: key, hidden: is });
    return is;
  };
  const top = (id: string, still = false): Point | null => {
    const b = byId.get(id);
    if (!b || steer.riding) return null;
    const f = free();
    const [x, y, z] = spot(new THREE.Vector3(b.x, b.y + b.high, b.z));
    const inside = [0, 0.5, 1].some((k) => {
      const [px, py, pz] = spot(new THREE.Vector3(b.x, b.y + b.high * k, b.z));
      return pz < 1 && px > f.x && px < f.x + f.w && py > f.y && py < f.y + f.h;
    });
    if (z >= 1 || !inside) return null;
    if (!still && id !== tagged && !(pointed.id === id && pointed.from === from()) && hidden(b)) return null;
    const [mx, my] = [Math.min(90, f.w / 2), Math.min(76, f.h / 2)];
    return [THREE.MathUtils.clamp(x, f.x + mx, f.x + f.w - mx), THREE.MathUtils.clamp(y - 6, f.y + my, f.y + f.h - 6)];
  };

  /** Over a point of the city, on the canvas. */
  const above = (x: number, y: number, z: number): Point | null => {
    const [a, b, far] = spot(new THREE.Vector3(x, y, z));
    return far < 1 ? [a, b - 4] : null;
  };
  /** A point of the open house, in its own frame, where it is in the city. */
  const ofHouse = (b: Box | House["b"], x: number, y: number, z: number): [number, number, number] => {
    const [c, s] = [Math.cos(b.face), Math.sin(b.face)];
    return [b.x + x * c + z * s, b.y + y, b.z - x * s + z * c];
  };
  /** Those in the open house, looked up once for each picture. */
  let bodies = { at: -1, all: new Map<string, ReturnType<typeof rooms.walking>[number]>() };
  const body = (id: string) => {
    if (bodies.at !== last) bodies = { at: last, all: new Map(rooms.walking().map((w) => [w.id, w])) };
    return bodies.all.get(id);
  };
  /** With all floors open one sees into the highest: the walls and the floors over them hide who is on the others. */
  const sight = new Sight();
  const folkIn = (h: House): Somebody[] => {
    const on = many() ? rooms.floors().length - 1 : steer.view.floor;
    const all = names();
    const over = (id: string) => () => {
      const w = body(id);
      if (!w || w.state === "stair" || w.state === "out" || steer.view.id !== h.b.id) return null;
      return above(...ofHouse(h.b, w.x * h.k, (h.levels[w.floor]?.y ?? 0) + BODY[w.look.folk].high + 0.15, w.z * h.k));
    };
    /** the head of somebody, in the city */
    const head = (w: (typeof there)[number]) => ofHouse(h.b, w.x * h.k, (h.levels[w.floor]?.y ?? 0) + BODY[w.look.folk].high * 0.85, w.z * h.k);
    const far = (w: (typeof there)[number]) => eye.distanceTo(new THREE.Vector3(...head(w)));
    const there = rooms.walking().filter((w) => all.get(w.id)?.name && (on === "all" || w.floor === on));
    there.sort((a, b) => far(a) - far(b));
    const metAt = (p: readonly [number, number, number]) => {
      const [x, y, z] = spot(new THREE.Vector3(...p));
      if (z >= 1 || x < 0 || x > W || y < 0 || y > H) return undefined;
      const [met] = probe.points(x, y);
      return met && eye.distanceTo(met);
    };
    return sight.of(there, eye, (w) => w.id, head, metAt).map((w): Somebody => ({ key: w.id, name: all.get(w.id)!.name, ...told(w, all), over: over(w.id) }));
  };
  const people = (): Somebody[] => {
    if (steer.riding) return [];
    const h = house();
    if (h) return folkIn(h);
    if (steer.view.what === "inside") return [];
    const seen = (p: readonly number[]) => {
      const head = new THREE.Vector3(p[0], p[1] + 1.5, p[2]);
      const far = head.distanceTo(eye) - 0.6;
      return !stillStone().hit(new THREE.Ray(eye.clone(), head.clone().sub(eye).normalize()), far, "") && !blockers(eye, [head], "").length;
    };
    const near = nearest(world.life.named(), "person", ({ p }) => Math.hypot(p()![0] - eye.x, p()![1] - eye.y, p()![2] - eye.z), ({ p }) => seen(p()!));
    return near.map(({ id, name, high, p, does }): Somebody => {
      const { look, does: now } = does();
      const over = () => ((at) => at && above(at[0], at[1] + high + 0.15, at[2]))(p());
      return { key: id, name, words: whoSays(name, look.folk, now), id: paged(id), over };
    });
  };
  const near = () =>
    steer.riding || steer.view.what === "inside"
      ? []
      : nearest(all, "building", (b) => Math.hypot(b.x - eye.x, b.y + b.high / 2 - eye.y, b.z - eye.z), (b) => !!top(b.id)).map((b) => b.id);
  /** The end of a floor of the open house that is furthest to the left in the picture. */
  const edgeOf = (i: number): Point | null => {
    const h = house();
    const l = h?.levels[i];
    const pts = l?.loops.flatMap((q) => q.pts).map(([x, z]) => spot(new THREE.Vector3(...ofHouse(h!.b, x, l.y + l.h * 0.45, z)))) ?? [];
    const [first] = pts.filter((p) => p[2] < 1).sort((a, b) => a[0] - b[0]);
    return first ? [first[0], first[1]] : null;
  };

  // ------------------------------------------------------------ the floors of what stands open
  let told_ = "";
  const floors = () => {
    const list = steer.view.what === "inside" ? rooms.floors().map((f) => ({ ...floorWords(f.name, f.use), people: f.people })) : [];
    const is = JSON.stringify(list);
    if (is === told_) return;
    told_ = is;
    o.onFloors(list);
  };

  // ------------------------------------------------------------ the pictures
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const calmNow = () => {
    steer.calm = still.matches;
    drawing.calm?.(steer.calm);
  };
  calmNow();
  still.addEventListener?.("change", calmNow);
  let last = performance.now();
  let frame = 0;
  let since = 0;
  let dead = false;
  const draw = () => {
    drawing.frame?.(renderer, camera);
    renderer.render(scene, camera);
  };
  const step = (dt: number) => {
    steer.tick(dt);
    const k = steer.calm ? 1 : 1 - Math.exp(-dt * (steer.riding ? 10 : steer.pace));
    if (k < 1 && !steer.riding && steer.pace === PACE.hand) follow(eye, to, { eye: new THREE.Vector3(...steer.want.eye), to: new THREE.Vector3(...steer.want.to) }, k, Math.min(dt, 0.05));
    else {
      eye.lerp(k === 1 ? new THREE.Vector3(...steer.want.eye) : steer.goal(eye), k);
      to.lerp(new THREE.Vector3(...steer.want.to), k);
    }
    const share = steer.calm ? 1 : 1 - Math.exp(-dt * 8);
    for (const side of ["left", "right", "top", "bottom"] as const) {
      const go = asked[side] - cover[side];
      cover[side] = Math.abs(go) < 0.3 ? asked[side] : cover[side] + go * share;
    }
    camera.position.copy(eye);
    camera.lookAt(to);
    camera.fov = steer.riding ? FOV * steer.lens : FOV;
    look();
    camera.updateMatrixWorld();
    drawing.move(dt, eye);
    const fog = scene.fog as THREE.FogExp2;
    fog.density = (0.0007 + world.gloom * 0.003) * Math.min(1, HAZE / Math.max(1, eye.distanceTo(to)));
  };
  const tick = alive((now: number) => {
    if (dead) return;
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    step(dt);
    draw();
    if ((since += dt) > 0.2) {
      since = 0;
      floors();
    }
    o.onPicture();
  }, o.onFail);
  const lost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(frame);
    o.onFail("The picture was taken away by the graphics card.");
  };
  canvas.addEventListener("webglcontextlost", lost);
  const watch = new ResizeObserver(() => {
    size();
    refit();
    if (frame) draw(); // or the canvas is empty until the next picture
  });

  let light: number | null = null;
  const hours = () => {
    const h = state ? state.hour % 24 : 10;
    drawing.hour(h, light ?? state?.made.light ?? h);
  };
  /** a hand has the view now */
  const taken = () => void (home = null);
  /** in the city, nothing open and no ride */
  const city = (tier: number | null) => {
    riding = false;
    steer.level(tier);
    settle(() => view(tier));
    floors();
  };
  /** The mouth of a mine, from where the fewest things stand before it. */
  const mouth = (b: Box): Shot => {
    const p = new THREE.Vector3(b.x, b.y + b.high * 0.5, b.z);
    let [best, least]: [Shot, number] = [viewOf(b), Infinity];
    for (const far of [17, 24])
      for (const turn of [0.35, -0.35, 0, 0.8, -0.8])
        for (const up of [0.4, 0.7]) {
          const a = b.face + turn;
          const e = new THREE.Vector3(p.x + Math.sin(a) * far * Math.cos(up), p.y + Math.sin(up) * far, p.z + Math.cos(a) * far * Math.cos(up));
          const line = new THREE.Ray(e.clone(), p.clone().sub(e).normalize());
          const cost = blockers(e, [p, p.clone().add(new THREE.Vector3(0, b.high * 0.5, 0))], b.id).length * 5 + (stillStone().hit(line, far - 5, "") ? 5 : 0) + (e.y < ground(e.x, e.z) + 1.5 ? 20 : 0) + Math.abs(turn) + up + far * 0.02;
          if (cost < least) [best, least] = [{ eye: [e.x, e.y, e.z], to: [p.x, p.y, p.z] }, cost];
        }
    return best;
  };
  const outside = (id: string) => {
    riding = false;
    const b = byId.get(id);
    if (!b) return;
    if (steer.view.id !== id) steer.view = { ...steer.view, id };
    steer.riding = null;
    steer.exterior();
    const mine = MINES.includes(b);
    home = { make: () => (mine ? mouth(b) : steer.from(b)), shape: shape() };
    if (mine) steer.want = home.make();
    floors();
  };

  size();
  watch.observe(canvas);
  hours();
  city(null);
  [eye, to].forEach((v, i) => v.set(...(i ? steer.want.to : steer.want.eye)));
  step(0);
  // The card learns to draw the city before it is shown, without holding the page still for it.
  await compiled(renderer, scene, camera);
  draw();
  last = performance.now();
  frame = requestAnimationFrame(tick);

  return {
    // ── the hand ──
    grip: () => steer.grip(),
    turn(yaw, pitch, pace) {
      taken();
      if (steer.riding) {
        // A drag turns the head with the hand; a key or a button by its own measure.
        if (pace === PACE.hand) steer.look((-yaw / TURN) * lookBy(), (pitch / TILT) * lookBy());
        else steer.look(-yaw, pitch);
        return;
      }
      if (pace === PACE.hand) steer.hold(eye, to);
      steer.turn(-yaw / TURN, pitch / TILT);
      steer.pace = pace;
    },
    move(dx, dy, pace) {
      taken();
      if (steer.riding) steer.look(dx * lookBy(), dy * lookBy());
      else {
        if (pace === PACE.hand) steer.hold(eye, to);
        steer.move(dx, dy, free().h, pace);
      }
    },
    zoom(by, pace) {
      taken();
      if (steer.riding) return steer.look(0, 0, by);
      if (pace === PACE.hand) steer.hold(eye, to);
      steer.turn(0, 0, by);
      steer.pace = pace;
    },
    // ── questions ──
    at,
    over,
    top,
    middle() {
      const f = free();
      return [f.x + f.w / 2, f.y + f.h / 2];
    },
    eye: () => [...eye.toArray(), ...to.toArray()],
    people,
    near,
    edge: edgeOf,
    tagged(id) {
      tagged = id ?? "";
    },
    seen() {
      const f = free();
      const near = all
        .filter((b) => b.kind === "place")
        .filter((b) => {
          const [x, y, z] = spot(new THREE.Vector3(b.x, b.y + b.high / 2, b.z));
          return z < 1 && x > f.x && x < f.x + f.w && y > f.y && y < f.y + f.h;
        });
      const v = steer.view;
      const who = v.what === "inside" ? names() : new Map<string, Listed>();
      return {
        ...{ what: v.what, id: v.id, floor: v.floor, level: v.level, from: v.from, changes: state?.changes ?? 0 },
        near: near.slice(0, 24).map((b) => b.id),
        light: light ?? state?.made.light ?? (state ? state.hour % 24 : 10),
        floors: v.what !== "inside" ? [] : (drawing.floors?.() ?? []).map((x) => ({ ...x, people: x.people.map((p) => ({ ...p, name: who.get(p.name)?.name ?? p.name })) })),
      };
    },
    shot(wide) {
      const f = free();
      const out = document.createElement("canvas");
      [out.width, out.height] = [wide, Math.round((wide * f.h) / f.w)];
      draw(); // what the canvas shows is gone once it has been shown
      const k = canvas.width / W;
      out.getContext("2d")?.drawImage(canvas, f.x * k, f.y * k, f.w * k, f.h * k, 0, 0, out.width, out.height);
      return out.toDataURL("image/jpeg", 0.82);
    },
    // ── going somewhere ──
    rooms: (id: string) => hasRooms(byId.get(id)),
    open(id: string, floor: Floor) {
      const b = byId.get(id);
      riding = false;
      if (!b || MINES.includes(b)) {
        if (b) outside(id);
        return false;
      }
      const make = () => drawer.aim!(id, floor, shape()) ?? viewOf(b, true);
      steer.show(id, floor);
      home = { make, shape: shape() };
      floors();
      return true;
    },
    exterior: outside,
    leave() {
      riding = false;
      steer.back();
      taken();
      floors();
    },
    whole: () => city(null),
    aim(x, y) {
      const p = drawnAt(x, y);
      if (!p) return false;
      taken();
      steer.aimAt(p);
      return true;
    },
    level: (id) => city(id === null ? null : Math.max(0, LEVELS.indexOf(id as (typeof LEVELS)[number]))),
    ride(id) {
      if (!id) {
        if (riding || steer.riding) city(null);
        return true;
      }
      if (id === "trolley" && state && !state.trolley.runs) return false;
      riding = false; // (what the ride before says of its end isn't this one's)
      taken();
      steer.ride(id as Ride);
      const way = trip(id as Ride, all);
      // (with reduced motion it goes from view to view of the same way)
      if (way && steer.riding) Object.assign(steer.riding, { trip: way, path: Array.from({ length: 9 }, (_, i) => way.at(i / 8)) });
      riding = true;
      floors();
      return true;
    },
    // ── how it looks ──
    hour(h) {
      light = h;
      hours();
    },
    inset(i) {
      asked = i;
      refit();
    },
    // ── the city itself ──
    set(s) {
      state = s;
      hours();
      drawing.weather(s.weather);
      drawing.trolley?.(s.trolley.runs);
      hear(within);
    },
    fill(inside) {
      books = inside;
    },
    async folk(id) {
      const until = performance.now() + 2500;
      // (two pictures on, so that a new hour has sent everybody where they go)
      for (let n = 0; ; n++) {
        if (dead || rooms.open?.id !== id) return null;
        const there = n > 1 && rooms.ready;
        if (there && rooms.people().length) return { people: drawnNow(), floors: rooms.floors().map((f) => floorWords(f.name, f.use).name) };
        if (performance.now() > until) return there ? { people: [], floors: rooms.floors().map((f) => floorWords(f.name, f.use).name) } : null;
        await new Promise((r) => setTimeout(r, 50));
      }
    },
    onHear(f) {
      hear = f;
      f(within);
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      still.removeEventListener?.("change", calmNow);
      probe.dispose();
      drawing.destroy();
      renderer.dispose();
    },
    // ── for checks ──
    point: (x, y) => drawnAt(x, y)?.toArray() ?? null,
    where(p) {
      const [x, y] = spot(new THREE.Vector3(...(p as [number, number, number])));
      return [x, y];
    },
    solid(x, y) {
      const r = rayAt(x, y);
      const hit = met(r);
      return hit ? r.at(hit.far, new THREE.Vector3()).toArray() : null;
    },
  };
}

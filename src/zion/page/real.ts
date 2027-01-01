/**
 * The page's city drawn for real: the lead's canyon (`../world.ts`) with the rooms and life lanes in it, lit by the
 * fog-and-glow picture (`../picture.ts`). `scene.ts` makes one of these where WebGL works and falls back to the
 * stand-in elsewhere. Everything the page asks goes through the `ZionScene` calls: names of the rules (eggline stops,
 * skins, places) are found where the drawing has them; homes are the register's ids.
 *
 * The camera is the rooms lane's `Inside` (one flight on springs for the city, a building's outside, all its levels,
 * one level and back), and a ride takes the eye over from it and gives it back where the ride ended, so nothing cuts.
 */
import * as THREE from "three";
import { alive } from "../../alive";
import { PACE, TILT, TURN } from "../../controls";
import { Steer } from "./steer";
import type { P3 } from "../base";
import type { HomeSpec } from "../homes";
import type { LifeDrawn } from "../life/index";
import type { Ride } from "../life/rides";
import type { Inside, RoomsDrawn } from "../rooms/index";
import type { View } from "../rooms/move";
import type { Mood, World } from "../world";
import type { Picture } from "../picture";
import type { RideName, ZionScene } from "./scene";
import type { ZionMood, ZionState } from "./types";

/** What the real city is made of, loaded only where it is drawn (the stand-in and its tests never load it). */
const load = async () => {
  // The rock and kit workers and life's errands file first, so they load while the city's other modules do; the page
  // turns over between modules, so a worker that has loaded gets its job at once (lead, 29 Dec 10:05: 3.5 s were lost).
  await import("../prestart");
  await new Promise((r) => setTimeout(r, 30));
  const next = () => new Promise((r) => setTimeout(r, 0));
  const plan = await import("../plan");
  await next();
  const homes = await import("../homes");
  await next();
  const ropes = await import("../ropes");
  await next();
  const [burning, beasts, rides] = await Promise.all([import("../life/burning"), import("../life/beasts"), import("../life/rides")]);
  await next();
  const [cut, rooms, move, names, shape] = await Promise.all([import("../rooms/cut"), import("../rooms/index"), import("../rooms/move"), import("../rooms/names"), import("../rooms/shape")]);
  await next();
  const [world, picture, clearview] = await Promise.all([import("../world"), import("../picture"), import("../clearview")]);
  const [air, own] = await Promise.all([import("./air"), import("./own")]);
  return {
    clearViewOf: clearview.clearViewOf, homeView: clearview.homeView, openAt: air.open, sees: air.sees, nearBy: air.nearBy, isOwn: own.isOwn, REACH: own.REACH, inSkins: ropes.inSkins, toSkull: ropes.toSkull,
    HOMES: homes.HOMES, BURNER: burning.BURNER, Beasts: beasts.Beasts, makeRides: rides.rides, ROCKS: plan.ROCKS, SKINS: plan.SKINS, toRock: plan.toRock, STOP: ropes.STOP,
    cutScene: cut.cutScene, homesOf: rooms.homesOf, Inside: rooms.Inside, pickHome: rooms.pick, SKULL_HOME: rooms.SKULL_HOME, sizeOf: move.sizeOf, viewOf: move.viewOf,
    householdOf: names.householdOf, shapeOf: shape.shapeOf, toLocal: shape.toLocal, toWorld: shape.toWorld, floorY: shape.floorY, depth: shape.depth, World: world.World, Picture: picture.Picture,
  };  // prettier-ignore
};
type Lib = Awaited<ReturnType<typeof load>>;

/** A rules' place where the drawing has it: a point to fly to and hover, a size, and the building that opens for it. */
export interface Spot {
  id: string;
  kind: "stop" | "skin" | "place";
  at: P3;
  /** how near a pointer's ray must pass to name it */
  r: number;
  /** the register's building that "See Inside" opens, if there is one */
  home: string | null;
}

/** The first view: the lead's home view (eye -333,340,382 to -70,175,-112) as aim, distance, turn and tilt. */
export const CITY: View = (() => {
  const [eye, to] = [[-333, 340, 382], [-70, 175, -112]];
  const d = [eye[0] - to[0], eye[1] - to[1], eye[2] - to[2]];
  const far = Math.hypot(d[0], d[1], d[2]);
  return { aim: to as P3, far, yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(d[1] / far) };
})();

/** The building that stands for a stop: the tallest home on the stop's own rock, else the nearest to its mast. */
const stopHome = ({ STOP }: Lib, homes: readonly HomeSpec[], id: string): string | null => {
  const own = homes.find((h) => h.id === `stop:${id}`);
  if (own) return own.id;
  const st = STOP[id];
  if (!st) return null;
  const on = homes.filter((h) => h.rock === st.rock && h.build !== "tent" && !h.id.startsWith("stall:"));
  const d = (h: HomeSpec) => Math.hypot(h.sill[0] - st.at[0], h.sill[1] - st.at[1], h.sill[2] - st.at[2]);
  if (on.length) return on.sort((a, b) => b.floors - a.floors || d(a) - d(b))[0].id;
  const near = homes.filter((h) => h.build !== "tent" && !h.id.startsWith("stall:") && d(h) < 90).sort((a, b) => d(a) - d(b));
  return near[0]?.id ?? null;
};

/** Every place the rules name, where the drawing puts it (pure numbers: no canvas needed). */
export function spotsOf(lib: Lib, homes: readonly HomeSpec[]): Spot[] {
  const { STOP, SKINS, SKULL_HOME, sizeOf, shapeOf, ROCKS } = lib;
  const out: Spot[] = [];
  const has = new Set(homes.map((h) => h.id));
  for (const [id, st] of Object.entries(STOP)) out.push({ id, kind: "stop", at: st.at, r: 9, home: stopHome(lib, homes, id) });
  for (const s of SKINS) out.push({ id: s.id, kind: "skin", at: [s.x, s.y + 4, s.z], r: s.b * 0.7, home: has.has(`tent:${s.id}`) ? `tent:${s.id}` : null });
  const skull = homes.find((h) => h.build === "skull") ?? SKULL_HOME;
  const z = sizeOf(shapeOf(skull));
  out.push({ id: "skull", kind: "place", at: z.mid, r: Math.max(30, z.r * 0.8), home: skull.id });
  const hes = ROCKS.find((k) => k.name === "The Hesitation");
  if (hes) {
    const on = homes.filter((h) => h.rock === hes.id).sort((a, b) => b.floors - a.floors);
    out.push({ id: "hesitation", kind: "place", at: [hes.x, hes.top * 0.8, hes.z], r: 14, home: on[0]?.id ?? null });
  }
  return out;
}

/** The rules' moods as the canyon draws them (ash and dry lightning are still days to the cloth and the fog). */
const MOOD: Record<ZionMood, Mood> = { still: "still", gale: "gale", high_fog: "high", ash: "still", lightning: "still", baring: "baring" };
/** The page's rides as life's (`life/rides.ts`). */
const RIDE_OF: Record<RideName, string> = {
  phoenix: "great-phoenix", clinger: "clinger", swings: "long-swings", skiff: "fog-skiff", drop: "drop-and-catch", socketing: "socketing", egg: "egg-way",
};
/** A ride is ended after its round, and never longer than this (seconds). */
const LONGEST = 150;
const BLEND = 4;
/** what one sees at a point of the canvas, and what of the canyon that is: the lower `rank` first, then the lower `by` */
type Seen = { ray: THREE.Ray; drawn: number; hit: THREE.Vector3 | null; by: number };
type Meant = { rank: number; by: number };
/** farther off than this a house is less than two pixels wide */
const SEEN = 1500;
/** how much of the free width an opened floor fills */
const FILL = 0.86;
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export class RealScene implements ZionScene {
  ready = false;
  /** why the real city couldn't be drawn, when it couldn't */
  failed: string | null = null;
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.5, 6500);
  protected renderer: THREE.WebGLRenderer;
  private world: World | null = null;
  protected picture: Picture | null = null;
  protected roomsDrawn: RoomsDrawn | null = null;
  protected life: LifeDrawn | null = null;
  protected inside: Inside | null = null;
  private rideList: Ride[] = [];
  protected lib: Lib | null = null;
  protected homes: HomeSpec[] = [];
  protected byId = new Map<string, HomeSpec>();
  spots: Spot[] = [];
  private spot = new Map<string, Spot>();
  /** a building's id → the rules' place it stands for (a great skin's tent → the skin, a stop's own house → the stop) */
  protected ruleOf = new Map<string, string>();
  protected riding: { name: RideName; ride: Ride; s0: number; done: () => void; from: { eye: THREE.Vector3; look: THREE.Vector3 } } | null = null;
  private hourNow = -1;
  /** how far the picture is shifted left for the panel, in CSS pixels, and up for a sheet under it */
  protected shift = 0;
  protected lift = 0;
  private tideReal = 0;
  private tideShown = 0;
  private moodNow: Mood = "still";
  private cuts = "";
  private cutGroup = new THREE.Group();
  private frame = 0;
  protected gone = false;
  private last = performance.now();
  private shadowAt = -99;
  protected frames = 0;
  /** pictures a second over the last second, for the tour and the page */
  fps = 0;
  private fpsAt = performance.now();
  private fpsN = 0;
  /** what the eye is doing now, for `from()` and the chat */
  protected want: { id: string | null; what: "city" | "exterior" | "all" | number } = { id: null, what: "city" };

  constructor(
    protected canvas: HTMLCanvasElement,
    private small: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, small ? 1.5 : 1.25));
    this.renderer.setClearColor("#1a0f12");
    this.size();
    // The canyon takes seconds to make: the page shows first, then it is built.
    setTimeout(() => void this.build(), 30);
    const tick = alive(
      (now: number) => {
        if (this.gone) return;
        this.draw(now);
        this.frame = requestAnimationFrame(tick);
      },
      (why) => this.broke(why),
    );
    this.frame = requestAnimationFrame(tick);

  }

  protected readonly motion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
  /** a picture broke: there will be none any more */
  protected broke(why: string) {
    this.failed ??= why;
  }
  /** on a ride: how the head is turned and how close one looks, and where a hand, a key or a button has sent both */
  private gaze = new THREE.Euler(0, 0, 0, "YXZ");
  private lens = 1;
  private head = { yaw: 0, pitch: 0, lens: 1, pace: PACE.hand as number };
  protected steer: Steer | null = null;

  buildingId(id: string) {
    return this.homeFor(id);
  }

  levels(id: string) {
    const h = this.byId.get(this.homeFor(id) ?? "");
    return h && this.lib ? this.lib.shapeOf(h).floors.length : 0;
  }

  floorAt(x: number, y: number) {
    const h = this.byId.get(this.want.id ?? "");
    if (!h || !this.lib) return null;
    const ray = this.ray(x, y);
    const hit = new THREE.Vector3();
    let [nearest, floor] = [Infinity, null as number | null];
    this.floorsAt(h).forEach(({ pts }, index) => {
      const outline = pts.map(([px, , pz]) => new THREE.Vector2(px, pz));
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outline, [])) {
        if (!ray.intersectTriangle(new THREE.Vector3(...pts[a]), new THREE.Vector3(...pts[b]), new THREE.Vector3(...pts[c]), false, hit)) continue;
        const distance = hit.distanceTo(ray.origin);
        if (distance < nearest) [nearest, floor] = [distance, index];
      }
    });
    // another house may stand before the open one: what one sees there isn't its floor
    const drawn = this.drawnAt(x, y);
    const z = this.lib.sizeOf(this.lib.shapeOf(h));
    if (floor !== null && drawn !== null && drawn < new THREE.Vector3(...z.mid).distanceTo(ray.origin) - Math.hypot(z.r, (z.hi - z.lo) / 2) - 2) return null;
    return floor;
  }

  private get radiansPerPixel() {
    return THREE.MathUtils.degToRad(this.camera.fov) / Math.max(1, this.canvas.clientHeight);
  }

  turn(yaw: number, pitch: number, pace: number) {
    if (!this.riding) {
      this.steer?.turn(yaw, pitch, pace);
      return this.calmly();
    }
    // a drag turns the head with the hand; a key or a button by its own measure
    const [ky, kp] = pace === PACE.hand ? [this.radiansPerPixel / TURN, this.radiansPerPixel / TILT] : [1, 1];
    this.look(-yaw * ky, pitch * kp, 1, pace);
  }

  grip() {
    this.steer?.grip();
  }

  move(dx: number, dy: number, pace: number) {
    if (this.riding) return this.look(dx * this.radiansPerPixel, dy * this.radiansPerPixel, 1, pace);
    this.steer?.move(dx, dy, pace);
    this.calmly();
  }

  zoom(by: number, pace: number) {
    if (this.riding) return this.look(0, 0, by, pace);
    this.steer?.zoom(by, pace);
    this.calmly();
  }

  /** One turns one's head on a ride, by radians to the left and up, and looks closer: with the hand at once, else on the way. */
  private look(yaw: number, pitch: number, closer: number, pace: number) {
    const h = this.head;
    h.yaw += yaw;
    h.pitch = THREE.MathUtils.clamp(h.pitch + pitch, -1.35, 1.35);
    h.lens = THREE.MathUtils.clamp(h.lens * closer, 0.4, 1.6);
    h.pace = pace;
    if (pace === PACE.hand) this.nod(1);
  }
  /** ... by the share `k` of the way. */
  private nod(k: number) {
    this.gaze.y += (this.head.yaw - this.gaze.y) * k;
    this.gaze.x += (this.head.pitch - this.gaze.x) * k;
    this.lens += (this.head.lens - this.lens) * k;
  }

  /** What was pressed becomes the middle of the picture; the sky doesn't. */
  aim(x: number, y: number) {
    if (this.riding || !this.steer) return;
    const p = this.pointAt(x, y);
    if (!p) return;
    this.steer.aim(p);
    this.calmly();
  }

  /** The middle of the picture, in CSS pixels of the canvas: of what the panel leaves free of it. */
  middle(): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [(r.width || 1) / 2 - this.shift, (r.height || 1) / 2 - (this.lift || 0)];
  }

  /** How far off what is drawn at a point of the canvas is, along the line through it: null for the sky. */
  protected drawnAt(x: number, y: number): number | null {
    const r = this.canvas.getBoundingClientRect();
    return this.frames ? (this.picture?.depthAt(x / (r.width || 1), y / (r.height || 1), this.camera) ?? null) : null;
  }
  /** What is drawn there, as a point of the canyon. */
  pointAt(x: number, y: number): P3 | null {
    const far = this.drawnAt(x, y);
    return far === null ? null : (this.ray(x, y).at(far, new THREE.Vector3()).toArray() as P3);
  }

  /** Somebody out of doors under a point of the canvas, unless anything drawn stands before them. */
  person(x: number, y: number): string | null {
    if (this.riding || !this.life) return null;
    const ray = this.ray(x, y);
    const who = this.life.person(ray.origin, ray.direction, 220);
    if (!who) return null;
    const drawn = this.drawnAt(x, y) ?? Infinity;
    if (drawn < who.far - 1.2) return null;
    // Past somebody before a house one means the house. By an open house the rock is cut away, and who stood on it with it.
    return drawn < who.far + 1.5 || (!this.steer?.room && !this.pick(x, y)) ? who.words : null;
  }

  private async build() {
    try {
      const lib = (this.lib = await load());
      const { World, Picture, cutScene, Inside, homesOf, HOMES, makeRides, Beasts } = lib;
      if (this.gone) return;
      this.setHomes(homesOf({ homes: HOMES }));
      const world = new World(this.small);
      this.world = world;
      this.picture = new Picture(this.renderer, world);
      this.roomsDrawn = (world.drawn.find((d) => "cut" in d) as RoomsDrawn | undefined) ?? null;
      this.life = (world.drawn.find((d) => "burning" in d) as LifeDrawn | undefined) ?? null;
      if (this.roomsDrawn) {
        cutScene(world.scene, this.roomsDrawn.cut, this.roomsDrawn.group);
        this.setHomes(this.roomsDrawn.homes);
        this.inside = new Inside(this.roomsDrawn, this.city());
        const shown = () => this.drawnAt(...this.middle());
        this.steer = new Steer(this.inside.rig, { open: lib.openAt, sees: lib.sees, shown }, { fov: () => this.camera.fov, tall: () => this.canvas.clientHeight });
        if (this.want.id) this.see(this.want.id, this.want.what);
      }
      this.rideList = makeRides(new Beasts(world.stuff.plain, world.stuff.glow, this.small));
      world.scene.add(this.cutGroup);
      this.size();
      world.hour(this.hourNow < 0 ? 12 : this.hourNow);
      world.mood(this.moodNow);
      // The rock comes in from workers a moment later (World.ready): the page draws meanwhile, and is ready after.
      await (world as unknown as { ready?: Promise<void> }).ready;
      if (this.roomsDrawn) cutScene(world.scene, this.roomsDrawn.cut, this.roomsDrawn.group);
      this.renderer.shadowMap.needsUpdate = true;
      console.info("zionnel page: canyon made in", JSON.stringify(world.took));
      this.ready = true;
    } catch (e) {
      this.failed = (e as Error).message;
      console.error("The canyon couldn't be drawn", e);
    }
  }

  protected setHomes(homes: HomeSpec[]) {
    this.homes = homes;
    this.byId = new Map(homes.map((h) => [h.id, h]));
    this.spots = spotsOf(this.lib!, homes);
    this.spot = new Map(this.spots.map((s) => [s.id, s]));
    this.ruleOf = new Map(this.spots.filter((s) => s.home && (s.kind !== "stop" || s.home === `stop:${s.id}`)).map((s) => [s.home!, s.id]));
  }

  private size() {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width || this.canvas.clientWidth || 800));
    const h = Math.max(1, Math.round(r.height || this.canvas.clientHeight || 600));
    const px = this.renderer.getPixelRatio();
    if (this.canvas.width !== Math.round(w * px) || this.canvas.height !== Math.round(h * px)) {
      this.renderer.setSize(w, h, false);
      this.picture?.size(Math.round(w * px), Math.round(h * px));
    } else if (this.picture && this.frames === 0) this.picture.size(Math.round(w * px), Math.round(h * px));
    this.camera.aspect = w / h;
    // A tall screen (a phone held up) sees more of the canyon with a wider lens.
    this.camera.fov = w / h < 0.9 ? 52 : 38;
    this.cover(r);
    if (Math.abs(this.shift) > 0.5 || Math.abs(this.lift) > 0.5) this.camera.setViewOffset(w, h, this.shift, this.lift, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
  /** The middle of the picture is the middle of what the panel leaves free: with the panel open on the right, the
   * picture is shifted left by half its width (eased, so a panel growing never jumps the view). */
  protected cover(r: DOMRect) {
    const panel = document.querySelector(".zion-panel");
    const pr = panel?.getBoundingClientRect();
    const folded = !!panel?.closest(".zion-folded");
    const want = pr && !folded && pr.width && pr.left > r.left + r.width / 2 ? Math.max(0, (r.right - pr.left + 8) / 2) : 0;
    this.shift += (want - this.shift) * 0.12;
    if (Math.abs(want - this.shift) < 0.5) this.shift = want;
  }
  /** a picture was drawn */
  protected pictured() {}
  /** the whole city, as one sees it first and with "Whole city" */
  protected city(): View {
    return CITY;
  }

  /** `now`: the picture's own time, as the browser gives it. The clock at the moment it is drawn is late when the computer is
   * busy, and what moves would leap with it. */
  private draw(now: number) {
    const dt = Math.max(0, Math.min(0.1, (now - this.last) / 1000));
    this.last = now;
    this.fpsN++;
    if (now - this.fpsAt >= 1000) {
      this.fps = Math.round((this.fpsN * 1000) / (now - this.fpsAt));
      this.fpsN = 0;
      this.fpsAt = now;
    }
    const reduced = !!this.motion?.matches;
    if (this.roomsDrawn) this.roomsDrawn.reducedMotion = reduced;
    if (reduced && !this.riding && this.inside?.rig.moving()) this.calmly();
    this.size();
    const { world, picture, camera } = this;
    if (this.riding && world) {
      const r = this.riding;
      const s = world.s.time.value - r.s0;
      const v = r.ride.at(s);
      const k = reduced ? 1 : ease(s / BLEND);
      const eye = r.from.eye.clone().lerp(new THREE.Vector3(...v.eye), k);
      const look = r.from.look.clone().lerp(new THREE.Vector3(...v.look), k);
      camera.position.copy(eye);
      camera.near = 0.2;
      camera.lookAt(look);
      this.nod(reduced ? 1 : 1 - Math.exp(-dt * this.head.pace));
      camera.quaternion.multiply(new THREE.Quaternion().setFromEuler(this.gaze));
      camera.fov *= this.lens; // (size, above, has just set it anew)
      camera.updateProjectionMatrix();
      if (s > Math.min(r.ride.len, LONGEST)) this.endRide(true);
    } else if (this.inside) {
      this.inside.step(dt, camera, () => this.steer?.tick(reduced, dt));
      // who looked closer on a ride comes back from that on the way, not in one picture
      if (Math.abs(this.lens - 1) > 0.002) {
        this.nod(reduced ? 1 : 1 - Math.exp(-dt * PACE.aim));
        camera.fov *= this.lens;
        camera.updateProjectionMatrix();
      }
    }
    if (!world || !picture) {
      this.renderer.clear();
      return;
    }
    // The fog of the hour, but while a building is picked or open below it, sunk under its lowest floor (a visitor's
    // view, as the rock is bored away): eased, never a jump. (a home picked under high fog showed only fog.)
    const real = world.s.tide.value === this.tideShown ? this.tideReal : (this.tideReal = world.s.tide.value);
    let tide = real;
    if (this.lib && this.want.id && this.want.what !== "city") {
      const h = this.byId.get(this.want.id);
      if (h) {
        const sh = this.lib.shapeOf(h);
        tide = this.under(real, sh.frame.at[0], sh.frame.at[1] + Math.min(...sh.floors.map((f) => f.y)), sh.frame.at[2]);
      }
    } else if (this.focusAt) tide = this.under(real, ...this.focusAt);
    this.tideShown += (tide - this.tideShown) * Math.min(1, dt * 1.5);
    world.s.tide.value = this.tideShown;
    world.watch(camera);
    world.move(dt);
    // What the canyon makes later (near detail, a lane's late meshes) is bored away too: patched as it appears.
    if (this.lib && this.roomsDrawn && this.frames % 30 === 0) this.lib.cutScene(world.scene, this.roomsDrawn.cut, this.roomsDrawn.group);
    // Shadows follow the sun: drawn again when the hour moves on, and now and then for what moves.
    if (Math.abs(world.hourNow - this.shadowAt) > 0.02 || this.frames % 45 === 0) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowAt = world.hourNow;
    }
    picture.draw(camera);
    this.frames++;
    this.pictured();
  }

  show(state: ZionState, hour: number, lives = hour) {
    this.world?.live(lives);
    const m = MOOD[state.mood] ?? "still";
    if (m !== this.moodNow) {
      this.moodNow = m;
      this.world?.mood(m);
    }
    if (Math.abs(hour - this.hourNow) > 0.004) {
      this.hourNow = hour;
      this.world?.hour(hour);
    }
    const cut = Object.entries(state.chain.legs).filter(([, g]) => g.cut).map(([id]) => id).join(",");
    if (cut !== this.cuts && this.world) {
      // The canyon stops the leg's baskets (World.cut); here its end hangs from the mast with a heap and a flag.
      const was = new Set(this.cuts.split(",").filter(Boolean));
      const now = new Set(cut.split(",").filter(Boolean));
      for (const id of new Set([...was, ...now])) if (was.has(id) !== now.has(id)) this.world.cut(id, now.has(id));
      this.markCuts((this.cuts = cut));
    }
  }

  /** A cut cable: its end hangs from the mast it was cut at, and the baskets it should carry stand in a heap there. */
  private markCuts(cut: string) {
    for (const c of [...this.cutGroup.children]) {
      this.cutGroup.remove(c);
      (c as THREE.Mesh).geometry?.dispose();
    }
    const STOP = this.lib?.STOP;
    if (!cut || !STOP) return;
    const rope = new THREE.MeshStandardMaterial({ color: "#6b4a2e", roughness: 0.9 });
    const heap = new THREE.MeshStandardMaterial({ color: "#efe2c8", roughness: 0.7 });
    const flag = new THREE.MeshBasicMaterial({ color: "#d8402a" });
    for (const id of cut.split(",")) {
      const [from, to] = id.split("-");
      const a = STOP[from]?.at;
      const b = STOP[to]?.at;
      if (!a || !b) continue;
      const dir = new THREE.Vector3(b[0] - a[0], 0, b[2] - a[2]).normalize();
      // the cable's end: a few units out along the way it went, then hanging down
      const pts = [new THREE.Vector3(...a), new THREE.Vector3(...a).addScaledVector(dir, 3).add(new THREE.Vector3(0, -1, 0)), new THREE.Vector3(...a).addScaledVector(dir, 3.5).add(new THREE.Vector3(0, -14, 0))];
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.25, 5), rope);
      const pile = new THREE.Mesh(new THREE.SphereGeometry(2.2, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), heap);
      pile.position.set(a[0] - dir.x * 2, a[1] - 9, a[2] - dir.z * 2);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.4), flag);
      cloth.position.set(a[0], a[1] + 2.5, a[2]);
      cloth.lookAt(cloth.position.clone().add(dir));
      this.cutGroup.add(tube, pile, cloth);
    }
  }

  protected ray(x: number, y: number) {
    const r = this.canvas.getBoundingClientRect();
    const w = r.width || 1;
    const h = r.height || 1;
    const c = new THREE.Raycaster();
    this.camera.updateMatrixWorld();
    c.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, -(y / h) * 2 + 1), this.camera);
    return c.ray;
  }

  /** The line through a point of the canvas, how far along it something is drawn, and that point. */
  protected seenAt(x: number, y: number) {
    const ray = this.ray(x, y);
    const drawn = this.drawnAt(x, y) ?? Infinity;
    // how exactly the drawn point is known: the picture has pixels
    return { ray, drawn, hit: Number.isFinite(drawn) ? ray.at(drawn, new THREE.Vector3()) : null, by: 0.3 + 0.0015 * (Number.isFinite(drawn) ? drawn : 0) };
  }
  /** Is what one sees there a place of the rules? 1: the point lies on it, 3: a stop that the line comes by. Then the nearest. */
  protected isSpot(s: Spot, { ray, drawn, hit }: Seen): Meant | null {
    const v = new THREE.Vector3(...s.at);
    const along = v.clone().sub(ray.origin).dot(ray.direction);
    if (along <= 0) return null;
    if (hit && this.on(s, hit, v)) return { rank: 1, by: along };
    // a mast is thin: past it one sees what stands behind; and the farther, the larger the target
    return s.kind === "stop" && ray.distanceToPoint(v) < s.r * 0.5 + along * 0.012 && drawn > along - s.r ? { rank: 3, by: along } : null;
  }
  /** Is it a home or stall? 0: the point is its own, then the smallest; 4: one only a few pixels wide that the line comes by. */
  protected isHome(h: HomeSpec, { ray, drawn, hit, by }: Seen): Meant | null {
    const { sizeOf, shapeOf, isOwn, REACH } = this.lib!;
    // a great tent and the Skull are places, by their own shape
    if (h.id.startsWith("tent:") || h.build === "skull") return null;
    const z = sizeOf(shapeOf(h));
    const v = new THREE.Vector3(...z.mid);
    const along = v.clone().sub(ray.origin).dot(ray.direction);
    const r = Math.max(z.r, (z.hi - z.lo) / 2);
    const past = ray.distanceToPoint(v);
    if (along <= 0 || along > SEEN || past > Math.hypot(z.r, r) + REACH[h.place ? 1 : 0] + by) return null;
    if (hit && isOwn(h, [hit.x, hit.y, hit.z], by)) return { rank: 0, by: r };
    // close by is meant too, unless something stands before it there
    return r < along * 0.012 && past < r + along * 0.004 && drawn > along - r - by ? { rank: 4, by: along } : null;
  }
  /**
   * What is under a point of the canvas, of what one sees there: nothing behind rock, cloth or another house. First what the
   * drawn point lies in: a home or stall, then a place of the rules; then what is thin or far and the line only comes by.
   */
  pick(x: number, y: number): string | null {
    if (!this.lib) return null;
    const seen = this.seenAt(x, y);
    let best: (Meant & { id: string }) | null = null;
    const offer = (id: string, m: Meant | null) => {
      if (m && (!best || m.rank < best.rank || (m.rank === best.rank && m.by < best.by))) best = { ...m, id };
    };
    for (const s of this.spots) offer(s.id, this.isSpot(s, seen));
    for (const h of this.homes) offer(this.ruleOf.get(h.id) ?? h.id, this.isHome(h, seen));
    return (best as { id: string } | null)?.id ?? null;
  }

  /** Does a point that is drawn lie on a place: a skin's hide, tent or what hangs under it, the Skull, a stop's top? */
  private on(s: Spot, p: THREE.Vector3, at: THREE.Vector3) {
    const { inSkins, toSkull, sizeOf, shapeOf } = this.lib!;
    if (s.kind === "skin") return inSkins([p.x, p.y, p.z], 0.8)?.id === s.id;
    const h = s.id === "skull" ? this.byId.get(s.home ?? "") : undefined;
    if (!h) return p.distanceTo(at) < s.r;
    // its bone, or what stands in its bowl
    const z = sizeOf(shapeOf(h));
    return toSkull([p.x, p.y, p.z]) < 1.5 || (Math.hypot(p.x - z.mid[0], p.z - z.mid[2]) < z.r && Math.abs(p.y - z.mid[1]) < (z.hi - z.lo) / 2 + 2);
  }

  name(id: string): string | null {
    const h = this.byId.get(id);
    if (!h || !this.lib) return null;
    return h.place ?? this.lib.householdOf(h).name;
  }

  protected pointOf(id: string): P3 | null {
    const s = this.spot.get(id);
    if (s) return s.at;
    const h = this.byId.get(id);
    return h && this.lib ? this.lib.sizeOf(this.lib.shapeOf(h)).mid : null;
  }

  near(): string[] {
    this.camera.updateMatrixWorld();
    const eye = this.camera.position;
    return this.spots
      .map((s) => ({ s, p: new THREE.Vector3(...s.at).project(this.camera), d: eye.distanceTo(new THREE.Vector3(...s.at)) }))
      .filter(({ p }) => Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1)
      .sort((a, b) => a.d - b.d)
      .slice(0, 24)
      .map(({ s }) => s.id);
  }

  /** the building whose name shows, and the point of the canyon it shows at */
  private tagged: { id: string; at: P3 } | null = null;
  /** A name shows at its building's middle; where one points at it when that is hidden, or far from there at a big one. */
  tag(id: string, x: number, y: number) {
    this.tagged = null;
    const here = this.pointAt(x, y);
    const mid = this.tagAt(id);
    const far = !mid || Math.hypot(mid[0] - x, mid[1] - y) > 60 || mid[0] > 2 * this.middle()[0] - 60;
    this.tagged = far && here ? { id, at: here } : null;
  }
  tagAt(id: string) {
    const at = this.tagged?.id === id ? this.tagged.at : this.pointOf(id);
    const point = at && this.onCanvas(at);
    if (!point || !this.lib) return point;
    // A name goes behind a rock with its building: it shows where nothing stands before that point, or only the building itself.
    const seen = this.seenAt(...point);
    if (seen.drawn > this.camera.position.distanceTo(new THREE.Vector3(...at)) - seen.by) return point;
    const s = this.spot.get(id);
    const h = this.byId.get(this.homeFor(id) ?? "");
    return (s && this.isSpot(s, seen)) || (h && this.isHome(h, seen)) ? point : null;
  }

  where(id: string): [number, number] | null {
    const at = this.pointOf(id);
    return at && this.onCanvas(at);
  }
  protected onCanvas(at: P3): [number, number] | null {
    this.camera.updateMatrixWorld();
    const p = new THREE.Vector3(...at).project(this.camera);
    if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return null;
    const r = this.canvas.getBoundingClientRect();
    return [((p.x + 1) / 2) * (r.width || 1), ((1 - p.y) / 2) * (r.height || 1)];
  }

  /** The building a rules' id or a home id opens. */
  protected homeFor(id: string): string | null {
    if (this.byId.has(id)) return id;
    return this.spot.get(id)?.home ?? null;
  }

  /** The tide that leaves a floor at (x, y, z) out of the fog: 12 under it, and the fog's highest there under it too. */
  private under(real: number, x: number, y: number, z: number) {
    return Math.min(real, y - 12, y - 3 - (this.world?.fogOver(x, z) ?? 0));
  }
  /** a place picked that has no home of its own (focus), for the fog to sink under */
  private focusAt: P3 | null = null;
  protected see(id: string | null, what: "city" | "exterior" | "all" | number) {
    this.focusAt = null;
    if (this.riding) this.endRide(false);
    this.want = { id, what };
    if (!this.inside) return;
    this.steer?.flown(!!id);
    if (!id) this.inside.see(null, "city", this.city());
    else {
      this.inside.see(id, what as "exterior" | "all" | number);
      const v = this.closeView(id, what);
      if (v) this.inside.rig.go(v);
    }
    this.roomed();
    this.calmly();
  }
  /** Tells the steering which building stands open (one that no view from outside shows is opened for its outside too). */
  private roomed() {
    if (!this.steer) return;
    const h = this.byId.get(this.inside?.id ?? "");
    const open = h && this.inside && this.inside.what !== "exterior" && this.inside.what !== "city";
    const z = open ? this.lib!.sizeOf(this.lib!.shapeOf(h)) : null;
    this.steer.room = z && { mid: z.mid, reach: Math.max(6, z.r * 1.2 + (z.hi - z.lo) / 2) };
  }
  /** Back to the city from a building: one sees it from near it, with what stands round it. */
  away(id: string) {
    const h = this.byId.get(this.homeFor(id) ?? "");
    if (!h || !this.lib || !this.inside) return this.see(null, "city");
    const { homeView, viewOf, shapeOf, nearBy } = this.lib;
    this.focusAt = null;
    if (this.riding) this.endRide(false);
    this.want = { id: null, what: "city" };
    this.inside.see(null, "city");
    this.roomed();
    const sh = shapeOf(h);
    const v = homeView(h, sh, viewOf(sh, "exterior", this.camera.fov));
    this.steer?.flown(true);
    this.inside.rig.go(nearBy(v) ?? v);
    this.calmly();
  }

  /** With "reduce motion" asked for (the system's setting), the eye is put where it was going, without a flight (A34). */
  protected calmly() {
    if (!this.inside || !this.motion?.matches) return;
    const r = this.inside.rig;
    r.jump({ aim: [r.ax.to, r.ay.to, r.az.to], far: r.far.to, yaw: r.yaw.to, pitch: r.pitch.to });
  }

  /** The width the picture has free of the panel, over its height. */
  private freeAspect() {
    const r = this.canvas.getBoundingClientRect();
    return Math.max(0.2, ((r.width || 1) - 2 * this.shift) / (r.height || 1));
  }

  /** A building's floor outlines in the canyon: each floor's corners, at its floor. */
  protected floorsAt(h: HomeSpec): { n: number; pts: P3[] }[] {
    const sh = this.lib!.shapeOf(h);
    const { at, yaw } = sh.frame;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    return sh.floors.map((f) => ({ n: f.n, pts: f.pts.map(([x, z]): P3 => [at[0] + x * c + z * s, at[1] + f.y, at[2] - x * s + z * c]) }));
  }

  /**
   * "See Inside" lands IN the room (review 9): the open floor fills four fifths of the picture's free width; for all
   * levels, the widest floor does. The turn and tilt are the rooms lane's own view of it.
   */
  protected closeView(id: string, what: "city" | "exterior" | "all" | number): View | null {
    if (!this.lib || (what !== "all" && typeof what !== "number")) return null;
    const h = this.byId.get(id);
    if (!h) return null;
    const v = this.lib.viewOf(this.lib.shapeOf(h), what, this.camera.fov);
    // Across the picture: the floors' corners along the camera's right hand, and the aim moved to their middle.
    const right = [Math.cos(v.yaw), -Math.sin(v.yaw)];
    const each = this.floorsAt(h).filter((f) => what === "all" || f.n === what).map((f) => f.pts.map((p) => p[0] * right[0] + p[2] * right[1]));
    const along = each.flat();
    if (!along.length) return null;
    const [lo, hi] = [Math.min(...along), Math.max(...along)];
    // one level: that floor fills the width; all levels: all of them together do (up a curved bone they stand side by
    // side as well as one over another)
    const wide = Math.max(...each.map((a) => Math.max(...a) - Math.min(...a)));
    const mid = (lo + hi) / 2 - (v.aim[0] * right[0] + v.aim[2] * right[1]);
    const half = Math.atan(Math.tan((this.camera.fov * Math.PI) / 360) * this.freeAspect());
    const aim: P3 = [v.aim[0] + right[0] * mid, v.aim[1], v.aim[2] + right[1] * mid];
    return { ...v, aim, far: Math.max(3, Math.max(0.6, (what === "all" ? hi - lo : wide) / 2) / (Math.tan(half) * FILL)) };
  }

  /** How much of the picture's free width an open floor takes, 0 to 1: all floors together for all levels. */
  floorShare(id: string, what: "all" | number): number {
    const h = this.byId.get(id);
    if (!h || !this.lib) return 0;
    this.camera.updateMatrixWorld();
    const r = this.canvas.getBoundingClientRect();
    const free = (r.width || 1) - 2 * this.shift;
    // all levels: the floors together, from the leftmost corner to the rightmost
    const xs = this.floorsAt(h)
      .filter((f) => what === "all" || f.n === what)
      .flatMap((f) => f.pts.map((p) => ((new THREE.Vector3(...p).project(this.camera).x + 1) / 2) * (r.width || 1)));
    if (!xs.length) return 0;
    const lo = Math.max(0, Math.min(...xs));
    const hi = Math.min(free, Math.max(...xs));
    return Math.max(0, hi - lo) / free;
  }

  focus(id: string | null) {
    if (!id) return this.see(null, "city");
    const home = this.homeFor(id);
    if (home) return this.see(home, "exterior");
    const at = this.pointOf(id);
    if (at && this.inside) {
      if (this.riding) this.endRide(false);
      this.see(null, "city");
      this.steer?.flown(true);
      // picked: the fog sinks under it while it is (draw), until anything else is seen
      this.focusAt = at;
      // a view that sees the place (clearview.ts)
      this.inside.rig.go(this.lib!.clearViewOf(id, { aim: at, far: 90, yaw: this.inside.rig.yaw.x, pitch: 0.35 }, 8, 5));
      this.calmly();
    }
  }

  open(id: string, level: number | "all", _levels: number) {
    const home = this.homeFor(id);
    if (!home) return this.focus(id);
    const h = this.byId.get(home);
    if (!h || !this.lib) return;
    const fs = this.lib.shapeOf(h).floors;
    this.see(home, level === "all" ? "all" : (fs[Math.max(0, Math.min(fs.length - 1, level))]?.n ?? 0));
  }

  close() {
    if (this.want.id) this.see(this.want.id, "exterior");
  }

  ride(name: RideName, done: () => void) {
    const ride = this.rideList.find((r) => r.id === RIDE_OF[name]);
    const { world } = this;
    if (!ride || !world) return void done();
    if (this.riding) this.endRide(true);
    this.want = { id: null, what: "city" };
    this.roomsDrawn?.open(null);
    this.camera.updateMatrixWorld();
    const look = new THREE.Vector3();
    this.camera.getWorldDirection(look);
    // Life is a pure function of the world's clock: the ride begins at its own beginning, on the creature that is there.
    world.s.time.value = 0;
    if (this.life) this.life.burning.started = null;
    if (this.steer) this.steer.room = null;
    this.gaze.set(0, 0, 0);
    this.lens = 1;
    this.head = { yaw: 0, pitch: 0, lens: 1, pace: PACE.hand };
    this.riding = { name, ride, s0: 0, done, from: { eye: this.camera.position.clone(), look: this.camera.position.clone().addScaledVector(look, 60) } };
  }

  /** The rig takes the eye back where the ride left it, and flies on to the city's view, or stays (a new view follows). */
  private endRide(toCity: boolean) {
    const r = this.riding;
    if (!r) return;
    this.riding = null;
    this.head = { yaw: 0, pitch: 0, lens: 1, pace: PACE.aim };
    if (this.inside) {
      const d = new THREE.Vector3();
      this.camera.getWorldDirection(d);
      const far = 40;
      const aim = this.camera.position.clone().addScaledVector(d, far);
      this.inside.rig.jump({ aim: [aim.x, aim.y, aim.z], far, yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(Math.max(-0.99, Math.min(0.99, -d.y))) });
      this.steer?.flown(false);
      if (toCity) {
        this.inside.see(null, "city", this.city());
        this.calmly();
      }
    }
    r.done();
  }

  stopRide() {
    this.endRide(true);
  }

  burning() {
    if (this.life && this.life.burning.started === null) this.life.burn();
    const BURNER = this.lib?.BURNER;
    if (!this.inside || !BURNER) return;
    if (this.riding) this.endRide(false);
    const r = BURNER.roost.at;
    // From across the canyon, looking up the old bird's climb to where it bursts (life/burning.ts: at 0.8 of the
    // roost's place, 470 high): the roost low in the picture, the bloom high in it.
    const aim: P3 = [r[0] * 0.85, 340, r[2] * 0.85];
    const yaw = Math.atan2(r[0], r[2]);
    this.see(null, "city");
    this.inside.rig.go({ aim, far: 620, yaw: Number.isFinite(yaw) ? yaw + 0.5 : CITY.yaw, pitch: 0.02 });
    this.calmly();
  }

  from(): RideName | null {
    return this.riding?.name ?? null;
  }

  shot(wide = 1000): string | null {
    try {
      const out = document.createElement("canvas");
      out.width = wide;
      out.height = Math.round((wide * this.canvas.height) / Math.max(1, this.canvas.width));
      out.getContext("2d")?.drawImage(this.canvas, 0, 0, out.width, out.height);
      return out.toDataURL("image/jpeg", 0.82);
    } catch {
      return null;
    }
  }

  /** The eye is still on its way (a flight, a ride). */
  get moving(): boolean {
    return !!this.riding || !!this.inside?.rig.moving(0.02) || (this.roomsDrawn ? this.roomsDrawn.u.uOpen.value > 0 && this.roomsDrawn.u.uOpen.value < 1 : false);
  }

  /** Every building the page can open: the register's, in its order (for the tour). */
  buildings(): string[] {
    return this.homes.map((h) => h.id);
  }

  /** The name the page shows for a building: the rules' place it stands for, or the household's. */
  shownAs(id: string): string {
    return this.ruleOf.get(id) ?? id;
  }

  /**
   * The tour (dev/zionnel-tour.mjs): one building opened as a visitor does it on this page, outside, all levels, each
   * level, all again, outside and back to the city, each a flight on the springs stepped here (30 steps a second) and
   * measured for leaps and turns; a picture at the end of each stage, and on each level two or more people drawn.
   */
  tour(id: string, plant: "" | "people" | "leap" | "far" = ""): { id: string; floors: number; frames: number; worst: { leap: number; turn: number }; faults: string[] } {
    const faults: string[] = [];
    const lib = this.lib;
    const h = this.byId.get(id);
    const { inside, world, picture, roomsDrawn: rd, camera } = this;
    if (!lib || !h || !inside || !world || !picture || !rd) return { id, floors: 0, frames: 0, worst: { leap: 0, turn: 0 }, faults: ["not ready or no such building"] };
    this.stopRide();
    const fs = lib.shapeOf(h).floors;
    const stages: ("exterior" | "all" | number | "city")[] = ["exterior", "all", ...fs.map((f) => f.n), "all", "exterior", "city"];
    inside.see(null, "city", CITY);
    inside.rig.jump(CITY);
    inside.step(0, camera);
    let prev = camera.position.clone();
    let prevDir = new THREE.Vector3();
    camera.getWorldDirection(prevDir);
    let prevFar = inside.rig.far.x;
    let frames = 0;
    const worst = { leap: 0, turn: 0 };
    const info = this.renderer.info;
    for (const st of stages) {
      this.see(st === "city" ? null : id, st);
      let settled = 0;
      for (let i = 0; i < 900 && settled < 8; i++) {
        inside.step(1 / 30, camera);
        // Planted (to show the check can fail): the eye thrown up 40 in one step.
        if (plant === "leap" && i === 3 && st === "all") camera.position.y += 40;
        world.watch(camera);
        world.move(1 / 30);
        frames++;
        const d = new THREE.Vector3();
        camera.getWorldDirection(d);
        const far = Math.max(1, inside.rig.far.x);
        const leap = camera.position.distanceTo(prev) / Math.max(far, prevFar);
        prevFar = far;
        worst.leap = Math.max(worst.leap, leap);
        worst.turn = Math.max(worst.turn, d.angleTo(prevDir) * 57.3);
        prev = camera.position.clone();
        prevDir = d;
        const open = rd.u.uOpen.value;
        const done = st === "exterior" || st === "city" ? open === 0 : open === 1;
        settled = !inside.rig.moving(0.02) && done ? settled + 1 : 0;
      }
      if (settled < 8) faults.push(`${st}: never came to rest`);
      info.autoReset = false;
      info.reset();
      this.renderer.shadowMap.needsUpdate = true;
      picture.draw(camera);
      info.autoReset = true;
      if (typeof st === "number" || st === "all") {
        const o = rd.opened();
        if (!o || o.spec.id !== id) faults.push(`${st}: not open`);
        else {
          const sc = o.scene!;
          for (const f of fs) {
            if (st !== "all" && f.n !== st) continue;
            const n = plant === "people" ? 0 : sc.placed.filter((p) => p.floor === f.n).length;
            if (n < 2) faults.push(`level ${f.n + 1}: ${n} drawn`);
          }
          if (info.render.triangles < 50) faults.push(`${st}: nothing drawn`);
          // Landed in the room: the open floor fills two thirds of the free width or more.
          if (plant === "far") {
            // Planted: the eye three times as far as it lands.
            inside.rig.far.x = inside.rig.far.to = inside.rig.far.x * 3;
            inside.rig.place(camera);
          }
          const share = this.floorShare(id, st);
          if (share < 2 / 3) faults.push(`${st === "all" ? "all levels" : `level ${st + 1}`}: the floor fills ${Math.round(share * 100)}% of the width`);
        }
      }
    }
    if (worst.leap > 0.15) faults.push(`eye leapt ${worst.leap.toFixed(3)} of its distance in one step`);
    if (worst.turn > 6) faults.push(`look turned ${worst.turn.toFixed(1)} degrees in one step`);
    this.want = { id: null, what: "city" };
    return { id, floors: fs.length, frames, worst: { leap: +worst.leap.toFixed(3), turn: +worst.turn.toFixed(2) }, faults };
  }

  destroy() {
    this.gone = true;
    cancelAnimationFrame(this.frame);

    this.picture?.destroy();
    this.renderer.dispose();
  }
}

/**
 * The underground city on a canvas: one camera, the pointer and the keys, and the way into every house. What is drawn
 * is `world.ts`; what the camera may do is `camera.ts`. `destroy` ends all of it.
 */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { Alone, type Floor, type Frame } from "./alone";
import { clamp, dice } from "./base";
import { saysOf, Traffic } from "./beasts";
import {
  across,
  bestView,
  clearOf,
  clearSide,
  HELD,
  over as roofs,
  Rig,
  room,
} from "./camera";
import { Crew, shapeOf, type Shape } from "./figure";
import { alive, Away } from "../alive";
import { NEAR_MIDDLE, PACE, SPRING, TILT, TURN } from "../controls";
import { Way } from "../over";
import { floorsOf, type KnownFloor } from "../city/floors";
import { nearest as closest, Sight } from "../city/names";
import type { CityScene, Hit, Point, Somebody } from "../city/types";
import { BODY, Inside } from "./inside";
import { MOODS } from "./moods";
import { Sheet, soft, Spring, toward } from "./move";
import {
  BUILDING,
  BUILDINGS,
  ends,
  meets,
  onBuilding,
  pick,
  seenFrom,
  viewOf,
  type P3,
} from "./register";
import { prepareWay, STOPS, type Stop } from "./ride";
import { RUNS } from "./lava";
import { signs } from "./signs";
import { ground, on, SPOT, SPOTS, type Spot } from "./stone";
import {
  abroad,
  CROWD,
  errandOf,
  SIZE,
  Streets,
  strolls,
  talksNow,
  walkerAt,
  type Walker,
} from "./stroll";
import type { DeepInside, DeepSeen, DeepState, DeepTied } from "./types";
import { Views, type FirstPerson } from "./views";
import { World } from "./world";

type P = [number, number];
export interface DeepTarget {
  kind: "place" | "person" | "agent" | "building";
  id: string;
}
export interface DeepInset {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export interface Said {
  who: string;
  name: string;
  text: string;
  note?: string;
}
export interface DeepHandle {
  setState(state: DeepState): void;
  focus(target: DeepTarget | "city"): void;
  select(target: DeepTarget | null): void;
  /** The lines of a talk, one after the other, over the heads of who said them. */
  /** whether it plays: not when there is nothing to say or no such place */
  play(place: string, lines: Said[]): boolean;
  stop(): void;
  setNames(on: boolean): void;
  setInset(inset: DeepInset): void;
  /** The light of another hour. Null is the city's own time. */
  setHour(hour: number | null): void;
  /** With one's own eyes: from a cabin, a wagon, a ship, or along the lava. Null ends it. */
  view(from: FirstPerson | null, at?: string): void;
  /** On the way along the lava: wait, go on, or straight to the next or the last contraption. */
  ride(what: "pause" | "go" | "next" | "back"): void;
  /** One building or place by itself, big on the screen. Null goes back to the city. */
  alone(id: string | null): boolean;
  /** Into it, with everybody who has a tie to it. Null goes out again. */
  inside(data: DeepInside | null): void;
  /** Who and what is in it, before anybody looks: its floors are then ready when they do. */
  prepare(data: DeepInside): void;
  /** One floor of the inside, or the whole house cut open. */
  floor(floor: Floor): void;
  zoomBy(factor: number): void;
  turnBy(angle: number): void;
  tiltBy(angle: number): void;
  /** What is on the screen now, in words. */
  seen(): DeepSeen;
  /** And as a picture: a JPEG, at most so many pixels wide. */
  shot(wide: number): string;
  /** The questions and the hand of the one interface of all cities (src/city), for a city mounted with `desk`. */
  desk: DeepDesk;
  /** For checks: runs ahead by hand. */
  step(seconds: number): void;
  /** For checks: a camera of one's own. `low` lets it down between the houses. */
  look(
    target: [number, number, number],
    far: number,
    turn: number,
    down: number,
    low?: boolean,
  ): void;
  /** For checks. */
  inspect(): {
    places: { id: string; at: P }[];
    people: { id: string; place: string; at: P }[];
    /** the names shown over buildings now, and where on the screen each is */
    named: { id: string; at: P }[];
    /** the middle of what the panel leaves free of the picture */
    middle: P;
    /** how many of the crowd are out */
    crowd: number;
    /** who is in the street: what they are out for, and where now */
    street: { ready: boolean; walkers: string[][]; traffic: string[][] };
    hour: number;
    far: number;
    triangles: number;
    calls: number;
    frames: number[];
    /** how many ways of drawing the card has learnt; a new one takes a moment */
    programs: number;
    /** what the wheel zooms in on */
    aim: P3;
    eye: P3;
    /** the way it looks */
    to: P3;
    fov: number;
    view: FirstPerson | null;
    mood: string;
    /** how much room the eye has, and what is nearest to it */
    clear: { off: number; id: string };
    ride: DeepRide | null;
    /** the runs of lava that are hot */
    hot: number;
    /** the machines that have run down */
    standing: string[];
    /** what is shown by itself: its frame on the screen, and who is drawn in it */
    alone: {
      id: string;
      box: [number, number, number, number];
      inside:
        | { name: string; tie: string; here: boolean; floor: number; at: P }[]
        | null;
      turn: number;
      triangles: number;
      /** how many floors are drawn and which one is looked at */
      floors: number;
      floor: Floor;
    } | null;
    /** how far the picture has gone from the city to one building, and from its outside to its inside */
    blend: { alone: number; inside: number; moving: boolean };
    /** the people with a name in the city, whoever passes near by, and those in the building: how many are drawn, how many with a
     * face, and where the arms and legs of each are */
    figures: Record<
      "city" | "street" | "inside",
      ReturnType<Crew["drawn"]> | null
    >;
    /** buildings and places without a model of their own: there should be none */
    missing: string[];
  };
  destroy(): void;
}
export type DeepDesk = Pick<
  CityScene,
  | ("turn" | "move" | "zoom" | "at" | "aim" | "middle" | "eye" | "top")
  | ("people" | "near" | "edge")
> &
  Required<Pick<CityScene, "grip" | "over" | "tagged" | "point" | "where">>;
export interface DeepOptions {
  /** The interface of all cities has the pointer, the keys and the words over what they rest on: none of it is bound here. */
  desk?: boolean;
  /** with every picture that was drawn */
  onPicture?(): void;
  /** a picture broke, or the card took it away for good: there will be none any more */
  onFail?(why: string): void;
  overlay: HTMLElement;
  inset: DeepInset;
  onSelect(target: DeepTarget): void;
  /** "See Inside" was pressed over a building or a place */
  onSee?(target: DeepTarget): void;
  onPlayed(): void;
  /** which first-person view it is now, or none */
  onView?(from: FirstPerson | null): void;
  /** where the ride along the lava is */
  onRide?(ride: DeepRide): void;
  /** which building or place is shown by itself now, or none */
  onAlone?(id: string | null): void;
  /** the floors of what is shown by itself, from the ground up, and the one looked at */
  onFloors?(floors: DeepFloor[], now: Floor): void;
}
export interface DeepRide {
  /** the contraption one is at or on the way to */
  stop: Stop;
  nth: number;
  many: number;
  /** whether it is there already */
  here: boolean;
  paused: boolean;
  done: boolean;
}
export type DeepFloor = KnownFloor;
/** Something with a name on the picture. Only the city's own things can be picked in the panel. */
type Marked =
  | DeepTarget
  | { kind: "floor"; id: string }
  | { kind: "walker"; id: string };
interface Figure {
  id: string;
  name: string;
  agent: boolean;
  spot: Spot;
  /** where they stand by the place: to the side, up and out */
  stand: [number, number, number];
  /** where they are now */
  at: THREE.Vector3;
  shape: Shape;
  /** their own time, which waits while they speak */
  t: number;
}

const TIE: Record<DeepTied["tie"], [string, string]> = {
  owns: ["owns it", "#e8b04a"],
  keeps: ["keeps it", "#ffb05c"],
  works: ["works here", "#8fc7ff"],
  lives: ["lives here", "#a5e3b4"],
  visits: ["came by", "#ff9a5c"],
};
const PEOPLE: Record<DeepTied["folk"], string> = {
  ...{ goblin: "Goblin", gnome: "Gnome", troll: "Troll", orc: "Orc" },
  ...{ human: "Human", dwarf: "Dwarf" },
};
/** What somebody does, in words. */
const DOES: Record<string, string> = {
  ...{ stand: "standing", idle: "standing about", scratch: "scratching" },
  ...{ akimbo: "waiting", talk: "talking", laugh: "laughing" },
  ...{ wave: "waving", point: "pointing at something", drink: "drinking" },
  ...{ give: "handing something over", take: "taking something" },
  ...{ heave: "lifting something heavy", hammer: "hammering" },
  ...{ pick: "breaking stone", swing: "swinging a hammer" },
  ...{ stoke: "feeding the fire", stir: "stirring", crank: "turning a crank" },
  ...{ polish: "polishing", grind: "grinding an edge", drum: "drumming" },
  ...{ pull: "pulling a rope", gong: "striking a gong", peer: "looking close" },
  ...{ write: "writing", wash: "washing up", weave: "weaving" },
  ...{ warm: "warming their hands", pluck: "playing", admire: "admiring it" },
  ...{ lounge: "sitting", tankard: "sitting with a tankard", eat: "eating" },
  ...{ tinker: "tinkering", doze: "dozing", chuckle: "chuckling" },
  ...{ sleep: "asleep", sway: "in a hammock", soak: "in the tub" },
  walk: "walking",
};
/** visitors, and what is picked */
const EMBER = "#ff9a5c";
const BRASS = "#e8b04a";
const FOV = 30;
const NEAR = 12;
const FAR = 620;
const CLOSE = 62; // from here on, buildings have their names over them
const HOME = { x: 0, y: 18, z: 0, yaw: 0, pitch: 0.24 };
/** Before the door of a building, for somebody who went there. */
const doors = new Map<string, Spot>();
const door = (id: string): Spot | undefined => {
  const b = BUILDING[id];
  if (!b) return;
  let s = doors.get(id);
  if (!s) {
    const [x, , z] = onBuilding(b, 0, 0, b.d / 2 + 1.1);
    const up = b.part === "cliffs" ? 0 : ground(x, z) - b.y;
    s = {
      ...{ id, x: b.x, y: b.y, z: b.z, face: b.face, tall: b.tall, room: 0 },
      ...{ a: b.face, folk: b.folk },
      stand: [0, up, b.d / 2 + 1.1],
      view: [24, 0.34],
      colour: "",
    };
    doors.set(id, s);
  }
  return s;
};
/** The same turn, but at most half way round. */
const nearly = (turn: number) => Math.atan2(Math.sin(turn), Math.cos(turn));
const v3 = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);

/** All that stands still in the world, as triangles: what one would walk into. */
export const solids = (scene: THREE.Object3D): ArrayLike<number>[] => {
  scene.updateMatrixWorld(true);
  const still = new THREE.Matrix4();
  const all: ArrayLike<number>[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (
      m.isMesh &&
      m.userData.stuff &&
      !(o as THREE.InstancedMesh).isInstancedMesh &&
      m.matrixWorld.equals(still)
    )
      all.push(m.geometry.getAttribute("position").array);
  });
  return all;
};

export function mountDeep(
  canvas: HTMLCanvasElement,
  first: DeepState,
  opts: DeepOptions,
): DeepHandle | null {
  const doc = canvas.ownerDocument;
  const win = doc.defaultView ?? window;
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  });
  if (!gl) return null;
  const calm = win.matchMedia("(prefers-reduced-motion: reduce)");
  const small =
    Math.min(canvas.clientWidth || 999, canvas.clientHeight || 999) < 560;
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // The houses stand still, so their shadows are drawn again only when something grew.
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;

  // ------------------------------------------------------------ the city, built once
  const world = new World(small);
  const { scene, weather: w, stuffs: mats, models, moods } = world;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1500);
  const boards = signs(small, w.night);
  scene.add(boards.mesh);
  const eyes = new Views(mats, world);
  scene.add(eyes.ship);
  // Near the eye people have faces and clothes; far off, where one is a few points of light, less does.
  // Who goes where is looked up on what is really drawn, a few at a time while the first pictures are shown.
  const streets = new Streets(solids(scene));
  const looks_ = new Map<number, Shape>();
  let traffic: Traffic | null = null;
  const far_ = new Crew(small ? CROWD / 2 + 80 : CROWD + 80, mats, {
    far: true,
  });
  const near_ = new Crew(small ? 36 : 80, mats, { fine: false });
  const named = new Crew(60, mats);
  scene.add(far_.group, near_.group, named.group);
  // Their shadows would have to be drawn anew in every picture. The spot under their feet does.
  for (const o of [far_, near_, named, eyes.ship])
    (o instanceof Crew ? o.group : o).traverse((x) => (x.castShadow = false));
  const pmrem = new THREE.PMREMGenerator(renderer);

  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    samples: small ? 2 : 4,
  });
  const composer = new EffectComposer(renderer, target);
  const sheet = new Sheet(renderer);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.6, 0.9);
  const shot = new RenderPass(scene, camera);
  composer.addPass(shot);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ------------------------------------------------------------ what is going on
  let state = first;
  let inset = opts.inset;
  let [W, H, dpr] = [0, 0, 1];
  let most = 2; // pixels for one, less on a slow computer
  let asked: number | null = null;
  let hour = first.hour % 24;
  let lit = false;
  let picked: DeepTarget | null = null;
  let hover: Marked | null = null;
  let [names, dead, seen] = [true, false, true];
  let solo: Alone | null = null; // made when the first building is looked at
  let want: string | null = null; // what is to be shown by itself
  let inner = false; // and whether its inside
  let filled: DeepInside | null = null; // who and what is in it
  let since = 0; // how long ago it was asked for
  let mix = 0; // 0 is the city, 1 the building by itself
  let fronted = 0; // 1 when its front was turned to the eye, 2 when that was done for its inside
  let wipe = 0; // 0 is its outside, 1 its inside
  /** What is shown by itself and stays so. On the way out it is the city again. */
  const single = () => (want && solo?.id === want ? solo : null);
  /** Whether the picture is more of a building by itself than of the city. */
  const apart = () => mix >= 0.5;
  let turned = false; // somebody turned or moved it by hand, and so it stays as they have it
  const shadows = { city: true, solo: "" };
  let [t, last, raf] = [0, 0, 0];
  let playing: {
    place: string;
    lines: Said[];
    at: number;
    left: number;
  } | null = null;
  let folk = new Map<string, Figure>();
  let heads: { t: DeepTarget; p: P; d: number }[] = [];
  let tagged: { t: Marked; box: [number, number, number, number] }[] = [];
  const frames: number[] = [];

  const box = doc.createElement("div");
  box.className = "dp-bub";
  box.setAttribute("aria-hidden", "true");
  const parts = ["small", "span", "i"].map((x) =>
    box.appendChild(doc.createElement(x)),
  );
  const marks = doc.createElement("canvas");
  marks.className = "dp-marks";
  marks.setAttribute("aria-hidden", "true");
  // Over the building under the pointer: its name, and the way in.
  const see = doc.createElement("div");
  see.className = "dp-see";
  const called = see.appendChild(doc.createElement("b"));
  const enter = see.appendChild(doc.createElement("button"));
  enter.type = "button";
  enter.tabIndex = -1; // with the keys, Enter opens what is in the middle
  enter.textContent = "See Inside";
  opts.overlay.append(marks, box);
  if (!opts.desk) opts.overlay.append(see);
  const g = marks.getContext("2d")!;

  const figures = () => {
    const used: Record<string, number> = {};
    const next = new Map<string, Figure>();
    const put = (
      id: string,
      name: string,
      place: string,
      folk_: DeepState["people"][number]["folk"],
      agent: boolean,
    ) => {
      const spot = SPOT[place] ?? door(place);
      if (!spot) return;
      const n = (used[place] = (used[place] ?? -1) + 1);
      const side = Math.ceil(n / 2) * (n % 2 ? 1.9 : -1.9);
      const [r, up, out] = spot.stand;
      const f: Figure = folk.get(id) ?? {
        ...{ id, name, agent, spot, stand: [0, 0, 0], t: 0 },
        at: new THREE.Vector3(),
        shape: shapeOf(id, { folk: folk_, agent }),
      };
      f.spot = spot;
      f.stand = [r + side, up, out + (n > 4 ? 1.6 : 0)];
      f.at.copy(v3(on(spot, ...f.stand)));
      next.set(id, f);
    };
    // Who is at home is indoors.
    for (const p of state.people)
      if (!(BUILDING[p.at]?.role === "home"))
        put(p.id, p.name, p.at, p.folk, false);
    for (const x of state.visitors)
      if (x.id !== "you") put(x.id, x.name, x.at, x.folk, true);
    folk = next;
  };
  figures();

  // ------------------------------------------------------------ light
  const setLight = () => {
    world.hour(hour);
    boards.night();
    lit = true;
  };
  /** What stands still, and what the mountain is up to. For less motion it is all there at once. */
  let shut = "";
  const settle = (at_once: boolean) => {
    const wood = Object.keys(state.machines).filter(
      (id) => state.machines[id].runs && !state.machines[id].heat,
    );
    const now = [...state.still].sort().join() + state.choked + wood;
    if (now !== shut || !lit) {
      shut = now;
      world.shut(new Set(state.still), state.choked, new Set(wood));
    }
    moods.less = calm.matches;
    moods.set(MOODS.includes(state.mood) ? state.mood : "calm", at_once);
    // The lava creeps on, or goes dark, and the wheels run down: long enough for all of it.
    if (at_once) for (let i = 0; i <= 80; i++) world.move(i && 0.1);
  };

  // ------------------------------------------------------------ the camera
  const use = () => ({
    w: Math.max(80, W - inset.left - inset.right),
    h: Math.max(80, H - inset.top - inset.bottom),
  });
  /** The middle of that: what Enter presses, and what a check of the page is told. */
  const middle = (): P => [inset.left + use().w / 2, inset.top + use().h / 2];
  const TAN = Math.tan((FOV * Math.PI) / 360);
  /** (on a phone the whole city needs a little more than it had on its old page) */
  const FARTHEST = opts.desk ? 760 : FAR;
  /** How far off the whole city fits into what the panel leaves free. */
  const fit = () => {
    const u = use();
    const f = framed();
    if (f) {
      const { pitch } = rig.goal;
      const high = f.h * Math.cos(pitch) + f.r * 1.7 * Math.sin(pitch);
      return (
        Math.max(
          (f.r * 2.15 * H) / (u.w * 2 * TAN),
          (high * 1.14 * H) / (u.h * 2 * TAN),
        ) +
        f.r * 0.5
      );
    }
    return Math.min(
      FARTHEST,
      Math.max(
        ((W < 760 ? 236 : 262) * H) / (u.w * 2 * TAN),
        (222 * H) / (u.h * 2 * TAN),
      ),
    );
  };
  const rig = new Rig({
    at: new THREE.Vector3(HOME.x, HOME.y, HOME.z),
    ...{ far: 440, yaw: HOME.yaw, pitch: HOME.pitch },
  });
  const { now: cam, goal } = rig;
  let whole = true;
  const FLIGHT = 3.7;
  const OVER = 0.55; // how steeply one looks down on a flight, over the roofs
  /** What the camera has to show of what is by itself. */
  const framed = (): Frame | null => {
    if (!want || !solo) return null;
    const one = single();
    const f = (inner && one?.frameIn(one.floor)) || solo.frame(want);
    // The bar is above the picture and not on it any more, so the plate it stands on fits in as well.
    if (opts.desk && (!inner || one?.floor === "all"))
      return { r: f.r, h: f.h * 1.06, at: f.at.setY(f.at.y - f.h * 0.05) };
    return f;
  };
  const pad = [new Spring(0), new Spring(0)];
  /** From the city's camera to one's own eyes and back: where it left, and how much of the way is done. */
  const left = {
    at: new THREE.Vector3(),
    to: new THREE.Vector3(),
    ...{ fov: FOV, way: 1, long: 2.3 },
  };
  /** What the eye is on: as far off as the middle of the city, straight ahead. */
  const looks = () => {
    const { x, y, z } = camera.position;
    const off = Math.max(30, Math.hypot(x, y - HOME.y, z));
    return camera
      .getWorldDirection(new THREE.Vector3())
      .multiplyScalar(off)
      .add(camera.position);
  };
  /** only for checks: the roofs don't lift the eye */
  let between = false;
  const ease = (dt: number, jump: boolean) => {
    if (whole) {
      const f = framed();
      if (f) goal.at.copy(f.at);
      goal.far = fit();
    }
    rig.step(dt, jump, between ? 0 : 1 - soft(mix), !want);
    if (eyes.now) eyes.place(camera, dt, jump);
    else {
      camera.fov = FOV;
      camera.position.copy(rig.eye);
      camera.lookAt(cam.at);
    }
    left.way = jump ? 1 : Math.min(1, left.way + dt / left.long);
    if (left.way < 1) {
      // From one end of the city to the other takes longer than from house to house.
      const off = left.at.distanceTo(camera.position);
      left.long = Math.max(left.long, 2.2 + off / 70);
      const f = soft(left.way);
      // Round the fall and not through it, and over the roofs, with the eyes ahead all the way.
      const to = looks().lerp(left.to, 1 - f);
      const { x, y, z } = camera.position;
      const from = Math.atan2(left.at.x, left.at.z);
      const by = nearly(Math.atan2(x, z) - from);
      const r =
        (1 - f) * Math.hypot(left.at.x, left.at.z) + f * Math.hypot(x, z);
      const a = from + by * f;
      const mid = Math.sin(f * Math.PI) ** 2;
      const [px, pz] = [Math.sin(a), Math.cos(a)].map(
        (v) => v * (r + Math.max(0, 26 - r) * mid),
      );
      const high =
        left.at.y + (y - left.at.y) * f + (Math.abs(by) / Math.PI) * 14 * mid;
      const need = Math.max(0, roofs(px, pz) + 1 - high);
      camera.position.set(px, high + need * Math.min(1, mid * 2.2), pz);
      camera.lookAt(to);
      camera.fov = left.fov + (camera.fov - left.fov) * f;
    }
    eyes.show(left.way);
    camera.aspect = W / H;
    if (!calm.matches && mix < 1)
      camera.position.addScaledVector(moods.shake, 1 - mix);
    world.seenFrom(camera.position);
    const [x, y] = [
      (inset.right - inset.left) / 2,
      (inset.bottom - inset.top) / 2,
    ].map((to, i) => pad[i].step(to, 7, dt, jump));
    camera.setViewOffset(W, H, x, y, W, H);
    camera.updateMatrixWorld();
  };
  /** What is near the eye is cut off: more of it where everything is big. */
  const nearest = (near: number) => {
    camera.near = near;
    camera.updateProjectionMatrix();
  };
  /** Whether the machine of a place stands still, or no lava comes to a workshop from its trough. */
  const coldIn = (id: string) => {
    const it = state.machines[id];
    if (it) return state.still.includes(id) || (!!it.runs && !it.heat);
    const tap = BUILDING[id]?.tap;
    const by = tap ? RUNS.filter((r) => r.to === tap) : [];
    return by.length > 0 && by.every((r) => world.flow.heat(r.id) < 0.1);
  };
  /** Leads from the city to one building, on to another, into it and back again. */
  const lead = (dt: number, jump: boolean) => {
    since += dt;
    if (!solo) return;
    if (solo.id !== want) {
      // On the way out it first goes up and off a little, and then the city comes up round it.
      if (jump || since > 0.25) mix = jump ? 0 : toward(mix, 0, dt / 0.7);
      if (mix > 0) return;
      solo.close();
      wipe = 0;
      if (!want) return;
      solo.show(want);
      since = Math.min(since, 0.2);
    }
    if (!want) return;
    // The city fades when the camera is nearly there, and not while the building is still small.
    const close =
      cam.at.distanceTo(goal.at) + Math.abs(cam.far - goal.far) <
      goal.far * 1.1;
    if (jump || mix || since > 1.5 || (since > 0.3 && close))
      mix = jump ? 1 : toward(mix, 1, dt / 0.75);
    // In the city it was seen from where nothing hides it. By itself it turns its front to the eye.
    if (fronted < 1 && !turned && mix > (jump ? 0 : 0.6)) face(0.55, 0.3);
    if (mix > 0.6) fronted = 1;
    // Its floors are made one by one, once the picture stands.
    if (filled && (jump || mix === 1)) {
      const [was, done, on] = [solo.inside, !!solo.life, solo.floor];
      Inside.hour = state.hour % 24;
      const other = solo.fill(filled);
      if (solo.floor !== on) {
        // The floor one was on is gone.
        goal.pitch = tilt();
        whole = true;
      }
      // Its people come last, a step after its rooms.
      const all = solo.work(jump);
      // (also when only somebody went out, or came home)
      if (all || all !== done || other || !was) floors();
      if (all) filled = null;
    }
    if (inner && fronted < 2 && mix === 1 && solo.inside) {
      // The stairs are at the back on the left.
      if (!turned) face(0.5, tilt());
      fronted = 2;
    }
    const open = inner && mix === 1 && !!solo.inside?.ready;
    wipe = jump ? Number(open) : toward(wipe, open ? 1 : 0, dt / 0.95);
    solo.cold = coldIn(solo.id!);
    solo.move(camera, dt, jump, wipe, calm.matches);
  };
  /** So far round from the front of what is by itself, the short way. */
  const face = (side: number, pitch: number) => {
    const b = BUILDING[want!] ?? SPOT[want!];
    // A place has a best side of its own.
    if (fronted || BUILDING[want!])
      goal.yaw += nearly(b.face + side - goal.yaw);
    goal.pitch = pitch;
  };
  const floors = () => {
    const one = single();
    opts.onFloors?.(
      one?.inside ? floorsOf(one.inside.storeys, one.inside.folk) : [],
      one?.floor ?? "all",
    );
  };
  /** Whether something is on its way, and pictures have to come quickly. */
  const moves = () =>
    rig.going ||
    left.way < 1 ||
    (mix > 0 && mix < 1) ||
    (wipe > 0 && wipe < 1) ||
    (!!want && mix < 1) ||
    !!single()?.going;
  const tmp = new THREE.Vector3();
  /** On the screen, and how far off. Behind the camera it is nowhere. */
  const project = (x: number, y: number, z: number): { p: P; d: number } => {
    tmp.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    const d = -tmp.z;
    if (d < 1) return { p: [-9999, -9999], d: Infinity };
    tmp.applyMatrix4(camera.projectionMatrix);
    return { p: [(tmp.x * 0.5 + 0.5) * W, (0.5 - tmp.y * 0.5) * H], d };
  };
  const offScreen = (p: P) =>
    p[0] < inset.left ||
    p[0] > W - inset.right ||
    p[1] < inset.top + 18 ||
    p[1] > H - inset.bottom;
  const topOf = (s: Spot) =>
    project(s.x, s.y + s.tall + models.of(s.id).by + 1.4, s.z);
  // ------------------------------------------------------------ what moves
  const pos = new THREE.Vector3();
  const NEARBY = 88;
  const MET = new Set(["building", "place"]);
  let out_ = 0;
  /** Everybody in the street who is near enough to be asked what they are up to. */
  const passers: {
    id: string;
    at: P3;
    high: number;
    d: number;
    /** of somebody on foot; a cart has none */
    folk?: DeepTied["folk"];
    say(): string;
  }[] = [];
  const called_ = (id: string) => state.places.find((x) => x.id === id)?.name;
  const walk = () => {
    const share = abroad(hour);
    far_.begin();
    near_.begin();
    out_ = 0;
    // Those next to the eye have a face and clothes, however many there are.
    const seen_: {
      who: Walker;
      d: number;
      p: ReturnType<typeof walkerAt>;
    }[] = [];
    passers.length = 0;
    const from = (at: THREE.Vector3) => camera.position.distanceTo(at);
    for (const who of streets.walkers) {
      if (who.late > share || (small && dice(Number(who.lead.slice(7))) > 0.5))
        continue;
      const p = walkerAt(who, t);
      seen_.push({ who, p, d: from(pos.set(p.x, p.y, p.z)) });
    }
    traffic?.move(t, share);
    const riders = (traffic?.riders ?? []).map((x) => ({ x, d: from(x.at) }));
    out_ = seen_.length + riders.length;
    seen_.sort((a, b) => a.d - b.d);
    for (const { x, d } of riders)
      (d < NEARBY ? near_ : far_).add(x.shape, {
        ...x,
        t: t + x.shape.seed,
        turn: Math.sin(t * 0.5 + x.shape.seed) * 0.4,
      });
    seen_.forEach(({ who, p, d }) => {
      let shape = looks_.get(who.n);
      if (!shape)
        looks_.set(who.n, (shape = shapeOf(who.id, { folk: who.folk })));
      const close = d < NEARBY && near_.many < near_.most;
      // They come out of a door and go in at one: at the edge of their hour they are small and soon gone.
      const size = SIZE * BODY[who.folk] * shape.tall * who.small;
      const k = clamp((share - who.late) * 60);
      (close ? near_ : far_).add(shape, {
        ...{ at: pos.set(p.x, p.y + 0.05 + p.up, p.z), face: p.face },
        ...{ size: size * k, prop: p.prop, ahead: p.ahead },
        ...{ rise: p.rise, lift: p.up },
        ...{ pose: p.pose(shape.build), t: t + who.n, talks: talksNow(p.act) },
        turn: p.act ? 0 : Math.sin(t * 0.5 + who.n) * 0.4,
      });
      if (d < 150)
        passers.push({
          ...{ id: who.id, at: [p.x, p.y + p.up, p.z], high: 1.9 * size, d },
          folk: who.folk,
          say: () => errandOf(who, called_, t),
        });
    });
    for (const { v, at, high } of traffic?.now ?? [])
      passers.push({
        ...{ id: v.id, at: [at.x, at.y, at.z], high, d: from(at) },
        say: () => saysOf(v, called_),
      });
    far_.end();
    near_.end();
    named.begin();
    for (const f of folk.values()) {
      const talks = playing?.lines[playing.at]?.who === f.id;
      const p = strolls(f.shape.build, f.shape.seed, f.t, talks);
      const [r, up, out] = f.stand;
      f.at.copy(v3(on(f.spot, r + p.off, up, out)));
      named.add(f.shape, {
        ...{ at: f.at, face: f.spot.face + p.face, pose: p.pose },
        ...{ size: 1.05 * BODY[f.shape.folk] * f.shape.tall },
        ...{ t: t + f.shape.seed, talks: talks || p.act === "talk" },
        turn: Math.sin(t * 0.5 + f.shape.seed) * 0.4,
      });
    }
    named.end();
  };
  /**
   * From over the whole city somebody on foot goes less than half a dot from one picture to the next, so the streets
   * are worked out for every second one. Not when pictures come slowly: then a step is as long as two.
   */
  let odd = false;
  const tick = (dt: number, every = true) => {
    t += dt;
    odd = !odd && !every && dt < 0.04 && !eyes.now && cam.far > 110;
    if (streets.work(3) && !traffic) {
      traffic = new Traffic(streets, mats);
      scene.add(traffic.group);
    }
    world.move(dt);
    eyes.move(dt, left.way > 0.8);
    for (const f of folk.values())
      if (playing?.lines[playing.at]?.who !== f.id) f.t += dt;
    if (!odd) walk();
    told();
    talk(dt);
  };
  /** Says where the ride is, when that changed. */
  let said = "";
  const riding = (): DeepRide | null => {
    const r = eyes.now === "lava" ? eyes.lava : null;
    if (!r) return null;
    const nth = r.stop;
    return {
      ...{ stop: STOPS[nth], nth, many: STOPS.length, here: r.here },
      ...{ paused: r.paused, done: r.done },
    };
  };
  const told = () => {
    const r = riding();
    const now = r ? JSON.stringify(r) : "";
    if (now === said) return;
    said = now;
    if (r) opts.onRide?.(r);
  };
  const talk = (dt: number) => {
    if (playing && (playing.left -= dt) <= 0) {
      playing.at++;
      const next = playing.lines[playing.at];
      if (next) playing.left = held(next);
      else stop();
    }
  };
  // ------------------------------------------------------------ names
  const same = (a: Marked | null, kind: string, id: string) =>
    a?.id === id && a.kind === kind;
  const ring = (
    at: THREE.Vector3 | [number, number, number],
    r: number,
    col: string,
  ) => {
    const [x, y, z] = Array.isArray(at) ? at : [at.x, at.y, at.z];
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const { p } = project(x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r);
      if (i) g.lineTo(...p);
      else g.moveTo(...p);
    }
    g.strokeStyle = col;
    g.lineWidth = 2;
    g.stroke();
  };
  /** What was pressed last, for a moment: from now on the wheel goes there. */
  let press: { at: THREE.Vector3; left: number } | null = null;
  const touched = () => {
    if (opts.desk || !press || press.left <= 0) return;
    const { p, d } = project(press.at.x, press.at.y, press.at.z);
    if (d === Infinity) return;
    const f = press.left / 1.2;
    g.strokeStyle = `rgba(232,176,74,${f})`;
    g.lineWidth = 2;
    for (const r of [5, 10 + (calm.matches ? 0 : 1 - f) * 16]) {
      g.beginPath();
      g.arc(...p, r, 0, Math.PI * 2);
      g.stroke();
    }
  };
  /** Over the floors of a house cut open: what each is. On one floor, over everybody: who they are. */
  const whoIsIn = (one: Alone) => {
    touched();
    if (!one.inside || !inner || wipe < 0.6) return;
    const { folk, storeys } = one.inside;
    const all = one.floor === "all" && storeys.length > 1;
    const at = storeys.length > 1 ? one.floor : 0;
    const here = all ? folk : folk.filter((x) => x.floor === at);
    const full = all || here.length > 9;
    const seen: Tag[] = here.map((x): Tag => {
      const { x: a, y: b, z: c } = one.stands(x, 1.85);
      const { p, d } = project(a, b, c);
      const [tie, col] = TIE[x.tie];
      return {
        t: { kind: "person", id: x.id },
        // In a full house there is only room for names; who is out is pale.
        s: full ? x.name : `${x.name}, ${tie}${x.here ? "" : ", out now"}`,
        p,
        c: x.here ? col : "rgba(150,132,116,.7)",
        always: !all,
        rank: 100 + d,
      };
    });
    heads = all
      ? []
      : here.map((x, i) => ({
          t: { kind: "person", id: x.id },
          p: seen[i].p,
          d: seen[i].rank - 100,
        }));
    // A crowd of names would hide the room: some of those who are there, whoever keeps it first. The pointer on
    // anybody else tells who that is.
    const marked = (x: Tag) =>
      same(hover, x.t.kind, x.t.id) || same(picked, x.t.kind, x.t.id);
    const about = new Map(here.map((x) => [x.id, x]));
    const wait = (x: Tag) => {
      const who = about.get(x.t.id)!;
      return (who.tie === "keeps" ? 0 : 2) + (who.here ? 0 : 5);
    };
    const tags = all
      ? seen
      : seen
          .filter((x) => marked(x) || wait(x) < 5)
          .sort(
            (a, b) =>
              Number(marked(b)) - Number(marked(a)) ||
              wait(a) - wait(b) ||
              a.rank - b.rank,
          )
          .slice(0, W < 700 ? 3 : 5);
    if (all)
      storeys.forEach((s, i) => {
        const { x, y, z } = one.edge(i, camera);
        const on = hover?.kind === "floor" && hover.id === String(i);
        tags.push({
          t: { kind: "floor", id: String(i) },
          s: W < 700 ? s.use : `${s.name}: ${s.use}`,
          p: project(x, y, z).p,
          ...{ c: on ? "#fff" : BRASS, always: true, rank: i, flat: true },
        });
      });
    written(tags);
  };
  const label = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    heads = [...folk.values()].map((f) => ({
      t: { kind: f.agent ? "agent" : "person", id: f.id },
      ...project(f.at.x, f.at.y + 2.1, f.at.z),
    }));
    tagged = [];
    // The names of the one picture go before those of the other come.
    g.globalAlpha = Math.abs(1 - 2 * mix);
    const one = single();
    if (apart()) {
      heads = [];
      if (wipe < 1) g.globalAlpha *= clamp((wipe - 0.6) / 0.4);
      return one ? whoIsIn(one) : undefined;
    }
    if (eyes.now === "lava") return; // it has a text of its own, and the lava is what one looks at
    touched();
    const tags: Tag[] = [];
    const eye: P3 = [camera.position.x, camera.position.y, camera.position.z];
    for (const s of SPOTS) {
      const on = same(picked, "place", s.id) || same(hover, "place", s.id);
      const place = state.places.find((x) => x.id === s.id);
      if (!place || !(names || on)) continue;
      const { p, d } = topOf(s);
      if (d < 9 || d === Infinity || over?.id === s.id) continue;
      // With one's own eyes a place behind a wall has no name either.
      if (eyes.now && !on && !clearOf(eye, [s.x, s.y + s.tall * 0.8, s.z]))
        continue;
      tags.push({
        t: { kind: "place", id: s.id },
        s: place.name,
        p,
        c: s.colour,
        always: on,
        rank: d,
      });
      if (on && s.room) ring([s.x, s.y, s.z], s.room, s.colour);
    }
    for (const h of heads) {
      const f = folk.get(h.t.id)!;
      const on =
        same(picked, h.t.kind, h.t.id) || same(hover, h.t.kind, h.t.id);
      if (on) ring(f.at, 0.9, f.agent ? EMBER : BRASS);
      // The bubble has the name of who speaks.
      if (playing?.lines[playing.at]?.who === f.id) continue;
      if (
        on ||
        // From over the whole city a visitor's name would hang in the air over a dot.
        (f.agent &&
          (h.d < 130 || !state.visitors.some((x) => x.id === f.id))) ||
        (names && h.d < 75 && clearOf(eye, [f.at.x, f.at.y + 1.5, f.at.z]))
      )
        tags.push({
          t: h.t,
          s: f.name,
          p: [h.p[0], h.p[1] - 13],
          c: f.agent ? EMBER : on ? BRASS : "#a8937e",
          always: on || f.agent,
          rank: h.d,
        });
    }
    if (hover?.kind === "walker") {
      const who = passers.find((x) => x.id === hover!.id);
      if (who) {
        const [x, y, z] = who.at;
        ring([x, y, z], Math.max(0.5, who.high * 0.4), BRASS);
        const { p, d } = project(x, y + who.high, z);
        tags.push({
          t: { kind: "walker", id: who.id },
          ...{ s: who.say(), p: [p[0], p[1] - 6], c: BRASS },
          ...{ always: true, rank: d },
        });
      }
    }
    for (const b of BUILDINGS) {
      const on =
        same(picked, "building", b.id) || same(hover, "building", b.id);
      const off = Math.hypot(b.x - eye[0], b.y - eye[1], b.z - eye[2]);
      if (!on && !(names && off < (eyes.now ? CLOSE * 0.4 : CLOSE))) continue;
      const { by } = models.of(b.id);
      const high = b.house ? b.house.high : b.tall * 0.8;
      const top = onBuilding(b, 0, high + by, 0);
      const { p, d } = project(...top);
      if (d === Infinity) continue;
      // What another building hides has no name in the air.
      if (!on && (offScreen(p) || !seenFrom(b, eye, top))) continue;
      if (on) ring([b.x, b.y, b.z], Math.hypot(b.w, b.d) / 2 + 0.2, BRASS);
      if (over?.id === b.id) continue; // its name is by the way in
      tags.push({
        t: { kind: "building", id: b.id },
        s: b.name,
        // The one that was picked keeps its name in view, also where the picture is small.
        p: on ? [p[0], Math.max(p[1], inset.top + 22)] : p,
        c: on ? BRASS : "rgba(214,164,92,.6)",
        always: on,
        rank: 1000 + d, // after whoever and whatever can be used
      });
    }
    written(tags);
  };
  type Tag = {
    t: Marked;
    s: string;
    p: P;
    c: string;
    always: boolean;
    rank: number;
    /** it stays where it is, level with what it is about */
    flat?: boolean;
  };
  /** Names on the picture, none over another. Under the one interface it writes them (src/city/names.ts). */
  const written = (tags: Tag[]) => {
    if (opts.desk) return;
    const z = W < 700 ? 11 : 12;
    g.font = `600 ${z}px "Avenir Next", "Segoe UI", system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const taken: [number, number, number][] = [];
    tags.sort((a, b) => Number(b.always) - Number(a.always) || a.rank - b.rank);
    const [x0, x1] = [inset.left, W - inset.right];
    for (const { t: who, s, p: spot, c, always, flat } of tags) {
      const wide = g.measureText(s).width + 16;
      if ((!flat && spot[0] < x0 - 20) || spot[0] > x1 + 20) continue;
      const p: P = [
        clamp(
          spot[0] - (flat ? wide / 2 + 6 : 0),
          x0 + wide / 2 + 4,
          x1 - wide / 2 - 4,
        ),
        spot[1],
      ];
      if (p[0] < -wide || p[0] > W + wide || p[1] < -30 || p[1] > H + 30)
        continue;
      let y = p[1] - (flat ? 0 : 8);
      const clash = () =>
        taken.some(
          ([x2, y2, w2]) =>
            Math.abs(x2 - p[0]) < (wide + w2) / 2 + 4 && Math.abs(y2 - y) < 21,
        );
      // Two steps up still read as its own, with a line down. Those always shown go on until clear.
      for (let n = 0; n < (flat ? 0 : always ? 6 : 2) && clash(); n++) y -= 21;
      if (clash() && (flat || !always)) continue;
      taken.push([p[0], y, wide]);
      tagged.push({ t: who, box: [p[0] - wide / 2, y - 10, wide, 20] });
      if (!flat && y < p[1] - 10) {
        g.strokeStyle = c;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(p[0], y);
        g.lineTo(...p);
        g.stroke();
      }
      g.beginPath();
      g.roundRect(p[0] - wide / 2, y - 10, wide, 20, 3);
      g.fillStyle = "rgba(20,14,12,.86)";
      g.fill();
      g.strokeStyle = c;
      g.lineWidth = same(picked, who.kind, who.id) ? 2 : 1;
      g.stroke();
      g.fillStyle = "#f6ead8";
      g.fillText(s, p[0], y + 0.5);
    }
  };

  // ------------------------------------------------------------ the bubble
  /** Where a talk was held: at a place, or before the door of a building (which its old page can't play). */
  const heldAt = (id: string): Spot | undefined =>
    SPOT[id] ?? (opts.desk ? door(id) : undefined);
  const bubble = () => {
    const line = playing?.lines[playing.at];
    const f = line && folk.get(line.who);
    if (!playing || !line) {
      box.style.opacity = "0";
      return;
    }
    const s = heldAt(playing.place)!;
    // Whoever has gone since is heard where they were.
    const here = f && f.spot === s ? f.at : v3(on(s, ...s.stand));
    const { p } = project(here.x, here.y + 2.3, here.z);
    const words = [line.name, line.text, line.note ?? ""];
    if (parts.some((e, i) => e.textContent !== words[i]))
      parts.forEach((e, i) => (e.textContent = words[i]));
    box.className = `dp-bub dp-bub-${state.visitors.some((x) => x.id === line.who) ? "o" : "a"}`;
    const wide = box.offsetWidth;
    const x = Math.max(
      inset.left + 12 + wide / 2,
      Math.min(W - inset.right - 12 - wide / 2, p[0]),
    );
    const y = Math.max(inset.top + 8, p[1] - 22 - box.offsetHeight);
    box.style.opacity = "1";
    box.style.transform = `translate(${Math.round(x - wide / 2)}px, ${Math.round(y)}px)`;
    box.style.setProperty(
      "--dp-tip",
      `${Math.max(18, Math.min(wide - 18, p[0] - x + wide / 2))}px`,
    );
  };
  const held = (s: Said) =>
    Math.max(2.6, Math.min(9, 1.2 + s.text.length * 0.05));
  const stop = () => {
    if (!playing) return;
    playing = null;
    opts.onPlayed();
  };

  // ------------------------------------------------------------ the way in
  /** What the pointer is on, and where its name with the button is. */
  let over: { id: string; kind: "place" | "building"; at: P } | null = null;
  const topAt = (id: string) => {
    const b = BUILDING[id];
    return b
      ? project(
          ...onBuilding(
            ...([b, 0] as const),
            ...([
              (b.house ? b.house.high : b.tall) + models.of(id).by,
              0,
            ] as const),
          ),
        ).p
      : topOf(SPOT[id]).p;
  };
  const offer = (who: Marked | null) => {
    const found =
      who && (who.kind === "place" || who.kind === "building") ? who : null;
    if (found?.id === over?.id) return;
    over = found && { ...found, kind: found.kind as "place", at: [0, 0] };
    called.textContent = !over
      ? ""
      : (BUILDING[over.id]?.name ??
        state.places.find((x) => x.id === over!.id)?.name ??
        "");
  };
  /** On the way from the building up to its button nothing else is meant. */
  const onWay = (q: P) =>
    !!over &&
    Math.abs(q[0] - over.at[0]) < see.offsetWidth / 2 + 14 &&
    q[1] > over.at[1] - see.offsetHeight - 14 &&
    q[1] < over.at[1] + 26;
  const showWay = () => {
    if (opts.desk) return;
    if (over && (want || eyes.now || mix || drag?.moved)) offer(null);
    see.classList.toggle("dp-see-on", !!over);
    if (!over) return;
    const [x, y] = topAt(over.id);
    const [wide, high] = [see.offsetWidth, see.offsetHeight];
    over.at = [
      clamp(x, inset.left + wide / 2 + 6, W - inset.right - wide / 2 - 6),
      clamp(y - 6, inset.top + high + 6, H - inset.bottom - 6),
    ];
    see.style.transform = `translate(${Math.round(over.at[0] - wide / 2)}px, ${Math.round(over.at[1] - high)}px)`;
  };
  const goIn = () => {
    if (!over) return;
    const { id, kind } = over;
    picked = { kind, id };
    offer(null);
    alone(id);
    (opts.onSee ?? opts.onSelect)({ kind, id });
    canvas.focus({ preventScroll: true });
  };
  enter.addEventListener("click", goIn);
  // It may come up right under the pointer, and must not stand in the way of a drag or the wheel.
  see.addEventListener("pointerdown", (e) => {
    down(e);
    if (drag) drag.way = !spaced && e.button === 0;
  });
  see.addEventListener("wheel", (e) => wheel(e), { passive: false });
  see.addEventListener("pointerleave", (e) => {
    // It goes to the next building by itself, and then the pointer is on the picture again.
    if (e.relatedTarget === canvas) return move(e);
    offer(null);
    wake();
  });

  // ------------------------------------------------------------ the pictures
  /** The lowest picture goes to the canvas; each of the others is laid over it. */
  const draw = (what: THREE.Scene, lowest: boolean, near: number) => {
    nearest(near);
    shot.scene = what;
    composer.renderToScreen = lowest;
    composer.render();
  };
  const drawCity = () => {
    renderer.toneMappingExposure = 1;
    [bloom.strength, bloom.threshold] = [0.32, 0.9];
    // How big a spark one unit wide is on the screen, one unit off.
    world.unit.value = (H * dpr) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    renderer.shadowMap.needsUpdate = shadows.city;
    shadows.city = false;
    const eyesNear = eyes.now || left.way < 1;
    draw(scene, true, eyesNear ? 0.25 : Math.min(1, cam.far * 0.05));
  };
  const drawSolo = (one: Alone) => {
    // It has its own lamps, whatever the city's hour and whatever comes down outside.
    const was = [w.night.value, w.snow.value];
    [w.night.value, w.snow.value] = [0.62, 0];
    boards.night();
    renderer.toneMappingExposure = 1;
    // Near the eye only lamps and lava may shine, and a little less than out there.
    [bloom.strength, bloom.threshold] = [0.1 + 0.05 * wipe, 1];
    one.pose();
    const which = `${one.id}`;
    renderer.shadowMap.needsUpdate = one.dirty || shadows.solo !== which;
    shadows.solo = which;
    one.dirty = false;
    draw(one.scene, mix === 1, cam.far * 0.02);
    [w.night.value, w.snow.value] = was;
    boards.night();
  };

  // ------------------------------------------------------------ the loop
  const paint = (dt: number, jump: boolean) => {
    if (!W) return;
    const from = performance.now();
    const at = asked ?? state.hour % 24;
    if (hour !== at || !lit) {
      const way = ((at - hour + 36) % 24) - 12; // the short way round the clock
      hour =
        jump || !lit || Math.abs(way) < 0.02
          ? at
          : (hour + way * (1 - Math.exp(-dt * 2.4)) + 24) % 24;
      setLight();
    }
    if (press) press.left -= dt || 0.05;
    lead(dt, jump);
    ease(dt, jump);
    if (jump) solo?.move(camera, 0, true, wipe, true);
    if (calm.matches && mix < 1) walk(); // who is near the eye is another one now
    renderer.info.reset();
    if (mix < 1) {
      drawCity();
    }
    if (mix > 0 && solo?.id) {
      const a = soft(mix);
      drawSolo(solo);
      if (a < 1) sheet.lay(composer.readBuffer.texture, a);
    }
    showWay();
    label();
    bubble();
    opts.onPicture?.();
    frames.push(performance.now() - from);
    if (frames.length > 120) frames.shift();
  };
  const gaps: number[] = [];
  let went = 0.033; // how much time the last picture went on
  const away = new Away(opts.onFail);
  const loop = (now: number) => {
    raf = 0;
    if (dead || away.now || !seen || doc.hidden) return;
    const gap = last ? (now - last) / 1000 : 0.033;
    // Without the keyboard it is only something to look at: half as many pictures do.
    if (gap >= (doc.hasFocus() || moves() || pointers.size ? 0.012 : 0.03)) {
      last = now;
      if (calm.matches) {
        // The machines stand still, but a talk still goes on.
        talk(Math.min(0.5, gap));
        paint(0, true);
        // (what the pointer rests on is asked for with a picture, so a few more follow it)
        const going = opts.desk ? now - rests < 300 : press && press.left > 0;
        if (!playing && !going) return;
      } else {
        // The way of the lava is worked out a little at a time, while nothing flies.
        if (!moves()) prepareWay();
        tick(Math.min(0.1, gap), false);
        // After a picture that took long, a flight goes on where it was and doesn't leap to where it would be.
        // On a slow computer it takes longer, in steps no larger than these. With a hand on it there is nothing to leap over: it
        // stays with the hand, by the clock, also at seven pictures a second.
        const held = left.way >= 1 && rig.pace >= PACE.hand;
        went = held
          ? Math.min(0.15, gap)
          : Math.min(0.066, gap, Math.max(0.025, went * 1.5));
        paint(went, false);
      }
      // A slow computer gets fewer pixels before it gets fewer pictures.
      gaps.push(gap);
      if (gaps.length > 45) {
        const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
        gaps.length = 0;
        if (mean > 0.055 && most > 0.8) {
          most = Math.max(0.75, Math.min(most, dpr) * 0.75);
          size(true);
        }
      }
    }
    if (!raf) raf = win.requestAnimationFrame(run);
  };
  const run = alive(loop, opts.onFail);
  const wake = () => {
    if (!raf && !dead) raf = win.requestAnimationFrame(run);
  };
  const size = (force = false) => {
    const d = Math.min(most, win.devicePixelRatio || 1);
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    if (
      !force &&
      W === canvas.clientWidth &&
      H === canvas.clientHeight &&
      d === dpr
    )
      return;
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    dpr = d;
    renderer.setPixelRatio(d);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(d);
    composer.setSize(W, H);
    marks.width = Math.round(W * d);
    marks.height = Math.round(H * d);
    // Only the first picture is there at once. A new size in the middle of a flight doesn't end it.
    paint(0, !lit || calm.matches);
    wake();
  };

  // ------------------------------------------------------------ pointer and keys
  const pointers = new Map<number, P>();
  let drag: {
    x: number;
    y: number;
    at: THREE.Vector3;
    yaw: number;
    pitch: number;
    pan: boolean;
    tilt: boolean;
    moved: boolean;
    /** it moves the picture, and has taken the view as it is drawn (`own`) */
    own: boolean;
    /** it began on the button over a building */
    way: boolean;
    gaze: { yaw: number; pitch: number };
  } | null = null;
  /** The space bar is down: a drag moves the picture instead of turning it. */
  let spaced = false;
  let within = false; // the pointer is over the drawing
  let pinch: {
    d: number;
    far: number;
    fov: number;
    x: number;
    y: number;
    at: THREE.Vector3;
  } | null = null;
  const local = (e: PointerEvent): P => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const view = (from: FirstPerson | null) => {
    if (eyes.now === from) return;
    if (from) toCity();
    press = null;
    left.at.copy(camera.position);
    left.to.copy(looks());
    Object.assign(left, { fov: camera.fov, way: 0, long: 2.2 });
    eyes.start(from, hour);
    hover = null;
    opts.onView?.(from);
    wake();
  };
  const free = () => view(null);
  const setFar = (far: number) => {
    if (eyes.now) eyes.zoom(far / goal.far);
    else {
      whole = false;
      rig.pace = 9;
      const f = framed();
      const r = f && Math.max(f.r, f.h / 2);
      goal.far = r ? clamp(far, r * 0.35, r * 14) : clamp(far, NEAR, FARTHEST);
    }
    wake();
  };
  /** Whoever moves the picture moves it as it is drawn, also where a roof has lifted the eye. */
  const own = () => !eyes.now && !between && !framed() && rig.own();
  /** Moves the view by so many pixels along the screen axes, from where the hand began. `by` is how far it has turned it since. */
  const pan = (dx: number, dy: number, from: THREE.Vector3, by = 0) => {
    const unit = (2 * TAN * cam.far) / H;
    const f = framed();
    if (f) {
      // It hangs in the dark, so it moves with the hand in every direction.
      const [right, up] = [new THREE.Vector3(), new THREE.Vector3()];
      camera.matrixWorld.extractBasis(right, up, new THREE.Vector3());
      whole = false;
      turned = true; // nor does it turn under the hand
      goal.at
        .copy(from)
        .addScaledVector(right, -dx * unit)
        .addScaledVector(up, dy * unit);
      goal.at
        .sub(f.at)
        .clampLength(0, f.r * 1.5 + f.h)
        .add(f.at);
      return;
    }
    whole = false;
    goal.at.copy(across(from, goal, dx * unit, dy * unit, by));
  };
  const ray = new THREE.Raycaster();
  const cast = (q: P) =>
    ray.setFromCamera(
      new THREE.Vector2((q[0] / W) * 2 - 1, 1 - (q[1] / H) * 2),
      camera,
    );
  /** Where the look through a point of the screen goes. */
  const gaze = (q: P): [P3, P3] => {
    cast(q);
    const { origin: o, direction: d } = ray.ray;
    return [
      [o.x, o.y, o.z],
      [d.x, d.y, d.z],
    ];
  };
  /** The place whose round a look goes through first, and how far off. */
  const spotIn = (o: P3, d: P3) => {
    let best: { id: string; at: number } | null = null;
    for (const s of SPOTS) {
      const sunk = s.id === "dangle";
      const r = s.room ? s.room * 0.85 : 5;
      const [ox, oz] = [o[0] - s.x, o[2] - s.z];
      const [a, b, c] = [
        d[0] * d[0] + d[2] * d[2],
        2 * (ox * d[0] + oz * d[2]),
        ox * ox + oz * oz - r * r,
      ];
      const det = b * b - 4 * a * c;
      if (det < 0) continue;
      const root = Math.sqrt(det);
      for (const near of [(-b - root) / (2 * a), (-b + root) / (2 * a)]) {
        const y = o[1] + d[1] * near;
        const low = s.y - (sunk ? 24 : 4);
        if (near > 0 && y > low && y < s.y + s.tall + models.of(s.id).by) {
          if (!best || near < best.at) best = { id: s.id, at: near };
          break;
        }
      }
    }
    return best;
  };
  /** The very point that was pressed. In the city it is worked out: to ask every triangle would take a moment. */
  const struck = (q: P): THREE.Vector3 | null => {
    const [o, d] = gaze(q);
    if (apart()) {
      if (!solo) return null;
      const one = solo;
      const met = ray.intersectObjects(one.solid(), true).find((x) => {
        for (let p: THREE.Object3D | null = x.object; p; p = p.parent)
          if (!p.visible) return false;
        return one.shows(x);
      });
      return met?.point ?? null;
    }
    const spot = spotIn(o, d);
    const b = pick(o, d, spot?.at ?? Infinity);
    const at = Math.min(
      spot?.at ?? Infinity,
      b ? meets(b, o, d) : Infinity,
      ends(o, d, 900),
    );
    // Out in the dark there is nothing to go to.
    if (at >= 900) return null;
    return v3(o).addScaledVector(v3(d), at);
  };
  /** What stands there: a name, a person, or the nearest place whose round the look goes through. */
  const hit = (q: P, slack: number): Marked | null => {
    for (const {
      t: who,
      box: [x, y, wide, high],
    } of tagged)
      if (
        q[0] > x - slack &&
        q[0] < x + wide + slack &&
        q[1] > y - slack / 2 &&
        q[1] < y + high + slack / 2
      )
        return who;
    const person = heads
      .map((h) => ({ h, d: Math.hypot(h.p[0] - q[0], h.p[1] + 12 - q[1]) }))
      .filter(
        (x) =>
          x.d <
          Math.min(apart() ? 24 : 1e3, Math.max(10, (900 / x.h.d) * 1.1)) +
            slack,
      )
      .sort((a, b) => a.d - b.d)[0];
    if (person && person.h.d < 170) return person.h.t;
    if (apart()) return null;
    const eye = camera.position.toArray() as P3;
    const passer = passers
      .map((x) => {
        const { p, d } = project(x.at[0], x.at[1] + x.high * 0.5, x.at[2]);
        return { x, d: Math.hypot(p[0] - q[0], p[1] - q[1]), far: d };
      })
      .filter((x) => x.d < Math.max(7, (700 * x.x.high) / x.far) + slack / 2)
      .sort((a, b) => a.d - b.d)
      .find(({ x }) => clearOf(eye, [x.at[0], x.at[1] + x.high, x.at[2]]));
    if (passer) return { kind: "walker", id: passer.x.id };
    const [o, d] = gaze(q);
    const best = spotIn(o, d);
    const found = pick(o, d, best?.at ?? Infinity);
    if (found) return { kind: "building", id: found.id };
    return best && { kind: "place", id: best.id };
  };
  const down = (e: PointerEvent) => {
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (e.button === 1) e.preventDefault(); // or the browser scrolls by itself
    if (pointers.size === 1)
      drag = {
        x: e.clientX,
        y: e.clientY,
        at: goal.at.clone(),
        yaw: goal.yaw,
        pitch: goal.pitch,
        pan: spaced || e.button === 1 || e.button === 2,
        tilt: e.shiftKey,
        moved: false,
        own: false,
        way: false,
        gaze: { ...eyes.to },
      };
    else {
      const [a, b] = [...pointers.values()];
      drag = null;
      own();
      pinch = {
        d: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])),
        far: goal.far,
        fov: eyes.to.fov,
        x: (a[0] + b[0]) / 2,
        y: (a[1] + b[1]) / 2,
        at: goal.at.clone(),
      };
    }
    wake();
  };
  const move = (e: PointerEvent) => {
    within = true;
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType === "touch") return;
      const q = local(e);
      hover = eyes.now
        ? null
        : over && onWay(q)
          ? { kind: over.kind, id: over.id }
          : hit(q, 0);
      offer(apart() || want || spaced ? null : hover);
      if (apart() && hover?.kind !== "floor" && hover?.kind !== "person")
        hover = null;
      canvas.style.cursor = spaced ? "move" : hover ? "pointer" : "grab";
      wake();
      return;
    }
    const was = pointers.get(e.pointerId)!;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pointers.size > 1) {
      const [a, b] = [...pointers.values()];
      const by = pinch.d / Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
      if (eyes.now) {
        eyes.widen(pinch.fov * by);
        wake();
        return;
      }
      setFar(pinch.far * by);
      rig.pace = HELD;
      pan((a[0] + b[0]) / 2 - pinch.x, (a[1] + b[1]) / 2 - pinch.y, pinch.at);
      return;
    }
    if (!drag) return;
    let [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    const begun = drag.moved;
    if (Math.abs(dx) + Math.abs(dy) > (e.pointerType === "touch" ? 9 : 4))
      drag.moved = true;
    if (!drag.moved) return;
    rig.pace = HELD;
    // A hand that turns the city only trembles up and down: the roofs lift the view on its way, and let it down again.
    if (
      !drag.own &&
      (drag.pan || (!drag.tilt && Math.abs(dy) > Math.abs(dx)))
    ) {
      drag.own = true;
      if (own()) {
        // The drag goes on from there.
        if (begun) {
          [drag.x, drag.y] = was;
          [dx, dy] = [e.clientX - was[0], e.clientY - was[1]];
        }
        drag.at = goal.at.clone();
        [drag.yaw, drag.pitch] = [goal.yaw, goal.pitch];
      }
    }
    if (eyes.now) {
      // One turns one's head: the city goes with the hand.
      const k = eyes.fov / H / 57.3;
      eyes.look(drag.gaze.yaw + dx * k, drag.gaze.pitch + dy * k);
    } else if (drag.pan) pan(dx, dy, drag.at);
    else {
      turned = true;
      goal.yaw = drag.yaw - dx * 0.0055;
      if (drag.tilt) lean(drag.pitch + dy * 0.004);
      // (a drag straight to the side only turns; back at the height where it began, it is there again)
      else if (dy || !goal.at.equals(drag.at))
        pan(0, dy, drag.at, goal.yaw - drag.yaw);
    }
    wake();
  };
  /** From now on the wheel zooms in on this point. */
  const aimAt = (p: THREE.Vector3) => {
    press = { at: p.clone(), left: 1.2 };
    whole = false;
    rig.pace = 5;
    goal.at.copy(p);
  };
  const choose = (at: P, slack: number) => {
    wake();
    if (apart()) {
      const one = single();
      // While one picture still gives way to the other, a second press of a double click means nothing.
      if (!one || mix < 1) return;
      const who = one.inside && hit(at, slack);
      if (who?.kind === "floor") return floor(Number(who.id));
      const f = who && one.inside!.folk.find((x) => x.id === who.id);
      // In the house cut open a press goes to that floor, on a floor to what was pressed.
      const all = inner && one.inside && one.floor === "all";
      if (f && all && one.inside!.storeys.length > 1) return floor(f.floor);
      const p = f ? one.stands(f, 1) : struck(at);
      if (p && all && one.inside!.storeys.length > 1)
        return floor(one.floorAt(p));
      if (p) aimAt(p);
      return;
    }
    if (eyes.now) {
      const p = struck(at);
      if (p) {
        press = { at: p.clone(), left: 1.2 };
        eyes.aim(p);
      }
      return;
    }
    const found = hit(at, slack);
    if (found && (found.kind === "floor" || found.kind === "walker")) {
      const who = passers.find((x) => x.id === found.id);
      if (who && !want) aimAt(v3(who.at));
      return;
    }
    // On the flight to a building another can be pressed, but the street or the same one changes nothing.
    if (want && (!found || found.id === want)) return;
    picked = found;
    if (!found) {
      const p = struck(at);
      if (p) aimAt(p);
      return;
    }
    if (found.kind === "building" || found.kind === "place") alone(found.id);
    else focus(found);
    opts.onSelect(found);
  };
  const up = (e: PointerEvent) => {
    const was = pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    const pressed = was && drag && !drag.moved && e.type === "pointerup";
    if (pressed && drag!.way && over) goIn();
    else if (pressed && e.button !== 2)
      choose(local(e), e.pointerType === "touch" ? 8 : 0);
    drag = null;
    wake();
  };
  const leave = (e: PointerEvent) => {
    // On to the button that belongs to the building: that isn't leaving it.
    if (see.contains(e.relatedTarget as Node | null)) return;
    offer(null);
    hover = null;
    within = false;
    wake();
  };
  const menu = (e: Event) => e.preventDefault();
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    const lines = e.deltaMode ? 30 : 1; // some browsers count lines, not pixels
    setFar(goal.far * Math.exp(e.deltaY * lines * (e.ctrlKey ? 0.01 : 0.0014)));
  };
  const MOVES: Record<string, P> = {
    ArrowUp: [0, 70],
    ArrowDown: [0, -70],
    ArrowLeft: [70, 0],
    ArrowRight: [-70, 0],
  };
  /** On the way along the lava. The arrows still turn the head. */
  const RIDES: Record<string, "next" | "back" | "turn" | undefined> = {
    ...{ n: "next", b: "back", Enter: "turn", p: "turn" },
  };
  const ride = (what: "pause" | "go" | "next" | "back" | "turn") => {
    const r = eyes.now === "lava" ? eyes.lava : null;
    if (!r) return;
    if (what === "next" || what === "back") r.skip(what === "next" ? 1 : -1);
    else r.paused = what === "turn" ? !r.paused : what === "pause";
    if (calm.matches) r.jump();
    told();
    wake();
  };
  const turn = (a: number) => {
    if (eyes.now) eyes.look(eyes.to.yaw - a, eyes.to.pitch);
    else {
      turned = true;
      goal.yaw += a;
      rig.pace = 6;
    }
    wake();
  };
  const lean = (pitch: number) => {
    // (over a roof it may look down more steeply already)
    const most = single() ? 1.5 : Math.max(1.35, goal.pitch);
    goal.pitch = clamp(pitch, single() ? -0.25 : -0.3, most);
  };
  const tiltBy = (by: number) => {
    if (eyes.now) eyes.look(eyes.to.yaw, eyes.to.pitch + by);
    else {
      turned = true;
      lean(goal.pitch + by);
      rig.pace = 6;
    }
    wake();
  };
  /** Space is for moving the picture while the pointer is over it, unless a key press would type or press something. */
  const mine = (e: KeyboardEvent) => {
    const on = e.target as Element | null;
    if (!within) return false;
    if (on?.closest?.("input,textarea,select,[contenteditable]")) return false;
    // A button that was pressed with the mouse still has the focus, but isn't what is meant.
    return !on
      ?.closest?.("button,a,summary,[role=slider]")
      ?.matches(":focus-visible");
  };
  const bar = (e: KeyboardEvent) => {
    // A Mac never tells that a key was let go while Command was down, so Command itself has to do.
    if (e.type === "keyup" && e.key === "Meta") hold(false);
    if (e.key !== " ") return;
    // Letting go always counts, whatever else is held by then.
    const other = e.metaKey || e.ctrlKey || e.altKey;
    if (e.type === "keydown" ? other || !mine(e) : !spaced) return;
    e.preventDefault();
    hold(e.type === "keydown");
  };
  const hold = (on: boolean) => {
    if (on === spaced) return;
    spaced = on;
    if (on) offer(null);
    canvas.style.cursor = on ? "move" : "grab";
    // Also in the middle of a drag: it goes on from here.
    const p = drag && [...pointers.values()][0];
    if (drag && p)
      Object.assign(drag, {
        ...{ x: p[0], y: p[1], at: goal.at.clone(), pan: on, own: false },
        ...{ yaw: goal.yaw, pitch: goal.pitch, gaze: { ...eyes.to } },
      });
  };
  const blur = () => hold(false);
  const key = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (MOVES[e.key]) {
      const [x, y] = MOVES[e.key];
      if (e.shiftKey) {
        if (x) turn(x > 0 ? -0.25 : 0.25);
        else tiltBy(y > 0 ? 0.15 : -0.15);
      } else if (eyes.now)
        eyes.look(eyes.to.yaw + x / 400, eyes.to.pitch + y / 400);
      else {
        own();
        pan(x, y, goal.at);
        rig.pace = 7;
      }
    } else if (eyes.now === "lava" && RIDES[e.key]) ride(RIDES[e.key]!);
    else if ((e.key === "PageUp" || e.key === "PageDown") && single()?.inside)
      climb(e.key === "PageUp" ? 1 : -1);
    else if (e.key === "q" || e.key === "e") turn(e.key === "q" ? -0.25 : 0.25);
    else if (e.key === "+" || e.key === "=") setFar(goal.far / 1.25);
    else if (e.key === "-") setFar(goal.far * 1.25);
    else if (e.key === "Escape" && (eyes.now || single())) {
      if (single()) toCity();
      else free();
    } else if (e.key === "Enter" && eyes.now !== "lava") {
      // Match a click on a centered building before allowing nearby labels or
      // walkers to catch the key.
      const center = middle();
      const target = !eyes.now && !apart() ? hit(center, 0) : null;
      if (target?.kind === "building" || target?.kind === "place")
        choose(center, 0);
      else choose(center, 24);
    } else return;
    e.preventDefault();
    wake();
  };
  const shown = () => {
    last = 0;
    wake();
  };
  /** Less motion was asked for while something moved: it is at its end at once. */
  const calmer = () => {
    settle(calm.matches);
    shown();
  };
  const back = () => {
    away.back();
    lit = false;
    shadows.city = true;
    shadows.solo = "";
    solo?.mirror(pmrem); // the card has forgotten what it drew itself
    shown();
  };
  const listen: [string, (e: never) => void, AddEventListenerOptions?][] = [
    ["pointerdown", down],
    ["pointermove", move],
    ["pointerup", up],
    ["pointercancel", up],
    ["pointerleave", leave],
    ["contextmenu", menu],
    ["wheel", wheel, { passive: false }],
    ["keydown", key],
    ["webglcontextlost", away.lost],
    ["webglcontextrestored", back],
  ];
  for (const [n, f, o] of listen)
    if (!opts.desk || n.startsWith("webgl"))
      canvas.addEventListener(n, f as EventListener, o);
  doc.addEventListener("visibilitychange", shown);
  if (!opts.desk) {
    win.addEventListener("keydown", bar);
    win.addEventListener("keyup", bar);
    win.addEventListener("blur", blur);
  }
  calm.addEventListener("change", calmer);
  const sizes = new ResizeObserver(() => size());
  sizes.observe(canvas);
  const views = new IntersectionObserver((e) => {
    seen = e[e.length - 1].isIntersecting;
    shown();
  });
  views.observe(canvas);
  settle(true);
  tick(0);
  size();

  const goTo = (at: THREE.Vector3, far: number, yaw: number, pitch: number) => {
    whole = false;
    rig.pace = FLIGHT;
    // Never the long way round.
    const by = nearly((want ? yaw : clearSide(at, far, yaw, pitch)) - goal.yaw);
    goal.at.copy(at);
    goal.far = far;
    goal.yaw += by;
    goal.pitch = pitch;
    rig.hop();
  };
  /** A narrow window needs more room round a place. */
  const roomy = (most = 2.1) => {
    const u = use();
    return Math.max(1, Math.min(most, (0.95 * H) / u.h, (0.8 * H) / u.w));
  };
  /** The city, seen from near a building or a place. */
  const near = (id: string, off = 1) => {
    const [b, s] = [BUILDING[id], SPOT[id]];
    if (b) {
      const { aim, side, down, far } = viewOf(b, off, off > 1 ? OVER : 0);
      goTo(v3(aim), far * roomy() * 1.1, b.face + side, down);
    } else if (s) {
      const [far, , , up = 0] = s.view;
      const at = v3(on(s, 0, s.tall * 0.4 + up, s.room * 0.25));
      const { side, pitch } = bestView(s, at, far * roomy(2.8));
      goTo(at, far * roomy(2.8), s.face + side, pitch);
    }
  };
  const lone = () =>
    (solo ??= new Alone(...([pmrem, w, models, boards.mesh, small] as const)));
  /** A building or a place by itself: the camera goes there, and on the way the city fades. */
  const alone = (id: string): boolean => {
    if (!lone().has(id)) return false;
    free();
    stop();
    want = id;
    since = fronted = 0;
    inner = turned = false;
    filled = press = null;
    if (!mix) lone().show(id);
    if (single()) lone().floor = "all";
    const { at } = lone().frame(id);
    // From where the city shows it best, so that no other house is in the way.
    const [b, s] = [BUILDING[id], SPOT[id]];
    if (b) {
      const { side, down } = viewOf(b, 1.1, OVER);
      goTo(at, 1, b.face + side, down);
    } else goTo(at, 1, s.face + (s.view[2] ?? -0.3), OVER);
    whole = true;
    goal.far = fit();
    opts.onAlone?.(id);
    floors();
    wake();
    return true;
  };
  const prepare = (data: DeepInside) => {
    if (data.id === want) filled = data;
    wake();
  };
  const inside = (data: DeepInside | null) => {
    if (!want || (data && data.id !== want)) return;
    const again = inner === !!data; // the same rooms an hour later
    if (data) prepare(data);
    inner = !!data;
    if (!again) {
      press = null;
      rig.pace = FLIGHT;
      goal.pitch = data ? tilt() : 0.3;
      whole = true;
      turned = false;
      fronted = Math.min(fronted, 1);
    }
    wake();
  };
  /** The whole house is looked at from the side, one floor from above. */
  const tilt = () => {
    const one = single();
    const tall = one?.inside?.storeys.length ?? BUILDING[want!]?.floors ?? 2;
    return one?.floor !== "all" || tall === 1 ? 0.62 : 0.2;
  };
  const floor = (to: Floor) => {
    const one = single();
    if (!one?.inside || to === one.floor) return;
    if (to !== "all" && !one.inside.storeys[to]) return;
    one.floor = to;
    press = null;
    rig.pace = FLIGHT;
    goal.pitch = tilt();
    whole = true;
    floors();
    wake();
  };
  /** A floor up or down. Under the lowest and over the highest is the whole house. */
  const climb = (by: number) => {
    const one = single();
    const many = one?.inside?.storeys.length ?? 0;
    if (!one || many < 2 || !inner) return;
    const to = one.floor === "all" ? (by > 0 ? 0 : many - 1) : one.floor + by;
    floor(to < 0 || to >= many ? "all" : to);
  };
  const toCity = () => {
    if (!want) return;
    near(want, W < 760 ? 1.2 : 1.8); // with the streets round it, so that one sees where one was
    since = 0;
    want = filled = press = null;
    inner = false;
    opts.onAlone?.(null);
    floors();
    wake();
  };
  const focus = (x: DeepTarget | "city") => {
    free();
    // Another building from the list, while one is shown by itself, takes its place.
    if (want && x !== "city" && (x.kind === "building" || x.kind === "place")) {
      if (x.id !== want) alone(x.id);
      return;
    }
    toCity();
    if (x === "city") {
      goTo(
        new THREE.Vector3(HOME.x, HOME.y, HOME.z),
        fit(),
        HOME.yaw,
        HOME.pitch,
      );
      whole = true;
    } else {
      const f =
        x.kind === "place" || x.kind === "building" ? null : folk.get(x.id);
      if (!f) near(x.id);
      else
        goTo(
          f.at.clone().setY(f.at.y + 2.4),
          24 * roomy(),
          f.spot.face - 0.25,
          0.34,
        );
    }
    wake();
  };
  /** Rooms that somebody had added or taken away since. */
  const grow = () => {
    if (models.set(state.made?.rooms ?? {}).length) shadows.city = true;
  };
  grow();
  // The card learns to draw a building by itself while nobody waits for it, so the first one opens at once.
  const soon = win.setTimeout(() => {
    if (dead) return;
    const one = lone();
    const some = one.samples();
    one.scene.add(some);
    renderer.setRenderTarget(target);
    void renderer
      .compileAsync(one.scene, camera)
      .catch(() => {})
      .then(() => {
        some.removeFromParent();
        some.children.forEach((o, i, all) => {
          if (i < all.length - 1) (o as THREE.Mesh).geometry.dispose();
        });
      });
    renderer.setRenderTarget(null);
  }, 1200);
  // ------------------------------------------------------------ under the one interface of all cities (src/city)
  /**
   * Where the hand took hold, how far it has gone since, and by how much it has turned the view. The way of a drag is worked
   * out from there each time (`across`), so there and back again is the same picture, also past the roofs and the edge.
   */
  let hand = { at: goal.at.clone(), x: 0, y: 0, by: 0, own: false };
  const grasp = (own_ = false) => {
    hand = { at: goal.at.clone(), x: 0, y: 0, by: 0, own: own_ };
  };
  const way_ = new Way();
  /** The hand moves the picture itself: from now on the view counts as it is drawn, also where a roof has lifted the eye. */
  const takes = () => {
    if (hand.own) return;
    if (own()) grasp(true);
    else hand.own = true;
  };
  /** when it was asked last what the pointer is on */
  let rests = -1e9;
  /** Each of them as a sentence. */
  const told_ = (words: (string | false)[]) =>
    words
      .filter((x): x is string => !!x)
      .map((x) => x.replace(/[.\s]*$/, "."))
      .join(" ");
  /** The house that stands open, once its inside is there. */
  const opened = (): Alone | null => {
    const one = apart() ? single() : null;
    return one?.inside && inner && wipe >= 0.6 ? one : null;
  };
  /** What a press on somebody tells: in the open house, and in the street. */
  const guest = (f: DeepTied) => {
    const [tie] = TIE[f.tie];
    const words = told_([
      `${f.name}, ${PEOPLE[f.folk]}`,
      f.what,
      !f.what.toLowerCase().startsWith(tie) &&
        tie[0].toUpperCase() + tie.slice(1),
      !f.here && !/ now\.?$/.test(f.what) && "Out now",
    ]);
    const id = state.people.some((p) => p.id === f.id) ? f.id : undefined;
    return { words, id };
  };
  const citizen = (id: string) => {
    const p = state.people.find((x) => x.id === id);
    const x = p ?? state.visitors.find((x) => x.id === id);
    if (!x) return null;
    const words = [`${x.name}, ${PEOPLE[x.folk]}`, p?.job ?? "Visiting"];
    return { words: told_(words), id };
  };
  const above = (x: number, y: number, z: number): Point | null => {
    const { p, d } = project(x, y, z);
    return d === Infinity ? null : [p[0], p[1] - 4];
  };
  /** Whether no other building stands before the top of this one. */
  const plain = (b: (typeof BUILDINGS)[number]) => {
    const high = b.house ? b.house.high : b.tall * 0.8;
    const top = onBuilding(b, 0, high + models.of(b.id).by, 0);
    return seenFrom(b, camera.position.toArray() as P3, top);
  };
  const close = () =>
    apart() || want || eyes.now
      ? []
      : closest(
          BUILDINGS,
          "building",
          (b) => camera.position.distanceTo(tmp.set(b.x, b.y, b.z)),
          (b) => !offScreen(topAt(b.id)) && plain(b),
        ).map((b) => b.id);
  /** Whether no building or hill stands before the top of a place. */
  const topSeen = (s: (typeof SPOTS)[number]) =>
    clearOf(camera.position.toArray() as P3, [s.x, s.y + s.tall, s.z]);
  /** How far off the first thing in the open house is that is drawn where a point of it is (`Sight`). */
  const metAt = ([x, y, z]: readonly number[]) => {
    const { p, d } = project(x, y, z);
    if (d === Infinity || offScreen(p)) return undefined;
    const met = struck(p);
    return met && camera.position.distanceTo(met);
  };
  const sight = new Sight();
  /** the building the pointer rests on: its name stays over it, also where another hides its top */
  let pointed = "";
  const points = (hit: Hit): Hit => {
    pointed = hit?.kind === "building" ? hit.id : "";
    return hit;
  };
  /** What a press or the pointer finds at a point; `met` looks for a wall or the ground too, which takes longer. */
  const found = (q: P, slack: number, met: boolean): Hit => {
    const ground = () =>
      !met || struck(q) ? ({ kind: "ground" } as const) : null;
    if (apart()) {
      const one = single();
      if (!one || mix < 1) return null; // one picture still gives way to the other
      // From outside it is a building like any other: one goes in.
      if (!inner && struck(q)) return { kind: "building", id: want! };
      const all =
        inner && one.floor === "all" && (one.inside?.storeys.length ?? 0) > 1;
      const t = one.inside ? hit(q, slack) : null;
      if (t?.kind === "floor") return { kind: "floor", floor: Number(t.id) };
      const f = t && one.inside!.folk.find((x) => x.id === t.id);
      if (f && all) return { kind: "floor", floor: f.floor };
      if (f) return { kind: "person", ...guest(f) };
      if (!met || !all) return ground();
      const p = struck(q);
      return p && { kind: "floor", floor: one.floorAt(p) };
    }
    if (want) return null;
    // Enter means the building in the middle, before a name or somebody beside it.
    const mid = slack === NEAR_MIDDLE ? hit(q, 0) : null;
    const t = mid && MET.has(mid.kind) ? mid : hit(q, slack);
    if (!t || t.kind === "floor") return ground();
    if (t.kind === "building" || t.kind === "place")
      return { kind: "building", id: t.id };
    if (t.kind === "walker") {
      const who = passers.find((x) => x.id === t.id);
      if (!who) return ground();
      const words = who.folk ? [PEOPLE[who.folk], who.say()] : [who.say()];
      return { kind: "person", words: told_(words) };
    }
    const is = citizen(t.id);
    return is ? { kind: "person", ...is } : ground();
  };
  /** Where the top of the one that stands alone is in the picture. */
  const crown = (one: Alone): P => {
    const { at, h } = one.frame(one.id!);
    return project(at.x, at.y + h * 0.54, at.z).p;
  };
  /** How fast the view goes after what was asked for. A hand takes hold of what one sees, also in the middle of a flight, which
   * ends there. */
  const softly = (pace: number) => {
    if (pace !== PACE.hand) return pace;
    const { far, at } = { ...goal, at: goal.at.clone() };
    if (rig.pace < pace && !eyes.now && rig.hold()) {
      // (a view that only turns still fits the window)
      if (Math.abs(goal.far - far) + goal.at.distanceTo(at) > far * 0.005)
        whole = false;
      grasp();
    }
    return SPRING;
  };
  const desk: DeepDesk = {
    grip() {
      way_.anew();
      grasp();
    },
    turn(yaw, pitch, pace) {
      const held_ = pace === PACE.hand;
      if (eyes.now) {
        // The city goes with the hand; a button or a key turns one's head by as much as it says.
        const k = eyes.fov / H / 57.3;
        eyes.look(
          eyes.to.yaw - yaw * (held_ ? k / TURN : 1),
          eyes.to.pitch + pitch * (held_ ? k / TILT : 1),
        );
      } else {
        turned = true;
        rig.pace = softly(pace);
        goal.yaw += yaw;
        if (pitch) lean(goal.pitch + pitch);
        if (held_) {
          hand.by += yaw;
          // It has gone up or down as well: from where it began, round with the view.
          if (!pitch && (hand.y || !goal.at.equals(hand.at)))
            pan(hand.x, hand.y, hand.at, hand.by);
        }
      }
      wake();
    },
    move(dx, dy, pace) {
      if (eyes.now) {
        const k = eyes.fov / H / 57.3;
        eyes.look(eyes.to.yaw + dx * k, eyes.to.pitch + dy * k);
      } else if (pace === PACE.hand) {
        rig.pace = softly(pace);
        // A hand that turns the city only trembles up and down: the roofs lift the view on its way, and let it down again.
        if (dx || Math.abs(hand.y + dy) > Math.abs(hand.by) / TURN) takes();
        // Up or down after it went to the side, it goes on from what one sees: else it did nothing for as long as it is lower than
        // the roof that lifted the view on that way.
        if (way_.upright(dx, dy) && hand.x && !hand.by) grasp(true);
        hand.x += dx;
        hand.y += dy;
        pan(hand.x, hand.y, hand.at, hand.by);
      } else {
        own();
        pan(dx, dy, goal.at);
        rig.pace = softly(pace);
      }
      wake();
    },
    zoom(by, pace) {
      const soon = softly(pace);
      if (pace === PACE.hand && !eyes.now) takes();
      setFar(goal.far * by);
      rig.pace = soon;
    },
    at: (x, y, slack) => found([x, y], slack, true),
    over(x, y) {
      rests = performance.now();
      wake();
      return points(found([x, y], 0, false));
    },
    aim(x, y) {
      const p = eyes.now ? null : struck([x, y]);
      if (!p) return false;
      aimAt(p);
      wake();
      return true;
    },
    middle,
    point: (x, y) => (eyes.now ? null : struck([x, y]))?.toArray() ?? null,
    where: ([x, y, z]) => project(x, y, z).p,
    eye() {
      const to = left.way < 1 || eyes.now ? looks() : cam.at;
      // (a quake shakes the picture; the view is the same one)
      const at = camera.position.clone();
      if (!calm.matches && mix < 1) at.addScaledVector(moods.shake, mix - 1);
      return [...at.toArray(), ...to.toArray()];
    },
    top(id, still) {
      const alone = !inner && mix === 1 && id === want ? single() : null;
      if (!alone && (want || mix)) return null;
      if (eyes.now || !(BUILDING[id] ?? SPOT[id])) return null;
      const b_ = BUILDING[id];
      if (!alone && !still && id !== pointed)
        if (!(b_ ? plain(b_) : topSeen(SPOT[id]))) return null;
      const [x, y] = alone ? crown(alone) : topAt(id);
      const [r, b] = [W - inset.right, H - inset.bottom];
      if (
        x < inset.left - 60 ||
        x > r + 60 ||
        y < inset.top - 200 ||
        y > b + 40
      )
        return null;
      // Of what is big on the screen the top may be over its edge: its name stays in the picture.
      return [
        clamp(x, inset.left + 90, r - 90),
        clamp(y - 6, inset.top + 76, b - 6),
      ];
    },
    people() {
      const eye = camera.position;
      const one = opened();
      if (one) {
        const { folk, storeys } = one.inside!;
        const on = storeys.length > 1 ? one.floor : "all";
        const far = (f: (typeof folk)[number]) =>
          (f.tie === "owns" || f.tie === "keeps" ? 0 : 1e4) +
          eye.distanceTo(one.stands(f));
        const there = folk
          .filter((f) => f.here && (on === "all" || f.floor === on))
          .map((f) => ({ f, d: far(f) }))
          .sort((a, b) => a.d - b.d);
        return sight
          .of(
            there,
            eye,
            ({ f }) => f.id,
            ({ f }) => one.stands(f, 1.5).toArray(),
            metAt,
          ) // prettier-ignore
          .map(({ f }): Somebody => {
            const over = () => {
              const { x, y, z } = one.stands(f, 1.85);
              return opened() === one ? above(x, y, z) : null;
            };
            return { key: f.id, name: f.name, ...guest(f), over };
          });
      }
      if (apart() || want || eyes.now) return [];
      // Agents always, but for a visitor over the whole city: that name would hang in the air over a dot.
      const far = (f: Figure) => eye.distanceTo(f.at);
      const here = [...folk.values()].filter(
        (f) => playing?.lines[playing.at]?.who !== f.id, // the bubble has that name
      );
      const agents = here.filter(
        (f) =>
          f.agent &&
          (far(f) < 130 || !state.visitors.some((x) => x.id === f.id)),
      );
      const near = closest(
        here.filter((f) => !f.agent),
        "person",
        far,
        ({ at }) => clearOf(eye.toArray() as P3, [at.x, at.y + 1.5, at.z]),
      );
      return [...agents, ...near].flatMap((f): Somebody[] => {
        const is = citizen(f.id);
        const over = () =>
          apart() ? null : above(f.at.x, f.at.y + 2.1, f.at.z);
        return is ? [{ key: f.id, name: f.name, ...is, over }] : [];
      });
    },
    near: close,
    edge(i) {
      const one = opened();
      if (!one?.inside!.storeys[i]) return null;
      const { x, y, z } = one.edge(i, camera);
      const { p, d } = project(x, y, z);
      return d === Infinity ? null : p;
    },
    tagged(id) {
      hover = id ? { kind: BUILDING[id] ? "building" : "place", id } : null;
      over = hover && { id: hover.id, kind: "place", at: [0, 0] };
      pointed = id ?? "";
      wake();
    },
  };
  return {
    desk,
    setState(s) {
      state = s;
      grow();
      figures();
      settle(calm.matches);
      if (calm.matches) walk();
      wake();
    },
    focus,
    select(x) {
      picked = x;
      wake();
    },
    play(at, lines) {
      const s = heldAt(at);
      if (!lines.length || !s) return false;
      free();
      toCity();
      playing = { place: at, lines, at: 0, left: held(lines[0]) };
      // Before a building it stands where one sees that building best.
      if (BUILDING[at]) near(at);
      else
        goTo(
          v3(on(s, s.stand[0], s.stand[1] + 3, s.stand[2])),
          26 * roomy(),
          s.face - 0.25,
          0.32,
        );
      wake();
      return true;
    },
    stop() {
      stop();
      wake();
    },
    setNames(on) {
      names = on;
      wake();
    },
    setInset(i) {
      inset = i;
      wake();
    },
    setHour(h) {
      asked = h;
      wake();
    },
    ride,
    view(from, at) {
      if (from) stop();
      view(from);
      // Whoever wants nothing to move is shown one stop after the other, as still pictures.
      if (from === "lava" && calm.matches && eyes.lava) {
        eyes.lava.paused = true;
        eyes.lava.skip(0);
        eyes.lava.jump();
      }
      told();
      const s = at && SPOT[at];
      if (from && s) eyes.aim(new THREE.Vector3(s.x, s.y + s.tall / 2, s.z));
    },
    alone(id) {
      if (id) return alone(id);
      toCity();
      return true;
    },
    inside,
    prepare,
    floor,
    zoomBy: (f) => setFar(goal.far / f),
    turnBy: turn,
    tiltBy,
    seen() {
      const one = single();
      const it = one?.inside;
      const does = new Map(one?.life?.doing().map((x) => [x.id, x]) ?? []);
      return {
        what: !want ? "city" : inner && wipe > 0.5 ? "inside" : "outside",
        id: want ?? (picked && MET.has(picked.kind) ? picked.id : ""),
        floor: one?.floor ?? "all",
        floors: (it?.storeys ?? []).map((s, i) => {
          const many = new Map<string, number>();
          for (const { name } of s.things)
            many.set(name, (many.get(name) ?? 0) + 1);
          return {
            ...{ name: s.name, use: s.use, rooms: s.rooms.map((r) => r.use) },
            things: [...many].map(([x, n]) => (n > 1 ? `${n} x ${x}` : x)),
            people: it!.folk
              .filter((f) => f.floor === i)
              .map((f) => ({
                name: f.name,
                does: DOES[does.get(f.id)?.does ?? "stand"] ?? "busy",
                out: !f.here,
              })),
          };
        }),
        near: (opts.desk
          ? [
              ...SPOTS.filter((s) => !want && !offScreen(topOf(s).p)),
              ...close().map((id) => ({ id })),
            ]
          : tagged
              .filter((x) => x.t.kind === "building" || x.t.kind === "place")
              .map((x) => x.t)
        )
          .slice(0, 24)
          .map(({ id }) => BUILDING[id]?.name ?? state.names[id] ?? id),
        light: Math.round(hour * 10) / 10,
        from: eyes.now,
        changes: state.changes ?? 0,
      };
    },
    shot(wide) {
      if (!W) return "";
      paint(0, false); // what is on a canvas can only be read right after it was drawn
      const c = doc.createElement("canvas");
      const by = Math.min(1, wide / W);
      [c.width, c.height] = [Math.round(W * by), Math.round(H * by)];
      const to = c.getContext("2d")!;
      to.drawImage(canvas, 0, 0, c.width, c.height);
      to.drawImage(marks, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.82);
    },
    step(seconds) {
      for (let i = 0; i < seconds * 10; i++) tick(0.1);
      paint(0, true);
    },
    look(at, far, yaw, pitch, low = false) {
      free();
      toCity();
      between = low;
      whole = false;
      goal.at.copy(v3(at));
      Object.assign(goal, { far, yaw, pitch });
      paint(0, true);
    },
    inspect: () => {
      return {
        middle: middle(),
        places: SPOTS.map((s) => ({
          id: s.id,
          at: project(s.x, s.y + Math.min(s.tall, 14) * 0.5, s.z).p,
        })),
        people: heads.map((h) => ({
          id: h.t.id,
          place: folk.get(h.t.id)?.spot.id ?? "",
          at: [h.p[0], h.p[1] + 12] as P,
        })),
        named: tagged
          .filter((x) => x.t.kind === "building")
          .map(({ t: { id }, box: [x, y, wide, high] }) => ({
            id,
            at: [x + wide / 2, y + high / 2] as P,
          })),
        crowd: out_,
        street: {
          ready: streets.ready,
          walkers: passers.map((x) => [x.id, x.say(), ...x.at.map(String)]),
          traffic: (traffic?.now ?? []).map(({ v, at }) => [
            ...[v.id, saysOf(v, called_), ...at.toArray().map(String)],
          ]),
        },
        hour,
        far: cam.far,
        triangles: renderer.info.render.triangles,
        calls: renderer.info.render.calls,
        frames: [...frames],
        programs: renderer.info.programs?.length ?? 0,
        aim: goal.at.toArray(),
        eye: camera.position.toArray(),
        to: camera.getWorldDirection(new THREE.Vector3()).toArray(),
        fov: camera.fov,
        view: eyes.now,
        mood: state.mood,
        clear: room(camera.position.x, camera.position.y, camera.position.z),
        ride: riding(),
        hot: RUNS.filter((r) => world.flow.heat(r.id) > 0.5).length,
        standing: world.standing,
        alone: (() => {
          const one = single();
          if (!one) return null;
          const within = wipe > 0.5;
          const f = framed()!;
          const all = [-1, 1].flatMap((x) =>
            [-1, 1].flatMap((z) =>
              [-0.46, 0.54].map(
                (y) =>
                  project(
                    f.at.x + x * f.r * 0.7,
                    f.at.y + y * f.h,
                    f.at.z + z * f.r * 0.7,
                  ).p,
              ),
            ),
          );
          const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
          let triangles = 0;
          for (const part of one.things(within))
            part.traverse((o) => {
              const g = (o as THREE.Mesh).geometry;
              if (g) triangles += g.getAttribute("position").count / 3;
            });
          return {
            id: one.id!,
            box: [
              Math.min(...xs),
              Math.min(...ys),
              Math.max(...xs),
              Math.max(...ys),
            ] as [number, number, number, number],
            turn: cam.yaw,
            triangles,
            floors: one.inside?.storeys.length ?? 0,
            floor: one.floor,
            inside:
              (within &&
                one.inside?.folk.map((x) => {
                  const at = one.stands(x, 1);
                  return {
                    ...{ name: x.name, tie: x.tie, here: x.here },
                    floor: x.floor,
                    at: project(at.x, at.y, at.z).p,
                  };
                })) ||
              null,
          };
        })(),
        blend: { alone: mix, inside: wipe, moving: moves() },
        figures: {
          city: named.drawn(),
          street: near_.drawn(),
          inside: (inner && single()?.life?.drawn()) || null,
        },
        missing: solo?.missing() ?? [],
      };
    },
    destroy() {
      dead = true;
      away.back();
      win.cancelAnimationFrame(raf);
      for (const [n, f] of listen)
        canvas.removeEventListener(n, f as EventListener);
      doc.removeEventListener("visibilitychange", shown);
      win.removeEventListener("keydown", bar);
      win.removeEventListener("keyup", bar);
      win.removeEventListener("blur", blur);
      win.clearTimeout(soon);
      solo?.destroy();
      models.destroy();
      traffic?.destroy();
      far_.destroy();
      near_.destroy();
      named.destroy();
      sheet.destroy();
      calm.removeEventListener("change", calmer);
      sizes.disconnect();
      views.disconnect();
      box.remove();
      see.remove();
      marks.remove();
      world.destroy();
      for (const x of Object.values(mats)) x.dispose();
      boards.picture.dispose();
      pmrem.dispose();
      for (const p of composer.passes) p.dispose();
      composer.dispose();
      target.dispose();
      renderer.dispose();
      // Otherwise the browser keeps it until it cleans up, and allows only so many at a time.
      renderer.forceContextLoss();
    },
  };
}

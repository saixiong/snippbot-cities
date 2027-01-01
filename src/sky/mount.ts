/** High Skerry on a canvas: its light, its camera, the pointer and the keys. `destroy` ends all of it. */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { Clouds, clouds, dome, light, overcast, sunAt, type Puff } from "./air";
import { alive, Away } from "../alive";
import { PACE, SPRING, TILT, TURN } from "../controls";
import { floorsOf, type KnownFloor } from "../city/floors";
import { nearest as closest, Sight } from "../city/names";
import type { CityScene, Hit, Point, Somebody } from "../city/types";
import { across, clear, flight, placed, shareOf, type View } from "./clear";
import { Models } from "./grow";
import { Alone, piecesOf, type Floor, type Frame } from "./alone";
import {
  castle,
  houses,
  land,
  nobles,
  rock,
  streets,
  wall,
} from "./city";
import { COATS, Crew, type Shape } from "./figure";
import { doingOfOut, lookOfOut } from "./folk/body-crowd";
import { EarlyCrowd as Crowd } from "./folk/crowd-early";
import type { Day } from "./folk/errands";
import type { Out } from "./stroll";
import { compiled } from "../compiled";
import { skyDay } from "../sky";
import { sizeOf, streetPose } from "./folk/bodies";
import { lookOf } from "./folk/look";
import { STREET, type People } from "./folk/types";
import { Inside } from "./inside";
import { Kit } from "./kit";
import { Rig, Sheet, soft, Spring, toward } from "./move";
import {
  CASTLE,
  clamp,
  dice,
  ground,
  KEEP_TOP,
  on,
  SPOT,
  SPOTS,
  type Spot,
} from "./plan";
import {
  BUILDING,
  BUILDINGS,
  inSight,
  onBuilding,
  pick,
  seenFrom,
  viewOf,
  type P3,
} from "./register";
import { signs } from "./signs";
import { snowy, stuffs, weather } from "./stuff";
import { GLASS, Tempest } from "./tempest";
import { track, Train } from "./train";
import type { SkyInside, SkySeen, SkyState, SkyTied } from "./types";
import { labelOf, type SkyFolk } from "./page/folk";
import { nineteenAt } from "./folk/body-nineteen";
import { Views, type FirstPerson } from "./views";
import { around, waters, wonders } from "./wonders";

type P = [number, number];
export interface SkyTarget {
  kind: "place" | "person" | "agent" | "building";
  id: string;
}
export interface SkyInset {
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
export interface SkyHandle {
  setState(state: SkyState): void;
  focus(target: SkyTarget | "city"): void;
  select(target: SkyTarget | null): void;
  /** The lines of a talk, one after the other, over the heads of who said them. */
  /** whether it plays: not when there is nothing to say or no such place */
  play(place: string, lines: Said[]): boolean;
  stop(): void;
  setNames(on: boolean): void;
  setInset(inset: SkyInset): void;
  /** The light of another hour. Null is the city's own time. */
  setHour(hour: number | null): void;
  /** With one's own eyes: from the train, a balloon or the observatory, towards a place. Null ends it. */
  view(from: FirstPerson | null, at?: string): void;
  /** One building or place by itself, big on the screen. Null goes back to the city. */
  alone(id: string | null): boolean;
  /** Into it, with everybody who has a tie to it. Null goes out again. */
  inside(data: SkyInside | null): void;
  /** Who and what is in it, before anybody looks: its floors are then ready when they do. */
  prepare(data: SkyInside): void;
  /** One floor of the inside, or the whole house cut open. */
  floor(floor: Floor): void;
  zoomBy(factor: number): void;
  turnBy(angle: number): void;
  /** Looks from higher (more than nothing) or from lower. */
  tiltBy(angle: number): void;
  /** What is on the screen now, in words. */
  seen(): SkySeen;
  /** And as a picture: a JPEG, at most so many pixels wide. */
  shot(wide: number): string;
  /** The questions and the hand of the one interface of all cities (src/city), for a city mounted with `desk`. */
  desk: SkyDesk;
  /** For checks: runs ahead by hand. */
  step(seconds: number): void;
  /** For checks: a camera of one's own. */
  look(
    target: [number, number, number],
    far: number,
    turn: number,
    down: number,
  ): void;
  /** For checks: the same moment again, with the glass of the force field or without it. The field itself stays as it is. */
  glass(on: boolean): void;
  /** For checks. */
  inspect(): {
    places: { id: string; at: P }[];
    people: { id: string; place: string; at: P }[];
    /** the names shown over buildings now, and where on the screen each is */
    named: { id: string; at: P }[];
    /** the nineteen named citizens: where they stand, the way they face, what they do, and if they were drawn */
    nineteen?: {
      id: string;
      place: string;
      at: [number, number, number];
      /** the way they face, and the way out from their place to the street */
      face: number;
      out: number;
      act: string;
      drawn: boolean;
    }[];
    train: { x: number; y: number; z: number; street: number };
    /** how far the middle of the crown of cloud is from the castle, how far out and between which
     * heights its clouds are, and the foot and tip of the tallest tower */
    crown: {
      off: number;
      wide: number;
      low: number;
      high: number;
      tower: readonly [number, number];
    };
    /** how many of the crowd are out */
    crowd: number;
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
    /** how much higher the eye is than it has to be there (`clear.ts`) */
    over: number;
    /** the way it looks */
    to: P3;
    fov: number;
    view: FirstPerson | null;
    weather: ReturnType<Tempest["shows"]>;
    /** what is shown by itself: its frame on the screen, and who is drawn in it */
    alone: {
      id: string;
      box: [number, number, number, number];
      inside: { name: string; tie: string; here: boolean; at: P }[] | null;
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
      | (Pick<ReturnType<Crew["drawn"]>, "many" | "who" | "faces" | "joints"> &
          Partial<ReturnType<Crew["drawn"]>>)
      | null
    >;
    /** buildings and places without a model of their own: there should be none */
    missing: string[];
  };
  destroy(): void;
}
export type SkyDesk = Pick<
  CityScene,
  | ("turn" | "move" | "zoom" | "at" | "aim" | "middle" | "eye" | "top")
  | ("people" | "near" | "edge")
> &
  Required<Pick<CityScene, "grip" | "over" | "tagged" | "point" | "where">>;
export interface SkyOptions {
  /** The interface of all cities has the pointer, the keys and the words over what they rest on: none of it is bound here. */
  desk?: boolean;
  /** with every picture that was drawn */
  onPicture?(): void;
  /** a picture broke, or the card took it away for good: there will be none any more */
  onFail?(why: string): void;
  overlay: HTMLElement;
  /** The books of the streets for an hour: who is out, on what errand. Without it the page asks its own server. */
  day?(hour: number): Promise<unknown>;
  inset: SkyInset;
  onSelect(target: SkyTarget): void;
  /** "See Inside" was pressed over a building or a place */
  onSee?(target: SkyTarget): void;
  onPlayed(): void;
  /** which first-person view it is now, or none */
  onView?(from: FirstPerson | null): void;
  /** which building or place is shown by itself now, or none */
  onAlone?(id: string | null): void;
  /** the floors of what is shown by itself, from the ground up, and the one looked at */
  onFloors?(floors: SkyFloor[], now: Floor): void;
}
export type SkyFloor = KnownFloor;
/** Something with a name on the picture. Only the city's own things can be picked in the panel. */
type Marked = SkyTarget | { kind: "floor"; id: string };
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
  /** away from their own place of work, on an errand: the place they are at */
  away?: string | false;
  /** a free place on the floor by their place, once the streets are known, and how far they may step from it */
  free?: { at: [number, number, number]; room: number; face: number } | null;
  /** what the last picture showed of them, for checks: the way they face, what they do, and if they were drawn */
  seen?: { face: number; act: string; drawn: boolean };
}

const TIE: Record<SkyTied["tie"], [string, string]> = {
  owns: ["owns it", "#ffc34a"],
  keeps: ["keeps it", "#ffb05c"],
  works: ["works here", "#8fc7ff"],
  lives: ["lives here", "#a5e3b4"],
  visits: ["came by", "#5eead4"],
};
/** What somebody does, in words. */
const DOES: Record<string, string> = {
  ...{ stand: "standing", wait: "waiting", walk: "walking", talk: "talking" },
  ...{ type: "writing at a table", draw: "drawing at a table" },
  ...{ sofa: "sitting", watch: "sitting", mug: "having a drink" },
  ...{ reach: "working with their hands", press: "working at something" },
  ...{ point: "pointing at something", give: "handing something over" },
  ...{ phone: "reading a note", wave: "waving" },
};
const TEAL = "#5eead4";
const AMBER = "#ffc34a";
const FOV = 30;
const NEAR = 12;
const FAR = 620;
const CLOSE = 62; // from here on, buildings have their names over them
const HOME = { x: 0, y: 35, z: -12, yaw: -0.34, pitch: 0.3 };
/** Before the door of a building, for somebody who went there. */
const doors = new Map<string, Spot>();
const door = (id: string): Spot | undefined => {
  const b = BUILDING[id];
  if (!b) return;
  let s = doors.get(id);
  if (!s) {
    const [x, , z] = onBuilding(b, 0, 0, b.d / 2 + 1.1);
    const up =
      b.part === "castle" || b.part === "isles" ? 0 : ground(x, z) - b.y;
    s = {
      ...{ id, x: b.x, y: b.y, z: b.z, face: b.face, tall: b.tall, room: 0 },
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

export function mountSky(
  canvas: HTMLCanvasElement,
  first: SkyState,
  opts: SkyOptions,
): SkyHandle | null {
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
  // The city stands still, so its shadows are drawn again only when the light moves.
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;

  // ------------------------------------------------------------ the city, built once
  const w = weather();
  const mats = stuffs(w);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 2400);
  const sky = dome(w);
  const air = clouds(w);
  scene.add(sky.mesh, air.low.mesh, air.crown.mesh);
  const ground_ = land(small, w.night);
  snowy(ground_.mesh.material, w, "ground");
  scene.add(ground_.mesh);
  const k = new Kit();
  rock(k);
  houses(k);
  wall(k);
  nobles(k);
  castle(k);
  streets(k);
  track(k);
  const special = wonders(k, mats);
  const moving = [...special.moving, ...around(k, mats)];
  const { pieces } = k;
  // Life finds the ways on what is really drawn: the triangles, before they become meshes.
  const crowdOf = new Crowd(
    [...k.parts.values()].map((p) => Float32Array.from(p.pos)),
    { small },
  );
  const built = k.meshes(mats);
  const models = new Models(built, piecesOf(pieces), moving);
  scene.add(built, models.group);
  const boards = signs(small, w.night);
  scene.add(boards.mesh);
  for (const m of moving) scene.add(m.group);
  scene.add(waters(w));
  const train = new Train(mats, w, air.tex);
  scene.add(train.group, train.puffs.mesh);
  for (const g of [train.group, moving[moving.length - 1].group])
    g.traverse((o) => (o.castShadow = false));
  const steam = special.steam.flatMap((s, n) =>
    Array.from({ length: 5 }, (_, i) => ({
      ...s,
      age: i / 5 + dice(n + i) * 0.1,
      seed: n * 5 + i,
    })),
  );
  const vapour = new Clouds(
    w,
    steam.map(
      (s): Puff => ({
        x: 0,
        y: -999,
        z: 0,
        size: 1,
        alpha: 0,
        kind: s.seed % 4,
        spin: s.seed,
      }),
    ),
    air.tex,
    6,
  );
  scene.add(vapour.mesh);
  const tempest = new Tempest(w, mats, air.tex, small);
  tempest.set(first.weather, first.field);
  scene.add(tempest.group);
  const eyes = new Views(mats, train);
  scene.add(eyes.balloon, eyes.mirror);

  // The crowd is scenery. Near the eye they are people with arms, legs and faces; far off, where one is
  // a few points of light, a small figure does.
  const one = new Kit();
  // Two legs, a coat from the hips to the shoulders, a neck, a head and hair: a person, also at twenty pixels.
  for (const s2 of [-1, 1])
    one.lathe("plain", s2 * 0.065, 0, 0, [
      [0.05, 0],
      [0.055, 0.38],
      [0.07, 0.44],
    ], 5, "#4a4038");
  one.lathe(
    "plain",
    0,
    0,
    0,
    [
      [0.13, 0.36],
      [0.15, 0.42],
      [0.135, 0.55],
      [0.165, 0.68],
      [0.15, 0.73],
      [0.05, 0.76],
    ],
    7,
    "#ffffff",
  );
  one.ball("plain", 0, 0.86, 0, 0.11, "#ffe0c4", 6);
  one.ball("plain", 0, 0.89, -0.025, 0.115, "#5a4030", 6);
  const crowdGeo = (one.meshes(mats).children[0] as THREE.Mesh).geometry;
  // Far off everybody is this small figure, as tall and as wide as their people; near the eye a body.
  const crowd = new THREE.InstancedMesh(crowdGeo, mats.plain, small ? 900 : 2000);
  crowd.frustumCulled = false;
  crowd.count = 0;
  crowd.setColorAt(0, new THREE.Color(COATS[0]));
  scene.add(crowd);
  // Far off a fairy is a speck: its wings, beating, and its light at night tell what it is from over the roofs.
  const farWings = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: "#f4f8ff", transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
    small ? 500 : 1000,
  );
  farWings.frustumCulled = false;
  farWings.count = 0;
  scene.add(farWings);
  const WING = new THREE.Vector3();
  const TMPS = new THREE.Vector3();
  const FLAP = new THREE.Quaternion();
  const AXIS = new THREE.Vector3();
  /** Who is outdoors: the people the books send out this hour, each on an errand (life's `Crowd`). */
  let passers: readonly Out[] = [];
  let dayHour = -1;
  /** where the crowd was last told the eye looks */
  let nearAt: [number, number] = [1e9, 1e9];
  /** when to ask again after the server didn't answer: not every picture */
  let dayAgain = 0;
  const askDay = (h: number) => {
    dayHour = h;
    (opts.day ?? ((x: number) => skyDay(x)))(h)
      .then((d) => crowdOf.setDay(d as unknown as Day))
      .catch(() => {
        dayHour = -1;
        dayAgain = t + 20;
      });
  };
  const FIGURE: Record<People, THREE.Vector3> = {
    human: new THREE.Vector3(1.15, 1.15, 1.15),
    elf: new THREE.Vector3(1.0, 1.38, 1.0),
    fairy: new THREE.Vector3(0.52, 0.52, 0.52),
  };
  const tint = new THREE.Color();
  // The nearest have faces and every small thing; further on a lighter body without them.
  const near_ = new Crew(small ? 60 : 95, mats, { fine: false });
  /** how many of the street crew get a face and every small thing */
  const FACES = small ? 16 : 30;
  /** whose colour each far figure has now, so that it is only set again when somebody else takes it */
  const tinted: string[] = [];
  /** The nineteen are drawn by the same crew, after the street: one call for each kind of solid for everybody. */
  let namedMany = 0;
  /** Somebody of the street who was pressed: who they are and what they are about, over their head. */
  const who = doc.createElement("div");
  who.className = "tv-who";
  who.setAttribute("role", "status");
  Object.assign(who.style, {
    ...{ position: "absolute", pointerEvents: "none", display: "none", maxWidth: "260px" },
    ...{ background: "rgba(14,18,32,.86)", color: "#f4f1e8", font: "12px/1.35 system-ui, sans-serif" },
    ...{ padding: "6px 9px", borderRadius: "8px", transform: "translate(-50%, -100%)", whiteSpace: "normal" },
  });
  let told: { id: string; until: number; text: string } | null = null;
  scene.add(near_.group);

  const sun = new THREE.DirectionalLight("#fff", 3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
  Object.assign(sun.shadow.camera, {
    left: -135,
    right: 135,
    top: 135,
    bottom: -135,
    near: 20,
    far: 560,
  });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.12;
  const fill = new THREE.HemisphereLight("#fff", "#889", 1);
  scene.add(sun, sun.target, fill);
  scene.fog = new THREE.Fog("#fff", 330, 1500);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const only = new THREE.Scene();
  let env: THREE.WebGLRenderTarget | null = null;

  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    samples: small ? 2 : 4,
  });
  const composer = new EffectComposer(renderer, target);
  const sheet = new Sheet(renderer);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.55, 1);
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
  let lit = -99;
  let picked: SkyTarget | null = null;
  let hover: Marked | null = null;
  let [names, dead, seen] = [true, false, true];
  let solo: Alone | null = null; // made when the first building is looked at
  let want: string | null = null; // what is to be shown by itself
  let inner = false; // and whether its inside
  let filled: SkyInside | null = null; // who and what is in it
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
  let heads: { t: SkyTarget; p: P; d: number }[] = [];
  let tagged: { t: Marked; box: [number, number, number, number] }[] = [];
  const frames: number[] = [];

  const box = doc.createElement("div");
  box.className = "tv-bub";
  box.setAttribute("aria-hidden", "true");
  const parts = ["small", "span", "i"].map((x) =>
    box.appendChild(doc.createElement(x)),
  );
  const marks = doc.createElement("canvas");
  marks.className = "tv-marks";
  marks.setAttribute("aria-hidden", "true");
  // Over the building under the pointer: its name, and the way in.
  const see = doc.createElement("div");
  see.className = "tv-see";
  const called = see.appendChild(doc.createElement("b"));
  const enter = see.appendChild(doc.createElement("button"));
  enter.type = "button";
  enter.tabIndex = -1; // with the keys, Enter opens what is in the middle
  enter.textContent = "See Inside";
  opts.overlay.append(marks, box);
  if (!opts.desk) opts.overlay.append(see, who);
  const g = marks.getContext("2d")!;

  const figures = () => {
    const used: Record<string, number> = {};
    const next = new Map<string, Figure>();
    const put = (id: string, name: string, place: string, agent: boolean, books: SkyFolk = {}) => {
      const spot = SPOT[place] ?? door(place);
      if (!spot) return;
      const n = (used[place] = (used[place] ?? -1) + 1);
      const side = Math.ceil(n / 2) * (n % 2 ? 1.9 : -1.9);
      const [r, up, out] = spot.stand;
      const f: Figure = folk.get(id) ?? {
        ...{ id, name, agent, spot, stand: [0, 0, 0], t: 0 },
        ...{ at: new THREE.Vector3(), shape: lookOf({ ...books, id, agent, people: books.folk }) },
      };
      if (f.spot !== spot) f.free = undefined;
      f.spot = spot;
      f.away = !!books.work && books.work !== place && place;
      f.stand = [r + side, up, out + (n > 4 ? 1.6 : 0)];
      f.at.copy(v3(on(spot, ...f.stand)));
      next.set(id, f);
    };
    // Who is at home is indoors.
    // The nineteen are of the people the rules say, built as the books say (folk, sex, life, build, trade).
    for (const p of state.people as (SkyState["people"][number] & SkyFolk)[])
      if (p.at !== "steps") put(p.id, p.name, p.at, false, p);
    for (const x of state.visitors) if (x.id !== "you") put(x.id, x.name, x.at, true);
    folk = next;
    // No fairy of the street hovers where one of them stands.
    crowdOf.keepClear([...next.values()].map((f) => [f.at.x, f.at.y, f.at.z]));
  };
  figures();

  // ------------------------------------------------------------ light
  let gloom = -1; // how closed the sky was when the light was last set
  let mirrored = 0; // and when the city last mirrored it
  let glare = 1;
  const tone = (night: number) => {
    renderer.toneMappingExposure = 0.8 + night * 0.2;
    bloom.strength = 0.13 + night * 0.25;
    bloom.threshold = 1 - night * 0.25;
  };
  const setLight = (force: boolean) => {
    gloom = tempest.gloom;
    const l = overcast(light(hour), gloom);
    sky.gloom.value = gloom;
    w.night.value = l.night;
    w.sun.value.copy(sunAt(hour));
    ground_.night();
    boards.night();
    w.lit.value.copy(l.lit);
    w.dim.value.copy(l.dim);
    w.haze.value.copy(l.low).lerp(l.mid, 0.35);
    sky.set(l);
    (scene.fog as THREE.Fog).color.copy(w.haze.value);
    sun.color.copy(l.sun);
    sun.intensity = l.power;
    sun.target.position.set(0, 10, -8);
    sun.position.copy(w.sun.value).multiplyScalar(290).add(sun.target.position);
    fill.color.copy(l.mid).lerp(new THREE.Color("#ffffff"), 0.6);
    fill.groundColor.copy(l.low).multiplyScalar(0.55);
    glare = l.fill;
    if (
      !force &&
      Math.abs(lit - hour) < 0.6 &&
      Math.abs(mirrored - gloom) < 0.2
    )
      return;
    lit = hour;
    mirrored = gloom;
    only.add(sky.mesh);
    sky.set(l, 0.62 * (1 - l.night * 0.5));
    const was = env;
    env = pmrem.fromScene(only, 0, 1, 2400);
    scene.add(sky.mesh);
    sky.set(l);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.7 - l.night * 0.15;
    was?.dispose();
    shadows.city = true;
  };

  // ------------------------------------------------------------ the camera
  const use = () => ({
    w: Math.max(80, W - inset.left - inset.right),
    h: Math.max(80, H - inset.top - inset.bottom),
  });
  const TAN = Math.tan((FOV * Math.PI) / 360);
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
      FAR,
      Math.max(
        ((W < 760 ? 214 : 238) * H) / (u.w * 2 * TAN),
        (204 * H) / (u.h * 2 * TAN),
      ) * 0.98,
    );
  };
  const rig = new Rig({
    at: new THREE.Vector3(HOME.x, HOME.y, HOME.z),
    ...{ far: 400, yaw: HOME.yaw, pitch: HOME.pitch },
  });
  const { now: cam, goal } = rig;
  let whole = true;
  const FLIGHT = 3.7;
  const OVER = 0.55; // how steeply one looks down on a flight, over the roofs
  /** What the camera has to show of what is by itself. */
  const framed = (): Frame | null => {
    if (!want || !solo) return null;
    const one = single();
    return (inner && one?.frameIn(one.floor)) || solo.frame(want);
  };
  const pad = [new Spring(0), new Spring(0)];
  /** From the city's camera to one's own eyes and back: where it left, and how much of the way is done. */
  const left = {
    at: new THREE.Vector3(),
    to: new THREE.Vector3(),
    ...{ fov: FOV, way: 1 },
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
  let glassy = 0; // how much of the telescope's round glass is there
  const ease = (dt: number, jump: boolean) => {
    if (whole) {
      const f = framed();
      if (f) goal.at.copy(f.at);
      goal.far = fit();
    }
    rig.step(dt, jump);
    if (eyes.now) eyes.place(camera, dt, jump);
    else {
      camera.fov = FOV;
      // Over the island the whole view is lifted: it looks the same way from as far off (clear.ts).
      const { eye, mid } = placed(cam, shareOf(mix));
      camera.position.copy(eye);
      camera.lookAt(mid);
    }
    left.way = jump ? 1 : Math.min(1, left.way + dt / 1.9);
    if (left.way < 1) {
      const f = soft(left.way);
      // Round the city and not through it, with the eyes on it all the way.
      const to = looks().lerp(left.to, 1 - f);
      camera.position.copy(flight(left.at, camera.position, f));
      camera.lookAt(to);
      camera.fov = left.fov + (camera.fov - left.fov) * f;
    }
    eyes.show(left.way);
    const round = eyes.now === "observatory" && left.way > 0.6 ? 1 : 0;
    glassy = jump ? round : toward(glassy, round, dt * 2.5);
    camera.aspect = W / H;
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
    project(
      s.x,
      s.y + s.tall + models.of(s.id).by + (s.id === "castle" ? -7 : 1.4),
      s.z,
    );
  /** How much higher a point of a building is than it was, with the rooms that were added under it. */
  const higher = (id: string, y: number) => {
    const { cut, by } = models.of(id);
    return by && y - (SPOT[id] ?? BUILDING[id]).y > cut ? by : 0;
  };

  // ------------------------------------------------------------ what moves
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const NEARBY = 55;
  const MET = new Set(["building", "place"]);
  /** where the crowd's work goes, milliseconds a picture, smoothed: the books' ways, the far figures, the bodies */
  const spent = { ways: 0, at: 0, far: 0, near: 0 };
  const took = (k: keyof typeof spent, from: number) => {
    const now = performance.now();
    spent[k] += (now - from - spent[k]) * 0.05;
    return now;
  };
  const walk = () => {
    let clock = performance.now();
    const h = Math.floor(hour) % 24;
    if (h !== dayHour && t >= dayAgain) askDay(h);
    // The crowd plans the doors nearest where one looks first: tell it when the view has moved on.
    if (Math.hypot(cam.at.x - nearAt[0], cam.at.z - nearAt[1]) > 8) {
      nearAt = [cam.at.x, cam.at.z];
      crowdOf.near(cam.at.x, cam.at.z);
    }
    crowdOf.work(small ? 2 : 3);
    clock = took("ways", clock);
    passers = crowdOf.at(t, hour, state.weather, state.coming ?? []);
    clock = took("at", clock);
    near_.begin();
    near_.night = w.night.value;
    // Those next to the eye have a face and arms, however many there are; the rest are small figures.
    const close: { i: number; d: number }[] = [];
    crowd.count = Math.min(passers.length, crowd.instanceMatrix.count);
    farWings.count = 0;
    for (let i = 0; i < crowd.count; i++) {
      const p = passers[i];
      if (p.people === "fairy" && farWings.count < farWings.instanceMatrix.count - 1 && Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z) > NEARBY) {
        // two wings from the shoulders, out to each side, beating
        const flap = Math.sin(t * 22 + i) * 0.7 + (p.move === "perch" ? -0.9 : 0.2);
        for (const side of [-1, 1]) {
          AXIS.set(Math.cos(p.face), 0, -Math.sin(p.face));
          FLAP.setFromAxisAngle(UP, p.face + (side < 0 ? Math.PI : 0) + Math.PI / 2);
          FLAP.premultiply(new THREE.Quaternion().setFromAxisAngle(AXIS, side * flap));
          WING.set(p.x, p.y + (p.move === "fly" || p.move === "hover" ? 0.05 : 0.45), p.z);
          farWings.setMatrixAt(farWings.count++, M.compose(WING, FLAP, TMPS.set(0.42, 1, 0.3)));
        }
      }
      pos.set(p.x, p.y + (p.move === "fly" || p.move === "hover" ? -0.3 : 0.05), p.z);
      Q.setFromAxisAngle(UP, p.face);
      const d = pos.distanceTo(camera.position);
      if (d < NEARBY) close.push({ i, d });
      crowd.setMatrixAt(i, M.compose(pos, Q, FIGURE[p.people]));
      if (tinted[i] !== p.id) {
        tinted[i] = p.id;
        crowd.setColorAt(i, tint.copy(lookOfOut(p).coat));
        if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
      }
    }
    clock = took("far", clock);
    close.sort((a, b) => a.d - b.d).length = Math.min(close.length, near_.most - 25);
    close.forEach((c, n) => {
      const p = passers[c.i];
      crowd.setMatrixAt(c.i, M.compose(pos.set(0, -400, 0), Q, FIGURE[p.people]));
      // Nobody is drawn with the eye inside them: whoever is nearer than a step and a half stays out of the picture.
      if (c.d < 1.5) return;
      const look = lookOfOut(p);
      near_.add(look, doingOfOut(p, look, t + c.i, pos), !(n < FACES && c.d < 32));
    });
    crowd.instanceMatrix.needsUpdate = true;
    farWings.instanceMatrix.needsUpdate = true;
    const streetMany = near_.many;
    // Each of the nineteen on a free place of the floor by their own place, not in a wall, a stall or each other.
    const taken: [number, number][] = [];
    let found = false;
    for (const f of folk.values()) {
      if (f.free === undefined && crowdOf.ways.ready) {
        f.free = crowdOf.standBy(f.spot, f.stand, taken);
        found = true;
      }
      if (f.free) taken.push([f.free.at[0], f.free.at[2]]);
    }
    // Where they really stand, now that it is known: no fairy of the street is given a spot in their way.
    if (found)
      crowdOf.keepClear(
        [...folk.values()].map((f) => (f.free ? f.free.at : [f.at.x, f.at.y, f.at.z]) as [number, number, number]),
      );
    for (const f of folk.values()) {
      const talks = playing?.lines[playing.at]?.who === f.id;
      const p = nineteenAt(f.id, f.shape, f.t, talks, f.away);
      const [r, up, out] = f.stand;
      if (f.free) {
        // To and fro between the things they do, along the front of their place, as far as there is room.
        const step = p.off * Math.max(0, Math.min(1, (f.free.room - 0.4) / 0.8));
        const [x, y, z] = f.free.at;
        f.at.set(x + Math.cos(f.free.face) * step, y, z - Math.sin(f.free.face) * step);
      } else f.at.copy(v3(on(f.spot, r + p.off, up, out)));
      // A fairy of the nineteen works in the air by its place, and comes down to talk: wings and legs in the
      // air, hands at its work.
      const flies = f.shape.folk === "fairy";
      if (flies) f.at.y += talks ? 0.35 : 0.9 + Math.sin(f.t * 0.8 + f.shape.seed) * 0.12;
      let pose = p.pose;
      if (flies) {
        pose = streetPose(f.shape, { kind: "fly", t: f.t, speed: 0 });
        pose.hands = p.pose.hands;
        pose.tool = p.pose.tool;
      }
      // As with the crowd: nobody is drawn with the eye inside them. Measured to the nearest point of the body,
      // feet to head, so one who stands where a visitor stands on the square is left out, however tall.
      const c = camera.position;
      const by = Math.max(f.at.y, Math.min(f.at.y + 2, c.y));
      const drawn = Math.hypot(c.x - f.at.x, c.y - by, c.z - f.at.z) >= 1.5;
      // Out to the street for what is done with people; to the middle of their place for its work (the stove, the
      // crank, the pool, the table), turning as they step.
      // Out is the open way from where they stand (`standBy`); on their place's own floor, the place's front.
      const ahead = f.free ? f.free.face : f.spot.face;
      const inward = Math.atan2(f.spot.x - f.at.x, f.spot.z - f.at.z) - ahead;
      const middle = Math.hypot(f.spot.x - f.at.x, f.spot.z - f.at.z) < 1;
      const turn = middle ? 0 : Math.atan2(Math.sin(inward), Math.cos(inward)) * p.toPlace;
      const face = ahead + turn + p.face;
      f.seen = { face, act: p.act ?? "steps", drawn };
      if (!drawn) continue;
      near_.add(f.shape, {
        ...{ at: f.at, face, pose, size: STREET, up: flies },
        ...{ t: t + f.shape.seed, talks: talks || p.act === "talk" },
        ...{ turn: Math.sin(t * 0.5 + f.shape.seed) * 0.4, prop: p.prop },
      });
    }
    namedMany = near_.many - streetMany;
    near_.end();
    took("near", clock);
    if (told) {
      const p = passers.find((x) => x.id === told!.id);
      if (!p || t > told.until) {
        told = null;
        who.style.display = "none";
      } else {
        const { p: at } = project(p.x, p.y + 2.1, p.z);
        Object.assign(who.style, { display: "block", left: `${at[0]}px`, top: `${at[1]}px` });
      }
    }
  };
  /** Somebody of the street near a press, within so many pixels: the nearest. */
  const passerAt = (x: number, y: number, slack: number) => {
    let best: { p: Out; d: number } | null = null;
    for (const p of passers) {
      const { p: at, d } = project(p.x, p.y + 0.9, p.z);
      if (d < 0 || d > NEARBY) continue;
      const r = Math.hypot(at[0] - x, at[1] - y);
      if (r < 11 + slack && (!best || r < best.d)) best = { p, d: r };
    }
    return best?.p ?? null;
  };
  /** Beds, water, lanterns and the like, as the city says they are now. */
  const stand = (dt: number) => {
    const now = { state, night: w.night.value };
    for (const m of moving) m.move(t, dt, now);
  };
  const tick = (dt: number) => {
    t += dt;
    w.time.value = t;
    stand(dt);
    // The storm in its jar drives it. With no storm left it stands still until somebody feeds it.
    const storm = clamp(state.city.storm / 100);
    eyes.move(dt);
    tempest.move(dt, camera, H / (2 * TAN));
    train.move(dt, storm ? 3.5 + 6 * storm : 0, w.night.value);
    air.move(t);
    for (const f of folk.values())
      if (playing?.lines[playing.at]?.who !== f.id) f.t += dt;
    walk();
    steam.forEach((s, i) => {
      s.age = (s.age + dt * 0.16) % 1;
      const p = vapour.list[i];
      p.x =
        s.at[0] +
        Math.sin(t * 0.4 + s.seed) * s.age * s.size * 0.5 +
        s.age * s.size * 0.7;
      p.y = s.at[1] + higher(s.of, s.at[1]) + s.age * s.size * 3.4;
      p.z = s.at[2] + Math.cos(t * 0.3 + s.seed) * s.age * s.size * 0.4;
      p.size = s.size * (0.6 + s.age * 1.9);
      p.alpha = s.alpha * Math.min(1, s.age * 6) * (1 - s.age);
    });
    talk(dt);
  };
  const talk = (dt: number) => {
    if (playing && (playing.left -= dt) <= 0) {
      playing.at++;
      const next = playing.lines[playing.at];
      if (next) playing.left = held(next);
      else stop();
    }
  };
  /** Everything as it is now, with nothing moved on: for those who asked for less motion. */
  const still = () => {
    stand(0);
    train.move(0, 0, w.night.value);
    tempest.move(0, camera, H / (2 * TAN), true);
    walk();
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
  let overGlass = false;
  const touched = () => {
    if (opts.desk || !press || press.left <= 0) return;
    const { p, d } = project(press.at.x, press.at.y, press.at.z);
    if (d === Infinity) return;
    const f = press.left / 1.2;
    g.strokeStyle = `rgba(255,195,74,${f})`;
    g.lineWidth = 2;
    for (const r of [5, 10 + (calm.matches ? 0 : 1 - f) * 16]) {
      g.beginPath();
      g.arc(...p, r, 0, Math.PI * 2);
      g.stroke();
    }
  };
  /** The round glass of the telescope. */
  const glass = [0, 0, 1]; // where the round picture of the observatory is, and how big
  const lens = () => {
    const was = g.globalAlpha;
    g.globalAlpha = was * soft(glassy);
    const u = use();
    const [x, y] = [inset.left + u.w / 2, inset.top + u.h / 2];
    const r = Math.min(u.w, u.h) * 0.49;
    glass.splice(0, 3, x, y, r);
    g.fillStyle = "rgba(4,6,14,.93)";
    g.beginPath();
    g.rect(0, 0, W, H);
    g.arc(x, y, r, 0, Math.PI * 2, true);
    g.fill();
    const edge = g.createRadialGradient(x, y, r * 0.8, x, y, r);
    edge.addColorStop(0, "rgba(4,6,14,0)");
    edge.addColorStop(1, "rgba(4,6,14,.75)");
    g.fillStyle = edge;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#c99a45";
    g.lineWidth = 5;
    g.stroke();
    g.lineWidth = 1.5;
    g.strokeStyle = "rgba(255,217,138,.8)";
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const l = i % 6 ? 5 : 11;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4));
      g.lineTo(x + Math.cos(a) * (r - 4 - l), y + Math.sin(a) * (r - 4 - l));
      g.stroke();
    }
    g.globalAlpha = was;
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
    const tags = here.map((x): Tag => {
      const { x: a, y: b, z: c } = one.stands(x, 1.85);
      const { p, d } = project(a, b, c);
      const [tie, col] = TIE[x.tie];
      return {
        t: { kind: "person", id: x.id },
        // In a full house there is only room for names and peoples; who is out is pale.
        s: full ? labelOf(x as typeof x & SkyFolk, true) : (x as SkyFolk).folk ? labelOf(x as typeof x & SkyFolk) : `${x.name}, ${tie}${x.here ? "" : ", out now"}`,
        p,
        c: x.here ? col : "rgba(148,163,196,.6)",
        // On a crowded floor a label that would stand far above its own person is left out (A23): the nearest keep theirs.
        always: !all && here.length <= 6,
        rank: 100 + d,
      };
    });
    if (opts.desk)
      heads = all
        ? []
        : tags.map((x) => ({ t: x.t as SkyTarget, p: x.p, d: x.rank - 100 }));
    if (all)
      storeys.forEach((s, i) => {
        const { x, y, z } = one.edge(i, camera);
        const on = hover?.kind === "floor" && hover.id === String(i);
        tags.push({
          t: { kind: "floor", id: String(i) },
          s: W < 700 ? s.use : `${s.name}: ${s.use}`,
          p: project(x, y, z).p,
          ...{ c: on ? "#fff" : AMBER, always: true, rank: i, flat: true },
        });
      });
    written(tags);
  };
  const label = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    // Over each one's own head, as tall as they are drawn (a fairy is less than half an elf): a name 2.1 over the feet
    // floated far over a human seen from near by, as if over nobody (A31).
    heads = [...folk.values()].map((f) => ({
      t: { kind: f.agent ? "agent" : "person", id: f.id },
      ...project(f.at.x, f.at.y + sizeOf(f.shape, STREET).tall + 0.15, f.at.z),
    }));
    tagged = [];
    // The names of the one picture go before those of the other come.
    g.globalAlpha = Math.abs(1 - 2 * mix);
    const one = single();
    if (apart()) {
      if (wipe < 1) g.globalAlpha *= clamp((wipe - 0.6) / 0.4);
      return one ? whoIsIn(one) : undefined;
    }
    if (glassy) lens();
    if (eyes.now === "train") return;
    touched();
    const tags: Tag[] = [];
    const eye: P3 = [camera.position.x, camera.position.y, camera.position.z];
    for (const s of SPOTS) {
      const on = same(picked, "place", s.id) || same(hover, "place", s.id);
      const place = state.places.find((x) => x.id === s.id);
      if (!place || !(names || on)) continue;
      const { p, d } = topOf(s);
      if (d < 9 || over?.id === s.id) continue;
      tags.push({
        t: { kind: "place", id: s.id },
        s: place.name,
        p,
        c: s.colour,
        always: on,
        rank: d - (s.id === "castle" ? 999 : 0),
      });
      if (on && s.room) ring([s.x, s.y, s.z], s.room, s.colour);
    }
    for (const h of heads) {
      const f = folk.get(h.t.id)!;
      const on =
        same(picked, h.t.kind, h.t.id) || same(hover, h.t.kind, h.t.id);
      if (on) ring(f.at, 0.9, f.agent ? TEAL : AMBER);
      // The bubble has the name of who speaks.
      if (playing?.lines[playing.at]?.who === f.id) continue;
      if (
        f.agent ||
        on ||
        (names && h.d < 75 && inSight(eye, [f.at.x, f.at.y + 1.5, f.at.z]))
      )
        tags.push({
          t: h.t,
          s: f.name,
          p: [h.p[0], h.p[1] - 13],
          c: f.agent ? TEAL : on ? AMBER : "#94a3c4",
          always: on || f.agent,
          rank: h.d,
        });
    }
    for (const b of BUILDINGS) {
      const on =
        same(picked, "building", b.id) || same(hover, "building", b.id);
      const off = Math.hypot(b.x - eye[0], b.y - eye[1], b.z - eye[2]);
      if (!on && !(names && off < CLOSE)) continue;
      const { by } = models.of(b.id);
      const high = b.house ? b.house.high : b.tall * 0.8;
      const top = onBuilding(b, 0, high + by, 0);
      const { p, d } = project(...top);
      if (d === Infinity) continue;
      // What another building hides has no name in the air.
      if (!on && (offScreen(p) || !seenFrom(b, eye, top))) continue;
      if (on) ring([b.x, b.y, b.z], Math.hypot(b.w, b.d) / 2 + 0.2, AMBER);
      if (over?.id === b.id) continue; // its name is by the way in
      tags.push({
        t: { kind: "building", id: b.id },
        s: b.name,
        // The one that was picked keeps its name in view, also where the picture is small.
        p: on ? [p[0], Math.max(p[1], inset.top + 22)] : p,
        c: on ? AMBER : "rgba(255,217,138,.55)",
        always: on,
        rank: 1000 + d, // after whoever and whatever can be used
      });
    }
    if (Math.hypot(...GLASS.map((x, i) => x - eye[i])) > 9 && overGlass) {
      const { p, d } = project(GLASS[0], GLASS[1] + 8, GLASS[2]);
      if (d < Infinity)
        tags.push({
          t: { kind: "place", id: "windhouse" },
          s: `The Stormglass, ${state.field.charge}%`,
          p,
          c: TEAL,
          always: true,
          rank: 0,
        });
    }
    written(
      eyes.now === "observatory"
        ? tags.filter(
            (x) =>
              Math.hypot(...x.p.map((v, i) => v - glass[i])) < glass[2] * 0.86,
          )
        : tags,
    );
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
    const z = W < 700 ? 10.5 : 11.5;
    g.font = `700 ${z}px Inter, system-ui, sans-serif`;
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
      g.roundRect(p[0] - wide / 2, y - 10, wide, 20, 10);
      g.fillStyle = "rgba(10,13,22,.8)";
      g.fill();
      g.strokeStyle = c;
      g.lineWidth = same(picked, who.kind, who.id) ? 2 : 1;
      g.stroke();
      g.fillStyle = "#fff";
      g.fillText(s, p[0], y + 0.5);
    }
  };

  // ------------------------------------------------------------ the bubble
  const bubble = () => {
    const line = playing?.lines[playing.at];
    const f = line && folk.get(line.who);
    if (!playing || !line) {
      box.style.opacity = "0";
      return;
    }
    const s = SPOT[playing.place];
    // Whoever has gone since is heard where they were.
    const here = f && f.spot === s ? f.at : v3(on(s, ...s.stand));
    const { p } = project(here.x, here.y + 2.3, here.z);
    const words = [line.name, line.text, line.note ?? ""];
    if (parts.some((e, i) => e.textContent !== words[i]))
      parts.forEach((e, i) => (e.textContent = words[i]));
    box.className = `tv-bub tv-bub-${state.visitors.some((x) => x.id === line.who) ? "o" : "a"}`;
    const wide = box.offsetWidth;
    const x = Math.max(
      inset.left + 12 + wide / 2,
      Math.min(W - inset.right - 12 - wide / 2, p[0]),
    );
    const y = Math.max(inset.top + 8, p[1] - 22 - box.offsetHeight);
    box.style.opacity = "1";
    box.style.transform = `translate(${Math.round(x - wide / 2)}px, ${Math.round(y)}px)`;
    box.style.setProperty(
      "--tv-tip",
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
    see.classList.toggle("tv-see-on", !!over);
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
    for (const c of [air.low, air.crown, train.puffs, vapour])
      c.draw(camera.position);
    tone(w.night.value);
    renderer.shadowMap.needsUpdate = shadows.city;
    shadows.city = false;
    const eyesNear = eyes.now || left.way < 1;
    draw(scene, true, eyesNear ? 0.2 : Math.min(1, cam.far * 0.05));
  };
  const drawSolo = (one: Alone) => {
    // It has its own evening light, whatever the city's hour.
    const was = [w.night.value, w.snow.value];
    [w.night.value, w.snow.value] = [0.62, 0];
    boards.night();
    tone(0.3);
    // White walls near the eye would shine; only lamps and gold may, a little.
    bloom.threshold = 1;
    bloom.strength = 0.07 + 0.03 * wipe;
    renderer.toneMappingExposure += (0.7 - renderer.toneMappingExposure) * wipe;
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
    const want = asked ?? state.hour % 24;
    if (calm.matches) tempest.move(0, camera, H / (2 * TAN), true);
    const closed = Math.abs(tempest.gloom - gloom) > 0.004;
    if (hour !== want || lit === -99 || closed) {
      const way = ((want - hour + 36) % 24) - 12; // the short way round the clock
      hour =
        jump || Math.abs(way) < 0.02
          ? want
          : (hour + way * (1 - Math.exp(-dt * 2.4)) + 24) % 24;
      setLight(lit === -99 || (hour === want && !closed));
      if (calm.matches) still();
    }
    sky.flash.value = tempest.flash;
    fill.intensity = glare + tempest.flash * 1.5;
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
    firstAt ||= performance.now();
    if (frames.length > 120) frames.shift();
  };
  const gaps: number[] = [];
  /** While the shaders are compiled for the first picture, nothing is drawn. */
  let warm = false;
  const away = new Away(opts.onFail);
  /** When the first picture was drawn, since the page began (for the start-up checks). */
  let firstAt = 0;
  let went = 0.033; // how much time the last picture went on
  const loop = (now: number) => {
    raf = 0;
    if (dead || warm || away.now || !seen || doc.hidden) return;
    const gap = last ? (now - last) / 1000 : 0.033;
    // The city by itself is calm; what moves under the hand or on a flight needs more pictures.
    if (gap >= (moves() || pointers.size ? 0.012 : 0.028)) {
      last = now;
      if (calm.matches) {
        // The machines stand still, but a talk still goes on.
        talk(Math.min(0.5, gap));
        paint(0, true);
        if (!playing && !(press && press.left > 0)) return;
      } else {
        tick(Math.min(0.1, gap));
        // After a picture that took long, a flight goes on where it was and doesn't leap to where it would be.
        // On a slow computer it takes longer, in steps no larger than these. With a hand on it there is nothing to leap over: it
        // stays with the hand, by the clock, also at seven pictures a second.
        const held = left.way >= 1 && rig.pace >= PACE.hand;
        went = held ? Math.min(0.15, gap) : Math.min(0.066, gap, Math.max(0.025, went * 1.5));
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
    if (warm) return;
    paint(0, lit === -99 || calm.matches);
    wake();
  };

  // ------------------------------------------------------------ pointer and keys
  const pointers = new Map<number, P>();
  /** Where the picture was when a hand took hold of it, and how high over the ground it was held. */
  type Held = Pick<View, "at" | "held">;
  const taken = (): Held => ({ at: goal.at.clone(), held: goal.held });
  let drag: {
    x: number;
    y: number;
    from: Held;
    yaw: number;
    pitch: number;
    pan: boolean;
    /** with shift: it looks from higher or lower */
    tilt: boolean;
    moved: boolean;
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
    from: Held;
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
    Object.assign(left, { fov: camera.fov, way: 0 });
    eyes.start(from);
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
      goal.far = r ? clamp(far, r * 0.35, r * 14) : clamp(far, NEAR, FAR);
    }
    wake();
  };
  /** The picture goes with the hand, by so many pixels: to the side over the ground, up and down across the picture. */
  const pan = (dx: number, dy: number, from: Held) => {
    const unit = (2 * TAN * cam.far) / H;
    const f = framed();
    if (f) {
      // It hangs in the dark, so it moves with the hand in every direction.
      const [right, up] = [new THREE.Vector3(), new THREE.Vector3()];
      camera.matrixWorld.extractBasis(right, up, new THREE.Vector3());
      whole = false;
      turned = true; // nor does it turn under the hand
      goal.at
        .copy(from.at)
        .addScaledVector(right, -dx * unit)
        .addScaledVector(up, dy * unit);
      goal.at
        .sub(f.at)
        .clampLength(0, f.r * 1.5 + f.h)
        .add(f.at);
      return;
    }
    whole = false;
    const to = across({ ...goal, ...from }, dx * unit, dy * unit);
    goal.at.copy(to.at);
    goal.held = to.held;
  };
  const ray = new THREE.Raycaster();
  const cast = (q: P) =>
    ray.setFromCamera(
      new THREE.Vector2((q[0] / W) * 2 - 1, 1 - (q[1] / H) * 2),
      camera,
    );
  /** The very point that was pressed: a wall, the street, the train, the whale. */
  const struck = (q: P): THREE.Vector3 | null => {
    cast(q);
    const one = apart() ? solo : null;
    const all = one
      ? one.solid()
      : [
          built,
          models.group,
          ground_.mesh,
          train.group,
          ...moving.map((m) => m.group),
          near_.group,

        ];
    const met = ray.intersectObjects(all, true).find((x) => {
      for (let o: THREE.Object3D | null = x.object; o; o = o.parent)
        if (!o.visible) return false;
      return !one || one.shows(x);
    });
    return met?.point ?? null;
  };
  const onGlass = (q: P) => {
    if (apart() || eyes.now === "train") return false;
    const { p, d } = project(...GLASS);
    const r = Math.max(
      12,
      (6.5 * H) / (2 * d * Math.tan((camera.fov * Math.PI) / 360)),
    );
    return d < Infinity && Math.hypot(p[0] - q[0], p[1] - q[1]) < r;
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
    if (apart() && !opts.desk) return null;
    const most = apart() ? 24 : 1e3;
    const person = heads
      .map((h) => ({ h, d: Math.hypot(h.p[0] - q[0], h.p[1] + 12 - q[1]) }))
      .filter((x) => x.d < Math.min(most, Math.max(10, (900 / x.h.d) * 1.1)) + slack)
      .sort((a, b) => a.d - b.d)[0];
    if (person && person.h.d < 170) return person.h.t;
    if (apart()) return null;
    cast(q);
    const { origin: o, direction: d } = ray.ray;
    let best: { id: string; at: number } | null = null;
    for (const s of SPOTS) {
      const r = s.room ? s.room * 0.85 : 19;
      const [ox, oz] = [o.x - s.x, o.z - s.z];
      const [a, b, c] = [
        d.x * d.x + d.z * d.z,
        2 * (ox * d.x + oz * d.z),
        ox * ox + oz * oz - r * r,
      ];
      const det = b * b - 4 * a * c;
      if (det < 0) continue;
      const root = Math.sqrt(det);
      for (const near of [(-b - root) / (2 * a), (-b + root) / (2 * a)]) {
        const y = o.y + d.y * near;
        if (near > 0 && y > s.y - 4 && y < s.y + s.tall + models.of(s.id).by) {
          if (!best || near < best.at) best = { id: s.id, at: near };
          break;
        }
      }
    }
    const [eye, dir]: P3[] = [
      [o.x, o.y, o.z],
      [d.x, d.y, d.z],
    ];
    const found = pick(
      eye,
      dir,
      best?.at ?? Infinity,
      best?.id === "castle" && (cam.far < 130 || atTower()),
    );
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
        from: taken(),
        yaw: goal.yaw,
        pitch: goal.pitch,
        pan: spaced || e.button === 1 || e.button === 2,
        tilt: e.shiftKey,
        moved: false,
        way: false,
        gaze: { ...eyes.to },
      };
    else {
      const [a, b] = [...pointers.values()];
      drag = null;
      pinch = {
        d: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])),
        far: goal.far,
        fov: eyes.to.fov,
        x: (a[0] + b[0]) / 2,
        y: (a[1] + b[1]) / 2,
        from: taken(),
      };
    }
    wake();
  };
  const move = (e: PointerEvent) => {
    within = true;
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType === "touch") return;
      const q = local(e);
      overGlass = onGlass(q);
      const way = !!over && onWay(q);
      hover =
        eyes.now || overGlass
          ? null
          : way
            ? { kind: over!.kind, id: over!.id }
            : hit(q, 0);
      // Somebody of the street under the pointer is what a press there tells of (`choose`), so no building's
      // name is offered over them.
      const person =
        !way && !eyes.now && !overGlass && !want && !apart() && passerAt(q[0], q[1], 0);
      if (person && (hover?.kind === "building" || hover?.kind === "place")) hover = null;
      offer(apart() || want || spaced ? null : hover);
      if (apart() && hover?.kind !== "floor") hover = null;
      canvas.style.cursor = spaced
        ? "move"
        : hover || overGlass || person
          ? "pointer"
          : "grab";
      wake();
      return;
    }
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
      rig.pace = 16;
      pan((a[0] + b[0]) / 2 - pinch.x, (a[1] + b[1]) / 2 - pinch.y, pinch.from);
      return;
    }
    if (!drag) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    if (Math.abs(dx) + Math.abs(dy) > (e.pointerType === "touch" ? 9 : 4))
      drag.moved = true;
    if (!drag.moved) return;
    rig.pace = 16; // it stays with the hand
    if (eyes.now) {
      // One turns one's head: the city goes with the hand.
      const k = eyes.fov / H / 57.3;
      eyes.look(drag.gaze.yaw + dx * k, drag.gaze.pitch + dy * k);
    } else if (drag.pan) pan(dx, dy, drag.from);
    else {
      // To the side the city turns. Up and down the picture goes with the hand; with shift one looks from higher or lower.
      turned = true;
      goal.yaw = drag.yaw - dx * 0.0055;
      if (drag.tilt) lean(drag.pitch + dy * 0.004);
      else pan(0, dy, drag.from);
    }
    wake();
  };
  /** How steeply one looks down. */
  const lean = (pitch: number) => {
    goal.pitch = clamp(pitch, single() ? -0.25 : 0.03, single() ? 1.5 : 1.35);
  };
  /** From now on the wheel zooms in on this point. */
  const aimAt = (p: THREE.Vector3) => {
    press = { at: p.clone(), left: 1.2 };
    whole = false;
    rig.pace = 5;
    goal.at.copy(p);
    goal.held = 0;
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
      const p = onGlass(at) ? v3(GLASS) : struck(at);
      if (p) {
        press = { at: p.clone(), left: 1.2 };
        eyes.aim(p);
      }
      return;
    }
    if (onGlass(at)) {
      picked = { kind: "place", id: "windhouse" };
      goTo(v3(GLASS), 62 * roomy(), goal.yaw, 0.12);
      opts.onSelect(picked);
      return;
    }
    // On a building's name, where its way in shows, a press goes in: the label isn't drawn then, and what is
    // behind it (the orrery's ring) would catch the press.
    if (over && onWay(at)) return goIn();
    // Somebody of the street before a building: who they are and what they are about.
    const passer = !want ? passerAt(at[0], at[1], slack) : null;
    if (passer) {
      const look = lookOfOut(passer);
      const folkWord = { elf: "High Elf", human: "Human", fairy: "Fairy" }[look.folk];
      const name = passer.who?.[0];
      told = { id: passer.id, until: t + 9, text: passer.say((id) => BUILDING[id]?.name ?? state.names[id]) };
      who.textContent = `${name ? `${name}, ` : ""}${folkWord}${look.trade ? `, ${look.trade}` : ""}. ${told.text}`;
      who.style.display = "block";
      return;
    }
    // What the pointer showed is what a press there opens: the names in the air may have moved under it since.
    const found =
      !slack && over && hover?.id === over.id && hover.kind === over.kind
        ? hover
        : hit(at, slack);
    if (found?.kind === "floor") return;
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
    within = overGlass = false;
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
  const turn = (a: number) => {
    if (eyes.now) eyes.look(eyes.to.yaw - a, eyes.to.pitch);
    else {
      turned = true;
      goal.yaw += a;
      rig.pace = 6;
    }
    wake();
  };
  const tiltBy = (a: number) => {
    if (eyes.now) eyes.look(eyes.to.yaw, eyes.to.pitch + a);
    else {
      turned = true;
      lean(goal.pitch + a);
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
        ...{ x: p[0], y: p[1], from: taken(), pan: on },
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
        pan(x, y, taken());
        rig.pace = 7;
      }
    } else if ((e.key === "PageUp" || e.key === "PageDown") && single()?.inside)
      climb(e.key === "PageUp" ? 1 : -1);
    else if (e.key === "q" || e.key === "e") turn(e.key === "q" ? -0.25 : 0.25);
    else if (e.key === "+" || e.key === "=") setFar(goal.far / 1.25);
    else if (e.key === "-") setFar(goal.far * 1.25);
    else if (e.key === "Escape" && (eyes.now || single())) {
      if (single()) toCity();
      else free();
    } else if (e.key === "Enter")
      choose([inset.left + use().w / 2, inset.top + use().h / 2], 24);
    else return;
    e.preventDefault();
    wake();
  };
  const shown = () => {
    last = 0;
    wake();
  };
  const back = () => {
    away.back();
    lit = -99;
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
  calm.addEventListener("change", shown);
  const sizes = new ResizeObserver(() => size());
  sizes.observe(canvas);
  const views = new IntersectionObserver((e) => {
    seen = e[e.length - 1].isIntersecting;
    shown();
  });
  views.observe(canvas);
  tick(0);
  // The card compiles the city's shaders side by side while the page goes on (KHR_parallel_shader_compile), instead
  // of one after another inside the first picture (rules' profile: about half the start-up). The first picture is
  // drawn when they are ready.
  warm = true;
  clear(0, 0); // the heights the eye keeps to are worked out now, not in the first picture
  size();
  const drawn = () => {
    if (!warm) return;
    warm = false;
    if (dead) return;
    W = 0; // so that the size is set again and the first picture drawn
    size();
  };
  // If the card never says it is done (a lost context, an old driver, a browser that keeps it to itself while nothing is
  // drawn), the first picture comes anyway.
  void compiled(renderer, scene, camera, 20000).then(
    alive(drawn, opts.onFail),
  );

  const goTo = (at: THREE.Vector3, far: number, yaw: number, pitch: number) => {
    whole = false;
    rig.pace = FLIGHT;
    // Never the long way round.
    const by = nearly(yaw - goal.yaw);
    goal.at.copy(at);
    goal.held = 0;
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
  /** One of the castle's own towers, if one was led there: from afar they are the castle. */
  let tower: (typeof BUILDINGS)[number] | null = null;
  const atTower = () =>
    !!tower &&
    Math.hypot(cam.at.x - tower.x, cam.at.z - tower.z) < 12 &&
    cam.far < goal.far * 1.2;
  /** How many floors a place grew, in height: a pointer finds it up to there. */
  const grown = (id: string) => models.of(id).by;
  /** The city, seen from near a building or a place. */
  const near = (id: string, off = 1) => {
    const [b, s] = [BUILDING[id], SPOT[id]];
    tower = b?.part === "castle" ? b : null;
    if (b) {
      const { aim, side, down, far } = viewOf(b, off, off > 1 ? OVER : 0, grown);
      goTo(v3(aim), far * roomy() * 1.1, b.face + side, down);
    } else if (s) {
      const [far, pitch, side = -0.3, up = 0] = s.view;
      const [x, y, z] = on(s, 0, s.tall * 0.4 + up, s.room * 0.25);
      goTo(new THREE.Vector3(x, y, z), far * roomy(2.8), s.face + side, pitch);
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
      const { side, down } = viewOf(b, 1.1, OVER, grown);
      goTo(at, 1, b.face + side, down);
    } else goTo(at, 1, s.face + (s.view[2] ?? -0.3), OVER);
    whole = true;
    goal.far = fit();
    opts.onAlone?.(id);
    floors();
    wake();
    return true;
  };
  const prepare = (data: SkyInside) => {
    if (data.id === want) filled = data;
    wake();
  };
  const inside = (data: SkyInside | null) => {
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
  const focus = (x: SkyTarget | "city") => {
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
  /** where the hand took hold, and how far it has gone since: the picture stays under it, also after it was held up by the ground */
  let held_ = { from: taken(), x: 0, y: 0 };
  /** What a press or the pointer finds at a point; `met` looks for a wall or the ground too, which takes longer. */
  /** The house that stands open, once its inside is there. */
  const opened = (): Alone | null => {
    const one = apart() ? single() : null;
    return one?.inside && inner && wipe >= 0.6 ? one : null;
  };
  /** What a press on somebody tells: in the open house, and in the street. */
  const guest = (f: SkyTied) => ({
    words: `${labelOf(f as typeof f & SkyFolk)}. ${TIE[f.tie][0]}.`,
    id: state.people.some((p) => p.id === f.id) ? f.id : undefined,
  });
  const citizen = (id: string) => {
    const p = state.people.find((x) => x.id === id);
    const name = p?.name ?? state.visitors.find((x) => x.id === id)?.name;
    return { words: `${name ?? "Somebody"}, ${p?.job ?? "visiting agent"}`, id };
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
          (b) => Math.hypot(b.x - camera.position.x, b.y - camera.position.y, b.z - camera.position.z),
          (b) => !offScreen(topAt(b.id)) && plain(b),
        ).map((b) => b.id);
  /** Whether no building stands before the top of a place. */
  const topSeen = (s: (typeof SPOTS)[number]) =>
    inSight(camera.position.toArray() as P3, [s.x, s.y + s.tall, s.z]);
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
  const found = (x: number, y: number, slack: number, met: boolean): Hit => {
    const q: P = [x, y];
    const ground = () =>
      !met || struck(q) ? ({ kind: "ground" } as const) : null;
    if (apart()) {
      const one = single();
      if (!one || mix < 1) return null; // one picture still gives way to the other
      // From outside it is a building like any other: one goes in.
      if (!inner && struck(q)) return { kind: "building", id: want! };
      const many = inner && !!one.inside && one.inside.storeys.length > 1;
      const t = one.inside ? hit(q, slack) : null;
      if (t?.kind === "floor") return { kind: "floor", floor: Number(t.id) };
      const f = t && one.inside!.folk.find((x) => x.id === t.id);
      if (f && many && one.floor === "all")
        return { kind: "floor", floor: f.floor };
      if (f) return { kind: "person", ...guest(f) };
      if (!met || !many || one.floor !== "all") return ground();
      const p = struck(q);
      return p && { kind: "floor", floor: one.floorAt(p) };
    }
    if (want) return null;
    if (onGlass(q)) return { kind: "building", id: "windhouse" };
    const passer = passerAt(x, y, slack);
    if (passer) {
      const look = lookOfOut(passer);
      const folkWord = { elf: "High Elf", human: "Human", fairy: "Fairy" }[look.folk];
      const name = passer.who?.[0];
      const who = [name, folkWord, look.trade].filter(Boolean).join(", ");
      return {
        kind: "person",
        words: `${who}. ${passer.say((id) => BUILDING[id]?.name ?? state.names[id])}`,
      };
    }
    const t = hit(q, slack);
    if (t?.kind === "building" || t?.kind === "place")
      return { kind: "building", id: t.id };
    if (t?.kind === "person" || t?.kind === "agent")
      return { kind: "person", ...citizen(t.id) };
    return ground();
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
      if (Math.abs(goal.far - far) + goal.at.distanceTo(at) > far * 0.005) whole = false;
      held_ = { from: taken(), x: 0, y: 0 };
    }
    return SPRING;
  };
  const desk: SkyDesk = {
    grip() {
      held_ = { from: taken(), x: 0, y: 0 };
    },
    turn(yaw, pitch, pace) {
      if (eyes.now) {
        // The city goes with the hand; a button or a key turns one's head by as much as it says.
        const k = eyes.fov / H / 57.3;
        const hand = pace === PACE.hand;
        eyes.look(
          eyes.to.yaw - yaw * (hand ? k / TURN : 1),
          eyes.to.pitch + pitch * (hand ? k / TILT : 1),
        );
      } else {
        turned = true;
        rig.pace = softly(pace);
        goal.yaw += yaw;
        if (pitch) lean(goal.pitch + pitch);
      }
      wake();
    },
    move(dx, dy, pace) {
      if (eyes.now) {
        const k = eyes.fov / H / 57.3;
        eyes.look(eyes.to.yaw + dx * k, eyes.to.pitch + dy * k);
      } else {
        rig.pace = softly(pace);
        if (pace === PACE.hand) {
          held_.x += dx;
          held_.y += dy;
          pan(held_.x, held_.y, held_.from);
        } else pan(dx, dy, taken());
      }
      wake();
    },
    zoom(by, pace) {
      const soon = softly(pace);
      setFar(goal.far * by);
      rig.pace = soon;
    },
    at: (x, y, slack) => found(x, y, slack, true),
    over: (x, y) => points(found(x, y, 0, false)),
    aim(x, y) {
      const p = struck([x, y]);
      if (!p) return false;
      aimAt(p);
      wake();
      return true;
    },
    middle: () => [inset.left + use().w / 2, inset.top + use().h / 2],
    point: (x, y) => (eyes.now ? null : struck([x, y]))?.toArray() ?? null,
    where: ([x, y, z]) => project(x, y, z).p,
    eye() {
      const to = left.way < 1 || eyes.now ? looks() : placed(cam, shareOf(mix)).mid;
      return [...camera.position.toArray(), ...to.toArray()];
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
      if (x < inset.left - 60 || x > r + 60 || y < inset.top - 200 || y > b + 40)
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
          .of(there, eye, ({ f }) => f.id, ({ f }) => one.stands(f, 1.5).toArray(), metAt) // prettier-ignore
          .map(({ f }): Somebody => {
            const over = () => {
              const { x, y, z } = one.stands(f, 1.85);
              return opened() === one ? above(x, y, z) : null;
            };
            const name = labelOf(f as typeof f & SkyFolk, true);
            return { key: f.id, name, ...guest(f), over };
          });
      }
      if (apart() || want || eyes.now) return [];
      const here = [...folk.values()].filter(
        (f) => playing?.lines[playing.at]?.who !== f.id, // the bubble has that name
      );
      const near = closest(
        here.filter((f) => !f.agent),
        "person",
        (f) => eye.distanceTo(f.at),
        ({ at }) => inSight(eye.toArray() as P3, [at.x, at.y + 1.5, at.z]),
      );
      // An agent has its name always, from however far.
      return [...here.filter((f) => f.agent), ...near].map((f): Somebody => {
        const high = sizeOf(f.shape, STREET).tall + 0.15;
        const over = () =>
          apart() ? null : above(f.at.x, f.at.y + high, f.at.z);
        return { key: f.id, name: f.name, ...citizen(f.id), over };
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
      over = hover && { ...hover, kind: "place", at: [0, 0] };
      pointed = id ?? "";
      wake();
    },
  };
  return {
    desk,
    setState(s) {
      state = s;
      // The rooms need the hour: at night whoever sleeps lies in a bed.
      Inside.hour = s.hour % 24;
      grow();
      tempest.set(s.weather, s.field);
      figures();
      stand(0); // also when nothing else moves, for those who asked for less motion
      shadows.city = true;
      wake();
    },
    focus,
    select(x) {
      picked = x;
      wake();
    },
    play(at, lines) {
      if (!lines.length || !SPOT[at]) return false;
      free();
      toCity();
      playing = { place: at, lines, at: 0, left: held(lines[0]) };
      const s = SPOT[at];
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
    view(from, at) {
      if (from) stop();
      view(from);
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
                does: does.get(f.id)?.said ?? DOES[does.get(f.id)?.does ?? "stand"] ?? "busy",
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
        changes: state.changes ?? 0,
        from: eyes.now,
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
    look(at, far, yaw, pitch) {
      free();
      toCity();
      whole = false;
      goal.at.copy(v3(at));
      Object.assign(goal, { far, yaw, pitch, held: 0 });
      paint(0, true);
    },
    glass(on) {
      tempest.showGlass(on);
      paint(0, calm.matches);
    },
    inspect: () => {
      const r = train.where();
      const c = air.crown.list;
      const mean = (f: (p: Puff) => number) =>
        c.reduce((a, p) => a + f(p), 0) / c.length;
      return {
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
        nineteen: [...folk.values()].map((f) => ({
          ...{ id: f.id, place: f.away || f.spot.id, at: [f.at.x, f.at.y, f.at.z] as [number, number, number] },
          ...{ face: f.seen?.face ?? f.spot.face, out: f.free?.face ?? f.spot.face, act: f.seen?.act ?? "", drawn: !!f.seen?.drawn },
        })),
        train: { x: r.x, y: r.y, z: r.z, street: ground(r.x, r.z) },
        crown: {
          off: Math.hypot(
            mean((p) => p.x) - CASTLE[0],
            mean((p) => p.z) - CASTLE[1],
          ),
          wide: Math.max(
            ...c.map((p) => Math.hypot(p.x - CASTLE[0], p.z - CASTLE[1])),
          ),
          low: Math.min(...c.map((p) => p.y)),
          high: Math.max(...c.map((p) => p.y)),
          tower: KEEP_TOP,
        },
        spent: { ...spent },
        firstAt,
        /** where the crowd's people near the eye are and the way they face: for pictures of a street */
        walkers: passers
          .map((p) => ({
            ...{ at: [p.x, p.y, p.z] as P3, face: p.face, move: p.move, people: p.people },
            d: Math.hypot(p.x - camera.position.x, p.z - camera.position.z),
            /** where on the page the middle of the body is, for a check that presses on somebody */
            screen: project(p.x, p.y + 0.9, p.z).p,
          }))
          .filter((p) => p.d < 95 && p.move === "walk")
          .sort((a, b) => a.d - b.d)
          .slice(0, 60),
        /** what those near the eye who stand are doing and with what, and where on the page they are */
        doing: passers
          .filter((p) => p.move !== "walk" && p.act)
          .map((p) => ({
            ...{ act: String(p.act), prop: p.prop ?? null, people: p.people },
            d: Math.hypot(p.x - camera.position.x, p.z - camera.position.z),
            screen: project(p.x, p.y + 0.9, p.z).p,
          }))
          .filter((p) => p.d < 40)
          .sort((a, b) => a.d - b.d)
          .slice(0, 40),
        crowd:
          near_.many +
          Array.from({ length: crowd.count }, (_, i) => {
            crowd.getMatrixAt(i, M);
            return pos.setFromMatrixPosition(M).y > -100;
          }).filter(Boolean).length,
        hour,
        far: cam.far,
        triangles: renderer.info.render.triangles,
        calls: renderer.info.render.calls,
        frames: [...frames],
        programs: renderer.info.programs?.length ?? 0,
        aim: goal.at.toArray(),
        eye: camera.position.toArray(),
        over: camera.position.y - clear(camera.position.x, camera.position.z),
        to: camera.getWorldDirection(new THREE.Vector3()).toArray(),
        fov: camera.fov,
        view: eyes.now,
        weather: tempest.shows(),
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
                    at: project(at.x, at.y, at.z).p,
                  };
                })) ||
              null,
          };
        })(),
        blend: { alone: mix, inside: wipe, moving: moves() },
        figures: {
          city: { many: namedMany, who: [], faces: namedMany, joints: [] },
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
      near_.destroy();
      sheet.destroy();
      tempest.destroy();
      calm.removeEventListener("change", shown);
      sizes.disconnect();
      views.disconnect();
      box.remove();
      see.remove();
      marks.remove();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (o instanceof THREE.InstancedMesh) o.dispose();
        m.geometry?.dispose();
        for (const x of m.material ? [m.material].flat() : []) x.dispose();
      });
      for (const x of Object.values(mats)) x.dispose();
      for (const x of ground_.pictures) x.dispose();
      boards.picture.dispose();
      air.tex.dispose();
      env?.dispose();
      pmrem.dispose();
      for (const p of composer.passes) p.dispose();
      composer.dispose();
      target.dispose();
      sun.dispose();
      renderer.dispose();
      // Otherwise the browser keeps it until it cleans up, and allows only so many at a time.
      renderer.forceContextLoss();
    },
  };
}

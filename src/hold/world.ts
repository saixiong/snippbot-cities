/** The mountain with the city in it: everything that is drawn, and what makes it move. It knows nothing of pages. */
import * as THREE from "three";
import { Kit, type Stuff } from "./kit";
import type { Drawn } from "./register";
import { chart, crystals, gate, lamps, paving, pines, ramps, river, roads, terrain, tower, walls } from "./rock";
import { GATES, TOWERS } from "./plan";
import { dome, light, plumes, snowfall, sunAt } from "./sky";
import { stuffs, weather } from "./stuff";
import { castle, keeps, spires } from "./castle";
import { track, Trolley } from "./trolley";
import { Flyers } from "./flyers";
import { mines } from "./mines";
import { Lift, liftFrame } from "./lift";
import { rooms, type Rooms } from "./rooms";
import { slabs, springs } from "./springs";
import { city } from "./town";
import { doorOfPost, Life } from "./life";
import { machines, places, run, type Machine } from "./places";
import type { Make } from "./works";

/** Each weather as the sky shows it: how grey (`gloom`), how much snow falls of all there could be, and the wind. */
export const WEATHERS = {
  clear: { gloom: 0, much: 0, wind: 0.5 },
  cloud: { gloom: 0.35, much: 0.03, wind: 0.8 },
  frost: { gloom: 0.12, much: 0.08, wind: 0.4 },
  snow: { gloom: 0.45, much: 0.6, wind: 1 },
  blizzard: { gloom: 0.85, much: 1, wind: 2.6 },
} as const;

export class World {
  scene = new THREE.Scene();
  weather = weather();
  stuffs = stuffs(this.weather);
  private sun = new THREE.DirectionalLight("#fff", 3);
  private fill = new THREE.HemisphereLight("#9fc0f0", "#4a4650", 0.6);
  private dome: ReturnType<typeof dome>;
  /** the falling snow: how much of it falls (`much`) and how the wind drives it */
  readonly snowing: ReturnType<typeof snowfall>;
  private pictures: THREE.Texture[] = [];
  t = 0;
  /** pixels a thing one unit wide has, one unit away: for smoke and snow */
  unit = { value: 900 };
  gloom = 0;
  machines: Map<string, Machine>;
  trolley: Trolley;
  flyers: Flyers;
  lift: Lift;
  /** the insides, lane rooms': `show(id, floor)`, `exterior()` */
  rooms: Rooms;
  life: Life;
  /** what the city was drawn with: `shapeOf(world.drawn, id)` in `register.ts` gives a building's own triangles */
  drawn: Drawn;
  /** the hour of the day it is drawn at: where people are */
  at = 10;
  /** the hour the sky and the lamps are lit as; the chat's "light" order changes it alone */
  litAt = 10;
  /** What the weather goes over to: gloom of the sky, falling snow, wind. Until the page names one, what
   * was set stays (the look pages set `gloom` themselves). */
  private aim: { gloom: number; much: number; wind: number } | null = null;
  /** what one walks on, but for ramps and bridges: the rock and snow, and the streets */
  readonly floor: readonly THREE.BufferGeometry[];
  /** whether the trolley should run: it comes to rest and starts again softly (A7) */
  private runs = 1;
  /** how fast what moves goes: slow when motion is to be reduced (A8) */
  private pace = 1;
  /** A body of its own, for what moves. */
  readonly make: Make = (draw) => {
    const k = new Kit();
    draw(k);
    return k.meshes(this.stuffs);
  };
  constructor(small: boolean) {
    const { scene, weather: w, sun } = this;
    w.chart.value = chart(small);
    this.pictures.push(w.chart.value);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
    Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 160, bottom: -130, near: 60, far: 760 });
    sun.shadow.bias = -0.0018;
    sun.shadow.normalBias = 0.2;
    sun.target.position.set(0, 40, 0);
    scene.add(sun, sun.target, this.fill);
    scene.fog = new THREE.FogExp2("#c9d8ee", 0.0011);
    this.dome = dome(w);
    this.snowing = snowfall(w, this.unit, small);
    const land = terrain(w);
    scene.add(this.dome.mesh, land, river(w), this.snowing.points);
    const top = paving(small, w);
    this.pictures.push(...top.pictures);
    scene.add(top.mesh);
    this.floor = [land.geometry, top.mesh.geometry];
    const k = new Kit();
    walls(k);
    crystals(k);
    ramps(k);
    roads(k);
    lamps(k);
    pines(k);
    mines(k);
    liftFrame(k);
    for (const t of TOWERS) tower(k, t);
    for (const g of GATES) gate(k, g);
    city(k);
    castle(k);
    keeps(k);
    spires(k);
    springs(k);
    slabs(k);
    track(k);
    places(k);
    this.machines = machines(this.make);
    for (const m of this.machines.values()) scene.add(m.group);
    this.trolley = new Trolley(this.make);
    scene.add(this.trolley.group);
    this.flyers = new Flyers(this.make);
    scene.add(this.flyers.group);
    this.lift = new Lift(this.make);
    scene.add(this.lift.group);
    this.life = new Life(w, small, this.machines, doorOfPost(k));
    scene.add(this.life.crowd.mesh, this.life.beasts.batch.mesh);
    const big = k.meshes(this.stuffs);
    const geo = new Map(big.children.map((m) => [m.userData.stuff as Stuff, (m as THREE.Mesh).geometry]));
    this.drawn = { pieces: k.pieces, doors: k.doors, geo };
    scene.add(big, plumes(w, this.unit));
    this.rooms = rooms(this);
    scene.add(this.rooms.group);
    this.hour(10);
  }
  /** Whatever mirrors the sky mirrors this. */
  get sky() {
    return this.dome.mesh;
  }
  /** Where people are goes by `h`; the sky, the sun, the lamps and the fog by `lit` (two numbers: the chat's "light"). */
  hour(h: number, lit = h) {
    // The next hour or the one before, people walk to it by seconds; a picked hour further off is there at once.
    const by = ((((h - this.at) % 24) + 36) % 24) - 12;
    if (Math.abs(by) > 1.5) this.life.sudden = true;
    this.at = h;
    this.litAt = lit;
    const { weather: w, sun, fill } = this;
    const l = light(lit, this.gloom);
    this.dome.set(l);
    this.dome.gloom.value = this.gloom;
    w.sun.value.copy(sunAt(lit));
    w.night.value = l.night;
    w.lit.value.copy(l.low).lerp(new THREE.Color("#fff"), 0.55 * (1 - l.night) + 0.12);
    w.dim.value.copy(l.mid).lerp(l.top, 0.3);
    sun.position.copy(w.sun.value).multiplyScalar(380).add(sun.target.position);
    sun.color.copy(l.sun);
    sun.intensity = l.power;
    fill.color.copy(l.mid).lerp(new THREE.Color("#cfe0ff"), 0.3);
    fill.groundColor.copy(l.low).multiplyScalar(0.5);
    fill.intensity = l.fill * (1 + l.night * 0.7);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(l.low).lerp(l.mid, 0.45);
    // By night a thick weather takes the lamps' light into it: a haze, not the plain dark.
    fog.color.lerp(new THREE.Color("#3a4458"), this.gloom * l.night * 0.7);
    fog.density = 0.0007 + this.gloom * 0.003;
    this.snowing.tone.value.copy(w.lit.value).lerp(new THREE.Color("#b8c4d8"), l.night * 0.75);
  }
  /** The weather the city has now: the sky, the fog and the falling snow go over to it in some seconds. */
  setWeather(kind: keyof typeof WEATHERS) {
    this.aim = { ...(WEATHERS[kind] ?? WEATHERS.snow) };
  }
  /** Whether the trolley runs: it comes to rest, or starts again, over three seconds. */
  trolleyRuns(on: boolean) {
    this.runs = on ? 1 : 0;
  }
  /** Motion to be reduced: everything that moves goes at a third of its speed, so nothing jumps and nothing sways fast. */
  calm(on: boolean) {
    this.pace = on ? 0.3 : 1;
  }
  move(real: number, eye: THREE.Vector3 | null = null) {
    // The weather and the trolley's stop go by the clock on the wall, the rest by the city's own (slow when calm).
    const ease = (from: number, to: number, rate: number) => from + Math.max(-rate * real, Math.min(rate * real, to - from));
    if (this.aim) {
      const was = this.gloom;
      this.gloom = ease(this.gloom, this.aim.gloom, 0.12);
      this.snowing.much.value = ease(this.snowing.much.value, this.aim.much, 0.15);
      this.snowing.wind.value = ease(this.snowing.wind.value, this.aim.wind, 0.4);
      if (Math.abs(this.gloom - was) > 1e-4) this.hour(this.at, this.litAt);
    }
    this.trolley.pace = ease(this.trolley.pace, this.runs, 1 / 3);
    const dt = real * this.pace;
    this.t += dt;
    this.weather.time.value = this.t;
    this.snowing.step(dt);
    for (const m of this.machines.values()) run(m, this.t, dt);
    this.trolley.move(dt);
    this.flyers.move(dt);
    this.lift.move(dt);
    this.life.move(this.t, this.at, eye);
    this.rooms.move(this.t, this.at, dt);
  }
  destroy() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const q of [m.material].flat()) q?.dispose();
    });
    this.sun.shadow.dispose();
    for (const p of this.pictures) p.dispose();
  }
}

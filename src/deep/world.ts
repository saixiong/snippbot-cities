/** The cavern with the city in it: everything that is drawn, and what makes it move. It knows nothing of pages. */
import * as THREE from "three";
import { thrifty } from "./thrift";
import { airships, shafts, smoke, traffic } from "./air";
import { smooth } from "./base";
import { toRock } from "./camera";
import { piecesOf } from "./alone";
import { Models, type Moving } from "./grow";
import { Kit } from "./kit";
import { shares } from "./lava";
import { MACHINES, places, type Part } from "./machines";
import { Moods } from "./moods";
import {
  cavern,
  crystals,
  daylight,
  glowsPicture,
  land,
  lavaBed,
  loadstone,
  magnetic,
  needles,
} from "./rock";
import { ROOF } from "./stone";
import { cutaway, stuffs, weather } from "./stuff";
import { city } from "./town";
import { poseOf } from "./trains";
import { carriers, Flow, gantry, holds, LINE, sparks, wheels } from "./works";

export class World {
  scene = new THREE.Scene();
  weather = weather();
  stuffs = stuffs(this.weather);
  flow = new Flow(this.weather);
  /** crystals give the shadows; daylight comes in by the hole alone */
  private moon = new THREE.DirectionalLight("#8fb4ff", 1);
  private day = new THREE.DirectionalLight("#ffe9c4", 3);
  private fill = new THREE.HemisphereLight("#5a78b8", "#6a2a16", 0.5);
  private shaft = {
    tone: { value: new THREE.Color("#ffe2b0") },
    power: { value: 1 },
  };
  private glows: ReturnType<typeof glowsPicture>;
  private wheels: ReturnType<typeof wheels>;
  /** each place that moves: its parts, how far it has turned, and how fast it turns now */
  private machines: {
    id: string;
    phase: number;
    pace: number;
    parts: { o: THREE.Object3D; p: Part }[];
  }[] = [];
  /** the same, for whoever looks at one place by itself */
  moving: Moving[] = [];
  /** each building's own part of the drawing */
  models: Models;
  private pictures: THREE.Texture[] = [];
  t = 0;
  /** pixels a thing one unit wide has, one unit away: for smoke and sparks */
  unit = { value: 900 };
  private at = 11;
  private belts: ReturnType<typeof shafts>;
  private ships: ReturnType<typeof airships>;
  private carts: ReturnType<typeof traffic>;
  /** what the mountain is up to, and the light of the hour before it had a say */
  moods: Moods;
  /** the berth whose ship stays away, because somebody comes down there on another one */
  taken: number | null = null;
  private stopped: ReadonlySet<string> = new Set();
  /** those that run without lava for now: a boiler with wood under it */
  private byHand: ReadonlySet<string> = new Set();
  /** how fast the shafts over the streets turn: they hang on the engine */
  private belt = 1;
  /** 1 is an eye outside the mountain, 0 is one in the cavern */
  private out = { value: 1 };
  private base = { day: 0, shaft: 0, moon: 0, fill: 0, night: 0 };
  constructor(small: boolean) {
    const { scene, weather: w } = this;
    this.glows = glowsPicture(small ? 512 : 1024);
    w.glows.value = this.glows.texture;
    const { moon, day } = this;
    // The order counts: the second one is let in only by the hole.
    scene.add(moon, moon.target, day, day.target, this.fill);
    moon.castShadow = true;
    moon.position.set(-90, 250, 130);
    moon.shadow.mapSize.setScalar(small ? 2048 : 4096);
    Object.assign(moon.shadow.camera, {
      ...{ left: -125, right: 125, top: 125, bottom: -125, near: 60, far: 480 },
    });
    moon.shadow.bias = -0.0006;
    moon.shadow.normalBias = 0.14;
    scene.fog = new THREE.FogExp2("#1a1522", 0.0011);
    scene.background = new THREE.Color("#07060c");

    const rock = new Kit();
    loadstone(rock);
    scene.add(
      rock.meshes({ ...this.stuffs, plain: magnetic(stuffs(w).plain, w) }),
    );
    const wild = new Kit();
    needles(wild);
    crystals(wild);
    const town = new Kit();
    city(town, wild);
    const roof = wild.meshes({
      ...this.stuffs,
      ...(Object.fromEntries(
        (["plain", "glow", "metal"] as const).map((n) => [
          n,
          cutaway(stuffs(w)[n], `wild ${n}`),
        ]),
      ) as Pick<typeof this.stuffs, "plain" | "glow" | "metal">),
    });
    // What hangs from the roof must not darken the city: the light comes from there.
    roof.traverse((o) => (o.castShadow = false));
    const walls = cavern(w);
    for (const part of [roof, walls])
      part.traverse((o) => {
        for (const m of [(o as THREE.Mesh).material].flat())
          if (m) this.whole(m);
      });
    scene.add(roof, walls);
    const top = land(small, w);
    this.pictures.push(...top.pictures);
    scene.add(top.mesh);
    places(town);
    const drawn = town.meshes(this.stuffs);
    this.models = new Models(drawn, piecesOf(town.pieces), this.moving);
    for (const m of this.models.meshes.values()) thrifty(m.geometry);
    scene.add(drawn, this.models.group);
    const iron = new Kit();
    carriers(iron);
    gantry(iron);
    holds(iron);
    this.belts = shafts(iron, this.stuffs);
    this.ships = airships(this.stuffs);
    this.carts = traffic(this.stuffs);
    scene.add(
      iron.meshes(this.stuffs),
      this.belts.group,
      this.ships.group,
      this.carts.group,
    );
    this.wheels = wheels(this.stuffs);
    for (const m of this.wheels) scene.add(m.group);
    for (const [id, { spot: q, machine }] of Object.entries(MACHINES)) {
      const g = new THREE.Group();
      g.position.set(q.x, q.y, q.z);
      g.rotation.y = q.face;
      const parts = machine.parts.map((p) => {
        const k = new Kit();
        k.seed = q.x + 7;
        p.draw(k);
        const turn = new THREE.Group();
        if (p.axis) turn.quaternion.copy(poseOf(p.axis));
        else turn.rotation.y = p.yaw ?? 0;
        const o = k.meshes(this.stuffs);
        // Turned about its own axle, wherever that points.
        if (p.yaw || p.axis) {
          turn.position.set(...p.at);
          turn.add(o);
          g.add(turn);
        } else {
          o.position.set(...p.at);
          g.add(o);
        }
        this.moving.push({ group: o, of: id });
        return { o, p };
      });
      scene.add(g);
      this.machines.push({ id, phase: 3, pace: 1, parts });
    }
    scene.add(this.flow.mesh, lavaBed(w, small));
    const s = sparks(w, small, this.unit, this.flow);
    scene.add(
      smoke(w, this.unit),
      s.points,
      s.halo,
      daylight(w, this.shaft.tone, this.shaft.power),
    );
    this.moods = new Moods(w, this.unit, small);
    scene.add(this.moods.group);
    this.shut(new Set());
    this.hour(11);
  }
  /** Rock that is cut open for whoever looks in from outside is whole again for whoever is in the cavern. */
  private whole(m: THREE.Material) {
    const [was, key] = [m.onBeforeCompile, m.customProgramCacheKey.bind(m)];
    m.onBeforeCompile = (s, r) => {
      was.call(m, s, r);
      s.uniforms.uOut = this.out;
      s.fragmentShader = s.fragmentShader
        .replace(
          "varying vec3 vCut;",
          "varying vec3 vCut;\nuniform float uOut;",
        )
        .replace(
          /if\((dot\(vCut\.xz.*)\) discard;/,
          "if(uOut>fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))))&&($1)) discard;",
        );
    };
    m.customProgramCacheKey = () => `whole ${key()}`;
  }
  /** Where the eye is: in the cavern the rock closes over it. */
  seenFrom(eye: THREE.Vector3) {
    this.out.value = smooth(5, -7, toRock(eye.x, eye.y, eye.z));
    this.moods.far = Math.max(1, eye.length());
  }
  /** Which machines stand still. They let the lava by; only without a catcher does all that hangs on it go dark. */
  shut(
    which: ReadonlySet<string>,
    choked = false,
    byHand: ReadonlySet<string> = new Set(),
  ) {
    this.stopped = which;
    this.byHand = byHand;
    const much = shares(which, choked);
    this.flow.set(much);
    this.glows.draw(much);
  }
  hour(h: number) {
    this.at = h;
    const { weather: w, shaft } = this;
    const up = smooth(5.2, 9, h) * (1 - smooth(16.5, 20.4, h));
    const low = 1 - Math.abs(h - 12.5) / 7.5;
    const a = ((h - 12.5) / 7.5) * 0.36;
    w.sun.value.set(Math.sin(a) * 0.9, 1, 0.12).normalize();
    this.day.position.copy(w.sun.value).multiplyScalar(300);
    shaft.tone.value
      .set("#ff9a52")
      .lerp(new THREE.Color("#ffe9c4"), Math.max(0, Math.min(1, low * 1.8)));
    this.day.color.copy(shaft.tone.value);
    // Lamps are never out down here, and at night the crystals are all the sky there is.
    this.base = {
      ...{ day: 5.2 * up, shaft: up, night: 1 - 0.4 * up },
      ...{ moon: 2.3 + 0.4 * (1 - up), fill: 0.6 + 0.14 * up },
    };
    w.gleam.value.set("#4a6aa8").multiplyScalar(0.8 + 0.2 * up);
    this.mix(0);
  }
  /** The light of the hour, with what the mood makes of it. */
  private mix(dt: number) {
    const { base, moods } = this;
    moods.move(dt, this.t, this.scene.fog as THREE.FogExp2);
    const { day, moon, fill, lamps } = moods.light;
    this.day.intensity = base.day * day;
    this.shaft.power.value = base.shaft * day;
    this.moon.intensity = base.moon * moon;
    this.fill.intensity = base.fill * fill;
    this.weather.night.value = base.night * lamps;
  }
  move(dt: number) {
    this.t += dt;
    this.weather.time.value = this.t;
    this.mix(dt);
    const drives = this.power("engine") * this.flow.power("");
    this.belt += (drives - this.belt) * (1 - Math.exp(-dt * 0.9));
    this.belts.move(dt * 2.2 * LINE * this.belt);
    this.ships.move(this.at, this.t, this.moods.closed);
    if (this.taken !== null)
      this.ships.group.children[this.taken].visible = false;
    this.carts.move(this.t);
    this.flow.move(dt);
    const on = [
      this.flow.heat("fall to dipper-left"),
      this.flow.heat("fall to dipper-right"),
      this.belt,
    ];
    for (const m of this.wheels) m.move(this.t, dt * 2.2, on);
    for (const m of this.machines) {
      const hot = this.power(m.id);
      m.pace += (hot - m.pace) * (1 - Math.exp(-dt * 0.9));
      m.phase += dt * m.pace;
      for (const { o, p } of m.parts) p.move(o, m.phase, this.t);
    }
  }
  /** How well the machine of a place runs: not at all without lava, nor when somebody shut it. */
  power(id: string) {
    if (this.stopped.has(id)) return 0;
    return Math.max(this.flow.power(id), this.byHand.has(id) ? 0.7 : 0);
  }
  /** Which machines have run down. */
  get standing() {
    return this.machines.filter((m) => m.pace < 0.08).map((m) => m.id);
  }
  /** How far the machine of a place has gone, for whoever rides on it. */
  phase(id: string) {
    return this.machines.find((m) => m.id === id)?.phase ?? 0;
  }
  destroy() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const q of [m.material].flat()) q?.dispose();
    });
    this.moon.shadow.dispose();
    for (const p of this.pictures) p.dispose();
    this.glows.texture.dispose();
    this.flow.destroy();
  }
}
export { ROOF };

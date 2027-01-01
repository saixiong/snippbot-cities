/** The canyon with everything in it, and what makes it move. It knows nothing of pages. */
import * as THREE from "three";
import { lightAt, tideAt, type Light } from "./air";
import { clamp, dice, noise, sin, smooth } from "./base";
import { guest } from "./bones";
import { Cloth, glowPicture, type Shine } from "./cloth";
import { basket, bridges, egg, eggline, gangways, ribStreet, ropes, stairs } from "./spans";
import { RUNS, ropeAt } from "./ropes";
import { groupMeshes, Kit, KIT_PARTS, kitMeshes } from "./kit";
import { MARKS, ROCK_WORKERS, taken } from "./prestart";
import { boneStuff, glowStuff, plainStuff, rockStuff, shared, SPAN, windStep } from "./look";
import { drawBody, drawMass, rockGeometry, Strips } from "./mesh";
import type { RockDone, RockJob } from "./rockwork";
import type { KitDone } from "./kitwork";
import type { Body } from "./stone";
import { DEPTH, ROCKS, WIDE } from "./plan";
import { HOMES } from "./homes";
import { fronts } from "./fronts";
import { LANES, type Drawn } from "./lane";
import { farLand } from "./far";

/** Seen from above: how near rock is (the fog piles up there), and how high the fog stands in each basin. */
function pilePicture() {
  const [w, h] = [512, 374];
  const d = new Uint8Array(w * h * 4);
  // How near rock is, mass by mass over only the pixels near it (28 Dec: asking near() at every pixel took about 2 s of
  // the build); the same numbers: the distance to each mass's axis less its radius, at most 34.
  const off = new Float32Array(w * h).fill(34);
  const px = (i: number, j: number): [number, number] => [((i + 0.5) / w - 0.5) * SPAN[0], ((j + 0.5) / h - 0.5) * SPAN[1]];
  for (const k of ROCKS)
    for (const b of k.bodies) {
      if (!(b.lo <= 24 && b.top >= 10)) continue;
      const R = b.r + 34;
      const [i0, i1] = [Math.max(0, Math.floor(((b.x - R) / SPAN[0] + 0.5) * w - 1)), Math.min(w - 1, Math.ceil(((b.x + R) / SPAN[0] + 0.5) * w))];
      const [j0, j1] = [Math.max(0, Math.floor(((b.z - R) / SPAN[1] + 0.5) * h - 1)), Math.min(h - 1, Math.ceil(((b.z + R) / SPAN[1] + 0.5) * h))];
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const [x, z] = px(i, j);
          const d = Math.hypot(x - b.x, z - b.z) - b.r;
          if (d < off[j * w + i]) off[j * w + i] = d;
        }
    }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [x, z] = px(i, j);
      const o = (j * w + i) * 4;
      d[o] = 255 * Math.exp(-Math.max(0, off[j * w + i]) / 11);
      // Basins: nearly level inside, with a steep sill where one meets the next.
      const f = noise(x * 0.0042 + 3.1, z * 0.0052, 0.5) + 0.35 * noise(x * 0.011, z * 0.012, 4.5);
      const rim = smooth(1.15, 0.8, Math.hypot(x / WIDE, z / DEPTH));
      d[o + 1] = 127.5 + 48 * (1 - 2 / (Math.exp(f * 14) + 1)) * rim;
      d[o + 3] = 255;
    }
  const t = new THREE.DataTexture(d, w, h);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const SKY = /* glsl */ `
varying vec3 vDir; uniform vec3 uTop,uMid,uLow,uSun,uSunTo; uniform float uNight,uTime; uniform sampler2D uNoise;
float hash(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
void main(){
  vec3 d=normalize(vDir); float y=d.y;
  vec3 c=mix(uLow,uMid,smoothstep(-.02,.07,y)); c=mix(c,uTop,smoothstep(.03,.4,y));
  float s=max(dot(d,uSunTo),0.);
  c+=uSun*(pow(s,900.)*14.+pow(s,24.)*.28+pow(s,5.)*.13);
  vec2 q=d.xz/max(y+.12,.05);
  float cl=texture2D(uNoise,q*.035+vec2(uTime*.0004,0.)).r*.6+texture2D(uNoise,q*vec2(.05,.13)).g*.5;
  c=mix(c,mix(uLow,uSun*.5+uLow*.6,.35),smoothstep(.58,.8,cl)*.42*smoothstep(.0,.16,y));
  if(uNight>.2){ vec3 g=floor(d*210.); float h=hash(g); vec3 o=fract(d*210.)-.5;
    c+=vec3(.9,.9,1.)*step(.9965,h)*smoothstep(.4,.05,length(o))*uNight*smoothstep(.03,.25,y)*(.5+hash(g+3.)*1.3); }
  gl_FragColor=vec4(c,1.);
}`;

/**
 * The canyon's moods (section 14) as the wind in the cloth and how far the fog's tide stands above or below the hour's:
 * still days; the Gale, when every cable and cloth moves; high fog, when only the crowns stand clear; the Baring, once a
 * year, when the fog sinks lower than it should.
 */
export type Mood = "still" | "gale" | "high" | "baring";
export const MOODS: Record<Mood, { wind: number; tide: number }> = {
  still: { wind: 0.35, tide: 0 },
  gale: { wind: 1.6, tide: 0 },
  // as the rules (zionnel_sky.tide) and the page (page.ts tideAt) have it
  high: { wind: 0.2, tide: 60 },
  baring: { wind: 0.3, tide: -40 },
};
export class World {
  scene = new THREE.Scene();
  s = shared();
  sun = new THREE.DirectionalLight("#fff", 3);
  pile = pilePicture();
  light: Light = lightAt(12);
  /** the hour it is lit as */
  hourNow = 12;
  /** the hour the city lives at, where the light is another's: who is where goes by it, and how high the fog stands */
  private lives: number | null = null;
  stuff;
  private sky;
  cloth: Cloth;
  /** milliseconds each part took to make */
  took: Record<string, number> = {};
  shines: Shine[];
  private tick: ((t: number) => void)[] = [];
  /** what the other lanes drew (lane.ts) */
  drawn: Drawn[] = [];
  /** Settles when the rock is in the scene (it may be made in workers after the constructor returns). */
  ready: Promise<void> = Promise.resolve();
  /** where the camera is, set by the page or the picture script each frame (null: no near detail) */
  eye: THREE.Vector3 | null = null;
  /**
   * How high the fog can stand above the tide at a point: fog.ts's surface, `tide - 4 + h`, at its highest there (its
   * rolls at their top, 24, and its basin from the pile picture). A page that wants a place out of the fog sinks the
   * tide by this much more (in a deep basin the fog stood far above the tide, over homes the tide was under).
   */
  fogOver(x: number, z: number): number {
    const img = this.pile.image as { data: Uint8Array; width: number; height: number };
    const [u, v] = [x / SPAN[0] + 0.5, z / SPAN[1] + 0.5];
    const i = Math.max(0, Math.min(img.width - 1, Math.floor(u * img.width)));
    const j = Math.max(0, Math.min(img.height - 1, Math.floor(v * img.height)));
    const o = (j * img.width + i) * 4;
    const [r, g] = [img.data[o] / 255, img.data[o + 1] / 255];
    const e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5));
    const inside = 1 - smooth(0.36, 0.5, e);
    return -4 + (1 - 0.35) * (20 + 17) + (r * (5 + 9 * 0.7) + (g - 0.5) * 60) * inside;
  }
  /** which way the camera looks, a unit vector (set with `watch`; null: not said) */
  look: THREE.Vector3 | null = null;
  /** The eye and the way it looks, from the camera a page draws with: set before the moves of a frame (life, A30, A32). */
  watch(camera: THREE.Camera) {
    this.eye = camera.position;
    this.look = camera.getWorldDirection(this.look ?? new THREE.Vector3());
  }
  /** the far land beyond the city (far.ts) */
  far: ReturnType<typeof farLand>;
  constructor(public small: boolean) {
    const { scene, s } = this;
    // in the page's clock, with prestart's marks when they come (when the workers were asked, their scripts in, answers)
    this.took["page: World started"] = Math.round(performance.now());
    const marks = () => Object.entries(MARKS).forEach(([k, v]) => (this.took[`page: ${k}`] = v));
    let was = performance.now();
    const took = (what: string) => {
      this.took[what] = Math.round(performance.now() - was);
      was = performance.now();
    };
    this.stuff = { rock: rockStuff(s), bone: boneStuff(s), plain: plainStuff(s), glow: glowStuff(s), egg: new THREE.MeshBasicMaterial({ color: "#ffe9d0", vertexColors: true }) };
    scene.add(this.sun, this.sun.target);
    const c = this.sun.shadow.camera;
    Object.assign(c, { left: -800, right: 800, top: 560, bottom: -460, near: 100, far: 2900 });
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.7;

    took("light");
    // Rock, in parcels, so that what is out of the picture isn't drawn.
    // (Building the rock took 6 to 8 s of the page's 15 on 28 Dec: where workers can be had, up to four make it at once
    // (rockwork.ts) while the page goes on with the rest, and `ready` settles when it is all in the scene.)
    const rockFine = small ? 0.62 : 1;
    const parcels = new Map<string, Body[]>();
    for (const k of ROCKS) {
      const key = `${Math.floor((k.x + WIDE) / 370)},${Math.floor((k.z + DEPTH) / 340)}`;
      parcels.set(key, [...(parcels.get(key) ?? []), ...k.bodies]);
    }
    const here = () => {
      for (const bodies of parcels.values()) {
        const p = new Strips();
        for (const b of bodies) (b.street ? drawBody : drawMass)(p, b, -44, rockFine);
        this.put(rockGeometry(p.arrays()), this.stuff.rock);
      }
    };
    const pre = taken();
    const many = typeof Worker === "undefined" || (globalThis as { ZION_ROCK_HERE?: boolean }).ZION_ROCK_HERE ? 0 : ROCK_WORKERS;
    // started at the top of the page if it imported prestart.ts first; any not needed are let go
    // the rock workers' answers from prestart.ts, if they drew for the same fineness
    const preRocks = many && pre.rocks.length && pre.small === small ? pre.rocks : null;
    // the kit workers' answers from prestart.ts, if they drew for the same `small` (any others are left to finish unheard)
    const preKits = many && pre.kits.length && pre.small === small ? pre.kits : null;
    // (28 Dec: the bridges and the homes' fronts took 3 to 5 s more: one worker draws those meanwhile, kitwork.ts.)
    // one worker to each part (kitwork.ts KIT_PARTS), their results put together as one
    const kitsAway: Promise<KitDone> | null = many
      ? Promise.all(
          preKits ??
            KIT_PARTS.map(
              (part) =>
                new Promise<KitDone>((done, fail) => {
                  const w = new Worker(new URL("./kitwork.ts", import.meta.url), { type: "module" });
                  w.onmessage = (e: MessageEvent<KitDone>) => (w.terminate(), done(e.data));
                  w.onerror = (e) => (w.terminate(), fail(e));
                  w.postMessage({ part, small });
                }),
            ),
        ).then((all) => ({
          kits: all.flatMap((d) => d.kits),
          lamps: all.flatMap((d) => d.lamps),
          ms: Math.max(...all.map((d) => d.ms)),
          came: Math.max(...all.map((d) => d.came)),
          loaded: Math.max(...all.map((d) => d.loaded)),
          meshes: all.flatMap((d) => d.meshes),
        }))
      : null;
    if (!many) {
      here();
      this.ready = Promise.resolve();
    } else {
      // the parcels shared out by how many bodies they hold, the biggest first, each to the least loaded worker
      const jobs: RockJob[] = Array.from({ length: many }, () => ({ parcels: [], fine: rockFine }));
      const load = new Array(many).fill(0);
      for (const [key, bodies] of [...parcels].sort((p, q) => q[1].length - p[1].length)) {
        const w = load.indexOf(Math.min(...load));
        jobs[w].parcels.push({ key, bodies });
        load[w] += bodies.length;
      }
      const t0 = performance.now();
      this.ready = Promise.all(
        preRocks ??
        jobs.map(
          (job) =>
            new Promise<RockDone>((done, fail) => {
              const w = new Worker(new URL("./rockwork.ts", import.meta.url), { type: "module" });
              w.onmessage = (e: MessageEvent<RockDone>) => (w.terminate(), done(e.data));
              w.onerror = (e) => (w.terminate(), fail(e));
              w.postMessage(job);
            }),
        ),
      ).then(
        (all) => {
          for (const { parcels: got } of all) for (const { a } of got) this.put(rockGeometry(a), this.stuff.rock);
          this.took["rock in workers"] = Math.round(performance.now() - t0);
          this.took["rock drawing per worker"] = Math.max(...all.map((d) => d.ms ?? 0));
        },
        // a worker that can't start (no module workers): the rock made here after all
        () => here(),
      );
    }
    took("rock");

    const lamps: Shine[] = [];
    // the skeleton here, or from the kit worker of that part
    if (!kitsAway) scene.add(guest(this.stuff.bone, this.stuff.plain, this.stuff.glow, small, lamps));
    took("guest");

    this.cloth = new Cloth(s, this.sun, small);
    s.tents.value = this.cloth.tints;
    scene.add(this.cloth.group);
    took("cloth");
    for (const [k, v] of Object.entries(this.cloth.took)) this.took[`cloth ${k}`] = v;
    // The rim and egg cables always; the guys and stays of each parcel only near to, where one can tell them apart. Far
    // off, hundreds of thin lines crossing at every angle were a tangle (lead's review, 27 Dec).
    const main = new Kit();
    const fine = new Map<string, { k: Kit; x: number; z: number }>();
    ropes((rope) => {
      if (rope.kind === "rim" || rope.kind === "egg") return main;
      const [x, z] = [(rope.a[0] + rope.b[0]) / 2, (rope.a[2] + rope.b[2]) / 2];
      const [i, j] = [Math.floor((x + WIDE) / 370), Math.floor((z + DEPTH) / 340)];
      const key = `${i},${j}`;
      let c = fine.get(key);
      if (!c) fine.set(key, (c = { k: new Kit(), x: (i + 0.5) * 370 - WIDE, z: (j + 0.5) * 340 - DEPTH }));
      return c.k;
    }, small);
    this.kit(main);
    for (const c of fine.values()) {
      const g = c.k.meshes({ plain: this.stuff.plain, glow: this.stuff.glow } as never);
      g.traverse((o) => ((o as THREE.Mesh).receiveShadow = true));
      g.position.set(-c.x, -120, -c.z);
      const near_ = new THREE.Group().add(g);
      const lod = new THREE.LOD();
      lod.addLevel(near_, 0);
      lod.addLevel(new THREE.Object3D(), small ? 480 : 720);
      lod.position.set(c.x, 120, c.z);
      scene.add(lod);
    }
    took("ropes");
    // The bridges and the homes of the five callings, each by its outline (homes.ts, fronts.ts): here, or from the
    // worker started above (its lamps join the shines when it is back).
    const drawKits = () => {
      const b = new Kit();
      bridges(b, lamps);
      stairs(b);
      gangways(b);
      ribStreet(b, lamps);
      eggline(b, lamps);
      this.kit(b);
      const fr = new Kit();
      const frGlow = new Kit();
      fronts(fr, frGlow, lamps, HOMES);
      this.kit(fr);
      this.kit(frGlow);
    };
    if (!kitsAway) drawKits();
    took("bridges and homes");
    // The other lanes: rooms and life (lane.ts).
    for (const f of LANES) {
      const d = f({ small, s: s as never, stuff: this.stuff, homes: HOMES, lamps });
      scene.add(d.group);
      this.drawn.push(d);
      took(`lane ${this.drawn.length}`);
    }
    this.shines = [...this.cloth.shines, ...lamps];
    s.glows.value = glowPicture(this.shines);
    if (kitsAway) {
      const t1 = performance.now();
      const back = kitsAway.then(
        (d) => {
          const th = performance.now();
          for (const a of d.kits) {
            const g = kitMeshes(a, { plain: this.stuff.plain, glow: this.stuff.glow } as never);
            g.traverse((o) => ((o as THREE.Mesh).receiveShadow = true));
            scene.add(g);
          }
          scene.add(groupMeshes(d.meshes, { bone: this.stuff.bone, plain: this.stuff.plain, glow: this.stuff.glow }));
          for (const l of d.lamps) this.shines.push({ x: l.x, y: l.y, z: l.z, r: l.r, colour: new THREE.Color(l.c[0], l.c[1], l.c[2]), power: l.power });
          this.took["kits put"] = Math.round(performance.now() - th);
          const tg = performance.now();
          s.glows.value = glowPicture(this.shines);
          this.took["glow picture again"] = Math.round(performance.now() - tg);
          this.took["bridges and homes in a worker"] = Math.round(performance.now() - t1);
          this.took["their drawing"] = d.ms;
          this.took["kit worker got its job at"] = d.came;
          this.took["kit workers loaded at"] = d.loaded;
        },
        // no module worker after all: drawn here, their lamps with the rest
        () => {
          drawKits();
          scene.add(guest(this.stuff.bone, this.stuff.plain, this.stuff.glow, small, lamps));
          this.shines = [...this.cloth.shines, ...lamps];
          s.glows.value = glowPicture(this.shines);
        },
      );
      this.ready = Promise.all([this.ready, back]).then(() => undefined);
    }
    this.eggs();
    took("eggs");
    this.ready = this.ready.then(() => {
      marks();
      this.took["page: World ready"] = Math.round(performance.now());
    });

    this.sky = {
      ...{ uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() } },
      ...{ uSun: { value: new THREE.Color() }, uSunTo: s.sunAt, uNight: s.night, uTime: s.time, uNoise: s.noise },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(5200, 32, 20),
      new THREE.ShaderMaterial({
        ...{ uniforms: this.sky, side: THREE.BackSide, depthWrite: false, depthTest: false, fragmentShader: SKY },
        vertexShader: "varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position.z=gl_Position.w*.999999; }",
      }),
    );
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    scene.add(dome);
    this.far = farLand(small);
    took("far land");
    scene.add(this.far.group);
    this.hour(12);
    took("first hour");
  }
  /** Baskets on the eggline: some hundred, each with its bell, all in motion. */
  private eggs() {
    const many = RUNS.map((r) => Math.max(1, Math.round(Math.hypot(r.rope.b[0] - r.rope.a[0], r.rope.b[2] - r.rope.a[2]) / 38)));
    const total = many.reduce((a, b) => a + b, 0);
    const make = (draw: (k: Kit) => void, n: number) => {
      const k = new Kit();
      draw(k);
      return k.meshes({ plain: this.stuff.plain, glow: this.stuff.egg } as never).children.map((m) => {
        const o = new THREE.InstancedMesh((m as THREE.Mesh).geometry, (m as THREE.Mesh).material as THREE.Material, n);
        o.frustumCulled = false;
        this.scene.add(o);
        return o;
      });
    };
    const full = make((k) => basket(k, "eggs"), total);
    const shell = make((k) => basket(k, "shell"), total);
    const eggs = make(egg, total);
    const c = new THREE.Color();
    const TINT = ["#ffb060", "#7fa4ff", "#cfe9f2", "#e8f0ff", "#f0d8a0"];
    const m = new THREE.Matrix4();
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    let n = 0;
    const list = RUNS.flatMap((r, i) => Array.from({ length: many[i] }, (_, j) => ({ r, at: j / many[i], n: n++, len: Math.hypot(r.rope.b[0] - r.rope.a[0], r.rope.b[2] - r.rope.a[2]) })));
    for (const e of list) for (const o of eggs) o.setColorAt(e.n, c.set(TINT[Math.floor(dice(e.n * 3.7) ** 1.6 * 5)]));
    this.tick.push((t) => {
      for (const e of list) {
        // a cut leg's baskets hang still where they were when it was cut
        const leg = e.r.id.split(" ")[1];
        const c0 = this.cutAt.get(leg);
        const p = ropeAt(e.r.rope, (e.at + ((c0 ?? t) * 4.2) / e.len) % 1);
        const swing = sin(t * 1.7 + e.n) * 0.07;
        m.makeRotationZ(swing).setPosition(...p);
        const has = e.r.load === "eggs" || e.r.load === "still";
        for (const o of full) o.setMatrixAt(e.n, has ? m : none);
        for (const o of eggs) o.setMatrixAt(e.n, has ? m : none);
        for (const o of shell) o.setMatrixAt(e.n, has ? none : m);
      }
      for (const o of [...full, ...eggs, ...shell]) o.instanceMatrix.needsUpdate = true;
    });
  }
  put(g: THREE.BufferGeometry, m: THREE.Material, shade = true) {
    const o = new THREE.Mesh(g, m);
    o.castShadow = shade;
    o.receiveShadow = true;
    this.scene.add(o);
    return o;
  }
  kit(k: Kit, plain: THREE.Material = this.stuff.plain) {
    const g = k.meshes({ plain, glow: this.stuff.glow } as never);
    g.traverse((o) => ((o as THREE.Mesh).receiveShadow = true));
    this.scene.add(g);
    return g;
  }
  /** Sun, tide and colours of an hour. */
  /**
   * Cut an eggline leg (`from-to` of two stop ids, as in ropes.ts LEGS) or mend it: while it is cut its baskets hang
   * still where they were (the page draws the hanging end; the rules feel the cut).
   */
  cut(leg: string, on: boolean) {
    if (on && !this.cutAt.has(leg)) this.cutAt.set(leg, this.s.time.value);
    if (!on) this.cutAt.delete(leg);
  }
  private cutAt = new Map<string, number>();
  /** The canyon's mood (section 14): still, the Gale, high fog, the Baring. */
  moodNow: Mood = "still";
  /** the wind the mood asks for; the wind itself comes round to it over a few seconds (`move`) */
  private windTo = MOODS.still.wind;
  mood(m: Mood) {
    this.moodNow = m;
    this.windTo = MOODS[m].wind;
    // before anything has moved there is nothing to come round from
    if (this.s.time.value === 0) this.s.wind.value = this.windTo;
    this.hour(this.hourNow);
  }
  live(h: number) {
    if (h === this.lives) return;
    this.lives = h;
    this.s.tide.value = tideAt(h, MOODS[this.moodNow].tide);
  }
  hour(h: number, more = 0) {
    this.hourNow = h;
    const l = (this.light = lightAt(h));
    const { s } = this;
    s.sunAt.value.copy(l.sunAt);
    s.night.value = l.night;
    s.tide.value = tideAt(this.lives ?? h, more + MOODS[this.moodNow].tide);
    s.sky.value.copy(l.mid).lerp(l.top, 0.35).multiplyScalar(l.fill * 0.85);
    s.bounce.value.set("#ff7a48").multiplyScalar(l.bounce * 0.42);
    s.fogUp.value.copy(l.fogLit).multiplyScalar(0.5 * (0.35 + 0.65 * clamp(1 - l.night)));
    this.sun.color.copy(l.sun);
    this.sun.intensity = l.power;
    this.sun.position.copy(l.sunAt).multiplyScalar(1500).add(new THREE.Vector3(0, 90, 0));
    this.sun.target.position.set(0, 90, 0);
    this.sky.uTop.value.copy(l.top);
    this.sky.uMid.value.copy(l.mid);
    this.sky.uLow.value.copy(l.low);
    this.sky.uSun.value.copy(l.sun).multiplyScalar(l.night > 0.9 ? 0.12 : 1);
    this.far.hour(l);
    for (const d of this.drawn) d.hour?.(h);
  }
  move(dt: number) {
    const { s } = this;
    // the wind eases to the mood's in about three seconds, and is added up into windT (A37)
    ({ wind: s.wind.value, windT: s.windT.value } = windStep(s.wind.value, this.windTo, s.windT.value, dt));
    this.s.time.value += dt;
    for (const f of this.tick) f(this.s.time.value);
    for (const d of this.drawn) d.tick?.(this.s.time.value, this.lives ?? this.hourNow, this.eye, this.look);
  }
}

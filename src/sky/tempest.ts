/**
 * The weather as one sees it, and the Stormglass that keeps it off. The city's rules decide what the
 * weather is and whether the force field is up; this only draws it. What the field holds off (storm,
 * lightning and snow) is not drawn inside it. Plain rain comes through, as it does by the rules.
 */
import * as THREE from "three";
import { Clouds, type Puff } from "./air";
import { GOLD, PALE } from "./city";
import { Glass } from "./glass";
import { Kit, type V3 } from "./kit";
import { CASTLE, dice, KEEP_TOP, LANDMARKS, smooth } from "./plan";
import type { Stuffs, Weather } from "./stuff";
import type { SkyWeather } from "./types";

/** The field round the whole city, with its small rocks, the whale and the balloons in it. */
export const FIELD = {
  at: new THREE.Vector3(0, 15, -10),
  r: new THREE.Vector3(178, 150, 165),
} as const;
export const GLASS: V3 = [CASTLE[0], KEEP_TOP[1] + 9, CASTLE[1] - 3];
/** How dark the sky is, by the weather. */
const GLOOM: Record<SkyWeather, number> = {
  clear: 0,
  cloud: 0.38,
  rain: 0.58,
  storm: 1,
  snow: 0.62,
};
const GAP = 5; // seconds from one flash to the next, at the least
const IN = `uniform vec3 uFieldAt,uFieldR; uniform float uHold; bool kept(vec3 p){ return uHold>.5 && length((p-uFieldAt)/uFieldR)<1.; }`;

/** Rain or snow in a box that goes with whoever looks, or stands over the city. */
class Falling {
  mesh: THREE.LineSegments | THREE.Points;
  u = {
    uAt: { value: new THREE.Vector3() },
    uBox: { value: new THREE.Vector3() },
    uGone: { value: new THREE.Vector3() },
    uLean: { value: new THREE.Vector3() },
    uShow: { value: 0 },
    uSize: { value: 1 },
    uTime: { value: 0 },
    uHold: { value: 0 },
    uFieldAt: { value: FIELD.at },
    uFieldR: { value: FIELD.r },
  };
  constructor(
    many: number,
    box: V3,
    flakes: boolean,
    private speed: number,
    long: number,
  ) {
    this.u.uBox.value.set(...box);
    const n = flakes ? many : many * 2;
    const [seed, end] = [new Float32Array(n * 3), new Float32Array(n)];
    for (let i = 0; i < n; i++) {
      const k = flakes ? i : i >> 1;
      seed.set(
        [dice(k * 1.31 + 0.7), dice(k * 2.17 + 3.1), dice(k * 3.77 + 9.2)],
        i * 3,
      );
      end[i] = flakes ? dice(k * 5.1) : i % 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(seed, 3));
    g.setAttribute("end", new THREE.BufferAttribute(end, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...this.u, uLong: { value: long } },
      vertexShader: `attribute float end; uniform vec3 uAt,uBox,uGone,uLean; uniform float uLong,uSize,uTime; varying vec3 vAt; varying float vA;
        void main(){
          vec3 p=position*uBox+uGone;
          ${flakes ? "p.x+=sin(uTime*.9+end*40.)*1.6; p.z+=cos(uTime*.7+end*63.)*1.4;" : ""}
          p=mod(p-uAt+.5*uBox,uBox)-.5*uBox+uAt;
          ${flakes ? "" : "p-=uLean*uLong*end;"}
          vAt=p; vec4 v=viewMatrix*vec4(p,1.);
          vec3 off=abs(p-uAt)/(.5*uBox); vA=smoothstep(1.,.7,max(off.x,max(off.y,off.z)))*smoothstep(1.5,7.,-v.z);
          ${flakes ? "gl_PointSize=clamp(uSize*(.6+end)/max(1.,-v.z),1.4,22.);" : "vA*=mix(1.,.15,end);"}
          gl_Position=projectionMatrix*v; }`,
      fragmentShader: `${IN} uniform float uShow; varying vec3 vAt; varying float vA;
        void main(){ if(kept(vAt)) discard; float a=vA*uShow;
          ${flakes ? "float d=length(gl_PointCoord-.5); a*=smoothstep(.5,.15,d);" : ""}
          if(a<.004) discard; gl_FragColor=vec4(${flakes ? "1.,1.,1.,a*.9" : ".72,.82,1.,a*.5"}); }`,
    });
    this.mesh = flakes ? new THREE.Points(g, m) : new THREE.LineSegments(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
  }
  move(dt: number, at: THREE.Vector3, lean: THREE.Vector3, tall: number) {
    const { u } = this;
    u.uAt.value.copy(at);
    u.uLean.value.copy(lean);
    u.uTime.value += dt;
    const g = u.uGone.value.addScaledVector(lean, this.speed * dt);
    const b = u.uBox.value;
    g.set(g.x % b.x, g.y % b.y, g.z % b.z);
    u.uSize.value = tall;
    this.mesh.visible = u.uShow.value > 0.01;
  }
}

export class Tempest {
  group = new THREE.Group();
  gloom = 0;
  flash = 0;
  /** how far the field has opened, 0 to 1 */
  up = 0;
  bolts = 0;
  private kind: SkyWeather = "clear";
  private on = false;
  private charge = 50;
  private rain: Falling[];
  private snow: Falling[];
  private dark: Clouds;
  private pane: Glass;
  private field: Glass["mesh"];
  private beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private glass = new THREE.Group();
  private rings: THREE.Object3D[] = [];
  private shine = new THREE.MeshBasicMaterial({ vertexColors: true });
  private bolt: THREE.Mesh | null = null;
  private spark = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.2, 3.6, 5.2),
    transparent: true,
    fog: false,
  });
  private age = 9;
  private next = 1.5;
  private hits: THREE.Vector4[] = Array.from(
    { length: 4 },
    () => new THREE.Vector4(0, 0, 0, -99),
  );
  private t = 0;
  private n = 0;

  constructor(
    private w: Weather,
    mats: Stuffs,
    tex: THREE.Texture,
    small: boolean,
  ) {
    const few = small ? 0.5 : 1;
    this.rain = [
      new Falling(5200 * few, [110, 80, 110], false, 62, 1.9),
      new Falling(9000 * few, [330, 250, 330], false, 95, 6.5),
    ];
    this.snow = [
      new Falling(4200 * few, [90, 64, 90], true, 5.5, 0),
      new Falling(9000 * few, [330, 250, 330], true, 11, 0),
    ];
    // Dark cloud that rolls in over the city.
    const list = Array.from({ length: 64 }, (_, i): Puff => {
      const a = i * 2.399;
      const r = 90 + dice(i * 3) * 230;
      return {
        x: Math.sin(a) * r,
        y: 176 + dice(i * 7) * 34,
        z: Math.cos(a) * r - 20,
        size: 90 + dice(i * 5) * 70,
        alpha: 0,
        kind: i % 4,
        spin: dice(i) * 0.6,
      };
    });
    this.dark = new Clouds(
      {
        ...w,
        lit: { value: new THREE.Color("#69748c") },
        dim: { value: new THREE.Color("#262d3f") },
      },
      list,
      tex,
      4,
    );

    // The field: one clear dome of glass round the whole city (`glass.ts`).
    this.pane = new Glass(FIELD.at, FIELD.r, w, this.hits, small);
    this.field = this.pane.mesh;
    const u = this.field.material.uniforms;
    const add = {
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    } as const;

    // The Stormglass over the highest tower.
    const crystal = new Kit();
    crystal.lathe(
      "glow",
      0,
      -5,
      0,
      [
        [0, 0],
        [2.5, 4],
        [2, 7],
        [0, 11],
      ],
      6,
      ["#59dcd8", "#a8fff6", "#e6fffb"],
    );
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      crystal.lathe(
        "glow",
        Math.sin(a) * 4,
        -1.4 + (i % 2) * 1.6,
        Math.cos(a) * 4,
        [
          [0, 0],
          [0.5, 0.9],
          [0, 2.3],
        ],
        4,
        "#8df0e4",
      );
    }
    this.glass.add(
      crystal.meshes(
        Object.fromEntries(
          Object.keys(mats).map((x) => [x, this.shine]),
        ) as unknown as Stuffs,
      ),
    );
    for (const [r, thick, col] of [
      [4.9, 0.22, GOLD],
      [5.8, 0.17, PALE],
      [6.6, 0.14, GOLD],
    ] as const) {
      const q = new Kit();
      q.hoop("gold", 0, 0, 0, r, thick, col, false, 48);
      for (let i = 0; i < 3; i++)
        q.ball(
          "glow",
          Math.sin(i * 2.1) * r,
          0,
          Math.cos(i * 2.1) * r,
          0.4,
          "#c9fff8",
          8,
        );
      const ring = q.meshes(mats);
      this.rings.push(ring);
      this.glass.add(ring);
    }
    this.glass.position.set(...GLASS);
    // Its light goes up and is lost in the air: it is no line that ends on the field.
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.6, 1, 20, 1, true),
      new THREE.ShaderMaterial({
        ...add,
        uniforms: { uTime: u.uTime, uUp: u.uUp },
        vertexShader:
          "varying vec2 vUv; varying vec3 vN,vE; void main(){ vUv=uv; vN=normalMatrix*normal; vec4 v=modelViewMatrix*vec4(position,1.); vE=-v.xyz; gl_Position=projectionMatrix*v; }",
        fragmentShader:
          "uniform float uTime,uUp; varying vec2 vUv; varying vec3 vN,vE; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vE))),1.5); float left=max(0.,1.-vUv.y), up=left*left*left; gl_FragColor=vec4(vec3(.4,1.,.95)*f*uUp*up*(.42+.18*sin(vUv.y*30.-uTime*9.)),1.); }",
      }),
    );
    const top = FIELD.at.y + FIELD.r.y;
    this.beam.scale.y = top - GLASS[1] - 5;
    this.beam.position.set(GLASS[0], (top + GLASS[1] + 5) / 2, GLASS[2]);
    this.group.add(
      ...[...this.rain, ...this.snow].map((x) => x.mesh),
      this.dark.mesh,
      this.field,
      this.beam,
      this.glass,
    );
  }

  set(kind: SkyWeather, field: { on: boolean; charge: number }) {
    this.kind = kind;
    this.on = field.on && field.charge > 0;
    this.charge = field.charge / 100;
  }
  /** What falls on the roofs of the city itself. */
  private get lets() {
    return !this.on;
  }
  /** `calm`: for those who asked for less motion. It is all there, but nothing flashes. */
  move(
    dt: number,
    camera: THREE.PerspectiveCamera,
    tall: number,
    calm = false,
  ) {
    this.t += dt;
    const { kind } = this;
    const to = (was: number, want: number, pace: number) =>
      calm ? want : was + (want - was) * (1 - Math.exp(-dt * pace));
    this.gloom = to(this.gloom, GLOOM[kind], 0.9);
    if (Math.abs(this.gloom - GLOOM[kind]) < 0.004) this.gloom = GLOOM[kind];
    const open = this.on ? 1 : 0;
    this.up = calm
      ? open
      : Math.min(1, Math.max(0, this.up + (open ? dt * 0.38 : -dt * 0.6)));
    const white = kind === "snow" && this.lets ? 1 : 0;
    this.w.snow.value = to(this.w.snow.value, white, white ? 0.28 : 0.12);
    if (this.w.snow.value < 0.002) this.w.snow.value = 0;

    const eye = camera.position;
    const look = camera.getWorldDirection(new THREE.Vector3());
    const wind = kind === "storm" ? 0.34 : 0.1;
    const lean = new THREE.Vector3(wind, -1, wind * 0.3).normalize();
    const drift = new THREE.Vector3(0.28, -1, 0.12).normalize();
    // Rain passes through the field. What a storm brings does not.
    const wet = kind === "rain" ? 0.75 : kind === "storm" ? 1 : 0;
    this.rain.forEach((f, i) => {
      f.u.uShow.value = to(f.u.uShow.value, wet * (i ? 0.55 : 0.8), 1.5);
      f.u.uHold.value = kind !== "rain" && this.up > 0.5 ? 1 : 0;
      f.move(
        dt,
        i ? FIELD.at : eye.clone().addScaledVector(look, 42),
        lean,
        tall,
      );
    });
    this.snow.forEach((f, i) => {
      f.u.uShow.value = to(f.u.uShow.value, kind === "snow" ? 1 : 0, 1.2);
      f.u.uHold.value = this.up > 0.5 ? 1 : 0;
      f.move(
        dt,
        i ? FIELD.at : eye.clone().addScaledVector(look, 34),
        drift,
        tall * (i ? 0.8 : 0.22),
      );
    });
    const heavy = smooth(0.4, 1, this.gloom);
    // Looked at from over it, it would hide the city.
    const under = 1 - smooth(150, 185, eye.y);
    for (const p of this.dark.list) {
      p.alpha = heavy * 0.8 * under;
      p.spin += dt * 0.01;
    }
    this.dark.mesh.visible = heavy * under > 0.01;
    if (this.dark.mesh.visible) this.dark.draw(eye);

    const u = this.field.material.uniforms;
    u.uTime.value = this.t;
    u.uUp.value = this.up;
    u.uCharge.value = this.charge;
    u.uGloom.value = this.gloom;
    this.pane.calm = calm;
    this.beam.visible = this.up > 0.001;
    this.field.visible = this.beam.visible && !this.bare;
    // Nearly empty, the crystal itself turns amber: the field is too clear to say so.
    const bright =
      0.35 + this.charge * 0.75 + this.up * (0.6 + 0.15 * Math.sin(this.t * 2));
    const low = 1 - smooth(0.1, 0.35, this.charge);
    this.shine.color.setRGB(
      bright * (1 + low * 0.9),
      bright * (1 - low * 0.35),
      bright * (1 - low * 0.75),
    );
    this.glass.position.y =
      GLASS[1] + (calm ? 0 : Math.sin(this.t * 0.7) * 0.6);
    this.glass.children[0].rotation.y = calm ? 0.4 : this.t * 0.3;
    this.rings.forEach((r, i) => {
      const a = calm
        ? i
        : this.t * (0.25 + this.up * 0.5) * (i % 2 ? -1 : 1) + i;
      r.rotation.set(Math.sin(a) * 0.5 + i * 0.5, a, Math.cos(a * 0.8) * 0.5);
    });

    this.age += dt;
    this.flash = calm ? 0 : Math.exp(-this.age * 5.5) * 0.85;
    this.spark.opacity = Math.max(0, 1 - this.age * 2.2);
    if (this.bolt) this.bolt.visible = this.spark.opacity > 0.01;
    if (kind !== "storm" || calm) return;
    this.next -= dt;
    if (this.next <= 0) this.strike();
  }
  /** For checks: the field is up, but the glass that shows it isn't drawn. */
  showGlass(on: boolean) {
    this.bare = !on;
    this.field.visible = on && this.up > 0.001;
  }
  private bare = false;
  /** One flash of lightning: into the city, or on the field where there is one. */
  strike() {
    const n = ++this.n;
    this.bolts++;
    this.age = 0;
    this.next = GAP + dice(n * 7.7) * 6;
    const held = this.up > 0.6;
    const a = dice(n * 3.3) * Math.PI * 2;
    let foot: V3;
    if (held) {
      const h = 0.35 + dice(n * 5.9) * 0.45;
      const r = Math.sqrt(1 - h * h);
      foot = [
        FIELD.at.x + Math.sin(a) * r * FIELD.r.x,
        FIELD.at.y + h * FIELD.r.y,
        FIELD.at.z + Math.cos(a) * r * FIELD.r.z,
      ];
      this.hits[n % 4].set(
        foot[0] - FIELD.at.x,
        foot[1] - FIELD.at.y,
        foot[2] - FIELD.at.z,
        this.t,
      );
    } else if (n % 3 === 0) foot = [CASTLE[0], KEEP_TOP[1] + 2, CASTLE[1] - 3];
    else {
      const l = LANDMARKS[Math.floor(dice(n * 1.9) * LANDMARKS.length)];
      foot = [l.x, 14 + l.high + l.spire, l.z];
    }
    const top: V3 = [
      foot[0] * 1.15 + (dice(n) - 0.5) * 60,
      foot[1] + 95,
      foot[2] * 1.15 + (dice(n * 2) - 0.5) * 60,
    ];
    const k = new Kit();
    const run = (from: V3, to: V3, many: number, r: number, wild: number) => {
      const pts = Array.from({ length: many + 1 }, (_, i): V3 => {
        const f = i / many;
        const off = i && i < many ? wild : 0;
        const at = (j: number) =>
          from[j] +
          (to[j] - from[j]) * f +
          (dice(n * 13 + i * 3 + j + many) - 0.5) * off;
        return [at(0), at(1), at(2)];
      });
      k.tube(
        "glow",
        pts,
        pts.map((_, i) => r * (1 - (i / many) * 0.55)),
        "#ffffff",
        4,
      );
      return pts;
    };
    const main = run(top, foot, 13, 0.75, 13);
    for (const i of [3, 6, 8]) {
      const p = main[i];
      run(
        p,
        [
          p[0] + (dice(n + i) - 0.5) * 60,
          p[1] - 22 - dice(i * n) * 20,
          p[2] + (dice(n * 2 + i) - 0.5) * 60,
        ],
        6,
        0.36,
        8,
      );
    }
    this.bolt?.geometry.dispose();
    this.bolt?.removeFromParent();
    this.bolt = k.meshes(
      Object.fromEntries([["glow", this.spark]]) as unknown as Stuffs,
    ).children[0] as THREE.Mesh;
    this.bolt.castShadow = false;
    this.bolt.renderOrder = 10;
    this.group.add(this.bolt);
  }
  /** For checks: what is drawn now. */
  shows() {
    return {
      kind: this.kind,
      gloom: this.gloom,
      rain: this.rain[1].u.uShow.value,
      snow: this.snow[1].u.uShow.value,
      lies: this.w.snow.value,
      field: this.up,
      bolts: this.bolts,
    };
  }
  destroy() {
    this.shine.dispose();
    this.spark.dispose();
  }
}

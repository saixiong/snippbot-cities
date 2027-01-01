/**
 * The moods of the mountain, as one sees them: a surge of lava, ash, gas out of the bed, a quake, the hole closed.
 * Each comes up slowly and goes the same way, and two can be seen at once while one takes over from the other.
 */
import * as THREE from "three";
import { clamp, dice, mix, smooth } from "./base";
import { Kit } from "./kit";
import { BED, ground, hole, rim, ROOF, SHAFT } from "./stone";
import { cutaway, HASH, stuffs, type Weather } from "./stuff";
import type { DeepMood } from "./types";

const TAU = Math.PI * 2;
export const MOODS: readonly DeepMood[] = [
  ...(["calm", "surge", "ash", "gas", "quake", "closed"] as const),
];
/** How long a mood takes to come up. */
const COMES = 3.2;
/** What the light of the city is multiplied by, and the haze in it. */
export interface MoodLight {
  /** daylight through the hole */
  day: number;
  /** the crystals */
  moon: number;
  fill: number;
  lamps: number;
}

/** Points that go up or down by themselves. `own`: where in its way it is, how fast, how far, how big. */
const drift = (
  many: number,
  put: (i: number) => { at: number[]; own: number[] },
  uniforms: Record<string, { value: unknown }>,
  [vertex, fragment]: [string, string],
  add: boolean,
) => {
  const [pos, own] = [new Float32Array(many * 3), new Float32Array(many * 4)];
  for (let i = 0; i < many; i++) {
    const p = put(i);
    pos.set(p.at, i * 3);
    own.set(p.own, i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("own", new THREE.BufferAttribute(own, 4));
  const m = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      ...{ transparent: true, depthWrite: false, uniforms },
      ...(add ? { blending: THREE.AdditiveBlending } : {}),
      vertexShader: `attribute vec4 own; uniform float uTime,uUnit,uOn; varying float vA,vS; void main(){ vec3 p=position; vS=own.x; ${vertex} }`,
      fragmentShader: `uniform float uTime,uOn; varying float vA,vS;${HASH} void main(){ vec2 q=gl_PointCoord-.5; ${fragment}
        #include <colorspace_fragment>
      }`,
    }),
  );
  m.frustumCulled = false;
  m.visible = false;
  return m;
};
const SEEN = `vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v;`;

export class Moods {
  group = new THREE.Group();
  /** how far the eye is shaken now; whoever holds the camera may add it, or not */
  shake = new THREE.Vector3();
  /** less motion: the lamps still flicker and dust still falls, but nothing else moves */
  less = false;
  /** how far the eye is from the middle of the city */
  far = 200;
  light: MoodLight = { day: 1, moon: 1, fill: 1, lamps: 1 };
  private on = Object.fromEntries(MOODS.map((m) => [m, 0])) as Record<
    DeepMood,
    number
  >;
  private now: DeepMood = "calm";
  private shown: Partial<
    Record<DeepMood, { o: THREE.Object3D; on: { value: number } }>
  > = {};
  private lid = new THREE.Group();
  private leaves: THREE.Object3D[] = [];
  private grey = new THREE.Color();

  constructor(
    private w: Weather,
    unit: { value: number },
    small: boolean,
  ) {
    const many = small ? 0.45 : 1;
    const uniforms = () => ({
      ...{ uTime: w.time, uUnit: unit, uOn: { value: 0 } },
    });
    const keep = (
      mood: DeepMood,
      u: { uOn: { value: number } },
      o: THREE.Object3D,
      order: number,
    ) => {
      o.renderOrder = order;
      this.shown[mood] = { o, on: u.uOn };
      this.group.add(o);
    };
    {
      // Embers thrown out of the fall, and up from the bed.
      const u = uniforms();
      keep(
        "surge",
        u,
        drift(
          Math.round(2600 * many),
          (i) => {
            const a = dice(i * 1.7) * TAU;
            const low = i % 3 === 0;
            const r = low ? 12 + dice(i * 2.3) * 22 : 2.5;
            return {
              at: [
                Math.sin(a) * r,
                low ? BED : mix(-40, ROOF, dice(i * 5.1)),
                Math.cos(a) * r,
              ],
              own: [
                dice(i * 9.1),
                0.16 + dice(i * 3.7) * 0.22,
                low ? 90 : 9 + dice(i * 6.1) * 15,
                0.7 + dice(i * 8.3) * 1.5,
              ],
            };
          },
          u,
          [
            // Sideways out of the fall, then down in a bow; those of the bed go up.
            `float life=fract(uTime*own.y+own.x); vec2 out_=normalize(p.xz+.0001);
             if(own.z>60.) p.y+=life*own.z; else { p.xz+=out_*life*own.z; p.y+=life*7.-life*life*30.; }
             vA=smoothstep(0.,.08,life)*(1.-life)*uOn; ${SEEN} gl_PointSize=clamp(uUnit*own.w*.17/max(1.,-v.z),2.4,12.);`,
            `float a=smoothstep(.5,.05,length(q))*vA; gl_FragColor=vec4(vec3(1.,.55,.18)*a*1.8,1.);`,
          ],
          true,
        ),
        5,
      );
    }
    {
      // Flakes of ash, everywhere under the roof.
      const u = uniforms();
      keep(
        "ash",
        u,
        drift(
          Math.round(5200 * many),
          (i) => {
            const a = dice(i * 1.31) * TAU;
            const r = Math.sqrt(dice(i * 2.77)) * 150;
            return {
              at: [Math.sin(a) * r, 128, Math.cos(a) * r],
              own: [
                dice(i * 5.3),
                0.018 + dice(i * 7.9) * 0.016,
                226,
                0.5 + dice(i * 3.1) * 0.9,
              ],
            };
          },
          u,
          [
            `float life=fract(uTime*own.y+own.x); p.y-=life*own.z; p.x+=sin(uTime*.5+own.x*50.)*2.6; p.z+=cos(uTime*.43+own.x*70.)*2.6;
             vA=smoothstep(0.,.04,life)*smoothstep(1.,.9,life)*uOn; ${SEEN} gl_PointSize=clamp(uUnit*own.w*.3/max(1.,-v.z),1.2,8.);`,
            `float a=smoothstep(.5,.2,length(q))*vA*.62; if(a<.01) discard; gl_FragColor=vec4(vec3(.34,.32,.33),a);`,
          ],
          false,
        ),
        6,
      );
    }
    {
      // Gas: big soft clouds that come up out of the bed, in the hole and round the edge of the stone.
      const u = uniforms();
      keep(
        "gas",
        u,
        drift(
          Math.round(210 * many) + 40,
          (i) => {
            const a = dice(i * 1.9) * TAU;
            const inside = i % 4 === 0;
            const r = inside
              ? hole(a) * (0.35 + dice(i * 3.3) * 0.5)
              : rim(a) + 6 + dice(i * 4.1) * 44;
            return {
              at: [Math.sin(a) * r, BED + 4, Math.cos(a) * r],
              own: [
                dice(i * 7.7),
                0.018 + dice(i * 2.1) * 0.016,
                inside ? 128 : 92 + dice(i * 5.9) * 34,
                24 + dice(i * 6.7) * 20,
              ],
            };
          },
          u,
          [
            `float life=fract(uTime*own.y+own.x); p.y+=life*own.z; p.xz+=normalize(p.xz)*life*life*-9.; p.x+=sin(uTime*.16+own.x*40.)*3.; 
             ${SEEN} vA=smoothstep(0.,.18,life)*pow(1.-life,.8)*uOn*smoothstep(8.,40.,-v.z); gl_PointSize=min(uUnit*own.w*(.6+life*.7)/max(1.,-v.z),500.);`,
            `float n=fbm(gl_PointCoord*3.2+vS*23.+vec2(0.,uTime*.05)); float a=smoothstep(.5,.06,length(q)+(n-.5)*.34)*vA*.3; if(a<.004) discard;
             gl_FragColor=vec4(mix(vec3(.3,.34,.05),vec3(.62,.66,.16),n),a);`,
          ],
          false,
        ),
        4,
      );
    }
    {
      // A quake shakes dust off the roof, in threads.
      const u = uniforms();
      keep(
        "quake",
        u,
        drift(
          Math.round(1500 * many),
          (i) => {
            const n = Math.floor(i / 25);
            const a = dice(n * 3.1) * TAU;
            const r = 50 + dice(n * 4.7) * 62;
            const [x, z] = [
              Math.sin(a) * r + (dice(i * 1.1) - 0.5) * 2.4,
              Math.cos(a) * r + (dice(i * 1.7) - 0.5) * 2.4,
            ];
            return {
              at: [x, ROOF - 24 - r * 0.12, z],
              own: [
                (i % 25) / 60 + dice(n * 9.1),
                0.2 + dice(n * 2.3) * 0.08,
                ROOF - 26 - r * 0.12 - ground(x, z),
                1.2 + dice(i * 5.3) * 2.4,
              ],
            };
          },
          u,
          [
            `float life=fract(uTime*own.y+own.x); p.y-=life*life*own.z; p.xz+=vec2(sin(own.x*90.),cos(own.x*70.))*life*2.2;
             vA=smoothstep(0.,.05,life)*pow(1.-life,.6)*uOn; ${SEEN} gl_PointSize=clamp(uUnit*own.w*(.35+life)/max(1.,-v.z),1.5,60.);`,
            `float a=smoothstep(.5,.0,length(q))*vA*.34; if(a<.004) discard; gl_FragColor=vec4(.4,.33,.27,a);`,
          ],
          false,
        ),
        6,
      );
    }
    this.close(stuffs(w));
  }
  /** Eight leaves of iron that shut the shaft, with a hole for the fall: they come out of the rock. */
  private close(s: ReturnType<typeof stuffs>) {
    const mats = { ...s, metal: cutaway(s.metal, "lid") };
    for (let i = 0; i < 8; i++) {
      const k = new Kit();
      k.seed = i + 3;
      const [a, b] = [-Math.PI / 8 - 0.02, Math.PI / 8 + 0.02];
      const p = (r: number, q: number, y: number): [number, number, number] => [
        ...([Math.sin(q) * r, y, Math.cos(q) * r] as const),
      ];
      const R = SHAFT + 5;
      const y = (i % 2) * 0.5;
      for (const [r0, r1, c] of [
        [5.4, 18, "#5b4a45"],
        [18, 34, "#4d4044"],
        [34, R, "#5b4a45"],
      ] as const)
        for (const [q0, q1] of [
          [a, 0],
          [0, b],
        ])
          k.quad(
            "metal",
            [p(r0, q1, y), p(r1, q1, y), p(r1, q0, y), p(r0, q0, y)],
            c,
          );
      for (const q of [a + 0.03, 0, b - 0.03])
        k.beam(
          "metal",
          p(5.6, q, y - 0.7),
          p(R, q, y - 0.7),
          0.7,
          "#8a5a3c",
          5,
        );
      for (const r of [6.2, 18, 34])
        k.beam("metal", p(r, a, y - 0.5), p(r, b, y - 0.5), 0.5, "#a8743c", 5);
      const leaf = k.meshes(mats);
      leaf.traverse((o) => (o.castShadow = o.receiveShadow = false));
      const turn = new THREE.Group();
      turn.rotation.y = (i / 8) * TAU;
      turn.add(leaf);
      this.lid.add(turn);
      this.leaves.push(leaf);
    }
    this.lid.position.y = ROOF + 22;
    this.lid.visible = false;
    this.group.add(this.lid);
  }
  set(mood: DeepMood, jump = false) {
    this.now = mood;
    if (jump) for (const m of MOODS) this.on[m] = Number(m === mood);
  }
  /** Whether the hole is closed to ships. */
  get closed() {
    return this.now === "closed";
  }
  /** The rest of the light is the hour's; this is what the mood takes from it or adds. */
  move(dt: number, t: number, fog: THREE.FogExp2) {
    const { on, w } = this;
    for (const m of MOODS) {
      const to = Number(m === this.now);
      on[m] = clamp(on[m] + Math.sign(to - on[m]) * (dt / COMES));
    }
    const [surge, ash, gas, quake, closed] = MOODS.slice(1).map((m) =>
      smooth(0, 1, on[m]),
    );
    for (const m of MOODS) {
      const s = this.shown[m];
      if (!s) continue;
      s.on.value = smooth(0, 1, on[m]);
      s.o.visible = s.on.value > 0.002;
    }
    // A surge comes in waves; a quake in blows, with quiet between them.
    const wave = 0.8 + 0.2 * Math.sin(t * 1.1) + 0.12 * Math.sin(t * 2.7);
    const blow =
      quake * smooth(0.35, 0.8, 0.5 + 0.5 * Math.sin(t * 0.9)) * 0.9 +
      quake * 0.1;
    w.fall.value = (1 + 1.25 * surge * wave) * (1 - 0.25 * ash);
    w.bed.value = 1 + 0.7 * surge * wave - 0.45 * ash - 0.25 * gas;
    w.snow.value = 0.62 * ash;
    // Thick enough to see it in a street, but whoever looks from outside still sees the city through it.
    const thick =
      0.0011 + 0.007 * ash + 0.008 * gas + 0.001 * quake + 0.0016 * surge;
    fog.density = Math.min(thick, Math.max(0.0011, 0.78 / this.far));
    this.grey.set("#1a1522");
    fog.color
      .copy(this.grey)
      .lerp(this.grey.set("#4a4548"), ash)
      .lerp(this.grey.set("#4a4e16"), gas * 0.8)
      .lerp(this.grey.set("#4a1a0a"), surge * 0.8);
    this.light.day = (1 - closed) * (1 - 0.62 * ash) * (1 - 0.35 * gas);
    // With the hole shut it is night at noon: only lamps, lava and what the crystals keep.
    this.light.moon = (1 - 0.3 * ash) * (1 - 0.18 * gas) * (1 - 0.6 * closed);
    this.light.fill = (1 - 0.12 * ash) * (1 - 0.45 * closed);
    const flick = Math.sin(t * 31) * Math.sin(t * 17 + 1) * Math.sin(t * 7.3);
    this.light.lamps =
      (1 + 0.35 * closed) * (1 - 0.55 * blow * Math.max(0, flick));
    const much = this.less ? 0 : blow * 0.16;
    this.shake.set(
      (Math.sin(t * 23) + 0.6 * Math.sin(t * 37 + 2)) * much,
      (Math.sin(t * 29 + 1) + 0.6 * Math.sin(t * 41)) * much * 0.8,
      (Math.sin(t * 19 + 3) + 0.6 * Math.sin(t * 31 + 5)) * much,
    );
    this.lid.visible = closed > 0.002;
    // The leaves come out of the rock one after another, and meet round the fall.
    this.leaves.forEach((o, i) => {
      const f = smooth(0, 1, clamp(closed * 1.4 - (i % 2) * 0.4));
      o.position.z = (1 - f) * (SHAFT - 2);
    });
  }
}

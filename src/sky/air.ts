/** Everything round the city: the sky by the hour, the sun, the clouds, and the crown of cloud on the castle. */
import * as THREE from "three";
import { CASTLE, dice, smooth } from "./plan";
import { HASH, type Weather } from "./stuff";

const c = (s: string) => new THREE.Color(s);
export interface Hour {
  at: number;
  top: THREE.Color;
  mid: THREE.Color;
  low: THREE.Color;
  sun: THREE.Color;
  power: number;
  fill: number;
  lit: THREE.Color;
  dim: THREE.Color;
  night: number;
}
const h = (
  at: number,
  top: string,
  mid: string,
  low: string,
  sun: string,
  power: number,
  fill: number,
  lit: string,
  dim: string,
  night: number,
): Hour => ({
  at,
  top: c(top),
  mid: c(mid),
  low: c(low),
  sun: c(sun),
  power,
  fill,
  lit: c(lit),
  dim: c(dim),
  night,
});
const HOURS: Hour[] = [
  h(
    0,
    "#04081c",
    "#0c1a42",
    "#1b2c60",
    "#a9c0ff",
    1.25,
    0.34,
    "#8ea4dc",
    "#1c2850",
    1,
  ),
  h(
    4.8,
    "#0a1233",
    "#26315f",
    "#54507f",
    "#b4c4ff",
    1.1,
    0.36,
    "#8f9cd0",
    "#262f5a",
    1,
  ),
  h(
    6.3,
    "#2d4b8c",
    "#cf8a88",
    "#f2b98c",
    "#ffb070",
    2.7,
    0.55,
    "#ffd9c0",
    "#8678a6",
    0.35,
  ),
  h(
    8.5,
    "#1f5cb4",
    "#5fa2e2",
    "#a9d0f2",
    "#ffe9c8",
    3.7,
    0.6,
    "#ffffff",
    "#93b2dc",
    0,
  ),
  h(
    13,
    "#1450ac",
    "#4b95e0",
    "#97c6f0",
    "#fff4e0",
    3.9,
    0.62,
    "#ffffff",
    "#8fb2e0",
    0,
  ),
  h(
    16.5,
    "#1f52a4",
    "#6fa3dc",
    "#c9d3dc",
    "#ffdfa8",
    3.8,
    0.6,
    "#fff6e6",
    "#94a8d0",
    0,
  ),
  h(
    18.6,
    "#22347a",
    "#b8708e",
    "#f29a6c",
    "#ff9f58",
    3.1,
    0.5,
    "#ffcaa4",
    "#7a669e",
    0.45,
  ),
  h(
    20,
    "#0c1540",
    "#3c3a78",
    "#8a5a86",
    "#c0a8e0",
    1.3,
    0.4,
    "#a89ad0",
    "#33386c",
    0.92,
  ),
  h(
    21.4,
    "#04081c",
    "#0c1a42",
    "#1b2c60",
    "#a9c0ff",
    1.25,
    0.34,
    "#8ea4dc",
    "#1c2850",
    1,
  ),
  h(
    24,
    "#04081c",
    "#0c1a42",
    "#1b2c60",
    "#a9c0ff",
    1.25,
    0.34,
    "#8ea4dc",
    "#1c2850",
    1,
  ),
];
export function light(hour: number): Hour {
  const t = ((hour % 24) + 24) % 24;
  const i = Math.max(
    0,
    HOURS.findIndex((x, n) => t >= x.at && t < (HOURS[n + 1]?.at ?? 25)),
  );
  const [a, b] = [HOURS[i], HOURS[i + 1] ?? HOURS[0]];
  const f = smooth(0, 1, (t - a.at) / (b.at - a.at || 1));
  const mix = (k: "top" | "mid" | "low" | "sun" | "lit" | "dim") =>
    a[k].clone().lerp(b[k], f);
  const n = (k: "power" | "fill" | "night") => a[k] + (b[k] - a[k]) * f;
  return {
    at: t,
    top: mix("top"),
    mid: mix("mid"),
    low: mix("low"),
    sun: mix("sun"),
    lit: mix("lit"),
    dim: mix("dim"),
    power: n("power"),
    fill: n("fill"),
    night: n("night"),
  };
}
/** The same light under a sky that is closed: greyer and darker, by `gloom` from 0 to 1. */
export function overcast(l: Hour, gloom: number): Hour {
  const grey = (x: THREE.Color, k: number, tint: string) => {
    const v = x.r * 0.3 + x.g * 0.55 + x.b * 0.15;
    return x.clone().lerp(c(tint).multiplyScalar(0.25 + v * 1.5), gloom * k);
  };
  const dark = 1 - gloom * 0.42;
  return {
    ...l,
    top: grey(l.top, 0.92, "#56627c").multiplyScalar(dark),
    mid: grey(l.mid, 0.9, "#616d85").multiplyScalar(dark),
    low: grey(l.low, 0.85, "#75809a").multiplyScalar(dark),
    sun: grey(l.sun, 0.7, "#aebbd2"),
    lit: grey(l.lit, 0.8, "#8f9ab0").multiplyScalar(1 - gloom * 0.3),
    dim: grey(l.dim, 0.8, "#4b566f").multiplyScalar(1 - gloom * 0.3),
    power: l.power * (1 - gloom * 0.72),
    fill: l.fill * (1 + gloom * 0.25),
    // Lamps are lit early on a dark day.
    night: Math.max(l.night, gloom * 0.55),
  };
}
/** Where the light comes from: the sun from 5 to 19, the moon for the rest. */
export function sunAt(hour: number): THREE.Vector3 {
  const t = ((hour % 24) + 24) % 24;
  const day = t > 5 && t < 19.4;
  const f = day ? (t - 5) / 14.4 : ((t - 19.4 + 24) % 24) / 9.6;
  const a = Math.PI * (0.06 + 0.88 * f);
  // Low enough all day for long shadows, and mostly from the front.
  return new THREE.Vector3(
    Math.cos(a) * 1.05,
    0.16 + Math.sin(a) * 0.72,
    0.62 - 0.2 * Math.sin(a),
  ).normalize();
}

export function dome(w: Weather) {
  const u = {
    uTop: { value: c("#000") },
    uMid: { value: c("#000") },
    uLow: { value: c("#000") },
    uSunC: { value: c("#fff") },
    uGloom: { value: 0 },
    uFlash: { value: 0 },
  };
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: { ...u, uSun: w.sun, uNight: w.night, uTime: w.time },
    vertexShader:
      "varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }",
    fragmentShader: `varying vec3 vDir; uniform vec3 uTop,uMid,uLow,uSunC,uSun; uniform float uNight,uTime,uGloom,uFlash;${HASH}
      void main(){
        // Seen from over the city, so the horizon lies lower than it would from a street.
        vec3 d=normalize(vDir); float y=d.y+.27;
        vec3 col=mix(uLow,uMid,smoothstep(-.06,.2,y)); col=mix(col,uTop,smoothstep(.12,.75,y));
        col=mix(col,mix(uMid,uTop,.35),smoothstep(-.02,-.5,y)*.8);
        float s=max(0.,dot(d,normalize(uSun)));
        float disc=mix(smoothstep(.9992,.9996,s),smoothstep(.99935,.99955,s),uNight);
        col+=uSunC*(pow(s,8.)*.16+pow(s,90.)*.35)*(1.-uNight*.65)+uSunC*disc*mix(9.,2.6,uNight);
        // High thin cloud.
        vec2 q=d.xz/max(.08,y+.12)*1.4; float f=fbm(q+uTime*.004); f=smoothstep(.5,.85,f)*smoothstep(.02,.22,y);
        col=mix(col,mix(uLow,vec3(1.),.35)*mix(1.,.28,uNight),f*.34);
        // Stars, and a band of them.
        vec2 g=vec2(atan(d.z,d.x)*110.,y*150.); vec2 id=floor(g); float r=hash21(id);
        float band=exp(-pow((y-.5-d.x*.5)*3.2,2.));
        float star=step(.965-.06*band,r)*smoothstep(.2,.0,length(fract(g)-.5))*1.5*(.62+.38*sin(uTime*1.6+r*400.));
        col+=(star*vec3(.8,.88,1.)+band*fbm(d.xz*5.)*vec3(.09,.09,.17))*smoothstep(.6,1.,uNight)*smoothstep(.0,.18,y)*(1.-uGloom);
        // A closed sky: heavy cloud, lit from within when lightning runs through it.
        if(uGloom>.01){
          vec2 h=d.xz/max(.12,d.y+.32)*1.1; float k=fbm(h*1.6+uTime*.012); float m=fbm(h*3.7-uTime*.02);
          vec3 heavy=mix(uTop*.55,uLow*1.05,k*.75+m*.3);
          col=mix(col,heavy,uGloom*smoothstep(-.2,.12,y)*.92);
          col+=vec3(.55,.65,.95)*uFlash*(.25+k*k*1.6);
        }
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m);
  mesh.scale.setScalar(900);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return {
    mesh,
    gloom: u.uGloom,
    flash: u.uFlash,
    /** `grey` takes colour out: what the sky throws on the city is paler than the sky looks. */
    set(l: Hour, grey = 0) {
      for (const [to, from] of [
        [u.uTop, l.top],
        [u.uMid, l.mid],
        [u.uLow, l.low],
      ] as const) {
        const k = from.r * 0.3 + from.g * 0.55 + from.b * 0.15;
        to.value
          .copy(from)
          .lerp(new THREE.Color(k * 1.25, k * 1.22, k * 1.2), grey);
      }
      u.uSunC.value.copy(l.sun);
    },
  };
}

/** Four puffs of cloud on one picture, made here so nothing has to be fetched. */
function puffs(): THREE.DataTexture {
  const N = 256;
  const data = new Uint8Array(N * N * 4);
  const grid = Float32Array.from({ length: 65536 }, (_, i) => dice(i * 1.37));
  const val = (x: number, y: number) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [f, g] = [x - i, y - j].map((q) => q * q * (3 - 2 * q));
    const at = (a: number, b: number) =>
      grid[((a & 255) + (b & 255) * 256) & 65535];
    return (
      (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) +
      (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
    );
  };
  const fbm = (x: number, y: number) => {
    let [a, s] = [0.5, 0];
    for (let o = 0; o < 5; o++) {
      s += a * val(x, y);
      x = x * 2.02 + 31;
      y = y * 2.02 + 17;
      a *= 0.5;
    }
    return s;
  };
  const half = N / 2;
  const thick = (px: number, py: number, k: number) => {
    const [x, y] = [(px / half) * 2 - 1, (py / half) * 2 - 1];
    const bend = (fbm(x * 2.2 + k * 9, y * 2.2) - 0.48) * 0.75;
    const r = Math.hypot(x, y * 1.12) + bend;
    return (
      smooth(0.86, 0.12, r) *
      (0.55 + 0.9 * fbm(x * 3.4 + k * 5 + 3, y * 3.4 + 8))
    );
  };
  for (let k = 0; k < 4; k++)
    for (let y = 0; y < half; y++)
      for (let x = 0; x < half; x++) {
        const o = ((y + (k >> 1) * half) * N + x + (k & 1) * half) * 4;
        const a = Math.min(1, thick(x, y, k));
        // Lit from above: where there is less cloud over it, it is brighter.
        const shade = Math.min(
          1,
          Math.max(
            0,
            0.62 +
              (a - thick(x, Math.min(half - 1, y + 9), k)) * 2.1 +
              (y / half - 0.5) * 0.55,
          ),
        );
        const edge = Math.min(x, y, half - 1 - x, half - 1 - y) / 6;
        data[o] = shade * 255;
        data[o + 3] = a * Math.min(1, edge) * 255;
      }
  const t = new THREE.DataTexture(data, N, N);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
export interface Puff {
  x: number;
  y: number;
  z: number;
  size: number;
  alpha: number;
  kind: number;
  spin: number;
}
/** Many puffs that always face you, drawn far to near. `near` keeps them from filling the screen. */
export class Clouds {
  mesh: THREE.InstancedMesh;
  private a: THREE.InstancedBufferAttribute;
  private b: THREE.InstancedBufferAttribute;
  private order: number[];
  constructor(
    private w: Weather,
    public list: Puff[],
    tex: THREE.Texture,
    order = 5,
    glow = 0,
  ) {
    const g = new THREE.PlaneGeometry(1, 1);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTex: { value: tex },
        uLit: this.w.lit,
        uDim: this.w.dim,
        uHaze: this.w.haze,
        uSun: this.w.sun,
        uNight: this.w.night,
        uGlow: { value: glow },
      },
      vertexShader: `attribute vec4 pa; attribute vec4 pb; varying vec2 vUv; varying vec2 vQ; varying float vA; varying float vFar; varying float vSun; uniform vec3 uSun;
        void main(){ vec4 v=viewMatrix*vec4(pa.xyz,1.); float s=sin(pb.z),k=cos(pb.z); vec2 q=position.xy; vQ=q;
          vec2 r=vec2(q.x*k-q.y*s,q.x*s+q.y*k); v.xy+=r*pa.w*vec2(1.,.72);
          vUv=(uv*.98+.01+vec2(mod(pb.y,2.),floor(pb.y/2.)))*.5;
          vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz); vSun=dot(normalize(vec3(r,.45)),sv);
          vFar=-v.z; vA=pb.x*smoothstep(6.,34.,-v.z); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `uniform sampler2D uTex; uniform vec3 uLit,uDim,uHaze; uniform float uNight,uGlow; varying vec2 vUv; varying vec2 vQ; varying float vA,vFar,vSun;
        void main(){ vec4 t=texture2D(uTex,vUv); float a=t.a*vA; if(a<.004) discard;
          float l=clamp(t.r*.75+vSun*.42,0.,1.); vec3 c=mix(uDim,uLit,l);
          c+=uGlow*mix(vec3(.05,.045,.03),vec3(.34,.25,.12),uNight)*(1.-t.a*.4);
          c=mix(c,uHaze,smoothstep(220.,760.,vFar)*.75);
          gl_FragColor=vec4(c,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const n = list.length;
    this.mesh = new THREE.InstancedMesh(g, m, n);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    g.setAttribute("pa", this.a);
    g.setAttribute("pb", this.b);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.order = list.map((_, i) => i);
  }
  draw(cam: THREE.Vector3) {
    const far = this.list.map(
      (p) => (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2,
    );
    this.order.sort((i, j) => far[j] - far[i]);
    this.order.forEach((i, k) => {
      const p = this.list[i];
      this.a.setXYZW(k, p.x, p.y, p.z, p.size);
      this.b.setXYZW(k, p.alpha, p.kind, p.spin, 0);
    });
    this.a.needsUpdate = this.b.needsUpdate = true;
  }
}
/** How high the crown of cloud hangs, and how wide it is. Its middle is the castle, always. */
export const CROWN = { y: 88, r: 15, high: 7 } as const;
const wreath = (
  n: number,
  r: number,
  thick: number,
  y: number,
  high: number,
  size: number,
  alpha: number,
  seed: number,
) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const [p, q, s] = [dice(i + seed), dice(i * 3 + seed), dice(i * 7 + seed)];
    return {
      a,
      r: r + (p - 0.5) * thick,
      y: y + (q - 0.5) * high,
      size: size * (0.7 + s * 0.65),
      alpha: alpha * (0.7 + p * 0.5),
      kind: i % 4,
      spin: (q - 0.5) * 0.9,
      by: 0.022 + 0.02 * s,
    };
  });
export function clouds(w: Weather) {
  const tex = puffs();
  const ring = [
    ...wreath(46, CROWN.r, 7, CROWN.y, CROWN.high, 16, 0.85, 3),
    ...wreath(26, CROWN.r * 0.55, 5, CROWN.y + 1.5, CROWN.high, 12, 0.7, 40),
    ...wreath(
      20,
      CROWN.r * 1.75,
      10,
      CROWN.y - 3,
      CROWN.high * 1.3,
      18,
      0.5,
      90,
    ),
  ];
  const put = (): Puff[] =>
    ring.map((p) => ({
      x: 0,
      y: 0,
      z: 0,
      size: p.size,
      alpha: p.alpha,
      kind: p.kind,
      spin: p.spin,
    }));
  const crown = new Clouds(w, put(), tex, 7, 1);
  // A sea of cloud the rock floats over.
  const sea = Array.from({ length: 330 }, (_, i): Puff => {
    const a = dice(i * 2.1) * Math.PI * 2;
    const r = 60 + Math.sqrt(dice(i * 5.3 + 1)) * 640;
    return {
      x: Math.cos(a) * r,
      z: Math.sin(a) * r - 40,
      y: -128 + (dice(i * 9.1) - 0.5) * 26 - r * 0.02,
      size: 95 + dice(i * 4.7) * 110,
      alpha: 0.72,
      kind: i % 4,
      spin: (dice(i) - 0.5) * 0.5,
    };
  });
  const drift = Array.from(
    { length: 42 },
    (_, i): Puff & { a: number; r: number } => {
      const a = (Math.floor(i / 6) / 7) * Math.PI * 2 + dice(i) * 0.22 + 0.5;
      const r = 205 + dice(Math.floor(i / 6) * 13) * 170;
      return {
        a,
        r,
        x: 0,
        z: 0,
        y: -46 + dice(Math.floor(i / 6) * 3.7) * 112 + (dice(i * 3) - 0.5) * 12,
        size: 34 + dice(i * 8) * 34,
        alpha: 0.5,
        kind: i % 4,
        spin: (dice(i * 6) - 0.5) * 0.7,
      };
    },
  );
  const low = new Clouds(w, [...sea, ...drift], tex, 1);
  const move = (t: number) => {
    crown.list.forEach((p, i) => {
      const o = ring[i];
      const a = o.a + t * o.by;
      const breath = 1 + 0.05 * Math.sin(t * 0.21 + i);
      p.x = CASTLE[0] + Math.cos(a) * o.r * breath;
      p.z = CASTLE[1] + Math.sin(a) * o.r * breath;
      p.y = o.y + Math.sin(t * 0.17 + i * 1.7) * 1.1;
      p.spin = o.spin + Math.sin(t * 0.05 + i) * 0.2;
    });
    for (const p of drift) {
      const a = p.a + t * 0.0022;
      p.x = Math.cos(a) * p.r;
      p.z = Math.sin(a) * p.r;
    }
  };
  move(0);
  return { tex, crown, low, move };
}

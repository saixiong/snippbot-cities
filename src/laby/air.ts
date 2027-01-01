/** Hours of the day: sun, sky, mist, and the dark water that gives it all back. */
import * as THREE from "three";
import { clamp, mix, smooth } from "./base";
import type { Lamps } from "./mesh";
import { bed, VALLEY } from "./plan";
import { COMMON, COVER, MIST, U } from "./skin";

interface Hour {
  h: number;
  sun: string;
  power: number;
  sky: string;
  earth: string;
  ambient: number;
  mist: string;
  low: string;
  night: number;
}
const HOURS: Hour[] = [
  { h: 0, sun: "#7f9bd6", power: 0.3, sky: "#3b5590", earth: "#12262e", ambient: 0.6, mist: "#0c1830", low: "#050d18", night: 1 },
  { h: 4.6, sun: "#7f9bd6", power: 0.3, sky: "#3d5892", earth: "#132830", ambient: 0.6, mist: "#12203c", low: "#07111d", night: 1 },
  { h: 6, sun: "#ffb27a", power: 1.3, sky: "#8d8fae", earth: "#33403a", ambient: 0.95, mist: "#c79f8e", low: "#54707a", night: 0.45 },
  { h: 7.6, sun: "#ffdc9c", power: 3.6, sky: "#bcd6d0", earth: "#6c6a34", ambient: 1.75, mist: "#e8dcb8", low: "#5a96a0", night: 0 },
  { h: 12, sun: "#fff0c4", power: 4.6, sky: "#c0e2e2", earth: "#857c3c", ambient: 1.95, mist: "#bfe3dc", low: "#4f9ea0", night: 0 },
  { h: 16, sun: "#ffe0a0", power: 4.2, sky: "#bed8cc", earth: "#766834", ambient: 1.8, mist: "#dfe0ba", low: "#5598a0", night: 0 },
  { h: 17.6, sun: "#ffae5e", power: 2.6, sky: "#aeb0bc", earth: "#6a5a38", ambient: 1.6, mist: "#d8a478", low: "#4d6f78", night: 0.15 },
  { h: 18.5, sun: "#e0707a", power: 0.7, sky: "#5f6694", earth: "#262c38", ambient: 1.0, mist: "#7a5f82", low: "#22364e", night: 0.7 },
  { h: 19.4, sun: "#7f8fd0", power: 0.3, sky: "#435c98", earth: "#142a34", ambient: 0.6, mist: "#1c2544", low: "#0a1524", night: 1 },
  { h: 24, sun: "#7f9bd6", power: 0.3, sky: "#3b5590", earth: "#12262e", ambient: 0.6, mist: "#0c1830", low: "#050d18", night: 1 },
];
export const KINDLING = { from: 18.35, long: 2.6 };
/** How far the light has come down at an hour, and how strongly what it woke still glows. */
export const kindling = (hour: number) => {
  const h = ((hour % 24) + 24) % 24;
  const on = h >= KINDLING.from ? (h - KINDLING.from) / KINDLING.long : h < 7 ? 2 : 0;
  return { front: Math.min(1.08, on), glowing: h < 12 ? 1 - smooth(5.2, 6.8, h) : 1 };
};
const [A, B] = [new THREE.Color(), new THREE.Color()];
export class Air {
  readonly sun = new THREE.DirectionalLight("#ffffff", 3);
  readonly sky = new THREE.HemisphereLight("#ffffff", "#445533", 1);
  readonly group = new THREE.Group();
  readonly water: THREE.Mesh;
  private shone = new THREE.Vector3();
  constructor(lamps: Lamps, tiny = false) {
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(tiny ? 2048 : 4096);
    const c = sun.shadow.camera;
    Object.assign(c, { left: -330, right: 330, top: 330, bottom: -330, near: 50, far: 1300 });
    sun.shadow.bias = -0.0012;
    sun.shadow.normalBias = 0.9;
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true;
    this.group.add(sun, sun.target, this.sky, this.dome(), this.shafts(), this.rain());
    this.water = this.pool(lamps);
    this.group.add(this.water);
  }
  /** The light of an hour. The ways that keep hours fold by the one the city lives at. */
  hour(h: number, lives = h) {
    h = ((h % 24) + 24) % 24;
    U.hour.value = ((lives % 24) + 24) % 24;
    const i = Math.max(1, HOURS.findIndex((x) => x.h >= h));
    const [a, b] = [HOURS[i - 1], HOURS[i]];
    const t = (h - a.h) / (b.h - a.h || 1);
    const col = (k: "sun" | "sky" | "earth" | "mist" | "low", to: THREE.Color) => to.copy(A.set(a[k])).lerp(B.set(b[k]), t);
    const { sun, sky } = this;
    col("sun", sun.color);
    sun.intensity = mix(a.power, b.power, t);
    col("sky", sky.color);
    col("earth", sky.groundColor);
    sky.intensity = mix(a.ambient, b.ambient, t);
    col("mist", U.mist.value);
    col("low", U.mistLow.value);
    U.night.value = mix(a.night, b.night, t);
    // The sun goes from left to right behind the viewer's shoulder; the moon takes the same way.
    const day = h > 5.4 && h < 18.8 ? (h - 5.4) / 13.4 : ((h + 24 - 18.8) % 24) / 10.6;
    const up = Math.sin(clamp(day, 0.05, 0.95) * Math.PI);
    const dir = U.sunDir.value.set(mix(-0.95, 0.95, day), 0.42 + up * 0.85, 0.5 - up * 0.12).normalize();
    sun.position.set(0, 130, 0).addScaledVector(dir, 640);
    sun.target.position.set(0, 130, 0);
    U.sunCol.value.copy(sun.color).multiplyScalar(Math.min(1, sun.intensity / 3));
    const k = kindling(h);
    U.kindle.value = k.front;
    U.glowing.value = k.glowing;
    if (this.shone.distanceTo(dir) > 0.02) {
      this.shone.copy(dir);
      sun.shadow.needsUpdate = true;
    }
  }
  /** What lies beyond the rim: only forest mist, and at night a few stars in it. */
  private dome() {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1500, 32, 24),
      new THREE.ShaderMaterial({
        uniforms: U,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position.z=gl_Position.w*.99999; }`,
        fragmentShader: /* glsl */ `
          ${COMMON}
          varying vec3 vD;
          float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
          void main() {
            vec3 d = normalize(vD);
            float y = d.y;
            // round the sky without a jump: the angle is folded, so it meets itself behind and before the viewer
            vec2 q = vec2(abs(atan(d.x, d.z)) * 1.8, y * 1.6);
            float n = texture2D(detail, q * vec2(.55, .8) + vec2(time * .0009, 0.)).r;
            float n2 = texture2D(detail, q * vec2(1.6, 2.1) - vec2(time * .0013, 0.)).r;
            vec3 c = mix(mist * .9, mix(mist * 1.75, vec3(.42, .82, .95) * 1.1, (1. - night) * .6), smoothstep(-.3, .5, y + (n - .5) * .7));
            c = mix(c, mistLow * .7 + mist * .3, smoothstep(.02, -.5, y));
            c += (n * n2 - .2) * mist * .5;
            // far trees, one ridge behind another
            for (int i = 0; i < 3; i++) {
              float f = float(i);
              float ridge = -.03 - f * .05 + texture2D(detail, vec2(q.x * (.35 + f * .2) + f * .37, .13 + f * .2)).r * .16 + texture2D(detail, vec2(q.x * (2.4 + f), .5)).a * .006;
              float k = smoothstep(ridge + .03, ridge - .02, y);
              c = mix(c, mix(mist, mistLow, .35 + f * .22) * (.88 - f * .1), k * .55);
            }
            float s = pow(max(dot(d, sunDir), 0.), 8.);
            c += sunCol * s * .5 * (1. - night);
            float st = step(.9975, h2(floor(d.xz / (abs(d.y) + .3) * 210.))) * smoothstep(.15, .5, y) * night;
            c += st * vec3(.6, .7, .9) * .7;
            gl_FragColor = vec4(c, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    m.renderOrder = -5;
    m.frustumCulled = false;
    return m;
  }
  /** The crown is so wide that it has its own rain: a soft, slow drizzle under it, dripping from leaf to leaf. */
  private rain() {
    const n = 2600;
    const g = new THREE.InstancedBufferGeometry();
    const p = new THREE.PlaneGeometry(1, 1, 1, 1);
    g.setIndex(p.index);
    g.setAttribute("position", p.getAttribute("position"));
    g.setAttribute("uv", p.getAttribute("uv"));
    const at = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996;
      const r = 40 + Math.sqrt((i * 0.618) % 1) * 170;
      at.set([Math.sin(a) * r, Math.cos(a) * r, 120 + ((i * 37) % 170), (i * 0.371) % 1], i * 4);
    }
    g.setAttribute("at", new THREE.InstancedBufferAttribute(at, 4));
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: U,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          ${COMMON}
          attribute vec4 at;
          varying vec2 vUv; varying vec3 vW;
          void main() {
            vUv = uv;
            // each drop falls its own height again and again, slowly, a little blown
            float fall = mod(time * (18. + at.w * 10.) + at.w * 400., 110.);
            vec3 p = vec3(at.x + sin(time * .3 + at.w * 9.) * 1.5, at.z - fall, at.y);
            vec3 v = normalize(cameraPosition - p);
            vec3 side = normalize(cross(vec3(0., 1., 0.), v));
            p += side * (uv.x - .5) * .12 + vec3(0., (uv.y - .5) * 3.2, 0.);
            vW = p;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
          }`,
        fragmentShader: /* glsl */ `
          ${COMMON}
          varying vec2 vUv; varying vec3 vW;
          uniform float rain;
          void main() {
            // the mood's rain (weather.ts): 1 is the soft drizzle under the crown, more is a downpour, 0 none
            float a = smoothstep(0., .5, vUv.y) * smoothstep(1., .6, vUv.y) * .16 * mix(1., .35, night) * rain;
            a *= smoothstep(8., 40., distance(vW, cameraPosition)) * smoothstep(900., 300., distance(vW, cameraPosition));
            gl_FragColor = vec4(mix(vec3(.75, .85, .8), vec3(.25, .35, .5), night) * a, 1.);
          }`,
      }),
    );
    m.frustumCulled = false;
    return m;
  }
  /** Light that stands in the air where the canopy opens. */
  private shafts() {
    const n = 26;
    // A shaft was one plane: where it went into a trunk the bark was lit on the near side of it only, and that line
    // was a hard level edge, a sawn trunk from afar (FINISH 7c). Now each is four thin sheets one behind the other,
    // a quarter as bright each: the edge on the bark becomes four soft steps across the trunk's depth.
    const SLICES = 4;
    const g = new THREE.InstancedBufferGeometry();
    const p = new THREE.PlaneGeometry(1, 1, 1, 6);
    g.setIndex(p.index);
    g.setAttribute("position", p.getAttribute("position"));
    g.setAttribute("uv", p.getAttribute("uv"));
    const at = new Float32Array(n * SLICES * 4);
    const slice = new Float32Array(n * SLICES);
    for (let i = 0; i < n; i++) {
      // none stands right before the trunk as the visitor first sees it
      const a = i * 2.4 + 1.3;
      const r = 92 + Math.sqrt(i / n) * 215;
      for (let k = 0; k < SLICES; k++) {
        at.set([Math.sin(a) * r, Math.cos(a) * r, 9 + ((i * 37) % 17), (i * 0.618) % 1], (i * SLICES + k) * 4);
        slice[i * SLICES + k] = (k + 0.5) / SLICES - 0.5;
      }
    }
    g.setAttribute("at", new THREE.InstancedBufferAttribute(at, 4));
    g.setAttribute("slice", new THREE.InstancedBufferAttribute(slice, 1));
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: U,
        defines: COVER.off ? { NO_COVER: "" } : {},
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          ${COMMON}
          attribute vec4 at;
          attribute float slice;
          varying vec2 vUv; varying float vS, vCover; varying vec3 vW;
          void main() {
            vUv = uv;
            vS = .5 + .5 * sin(time * .06 + at.w * 40.);
            vec3 foot = vec3(at.x, 0., at.y);
            vec3 axis = sunDir;
            float len = 270. / max(axis.y, .3);
            vec3 p = foot + axis * (uv.y * len);
            vec3 v = normalize(cameraPosition - p);
            vec3 side = normalize(cross(axis, v));
            float wide = at.z * (2.2 + (1. - uv.y) * 1.2);
            p += side * (uv.x - .5) * wide;
            // the sheets of one shaft, one behind the other, as deep as the shaft is wide
            p += v * slice * at.z * 1.6;
            vW = p;
            vec4 mv = viewMatrix * vec4(p, 1.);
            // how much of the picture's height the shaft's width takes here
            vCover = wide * projectionMatrix[1][1] / (2. * max(-mv.z, .1));
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          ${COMMON}
          varying vec2 vUv; varying float vS, vCover; varying vec3 vW;
          void main() {
            float x = smoothstep(0., .5, vUv.x) * smoothstep(1., .5, vUv.x);
            float y = smoothstep(0., .3, vUv.y) * smoothstep(1., .72, vUv.y);
            float dust = texture2D(detail, vec2(vUv.x * .6 + time * .004, vUv.y * 1.4 - time * .002)).r;
            float a = x * x * y * vS * (.35 + dust) * (.17 / 4.) * (1. - night);
            a *= smoothstep(20., 90., distance(vW, cameraPosition));
            // a shaft as wide as a fifth of the picture is a haze over everything: it fades by how much it covers
            #ifndef NO_COVER
            a *= (1. - smoothstep(.12, .3, vCover)) * (1. - smoothstep(250., 600., 1. / max(fwidth(vUv.x), 1e-5)));
            #endif
            gl_FragColor = vec4(sunCol * vec3(1., .95, .7) * a, 1.);
          }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 6;
    return m;
  }
  /** The Underglow: black clear water, and in it every light that hangs over it. */
  private pool(lamps: Lamps) {
    const N = 512;
    const S = VALLEY + 34;
    const px = new Float32Array(N * N * 4);
    for (const l of lamps.all) {
      if (l.p[1] > 120) continue;
      // The higher a light hangs, the wider and weaker its picture on the water; no wider than that, or a hundred of them
      // together lie on it as one flat wash, and the water is not black any more.
      const r = 3 + l.p[1] * 0.13 + l.r * 0.18;
      const k = (l.power * 0.55) / (1 + l.p[1] * 0.035);
      const [cx, cy] = [((l.p[0] / S + 1) / 2) * N, ((l.p[2] / S + 1) / 2) * N];
      const R = (r / (2 * S)) * N;
      for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(N - 1, cy + R); y++)
        for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(N - 1, cx + R); x++) {
          // squared first: most texels of the square lie outside the round (Math.hypot was most of this loop's time)
          const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy];
          const d2 = (dx * dx + dy * dy) / (R * R);
          if (d2 >= 1) continue;
          const d = Math.sqrt(d2);
          const f = (1 - d) ** 2 * k;
          const o = (y * N + x) * 4;
          px[o] += l.col[0] * f;
          px[o + 1] += l.col[1] * f;
          px[o + 2] += l.col[2] * f;
          px[o + 3] = Math.max(px[o + 3], f > 0.02 ? l.when : 0);
        }
    }
    const depth = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const o = (y * N + x) * 4;
        const w: [number, number] = [((x + 0.5) / N) * 2 * S - S, ((y + 0.5) / N) * 2 * S - S];
        depth[o] = Math.min(255, Math.sqrt(px[o] * 0.4) * 255);
        depth[o + 1] = Math.min(255, Math.sqrt(px[o + 1] * 0.4) * 255);
        depth[o + 2] = Math.min(255, Math.sqrt(px[o + 2] * 0.4) * 255);
        depth[o + 3] = clamp(-bed(...w) / 9) * 255;
      }
    const t = new THREE.DataTexture(depth, N, N);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    const g = new THREE.PlaneGeometry(S * 2, S * 2, 1, 1).rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...U, lights: { value: t }, S: { value: S } },
        transparent: true,
        vertexShader: `varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
        fragmentShader: /* glsl */ `
          ${COMMON}
          uniform sampler2D lights; uniform float S;
          varying vec3 vW;
          ${MIST}
          void main() {
            if (length(vW.xz) > S - 2.) discard;
            if (parted(vW, cameraPosition, 0.)) discard;
            vec3 V = normalize(cameraPosition - vW);
            float f1 = texture2D(detail, vW.xz * .013 + time * vec2(.0022, .0014)).r - .5;
            float f2 = texture2D(detail, vW.zx * .031 - time * vec2(.003, .0021)).r - .5;
            float f3 = texture2D(detail, vW.xz * .12 + time * vec2(.006, -.004)).a - .5;
            vec3 N = normalize(vec3((f1 + f2) * .5 + f3 * .12, 1., (f2 - f1) * .5 + f3 * .1));
            float fres = .03 + .8 * pow(1. - max(dot(V, N), 0.), 4.);
            vec2 uv = vW.xz / S * .5 + .5;
            float deep = texture2D(lights, uv).a;
            // drawn out toward the eye, as lights in water are
            vec2 to = normalize(V.xz + 1e-5) * (8. + 16. * (1. - V.y));
            vec2 wob = N.xz * 11.;
            vec3 g = vec3(0.);
            for (int i = 0; i < 5; i++) {
              vec3 s = texture2D(lights, (vW.xz + wob - to * (float(i) * .28)) / S * .5 + .5).rgb;
              // the picture of the light itself, not the shine round it
              g += s * s * smoothstep(.18, .8, max(s.r, max(s.g, s.b))) * (1. - float(i) * .16);
            }
            float fall = smoothstep(.72, 1., kindle);
            vec3 c = mix(vec3(.007, .02, .018), vec3(.002, .006, .007), deep) * mix(1., .12, night);
            // What the forest leaves of the sky, broken up between dark leaves.
            vec3 R = reflect(-V, N);
            float gap = smoothstep(.42, .75, texture2D(detail, vW.xz * .006 + R.xz * .25).r + R.y * .22);
            // black, clear water: it gives back only a little of the sky through the leaves, or by day it lies there as a teal
            // haze and hides the picture of the forest in it
            vec3 env = mix(vec3(.008, .02, .014) * (1. - night * .5), mist * mix(.12, .55, night), gap);
            c += env * (fres + .07) * mix(1., .5, night);
            // broken by the ripples, and little of it for who looks straight down: there one looks into the water
            float fine = texture2D(detail, vW.xz * vec2(.37, .29) + time * vec2(-.011, .008)).a - .5;
            float ripple = .55 + .8 * smoothstep(-.25, .4, fine + f3 * .3);
            c += g * ripple * mix(.22, 1., pow(1. - max(V.y, 0.), 1.5)) * glowing * fall * .085;
            float sp = pow(max(dot(reflect(-sunDir, N), V), 0.), 180.);
            c += sunCol * sp * .9 * (1. - night);
            // Blue: water and its edges.
            float edge = smoothstep(.1, .0, deep);
            c += vec3(.012, .1, .26) * edge * glowing * fall * mix(.12, .6, fres) * (.7 + f3);
            c = inMist(c, vW, cameraPosition);
            gl_FragColor = vec4(c, mix(.55, mix(.9, .45, fres), smoothstep(0., .2, deep)));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    m.renderOrder = 0;
    m.receiveShadow = false;
    return m;
  }
}

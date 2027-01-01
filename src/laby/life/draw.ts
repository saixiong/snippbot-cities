/**
 * Drawing what lives: a few instanced shapes for every near figure and creature, one outline per kindred for the
 * crowd afar, and soft lights for what glows. Everything takes the city's own mist, shafts of sun and night.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CUT, cutGlsl } from "../rooms/cut";
import { COMMON, MIST, U } from "../skin";
import type { Kindred } from "../plan";
import { BODY } from "./kin";
import type { Sink, V } from "./figure";

/**
 * Where a building stands open, the road before it and what stood between it and the eye are cut away. Whoever is there
 * goes with them, whole: nobody stands on nothing, and no lift's leaf hangs before the rooms.
 */
const GONE = /* glsl */ `if (cutB.w > .5 && (cutAway(lifeAt, -9., -1.) || cutTube(lifeAt))) gl_Position = vec4(2., 2., 2., 1.);`;
/** Where lamp-seeds light whoever stands under them: the Moonmarket's middle and radius, and how strongly now. */
export const WARM = { at: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -1000, 0, 0)) }, k: { value: [0, 0, 0, 0] } };
/** Lambert with the city's air: mist over distance, sun only where the canopy opens. */
export const lifeSkin = (o: { side?: THREE.Side } = {}) => {
  const m = new THREE.MeshLambertMaterial({ side: o.side ?? THREE.FrontSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, CUT, { warmAt: WARM.at, warmK: WARM.k });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vLifeW;\nattribute vec3 lamp;
attribute vec3 lampDir;\nvarying vec3 vLamp;\n${cutGlsl(false)}`)
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        {
          // the lamp's side of a body is lit, the far side much less: a body has a shape in lamp-light
          #ifdef USE_INSTANCING
            vec3 lwN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
          #else
            vec3 lwN = normalize(mat3(modelMatrix) * objectNormal);
          #endif
          float lsh = dot(lampDir, lampDir) > 1e-4 ? .18 + .95 * max(0., dot(lwN, normalize(lampDir))) : 1.;
          vLamp = lamp * lsh;
        }
        #ifdef USE_INSTANCING
          vLifeW = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
          vec3 lifeAt = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
          ${GONE}
        #else
          vLifeW = (modelMatrix * vec4(transformed, 1.)).xyz;
        #endif`,
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${COMMON}\n${MIST}\nvarying vec3 vLifeW;\nuniform vec4 warmAt[4]; uniform float warmK[4];\nvarying vec3 vLamp;`)
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        {
          // the warm light of the lamp-seeds over the stalls falls on whoever stands among them
          // and the city's own lamps of company near this person, once the Kindling has woken them
          totalEmissiveRadiance += diffuseColor.rgb * vLamp * 1.1;
          for (int i = 0; i < 4; i++) {
            float under = smoothstep(warmAt[i].w + 12., warmAt[i].w + 4., length(vLifeW.xz - warmAt[i].xz)) * step(warmAt[i].y - 4., vLifeW.y) * step(vLifeW.y, warmAt[i].y + 22.);
            totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .78, .55) * .55 * warmK[i] * under;
          }
        }`,
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        {
          vec3 sp = vLifeW - sunDir * (vLifeW.y / max(sunDir.y, .2));
          float gate = texture2D(detail, sp.xz * .0021 + vec2(time * .0006, time * .0004)).r;
          float under = smoothstep(330., 150., vLifeW.y);
          reflectedLight.directDiffuse *= mix(1., smoothstep(.34, .62, gate) * 1.1 + .12, under * .82);
          reflectedLight.indirectDiffuse *= mix(mix(.86, 1.06, smoothstep(-5., 170., vLifeW.y)), .8, night);
        }`,
      )
      .replace("#include <opaque_fragment>", "outgoingLight = inMist(outgoingLight, vLifeW, cameraPosition);\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "life";
  return m;
};

const m4 = new THREE.Matrix4();
const col = new THREE.Color();
/** One instanced shape that is filled again each picture. */
class Batch {
  readonly mesh: THREE.InstancedMesh;
  n = 0;
  private a: Float32Array;
  private c: Float32Array;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, readonly most: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, most);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.a = this.mesh.instanceMatrix.array as Float32Array;
    this.c = this.mesh.instanceColor.array as Float32Array;
    // the light of the lamps near whoever this part belongs to
    this.l = new Float32Array(most * 3);
    this.lamp = new THREE.InstancedBufferAttribute(this.l, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("lamp", this.lamp);
    this.ld = new Float32Array(most * 3);
    this.lampDir = new THREE.InstancedBufferAttribute(this.ld, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("lampDir", this.lampDir);
  }
  private ld: Float32Array;
  private lampDir: THREE.InstancedBufferAttribute;
  /** where that light comes from (toward the lamps, weighed by what each gives); zero for light from all round */
  dir: [number, number, number] = [0, 0, 0];
  private l: Float32Array;
  private lamp: THREE.InstancedBufferAttribute;
  /** what falls on the parts that follow, from the city's lamps */
  light: [number, number, number] = [0, 0, 0];
  /** columns x, y, z and the place */
  put(x: V, y: V, z: V, p: V, rgb: number) {
    if (this.n >= this.most) return;
    const a = this.a;
    const o = this.n * 16;
    a[o] = x[0]; a[o + 1] = x[1]; a[o + 2] = x[2]; a[o + 3] = 0;
    a[o + 4] = y[0]; a[o + 5] = y[1]; a[o + 6] = y[2]; a[o + 7] = 0;
    a[o + 8] = z[0]; a[o + 9] = z[1]; a[o + 10] = z[2]; a[o + 11] = 0;
    a[o + 12] = p[0]; a[o + 13] = p[1]; a[o + 14] = p[2]; a[o + 15] = 1;
    const c = this.c;
    const k = this.n * 3;
    c[k] = ((rgb >> 16) & 255) / 255;
    c[k + 1] = ((rgb >> 8) & 255) / 255;
    c[k + 2] = (rgb & 255) / 255;
    this.l[k] = this.light[0];
    this.l[k + 1] = this.light[1];
    this.l[k + 2] = this.light[2];
    this.ld[k] = this.dir[0];
    this.ld[k + 1] = this.dir[1];
    this.ld[k + 2] = this.dir[2];
    this.n++;
  }
  /** the same, from twelve numbers, for when nothing may be made anew */
  put12(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, px: number, py: number, pz: number, rgb: number) {
    if (this.n >= this.most) return;
    const a = this.a;
    const o = this.n * 16;
    a[o] = ax; a[o + 1] = ay; a[o + 2] = az; a[o + 3] = 0;
    a[o + 4] = bx; a[o + 5] = by; a[o + 6] = bz; a[o + 7] = 0;
    a[o + 8] = cx; a[o + 9] = cy; a[o + 10] = cz; a[o + 11] = 0;
    a[o + 12] = px; a[o + 13] = py; a[o + 14] = pz; a[o + 15] = 1;
    const c = this.c;
    const k = this.n * 3;
    c[k] = ((rgb >> 16) & 255) / 255;
    c[k + 1] = ((rgb >> 8) & 255) / 255;
    c[k + 2] = (rgb & 255) / 255;
    this.l[k] = this.light[0];
    this.l[k + 1] = this.light[1];
    this.l[k + 2] = this.light[2];
    this.ld[k] = this.dir[0];
    this.ld[k + 1] = this.dir[1];
    this.ld[k + 2] = this.dir[2];
    this.n++;
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.addUpdateRange(0, this.n * 16);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.clearUpdateRanges();
    this.mesh.instanceColor!.addUpdateRange(0, this.n * 3);
    this.mesh.instanceColor!.needsUpdate = true;
    this.lamp.clearUpdateRanges();
    this.lamp.addUpdateRange(0, this.n * 3);
    this.lamp.needsUpdate = true;
    this.lampDir.clearUpdateRanges();
    this.lampDir.addUpdateRange(0, this.n * 3);
    this.lampDir.needsUpdate = true;
    this.mesh.visible = this.n > 0;
  }
}
void m4;
void col;

const across = (y: V, r: number): [V, V] => {
  // two directions across a line, each r long
  const l = Math.hypot(y[0], y[1], y[2]) || 1;
  const u: V = [y[0] / l, y[1] / l, y[2] / l];
  const o: V = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let x: V = [u[1] * o[2] - u[2] * o[1], u[2] * o[0] - u[0] * o[2], u[0] * o[1] - u[1] * o[0]];
  const xl = Math.hypot(x[0], x[1], x[2]) || 1;
  x = [(x[0] / xl) * r, (x[1] / xl) * r, (x[2] / xl) * r];
  const z: V = [(u[1] * x[2] - u[2] * x[1]), (u[2] * x[0] - u[0] * x[2]), (u[0] * x[1] - u[1] * x[0])];
  return [x, z];
};

/** Soft round lights: pigment on hands, wicks, frogs, jellies, fireflies, emberwings. */
export class Glows {
  readonly points: THREE.Points;
  n = 0;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  constructor(readonly most = 12000) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(most * 3);
    this.col = new Float32Array(most * 3);
    this.size = new Float32Array(most);
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("size", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 800 }, ...CUT },
      vertexShader: /* glsl */ `${cutGlsl(false)}
        attribute float size; attribute vec3 color; varying vec3 vC; uniform float scale;
        void main() {
          vC = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          // drawn a little toward the eye: a light sits in the hand or body that carries it, which would hide it
          mv.xyz += normalize(-mv.xyz) * min(size * 1.5 + .2, -mv.z * .5);
          gl_PointSize = clamp(size * scale / -mv.z, 1.5, 64.);
          gl_Position = projectionMatrix * mv;
          vec3 lifeAt = position;
          ${GONE}
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC;
        void main() {
          vec2 d = gl_PointCoord - .5;
          float r = dot(d, d) * 4.;
          float a = exp(-r * 3.2) * (1. - smoothstep(.8, 1., r));
          gl_FragColor = vec4(vC * a, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const plain = typeof location !== "undefined" && location.search.includes("plainglow");
    this.points = new THREE.Points(g, plain ? new THREE.PointsMaterial({ size: 8, sizeAttenuation: false, vertexColors: true }) : mat);
    this.points.frustumCulled = false;
  }
  put(p: V, rgb: number, size: number, k = 1) {
    this.put3(p[0], p[1], p[2], rgb, size, k);
  }
  put3(x: number, y: number, z: number, rgb: number, size: number, k = 1) {
    if (this.n >= this.most || k <= 0.003) return;
    const i = this.n++;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.col[i * 3] = (((rgb >> 16) & 255) / 255) * k;
    this.col[i * 3 + 1] = (((rgb >> 8) & 255) / 255) * k;
    this.col[i * 3 + 2] = ((rgb & 255) / 255) * k;
    this.size[i] = size;
  }
  end(height: number) {
    const g = this.points.geometry;
    for (const k of ["position", "color", "size"]) {
      const a = g.getAttribute(k) as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
    g.setDrawRange(0, this.n);
    const m = this.points.material as THREE.ShaderMaterial;
    if (m.uniforms) m.uniforms.scale.value = height;
    this.points.visible = this.n > 0;
  }
}

/** Every near figure and creature, put together from four shapes. */
export class Parts implements Sink {
  readonly group = new THREE.Group();
  readonly balls: Batch;
  readonly limbs: Batch;
  readonly cones: Batch;
  constructor(
    mat: THREE.Material,
    readonly glows: Glows,
    most = 9000,
  ) {
    const ball = new THREE.IcosahedronGeometry(1, 1);
    const limb = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0);
    const cone = new THREE.ConeGeometry(1, 1, 9, 1, false).translate(0, 0.5, 0);
    this.balls = new Batch(ball, mat, most);
    this.limbs = new Batch(limb, mat, most);
    this.cones = new Batch(cone, mat, Math.floor(most / 6));
    this.group.add(this.balls.mesh, this.limbs.mesh, this.cones.mesh);
  }
  begin() {
    this.balls.n = this.limbs.n = this.cones.n = 0;
  }
  end() {
    this.balls.end();
    this.limbs.end();
    this.cones.end();
  }
  /** the lamps' light on what is drawn next */
  set light(v: [number, number, number]) {
    this.balls.light = this.limbs.light = this.cones.light = v;
  }
  /** and where it comes from */
  set dir(v: [number, number, number]) {
    this.balls.dir = this.limbs.dir = this.cones.dir = v;
  }
  private asked: V = [0, -1e6, 0];
  private lamps: ((p: V) => void) | null = null;
  /**
   * From here on each part is lit by the lamps where it stands (`ask` sets `light` and `dir` for a place), as creatures
   * and machines are: they come in many parts, so parts within a step and a half of the last place asked share its light.
   */
  lampsFor(ask: ((p: V) => void) | null) {
    this.lamps = ask;
    this.asked = [0, -1e6, 0];
    if (!ask) this.light = this.dir = [0, 0, 0];
  }
  private stands(p: V) {
    if (!this.lamps) return;
    const [x, y, z] = [p[0] - this.asked[0], p[1] - this.asked[1], p[2] - this.asked[2]];
    if (x * x + y * y + z * z < 2.25) return;
    this.asked = [p[0], p[1], p[2]];
    this.lamps(p);
  }
  ball(c: V, ax: V, ay: V, az: V, rgb: number) {
    this.stands(c);
    this.balls.put(ax, ay, az, c, rgb);
  }
  limb(a: V, b: V, r: number, rgb: number) {
    this.stands(a);
    const y: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [x, z] = across(y, r);
    this.limbs.put(x, y, z, a, rgb);
  }
  cone(a: V, b: V, r: number, rgb: number) {
    this.stands(a);
    const y: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [x, z] = across(y, r);
    this.cones.put(x, y, z, a, rgb);
  }
  glow(c: V, rgb: number, size: number) {
    this.glows.put(c, rgb, size);
  }
  get count() {
    return this.balls.n + this.limbs.n + this.cones.n;
  }
}

/** The crowd afar: one shape per kindred that still has its outline, coloured by what each wears. */
export class Pegs {
  readonly group = new THREE.Group();
  private by: Record<Kindred, Batch>;
  constructor(mat: THREE.Material, most = 4000) {
    const part = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
    const shape: Record<Kindred, THREE.BufferGeometry> = {
      // a cloak that widens to the knees, and a hooded head
      bole: mergeGeometries([part(new THREE.ConeGeometry(0.26, 0.62, 7).translate(0, 0.42, 0)), part(new THREE.CylinderGeometry(0.06, 0.07, 0.2, 5).translate(0, 0.1, 0)), part(new THREE.IcosahedronGeometry(0.085, 0).translate(0, 0.83, 0))])!,
      // round under a wide brim
      cap: mergeGeometries([part(new THREE.IcosahedronGeometry(0.2, 0).scale(1, 1.05, 1).translate(0, 0.42, 0)), part(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 5).translate(0, 0.11, 0)), part(new THREE.CylinderGeometry(0.22, 0.24, 0.04, 8).translate(0, 0.76, 0)), part(new THREE.IcosahedronGeometry(0.08, 0).translate(0, 0.7, 0))])!,
      // long and lean, with a fin of hair
      reed: mergeGeometries([part(new THREE.CylinderGeometry(0.07, 0.05, 0.42, 6).translate(0, 0.72, 0)), part(new THREE.CylinderGeometry(0.035, 0.035, 0.53, 4).translate(0, 0.27, 0)), part(new THREE.IcosahedronGeometry(0.068, 0).translate(0, 0.96, 0)), part(new THREE.BoxGeometry(0.02, 0.1, 0.13).translate(0, 1.03, -0.02))])!,
      // small and quick, streamers behind
      skein: mergeGeometries([part(new THREE.CylinderGeometry(0.07, 0.06, 0.24, 6).translate(0, 0.42, 0)), part(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 4).translate(0, 0.15, 0)), part(new THREE.IcosahedronGeometry(0.085, 0).translate(0, 0.6, 0)), part(new THREE.BoxGeometry(0.16, 0.02, 0.28).translate(0, 0.5, -0.17))])!,
    };
    for (const k of Object.keys(shape) as Kindred[]) shape[k].scale(BODY[k].tall / (k === "reed" ? 1.02 : k === "bole" ? 0.92 : k === "cap" ? 0.8 : 0.66), BODY[k].tall / (k === "reed" ? 1.02 : k === "bole" ? 0.92 : k === "cap" ? 0.8 : 0.66), BODY[k].tall / (k === "reed" ? 1.02 : k === "bole" ? 0.92 : k === "cap" ? 0.8 : 0.66));
    this.by = Object.fromEntries((Object.keys(shape) as Kindred[]).map((k) => [k, new Batch(shape[k], mat, most)])) as Record<Kindred, Batch>;
    for (const b of Object.values(this.by)) this.group.add(b.mesh);
  }
  begin() {
    for (const b of Object.values(this.by)) b.n = 0;
  }
  private dark: [number, number, number] = [0, 0, 0];
  /** one figure afar; with the lamps' light on it and where that comes from, when it stands near one */
  put(kin: Kindred, x: number, y: number, z: number, face: number, size: number, rgb: number, light = this.dark, dir = this.dark) {
    const s = Math.sin(face) * size;
    const c = Math.cos(face) * size;
    const b = this.by[kin];
    b.light = light;
    b.dir = dir;
    b.put12(c, 0, -s, 0, size, 0, s, 0, c, x, y, z, rgb);
  }
  end() {
    for (const b of Object.values(this.by)) b.end();
  }
  get count() {
    return Object.values(this.by).reduce((s, b) => s + b.n, 0);
  }
}

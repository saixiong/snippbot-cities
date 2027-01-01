/**
 * The one skin of the city: living bark, moss, mushroom, petal and silk, by day and by night. What differs from thing
 * to thing is in the points (`mesh.ts`); what differs from hour to hour is in `U`, which all materials share.
 */
import * as THREE from "three";
import { fbm, noise } from "./base";

export const U = {
  time: { value: 0 },
  /** the hour of the day, 0 to 24: what folds and unfolds reads it */
  hour: { value: 11 },
  /** 0 day, 1 night: the sky's part */
  night: { value: 0 },
  /** how far the light has come down the Tree, 0 to 1.05 */
  kindle: { value: 0 },
  /** how strongly what glows does so: it fades in the morning */
  glowing: { value: 0 },
  sunDir: { value: new THREE.Vector3(0.4, 0.8, 0.45) },
  sunCol: { value: new THREE.Color("#fff1c9") },
  mist: { value: new THREE.Color("#a9cdb4") },
  mistLow: { value: new THREE.Color("#4d8a86") },
  mistAmount: { value: 1 },
  /** what the eye wants to see: the forest parts before it */
  focus: { value: new THREE.Vector4(0, 150, 0, 1) },
  part: { value: 0 },
  /** the building that is looked at: the number its triangles carry (mesh.ts who), or -1, how far before its middle the
   * forest begins to part, and 1 when nothing so near its upright axis parts at all (page/views.ts partFor) */
  looked: { value: new THREE.Vector3(-1, 0, 0) },
  /** the one home whose front is open, and how far */
  open: { value: -1 },
  opened: { value: 0 },
  /** what stands above this is lifted off, inside an open home */
  lid: { value: 1e6 },
  wind: { value: 1 },
  wet: { value: 0 },
  /** how hard the crown's own rain falls, 1 as drawn without a mood (weather.ts) */
  rain: { value: 1 },
  /** how far the lamps' light on the city has come up: 0 until it is worked out after the first picture, then softly 1 */
  lampsIn: { value: 1 },
  bloomAll: { value: 0 },
  detail: { value: null as THREE.Texture | null },
};

/** Four patterns that repeat: soft clouds, ridges of bark, cells, fine grain. `made`: its bytes, worked out elsewhere
 * (a worker, grown.ts). */
export const detail = (made?: Uint8Array) => {
  const n = 256;
  const data = made ?? new Uint8Array(n * n * 4);
  // Noise on a ring in each direction, so that the edges meet.
  const wrap = (x: number, y: number, f: number, s: number) => {
    const [i, j] = [(x / n) * f, (y / n) * f];
    const [a, b] = [i % f, j % f];
    const [u, v] = [a / f, b / f];
    const at = (p: number, q: number) => noise(p + s, q + s * 2, s);
    return (
      at(a, b) * (1 - u) * (1 - v) + at(a - f, b) * u * (1 - v) + at(a, b - f) * (1 - u) * v + at(a - f, b - f) * u * v
    ) * 1.35;
  };
  const cells: [number, number][] = Array.from({ length: 90 }, (_, i) => [
    ((Math.sin(i * 91.7) * 43758.5) % 1 + 1) % 1,
    ((Math.sin(i * 47.3 + 3) * 24634.6) % 1 + 1) % 1,
  ]);
  for (let y = 0; y < (made ? 0 : n); y++)
    for (let x = 0; x < n; x++) {
      const soft = wrap(x, y, 4, 3) * 0.6 + wrap(x, y, 9, 11) * 0.3 + wrap(x, y, 21, 17) * 0.15;
      const ridge = 1 - Math.abs(wrap(x + 14 * wrap(x, y, 5, 31), y, 12, 23)) * 2.2;
      // the two nearest cells, compared by squared distance (a Math.hypot for each of 90 cells and 65 thousand points
      // was most of this texture's start); only the two nearest are taken to the root, with hypot as before
      let [m, m2] = [81, 81];
      let [a, b] = [0, 0];
      for (let c = 0; c < cells.length; c++) {
        const dx = Math.abs(x / n - cells[c][0]);
        const dy = Math.abs(y / n - cells[c][1]);
        const ex = Math.min(dx, 1 - dx);
        const ey = Math.min(dy, 1 - dy);
        const d = ex * ex + ey * ey;
        if (d < m) [m2, m, b, a] = [m, d, a, c];
        else if (d < m2) [m2, b] = [d, c];
      }
      const hyp = (c: number) => {
        const dx = Math.abs(x / n - cells[c][0]);
        const dy = Math.abs(y / n - cells[c][1]);
        return Math.hypot(Math.min(dx, 1 - dx), Math.min(dy, 1 - dy));
      };
      [m, m2] = [hyp(a), hyp(b)];
      const fine = wrap(x, y, 48, 41) * 0.7 + wrap(x, y, 110, 53) * 0.4;
      const k = (y * n + x) * 4;
      data[k] = 128 + soft * 127;
      data[k + 1] = Math.max(0, ridge) * 255;
      data[k + 2] = Math.min(1, (m2 - m) * 22) * 255;
      data[k + 3] = 128 + Math.max(-1, Math.min(1, fine)) * 127;
    }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};
void fbm;

export const COMMON = /* glsl */ `
uniform float time, hour, night, kindle, glowing, part, open, opened, lid, wind, wet, mistAmount, lampsIn;
uniform vec3 looked;
uniform vec3 sunDir, sunCol, mist, mistLow;
uniform vec4 focus;
uniform sampler2D detail;
`;
export const SWAY = /* glsl */ `
vec3 swayed(vec3 p, float s) {
  float g = sin(time * .55 + p.x * .021 + p.z * .017) * .6 + sin(time * 1.3 + p.x * .06 - p.z * .05) * .4;
  float f = sin(time * 3.1 + p.x * 1.7 + p.y * 1.3 + p.z * 1.9);
  p.xz += vec2(.9, .55) * s * (g * 1.1 + f * .14) * wind;
  p.y += s * f * .1 * wind;
  return p;
}
`;
/** The air: thin mist over the way, thick on the water and at the rim. */
export const MIST = /* glsl */ `
vec3 inMist(vec3 c, vec3 w, vec3 eye) {
  vec3 d = w - eye;
  float l = length(d);
  // Outside the valley there is nothing to look through.
  float outside = max(0., length(eye - vec3(0., 140., 0.)) - 330.);
  float t = max(0., l - outside - 70.);
  float low = exp(-max(w.y, 0.) * .055);
  float cloud = texture2D(detail, w.xz * .0011 + time * vec2(.0006, .0003)).r;
  float rim = smoothstep(240., 310., w.y + (cloud - .5) * 90.) * smoothstep(330., 460., length(w.xz) + (cloud - .5) * 60.);
  float a = 1. - exp(-t * (.0003 + low * .0008) * mistAmount * mix(.36, .6, night));
  // the lid of mist lies on the rim seen from afar; what stands right before the eye up there is not wrapped in it
  // and it is torn: in places the crowns stand clear of it, in others it lies thick
  float tear = smoothstep(.3, .7, texture2D(detail, w.xz * .0035 + time * vec2(.0004, -.0002)).r);
  a = max(a, min(.45, rim * mix(.08, .45, tear) * smoothstep(150., 450., l)));
  // far beyond the rim the jungle goes on into the haze: the land there melts into the mist, never a bare hill
  a = max(a, smoothstep(650., 1750., length(w.xz)) * .8 * smoothstep(60., 400., l));
  vec3 m = mix(mist, mistLow, clamp(low * .9 + (1. - w.y / 260.) * .22, 0., 1.));
  float toSun = pow(max(dot(normalize(d), sunDir), 0.), 5.);
  m += sunCol * toSun * .12 * (1. - night);
  return mix(c, m, a);
}
/** The forest parts before what one looks at. (who: whose the thing drawn here is, 0 for the city's.) */
bool parted(vec3 w, vec3 eye, float who) {
  // From outside one looks over the near rim, not at it.
  float out1 = length(eye.xz);
  // only from far away; from the first view one looks in through the gorge (ground.ts notchAt)
  if (out1 > 900.) {
    float r1 = length(w.xz);
    float side1 = dot(w.xz, eye.xz) / (r1 * out1 + 1e-4);
    // Not a straight cut: the near wall is lowered towards the middle of the view, so that its edge is a curved,
    // ragged lip, as when one looks into a crater from above.
    float rag = texture2D(detail, vec2(atan(w.x, w.z) * .9, w.y * .006)).r;
    float k = smoothstep(.42, .97, side1);
    if (r1 > 300. && k > 0. && w.y > mix(300., 4., k) + (rag - .5) * 40.) return true;
  }
  vec3 e = eye - focus.xyz;
  float L = length(e);
  e /= L;
  vec3 q = w - focus.xyz;
  float a = dot(q, e);
  float d = length(q - e * a);
  float r = focus.w * (1.2 - .55 * a / L);
  // A clean edge, never a sieve: dithered fading reads as a dotted ghost of a branch across the view.
  float k = smoothstep(focus.w * 1.12, focus.w * 1.12 + 5., a) * (1. - smoothstep(r, r * 1.25 + 2., d)) * part;
  if (distance(w, eye) < 1.6) return true;
  // before a building the forest is gone right up to it, and the building itself stays whole, however far its stalk, its
  // ropes or its eaves reach towards the eye
  if (looked.x > -.5)
    return part > .5 && a > looked.y && d < r * 1.125 + 1. && length(q.xz) > looked.y * looked.z && abs(who - looked.x) > .5;
  return k > .5;
}
`;

const VERT_HEAD = /* glsl */ `
${COMMON}
${SWAY}
attribute vec4 tint;
attribute vec4 glow;
attribute float tag;
varying vec3 vW, vTint, vN;
varying float vKind, vTag;
varying vec4 vGlow;
#ifdef LEAF_NEAR
varying vec4 vLeaf;
#endif
`;
/**
 * Near leaves (green/blade.ts): the outline each is cut to, and its veins, from its own coordinates. `a` is the
 * distance from the midrib in shares of the widest half, `v` the way from stalk (0) to tip (1). Above 0 is leaf.
 */
const LEAF_EDGE = /* glsl */ `
#ifdef LEAF_NEAR
varying vec4 vLeaf;
float leafS(float x) { return sin(3.14159 * clamp(x, 0., 1.)); }
float leafIn(int k, float v, float a) {
  if (k == 4) {
    float e = sqrt(max(0., 1. - (2. * v - 1.) * (2. * v - 1.)));
    return v > .3 ? e - a : min(e - a, a - (.3 - v) * .75);
  }
  if (k == 5) {
    float e = pow(leafS(pow(v, .62)), .7);
    e = max(e, .8 * sqrt(max(0., 1. - pow((v - .12) / .2, 2.))));
    return v > .2 ? e - a : min(e - a, a - (.2 - v) * 1.1);
  }
  if (k == 3) return pow(leafS(pow(v, .6)), .9) - a;
  if (k == 8) {
    float e = pow(leafS(pow(v, .55)), .6) * min(1., .2 + v * 3.);
    return v < .92 ? e - a : min(e - a, a - (v - .92) * 1.2);
  }
  if (k == 9) return pow(min(1., (1. - v) * 1.6), .8) * min(1., .35 + v * 6.) - a;
  // a far card: a lens pointed at both ends, inside its four sides (sin x < x keeps it there)
  if (k == 11) return .6 * leafS(v) - a;
  if (k == 10) {
    // hanging moss: strands of many lengths that wander a little
    float x = a * 6. + sin(v * 7. + floor(a * 6.) * 1.7) * .15;
    float end = .5 + .5 * fract(sin(floor(x) * 78.233) * 43758.5453);
    return min(1. - a, min(end - v, .24 * (1. - .6 * v / end) - abs(fract(x) - .5)));
  }
  if (k == 6 || k == 7) {
    // a stalk, and leaflets slanting towards the tip; a fern's are lobed again
    // the leaflets shorten towards the tip, and a fern's curve forward along their length
    float env = pow(leafS(pow(v, .62)), 1.25) * smoothstep(.04, .16, v);
    float n = k == 6 ? 15. : 24.;
    float x = fract(v * n - a * (k == 6 ? 1.3 + a * 2.2 : 2.4)) - .5;
    float pw = (k == 6 ? .38 * (.86 + .14 * sin(a * 40.)) : .22) * (1. - .7 * a / max(env, .05));
    return max(.045 - a, min(env - a, pw - abs(x)));
  }
  float env = pow(leafS(pow(v, k == 2 ? .8 : .72)), k == 2 ? .7 : .75);
  if (k == 2) return env * mix(.4, 1., smoothstep(.15, .85, .5 + .5 * cos(v * 15.7 - .6))) - a;
  // the drip tip: the outline draws in to a long point
  env *= mix(1., env, smoothstep(.55, 1., v));
  return env * (1. + .025 * sin(v * 47.)) - a;
}
/** veins, 0 to 1 */
float leafVein(int k, float v, float a) {
  if (k == 6 || k == 7) {
    float x = fract(v * (k == 6 ? 15. : 24.) - a * (k == 6 ? 1.3 + a * 2.2 : 2.4)) - .5;
    return max(1. - smoothstep(.02, .045, a), (1. - smoothstep(.03, .1, abs(x))) * .6);
  }
  if (k == 9) return (1. - smoothstep(.02, .06, a)) * .8 + (1. - smoothstep(.0, .12, abs(fract(a * 5.) - .5))) * .25;
  if (k == 8) return (1. - smoothstep(.0, .15, abs(fract(a * 4. + v * .5) - .5))) * .3;
  if (k == 10 || k == 11) return 0.;
  float mid = 1. - smoothstep(.015, .05, a);
  float side = 1. - smoothstep(.02, .07, abs(fract(v * (k == 4 || k == 5 ? 5. : 7.) - a * 1.1 + .5) - .5));
  return max(mid, side * (1. - smoothstep(.15, .95, a)) * .55);
}
#endif
`;
const FRAG_HEAD = /* glsl */ `
${COMMON}
${MIST}
varying vec3 vW, vTint, vN;
varying float vKind, vTag;
varying vec4 vGlow;
float hash1(float n) { return fract(sin(n * 78.233) * 43758.5453); }
vec4 tri(vec3 p, vec3 n) {
  vec3 b = pow(abs(n), vec3(4.));
  b /= b.x + b.y + b.z;
  return texture2D(detail, p.zy) * b.x + texture2D(detail, p.xz) * b.y + texture2D(detail, p.xy) * b.z;
}
// Close by, a texel of the detail is many pixels wide: read between texels with a smooth step, not a straight line,
// so that an edge or a bump made from it shows no squares (with the true gradients, so the mip level stays right).
vec4 smoothTex(vec2 uv) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec2 q = uv * 256. + .5;
  vec2 i = floor(q), f = q - i;
  return textureGrad(detail, (i + f * f * (3. - 2. * f) - .5) / 256., dx, dy);
}
vec4 triN(vec3 p, vec3 n) {
  vec3 b = pow(abs(n), vec3(4.));
  b /= b.x + b.y + b.z;
  return smoothTex(p.zy) * b.x + smoothTex(p.xz) * b.y + smoothTex(p.xy) * b.z;
}
// How much of a grain this fine (texture repeats per unit) the bump may show here: none where a texel is near a pixel,
// whose derivatives are taken per block of four pixels and showed as squares.
float fineOk(float freq) {
  return 1. - smoothstep(.3, .8, length(fwidth(vW)) * freq * 256.);
}
${LEAF_EDGE}
`;
/** What each material does to its colour, and how rough it is to the light. `h` is its height for the bump. */
const LOOK = /* glsl */ `
  int kind = int(vKind + .5);
  #ifdef LEAF_NEAR
  // a near leaf is cut to its own outline; a leaf right at the eye has drawn back already (leaves.ts), and close by
  // whole tufts are thinned a little (never single pixels), so the view goes through
  float leafA = abs(vLeaf.x);
  int leafK = int(vLeaf.z + .5);
  if (kind == 4 && leafK > 0 && leafIn(leafK, vLeaf.y, leafA) < 0.) discard;
  if (kind == 4 && vTag < (1. - smoothstep(6., 26., distance(vW, cameraPosition))) * .45) discard;
  #else
  // a leaf right at the eye would be a pale sheet across the picture: it is not drawn
  if (kind == 4 && distance(vW, cameraPosition) < 9.) discard;
  // and close by, whole tufts are thinned out (never single pixels): near leaves stay few and the view goes through
  if (kind == 4 && vTag < (1. - smoothstep(9., 34., distance(vW, cameraPosition))) * .7) discard;
  #endif
  vec3 N0 = normalize(vN);
  vec3 tcol = vTint * vTint;
  float h = 0., gloss = 0., thin = 0., bump = 1.;
  // how much of the tread's moss is dusk moss, which shines after the Kindling: in specks and clumps, never a band;
  // and whether it is the moss of a way that opens only at night, which is seen from further off
  float dusk = 1., nightway = 0.;
  vec4 near4 = vec4(.5);
  float eyeD = distance(vW, cameraPosition);
  float close = 1. - smoothstep(60., 420., eyeD);
  if (kind == 0 || kind == 13 || kind == 14) {
    vec3 q = vW * vec3(.085, abs(N0.y) > .75 ? .085 : .014, .085);
    vec4 a = tri(q, N0);
    vec4 b = tri(vW * vec3(.33, .07, .33), N0);
    // the coarse ridges' texels are large: close up their bump would show as squares, so the fine grain takes over
    float nearBump = smoothstep(5., 40., eyeD);
    h = a.g * 1.5 * mix(.15, 1., nearBump) + b.g * .5 * close * fineOk(.33);
    tcol *= .62 + a.g * .62 + (b.a - .5) * .5 * close;
    // Moss lies where water stays: on top, and in the wet furrows.
    // close by the coarse texture's texels would show as squares in the moss's edge: its edge is softer there
    float m = smoothstep(.2, .95, N0.y * .95 + (a.r - .5) * mix(.7, 1.7, smoothstep(6., 45., eyeD)) + (b.r - .5) * .5 * close + smoothstep(60., 0., vW.y) * .22);
    if (kind == 0 && eyeD < 70.) {
      // up close moss never ends in a line: where it thins it breaks into cushions, then specks, then bare bark,
      // and the cushions stand up from the bark
      vec4 f = triN(vW * .2, N0);
      float t = f.b * .4 + f.a * .6;
      float near = 1. - smoothstep(35., 70., eyeD);
      // and its reach is measured by a noise as fine one way as the other: the coarse one is stretched up the flanks,
      // and its texels showed as steps
      float m1 = smoothstep(.2, .95, N0.y * .95 + (triN(vW * .11, N0).r - .5) * 1.3 + (b.r - .5) * .5 + smoothstep(60., 0., vW.y) * .22);
      m = mix(m, smoothstep(t - .14, t + .14, m1 * 1.3 - .15), near);
      h += m * (f.b * .5 + f.a * .3) * near;
    }
    if (kind == 0) tcol = mix(tcol * 1.25, vec3(.13, .235, .05) * (.5 + a.a * 1.1), m * .62);
    // Anwe's ridges stay bare and silver; moss only in the deepest folds
    if (kind == 14) tcol = mix(tcol * 1.2, vec3(.13, .235, .05) * (.5 + a.a * 1.1), m * .2 * smoothstep(.12, .03, dot(tcol, vec3(.33))));
    bump = 1.05;
  } else if (kind == 1) {
    vec4 a = tri(vW * .11, N0);
    vec4 b = tri(vW * .6, N0);
    h = a.r + b.a * .5 * close;
    tcol *= .55 + a.r * .7 + (b.a - .5) * .7 * close;
  } else if (kind == 2) {
    vec4 a = tri(vW * .05, N0);
    vec4 b = tri(vW * .32, N0);
    tcol *= .82 + a.r * .36;
    tcol = mix(tcol, tcol * 1.5 + .04, smoothstep(.72, .85, b.b) * .0 + smoothstep(.62, .8, a.a) * .25);
    h = a.r * .6 + b.a * .12 * close;
    gloss = .55;
    thin = .25;
  } else if (kind == 3) {
    thin = .8;
    gloss = .1;
  } else if (kind == 4) {
    thin = 1.;
    gloss = .35;
    #ifdef LEAF_NEAR
    if (leafK > 0) {
      // veins only where they are bigger than a pixel
      float vein = leafVein(leafK, vLeaf.y, leafA) * (1. - smoothstep(25., 80., eyeD));
      // one leaf is a little yellower, the next a little bluer
      tcol *= vec3(1. + .16 * vLeaf.w, 1. + .03 * vLeaf.w, 1. - .32 * vLeaf.w);
      // darker at the stalk and in the middle, lighter towards the edge
      tcol *= .86 + .2 * vLeaf.y;
      #ifdef LEAF_SIDES
      if (gl_FrontFacing) tcol *= 1. + vein * .38;
      // the underside is darker and greyer, its veins stand out pale (a petal and a strand of moss have none)
      else if (leafK < 8) tcol = tcol * vec3(.6, .68, .56) * (1. + vein * .55);
      #endif
      // against the light the veins are what stops it
      thin = 1. - vein * .55;
      #ifdef LEAF_SIDES
      gloss = gl_FrontFacing ? .45 : .1;
      #endif
    }
    #endif
  } else if (kind == 5) {
    vec4 b = tri(vW * vec3(.16, .5, .16), N0);
    tcol *= .86 + b.g * .22;
    h = b.g * .3 * close;
    thin = .7;
  } else if (kind == 7) {

    // rock: grain at three sizes, never a pattern that repeats; moss on its tops and in patches on the face; black wet
    // streaks where water runs down
    vec4 a = tri(vW * .021, N0);
    vec4 b = tri(vW * .083, N0);
    vec4 c = tri(vW * .29, N0);
    float near = 1. - smoothstep(12., 110., eyeD);
    // the bump from the broad grain only: the fine one's texels would show as steps close by
    h = a.r * 2.4 + b.g * .5 * (1. - near * .6);
    tcol *= .5 + a.r * .65 + (b.g - .5) * .35 + (c.a - .5) * .25 * near;
    float m = smoothstep(.05, .8, N0.y * .9 + (b.r - .5) * 1.4 + (a.b - .5) * 1.2 + smoothstep(90., 0., vW.y) * .25);
    float run = smoothstep(.6, .78, tri(vW * vec3(.09, .005, .09), N0).g + (b.a - .5) * .15) * (1. - abs(N0.y));
    tcol = mix(tcol, vec3(.06, .14, .035) * (.6 + b.a + (c.r - .5) * .6 * near), m * .85);
    tcol = mix(tcol, vec3(.02, .025, .02), run * .7);
    gloss = run * .5;
    bump = 1.1;
  } else if (kind == 8) {
    // a road's tread (roads.ts) says how near its edge each point is
    float sub8 = (vKind - 8.) * 12. + 4.;
    if (sub8 > 4.5) {
      float e = clamp((sub8 - 5.) / 4., 0., 1.);
      vec4 a = tri(vW * .085, N0);
      vec4 b = tri(vW * vec3(.33, .07, .33), N0);
      // the fine grain only where one can see it
      vec4 f = vec4(.5);
      if (eyeD < 90.) f = mix(triN(vW * .2, N0), f, smoothstep(60., 90., eyeD));
      float t = f.b * .4 + f.a * .6;
      // the edge frays into the moss on the bark below: clumps reach in, specks lie between, and past them the
      // tread is gone and the root's own mossed bark is seen
      float fray = e + (a.r - .5) * .4 + (t - .5) * .35;
      if (fray > .9) discard;
      vec3 bark = tcol * (.62 + a.g * .62 + (b.a - .5) * .5 * close);
      vec3 moss = mix(bark * 1.25, vec3(.13, .235, .05) * (.5 + a.a * 1.1), .62);
      // what feet have worn: the same bark, its ridges trodden low and polished, palest where most feet go
      vec3 worn = tcol * (.8 + a.g * .22 + (b.a - .5) * .22) * mix(1.1, .92, e);
      float green = smoothstep(.4, .72, fray);
      dusk = smoothstep(.5, .75, t) * smoothstep(.5, .8, fray);
      // a strip tinted green is moss all over (roads.ts MOSS): thick in its middle, thinning out into single clumps
      nightway = smoothstep(.1, .25, tcol.g - tcol.r);
      if (nightway > .5) {
        green = 1.;
        moss = vec3(.07, .15, .04) * (.5 + a.a * 1.1);
        dusk = smoothstep(.36, .7, t + (a.g - .5) * .5) * (1. - smoothstep(.45, .88, fray));
      }
      tcol = mix(worn, moss, green);
      h = (a.g * .35 + b.g * .25 * close * fineOk(.33)) * (1. - green) + (f.b * .5 + f.a * .3) * green;
      gloss = .3 * (1. - green);
    } else {
      vec4 b = tri(vW * vec3(.5, .5, .5), N0);
      tcol *= .75 + b.g * .3 + (b.a - .5) * .4 * close;
      h = b.g * .4 * close;
      gloss = .4;
      // the moss at the rim of a landing shines in clumps too, and is no painted ring
      dusk = smoothstep(.47, .68, b.b * .4 + b.a * .6);
    }
  } else if (kind == 9) {
    thin = .8;
    gloss = .2;
  } else if (kind == 16) {
    // cords in a diamond mesh, knotted where they cross; between them nothing
    vec2 q = vec2(vW.x + vW.z, vW.x - vW.z) * 1.05 + vW.y * .2;
    vec2 g = abs(fract(q) - .5);
    float cord = .5 - max(g.x, g.y);
    if (cord > .045 + eyeD * .0012) discard;
    thin = .3;
  } else if (kind == 11) {
    // a grown hull (halls, pods, gourds): a rind mottled light and dark, soft veins running over it and a fine grain,
    // never one flat colour (#24)
    vec4 b = triN(vW * vec3(.32, .5, .32), N0);
    vec4 c = tri(vW * vec3(1.3, 1.1, 1.3), N0);
    float fine = fineOk(1.3);
    float vein = (1. - smoothstep(.0, .05, abs(b.r - .5))) * fineOk(.5);
    tcol *= .8 + b.g * .26 + (c.a - .5) * .18 * fine;
    tcol = mix(tcol, tcol * .74, vein * .5);
    h = b.g * .2 + c.a * .1 * fine - vein * .14;
    thin = .25;
  } else if (kind == 10) {
    // a mushroom's stem: soft fibres up it, short and broken, never one stripe from foot to cap, and a fine grain
    vec4 b = triN(vW * vec3(.6, .22, .6), N0);
    vec4 c = tri(vW * vec3(1.7, .9, 1.7), N0);
    float fine = fineOk(1.7);
    // the finest grain fades where it would be smaller than a pixel: there it was a speckle of squares
    tcol *= .8 + b.g * .22 + (c.a - .5) * .25 * fine;
    h = b.g * .25 * fineOk(.6) + c.a * .2 * fine;
    thin = .2;
  }
`;
/**
 * Water, spray and light shafts fade by how much of the picture they cover (flow.ts, air.ts; FINISH 7b). `COVER.off`, set
 * before the world is built, leaves that out: the planted fault for dev/laby-cover.mjs, which must then see the pale
 * sheets again.
 */
export const COVER = { off: false };
export const skin = (o: { side?: THREE.Side; leaf?: boolean; vertex?: string; head?: string; inside?: boolean; mirror?: boolean; near?: boolean | "cut" } = {}) => {
  const m = new THREE.MeshLambertMaterial({ side: o.side ?? THREE.FrontSide });
  // near leaves: their own outline, veins and underside (green/blade.ts)
  // (afar, "cut": the outline and hue only, lit as one crown, no underside of its own)
  if (o.near) m.defines = o.near === true ? { LEAF_NEAR: "", LEAF_SIDES: "" } : { LEAF_NEAR: "" };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\n${VERT_HEAD}\n${o.head ?? ""}`)
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        vec3 transformed = position;
        vTint = tint.rgb;
        // the kind, with the point's small number (mesh.ts Sheet.sub) as a share beside it: kind - 1/3 to kind + 5/12
        vKind = tint.a * 255. / 12. - 1. / 3.;
        vGlow = glow;
        vTag = tag;
        vec3 worldN = normal;
        ${o.vertex ?? "transformed = swayed(transformed, fract(tag));"}
        vN = worldN;
        vW = transformed;
        ${o.mirror ? "transformed.xz += sin(transformed.yx * 1.7 + time * vec2(1.1, .8)) * .1;" : ""}
        `,
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAG_HEAD}`)
      .replace(
        "#include <clipping_planes_fragment>",
        /* glsl */ `
        ${o.mirror ? "if (vW.y < 0.) discard;" : "if (vW.y < -.7 && int(vKind + .5) == 1) discard; if (parted(vW, cameraPosition, floor(vTag + 1e-4))) discard;"}
        ${LOOK}
        `,
      )
      .replace("#include <color_fragment>", "diffuseColor.rgb = tcol;")
      .replace(
        "#include <normal_fragment_begin>",
        /* glsl */ `
        #include <normal_fragment_begin>
        {
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          float hx = dFdx(h), hy = dFdy(h);
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
          float det = dot(dx, r1);
          vec3 g = sign(det) * (hx * r1 + hy * r2) * bump * (kind == 0 || kind == 1 || kind == 7 ? .42 : .6);
          vec3 bent = normalize(abs(det) * normal - g + normal * 1e-6);
          normal = normalize(mix(normal, bent, .8));
        }
        `,
      )
      .replace(
        "#include <lights_fragment_end>",
        /* glsl */ `
        #include <lights_fragment_end>
        {
          // Shafts: the canopy opens here and there, and the openings wander.
          vec3 sp = vW - sunDir * (vW.y / max(sunDir.y, .2));
          float gate = texture2D(detail, sp.xz * .0021 + vec2(time * .0006, time * .0004)).r;
          float fine = texture2D(detail, sp.zx * .013 + vec2(sin(time * .11) * .01)).r;
          float under = smoothstep(330., 150., vW.y);
          float sunIn = mix(1., smoothstep(.34, .62, gate) * (.45 + fine * 1.1) + .12, under * .82);
          reflectedLight.directDiffuse *= sunIn;
          vec3 V = normalize(cameraPosition - vW);
          float back = max(dot(-N0, sunDir), 0.) * .7 + pow(max(dot(-V, sunDir), 0.), 4.) * .8;
          reflectedLight.directDiffuse += tcol * (kind == 4 ? vec3(1.05, 1.15, .45) : vec3(1.1, .95, .8)) * sunCol * back * thin * sunIn * .8 * (1. - night);
          // The deeper, the bluer and darker.
          float deep = mix(.86, 1.06, smoothstep(-5., 170., vW.y));
          reflectedLight.indirectDiffuse *= mix(deep, .55 + .45 * deep, night);
          float fres = pow(clamp(1. - dot(V, N0), 0., 1.), 3.);
          // wet (the mood's rain, weather.ts): bark and moss go darker and their highlights sharper, never a pale rim of
          // mist round every near surface (#41)
          reflectedLight.indirectDiffuse *= 1. - wet * .22;
          reflectedLight.directDiffuse *= 1. - wet * .18;
          reflectedLight.indirectDiffuse += (gloss + wet * .08) * fres * mist * .22 * (1. - night * .8);
          vec3 Hh = normalize(V + sunDir);
          reflectedLight.directDiffuse += sunCol * pow(max(dot(N0, Hh), 0.), mix(26., 60., wet)) * (gloss + wet * .9) * .22 * sunIn * (1. - night);
        }
        `,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `
        {
          // The light reaches this point when the glim has come so far.
          float lit = smoothstep(vGlow.a - .004, vGlow.a + .02, kindle) * glowing;
          float flare = exp(-abs(kindle - vGlow.a - .02) * 70.) * step(.001, kindle) * glowing;
          vec3 g = vGlow.rgb * vGlow.rgb * 2. * lampsIn;
          // Where many lamps meet, wood stays wood: the more light there already is, the less each adds.
          g *= 1.15 / (1. + .8 * max(g.r, max(g.g, g.b)));
          totalEmissiveRadiance += (tcol * 1.5 + .035) * g * (lit + flare * 1.1) * 2.1;
          if (kind == 6) {
            float own = hash1(floor(vTag) + floor(vW.y * .22) * 3.1);
            float awake = step(.16, own);
            totalEmissiveRadiance += vTint * vTint * lit * mix(.22, 1.5, awake);
            diffuseColor.rgb *= .5;
          }
          if (kind == 8) {
            // Dusk moss along the edges of what is walked: a safe path is green.
            float w8 = clamp(.2 + (1. - vW.y / 290.) * .72, 0., .98);
            float moss = smoothstep(.0, .07, tcol.g - tcol.r * .82);
            totalEmissiveRadiance += vec3(.01, .09, .03) * (1. + 3.2 * nightway) * moss * dusk * smoothstep(w8, w8 + .03, kindle) * glowing;
          }
          if (kind == 12) totalEmissiveRadiance += vTint * vTint * (lit + flare) * 1.9;
          {
            // The Kindling: a ring of white-gold light comes down the Tree and its boughs, fold by fold, and what it
            // has passed keeps a warm afterglow until the night has taken over.
            float wy = clamp(.2 + (1. - vW.y / 290.) * .72, 0., .98);
            float during = step(.001, kindle) * (1. - smoothstep(1., 1.06, kindle));
            // on her and on the boughs near her; further out it is a shimmer, for there the glim itself brings the light
            // (as bright as by day, it lit the ground round homes that no light had reached yet)
            float out0 = length(vW.xz);
            float nearTree = smoothstep(150., 50., out0) + .1 * smoothstep(260., 130., out0) * smoothstep(50., 150., out0);
            // it comes from her: what is turned to her has it, what is turned away has little
            nearTree *= .35 + .65 * smoothstep(-.5, .6, dot(N0, normalize(vec3(-vW.x, 60., -vW.z))));
            float ring = exp(-abs(kindle - wy - .01) * 22.);
            float after = smoothstep(wy - .02, wy + .04, kindle) * (1. - smoothstep(wy + .04, wy + .5, kindle));
            vec3 gold = vec3(1., .78, .36);
            totalEmissiveRadiance += (tcol * 2. + .06) * gold * (ring * 1.15 + after * .32) * during * nearTree * glowing;
            // leaves between the eye and the Tree let its light through: no flat black shapes before the glow
            if (kind == 4) {
              vec3 toTree = normalize(vec3(0., 180., 0.) - vW);
              float behind = pow(max(dot(toTree, normalize(vW - cameraPosition)), 0.), 4.);
              totalEmissiveRadiance += tcol * vec3(1., .82, .45) * behind * during * glowing * smoothstep(480., 120., length(vW.xz)) * 1.4;
            }
          }
          if (kind == 15) totalEmissiveRadiance += vTint * vTint * (.25 + .75 * pow(.5 + .5 * sin(time * .7 + hash1(floor(vTag)) * 6.3), 3.)) * lit * 1.6;
          if (kind == 14) {
            // Dusk moss in the deep folds of Anwe's bark, green, woken as the light comes down past it.
            float w14 = clamp(.2 + (1. - vW.y / 290.) * .72, 0., .98);
            // only in the deepest folds, in specks: most of her bark stays dark, so that the light means something
            float fold = 1. - smoothstep(.015, .06, dot(vTint * vTint, vec3(.3, .55, .15)));
            float speck = smoothstep(.62, .85, tri(vW * .16, N0).r);
            totalEmissiveRadiance += vec3(.012, .08, .035) * fold * speck * smoothstep(w14, w14 + .04, kindle) * glowing;
          }
        }
        `,
      )
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        outgoingLight = inMist(outgoingLight, vW, cameraPosition);
        // One point that is no number would spread over the whole picture.
        outgoingLight = min(max(outgoingLight, vec3(0.)), vec3(9.));
        if (!(outgoingLight.r + outgoingLight.g + outgoingLight.b < 99.)) outgoingLight = vec3(0.);
        #include <opaque_fragment>
        `,
      );
    // a near leaf has two sides: the one turned away is lit as such
    if (o.leaf || o.mirror) s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", `vec3 normal = normalize((viewMatrix * vec4(vN, 0.)).xyz)${o.near === true ? " * (gl_FrontFacing ? 1. : -1.)" : ""}; vec3 nonPerturbedNormal = normal;`);
  };
  m.customProgramCacheKey = () => JSON.stringify([o.leaf, o.vertex, o.head, o.inside, o.mirror, o.near]);
  return m;
};
/** A day-way furls into its ends at dusk; a night-way uncoils from them after dark (net.ts openAt, the same hours). */
export const FOLD_HEAD = /* glsl */ `
attribute vec4 fold;
float openNow(vec4 f) {
  float sh = fract(f.w);
  float h = mod(hour, 24.);
  float day = smoothstep(5.6 + sh, 6.05 + sh, h) * (1. - smoothstep(18. + sh, 18.45 + sh, h));
  float night = max(smoothstep(19.2 + sh, 19.7 + sh, h), 1. - smoothstep(4.2 + sh, 4.7 + sh, h));
  return f.w < 1.9 ? day : night;
}
`;
export const FOLD = /* glsl */ `
  float o = openNow(fold);
  // the middle furls first: a point goes towards its end as the way closes, and is a knot of leaf there when closed
  transformed = fold.xyz + (transformed - fold.xyz) * mix(.03, 1., o);
  transformed = swayed(transformed, fract(tag) + (1. - o) * .2);
`;
/** Shadows bend with the wind, too, but nothing is parted in them. */
export const shade = (o: { vertex?: string; head?: string } = {}) => {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\n${COMMON}\n${SWAY}\nattribute float tag;\n${o.head ?? ""}`)
      .replace("#include <begin_vertex>", `vec3 transformed = position; vec3 worldN = vec3(0.);\n${o.vertex ?? ""}`);
  };
  m.customProgramCacheKey = () => JSON.stringify(["d", o.vertex, o.head]);
  return m;
};

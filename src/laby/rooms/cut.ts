/**
 * How a building opens where it stands. One rule, shared by its outside, the wood it grew in and the rooms inside:
 * within the building's round (or drawn with its tag), what lies on the eye's side above a kerb is cut away, so one
 * looks in as into a cut fruit. That building's panes are dropped, so its windows look out on the real city.
 *
 * Nothing in the lead's skin is changed: `cutSkin` wraps a material once, after the skin's own patch.
 */
import * as THREE from "three";

export const CUT = {
  /** the middle (x, z), the radius of its round, and the tag (`who`) of its outside */
  cutA: { value: new THREE.Vector4(0, 0, 0, -1) },
  /** the eye's side over the ground (x, z), how far past the middle the cut stands, and 1 while anything is open */
  cutB: { value: new THREE.Vector4(0, 1, 1e6, 0) },
  /** kerb (below it nothing is cut), top (above it nothing is cut), lid (above it all of the round is gone), and
   *  1 when the things inside are cut too (all floors at once) */
  cutC: { value: new THREE.Vector4(-1e6, 1e6, 1e6, 0) },
  /** the eye, and 1 while the way to it is cleared */
  cutD: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** what is looked at (the open floor's middle), and the round the way widens to there */
  cutE: { value: new THREE.Vector4(0, 0, 0, 1) },
  /** inside the shown floor: its round (0: none), from which height to which, and its core. Nothing of the outside
   *  is drawn there while it is open: no leaf, limb or ornament of the outside hangs in the room */
  cutF: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** with all floors open: up to here the things inside stand whole, on the eye's side as well. It is the lowest floor:
   *  nothing lies below it to look at, and half of it would lie there bare */
  cutG: { value: -1e6 },
  /** 1 while a great cap stands open on all floors: its round is then clear on the far side as well. Another great cap's
   *  hat, or a road, that grew into it would else hang between the floors, cut to a comb */
  cutH: { value: 0 },
};

/** What is cut. `stuff`: the things inside, which stand only while one floor is shown alone. */
export const cutGlsl = (stuff: boolean, own = false) => /* glsl */ `
uniform vec4 cutA, cutB, cutC, cutD, cutE, cutF;
uniform float cutG, cutH;
/** Between the eye and the open building, what would stand in the way is not drawn: leaves, limbs, other homes. */
bool cutTube(vec3 w) {
  if (cutD.w < .5) return false;
  vec3 v = cutE.xyz - cutD.xyz;
  float L = length(v);
  float t = dot(w - cutD.xyz, v) / (L * L);
  if (t <= 0. || t >= 1.) return false;
  // inside the building's round its own cut decides; outside it, the way is cleared up to the building's middle
  vec2 c = w.xz - cutA.xy;
  if (dot(c, c) < cutA.z * cutA.z) return false;
  // what lies at or below the rim of the shown floor is no hindrance: the platforms and roads round it stay
  if (w.y < cutC.x) return false;
  return length(w - cutD.xyz - v * t) < mix(2.2, max(cutE.w, cutA.z) * 1.35, t);
}
/** Leaves are not left about an open home on any side: they would poke through its floors and walls. */
bool cutLeaf(vec3 w) {
  if (cutB.w < .5) return false;
  vec2 d = w.xz - cutA.xy;
  float r = cutA.z * 1.6 + 4.;
  // on the eye's side, all the way out to the eye: nothing hangs across the view into the open room
  float e = length(cutD.xz - cutA.xy) + 4.;
  if (dot(d, cutB.xy) > 0. && dot(d, d) < e * e) r = e;
  return dot(d, d) < r * r && w.y > cutC.x - 6. && w.y < max(cutC.y, cutD.y) + 2.;
}
bool cutAway(vec3 w, float tag, float kind) {
  if (cutB.w < .5) return false;
  ${stuff ? "if ((cutC.w < .5 && w.y < cutC.z) || w.y < cutG) return false;" : ""}
  vec2 d = w.xz - cutA.xy;
  ${own ? "" : "{ vec2 e = w.xz - cutE.xz; float q = dot(e, e); if (cutF.x > 0. && q < cutF.x * cutF.x && q > cutF.w * cutF.w && w.y > cutF.y && w.y < cutF.z) return true; }"}
  bool mine = abs(floor(tag + .001) - cutA.w) < .5;
  // the building's own outside above the rim of what is shown goes, all round: its rooms stand there with their own
  // walls, and what hung on the outside (gourds, fins, eaves) would hang on nothing
  ${own ? "" : "if (mine && cutF.x > 0. && w.y > cutC.x) return true;"}
  bool near = dot(d, d) < cutA.z * cutA.z && w.y > cutC.x - .05 && w.y < cutC.y + 1.;
  if (!(mine || near)) return false;
  ${stuff ? "" : "if (mine && int(kind + .5) == 6) return true;"}
  if (w.y > cutC.z) return true;
  if (w.y < cutC.x || w.y > cutC.y) return false;
  ${stuff || own ? "" : "if (cutH > .5) return true;"}
  return dot(d, cutB.xy) > cutB.z;
}
`;

const done = new WeakSet<THREE.Material>();
/**
 * Adds the cut to a material that the skin has made (it has `vW`, `vTag` and `vKind`). Materials without them are
 * left alone. `stuff` for the things inside a room.
 */
export const cutSkin = (m: THREE.Material, stuff = false, own = false) => {
  if (done.has(m) || !m.onBeforeCompile) return m;
  done.add(m);
  const before = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    const skinned = /varying float vKind, vTag;/.test(s.fragmentShader);
    // anything else that knows where it is in the world (glim and water in their channels) is cleared from the way too
    if (!skinned && !/parted\(vW/.test(s.fragmentShader)) return;
    Object.assign(s.uniforms, CUT);
    const leaf = /attribute vec4 iAt|iAt/.test(s.vertexShader);
    // leaves, as tufts or as sheets of leaf, and whatever sways (lianas, hanging roots, silk) go from all round an open
    // home; the rooms' own are never cut so
    const test = skinned
      ? `cutAway(vW, vTag, vKind)${stuff ? "" : " || cutTube(vW)"}${leaf ? " || cutLeaf(vW)" : own ? "" : " || ((int(vKind + .5) == 4 || fract(vTag) > .05) && vW.y > cutC.x && cutLeaf(vW))"}`
      : "cutAway(vW, -9., -1.) || cutTube(vW)";
    s.fragmentShader = s.fragmentShader.replace(/void main\(\)\s*\{/, `${cutGlsl(stuff, own)}\nvoid main() {\n  if (${test}) discard;`);
  };
  m.customProgramCacheKey = () => `${key ? key() : ""}|cut${stuff ? "s" : ""}${own ? "o" : ""}`;
  m.needsUpdate = true;
  return m;
};

/** The same rule in numbers, for clicks and for the checks: is this point cut away now? */
export const isCut = (p: readonly number[], tag: number, kind: number, stuff = false) => {
  const [a, b, c] = [CUT.cutA.value, CUT.cutB.value, CUT.cutC.value];
  if (b.w < 0.5) return false;
  if (stuff && ((c.w < 0.5 && p[1] < c.z) || p[1] < CUT.cutG.value)) return false;
  const [dx, dz] = [p[0] - a.x, p[2] - a.y];
  const mine = Math.abs(Math.floor(tag + 0.001) - a.w) < 0.5;
  if (!stuff && mine && CUT.cutF.value.x > 0 && p[1] > c.x) return true;
  const near = dx * dx + dz * dz < a.z * a.z && p[1] > c.x - 0.05 && p[1] < c.y + 1;
  if (!(mine || near)) return false;
  if (!stuff && mine && kind === 6) return true;
  if (p[1] > c.z) return true;
  if (p[1] < c.x || p[1] > c.y) return false;
  if (!stuff && CUT.cutH.value > 0.5) return true;
  return dx * b.x + dz * b.y > b.z;
};

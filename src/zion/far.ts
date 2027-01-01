/**
 * The far land: the canyon's walls beyond the city, three rings of mesas, buttes and arches, each farther and paler.
 * Not paper (audit A9): every form has a plan of its own, cliffs with ledges between them, beds of rock, a broken
 * rim, talus spread at its foot, and gaps between the forms through which the next ring shows. Three natural arches
 * stand where the first view and the wide view see them. Haze thickens with distance and low down, near the fog.
 *
 * `FAR` is the plan in numbers, for checks; `farLand` draws it, one mesh per ring (three draw calls).
 */
import * as THREE from "three";
import type { Light } from "./air";
import { cos, dice, mix, noise, sin, smooth, TAU } from "./base";

export type FarKind = "mesa" | "butte" | "steps" | "arch";
export interface FarForm {
  id: string;
  ring: number;
  kind: FarKind;
  /** angle round the city (x = sin a, z = cos a) and distance of its middle */
  a: number;
  dist: number;
  /** half its length along the ring and half its depth across it */
  half: number;
  deep: number;
  /** height of its top, and of the fog line it rises from */
  top: number;
  /** cliffs from the top down (1 to 3), each with a ledge under it */
  cliffs: number;
  seed: number;
  /** a lighter or darker rock, 0 to 1 */
  tone: number;
}

/** Rings: distance, the tops' range, how wide forms are, how wide the gaps. */
const RINGS = [
  { dist: 2750, top: [175, 340], half: [110, 330], gap: 0.5 },
  { dist: 3900, top: [230, 410], half: [170, 460], gap: 0.3 },
  { dist: 5000, top: [250, 380], half: [260, 620], gap: 0 },
] as const;
/** The arches: the first view looks towards 120 to 185 degrees, the wide view 145 to 215. */
/**
 * Never two alike: a window through a fin with a flat cap of hard rock over it; a free arch with one leg twice the other
 * and a thin sagging crown; a long low span, very thin, from a butte to a stub.
 */
export interface ArchLook {
  /** thickness of the left leg, the crown and the right leg in the plane of the arch (shares of the half span) */
  legs: [number, number, number];
  /** where the crown is (0 left, 1 right), how high the opening is over the span, a flat cap over it (0 none) */
  peak: number;
  rise: number;
  cap: number;
  /** how rough the rock is, and a notch broken out of the crown's top (0 none) */
  rag: number;
  notch: number;
}
const ARCHES: { ring: number; a: number; half: number; top: number; look: ArchLook }[] = [
  { ring: 0, a: (151 / 180) * Math.PI, half: 150, top: 300, look: { legs: [0.9, 0.36, 0.62], peak: 0.45, rise: 0.75, cap: 0.32, rag: 0.18, notch: 0.25 } },
  { ring: 1, a: (171 / 180) * Math.PI, half: 190, top: 370, look: { legs: [0.78, 0.17, 0.36], peak: 0.62, rise: 1.05, cap: 0, rag: 0.38, notch: 0.6 } },
  { ring: 0, a: (203 / 180) * Math.PI, half: 135, top: 250, look: { legs: [0.75, 0.09, 0.4], peak: 0.4, rise: 0.42, cap: 0, rag: 0.16, notch: 0.35 } },
];
const LOOKS = new Map<string, ArchLook>();
/** Where the fog lies far off: everything below is hidden in it. */
export const FAR_FOG = 40;

export const FAR: FarForm[] = (() => {
  const out: FarForm[] = [];
  let n = 0;
  const d = () => dice(++n * 1.913 + 0.37);
  for (const [ring, R] of RINGS.entries()) {
    // Angles kept clear for the arches of this ring, and in the ring before an arch of the next, so it shows.
    const keep = ARCHES.filter((q) => q.ring === ring || q.ring === ring + 1).map((q) => ({ a: q.a, w: q.half / RINGS[q.ring].dist + (q.ring === ring ? 0.012 : 0.03) }));
    for (const q of ARCHES.filter((q) => q.ring === ring)) {
      const id = `arch-${ring}-${out.length}`;
      LOOKS.set(id, q.look);
      out.push({ id, ring, kind: "arch", a: q.a, dist: R.dist + 40, half: q.half, deep: 30 + 14 * q.look.legs[0], top: q.top, cliffs: 1, seed: n++, tone: 0.4 + 0.2 * ring });
    }
    let a = ring * 0.41;
    const end = a + TAU;
    while (a < end) {
      const r = d();
      const kind: FarKind = ring === 2 ? (r < 0.85 ? "mesa" : "steps") : r < 0.56 ? "mesa" : r < 0.86 ? "butte" : "steps";
      let half = mix(R.half[0], R.half[1], Math.pow(d(), 1.4));
      if (kind === "butte") half *= 0.32;
      const w = half / R.dist;
      const mid = a + w;
      const clash = keep.find((k) => Math.abs(((mid - k.a + 3 * Math.PI) % TAU) - Math.PI) < k.w + w);
      if (clash) {
        // jump past the kept angle
        a = mid + 0.004;
        continue;
      }
      const top = mix(R.top[0], R.top[1], d()) * (kind === "butte" ? 1.08 : 1);
      const deep = half * (kind === "butte" ? mix(0.7, 1, d()) : mix(0.28, 0.6, d()));
      out.push({ id: `${kind}-${ring}-${out.length}`, ring, kind, a: mid, dist: R.dist + (d() - 0.5) * 300, half, deep, top, cliffs: kind === "butte" ? 2 + Math.floor(d() * 1.6) : 1 + Math.floor(Math.pow(d(), 1.6) * 3), seed: n, tone: d() });
      // A gap after it, wide now and then, or the next one crowding in against it.
      const g = d();
      a = mid + w + (R.gap > 0 && g < R.gap * 0.7 ? mix(0.015, 0.09, d()) : -w * mix(0.15, 0.45, d()));
    }
  }
  return out;
})();

/** One form's outline round its middle: how far out it reaches at angle `q` of its own plan, at a given level. */
const reach = (f: FarForm, q: number, level: number, rag: number) => {
  const [cq, sq] = [cos(q), sin(q)];
  // a rounded rectangle, long along the ring
  const p = f.kind === "butte" ? 2.6 : 3.4;
  const r0 = Math.pow(Math.pow(Math.abs(cq), p) + Math.pow(Math.abs(sq), p), -1 / p);
  // lumps and bays, the same at every level; a few deep bays where gullies cut back into it
  let k = 1 + 0.12 * noise(f.seed * 3.1 + cq * 1.6, sq * 1.6, 0.5) + 0.07 * noise(f.seed + cq * 4, sq * 4, 2.5);
  // buttresses and alcoves down the whole face: the sun catches one side of each
  k += 0.06 * noise(f.seed * 1.7 + cq * 11, sq * 11, 4.5) + 0.035 * noise(f.seed * 0.7 + cq * 23, sq * 23, 6.5);
  for (let i = 0; i < 3; i++) {
    const at = dice(f.seed * 7 + i) * TAU;
    const dq = Math.abs(((q - at + 3 * Math.PI) % TAU) - Math.PI);
    k -= 0.22 * dice(f.seed * 5 + i) * Math.exp(-(dq * dq) / 0.012);
  }
  // each level a little ragged of its own, the rim most: bites out of it and blocks standing proud
  k += rag * (noise(f.seed * 2 + cq * 9 + level * 3.7, sq * 9, level * 1.3) + 0.6 * noise(f.seed * 3 + cq * 27, sq * 27, level * 2.1));
  return r0 * k;
};

/** The profile from the top down: [height below the top as a share of the height above the fog, how far out]. */
interface Level {
  y: number;
  out: number;
  rag: number;
  flat: boolean;
  /** light kept at this row: under a ledge's lip and at a cliff's foot it is darker */
  shade: number;
}
const profile = (f: FarForm): Level[] => {
  const s = (i: number) => dice(f.seed * 11 + i);
  const levels: Level[] = [{ y: 0, out: 1, rag: 0.1, flat: true, shade: 1 }];
  let y = 0;
  let out = 1;
  for (let i = 0; i < f.cliffs; i++) {
    // a cliff, straight down: the caprock short and hard, the ones under it of every height
    const cliff = i === 0 ? mix(0.08, 0.2, s(i)) : mix(0.1, 0.32, s(i));
    y += cliff;
    levels.push({ y, out: out * 1.012, rag: 0.03, flat: false, shade: 0.6 });
    // under it a steep slope of softer beds, or now and then a narrow bench
    const bench = s(i + 5) < 0.3;
    const dy = bench ? mix(0.02, 0.05, s(i + 7)) : mix(0.06, 0.18, s(i + 7));
    y += dy;
    out += bench ? mix(0.05, 0.1, s(i + 9)) : dy * mix(0.5, 1.1, s(i + 9)) + 0.02;
    levels.push({ y, out, rag: 0.05, flat: true, shade: bench ? 1.1 : 0.95 });
  }
  // the talus: a concave slope of fallen rock down into the fog, steep near the cliff, spreading low
  const rest = Math.max(0.2, 1 - y);
  // as wide as the height asks, whatever the breadth of the top: a narrow butte stands on a broad cone of rubble
  const spread = Math.min(2.2, Math.max(0.22, ((f.top - FAR_FOG) * mix(0.22, 0.42, s(20))) / f.half));
  levels.push({ y: y + rest * 0.3, out: out + spread * 0.25, rag: 0.04, flat: true, shade: 0.95 });
  levels.push({ y: y + rest * 0.65, out: out + spread * 0.6, rag: 0.03, flat: true, shade: 0.85 });
  levels.push({ y: 1.05, out: out + spread, rag: 0.02, flat: true, shade: 0.75 });
  levels.push({ y: 1.9, out: out + spread * 1.4, rag: 0, flat: true, shade: 0.65 });
  return levels;
};

/** A heap of triangles with normals and a tone, as one ring's mesh. */
class Heap {
  pos: number[] = [];
  nrm: number[] = [];
  tone: number[] = [];
  shade: number[] = [];
  /** a strip of quads between two rings of points (same count, closed round), the light kept at each ring */
  band(a: number[][], b: number[][], tone: number, centres?: [number[], number[]], shade: [number, number] = [1, 1]) {
    const n = a.length;
    const base = this.pos.length / 3;
    const pts = [...a, ...b];
    pts.forEach((p, i) => (this.pos.push(p[0], p[1], p[2]), this.tone.push(tone), this.shade.push(shade[i < n ? 0 : 1])));
    // normals: each point from its two neighbours round and the other ring
    const at = (i: number) => pts[i];
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < n; i++) {
        const [p, q, o] = [at(r * n + ((i + 1) % n)), at(r * n + ((i + n - 1) % n)), at(r === 0 ? n + i : i)];
        const self = at(r * n + i);
        const t = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
        const v = r === 0 ? [o[0] - self[0], o[1] - self[1], o[2] - self[2]] : [self[0] - o[0], self[1] - o[1], self[2] - o[2]];
        let nx = t[1] * v[2] - t[2] * v[1];
        let ny = t[2] * v[0] - t[0] * v[2];
        let nz = t[0] * v[1] - t[1] * v[0];
        const l = Math.hypot(nx, ny, nz) || 1;
        [nx, ny, nz] = [nx / l, ny / l, nz / l];
        // outward: away from the form's own axis (a tube: from the middle of its section)
        if (centres) {
          const c = centres[r];
          if (nx * (self[0] - c[0]) + ny * (self[1] - c[1]) + nz * (self[2] - c[2]) < 0) [nx, ny, nz] = [-nx, -ny, -nz];
        } else {
          const c = this.mid;
          const out = nx * (self[0] - c[0]) + nz * (self[2] - c[2]);
          if (out < 0 || (Math.abs(out) < 1e-6 && ny < 0)) [nx, ny, nz] = [-nx, -ny, -nz];
        }
        this.nrm.push(nx, ny, nz);
      }
    this.quads(base, n);
  }
  mid: number[] = [0, 0, 0];
  idx: number[] = [];
  private quads(base: number, n: number) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.idx.push(base + i, base + n + i, base + j, base + j, base + n + i, base + n + j);
    }
  }
  /** a flat top: a fan from the middle */
  cap(ring: number[][], y: number, tone: number) {
    const base = this.pos.length / 3;
    this.pos.push(this.mid[0], y, this.mid[2]);
    this.nrm.push(0, 1, 0);
    this.tone.push(tone);
    this.shade.push(1.05);
    for (const p of ring) this.pos.push(p[0], p[1], p[2]), this.nrm.push(0, 1, 0), this.tone.push(tone), this.shade.push(1);
    const n = ring.length;
    for (let i = 0; i < n; i++) this.idx.push(base, base + 1 + i, base + 1 + ((i + 1) % n));
  }
  /** a tube along a path, each section a ring of points given in the canyon */
  tube(sections: number[][][], centres: number[][], tone: number, shade: number[]) {
    for (let s = 0; s + 1 < sections.length; s++) this.band(sections[s], sections[s + 1], tone, [centres[s], centres[s + 1]], [shade[s], shade[s + 1]]);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute("tone", new THREE.Float32BufferAttribute(this.tone, 1));
    g.setAttribute("shade", new THREE.Float32BufferAttribute(this.shade, 1));
    g.setIndex(this.idx);
    return g;
  }
}

/** The frame of a form: along the ring (u), out from the city (v), up. */
const frame = (f: FarForm) => {
  const [ox, oz] = [sin(f.a) * f.dist, cos(f.a) * f.dist];
  const [vx, vz] = [sin(f.a), cos(f.a)];
  const [ux, uz] = [cos(f.a), -sin(f.a)];
  return (u: number, v: number, y: number) => [ox + ux * u + vx * v, y, oz + uz * u + vz * v];
};

/** Mesas, buttes and stepped mesas: a stack of bands from the top down into the fog. */
function solid(h: Heap, f: FarForm, small: boolean) {
  const P = frame(f);
  const n = small ? 28 : f.kind === "butte" ? 36 : f.ring === 0 ? 72 : 52;
  const tall = f.top - FAR_FOG;
  h.mid = P(0, 0, 0);
  const rings: number[][][] = [];
  const prof = profile(f);
  // a stepped mesa: its top rises again on one part, a smaller block on the main one
  for (const [li, L] of prof.entries()) {
    const ring: number[][] = [];
    for (let i = 0; i < n; i++) {
      const q = (i / n) * TAU;
      const k = reach(f, q, li, L.rag) * L.out;
      ring.push(P(cos(q) * f.half * k, sin(q) * f.deep * k, f.top - L.y * tall));
    }
    rings.push(ring);
  }
  // Cliff and ledge bands: each band separate, so the edges between them stay sharp.
  for (let i = 0; i + 1 < rings.length; i++) h.band(rings[i], rings[i + 1], f.tone, undefined, [prof[i].flat || i === 0 ? prof[i].shade : 1, prof[i + 1].shade]);
  h.cap(rings[0], f.top, f.tone);
  if (f.kind === "steps") {
    // the higher step: a smaller block on one end of the top, its own cliff and broken rim
    const g: FarForm = { ...f, half: f.half * 0.42, deep: f.deep * 0.6, top: f.top + tall * mix(0.12, 0.22, dice(f.seed * 3)), seed: f.seed + 501, cliffs: 1 };
    const off = (dice(f.seed * 9) - 0.5) * f.half * 0.9;
    const Q = (u: number, v: number, y: number) => P(u + off, v, y);
    h.mid = Q(0, 0, 0);
    const n2 = Math.max(16, Math.round(n * 0.6));
    const top: number[][] = [];
    const foot: number[][] = [];
    for (let i = 0; i < n2; i++) {
      const q = (i / n2) * TAU;
      const k = reach(g, q, 0, 0.08);
      top.push(Q(cos(q) * g.half * k, sin(q) * g.deep * k, g.top));
      foot.push(Q(cos(q) * g.half * k * 1.12, sin(q) * g.deep * k * 1.12, f.top - 2));
    }
    h.band(top, foot, f.tone, undefined, [1, 0.62]);
    h.cap(top, g.top, f.tone);
  }
}

/**
 * A natural arch, of the walls' own rock: two legs out of the fog, one thicker than the other, and a span that thins
 * towards its crown, ragged all along, with a notch broken out of its top; or a window under a flat cap of hard rock.
 * A heap of fallen rock at each foot.
 */
function arch(h: Heap, f: FarForm, small: boolean) {
  const L = LOOKS.get(f.id)!;
  const P = frame(f);
  h.mid = P(0, 0, 0);
  const S = f.half;
  const spring = f.top - S * L.rise - S * L.legs[1] * 1.2 - (L.cap ? S * L.cap : 0);
  const crownY = spring + S * L.rise;
  const m = small ? 30 : 64;
  // the opening's edge: up the left leg, over, down the right leg, the crown off the middle
  const path: [number, number][] = [];
  for (let i = 0; i <= m; i++) {
    const t = i / m;
    if (t < 0.15) path.push([-S * mix(1.12, 1, t / 0.15), mix(FAR_FOG - 140, spring, t / 0.15)]);
    else if (t > 0.85) path.push([S * mix(1, 1.1, (t - 0.85) / 0.15), mix(spring, FAR_FOG - 140, (t - 0.85) / 0.15)]);
    else {
      const k = (t - 0.15) / 0.7;
      // skewed: the crown at `peak` of the way across
      const w = k < L.peak ? 0.5 * (k / L.peak) : 0.5 + 0.5 * ((k - L.peak) / (1 - L.peak));
      const q = Math.PI * (1 - w);
      path.push([S * cos(q), spring + (crownY - spring) * Math.pow(Math.max(0, sin(q)), 0.75)]);
    }
  }
  const k = small ? 9 : 14;
  const sections: number[][][] = [];
  const centres: number[][] = [];
  const shades: number[] = [];
  for (let i = 0; i <= m; i++) {
    const t = i / m;
    const [u, y] = path[i];
    const [pu, py] = path[Math.max(0, i - 1)];
    const [nu, ny] = path[Math.min(m, i + 1)];
    let [tu, ty] = [nu - pu, ny - py];
    const l = Math.hypot(tu, ty) || 1;
    [tu, ty] = [tu / l, ty / l];
    // across the path in its plane (pointing out of the opening, away from its middle), and the thickness both ways
    let [au, ay] = [-ty, tu];
    if (au * u + ay * (y - spring) < 0) [au, ay] = [-au, -ay];
    // left leg, crown, right leg; the crown where the path is highest
    const c = t < 0.5 ? smooth(0.08, 0.5, t) : 1 - smooth(0.5, 0.92, t);
    const legW = t < 0.5 ? L.legs[0] : L.legs[2];
    let wide = mix(legW, L.legs[1], c) * S;
    wide *= 1 + L.rag * (noise(f.seed + t * 9, 1.5) + 0.5 * noise(f.seed + t * 23, 4.5));
    const thick = f.deep * mix(1.4, 0.85, c) * (1 + 0.5 * L.rag * noise(f.seed * 2 + t * 13, 7.5));
    const ring: number[][] = [];
    for (let j = 0; j < k; j++) {
      const q = (j / k) * TAU;
      const cc = cos(q), ss = sin(q);
      // squarish, corners worn round, every point rough
      const r = Math.pow(Math.pow(Math.abs(cc), 4) + Math.pow(Math.abs(ss), 4), -0.25) * (1 + L.rag * 0.7 * noise(f.seed + t * 17, j * 0.9, 3.3));
      // inner side (towards the opening) at the path; outer side out to `2 wide`
      const across = (cc * 0.5 + 0.5) * 2 * wide * r;
      let [x, yy] = [u + au * across, y + ay * across];
      // a flat cap of hard rock over a window: the top cut level, a little broken
      if (L.cap && cc > 0 && ay > 0.3) yy = Math.max(yy, f.top - 9 * Math.abs(noise(f.seed + t * 29, 2.5)));
      // the notch broken out of the crown's top
      if (L.notch && c > 0.85 && cc > 0.3) yy -= L.notch * wide * smooth(0.85, 1, c) * (0.6 + 0.4 * noise(f.seed + t * 41, 5.5));
      ring.push(P(x, ss * r * thick, yy));
    }
    sections.push(ring);
    centres.push(P(u + au * wide, 0, y + ay * wide));
    shades.push(mix(0.8, 1.05, c));
  }
  h.tube(sections, centres, f.tone, shades);
  // fallen rock at each foot, bigger under the thick leg
  for (const side of [-1, 1]) {
    const leg = side < 0 ? L.legs[0] : L.legs[2];
    const g: FarForm = { ...f, kind: "butte", half: S * (0.35 + leg * 0.5), deep: f.deep * 2.2, top: FAR_FOG + (spring - FAR_FOG) * (0.15 + leg * 0.3), cliffs: 1, seed: f.seed + side * 77 };
    const Q = (u: number, v: number, y: number) => P(u + side * S * (1.06 + leg * 0.6), v, y);
    h.mid = Q(0, 0, 0);
    const a: number[][] = [];
    const b: number[][] = [];
    for (let i = 0; i < 18; i++) {
      const q = (i / 18) * TAU;
      const r = reach(g, q, 0, 0.08);
      a.push(Q(cos(q) * g.half * r * 0.45, sin(q) * g.deep * r * 0.45, g.top - 10 * Math.abs(noise(f.seed + i, 0.5))));
      b.push(Q(cos(q) * g.half * r * 1.3, sin(q) * g.deep * r * 1.3, FAR_FOG - 90));
    }
    h.band(a, b, f.tone, undefined, [1, 0.75]);
    h.cap(a, g.top, f.tone);
  }
  h.mid = P(0, 0, 0);
}

const VERT = /* glsl */ `attribute float tone; attribute float shade; varying vec3 vP; varying vec3 vN; varying float vT; varying float vS;
void main(){ vP=position; vN=normal; vT=tone; vS=shade; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const FRAG = /* glsl */ `varying vec3 vP; varying vec3 vN; varying float vT; varying float vS;
uniform vec3 uRock,uPale,uHaze,uSun,uSky,uSunTo; uniform float uNight,uFogY,uRing;
float h1(float x){ return fract(sin(x*127.1)*43758.5453); }
float n1(float x){ float i=floor(x), f=fract(x); return mix(h1(i),h1(i+1.),f*f*(3.-2.*f)); }
void main(){
  // the normals were turned outward when made, whichever way a face is wound
  vec3 n=normalize(vN);
  float up=n.y;
  float cliff=1.-smoothstep(.22,.55,up);
  float a=atan(vP.x,vP.z);
  // beds: broad layers by height, a little wavy; a pale band now and then; stronger on the cliffs
  float y=vP.y+(n1(a*60.+uRing*9.)-.5)*10.;
  float bed=.5+.5*sin(y*.16);
  float mid_=.5+.5*sin(y*.055+1.3);
  float big=.5+.5*sin(y*.021+uRing*2.3+1.7);
  vec3 rock=mix(uRock,uPale,.25+.5*vT);
  // beds show on cliffs and slopes alike, most on the cliffs
  rock*=mix(.9+.14*mid_,(.78+.3*bed)*(.8+.32*mid_),cliff)*(.84+.26*big);
  rock=mix(rock,uPale*1.12,smoothstep(.84,.95,big)*(.35+.5*cliff));
  // ledges and talus: loose, paler, catching the sky
  rock=mix(rock,uPale*.95,smoothstep(.45,.8,up)*.45);
  // streaks of dark varnish down the cliffs
  float st=n1(a*700.+floor(y/60.)*7.1);
  rock*=1.-.12*cliff*smoothstep(.6,.9,st)*(.35+.65*fract(-y/60.));
  vec3 sun=normalize(uSunTo);
  float lit=max(dot(n,sun),0.);
  float sky=.55+.3*up+.15*max(dot(n,normalize(vec3(-sun.x,.4,-sun.z))),0.);
  vec3 c=rock*(uSky*sky+uSun*lit)*vS;
  // haze: by distance, and thicker low down where the fog's breath lies. Light: the fog's own pass lays another 40 to
  // 55% of haze over the far land (fog.ts), so this adds only what tells the rings apart.
  float d=length(vP-cameraPosition);
  float hz=.2+smoothstep(2600.,5600.,d)*.4+uNight*.15;
  float low=(1.-smoothstep(uFogY,uFogY+200.,vP.y))*.25;
  c=mix(c,uHaze,clamp(hz+low,0.,.92));
  gl_FragColor=vec4(c,1.);
}`;

/** The far land drawn, and how to colour it for an hour. */
export function farLand(small: boolean) {
  const group = new THREE.Group();
  group.name = "far land";
  const stuff: THREE.ShaderMaterial[] = [];
  for (const ring of [0, 1, 2]) {
    const h = new Heap();
    for (const f of FAR) if (f.ring === ring) (f.kind === "arch" ? arch : solid)(h, f, small);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        ...{ uRock: { value: new THREE.Color() }, uPale: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() } },
        ...{ uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunTo: { value: new THREE.Vector3(0, 1, 0) } },
        ...{ uNight: { value: 0 }, uFogY: { value: FAR_FOG }, uRing: { value: ring } },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.DoubleSide,
    });
    stuff.push(m);
    const o = new THREE.Mesh(h.geometry(), m);
    o.frustumCulled = false;
    o.renderOrder = -5 - ring;
    group.add(o);
  }
  return {
    group,
    stuff,
    hour(l: Light) {
      stuff.forEach((m, ring) => {
        const u = m.uniforms;
        // Red-brown rock, cooler with each ring; the sun's own colour on it, the sky in the shade.
        u.uRock.value.set(["#9a4430", "#8a4a48", "#7a4c5c"][ring]);
        u.uPale.value.set(["#d49a72", "#c09684", "#a8909a"][ring]);
        u.uSun.value.copy(l.sun).multiplyScalar(l.power * 0.32 * (1 - 0.7 * l.night));
        u.uSky.value.copy(l.mid).lerp(l.haze, 0.4).multiplyScalar(l.fill * 0.3);
        u.uSunTo.value.copy(l.sunAt);
        u.uHaze.value.copy(l.haze).multiplyScalar(1 - 0.55 * l.night);
        u.uNight.value = l.night;
      });
    },
  };
}
/** For checks: the height of the far land's skyline seen from the city's middle, at an angle, in each ring. */
export const skyline = (a: number, ring: number) => {
  let top = -Infinity;
  for (const f of FAR) {
    if (f.ring !== ring) continue;
    const dq = Math.abs(((a - f.a + 3 * Math.PI) % TAU) - Math.PI);
    if (dq * f.dist < f.half * (f.kind === "arch" ? 1.1 : 1)) top = Math.max(top, f.top);
  }
  return top;
};

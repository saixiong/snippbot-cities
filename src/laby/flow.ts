/** Glim and clear water as one sees them, what holds them, and the light they give. */
import * as THREE from "three";
import { add, along, clamp, far, lengthOf, mix, mul, smooth, TAU, type V3 } from "./base";
import { between, burlsOf, fillAt, growBurls, offRim, troughHalf, widthOf } from "./burls";
import { blend, frames, type Grow, type Lamps, type RGB, rgb, tone } from "./mesh";
import { CANAL_BURLS, CANAL_JOINTS, CANALS } from "./canals";
import { BOWL, CUPS, cupStalk, HEART, JOINTS, RUNS, strengthAt, wakes, type Run } from "./glim";
import { COMMON, COVER, MIST, U } from "./skin";
import { SLIDE_RUN } from "./spill";

const STOPS: [number, RGB][] = [
  [0, [0.035, 0.015, 0.1]],
  [0.12, [0.2, 0.06, 0.55]],
  [0.3, [0.46, 0.17, 0.98]],
  [0.52, [0.1, 0.62, 0.86]],
  [0.68, [0.08, 0.9, 0.7]],
  [0.86, [1, 0.82, 0.36]],
  [1, [1, 0.93, 0.68]],
];
/** Fresh glim is white-gold, then turquoise, then violet, then almost dark. */
export const glimColour = (s: number): RGB => {
  for (let i = 1; i < STOPS.length; i++)
    if (s <= STOPS[i][0]) return blend(STOPS[i - 1][1], STOPS[i][1], (s - STOPS[i - 1][0]) / (STOPS[i][0] - STOPS[i - 1][0]));
  return STOPS[STOPS.length - 1][1];
};
const HEAD = /* glsl */ `
attribute vec4 flow; // along, across, when, kind: 0 channel 1 fall 2 rise 3 basin
attribute vec4 dye;
attribute float rid;
uniform sampler2D shut;
varying vec4 vFlow, vDye;
varying vec3 vW, vN2;
varying float vOpen, vCover;
`;
/** Which runs still carry glim: 1 open, 0 cut off upstream (closeRuns). One texel per run. */
const SHUT_SIZE = 64;
const shutData = new Uint8Array(SHUT_SIZE * SHUT_SIZE * 4).fill(255);
const shutTex = new THREE.DataTexture(shutData, SHUT_SIZE, SHUT_SIZE);
shutTex.needsUpdate = true;
const runIndex = new Map<string, number>();
/**
 * Closes what the rules closed, and everything downstream of it: it dims and stops. Names: thirst, ripen, pour,
 * dawn, dusk, lift, giving, a station's id or a bough's id. An empty set opens everything again.
 */
export const closeRuns = (ids: ReadonlySet<string>, runs: readonly Run[] = RUNS) => {
  const start = new Set<string>();
  /** runs closed themselves, not only from where they begin */
  const shut = new Set<string>();
  for (const id of ids) {
    if (id === "thirst" || id === "ripen" || id === "pour") start.add("cup-high"), runs.filter((r) => r.kind === "rise" || r.from.startsWith("cup")).forEach((r) => start.add(r.from));
    else if (id === "dawn" || id === "dusk") start.add(`${id}-0`);
    else if (id === "giving") start.add("lip");
    // a closed lift: the channel into its tendons is shut too, so that nothing drives it (AUDIT-37)
    else if (id === "lift") runs.filter((r) => r.to.endsWith("-lift")).forEach((r) => (start.add(r.to), shut.add(r.id)));
    else {
      // a station or a bough: from where it takes its share
      for (const r of runs) if (r.to === `${id}-in` || r.to === id || r.to === `${id}-head`) start.add(r.to);
    }
  }
  // A joint still has glim while any open run brings it some; what leaves a joint without glim runs dry. The water
  // that the Thirst drinks and the sun lifts is not glim: closing a channel never stops it.
  const glim = runs.filter((r) => !r.water && r.kind !== "rise" && r.kind !== "pool");
  const into = new Map<string, Run[]>();
  for (const r of glim) into.set(r.to, [...(into.get(r.to) ?? []), r]);
  const off = new Set<string>(shut);
  for (let changed = true; changed; ) {
    changed = false;
    for (const r of glim) {
      if (off.has(r.id)) continue;
      const fed = !start.has(r.from) && (!into.has(r.from) || into.get(r.from)!.some((q) => !off.has(q.id)));
      if (!fed) {
        off.add(r.id);
        changed = true;
      }
    }
  }
  shutData.fill(255);
  for (const id of off) {
    const i = runIndex.get(id);
    if (i !== undefined) shutData[i * 4] = 0;
  }
  shutTex.needsUpdate = true;
  // what still carries glim, for whatever it drives (life/machines.ts: a closed lift or creeper stands; AUDIT-37)
  if (runs === RUNS) open = off.size ? RUNS.filter((r) => !off.has(r.id)) : RUNS;
  return off;
};
let open: readonly Run[] = RUNS;
/** The glim runs still open after the last closeRuns (all of them until something is closed). */
export const openRuns = () => open;
const material = (side: THREE.Side, add: boolean) =>
  new THREE.ShaderMaterial({
    uniforms: { ...U, shut: { value: shutTex } },
    defines: COVER.off ? { NO_COVER: "" } : {},
    side,
    transparent: true,
    depthWrite: !add,
    vertexShader: /* glsl */ `
      ${HEAD}
      ${COMMON}
      void main() {
        vFlow = flow; vDye = dye;
        vOpen = texture2D(shut, vec2((mod(rid, ${SHUT_SIZE}.) + .5) / ${SHUT_SIZE}., (floor(rid / ${SHUT_SIZE}.) + .5) / ${SHUT_SIZE}.)).r;
        vW = position; vN2 = normal;
        vec4 mv = viewMatrix * vec4(position, 1.);
        // how much of the picture's height the ribbon's width takes here (the normal's length is that width)
        vCover = length(normal) * projectionMatrix[1][1] / (2. * max(-mv.z, .1));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      varying vec4 vFlow, vDye;
      varying vec3 vW, vN2;
      varying float vOpen, vCover;
      ${MIST}
      void main() {
        if (parted(vW, cameraPosition, 0.)) discard;
        float kind = vFlow.w;
        bool water = vDye.a < .5;
        float s = vFlow.x, x = vFlow.y;
        // a fall carries how far down it is in its kind (1 at the lip, 1.45 at the foot); spray at its foot is kind 4
        bool isFall = kind > .5 && kind < 1.5;
        float frac = isFall ? clamp((kind - 1.) / .45, 0., 1.) : 0.;
        if (kind > 3.5) {
          float lit4 = smoothstep(vFlow.z - .002, vFlow.z + .014, kindle);
          float puff = texture2D(detail, vec2(x * .9 + vW.x * .013, s * .6 - time * .07)).g;
          float puff2 = texture2D(detail, vec2(x * 1.7 - vW.z * .011, s * 1.1 - time * .11)).r;
          float a4 = pow(1. - s, 1.7) * smoothstep(0., .4, x) * smoothstep(1., .6, x) * smoothstep(.25, .8, puff * .8 + puff2 * .5);
          vec3 c4 = water ? mix(vec3(.78, .88, .92), vec3(.02, .05, .07), night) + vec3(.05, .28, .75) * lit4 * glowing * .35
                          : mix(mix(vec3(.8, .78, .7), vec3(.03, .03, .04), night), vDye.rgb * (.4 + 1.2 * glowing), .3 + .5 * lit4 * glowing);
          c4 = inMist(c4, vW, cameraPosition);
          // spray is seen from a little way off; right before the eye it would be a pale sheet across the picture
          a4 *= smoothstep(6., 22., distance(vW, cameraPosition));
          // and by how much of the picture it covers, not only how near it is: spray a sixth of the picture wide or more
          // is a pale sheet over everything, not spray
          #ifndef NO_COVER
          a4 *= (1. - smoothstep(.07, .17, vCover)) * (1. - smoothstep(150., 400., 1. / max(fwidth(x), 1e-5)));
          #endif
          gl_FragColor = vec4(c4, clamp(a4 * .55, 0., 1.));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        float speed = kind > .5 && kind < 1.5 ? 9. : kind > 1.5 && kind < 2.5 ? -3. : water ? 6. : 3.2;
        if (kind > 2.5) speed = 0.;
        vec4 a = texture2D(detail, vec2(x * .35 + s * .003, (s - time * speed) * (isFall ? .02 : .045)));
        vec4 b = texture2D(detail, vec2(x * .8 + .3, (s - time * speed * 1.35) * .11));
        float run = a.g * .75 + b.r * .5;
        if (kind > 2.5) run = .55 + .4 * texture2D(detail, vW.xz * .05 + time * .008).g * texture2D(detail, vW.zx * .037 - time * .006).r * 2.;
        // How far the Kindling has come.
        float lit = smoothstep(vFlow.z - .002, vFlow.z + .014, kindle);
        float front = exp(-abs(kindle - vFlow.z - .006) * 190.) * step(.0005, kindle) * step(kindle, 1.04);
        vec3 c;
        float alpha = 1.;
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(max(0., 1. - abs(dot(V, normalize(vN2 + 1e-4)))), 3.);
        if (water) {
          c = mix(vec3(.03, .12, .13), vec3(.75, .93, .97), smoothstep(.35, 1.1, run) * (isFall ? .95 : .55));
          // a fall whitens as it breaks up on the way down
          c = mix(c, vec3(.86, .95, 1.), frac * .45 * smoothstep(.3, .9, run));
          c *= mix(1., .1, night);
          c += mist * fres * .35 * (1. - night * .85);
          // Blue: water and its edges.
          c += vec3(.05, .28, .75) * (.35 + run) * lit * glowing * .55;
          alpha = kind > .5 && kind < 1.5 ? .45 + .5 * run : .88;
        } else {
          float day = 1. - night;
          vec3 dy = vDye.rgb;
          // In a channel it is a stream: streaks of it run past, and it is deepest in the middle. Of one brightness all over,
          // a channel seen from the side was a tube of light.
          if (kind < .5) {
            float streak = texture2D(detail, vec2(x * 1.1 + .17, (s - time * speed * 1.15) * .27)).g;
            run *= (.25 + 1.5 * streak) * (.5 + .5 * (1. - (2. * x - 1.) * (2. * x - 1.)));
          }
          // By day it is honey in the sun. A third is held back and runs on until the evening.
          vec3 honey = mix(vec3(1., .4, .03), dy, .1) * (.3 + run * .62);
          vec3 low = dy * (.05 + run * .1);
          vec3 on = dy * ((kind < .5 ? .22 : .5) + run * 1.55);
          c = mix(low, on, lit * glowing);
          c = max(c, honey * day * .95);
          // the eye gets used to a broad face of it: the Bowl right before one shows its currents, not plain white
          c *= mix(1., .3, smoothstep(.25, 1.1, vCover) * glowing);
          c += (dy + .35) * front * 3.4 * glowing;
          // cut off upstream: it has run out, a dark trickle in the groove
          c = mix(dy * .03 + vec3(.03, .025, .02), c, vOpen);
          if (kind > 1.5 && kind < 2.5) {
            // slow-rising light behind amber
            float up = texture2D(detail, vec2(x * .4, (s - time * 2.2) * .018)).g;
            c = vec3(1., .62, .16) * (.12 + up * up * 1.5) * mix(1., .3, night) + dy * lit * glowing * up * .5;
            c += vec3(1., .8, .5) * fres * .12;
          }
          alpha = kind > .5 && kind < 1.5 ? .72 + .28 * run : 1.;
        }
        float edge = kind > 2.5 ? 1. : smoothstep(0., .16, x) * smoothstep(1., .84, x);
        if (isFall) {
          // long strands that fray and part as it falls, and ragged sides: not a rod
          float strands = texture2D(detail, vec2(x * 2.6 + vFlow.z * 7., s * .007 - time * .06)).g;
          float rag = strands - .5;
          edge = smoothstep(0., .3, x + rag * .35) * smoothstep(1., .7, x - rag * .35);
          alpha *= edge * smoothstep(.22 + .38 * frac, .72, strands * .75 + run * .45);
          alpha *= smoothstep(1.5, 6., distance(vW, cameraPosition));
          // A fall fades by how much of the picture it covers, not only how near it is: one wider than a tenth of the
          // picture (as it would be seen face on), or whose sheet spreads over many pixels where it is seen slanting,
          // is a pale sheet before the eye. From right beside it, it is spray in the air.
          #ifndef NO_COVER
          alpha *= (1. - smoothstep(.05, .11, vCover)) * (1. - smoothstep(150., 400., 1. / max(fwidth(x), 1e-5)));
          alpha *= 1. - smoothstep(30., 70., 1. / max(fwidth(s), 1e-5));
          #endif
        }
        // water open to the sky (not glim) that fills a large part of the picture right before the eye fades: a pale
        // sheet across the view is no channel
        #ifndef NO_COVER
        if (water && kind < .5) alpha *= (1. - smoothstep(.14, .3, vCover)) * (1. - smoothstep(250., 600., 1. / max(fwidth(x), 1e-5)));
        #endif
        c = inMist(c, vW, cameraPosition);
        gl_FragColor = vec4(min(max(c, vec3(0.)), vec3(9.)), clamp(alpha, 0., 1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
class Ribbon {
  pos: number[] = [];
  nor: number[] = [];
  flow: number[] = [];
  dye: number[] = [];
  rid: number[] = [];
  /** the run now being laid down */
  current = 0;
  idx: number[] = [];
  strip(pts: readonly V3[], w: (t: number) => number, sideOf: (i: number) => V3, s0: number, s1: number, w0: number, w1: number, kind: number | ((t: number) => number), water: boolean, across = 1) {
    const total = lengthOf(pts);
    let run = 0;
    const base = this.pos.length / 3;
    const n = pts.length - 1;
    pts.forEach((p, i) => {
      if (i) run += far(p, pts[i - 1]);
      const t = run / (total || 1);
      const c = water ? ([0.2, 0.6, 0.95] as RGB) : glimColour(mix(s0, s1, t));
      const sd = sideOf(i);
      for (let k = 0; k <= across; k++) {
        const x = k / across;
        this.pos.push(...add(p, mul(sd, (x - 0.5) * w(t))));
        const f = pts[Math.min(n, i + 1)];
        const d = i < n ? [f[0] - p[0], f[1] - p[1], f[2] - p[2]] : [p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]];
        // the normal's length is the ribbon's width there: the shader measures how much of the picture it covers by it
        const nz: V3 = [sd[1] * d[2] - sd[2] * d[1], sd[2] * d[0] - sd[0] * d[2], sd[0] * d[1] - sd[1] * d[0]];
        const nl = Math.hypot(...nz) || 1;
        this.nor.push((nz[0] / nl) * w(t), (nz[1] / nl) * w(t), (nz[2] / nl) * w(t));
        this.flow.push(run, x, mix(w0, w1, t), typeof kind === "number" ? kind : kind(t));
        this.dye.push(...c, water ? 0 : 1);
        this.rid.push(this.current);
      }
    });
    const m = across + 1;
    for (let i = 0; i < n; i++)
      for (let k = 0; k < across; k++) {
        const a = base + i * m + k;
        this.idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m);
      }
  }
  disc(m: V3, r: (turn: number) => number, s: number, when: number, water: boolean, sides = 28) {
    const base = this.pos.length / 3;
    const c = water ? ([0.2, 0.6, 0.95] as RGB) : glimColour(s);
    const put = (p: V3) => {
      this.pos.push(...p);
      this.nor.push(0, 2 * r(0), 0);
      this.flow.push(0, 0.5, when, 3);
      this.dye.push(...c, water ? 0 : 1);
      this.rid.push(this.current);
    };
    put(m);
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * TAU;
      put([m[0] + Math.sin(a) * r(a), m[1], m[2] + Math.cos(a) * r(a)]);
    }
    for (let i = 1; i <= sides; i++) this.idx.push(base, base + i, base + i + 1);
  }
  /** Spray where a fall lands: three crossed upright sheets of mist, fading upwards. */
  spray(m: V3, r: number, when: number, water: boolean, s: number) {
    const c = water ? ([0.2, 0.6, 0.95] as RGB) : glimColour(s);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI + m[0] * 0.1;
      const sd: V3 = [Math.cos(a), 0, Math.sin(a)];
      const base = this.pos.length / 3;
      for (let j = 0; j <= 2; j++)
        for (let i = 0; i <= 2; i++) {
          const [u, v] = [i / 2, j / 2];
          const spread = r * (0.7 + 0.5 * v);
          this.pos.push(m[0] + sd[0] * (u - 0.5) * 2 * spread, m[1] - 0.3 + v * r * 1.1, m[2] + sd[2] * (u - 0.5) * 2 * spread);
          this.nor.push(-sd[2] * 2 * spread, 0, sd[0] * 2 * spread);
          this.flow.push(v, u, when, 4);
          this.dye.push(...c, water ? 0 : 1);
          this.rid.push(this.current);
        }
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 2; i++) {
          const a0 = base + j * 3 + i;
          this.idx.push(a0, a0 + 1, a0 + 3, a0 + 1, a0 + 4, a0 + 3);
        }
    }
  }
  mesh(mat: THREE.Material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("flow", new THREE.Float32BufferAttribute(this.flow, 4));
    g.setAttribute("dye", new THREE.Float32BufferAttribute(this.dye, 4));
    g.setAttribute("rid", new THREE.Float32BufferAttribute(this.rid, 1));
    g.setIndex(this.idx);
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    return m;
  }
}
const HULL = rgb("#6b4a30");
const PETALS = ["#f4a7b9", "#ffd27a", "#f27a54", "#f6efe0", "#d58ae0", "#ff9d6e"].map(rgb);

/** Channels cut into bark, cane and amber, the basins, and the light all of it throws. */
export const flow = (g: Grow, lamps: Lamps, runs: readonly Run[] = RUNS) => {
  const open = new Ribbon();
  const falls = new Ribbon();
  // the canals of the hollow roots are drawn as the other water is; nothing feeds or closes them (hollow.ts)
  const drawn = [...runs, ...CANALS];
  drawn.forEach((r, i) => runIndex.set(r.id, i));
  const burls = [...burlsOf(runs), ...CANAL_BURLS];
  const burl = new Map(burls.map((b) => [b.id, b]));
  /** which of the falls out of one joint it is */
  const spout = (r: Run) => drawn.filter((q) => q.kind === "fall" && q.from === r.from).indexOf(r);
  for (const whole of drawn) {
    if (whole.kind === "pool") continue;
    const fell = whole.kind === "fall" ? offRim(whole.pts, burl.get(whole.from), spout(whole)) : whole.pts;
    const r: Run = { ...whole, w: widthOf(whole), pts: fell };
    open.current = falls.current = runIndex.get(r.id)!;
    const [s0, s1] = [strengthAt(r.from), strengthAt(r.to)];
    const [w0, w1] = r.water ? waterWakes(r) : r.kind === "rise" ? [0.01, 0.0] : [wakes(r.from), wakes(r.to)];
    const cane = r.on.startsWith("flume");
    if (r.kind === "fall") {
      const n = r.pts.length - 1;
      // it widens as it falls, and not evenly
      const seed = r.pts[0][0] * 0.37 + r.pts[0][2] * 0.21;
      // a long drop spreads into a veil: the farther it has fallen, the wider
      const drop = Math.max(0, r.pts[0][1] - r.pts[r.pts.length - 1][1]);
      const wide = (t: number) => (r.w * (1 + t * 1.7) + drop * 0.045 * t ** 1.3) * (1 + 0.2 * Math.sin(t * 13 + seed) + 0.1 * Math.sin(t * 31 + seed * 2));
      const down = (t: number) => 1 + t * 0.45;
      // A fall turns straight down: its sides are kept level and the same all the way, or they flip where it does
      // and the sheet breaks into stripes.
      const [a, b] = [r.pts[0], r.pts[n]];
      const lev = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const across: V3 = lev > 0.5 ? [(b[2] - a[2]) / lev, 0, -(b[0] - a[0]) / lev] : [1, 0, 0];
      const other: V3 = [-across[2], 0, across[0]];
      if (CANAL_JOINTS.has(r.to) && drop < 2.5) {
        // a spring at one's elbow is a smooth tongue of water, no veil: it doesn't fade before the eye as a fall does
        for (const side of [across, other]) open.strip(r.pts, (t) => r.w * mix(1, 0.7, t), () => side, s0, s1, w0, w1, 0, r.water, 2);
        continue;
      }
      falls.strip(r.pts, wide, () => across, s0, s1, w0, w1, down, r.water, 4);
      // a second sheet across the first, so that it has a body from every side
      falls.strip(r.pts, (t) => wide(t) * 0.62, () => other, s0, s1, w0, w1, down, r.water, 2);
      // and spray where it lands, if it falls far enough to throw any
      if (a[1] - b[1] > 6) falls.spray(b, wide(1) * 1.3 + 1.2, w1, r.water, s1);
      void n;
    } else if (r.kind === "rise") {
      open.strip(r.pts, () => r.w, (i) => {
        const p = r.pts[i];
        const l = Math.hypot(p[0], p[2]) || 1;
        return [p[2] / l, 0, -p[0] / l];
      }, s0, s1, w0, w1, 2, false, 1);
    } else {
      const { groove, runs: line } = between(r, burl.get(r.from), burl.get(r.to));
      const [fl, fg] = [frames(line), frames(groove)];
      open.strip(line, () => r.w, (i) => fl[i].side, s0, s1, w0, w1, 0, r.water, 1);
      // the groove it lies in, open above (the Spill's slides have a trough of their own)
      if (!SLIDE_RUN.test(r.id)) for (const flip of [false, true])
        g.sheet(
          5,
          groove.length - 1,
          (u, v) => {
            const i = Math.round(v * (groove.length - 1));
            const a = Math.PI + u * Math.PI;
            const w = troughHalf(r.w) * (flip ? 1.22 : 1);
            return add(groove[i], add(mul(fg[i].side, -Math.cos(a) * w), [0, Math.sin(a) * w * 0.9 + 0.14, 0]));
          },
          { kind: cane ? "wood" : "bark", flip, far: [5, 1], col: cane ? rgb("#b79a55") : HULL },
        );
      if (r.on.startsWith("arch")) {
        // a bough of the Tree's bark grown out over the coil, and the channel lies along its back
        g.tube(r.pts.map((p): V3 => [p[0], p[1] - r.w * 0.7 - 0.6, p[2]]), (t) => mix(1.6, 0.9, t), 9, { kind: "bark", col: HULL });
      }
      if (cane && lengthOf(r.pts) > 6) {
        // A flume of split cane between two trees hangs from a vine slung over it, by hangers every few steps.
        const n = r.pts.length - 1;
        const [a, b] = [r.pts[0], r.pts[n]];
        const over = (t: number): V3 => {
          const q = r.pts[Math.round(t * n)];
          return [q[0], Math.max(q[1] + 2.2, mix(a[1], b[1], t) + 2.6 - Math.sin(t * Math.PI) * 0.8), q[2]];
        };
        // Its ends come down and are wound round the trough there, two turns each, so that none ends in the air.
        const carrier = Array.from({ length: n + 1 }, (_, i) => over(i / n)).slice(1, -1);
        const wind = (at: number, dir: 1 | -1): V3[] => {
          const f = frames(r.pts)[at];
          const half = troughHalf(r.w) + 0.14;
          return Array.from({ length: 17 }, (_, i): V3 => {
            const turn = (i / 8) * TAU;
            const q = along(r.pts, at ? lengthOf(r.pts) - 0.5 - i * 0.05 : 0.5 + i * 0.05).p;
            return add(q, add(mul(f.side, Math.sin(turn) * half * dir), [0, Math.cos(turn) * half * 0.8 + (Math.cos(turn) > 0 ? 0.1 : 0), 0]));
          });
        };
        g.tube([...wind(0, 1).reverse(), ...carrier, ...wind(n, -1)], 0.16, 5, { kind: "wood", col: rgb("#6f7f3e"), far: [3, 2], dim: [0, 0] });
        const long = lengthOf(r.pts);
        for (let d = 2; d < long - 1.5; d += 3) {
          const t = d / long;
          const q = along(r.pts, d).p;
          g.tube([[q[0], q[1] - 0.05, q[2]], over(t)], 0.05, 3, { kind: "wood", col: rgb("#7a6a44"), far: [0, 0], dim: [0, 0] });
        }
      }
    }
    // Its light, every few steps.
    if (r.kind === "rise") continue;
    const long = lengthOf(r.pts);
    // The thin grooves down the Elders are lines of light, not floods: the forest between stays dark.
    const thin = r.w < 0.6;
    const every = r.w > 1.2 ? 6 : thin ? 15 : 8;
    for (let d = every / 2; d < long; d += every) {
      const t = d / long;
      const s = mix(s0, s1, t);
      const big = clamp(r.w, 0.4, 2.4);
      lamps.put({
        p: add(along(r.pts, d).p, [0, 0.9, 0]),
        // light on its own course and the bark beside it, not on the whole valley: large areas stay dark
        r: thin ? 5 : 6 + big * 4.5,
        col: r.water ? [0.1, 0.42, 1] : glimColour(s),
        power: (r.water ? 0.3 : thin ? 0.35 : 0.3 + big * 0.28) * mix(0.35, 1, smooth(0, 0.3, s)),
        when: mix(w0, w1, t),
        by: r.id,
        means: r.water ? "water" : "glim",
      });
    }
  }
  growBurls(g, burls, HULL);
  for (const b of burls) {
    const by = drawn.find((r) => r.kind !== "pool" && r.to === b.id) ?? drawn.find((r) => r.from === b.id)!;
    open.current = runIndex.get(by.id)!;
    open.disc(b.p, (a) => fillAt(b, a), strengthAt(b.id), b.water ? waterWakes({ ...by, from: b.id, to: b.id })[0] : wakes(b.id), b.water, b.r > 1 ? 26 : 16);
  }
  for (const [i, c] of CUPS.entries()) {
    const when = wakes(c.id) * 0.9;
    const s = 0.98;
    const col = PETALS[i % PETALS.length];
    const many = 7 + (i % 4);
    // the basins themselves are always full: they are filled before anything can be closed
    open.current = runs.length;
    open.disc([c.p[0], c.p[1] + 0.12, c.p[2]], () => c.r * 0.9, s, when, false);
    // each cup stands on a stalk of its own, down to the wood that bears it
    const stalk = cupStalk(c);
    if (stalk) g.tube(stalk, (t) => mix(1.4, 0.9, t) + c.r * 0.04, 8, { kind: "stalk", col: rgb("#8aa04a") });
    // petals round a basin as wide as a plaza
    for (let k = 0; k < many; k++) {
      const a = (k / many) * TAU + i;
      const high = c.r * (i ? 0.62 : 0.8);
      g.sheet(
        6,
        5,
        (u, v) => {
          const q = a + (u - 0.5) * (TAU / many) * 1.7 * Math.sqrt(Math.max(0, 1 - (v * 0.99) ** 3.4)) * (0.75 + 0.25 * v);
          const r = c.r * (0.25 + v * 0.95 - 0.2 * v * v);
          const y = -c.r * 0.42 + (high + c.r * 0.42) * v ** 1.7 + 0.12 * c.r * Math.cos((u - 0.5) * 5);
          return [c.p[0] + Math.sin(q) * r, c.p[1] + y, c.p[2] + Math.cos(q) * r];
        },
        { kind: "petal", both: true, col: (_, v) => blend(rgb("#e8f0b0"), col, smooth(0.15, 0.8, v)), sway: (_, v) => v * 0.05 },
      );
    }
    lamps.put({ p: add(c.p, [0, 2.5, 0]), r: c.r * 2.2, col: glimColour(s), power: 0.7, when, by: c.id, means: "glim" });
  }
  // the Listening Bowl
  const b = BOWL;
  open.disc([b.p[0], b.p[1] + 0.05, b.p[2]], (a) => b.r * 0.86 * (1 + 0.05 * Math.sin(a * 5)), 0.95, wakes("bowl"), false, 40);
  g.spun(
    [b.p[0], b.p[1] - b.r * 0.72, b.p[2]],
    (v, a) => {
      const ear = 1 + 0.09 * Math.sin(a * 5 + 0.6) * v;
      return v < 0.62
        ? [b.r * ear * Math.sin((v / 0.62) * 1.45) * 1.06 + 0.4, b.r * 0.9 * (1 - Math.cos((v / 0.62) * 1.5))]
        : [b.r * ear * mix(1.06, 0.84, (v - 0.62) / 0.38), b.r * mix(0.84, 0.62, (v - 0.62) / 0.38)];
    },
    40,
    14,
    { kind: "wood", col: (u, v) => tone(rgb("#b98a55"), 0.6 + 0.4 * v + 0.12 * Math.sin(u * TAU * 20)) },
  );
  lamps.put({ p: add(b.p, [0, 3, 0]), r: 24, col: glimColour(0.92), power: 0.8, when: wakes("bowl"), by: "bowl", means: "glim" });
  lamps.put({ p: add(JOINTS.get("heart")!.p, [0, 5, 0]), r: 20, col: glimColour(0.26), power: 0.6, when: wakes("heart"), by: "heart", means: "glim" });
  void HEART;
  const group = new THREE.Group();
  const [a, c] = [open.mesh(material(THREE.DoubleSide, false)), falls.mesh(material(THREE.DoubleSide, true))];
  a.renderOrder = 1;
  c.renderOrder = 3;
  group.add(a, c);
  return group;
};
/** Clear water shows its blue when the glim beside it wakes. */
const waterWakes = (r: Run): [number, number] => {
  const of = (id: string) => {
    const p = (JOINTS.get(id) ?? CANAL_JOINTS.get(id))!.p;
    return clamp(0.2 + (1 - p[1] / 290) * 0.72, 0, 0.98);
  };
  return [of(r.from), of(r.to)];
};

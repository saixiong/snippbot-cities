/**
 * What things are made of, and the four lights of the canyon: a hard sun, warm light from rock to rock, coloured light
 * through the tents, and a pale glow up from the fog. At night the fog and the tents hold the light. Every material gets
 * the same light from one patch, `lit`.
 */
import * as THREE from "three";
import { dice, mix, noise } from "./base";
import { LAYERS } from "./stone";
import { bakedNoise } from "./bake";

export interface Shared {
  time: { value: number };
  night: { value: number };
  tide: { value: number };
  sunAt: { value: THREE.Vector3 };
  sky: { value: THREE.Color };
  bounce: { value: THREE.Color };
  fogUp: { value: THREE.Color };
  /** 4 noises that repeat without a seam */
  noise: { value: THREE.Texture };
  bands: { value: THREE.Texture };
  /** seen from above: the colour of the tent over each point; its fourth number is how high the tent is */
  tents: { value: THREE.Texture | null };
  /** seen from above: lamps and roosts that shine in the dark */
  glows: { value: THREE.Texture | null };
  wind: { value: number };
  /**
   * the wind added up over time (seconds times wind): what sways reads with the time, as `1.1 * time + 1.6 * windT`,
   * so a change of weather changes how fast cloth moves, never where it is (audit A37: `time * (1.1 + wind * 1.6)`
   * threw every hide forward when the wind changed)
   */
  windT: { value: number };
}
/** One picture's step of the wind: it eases to the mood's `to` in about three seconds and is added up into `windT`. */
export const windStep = (wind: number, to: number, windT: number, dt: number) => {
  const w = wind + (to - wind) * (1 - Math.exp(-dt / 3));
  return { wind: w, windT: windT + w * dt };
};
/** Where cloth is in its sway (cloth.ts; the tents and the people on the hides read it the same way). */
export const swayPhase = (time: number, windT: number) => time * 1.1 + windT * 1.6;
/** How much ground the two pictures from above cover: x and z. */
export const SPAN = [1700, 1240] as const;
/** The picture of the tents holds heights up to here. */
export const TENT_TOP = 420;

/** The noise picture's bytes, worked out (the bake script keeps them: baked-noise.json). */
export function noiseBytes(): Uint8Array {
  const n = 256;
  const d = new Uint8Array(n * n * 4);
  // Noise on a ring in both directions, so that it meets itself.
  const at = (x: number, y: number, k: number, f: number) => {
    const [a, b] = [(x / n) * f, (y / n) * f];
    const m = (i: number, j: number) => noise(((i % f) + f) % f, ((j % f) + f) % f, k * 17.3 + 0.5);
    const [i, j] = [Math.floor(a), Math.floor(b)];
    const s = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
    const [u, v] = [s(a - i), s(b - j)];
    return (m(i, j) * (1 - u) + m(i + 1, j) * u) * (1 - v) + (m(i, j + 1) * (1 - u) + m(i + 1, j + 1) * u) * v;
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      for (let k = 0; k < 4; k++) {
        let [v, amp, f] = [0, 0.55, k === 3 ? 32 : 6];
        for (let o = 0; o < 4; o++) {
          v += amp * at(x, y, k * 5 + o, f);
          amp *= 0.52;
          f *= 2;
        }
        d[(y * n + x) * 4 + k] = Math.max(0, Math.min(255, 128 + v * 165));
      }
  return d;
}
// From the bake if it is there (28 Dec: 4 million noise lookups, about 0.7 s before the World could start), else worked out.
function noises() {
  const n = 256;
  const d = bakedNoise() ?? noiseBytes();
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
/** Rust, blood orange, rose, cream, grey-brown, tan, dusty rose, and a grey tan for masses of their own. */
const TONES = ["#a64a30", "#c26a3d", "#cf9684", "#ecd9b8", "#836658", "#d2a06a", "#b98a7c", "#a99079"];
function bands() {
  const [lo, high, n] = [LAYERS[0].y, 600, 2048];
  const d = new Uint8Array(n * 4);
  const c = new THREE.Color();
  let k = 0;
  for (let i = 0; i < n; i++) {
    const y = lo + (i / n) * high;
    while (k < LAYERS.length - 1 && LAYERS[k + 1].y <= y) k++;
    const l = LAYERS[k];
    c.set(TONES[l.tone]);
    // Faint lines within each bed, soft enough not to break into streaks near the eye.
    const f = y * 0.45;
    const u = 0.92 + 0.12 * mix(dice(Math.floor(f) + 0.3), dice(Math.floor(f) + 1.3), (f - Math.floor(f)) ** 2 * (3 - 2 * (f - Math.floor(f))));
    const edge = y - l.y < 0.6 ? 0.86 : 1;
    c.multiplyScalar(u * edge);
    d.set([c.r, c.g, c.b].map((v) => Math.min(255, Math.sqrt(v) * 255)), i * 4);
    d[i * 4 + 3] = l.hard * 255;
  }
  const t = new THREE.DataTexture(d, n, 1);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
export const shared = (): Shared => ({
  time: { value: 0 },
  night: { value: 0 },
  tide: { value: 0 },
  sunAt: { value: new THREE.Vector3(0.5, 0.7, 0.5) },
  sky: { value: new THREE.Color() },
  bounce: { value: new THREE.Color() },
  fogUp: { value: new THREE.Color() },
  noise: { value: noises() },
  bands: { value: bands() },
  tents: { value: null },
  glows: { value: null },
  wind: { value: 0.35 },
  windT: { value: 0 },
});

/** The light of the canyon for any lit material. It goes on last, after the material's own changes. */
export function lit<M extends THREE.Material>(m: M, s: Shared, name: string): M {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (o, r) => {
    was.call(m, o, r);
    Object.assign(o.uniforms, {
      ...{ uSkyUp: s.sky, uBounce: s.bounce, uFogUp: s.fogUp, uTide: s.tide, uNight: s.night },
      ...{ uTents: s.tents, uGlows: s.glows, uSunTo: s.sunAt },
    });
    o.vertexShader = o.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        #ifdef USE_INSTANCING
          vAt=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
        #else
          vAt=(modelMatrix*vec4(transformed,1.)).xyz;
        #endif`,
      );
    o.fragmentShader = o.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vAt; uniform vec3 uSkyUp,uBounce,uFogUp,uSunTo; uniform float uTide,uNight; uniform sampler2D uTents,uGlows;
        float gNook=1.;
        vec2 fromTop(vec2 p){ return p/vec2(${SPAN[0].toFixed(1)},${SPAN[1].toFixed(1)})+.5; }
        vec3 throughTent(vec3 p){
          vec4 t=texture2D(uTents,fromTop(p.xz));
          vec2 q=p.xz;
          for(int i=0;i<2;i++){ float h=max(t.a*${TENT_TOP.toFixed(1)}-p.y,0.); q=p.xz+uSunTo.xz/max(uSunTo.y,.12)*min(h,70.); t=texture2D(uTents,fromTop(q)); }
          float under=step(.02,t.a)*smoothstep(.4,2.5,t.a*${TENT_TOP.toFixed(1)}-p.y)*step(t.a*${TENT_TOP.toFixed(1)}-p.y,85.);
          return mix(vec3(1.),t.rgb*1.05,under);
        }`,
      )
      .replace(
        "#include <lights_fragment_begin>",
        THREE.ShaderChunk.lights_fragment_begin.replace(
          "getDirectionalLightInfo( directionalLight, directLight );",
          `getDirectionalLightInfo( directionalLight, directLight );
          directLight.color*=throughTent(vAt);`,
        ),
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        {
          vec3 wn=inverseTransformDirection(normal,viewMatrix);
          float low=exp(-max(vAt.y-uTide,0.)/75.), up=.5+.5*wn.y;
          float face_=.5+.5*dot(normalize(wn.xz+1e-4),-normalize(uSunTo.xz+1e-4));
          vec3 more=uSkyUp*(.28+.72*up)*(1.-.35*low);
          more+=uBounce*(.35+.65*face_)*(1.-.6*abs(wn.y))*(.55+.45*smoothstep(uTide,uTide+120.,vAt.y));
          more+=uFogUp*(1.-up*.86)*(.14+1.2*low);
          vec4 g=texture2D(uGlows,fromTop(vAt.xz));
          float at_=g.a*${TENT_TOP.toFixed(1)}, d_=(vAt.y-at_)/26.;
          more+=g.rgb*1.9*uNight*exp(-d_*d_)*(.45+.55*max(-wn.y,.2)+.2);
          more+=g.rgb*1.4*uNight*exp(-max(vAt.y-uTide,0.)/38.)*(1.-up*.7);
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*more*gNook;
          reflectedLight.directDiffuse*=mix(1.,gNook,.35);
        }`,
      );
  };
  const key = m.customProgramCacheKey?.bind(m);
  const own = `zion ${name} ${key ? key() : ""}`;
  m.customProgramCacheKey = () => own;
  return m;
}

/** Banded sandstone. The bands go by the rock's own height, so in a tower that leans they lean. */
export function rockStuff(s: Shared): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0 });
  m.onBeforeCompile = (o) => {
    Object.assign(o.uniforms, { uNoise: s.noise, uBands: s.bands, uTideR: s.tide });
    o.vertexShader = o.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 loc; varying vec4 vLoc; varying vec3 vUp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLoc=loc*vec4(.02,.02,.02,1.); vUp=objectNormal;");
    o.fragmentShader = o.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec4 vLoc; varying vec3 vUp; uniform sampler2D uNoise,uBands; uniform float uTideR;
        const vec3 TONES_[${TONES.length}]=vec3[${TONES.length}](${TONES.map((t) => `vec3(${new THREE.Color(t).toArray().map((v) => Math.sqrt(v).toFixed(3)).join(",")})`).join(",")});
        float rockHigh(vec3 p){
          vec4 a=texture2D(uNoise,vec2(p.x+p.z*.73,p.y*1.3)*.017), b=texture2D(uNoise,vec2(p.z-p.x*.61,p.y*1.05)*.045);
          return a.r*1.6+b.g*.18;
        }
        vec3 bumped(vec3 n,vec3 at_,float h,float k){
          vec3 sx=dFdx(at_), sy=dFdy(at_); vec3 r1=cross(sy,n), r2=cross(n,sx); float det=dot(sx,r1);
          vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
          return normalize(abs(det)*n-k*g);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        // The fourth number holds how much sky a nook gets, and the mass's own tone and how much of its beds show.
        float tint_=floor(vLoc.w/64.+.002), nook_=(vLoc.w-tint_*64.)/63.;
        gNook=nook_;
        {
          vec3 p=vLoc.xyz;
          vec4 a=texture2D(uNoise,vec2(p.x+p.z*.73,p.y*.6)*.011), b=texture2D(uNoise,vec2(p.x-p.z*.5,p.y*.8)*.032);
          float y=p.y+(a.r-.5)*7.+(b.g-.5)*.8;
          vec4 band=texture2D(uBands,vec2((y-(${LAYERS[0].y.toFixed(3)}))/600.,.5));
          vec3 c=band.rgb*band.rgb;
          if(tint_>.5){
            float t_=tint_-1., tone_=floor(t_/16.+.002), show_=(t_-tone_*16.)/15.;
            vec3 own=TONES_[int(tone_)];
            c=mix(own*own*(.92+.25*(band.r-.45)),c,show_);
          }
          c*=.88+.26*b.r;
          // Dark varnish runs down steep faces, sand lies on what looks up.
          float steep=1.-smoothstep(.25,.7,abs(vUp.y));
          float run=smoothstep(.54,.78,texture2D(uNoise,vec2(p.x*.05+p.z*.043,p.y*.0035)).b);
          c=mix(c,c*vec3(.42,.32,.33),run*steep*.85);
          {
            // What looks up is told from above: sand, slabs of bare rock, dry scrub in the lee.
            vec4 t1=texture2D(uNoise,p.xz*.019), t2=texture2D(uNoise,p.zx*.083);
            vec3 sand=mix(vec3(.55,.3,.17),vec3(.74,.5,.32),t1.r*.6+t2.g*.4);
            sand=mix(sand,band.rgb*band.rgb*.95,smoothstep(.45,.62,t1.g));
            sand=mix(sand,vec3(.3,.32,.13),smoothstep(.56,.72,t1.b*.65+t2.r*.4)*.75);
            float flat_=smoothstep(.6,.95,vUp.y);
            c=mix(c,sand,flat_*smoothstep(.82,.97,nook_));
            c=mix(c,c*vec3(.86,.74,.66),flat_*(1.-smoothstep(.82,.97,nook_)));
          }
          // The highest tide ever known left a white line. Under it the rock is darker, and wet where the fog has just been.
          // It wanders up and down across the canyon and tips a little, thick here and thin there, and in places it
          // has broken off or faded: a mark left by water, not a painted line.
          float big_=texture2D(uNoise,vAt.xz*.0021).r-.5;
          float w=vAt.y+(a.g-.5)*4.+(b.a-.5)*1.6+big_*18.+vAt.x*.011-vAt.z*.008;
          float th_=.5+2.6*texture2D(uNoise,vAt.xz*.013+vec2(.3,.7)).g;
          float line_=smoothstep(57.2-th_,57.6-th_*.4,w)*(1.-smoothstep(57.6,57.8+th_*.5,w));
          line_*=smoothstep(.36,.6,texture2D(uNoise,vAt.xz*.019+vec2(vAt.y*.006,.1)).b);
          float drip=smoothstep(.55,.8,texture2D(uNoise,vec2(p.x*.09+p.z*.08,.3)).g)*smoothstep(40.,55.,w)*(1.-smoothstep(56.,57.,w));
          float under=1.-smoothstep(52.,57.,w);
          c=mix(c,c*vec3(.62,.6,.72),under*.7);
          c=mix(c,vec3(.93,.88,.8),clamp(line_+drip*.3,0.,1.)*.86);
          float wet=1.-smoothstep(uTideR+2.,uTideR+16.,vAt.y);
          c*=1.-.38*wet;
          diffuseColor.rgb=c;
        }`,
      )
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal=bumped(normal,-vViewPosition,rockHigh(vLoc.xyz)*1.5*(1.-smoothstep(200.,1400.,length(vViewPosition))),1.);");
  };
  return lit(m, s, "rock");
}
/** Old bone: ivory, stained where water runs, cracked along its length. */
export function boneStuff(s: Shared): THREE.MeshStandardMaterial {
  // Old bone lets a little light through and back out, so even its shaded side keeps some of its own warm colour.
  const m = new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0, vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color("#3d2e1c") });
  m.onBeforeCompile = (o) => {
    o.uniforms.uNoise = s.noise;
    o.fragmentShader = o.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uNoise;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          vec4 a=texture2D(uNoise,vec2(vAt.x+vAt.z*.8,vAt.y*.35)*.012), b=texture2D(uNoise,vec2(vAt.x-vAt.z*.7,vAt.y*.6)*.05);
          vec3 c=mix(vec3(.94,.87,.72),vec3(.66,.5,.34),smoothstep(.5,.85,a.r)*.65);
          c=mix(c,vec3(.36,.22,.16),smoothstep(.6,.86,a.b)*.5);
          c*=.84+.3*b.r;
          float crack_=1.-smoothstep(.0,.022,abs(b.g-.5)); c*=1.-.35*crack_*step(.5,a.g);
          diffuseColor.rgb*=c;
        }`,
      );
  };
  return lit(m, s, "bone");
}
/** Rope, planks, cloth in small pieces, whatever is simply its colour. */
export const plainStuff = (s: Shared) =>
  lit(new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0, vertexColors: true, side: THREE.DoubleSide }), s, "plain");
export const glowStuff = (s: Shared) => {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.onBeforeCompile = (o) => {
    o.uniforms.uNight = s.night;
    o.fragmentShader = o.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uNight;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb*=mix(1.,2.6,uNight);");
  };
  return m;
};

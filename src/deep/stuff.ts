/**
 * What the city is made of, and the light it stands in: walls with windows, sheet metal, brass, lamps.
 * There is no sky down here. `caved` gives every material the light of the bed, the fall, the troughs and the lamps,
 * and lets daylight in only through the hole.
 */
import * as THREE from "three";
import type { Stuff } from "./kit";
import { BED, FALL_TOP, ROOF, SHAFT } from "./stone";

/** Shared by every shader: seconds, how much of a night it is, and where the sun or moon stands. */
export interface Weather {
  time: { value: number };
  night: { value: number };
  sun: { value: THREE.Vector3 };
  /** colour of clouds in the light, and in the shade */
  lit: { value: THREE.Color };
  dim: { value: THREE.Color };
  haze: { value: THREE.Color };
  /** how deep the ash lies, 0 to 1 */
  snow: { value: number };
  /** 1 in the cavern; 0 where one building is looked at by itself, which has lamps of its own */
  cave: { value: number };
  /** how bright the bed and the fall are, and what little light the crystals throw everywhere */
  bed: { value: number };
  fall: { value: number };
  gleam: { value: THREE.Color };
  /** seen from above: red is lava near by, green is lamps */
  glows: { value: THREE.Texture | null };
}
export const weather = (): Weather => ({
  time: { value: 0 },
  night: { value: 0 },
  sun: { value: new THREE.Vector3(0.5, 0.6, 0.6) },
  lit: { value: new THREE.Color("#ffffff") },
  dim: { value: new THREE.Color("#9fb0cc") },
  haze: { value: new THREE.Color("#c9d8ee") },
  snow: { value: 0 },
  cave: { value: 1 },
  bed: { value: 1 },
  fall: { value: 1 },
  gleam: { value: new THREE.Color("#5b7fae") },
  glows: { value: null },
});
/** How much of the ground the picture of `glows` covers, from side to side. */
export const SPAN = 240;
/** The light of the cavern, for any lit material. It goes on last, after a material's own changes. */
export function caved<M extends THREE.Material>(
  m: M,
  w: Weather,
  name: string,
): M {
  const was = m.onBeforeCompile;
  const f = (n: number) => n.toFixed(1);
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    Object.assign(s.uniforms, {
      ...{ uCave: w.cave, uBed: w.bed, uFall: w.fall, uGleam: w.gleam },
      ...{ uGlows: w.glows, uLamps: w.night, uSunTo: w.sun, uBeat: w.time },
    });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCave;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vCave=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        #else
          vCave=(modelMatrix*vec4(position,1.)).xyz;
        #endif`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vCave; uniform float uCave,uBed,uFall,uLamps,uBeat; uniform vec3 uGleam,uSunTo; uniform sampler2D uGlows;
        float byHole(vec3 p){
          if(uCave<.5) return 1.;
          vec2 q=p.xz+uSunTo.xz*max(0.,${f(ROOF)}-p.y)/max(.05,uSunTo.y);
          return 1.-smoothstep(${f(SHAFT - 7)},${f(SHAFT + 2)},length(q));
        }`,
      )
      .replace(
        "#include <lights_fragment_begin>",
        THREE.ShaderChunk.lights_fragment_begin.replace(
          "getDirectionalLightInfo( directionalLight, directLight );",
          `getDirectionalLightInfo( directionalLight, directLight );
          #if UNROLLED_LOOP_INDEX == 1
            directLight.color*=byHole(vCave);
          #endif`,
        ),
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        if(uCave>.5){
          vec3 wn=inverseTransformDirection(normal,viewMatrix); vec3 p=vCave;
          float beat=1.+.06*sin(uBeat*1.7+p.x*.05)+.04*sin(uBeat*2.9+p.z*.07);
          float low=exp(-max(p.y-(${f(BED)}),0.)/62.), down=.5-.5*wn.y;
          vec3 more=vec3(1.,.27,.055)*uBed*beat*low*(.1+down*down*2.8)*1.9;
          float r=length(p.xz); vec2 to=-p.xz/max(r,.01);
          float face_=max(0.,dot(wn.xz,to)*.82+.18);
          more+=vec3(1.,.42,.12)*uFall*beat*face_*1.9/(1.+r*r/900.)*smoothstep(${f(FALL_TOP)},${f(ROOF)},p.y);
          vec4 g=texture2D(uGlows,p.xz/${f(SPAN)}+.5);
          more+=(vec3(1.,.4,.12)*g.r*1.05*uFall+vec3(1.,.62,.28)*g.g*.95*uLamps)*(.55+.45*wn.y*.6);
          more+=uGleam*(.34+.3*wn.y);
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*(1.-metalnessFactor*.6)*more;
        }`,
      );
  };
  const key = m.customProgramCacheKey?.bind(m);
  const own = `caved ${name} ${key ? key() : ""}`;
  m.customProgramCacheKey = () => own;
  return m;
}

/** The wall between the eye and the city isn't drawn, nor what grows on it: one looks into the cavern as into a cut stone. */
export function cutaway<M extends THREE.Material>(m: M, name: string): M {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCut;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvCut=(modelMatrix*vec4(position,1.)).xyz;",
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCut;")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        if(dot(vCut.xz,cameraPosition.xz-vCut.xz)>0.||(vCut.y>120.&&cameraPosition.y>vCut.y+4.)) discard;`,
      );
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `cut ${name} ${key()}`;
  return m;
}

const HASH = /* glsl */ `
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise2(p); p=p*2.03+17.; a*=.5; } return s; }`;

/** Ash settles on whatever looks up. */
export function snowy<M extends THREE.Material>(
  m: M,
  w: Weather,
  name: string,
): M {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    s.uniforms.uSnow = w.snow;
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vSnowUp; varying vec3 vSnowAt;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvSnowUp=mat3(modelMatrix)*objectNormal; vSnowAt=(modelMatrix*vec4(position,1.)).xyz;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vSnowUp; varying vec3 vSnowAt; uniform float uSnow;",
      )
      .replace(
        "#include <roughnessmap_fragment>",
        /* glsl */ `#include <roughnessmap_fragment>
        if(uSnow>.001){
          vec2 p=vSnowAt.xz;
          float n=.5+.25*(sin(p.x*1.7+sin(p.y*1.3))+sin(p.y*2.1+sin(p.x*.9)));
          float lies=smoothstep(1.02-uSnow*.8,1.2-uSnow*.8,normalize(vSnowUp).y+n*.16);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.32,.33),lies*uSnow*.94);
          roughnessFactor=mix(roughnessFactor,.9,lies*uSnow);
        }`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "#include <metalnessmap_fragment>\nif(uSnow>.001) metalnessFactor*=1.-uSnow*.85*smoothstep(.2,.6,normalize(vSnowUp).y);",
      );
  };
  // Otherwise the renderer takes two with the same wording for one and the same.
  m.customProgramCacheKey = () => `snowy ${name}`;
  return m;
}
/** Windows are drawn by the card, so a city full of them costs nothing extra. */
function windows(m: THREE.MeshStandardMaterial, w: Weather) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = w.night;
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec4 win; varying vec4 vWin; varying vec3 vAt;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvWin=win; vAt=(modelMatrix*vec4(position,1.)).xyz;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec4 vWin; varying vec3 vAt; uniform float uNight; float gWin=0.,gLit=0.,gRim=0.,gSeam=0.,gTone=1.; vec2 gPane=vec2(0.); vec3 gWarm=vec3(1.);${HASH}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        {
          float style=floor(vWin.z+.02), folk=floor(fract(vWin.z+.02)*10.);
          vec2 c=fract(vWin.xy), id=floor(vWin.xy);
          vec2 e=max(fwidth(vWin.xy),vec2(.0001));
          float far=clamp(max(e.x,e.y)*1.4-.25,0.,1.);
          vec2 lo=vec2(.3,.24), hi=vec2(.7,.74); float cover=.2;
          if(style>1.5){ lo=vec2(.33,.1); hi=vec2(.67,.86); cover=.25; }
          if(style>2.5){ lo=vec2(.07,.14); hi=vec2(.93,.8); cover=.55; }
          if(style>3.5){ lo=vec2(.14,.0); hi=vec2(.86,.9); cover=.6; }
          if(style>.5){
            vec2 q=smoothstep(lo-e,lo+e,c)*(1.-smoothstep(hi-e,hi+e,c));
            float a=q.x*q.y;
            // The tops are round.
            float mid=(lo.x+hi.x)*.5, half_=(hi.x-lo.x)*.5;
            if(style<2.5||style>3.5){ float over=max(0.,c.y-(hi.y-half_*.8)); a*=1.-smoothstep(.0,.1,length(vec2(c.x-mid,over))-half_); }
            gWin=mix(a,cover,far);
            float h=hash21(id+vWin.w*7.31);
            float share=style>2.5?.85:.4;
            gLit=mix(step(h,share),share,far);
            gWarm=mix(vec3(1.,.55,.2),vec3(1.,.78,.45),hash21(id.yx+vWin.w));
            // A sill and a frame, close up.
            float rim_=-1., deep_=-1.;
            if(folk>4.5){
              // Whoever dug a window dug it the way they are: crooked, round, as the rock broke, narrow, or square.
              vec2 p_=(c-.5)*vec2(1.35,1.75); float sd;
              vec2 j_=vec2(hash21(id+vWin.w),hash21(id*1.7+vWin.w+3.));
              if(style>2.5){ vec2 b_=abs(p_-vec2(0.,-.06))-vec2(.55,.5); sd=length(max(b_,0.))+min(max(b_.x,b_.y),0.)-.05; if(folk>6.5&&folk<7.5) sd+=(noise2(p_*5.+vWin.w)-.5)*.2; }
              else if(folk<5.5){ p_+=(j_-.5)*vec2(.3,.4); float t_=(j_.x-.5)*.35; p_=vec2(p_.x+p_.y*t_,p_.y-p_.x*t_); vec2 b_=abs(p_)-vec2(.17+.17*j_.y,.17+.2*j_.x); sd=max(b_.x,b_.y); }
              else if(folk<6.5) sd=length(p_-vec2(0.,(j_.y-.5)*.24))-(.21+.12*j_.x);
              else if(folk<7.5) sd=length(p_*vec2(.9,1.)+vec2(0.,.06))-.33-.1*j_.x+(noise2(p_*6.+vWin.w+id)-.5)*.24;
              else if(folk<8.5) sd=max(abs(p_.x)+max(0.,p_.y-.2)*.55-.115,abs(p_.y)-.52);
              else { vec2 b_=abs(p_)-vec2(.24,.4); sd=max(b_.x,b_.y); }
              float e_=max(max(e.x*1.35,e.y*1.75)*.7,.004);
              a=1.-smoothstep(-e_,e_,sd); rim_=(1.-smoothstep(.07-e_,.07+e_,sd))-a;
              gWin=mix(a,cover*.8,far);
              deep_=mix(smoothstep(.02,-.3,sd+.12*(p_.y+.2)),.6,far);
            }
            vec2 f=smoothstep(lo-.07-e,lo-.07+e,c)*(1.-smoothstep(hi+.07-e,hi+.07+e,c));
            gRim=(rim_>-.5?rim_:f.x*f.y-a)*(1.-far); gPane=(c-lo)/(hi-lo);
            // One looks into a room, not at a lamp: dark at the edge, a fire further in.
            if(deep_>=0.) gWarm=mix(vec3(.5,.13,.03),gWarm*1.1,deep_)*(.55+.6*deep_)*(.8+.4*noise2(vWin.xy*9.));
            diffuseColor.rgb*=1.+(folk>6.5&&folk<8.5?-.45:.16)*gRim;
          }
          // Every people builds its walls in its own way: planks, brick, slabs of rock, riveted plates.
          float near_=1.-far;
          vec2 u=vWin.xy*vec2(1.35,1.75); float seam_=0., tone_=1.;
          if(folk>.5&&folk<4.5){
            if(folk<1.5){ float n_=floor(u.x/.34); seam_=1.-smoothstep(0.,.05,abs(fract(u.x/.34)-.5)*-.34+.17); tone_=.8+.4*hash21(vec2(n_,vWin.w)); }
            else if(folk<2.5){ float row=floor(u.y/.2); vec2 b=vec2(u.x/.46+mod(row,2.)*.5,u.y/.2); vec2 g_=abs(fract(b)-.5); seam_=max(smoothstep(.42,.5,g_.x),smoothstep(.36,.5,g_.y)); tone_=.84+.32*hash21(floor(b)); }
            else if(folk<3.5){ float row=floor(u.y/1.1); vec2 b=vec2(u.x/1.7+hash21(vec2(row,vWin.w)),u.y/1.1); vec2 g_=abs(fract(b)-.5); seam_=max(smoothstep(.465,.5,g_.x),smoothstep(.45,.5,g_.y)); tone_=.78+.44*hash21(floor(b)+vWin.w); }
            else { vec2 b=u/vec2(1.35,.875); vec2 g_=abs(fract(b)-.5); seam_=max(smoothstep(.47,.5,g_.x),smoothstep(.455,.5,g_.y)); vec2 v_=abs(fract(b*vec2(6.,1.))-.5)*vec2(.225,.875)-vec2(0.,.36); seam_=max(seam_,-.9*(1.-smoothstep(.03,.055,length(v_)))); tone_=.86+.28*hash21(floor(b)+vWin.w); }
            gSeam=seam_*near_; gTone=mix(1.,tone_,near_);
            diffuseColor.rgb*=mix(1.,tone_,.3+.7*near_)*(1.-.42*seam_*near_*(1.-gWin));
          }
          else if(folk>4.5){
            // Plates and patches, the fibres of a mushroom, bare rock, columns, cut blocks.
            if(folk<5.5){ float row=floor(u.y/.6); vec2 b=vec2(u.x/(.7+.5*hash21(vec2(row,vWin.w)))+hash21(vec2(row,vWin.w+2.)),u.y/.6); vec2 g_=abs(fract(b)-.5); seam_=max(smoothstep(.45,.49,g_.x),smoothstep(.44,.49,g_.y)); tone_=.72+.5*hash21(floor(b)+vWin.w); tone_*=1.-.34*smoothstep(.46,.7,fbm(u*1.9+vWin.w)); vec2 v_=abs(fract(b)-.5)-vec2(.4,.36); seam_=max(seam_,-.8*(1.-smoothstep(.02,.04,length(v_*vec2(.9,.6))))); }
            else if(folk<6.5) tone_=.93+.09*noise2(vec2(u.x*22.,u.y*.35+vWin.w))-.16*smoothstep(.6,.72,noise2(u*2.6+vWin.w));
            else if(folk<7.5){ float f_=fbm(vAt.xz*.9+vAt.y*.8+vWin.w); seam_=.7*(1.-smoothstep(.0,.035,abs(f_-.47))); tone_=.72+.62*fbm(vec2(vAt.x*1.7+vAt.z*1.3,vAt.y*2.4)); }
            else if(folk<8.5){ float y_=u.y/.62+hash21(vec2(floor(vWin.x),vWin.w))*3.; seam_=.8*(1.-smoothstep(.0,.05,abs(fract(y_)-.5)))*step(.45,hash21(vec2(floor(y_),floor(vWin.x)+vWin.w))); tone_=.82+.36*hash21(vec2(floor(y_+.5),floor(vWin.x)+vWin.w)); }
            else { float row=floor(u.y/.44); vec2 b=vec2(u.x/.95+mod(row,2.)*.5,u.y/.44); vec2 g_=abs(fract(b)-.5); seam_=max(smoothstep(.47,.5,g_.x),smoothstep(.44,.5,g_.y)); tone_=.86+.26*hash21(floor(b)+vWin.w); }
            gSeam=seam_*near_; gTone=mix(1.,tone_,near_);
            diffuseColor.rgb*=mix(1.,tone_,.35+.65*near_)*(1.-.45*seam_*near_*(1.-gWin));
          }
          float worn=fbm(vAt.xz*.6+vAt.y*.35)*.16+fbm(vec2(vAt.x+vAt.z,vAt.y*.4)*2.2)*.12;
          diffuseColor.rgb*=.9+worn;
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.1,.155,.26),vec3(.02,.02,.03),uNight),gWin*.92);
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.1,gWin);",
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gWarm*gWin*gLit*uNight*.95;",
      );
  };
  return m;
}
/** The skin of a mushroom: dark on top, brighter to its rim, with veins, and brightest underneath. */
function shining(m: THREE.MeshStandardMaterial, w: Weather) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = w.night;
    s.uniforms.uPulse = w.time;
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vCap; varying vec3 vCapUp;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvCap=(modelMatrix*vec4(position,1.)).xyz; vCapUp=mat3(modelMatrix)*objectNormal;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vCap,vCapUp; uniform float uNight,uPulse;${HASH}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        float up_=normalize(vCapUp).y; float spot_=fbm(vCap.xz*1.3+vCap.y*.7), fine_=noise2(vCap.xz*7.+vCap.y*3.);
        vec3 tint_=diffuseColor.rgb; diffuseColor.rgb*=(.34+.5*spot_)*(.86+.28*fine_);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        { float rim_=1.-smoothstep(-.1,.92,up_); float under_=smoothstep(-.05,-.5,up_);
          float edge_=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),2.);
          float beat_=.92+.08*sin(uPulse*.9+vCap.x*.3+vCap.z*.21);
          totalEmissiveRadiance+=tint_*(.07+.42*rim_*(.55+.7*spot_)+.3*edge_+.45*under_)*beat_*mix(.8,1.25,uNight); }`,
      );
  };
  return m;
}
export type Stuffs = Record<Stuff, THREE.Material>;
export function stuffs(w: Weather): Stuffs {
  const std = (o: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  glow.onBeforeCompile = (s) => {
    s.uniforms.uNight = w.night;
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uNight;")
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb*=mix(.85,1.9,uNight);",
      );
  };
  const all: Stuffs = {
    stone: snowy(
      windows(
        std({ metalness: 0.06, roughness: 0.78, side: THREE.DoubleSide }),
        w,
      ),
      ...([w, "stone"] as const),
    ),
    metal: snowy(
      std({ metalness: 0.62, roughness: 0.46, side: THREE.DoubleSide }),
      ...([w, "bare"] as const),
    ),
    gold: std({
      ...{ color: "#ffd9ae", metalness: 0.9, roughness: 0.32 },
      ...{ emissive: new THREE.Color("#5a2c08"), emissiveIntensity: 0.5 },
    }),
    cap: snowy(
      shining(
        std({ metalness: 0, roughness: 0.42, side: THREE.DoubleSide }),
        w,
      ),
      ...([w, "cap"] as const),
    ),
    plain: snowy(
      std({ metalness: 0, roughness: 0.86, side: THREE.DoubleSide }),
      ...([w, "bare"] as const),
    ),
    glow,
    glass: std({
      ...{ metalness: 0.2, roughness: 0.06, transparent: true, opacity: 0.38 },
      ...{ side: THREE.DoubleSide, depthWrite: false },
    }),
    water: std({
      ...{ metalness: 0.1, roughness: 0.08 },
      ...{ emissive: new THREE.Color("#0b4a58"), emissiveIntensity: 0.5 },
    }),
  };
  for (const [name, m] of Object.entries(all))
    if (m !== glow) caved(m, w, name);
  return all;
}
export { HASH };

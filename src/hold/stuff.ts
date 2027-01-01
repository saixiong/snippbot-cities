/**
 * What the city is made of: cut basalt, timber and plaster, slate and copper, ice, lamps. And where winter ends:
 * `wintry` lays snow on whatever looks up outside the walls or stands high over them, and lamplight on the ground.
 */
import * as THREE from "three";
import type { Stuff } from "./kit";

/** Shared by every shader: seconds, how much of a night it is, and where the sun or moon stands. */
export interface Weather {
  time: { value: number };
  night: { value: number };
  sun: { value: THREE.Vector3 };
  /** colour of clouds in the light, and in the shade */
  lit: { value: THREE.Color };
  dim: { value: THREE.Color };
  haze: { value: THREE.Color };
  /** fresh snow, 0 to 1: how far down it lies and how thick */
  snow: { value: number };
  /** 1 in the city; 0 where one building is looked at by itself, in a room with no weather */
  out: { value: number };
  /** the city from above: red is how warm it is, green the lamps, blue how high its ground is */
  chart: { value: THREE.Texture | null };
  /** where the ground is cut away under an open building: its middle x and z, half its width and depth (0: nowhere) */
  hole: { value: THREE.Vector4 };
  /** and its turn as cos and sin of its face, and the height of its lowest floor: ground over that, less 3, goes */
  holeAt: { value: THREE.Vector3 };
}
export const weather = (): Weather => ({
  time: { value: 0 },
  night: { value: 0 },
  sun: { value: new THREE.Vector3(0.5, 0.6, 0.6) },
  lit: { value: new THREE.Color("#ffffff") },
  dim: { value: new THREE.Color("#9fb0cc") },
  haze: { value: new THREE.Color("#c9d8ee") },
  snow: { value: 0.6 },
  out: { value: 1 },
  chart: { value: null },
  hole: { value: new THREE.Vector4(0, 0, 0, 0) },
  holeAt: { value: new THREE.Vector3(1, 0, 0) },
});
/** How much of the ground the chart covers, from side to side, and where its middle is. */
export const SPAN = 380;
export const CHART_AT = [0, 0] as const;
/** What blue in the chart stands for. */
export const CHART_HIGH = 128;

const HASH = /* glsl */ `
float hash21(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise2(p); p=p*2.03+17.; a*=.5; } return s; }`;

const f1 = (n: number) => n.toFixed(1);
/** Reads the chart: how warm a point is, from 0 to 1, and how much lamplight falls there. */
export const CHART = /* glsl */ `
uniform sampler2D uChart; uniform float uOutdoors,uSnow,uLamps;
vec4 chartAt(vec2 p){ vec2 q=p/${f1(SPAN)}+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) return vec4(0.); return texture2D(uChart,q); }
float coldAt(vec3 p,vec4 c){ return max(1.-c.r,smoothstep(15.,23.,p.y-c.b*${f1(CHART_HIGH)})); }`;
export const chartUniforms = (w: Weather) => ({
  ...{ uChart: w.chart, uOutdoors: w.out, uSnow: w.snow, uLamps: w.night },
});
/** Snow, rime and lamplight, for any lit material. It goes on last, after a material's own changes. */
export function wintry<M extends THREE.Material>(
  m: M,
  w: Weather,
  name: string,
  /** how much rime clings to what stands upright in the cold */
  rime = 0.16,
): M {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    Object.assign(s.uniforms, chartUniforms(w));
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWorld; varying vec3 vUpward;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_BATCHING
          vWorld=(modelMatrix*batchingMatrix*vec4(position,1.)).xyz; vUpward=mat3(modelMatrix)*mat3(batchingMatrix)*objectNormal;
        #elif defined(USE_INSTANCING)
          vWorld=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz; vUpward=mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal;
        #else
          vWorld=(modelMatrix*vec4(position,1.)).xyz; vUpward=mat3(modelMatrix)*objectNormal;
        #endif`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWorld; varying vec3 vUpward; float gSnow=0.; vec4 gChart=vec4(0.);
        ${CHART}
        float wh(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        float wn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y); }
        float drift(vec2 p){ return wn(p*.23)*.5+wn(p*.9+7.)*.32+wn(p*3.1+3.)*.18; }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        /* glsl */ `#include <roughnessmap_fragment>
        if(uOutdoors>.5){
          gChart=chartAt(vWorld.xz);
          // The face that is seen: a thin roof drawn once has its normal on whichever side it was drawn.
          float cold=coldAt(vWorld,gChart), up=normalize(vUpward).y*(gl_FrontFacing?1.:-1.), n=drift(vWorld.xz+vWorld.y*.31);
          float lies=smoothstep(.58-uSnow*.3,.8-uSnow*.3,up+(n-.5)*.5);
          float clings=smoothstep(.5,.85,drift(vec2(vWorld.x+vWorld.z,vWorld.y*.35)*1.3)+uSnow*.12)*(1.-lies)*${rime.toFixed(2)}*step(-.2,up);
          // Inside the warm walls snow still lies on roofs, sills and ledges, thinner and more broken, more of it the higher
          // the level; the streets are trodden wet, with snow left only in drifts at their sides and corners.
          float over=max(0.,vWorld.y-gChart.b*${f1(CHART_HIGH)});
          float high=smoothstep(0.,85.,vWorld.y), roof=smoothstep(.5,1.4,over);
          // Steep roofs hold it too: on what stands off the ground it lies on slopes up to about sixty degrees.
          float onRoof=smoothstep(.3,.5,up+(n-.5)*.3)*(.78+.2*high)*smoothstep(.18,.34,n+high*.3);
          // On the ground: trodden snow over all of it, thin and grey where most feet go, and drifts where the wind left them.
          float trod=.28+.12*high+.5*smoothstep(.5,.66,n+high*.12);
          #ifdef DRIFT
            float drifts=DRIFT;
          #else
            float drifts=0.;
          #endif
          // Against the walls of houses, the wall and the cliff it lies deep; down the middle it is trodden.
          float warm=mix(lies*max(trod*(1.-.35*(1.-drifts)),smoothstep(.2,.7,drifts+(n-.5)*.4)*.95),onRoof,roof)*min(1.,uSnow/.6);
          // Rime only where it is truly cold: a trace of cold near a wall would sprinkle fine grains on every house.
          gSnow=max(max(cold*lies,smoothstep(.45,.85,cold)*clings),(1.-cold)*warm);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.81,.89),gSnow);
          roughnessFactor=mix(roughnessFactor,.82,gSnow);
        }`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "#include <metalnessmap_fragment>\nmetalnessFactor*=1.-gSnow;",
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        if(uOutdoors>.5){
          vec3 wn=inverseTransformDirection(normal,viewMatrix);
          float over=max(0.,vWorld.y-gChart.b*${f1(CHART_HIGH)});
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.58,.26)*gChart.g*uLamps*1.5*(.6+.4*max(0.,.4-wn.y*.2+.4))*exp(-over*.17);
        }`,
      );
  };
  const key = m.customProgramCacheKey?.bind(m);
  const own = `wintry ${name} ${rime} ${key ? key() : ""}`;
  m.customProgramCacheKey = () => own;
  return m;
}

/** Ground that makes way under an open building (lane rooms sets `hole` and `holeAt`). After `wintry`, whose vWorld it reads. */
export function holed<M extends THREE.Material>(m: M, w: Weather): M {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    s.uniforms.uHole = w.hole;
    s.uniforms.uHoleAt = w.holeAt;
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec4 uHole; uniform vec3 uHoleAt;")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        if(uHole.z>0.){ vec2 d=vWorld.xz-uHole.xy; vec2 q=vec2(d.x*uHoleAt.x-d.y*uHoleAt.y,d.x*uHoleAt.y+d.y*uHoleAt.x);
          if(abs(q.x)<uHole.z&&abs(q.y)<uHole.w&&vWorld.y>uHoleAt.z-3.) discard; }`,
      );
  };
  const key = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => `holed ${key ? key() : ""}`;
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
        `#include <common>\nvarying vec4 vWin; varying vec3 vAt; uniform float uNight; float gWin=0.,gLit=0.,gRim=0.,gSeam=0.,gTone=1.,gBars=0.,gCurt=0.,gDay=0.,gShut=0.; vec3 gCloth=vec3(.5),gShutCol=vec3(.4); bool near_sh(float k){ return k>.5&&k<2.5; } vec2 gPane=vec2(0.); vec3 gWarm=vec3(1.);${HASH}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        {
          // The building's own number, rounded: as it comes in it jitters a little from pixel to pixel, and a hash of it would sparkle.
          float gSeed=floor(vWin.w*4.+.5)*.25;
          float style=floor(vWin.z+.05);
          vec2 c=fract(vWin.xy), id=floor(vWin.xy);
          vec2 e=max(fwidth(vWin.xy),vec2(.0001));
          float far=clamp(max(e.x,e.y)*1.4-.25,0.,1.);
          float kin=floor(fract(vWin.z)*10.+.5);
          vec2 lo=vec2(.3,.24), hi=vec2(.7,.74); float cover=.2;
          if(kin>1.5&&kin<2.5){ lo=vec2(.27,.3); hi=vec2(.73,.66); }
          if(style>1.5){ lo=vec2(.33,.1); hi=vec2(.67,.86); cover=.25; }
          if(style>2.5){ lo=vec2(.07,.14); hi=vec2(.93,.8); cover=.55; }
          if(style>3.5){ lo=vec2(.14,.0); hi=vec2(.86,.9); cover=.6; }
          if(style>.5){
            vec2 q=smoothstep(lo-e,lo+e,c)*(1.-smoothstep(hi-e,hi+e,c));
            float a=q.x*q.y;
            // Each people has its own: a round top, a flat stone over it, a porthole, or a point.
            float mid=(lo.x+hi.x)*.5, half_=(hi.x-lo.x)*.5;
            bool big=style>2.5&&style<3.5;
            if(kin>2.5&&kin<3.5&&!big){ a=1.-smoothstep(.21-e.x,.21+e.x,length((c-vec2(.5,.52))*vec2(1.,1.28))); cover=.16; }
            else if(kin>3.5&&kin<4.5&&!big){ float narrow=half_*.72*clamp((hi.y-c.y)/.34,0.,1.); a=(1.-smoothstep(narrow-e.x,narrow+e.x,abs(c.x-mid)))*q.y; cover*=.7; }
            else if(!(kin>1.5&&kin<2.5)&&!big){ float over=max(0.,c.y-(hi.y-half_*.8)); a*=1.-smoothstep(.0,.1,length(vec2(c.x-mid,over))-half_); }
            gWin=mix(a,cover,far);
            float h=hash21(id+gSeed*7.31);
            float share=style>2.5?.85:.4;
            gLit=mix(step(h,share),share,far);
            gWarm=mix(vec3(1.,.55,.2),vec3(1.,.78,.45),hash21(id.yx+gSeed));
            // A sill and a frame, close up.
            vec2 f=smoothstep(lo-.07-e,lo-.07+e,c)*(1.-smoothstep(hi+.07-e,hi+.07+e,c));
            gRim=(f.x*f.y-a)*(1.-far); gPane=(c-lo)/(hi-lo);
            diffuseColor.rgb*=1.+.16*gRim;
            // Close up: the bars of the frame, and in some a curtain drawn half across, in the house's own cloth.
            vec2 pe=max(fwidth(gPane),vec2(.002));
            float bars=max(1.-smoothstep(.03,.03+pe.x*1.5,abs(gPane.x-.5)),1.-smoothstep(.025,.025+pe.y*1.5,abs(gPane.y-.56)))*a*(1.-far);
            float hc=hash21(id*1.7+gSeed*3.1);
            float drawn=hc<.45?(1.-smoothstep(.16+hc*.4,.18+hc*.4+pe.x,min(gPane.x,1.-gPane.x)*2.)):0.;
            gBars=bars; gCurt=drawn*a*(1.-far);
            gCloth=mix(vec3(.62,.2,.16),vec3(.2,.38,.3),hash21(id+gSeed*.37));
            // Shutters, open beside some of the windows of timber and of stone, in a colour of the house's own.
            float hs=hash21(vec2(id.y,gSeed*.71));
            if(near_sh(kin) && hs<.55){
              float sw=(hi.x-lo.x)*.42; float inY=step(lo.y,c.y)*step(c.y,hi.y);
              float side=(step(lo.x-sw-.02,c.x)*step(c.x,lo.x-.02)+step(hi.x+.02,c.x)*step(c.x,hi.x+sw+.02))*inY*(1.-far);
              float slat=.85+.15*step(.5,fract(c.y*22.));
              gShut=side; gShutCol=mix(vec3(.25,.33,.42),vec3(.5,.22,.16),step(.5,hash21(vec2(gSeed,3.))))*slat;
            }
            // Some are lit by day too: a fire or a lamp inside.
            gDay=step(.72,hash21(id*2.3+gSeed*.9));
          }
          // And every people its own wall: timber and plaster, great blocks, scales with rivets, ribs of ice, bare columns.
          float near_=1.-far;
          vec2 u=vWin.xy*vec2(1.35,1.75); float seam_=0., tone_=1.;
          if(kin>.5&&kin<5.5){
            if(kin<1.5){
              // Posts at the cell's edges, a beam at each floor, a brace now and then.
              vec2 t_=vec2(min(c.x,1.-c.x)*1.35,min(c.y,1.-c.y)*1.75);
              float wood=1.-smoothstep(.06,.09,min(t_.x,t_.y));
              float br=hash21(id+gSeed*1.3); float slant=br<.28?abs(c.x-c.y):br<.5?abs(1.-c.x-c.y):1.;
              wood=max(wood,(1.-smoothstep(.045,.07,slant*.95))*(1.-gWin));
              tone_=mix(1.06+.08*hash21(id*3.+gSeed),.34,wood); seam_=0.;
            }
            else if(kin<2.5){ float row=floor(u.y/.875); vec2 b=vec2(u.x/1.35+hash21(vec2(row,gSeed)),u.y/.875); vec2 g_=abs(fract(b)-.5); seam_=max(smoothstep(.45,.5,g_.x),smoothstep(.43,.5,g_.y)); tone_=.8+.36*hash21(floor(b)+gSeed); }
            else if(kin<3.5){ float row=floor(u.y/.29); vec2 b=vec2(u.x/.45+mod(row,2.)*.5,u.y/.29); vec2 v_=fract(b)-vec2(.5,1.); float r_=length(v_*vec2(.9,1.)); seam_=smoothstep(.8,.98,r_)*.8; tone_=.82+.34*hash21(floor(b)+gSeed); }
            else if(kin<4.5){ float n_=u.x/.45; seam_=.55*smoothstep(.4,.5,abs(fract(n_)-.5)); float v_=abs(sin(u.y*1.1+3.*noise2(u*.8+gSeed)+u.x*.7)); tone_=1.+.16*(1.-smoothstep(.0,.07,v_)); }
            else { float n_=u.x/.9; seam_=smoothstep(.36,.5,abs(fract(n_)-.5)); tone_=.72+.5*hash21(vec2(floor(n_),gSeed))+.1*sin(u.y*1.9+floor(n_)*3.); }
            gSeam=seam_*near_; gTone=mix(1.,tone_,near_);
            diffuseColor.rgb*=mix(1.,tone_,.35+.65*near_)*(1.-.5*seam_*near_*(1.-gWin));
          }
          float worn=fbm(vAt.xz*.6+vAt.y*.35)*.16+fbm(vec2(vAt.x+vAt.z,vAt.y*.4)*2.2)*.12;
          diffuseColor.rgb*=.9+worn;
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.1,.155,.26),vec3(.02,.02,.03),uNight),gWin*.92);
          diffuseColor.rgb=mix(diffuseColor.rgb,gCloth*mix(1.,.5,uNight),gCurt*.9);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.11,.08),gBars);
          diffuseColor.rgb=mix(diffuseColor.rgb,gShutCol,gShut);
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.42,gWin);",
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gWarm*gWin*gLit*(1.-gBars)*(1.-gCurt*.6)*(uNight*1.15+.05+.32*gDay);",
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
        "#include <color_fragment>\ndiffuseColor.rgb*=mix(1.05,1.9,uNight);",
      );
  };
  // Crystal: dark in the middle, bright where one looks along its faces, with a light of its own.
  const ice = std({ metalness: 0.05, roughness: 0.16, side: THREE.DoubleSide });
  ice.onBeforeCompile = (s) => {
    s.uniforms.uNight = w.night;
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uNight;")
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        { float rim=1.-abs(dot(normalize(vViewPosition),normal));
          totalEmissiveRadiance+=vColor.rgb*(.1+.75*rim*rim)*(.55+1.1*uNight); }`,
      );
  };
  ice.customProgramCacheKey = () => "ice";
  // Water runs: down what is steep, and in rings and glints where it lies.
  const water = std({
    ...{ metalness: 0.1, roughness: 0.08 },
    ...{ emissive: new THREE.Color("#0f5f66"), emissiveIntensity: 0.35, side: THREE.DoubleSide },
  });
  water.onBeforeCompile = (s) => {
    s.uniforms.uTime = w.time;
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uTime;${HASH}`)
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        { float steep=1.-smoothstep(.25,.8,abs(normalize(vUpward).y));
          float run=noise2(vec2((vWorld.x+vWorld.z)*3.1,vWorld.y*.7+uTime*3.4))*.6+noise2(vec2((vWorld.x-vWorld.z)*7.3,vWorld.y*1.6+uTime*5.2))*.4;
          float rip=noise2(vWorld.xz*2.3+vec2(uTime*.5,-uTime*.35))*.5+noise2(vWorld.xz*5.1-vec2(uTime*.7,uTime*.4))*.5;
          float foam=mix(smoothstep(.62,.86,rip)*.35,smoothstep(.38,.72,run)*.85,steep);
          diffuseColor.rgb=mix(diffuseColor.rgb*(.82+.3*rip),vec3(.86,.97,.98),foam); }`,
      );
  };
  water.customProgramCacheKey = () => "water";
  const all: Stuffs = {
    stone: windows(
      std({ metalness: 0.04, roughness: 0.8, side: THREE.DoubleSide }),
      w,
    ),
    metal: std({ metalness: 0.5, roughness: 0.52, side: THREE.DoubleSide }),
    gold: std({
      ...{ metalness: 0.88, roughness: 0.3 },
      ...{ emissive: new THREE.Color("#3a2412"), emissiveIntensity: 0.4 },
    }),
    plain: std({ metalness: 0, roughness: 0.88, side: THREE.DoubleSide }),
    glow,
    ice,
    glass: std({
      ...{ metalness: 0.2, roughness: 0.06, transparent: true, opacity: 0.36 },
      ...{ side: THREE.DoubleSide, depthWrite: false },
    }),
    water,
  };
  for (const [name, m] of Object.entries(all))
    if (m !== glow)
      wintry(m, w, name, name === "ice" || name === "water" ? 0 : 0.16);
  return all;
}
export { HASH };

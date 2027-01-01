/** What the city is made of: silver stone with windows, gold, roofs, lights and water. */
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
  /** how deep the snow lies, 0 to 1 */
  snow: { value: number };
}
export const weather = (): Weather => ({
  time: { value: 0 },
  night: { value: 0 },
  sun: { value: new THREE.Vector3(0.5, 0.6, 0.6) },
  lit: { value: new THREE.Color("#ffffff") },
  dim: { value: new THREE.Color("#9fb0cc") },
  haze: { value: new THREE.Color("#c9d8ee") },
  snow: { value: 0 },
});

const HASH = /* glsl */ `
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise2(p); p=p*2.03+17.; a*=.5; } return s; }`;

/** Snow settles on whatever looks up. */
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
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.97),lies*uSnow*.94);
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
        "#include <common>\nattribute vec4 win; varying vec4 vWin; flat varying float vSeed; varying vec3 vAt;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvWin=win; vSeed=win.w; vAt=(modelMatrix*vec4(position,1.)).xyz;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec4 vWin; flat varying float vSeed; varying vec3 vAt; uniform float uNight; float gWin=0.,gLit=0.; vec3 gWarm=vec3(1.);${HASH}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        {
          float style=floor(vWin.z+.5);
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
            // The seed comes flat: interpolated it differs a hair from pixel to pixel, and each would roll its own dice.
            float h=hash21(id+vSeed*7.31);
            float share=style>2.5?.85:.42;
            gLit=mix(step(h,share),share,far);
            gWarm=mix(vec3(1.,.55,.2),vec3(1.,.78,.45),hash21(id.yx+vSeed));
            // A sill and a frame, close up.
            vec2 f=smoothstep(lo-.07-e,lo-.07+e,c)*(1.-smoothstep(hi+.07-e,hi+.07+e,c));
            diffuseColor.rgb*=1.+.16*(f.x*f.y-a)*(1.-far);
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
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gWarm*gWin*gLit*uNight*1.25;",
      );
  };
  return m;
}
/** Runs downhill or lies still; `uv.x` goes across and `uv.y` along. */
export function water(
  w: Weather,
  col: string,
  deep: string,
  fall = 0,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: w.time,
      uNight: w.night,
      uFall: { value: fall },
      uLit: w.lit,
      uA: { value: new THREE.Color(col) },
      uB: { value: new THREE.Color(deep) },
    },
    transparent: true,
    depthWrite: fall < 0.5,
    side: THREE.DoubleSide,
    vertexShader:
      "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `uniform float uTime,uNight,uFall; uniform vec3 uA,uB,uLit; varying vec2 vUv;${HASH}
      void main(){
        float v=vUv.y*(uFall>.5?.55:1.)-uTime*(uFall>.5?2.4:.9);
        float n=fbm(vec2(vUv.x*(uFall>.5?7.:3.),v)); float m=fbm(vec2(vUv.x*(uFall>.5?16.:5.)+9.,v*1.7));
        float foam=smoothstep(.52,.8,n*.6+m*.55);
        vec3 c=mix(uB,uA,n)*mix(1.,.34,uNight)+foam*uLit*mix(.75,.4,uNight);
        float a=.95;
        if(uFall>.5){ float side=smoothstep(0.,.16,vUv.x)*smoothstep(1.,.84,vUv.x);
          a=side*(.45+.55*foam)*smoothstep(uFall,uFall*.35,vUv.y); c=mix(c,uLit*mix(.95,.45,uNight),.55); }
        gl_FragColor=vec4(c,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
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
  return {
    stone: snowy(
      windows(
        std({ metalness: 0.34, roughness: 0.4, side: THREE.DoubleSide }),
        w,
      ),
      w,
      "stone",
    ),
    metal: snowy(
      std({ metalness: 0.55, roughness: 0.5, side: THREE.DoubleSide }),
      w,
      "bare",
    ),
    gold: std({
      color: "#ffe6bd",
      metalness: 0.94,
      roughness: 0.24,
      emissive: new THREE.Color("#7a4600"),
      emissiveIntensity: 0.6,
    }),
    plain: snowy(
      std({ metalness: 0, roughness: 0.82, side: THREE.DoubleSide }),
      w,
      "bare",
    ),
    glow,
    glass: std({
      metalness: 0.2,
      roughness: 0.06,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    water: std({
      metalness: 0.1,
      roughness: 0.08,
      emissive: new THREE.Color("#0b4a58"),
      emissiveIntensity: 0.5,
    }),
  };
}
export { HASH };

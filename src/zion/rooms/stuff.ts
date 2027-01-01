/**
 * What rooms are drawn with. Light comes only from what is there (section 15): the sky and the sun through the windows
 * (a sun patch falls where the sun's ray passes through a pane), the phoenix in the hearth, jars of storm yolk. No light
 * of the canyon reaches into the rock, so a room isn't lit through its walls.
 *
 * The same material cuts the room open towards the eye: a wall that faces the eye sinks to a kerb as `uOpen` goes from
 * 0 to 1; anything over `uLid` is gone (one floor shown); the outside skin of a built home goes altogether.
 */
import * as THREE from "three";

export const MOST_WINDOWS = 16;
export const MOST_FIRES = 10;
export interface RoomUniforms {
  [k: string]: THREE.IUniform;
  uOpen: { value: number };
  uLid: { value: number };
  uEye: { value: THREE.Vector2 };
  uDay: { value: THREE.Color };
  uSun: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uWin: { value: THREE.Vector4[] };
  uWinO: { value: THREE.Vector4[] };
  /** the floor and ceiling of each window's room: its light stays in that room */
  uWinF: { value: THREE.Vector2[] };
  uNW: { value: number };
  uFire: { value: THREE.Vector4[] };
  uFireC: { value: THREE.Color[] };
  uNF: { value: number };
  uTime: { value: number };
  uNight: { value: number };
  /** 1 under the open sky or a tent's cloth (a great tent, the arena): daylight falls on everything */
  uOutdoor: { value: number };
  /** the bore cut towards the eye (cut.ts shares these): rock behind a home shows only through it */
  uCutAt: { value: THREE.Vector3 };
  uCutEye: { value: THREE.Vector3 };
  uCutR: { value: number };
}
export const roomUniforms = (): RoomUniforms => ({
  uOpen: { value: 0 },
  uLid: { value: 1e6 },
  uEye: { value: new THREE.Vector2(0, 1) },
  uDay: { value: new THREE.Color("#ffffff") },
  uSun: { value: new THREE.Color("#ffeecc") },
  uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
  uWin: { value: Array.from({ length: MOST_WINDOWS }, () => new THREE.Vector4()) },
  uWinO: { value: Array.from({ length: MOST_WINDOWS }, () => new THREE.Vector4()) },
  uWinF: { value: Array.from({ length: MOST_WINDOWS }, () => new THREE.Vector2()) },
  uNW: { value: 0 },
  uFire: { value: Array.from({ length: MOST_FIRES }, () => new THREE.Vector4()) },
  uFireC: { value: Array.from({ length: MOST_FIRES }, () => new THREE.Color()) },
  uNF: { value: 0 },
  uTime: { value: 0 },
  uNight: { value: 0 },
  uOutdoor: { value: 0 },
  uCutAt: { value: new THREE.Vector3() },
  uCutEye: { value: new THREE.Vector3(0, 0, 1) },
  uCutR: { value: 5 },
});

const VERT = /* glsl */ `
attribute vec4 away; attribute float base;
varying vec3 vAt; varying vec3 vN; varying vec3 vCol; varying vec4 vAway; varying float vBase;
#include <common>
void main(){
  vec4 p=vec4(position,1.);
  vec3 n=normal;
  vCol=vec3(1.);
  #ifdef USE_COLOR
    vCol=color;
  #endif
  #ifdef USE_INSTANCING
    p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vCol*=instanceColor;
  #endif
  vec4 w=modelMatrix*p;
  vAt=w.xyz;
  vN=normalize(mat3(modelMatrix)*n);
  vec3 o=mat3(modelMatrix)*vec3(away.x,0.,away.y);
  vAway=vec4(o.xz,away.z,away.w);
  vBase=base;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FRAG = /* glsl */ `
#define MW ${MOST_WINDOWS}
#define MF ${MOST_FIRES}
uniform float uOpen,uLid,uTime,uNight,uGlow,uCutR,uOutdoor; uniform vec2 uEye; uniform vec3 uDay,uSun,uSunDir,uCutAt,uCutEye;
uniform vec4 uWin[MW]; uniform vec4 uWinO[MW]; uniform vec2 uWinF[MW]; uniform int uNW;
uniform vec4 uFire[MF]; uniform vec3 uFireC[MF]; uniform int uNF;
varying vec3 vAt; varying vec3 vN; varying vec3 vCol; varying vec4 vAway; varying float vBase;
#include <common>
float hash3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){
  if(vAt.y>uLid) discard;
  float kind=vAway.z;
  if(kind>3.5){
    // The rock behind an opened home: only while it is open, and only where the bore lets one see it.
    vec3 d_=vAt-uCutAt; float al_=dot(d_,uCutEye);
    if(uOpen<.05 || length(d_-al_*uCutEye)>uCutR*uOpen*1.02 || al_>0.) discard;
  }
  else if(kind>.5 && uOpen>0.){
    vec2 o=vAway.xy; float l=length(o); if(l>1e-4) o/=l;
    float facing=dot(o,uEye);
    if(kind>2.5){ if(uOpen>.35 && facing>-.25) discard; }
    else if(facing>.12){
      float k=smoothstep(.12,.4,facing)*uOpen;
      float cut=vBase+mix(vAway.w+2.,.16,k);
      if(vAt.y>cut) discard;
    }
  }
  vec3 alb=vCol;
  if(uGlow>.5){ gl_FragColor=vec4(alb*mix(1.6,3.2,uNight),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return; }
  // Grain: rock, bone and cloth are never one flat colour.
  alb*=.88+.24*vnoise(vAt*6.)+.06*vnoise(vAt*23.);
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  // What is always there: light bounced round the room off warm rock and floor, more by day.
  vec3 c=alb*(uDay*.16+vec3(.06,.042,.03)+vec3(.035,.02,.012)*uNight);
  // The outside of a built home is in the open: sun and sky on it as on everything out there.
  if((kind>2.5 && kind<3.5) || uOutdoor>.5){
    c+=alb*(uDay*(.55+.45*max(N.y,0.))+uSun*2.4*max(dot(N,uSunDir),0.));
  }
  // Opened for a visitor, the inside is the brightest thing on the screen (review 9): the household's lamps all lit,
  // more by day so it still outshines the sunlit city round it.
  if(kind<2.5) c+=alb*uOpen*(.34+.5*(1.-uNight))*vec3(1.,.97,.92);
  // The rock behind an opened home glows a little with the room's own light, so the cut reads as rock.
  if(kind>3.5) c+=alb*(.22+uDay*.15);
  for(int i=0;i<MW;i++){
    if(i>=uNW) break;
    vec3 wp=uWin[i].xyz; vec3 out_=uWinO[i].xyz; float w=uWin[i].w, h=uWinO[i].w;
    vec3 v=vAt-wp; float into=dot(v,-out_);
    if(into<=.02 || vAt.y<uWinF[i].x-.05 || vAt.y>uWinF[i].y+.05) continue;
    float d=length(v); vec3 L=-v/d;
    // the sky through the pane: brighter near it and straight in front of it
    float sky=w*h*max(dot(N,L),0.)*(.35+.65*into/d)/(1.+.45*d*d);
    c+=alb*uDay*sky*2.2;
    // the sun through the pane: where the ray to the sun passes through the window
    float sd=dot(uSunDir,out_);
    if(sd>.03){
      float t=into/sd; vec3 q=vAt+uSunDir*t-wp;
      vec3 rt=normalize(cross(vec3(0.,1.,0.),out_));
      float a=abs(dot(q,rt))/(w*.5), b=abs(q.y)/(h*.5);
      float inside=(1.-smoothstep(.85,1.05,a))*(1.-smoothstep(.85,1.05,b));
      c+=alb*uSun*inside*max(dot(N,uSunDir),0.)*1.4;
    }
  }
  for(int i=0;i<MF;i++){
    if(i>=uNF) break;
    vec3 v=uFire[i].xyz-vAt; float d=length(v);
    float fl=.88+.12*sin(uTime*9.+float(i)*2.1)*sin(uTime*5.3+float(i));
    c+=alb*uFireC[i]*uFire[i].w*fl*(.3+.7*max(dot(N,v/d),0.))/(1.+d*d*0.9);
  }
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** 0 lit by what is there, 1 shines by itself (embers, yolk), 2 a pane: lit through from the far side. */
export function roomStuff(u: RoomUniforms, glow = 0) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...u, uGlow: { value: glow } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  return m;
}
/** Fog that has come into a cellar by night: a pale volume to the height of the tide. */
export const fogInside = () => new THREE.MeshBasicMaterial({ color: "#cfc8e6", transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });

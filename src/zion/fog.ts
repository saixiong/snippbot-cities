/**
 * The fog, as a volume: from the depth of the finished picture the ray of each point is followed through it, in half the
 * pixels. Its top is a field that rolls, piles up against rock, and stands higher in some basins than in others, so that
 * it pours over the sills between them. It is lit by the sun from outside and by the city from within.
 */
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import type { Light } from "./air";
import { SPAN, type Shared } from "./look";

export interface Spark {
  at: THREE.Vector3;
  colour: THREE.Color;
  /** how far it reaches in the fog */
  r: number;
  /** how much of the fog's own light it takes the place of where it is strongest (0: it only adds light) */
  tint?: number;
}
export const SPARKS = 8;
const VERT = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }";
export class Fog {
  private half: THREE.WebGLRenderTarget;
  private march: FullScreenQuad;
  private lay: FullScreenQuad;
  private u;
  private v;
  constructor(s: Shared, pile: THREE.Texture, small: boolean) {
    this.half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.u = {
      ...{ tDepth: { value: null as THREE.Texture | null }, uBack: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() } },
      ...{ uTide: s.tide, uTime: s.time, uNoise: s.noise, uPile: { value: pile }, uGlows: s.glows, uNight: s.night, uSunTo: s.sunAt },
      ...{ uLit: { value: new THREE.Color() }, uDim: { value: new THREE.Color() }, uSun: { value: new THREE.Color() } },
      ...{ uShade: { value: null as THREE.Texture | null }, uShadeTo: { value: new THREE.Matrix4() }, uShaded: { value: 0 } },
      uSparkAt: { value: Array.from({ length: SPARKS }, () => new THREE.Vector4(0, -999, 0, 1)) },
      uSparkIs: { value: Array.from({ length: SPARKS }, () => new THREE.Vector4(0, 0, 0, 0)) },
    };
    this.march = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: VERT,
        depthTest: false,
        depthWrite: false,
        fragmentShader: /* glsl */ `
        precision highp float; precision highp sampler2D;
        #define STEPS ${small ? 16 : 30}
        varying vec2 vUv; uniform sampler2D tDepth,uNoise,uPile,uGlows; uniform mat4 uBack; uniform vec3 uEye,uLit,uDim,uSun,uSunTo;
        uniform highp sampler2DShadow uShade; uniform mat4 uShadeTo; uniform float uShaded;
        uniform float uTide,uTime,uNight; uniform vec4 uSparkAt[${SPARKS}]; uniform vec4 uSparkIs[${SPARKS}];
        vec2 top_(vec2 p){ return p/vec2(${SPAN[0].toFixed(1)},${SPAN[1].toFixed(1)})+.5; }
        // How high the fog stands at a point; .y is how near rock is.
        vec2 crest(vec2 p,float far_){
          float t=uTime;
          vec4 a=texture2D(uNoise,p*.00105+vec2(t*.0011,t*.0004)), b=texture2D(uNoise,p*.0038-vec2(t*.0021,-t*.0013)+a.xy*.09);
          vec4 pile=texture2D(uPile,top_(p));
          // Rolls: swells with sharp valleys between them, as cloud has.
          float swell=1.-abs(a.r*2.-1.)*1.6, puff=1.-abs(b.g*2.-1.)*1.5;
          float h=(swell-.35)*20.+(puff-.35)*17.*far_;
          // The map of basins covers the city only: past its edge it fades out, or its last row would stand as a wall.
          vec2 e_=abs(top_(p)-.5); float inside_=1.-smoothstep(.36,.5,max(e_.x,e_.y));
          h+=(pile.r*(5.+9.*(b.b-.3))+(pile.g-.5)*60.)*inside_;
          return vec2(uTide-4.+h,pile.r);
        }
        void main(){
          float d=texture2D(tDepth,vUv).r;
          vec4 q=uBack*vec4(vUv*2.-1.,d*2.-1.,1.); vec3 end_=q.xyz/q.w;
          vec3 ray=end_-uEye; float most=length(ray); ray/=most; if(d>=1.) most=9000.;
          float roof=uTide+62., t0=0.;
          if(uEye.y>roof){ if(ray.y>-.0004){ gl_FragColor=vec4(0.,0.,0.,1.); return; } t0=(roof-uEye.y)/ray.y; }
          if(t0>=most){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
          float floor_=ray.y<-.0004?(uTide-46.-uEye.y)/ray.y:9000.;
          float end=min(most,floor_), way=end-t0;
          // Steps get longer the farther off they are.
          float step_=clamp(way/float(STEPS),1.2,max(5.,t0*.0075));
          float jig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          // Far off the steps are long, and a full jitter there shows as grain (lead's review, 27 Dec): less of it.
          jig=mix(.5,jig,.3+.7*(1.-smoothstep(700.,2200.,t0)));
          float t=t0+step_*jig, T=1.; vec3 S=vec3(0.);
          for(int i=0;i<STEPS;i++){
            if(t>end||T<.02) break;
            vec3 p=uEye+ray*t; float fine=1.-smoothstep(900.,2600.,t);
            vec2 c=crest(p.xz,fine);
            float n=texture2D(uNoise,p.xz*.013+vec2(p.y*.019-uTime*.004,uTime*.006)).b-.5; n+=(texture2D(uNoise,p.zx*.034+vec2(p.y*.03,-uTime*.009)).r-.5)*.45;
            float in_=c.x-p.y+n*30.*fine;
            float thick=smoothstep(-5.,16.,in_)*.075+.0048*exp(min(in_,0.)/15.);
            if(thick>.0002){
              float ahead=crest(p.xz+uSunTo.xz*16.,fine).x;
              float face_=clamp(.3+(c.x-ahead)*.1+uSunTo.y*.18+n*.5,0.,1.);
              if(uShaded>.5){ vec3 q=(uShadeTo*vec4(p,1.)).xyz; if(all(greaterThan(q,vec3(0.)))&&all(lessThan(q,vec3(1.)))) face_*=.3+.7*texture(uShade,vec3(q.xy,q.z-.002)); }
              float deep=exp(-max(in_,0.)*.055);
              vec3 L=mix(uDim,uLit,face_*(.22+.78*deep));
              L+=uSun*pow(max(dot(ray,uSunTo),0.),7.)*.35*deep;
              vec4 g=texture2D(uGlows,top_(p.xz));
              float gy=max(g.a*420.-p.y,0.);
              L+=g.rgb*uNight*1.7*exp(-gy/85.)*(.4+.6*deep);
              // a spark adds its light, or with a tint takes the place of the fog's own (the Burning: gold to ember, not white)
              for(int k=0;k<${SPARKS};k++){ vec4 a=uSparkAt[k]; vec3 o=p-a.xyz; vec4 c=uSparkIs[k]; float w=exp(-dot(o,o)/(a.w*a.w)); L=mix(L,c.rgb*1.6,w*c.a)+c.rgb*w*(1.-c.a); }
              float a=1.-exp(-thick*step_);
              S+=T*a*L; T*=1.-a;
            }
            t+=step_; step_*=1.035;
          }
          // Whatever went down through it all sees only more of it.
          if(ray.y<-.0004&&(floor_<most||t<end)&&floor_<most+60.){ S+=T*mix(uDim,uLit,.12); T=0.; }
          gl_FragColor=vec4(S,T);
        }`,
      }),
    );
    this.v = {
      ...{ tScene: { value: null as THREE.Texture | null }, tFog: { value: this.half.texture }, tDepth: this.u.tDepth },
      ...{ uBack: this.u.uBack, uEye: this.u.uEye, uPx: { value: new THREE.Vector2() }, uHaze: { value: new THREE.Color() }, uThick: { value: 1 } },
      ...{ uSunTo: s.sunAt, uSun: this.u.uSun },
    };
    this.lay = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: this.v,
        vertexShader: VERT,
        depthTest: false,
        depthWrite: false,
        fragmentShader: /* glsl */ `
        precision highp float; precision highp sampler2D;
        varying vec2 vUv; uniform sampler2D tScene,tFog,tDepth; uniform mat4 uBack; uniform vec3 uEye,uHaze,uSunTo,uSun; uniform vec2 uPx; uniform float uThick;
        float away(vec2 u,float d){ vec4 q=uBack*vec4(u*2.-1.,d*2.-1.,1.); return length(q.xyz/q.w-uEye); }
        void main(){
          vec4 c=texture2D(tScene,vUv); float d=texture2D(tDepth,vUv).r, me=away(vUv,d);
          // Four neighbours in the half picture, those as far off as this point counting most.
          vec2 h=vUv/uPx-.5, f=fract(h), o=(floor(h)+.5)*uPx; vec4 fog=vec4(0.); float sum=0.;
          for(int i=0;i<4;i++){
            vec2 k=vec2(float(i&1),float(i>>1)), u=o+k*uPx;
            float w=mix(1.-f.x,f.x,k.x)*mix(1.-f.y,f.y,k.y)+.02;
            float off=abs(away(u,texture2D(tDepth,u).r)-me)/me; w*=1./(.0004+off*off);
            fog+=texture2D(tFog,u)*w; sum+=w;
          }
          fog/=sum;
          // Far off, where the steps were long, smooth what is left of the jitter over a wider ring of the half picture.
          float wide=smoothstep(900.,2400.,me);
          if(wide>0.){
            vec4 r=vec4(0.); float rs=0.;
            for(int i=0;i<8;i++){
              float q=float(i)*.785398; vec2 u=vUv+vec2(cos(q),sin(q))*uPx*2.2;
              float w=1./(.0004+pow(abs(away(u,texture2D(tDepth,u).r)-me)/me,2.));
              r+=texture2D(tFog,u)*w; rs+=w;
            }
            fog=mix(fog,(r/rs+fog)*.5,wide);
          }
          if(d<1.){
            vec3 ray=normalize((uBack*vec4(vUv*2.-1.,1.,1.)).xyz/(uBack*vec4(vUv*2.-1.,1.,1.)).w-uEye);
            float a=1.-exp(-max(me-420.,0.)*.00026*uThick);
            vec3 hz=uHaze+uSun*pow(max(dot(ray,uSunTo),0.),6.)*.12;
            c.rgb=mix(c.rgb,hz,a*.8);
          }
          gl_FragColor=vec4(c.rgb*fog.a+fog.rgb,1.);
        }`,
      }),
    );
  }
  size(w: number, h: number) {
    const [a, b] = [Math.max(2, w >> 1), Math.max(2, h >> 1)];
    this.half.setSize(a, b);
    this.v.uPx.value.set(1 / a, 1 / b);
  }
  light(l: Light) {
    this.u.uLit.value.copy(l.fogLit);
    this.u.uDim.value.copy(l.fogDim);
    this.u.uSun.value.copy(l.sun).multiplyScalar(l.power * 0.25);
    this.v.uHaze.value.copy(l.haze);
  }
  sparks(list: readonly Spark[]) {
    for (let i = 0; i < SPARKS; i++) {
      const k = list[i];
      if (k) {
        this.u.uSparkAt.value[i].set(k.at.x, k.at.y, k.at.z, k.r);
        this.u.uSparkIs.value[i].set(k.colour.r, k.colour.g, k.colour.b, k.tint ?? 0);
      } else this.u.uSparkIs.value[i].set(0, 0, 0, 0);
    }
  }
  /** The shadows of the towers lie on the fog, too. */
  shade(sun: THREE.DirectionalLight) {
    const t = sun.shadow.map?.depthTexture ?? null;
    this.u.uShade.value = t;
    this.u.uShaded.value = t ? 1 : 0;
    this.u.uShadeTo.value.copy(sun.shadow.matrix);
  }
  /** From a finished picture with its depth to one with fog in it. */
  draw(r: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null, camera: THREE.PerspectiveCamera) {
    this.u.tDepth.value = from.depthTexture;
    this.v.tScene.value = from.texture;
    this.u.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    this.u.uBack.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    r.setRenderTarget(this.half);
    this.march.render(r);
    r.setRenderTarget(to);
    this.lay.render(r);
  }
  destroy() {
    this.half.dispose();
    for (const q of [this.march, this.lay]) {
      (q.material as THREE.Material).dispose();
      q.dispose();
    }
  }
}

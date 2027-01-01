/**
 * The force field: one clear dome of glass round the whole city. Glass is seen by the light on it, so what is drawn is
 * that light and nothing else: no edge, no net, no haze over the city. The sun, the moon or lightning lies on it as
 * one long glint down a whole side, from the crown to the foot, as on any tall curved pane. It goes round the dome as
 * one goes round the city. The glass is made of great shards that lean a hair apart: inside the glint one is a little
 * brighter than the next, and which one changes as one moves. They have no outline and are only there where the light is.
 *
 * All of it is worked out per pixel on the card, and what catches no light is dropped before its shards are looked for.
 */
import * as THREE from "three";

/** How wide the light lies on the glass, in radians round the dome: its bright heart, the light round it, the sheen. */
export const WIDE = { heart: 0.05, light: 0.15, sheen: 0.32 } as const;
/** The brightest any of it gets, and it comes near that softly: the city has to be read through it. */
export const BRIGHT = 0.22;
/** And where lightning strikes, for a moment. */
export const BOLT = 0.42;
/** How many shards from the middle of the dome to its side. */
const MANY = 7;

const vertexShader = /* glsl */ `
uniform vec3 uAt,uR; centroid varying vec3 vDir,vW; varying float vThin,vBack; varying vec2 vMost;
void main(){
  vDir=position; vW=position*uR+uAt; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
  // How far round the dome the glint may lie and still be in the picture, which is narrow on a phone, or beside a panel:
  // the point of the dome's side that is seen at most of the way from the city's middle to the picture's edge. The dome
  // is wider one way than the other, so seen from a corner the two sides (vMost.x and .y) are not alike.
  float room=.82*(1.-min(abs(projectionMatrix[2][0]),.9))/projectionMatrix[0][0];
  vec3 to3=cameraPosition-uAt; float off=length(to3.xz);
  vec2 to=off>.01?to3.xz/off:vec2(0.,1.), r=uR.xz*to, wide=uR.zx*to;
  float deep=dot(r,to), side=dot(wide,to), skew=(uR.z-uR.x)*to.x*to.y;
  vec2 a=vec2(side+room*skew,side-room*skew), b=vec2(room*deep+skew,room*deep-skew);
  vec2 at=room*length(to3)/sqrt(a*a+b*b);
  // In such a picture the light is narrower too, and from nearer by narrower still and weaker, for it is in it there as
  // well: the city behind it is read as from far off.
  float slim=1.-smoothstep(.12,.2,room);
  vThin=clamp(.45+room*1.6,.6,1.)*mix(1.,clamp((length(to3)/deep-1.)/2.5,.3,1.),slim);
  vBack=mix(1.,mix(.4,1.,smoothstep(2.3,3.3,length(to3)/deep)),slim);
  // A shard's lean may take it further out by so much, which is a lot there.
  float lean=.035*vThin*slim;
  // Right before the glass it may leave such a picture: there it would lie before everything.
  float least=mix(.3,.04,smoothstep(1.5,1.9,length(to3)/deep));
  vMost=vec2(at.x<1.?max(least,asin(at.x)-atan(b.x,a.x)-lean):3.,at.y<1.?max(least,asin(at.y)-atan(b.y,a.y)-lean):3.); }`;
const fragmentShader = /* glsl */ `
uniform vec3 uAt,uR,uSun; uniform float uTime,uUp,uCharge,uNight,uGloom,uSide; uniform vec4 uHits[4];
// (from within the triangle: at the dome's rim a pixel's middle may lie past it, and there a lone point of light would show)
centroid varying vec3 vDir,vW; varying float vThin,vBack; varying vec2 vMost;
const float HEART=${WIDE.heart.toFixed(3)}, LIGHT=${WIDE.light.toFixed(3)}, SHEEN=${WIDE.sheen.toFixed(3)};
float bell(float a,float w){ return exp(-a*a/(w*w)); }
vec3 dice3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
// The shard a point of the dome belongs to: how it leans to the side, two numbers of its own, and how far in from its
// border the point is (0 on it). Towards the border a shard grows like its neighbour, and slowly, so no line shows
// between them, also where the dome turns away and a shard is only a few pixels high.
// (A phone looks for the nearest of eight, not of twenty-seven: there they lie more evenly. With SPREAD a fifth the
// two that count are always among the eight, so nothing jumps where one eight ends and the next begins.)
vec4 shard(vec3 p){
  #ifdef FEW
    vec3 at=floor(p-.5);
  #else
    vec3 at=floor(p);
  #endif
  vec3 in_=p-at, own=vec3(0.); float near_=9., next_=9.;
  for(int i=FROM;i<=1;i++) for(int j=FROM;j<=1;j++) for(int k=FROM;k<=1;k++){
    vec3 c=vec3(i,j,k); vec3 o=c+mix(vec3(.5),dice3(at+c),SPREAD)-in_; float far=dot(o,o);
    if(far<near_){ next_=near_; near_=far; own=at+c; } else next_=min(next_,far); }
  return vec4(dice3(own+71.3)-vec3(.5,0.,0.),smoothstep(0.,.7,sqrt(next_)-sqrt(near_))); }
// The one long glint. Each shard leans a little: that moves the light on it to the side, less than the light is wide, so
// it stays in one piece from top to bottom.
float lit(float a,float lean){ float b=a+lean*.05; return bell(b,HEART)*.42+bell(b,LIGHT)*.15; }
void main(){
  vec3 dir=normalize(vDir), n=normalize(dir/uR), l=normalize(uSun);
  vec3 to3=cameraPosition-uAt;
  float far=distance(vW,cameraPosition);
  vec3 d=(vW-cameraPosition)/max(far,.001);
  // While it opens or closes it has a brim, soft as breath: no ring shows.
  float low=1.12-2.3*uUp, open=smoothstep(low,low+.22,dir.y);
  if(open<=0.) discard;
  // Where round the dome the light is thrown at the eye: about half way between whoever looks and the light. Straight
  // up and down it is let go of, so it runs from the crown to the foot. On the dome's own axis there is no such side:
  // near it, inside, the glint is gone.
  float off=length(to3.xz), out_=length(to3/uR), axis=smoothstep(12.,60.,off);
  vec2 to=off>.01?to3.xz/off:vec2(0.,1.), li=length(l.xz)>.001?normalize(l.xz):vec2(0.,1.);
  float between=acos(clamp(dot(to,li),-1.,1.));
  // It never lies flat before the city, and never so far round that it is out of the picture. It is on one side only
  // (side, below): the other's is there no longer than it takes to go out.
  float one=uSide;
  vec2 lies=min(vec2(mix(.46,.8,between/3.1416)),vMost);
  float round_=atan(to.x*dir.z-to.y*dir.x+1e-6,to.x*dir.x+to.y*dir.z);
  // Towards the crown all of the dome's sides run together. The light doesn't: it stays about as wide, and goes out there.
  float thin=vThin/max(.45,length(dir.xz)), a=(round_-lies.x)/thin, z=(-round_-lies.y)/thin;
  // Lightning on the field lights it up round where it struck, for a moment.
  float hit=0.;
  for(int i=0;i<4;i++){ float t=uTime-uHits[i].w; if(t>=0.&&t<2.5) hit+=exp(-t*2.6)*bell(distance(vW-uAt,uHits[i].xyz),62.); }
  float wide=(one*bell(a,SHEEN)+(1.-one)*bell(z,SHEEN))*axis;
  if(wide<CUT&&hit<.01) discard;
  vec4 s=shard(dir*float(${MANY})*vec3(1.,.62,1.)+3.7);
  // How much light a shard has just now: another one as one goes round, or up.
  float glow=.5+.5*sin(s.y*6.2832+atan(to.y,to.x)*(5.+floor(s.z*3.))+d.y*3.);
  float lean=s.x*s.w; glow=mix(.5,glow,s.w);
  float glint=(one*lit(a,lean)+(1.-one)*lit(z,lean))*axis*(.84+.3*glow)+wide*(.019+.018*glow)*(1.-.45*uNight);
  float run=smoothstep(-1.,-.8,dir.y)*(1.-.25*smoothstep(.8,1.,dir.y));
  // The far side of the dome is seen through the near one, and mirrors less. At its rim the light goes out softly.
  float face=dot(d,n);
  glint*=(face<0.?1.:.35)*smoothstep(0.,.59,face*face)*smoothstep(.15,.9,length(dir.xz));
  // From over the city one looks through the dome at the streets: it clears.
  glint*=1.-.86*smoothstep(.45,.85,to3.y/max(length(to3),1.))*smoothstep(.95,1.2,out_);
  // By night the same light would lie on the dark city like milk: there it takes far less to be seen.
  float power=mix(1.,.22,uNight)*(1.-.45*uGloom);
  // From close by it lies before more of the city: it steps back.
  power*=vBack*mix(.2,1.,smoothstep(1.7,2.7,out_));
  float g=${BRIGHT.toFixed(2)}*(1.-exp(-glint*power*run/${BRIGHT.toFixed(2)}));
  g+=(${BOLT.toFixed(2)}-g)*(1.-exp(-hit*(.14+.34*glow)/${BOLT.toFixed(2)}));
  // It ends in nothing, not at an edge: by night the eye sees a five-hundredth of light stop.
  g*=smoothstep(.0015,.014,g);
  // Nothing of it right before one's eyes.
  g*=open*smoothstep(8.,40.,far);
  if(!(g>.0004)) discard;
  vec3 hue=mix(vec3(.84,.94,1.),vec3(1.,.96,.9),mix(.5,s.z,s.w));
  vec3 c=mix(vec3(1.,.72,.42),mix(hue,vec3(.8,.9,1.),uNight*.7),smoothstep(.1,.35,uCharge));
  gl_FragColor=vec4(c*g,1.);
}`;

export class Glass {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(
    at: THREE.Vector3,
    r: THREE.Vector3,
    light: { sun: { value: THREE.Vector3 }; night: { value: number } },
    hits: THREE.Vector4[],
    small = false,
  ) {
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, small ? 64 : 128, small ? 48 : 96),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        defines: small
          ? { FEW: "", FROM: 0, CUT: "0.02", SPREAD: "0.2" }
          : { FROM: -1, CUT: "0.012", SPREAD: "1." },
        blending: THREE.AdditiveBlending,
        uniforms: {
          uAt: { value: at },
          uR: { value: r },
          uSun: light.sun,
          uNight: light.night,
          uTime: { value: 0 },
          uUp: { value: 0 },
          uCharge: { value: 1 },
          uGloom: { value: 0 },
          uSide: { value: 1 },
          uHits: { value: hits },
        },
        vertexShader,
        fragmentShader,
      }),
    );
    this.mesh.renderOrder = 9;
    this.mesh.frustumCulled = false;
    let was = 0;
    this.mesh.onBeforeRender = (_r, _s, camera) => {
      const now = performance.now();
      this.side(camera.position, Math.min(0.1, (now - was) / 1000), this.calm);
      was = now;
      this.mesh.material.uniformsNeedUpdate = true;
    };
  }
  /** less motion asked for: the glint is where it belongs at once */
  calm = false;
  /** the side the glint is on, and how far it has come over to it: 1 the one, 0 the other */
  private to: 0 | 1 | null = null;
  /**
   * The light lies on one whole side of the dome, the one towards the sun or the moon. Right before it or right behind it
   * either would do: the glint stays where it is until the light is clearly on the other side, and then goes over at once
   * in about a second. `dt` 0, or `calm`: it is there.
   */
  side(eye: THREE.Vector3, dt: number, calm = false) {
    const u = this.mesh.material.uniforms;
    const [at, sun] = [u.uAt.value as THREE.Vector3, u.uSun.value as THREE.Vector3];
    const [x, z] = [eye.x - at.x, eye.z - at.z];
    const long = Math.hypot(x, z) * Math.hypot(sun.x, sun.z);
    const turn = long > 1e-6 ? (x * sun.z - z * sun.x) / long : 0;
    const first = this.to === null;
    if (first || Math.abs(turn) > TURNS) this.to = turn >= 0 ? 1 : 0;
    const now = u.uSide.value as number;
    u.uSide.value = first || calm || !dt ? this.to : Math.max(0, Math.min(1, now + (this.to ? dt : -dt) / OVER));
  }
}
/** The light is clearly on the other side: so much of a right angle. And how long the glint takes to come over, in seconds. */
const [TURNS, OVER] = [0.12, 0.9];

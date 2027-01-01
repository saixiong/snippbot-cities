/** The northern sky: a low winter sun, long blue hours, and at night curtains of light. And what falls and rises: snow, smoke, steam. */
import * as THREE from "three";
import { dice, smooth, type P3 } from "./base";
import { CHART, chartUniforms, HASH, type Weather } from "./stuff";

export interface Hour {
  top: THREE.Color;
  mid: THREE.Color;
  low: THREE.Color;
  sun: THREE.Color;
  power: number;
  fill: number;
  night: number;
}
type Row = [number, string, string, string, string, number, number, number];
//  hour, over us, half way, at the horizon, the light, how strong, from all round, how much of a night
const HOURS: readonly Row[] = [
  [0, "#050a1e", "#0d1c3c", "#1d3658", "#a8c4ff", 1.0, 0.42, 1],
  [6, "#0a1434", "#1e3160", "#48538a", "#aabcf4", 0.95, 0.42, 1],
  [7.6, "#2c4a86", "#a07ba4", "#ffb59a", "#ff9a68", 2.2, 0.55, 0.45],
  [9.4, "#2f69b2", "#7db3e2", "#e6dfdf", "#ffdcb4", 3.3, 0.62, 0],
  [12.5, "#2560ae", "#6fabe0", "#cfe2f0", "#fff0d8", 3.6, 0.66, 0],
  [15, "#2c5fa6", "#86acd8", "#f0dccb", "#ffdca6", 3.4, 0.6, 0],
  [16.8, "#2a3f80", "#a5789c", "#ff9f74", "#ff8f58", 2.7, 0.52, 0.4],
  [18.4, "#0d1840", "#3a3f7c", "#8a628e", "#b8b0f0", 1.1, 0.44, 0.94],
  [20, "#050a1e", "#0d1c3c", "#1d3658", "#a8c4ff", 1.0, 0.42, 1],
  [24, "#050a1e", "#0d1c3c", "#1d3658", "#a8c4ff", 1.0, 0.42, 1],
];
export function light(hour: number, gloom = 0): Hour {
  const t = ((hour % 24) + 24) % 24;
  const i = Math.max(0, HOURS.findIndex((h, n) => t >= h[0] && t < (HOURS[n + 1]?.[0] ?? 25)));
  const [a, b] = [HOURS[i], HOURS[i + 1] ?? HOURS[0]];
  const f = smooth(0, 1, (t - a[0]) / (b[0] - a[0] || 1));
  const grey = (c: THREE.Color, k: number) => {
    const v = c.r * 0.3 + c.g * 0.55 + c.b * 0.15;
    return c.lerp(new THREE.Color(v * 0.86, v * 0.95, v * 1.1), gloom * k).multiplyScalar(1 - gloom * 0.28);
  };
  const c = (n: 1 | 2 | 3 | 4) => grey(new THREE.Color(a[n]).lerp(new THREE.Color(b[n]), f), n === 4 ? 0.6 : 0.88);
  const n = (k: 5 | 6 | 7) => a[k] + (b[k] - a[k]) * f;
  return {
    ...{ top: c(1), mid: c(2), low: c(3), sun: c(4) },
    ...{ power: n(5) * (1 - gloom * 0.75), fill: n(6) * (1 + gloom * 0.3), night: Math.max(n(7), gloom * 0.5) },
  };
}
/** The sun from 7 to 17, the moon for the rest. Both come from the front and stay low, so every ledge throws a long shadow. */
export function sunAt(hour: number): THREE.Vector3 {
  const t = ((hour % 24) + 24) % 24;
  const day = t > 6.9 && t < 17.5;
  const f = day ? (t - 6.9) / 10.6 : ((t - 17.5 + 24) % 24) / 13.4;
  const a = Math.PI * (0.12 + 0.76 * f);
  return new THREE.Vector3(Math.cos(a) * -1.1, 0.2 + Math.sin(a) * (day ? 0.46 : 0.75), 0.72).normalize();
}

export function dome(w: Weather) {
  const u = {
    ...{ uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() } },
    ...{ uLow: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() } },
    ...{ uGloom: { value: 0 }, uLights: { value: 1 } },
  };
  const m = new THREE.ShaderMaterial({
    ...{ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false },
    uniforms: { ...u, uSun: w.sun, uNight: w.night, uTime: w.time },
    vertexShader:
      "varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }",
    fragmentShader: `varying vec3 vDir; uniform vec3 uTop,uMid,uLow,uSunC,uSun; uniform float uNight,uTime,uGloom,uLights;${HASH}
      void main(){
        vec3 d=normalize(vDir); float y=d.y+.1;
        vec3 col=mix(uLow,uMid,smoothstep(-.05,.22,y)); col=mix(col,uTop,smoothstep(.12,.8,y));
        float s=max(0.,dot(d,normalize(uSun)));
        float disc=mix(smoothstep(.9991,.9996,s),smoothstep(.9993,.9996,s),uNight);
        // Ice in the air: a ring round the sun.
        float ring=exp(-pow((s-.927)*160.,2.))*(1.-uNight)*.12;
        col+=uSunC*(pow(s,7.)*.16+pow(s,90.)*.4+ring)*(1.-uNight*.6)*(1.-uGloom)+uSunC*disc*mix(9.,2.6,uNight)*(1.-uGloom);
        vec2 q=d.xz/max(.08,y+.1)*vec2(1.1,2.3); float f=smoothstep(.48,.85,fbm(q+uTime*.003))*smoothstep(.02,.25,y);
        col=mix(col,mix(uLow,vec3(1.),.35)*mix(1.,.22,uNight),f*.4);
        vec2 g=vec2(atan(d.z,d.x)*110.,y*150.); vec2 id=floor(g); float r=hash21(id);
        float star=step(.962,r)*smoothstep(.2,.0,length(fract(g)-.5))*1.4*(.62+.38*sin(uTime*1.6+r*400.));
        float dark=smoothstep(.6,1.,uNight)*smoothstep(0.,.16,y)*(1.-smoothstep(.15,.6,uGloom));
        col+=star*vec3(.8,.9,1.)*dark;
        // Curtains of light, hanging in folds that drift.
        for(int i=0;i<3;i++){ float k=float(i);
          float az=atan(d.x,-d.z); float fold=sin(az*(3.+k)+uTime*.03+k*2.)*.07+(fbm(vec2(az*2.2+k*7.,uTime*.02))-.5)*.24;
          float foot=.30+k*.13+fold; float h=(y-foot)/(.2+.07*k);
          float ray=.55+.45*noise2(vec2(az*46.+k*31.+fold*40.,uTime*.11));
          float curtain=smoothstep(-.05,.03,h)*exp(-max(0.,h)*2.6)*ray*smoothstep(.2,.55,fbm(vec2(az*1.6-uTime*.008+k*3.,k*5.)));
          vec3 hue=mix(vec3(.1,.95,.6),mix(vec3(.25,.45,1.),vec3(.9,.2,.65),k*.5),smoothstep(.1,.9,h));
          col+=hue*curtain*.52*dark*uLights; }
        if(uGloom>.01){ vec2 h=d.xz/max(.12,d.y+.32)*1.1; float k=fbm(h*1.6+uTime*.012);
          col=mix(col,mix(uTop*.8,uLow*1.05,k),uGloom*smoothstep(-.2,.12,y)*.9); }
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m);
  mesh.scale.setScalar(900);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return {
    mesh,
    gloom: u.uGloom,
    lights: u.uLights,
    set(l: Hour) {
      u.uTop.value.copy(l.top);
      u.uMid.value.copy(l.mid);
      u.uLow.value.copy(l.low);
      u.uSunC.value.copy(l.sun);
    },
  };
}

/** Snow in the air all round, but not where the crystals keep the city warm: there it is gone before it comes down. */
export function snowfall(w: Weather, unit: { value: number }, small: boolean) {
  const n = small ? 5000 : 14000;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) pos[i] = dice(i * 1.913);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const much = { value: 1 };
  const wind = { value: 1 };
  /** the flakes' own colour: by day the light's, by night paler, so a blizzard is seen in the dark */
  const tone = { value: new THREE.Color("#ffffff") };
  /** How far the snow has fallen and drifted, added up frame by frame: a change of wind changes the speed from then on,
   * never the way already come, so the snow doesn't race while the wind eases. */
  const fall = { value: 0 };
  const drift = { value: 0 };
  const m = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      ...{ transparent: true, depthWrite: false },
      uniforms: { ...chartUniforms(w), uTime: w.time, uUnit: unit, uMuch: much, uFall: fall, uDrift: drift, uTone: tone },
      vertexShader: `uniform float uTime,uUnit,uMuch,uFall,uDrift; varying float vA;${CHART}
        void main(){ float n=fract(position.x*91.7+position.y*13.1);
          vec3 box=vec3(440.,210.,400.); vec3 p=position; p.y=fract(p.y-uFall*(.012+.008*n));
          p.x=fract(p.x+uDrift+.004*sin(uTime*.8+n*40.)); p.z=fract(p.z+.004*cos(uTime*.7+n*31.));
          p=(p-vec3(.5,0.,.5))*box+vec3(0.,-20.,40.);
          vec4 c=chartAt(p.xz); float cold=coldAt(p,c);
          vA=cold*step(position.z,uMuch)*(.5+.5*n);
          vec4 v=modelViewMatrix*vec4(p,1.); gl_PointSize=vA<.05?0.:clamp(uUnit*(.12+.12*n)/max(1.,-v.z),1.1,14.); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `uniform vec3 uTone; varying float vA; void main(){ float a=smoothstep(.5,.1,length(gl_PointCoord-.5))*vA*.75; if(a<.01) discard; gl_FragColor=vec4(uTone,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 4;
  /** One frame of `dt` seconds at the wind there is now. */
  const step = (dt: number) => {
    const v = snowSpeed(wind.value);
    fall.value += dt * v.fall;
    drift.value += dt * v.drift;
  };
  return { points: m, much, wind, tone, fall, drift, step };
}
/** How fast snow falls and drifts in a wind, a second: what `step` adds up and the shader moves each flake by. */
export const snowSpeed = (wind: number) => ({ fall: 1 + wind * 0.4, drift: 0.006 * wind });
/** How far a flake (`n` its own share of speed, 0..1) has come in the box: down, and across with the wind. */
export const flakeShift = (sums: { fall: number; drift: number }, n: number) => ({ down: sums.fall * (0.012 + 0.008 * n), across: sums.drift });
/** Where something rises: `kind` 0 is wood smoke, 1 is steam off hot water, 2 is breath of a forge. */
export interface Plume {
  at: P3;
  size: number;
  alpha: number;
  kind: 0 | 1 | 2;
}
export const PLUMES: Plume[] = [];
export function plumes(w: Weather, unit: { value: number }, all: readonly Plume[] = PLUMES) {
  const PUFFS = 7;
  const n = all.length * PUFFS;
  const [pos, own, kind] = [new Float32Array(n * 3), new Float32Array(n * 4), new Float32Array(n)];
  all.forEach((s, i) => {
    for (let j = 0; j < PUFFS; j++) {
      const o = i * PUFFS + j;
      pos.set(s.at, o * 3);
      own.set([(j + dice(i * 3.1)) / PUFFS, s.size, s.alpha, dice(o * 1.7)], o * 4);
      kind[o] = s.kind;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("own", new THREE.BufferAttribute(own, 4));
  g.setAttribute("kind", new THREE.BufferAttribute(kind, 1));
  const m = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      ...{ transparent: true, depthWrite: false },
      uniforms: { uTime: w.time, uUnit: unit, uLit: w.lit, uDim: w.dim, uNight: w.night },
      // The wind comes over the pass and takes it to the right and out over the plain.
      vertexShader: `attribute vec4 own; attribute float kind; uniform float uTime,uUnit; varying float vA,vL,vS,vK;
        void main(){ float life=fract(uTime*(kind==1.?.11:.07)+own.x); vL=life; vS=own.w; vK=kind; vec3 p=position;
          p.y+=life*(3.6+own.y*3.); p.xz+=vec2(1.,.45)*life*life*(3.4+own.y)+vec2(sin(uTime*.5+own.w*20.),cos(uTime*.43+own.w*31.))*life*.6;
          vA=own.z*smoothstep(0.,.14,life)*pow(max(0.,1.-life),1.35); vec4 v=modelViewMatrix*vec4(p,1.);
          gl_PointSize=min(uUnit*own.y*(.5+life*1.5)/max(1.,-v.z),360.); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `uniform float uTime,uNight; uniform vec3 uLit,uDim; varying float vA,vL,vS,vK;${HASH}
        void main(){ vec2 q=gl_PointCoord-.5; float n=fbm(gl_PointCoord*3.+vS*17.+vec2(0.,uTime*.12)); float a=smoothstep(.5,.08,length(q)+(n-.5)*.24)*vA; if(a<.004) discard;
          vec3 lit=mix(uDim,uLit,.5-q.y); vec3 c=vK==1.?lit:lit*mix(.42,.68,vL);
          if(vK==2.) c=mix(vec3(1.2,.42,.1),c,smoothstep(0.,.3,vL));
          gl_FragColor=vec4(c,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 3;
  return m;
}

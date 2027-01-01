/**
 * "See Inside" opens a home where it stands: the city's own rock, bone and cloth between the eye and the home are cut
 * away, and so is what stands inside the home's box. A patch on the city's materials, chained after their own, with
 * uniforms the rooms lane moves: nothing of the city is rebuilt or hidden by hand.
 */
import * as THREE from "three";

export interface Cut {
  [k: string]: THREE.IUniform;
  uCut: { value: number };
  uCutAt: { value: THREE.Vector3 };
  uCutEye: { value: THREE.Vector3 };
  uCutR: { value: number };
  uCutWidth: { value: number };
  /** how far towards the eye the bore goes (looking out of a window: only through the front) */
  uCutLen: { value: number };
  /** the home's frame (x, z, yaw) and its box in that frame */
  uCutF: { value: THREE.Vector3 };
  uCutLo: { value: THREE.Vector3 };
  uCutHi: { value: THREE.Vector3 };
}
export const cutUniforms = (): Cut => ({
  uCut: { value: 0 },
  uCutAt: { value: new THREE.Vector3() },
  uCutEye: { value: new THREE.Vector3(0, 0, 1) },
  uCutR: { value: 5 },
  uCutWidth: { value: 1 },
  uCutLen: { value: 1e6 },
  uCutF: { value: new THREE.Vector3() },
  uCutLo: { value: new THREE.Vector3() },
  uCutHi: { value: new THREE.Vector3() },
});
const done = new WeakSet<THREE.Material>();
/** Patch one material of the city. Materials of our own rooms (ShaderMaterial) are left alone. */
export function cutMaterial(m: THREE.Material, u: Cut) {
  if (done.has(m) || (m as THREE.ShaderMaterial).isShaderMaterial || (m as THREE.PointsMaterial).isPointsMaterial) return;
  done.add(m);
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (o, r) => {
    was.call(m, o, r);
    Object.assign(o.uniforms, u);
    o.vertexShader = o.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRoomCut;").replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      #ifdef USE_INSTANCING
        vRoomCut=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #else
        vRoomCut=(modelMatrix*vec4(transformed,1.)).xyz;
      #endif`,
    );
    o.fragmentShader = o.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRoomCut; uniform float uCut,uCutR,uCutLen,uCutWidth; uniform vec3 uCutAt,uCutEye,uCutF,uCutLo,uCutHi;")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        if(uCut>0.){
          vec3 d_=vRoomCut-uCutAt; float al_=dot(d_,uCutEye); vec3 pp_=d_-al_*uCutEye;
          float rr_=uCutR*uCut*uCutWidth;
          float depth_=uCutR*.25;
          if(uCutWidth>1.){
            // Leave the supporting ledge below a rookery. A smooth rim avoids isolated shards of rock.
            float above_=smoothstep(uCutLo.y-.2,uCutLo.y+.1,vRoomCut.y);
            // Cut farther above the ceiling so the outer roof and its hanging lines disappear together.
            float roof_=smoothstep(uCutHi.y-.6,uCutHi.y+.1,vRoomCut.y);
            depth_=mix(-.05,mix(1.1,1.7,roof_),above_)*uCutR;
          }else{
            rr_*=.9+.1*sin(pp_.x*1.3+pp_.z*.7+pp_.y*1.9);
          }
          if(al_>-depth_ && al_<uCutLen && length(pp_)<rr_) discard;
          vec2 q_=vRoomCut.xz-uCutF.xy; float c_=cos(uCutF.z), s_=sin(uCutF.z);
          vec3 l_=vec3(q_.x*c_-q_.y*s_, vRoomCut.y-uCutAt.y+uCutLo.y*0., q_.x*s_+q_.y*c_);
          vec3 w_=vec3(l_.x, vRoomCut.y, l_.z);
          if(uCut>.4 && all(greaterThan(w_,uCutLo)) && all(lessThan(w_,uCutHi))) discard;
        }`,
      );
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key()} +roomcut`;
  m.needsUpdate = true;
}
/** Patch everything drawn in a scene (the dev page; the lead passes what it wants cut through `Lane.stuff`). */
export function cutScene(scene: THREE.Object3D, u: Cut, skip?: THREE.Object3D) {
  scene.traverse((o) => {
    if (skip && isIn(o, skip)) return;
    const mat = (o as THREE.Mesh).material;
    if (!mat) return;
    for (const m of Array.isArray(mat) ? mat : [mat]) cutMaterial(m, u);
  });
}
const isIn = (o: THREE.Object3D, p: THREE.Object3D) => {
  for (let x: THREE.Object3D | null = o; x; x = x.parent) if (x === p) return true;
  return false;
};

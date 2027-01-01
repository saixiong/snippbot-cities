/**
 * Where the camera goes for a building, and which building is under the pointer. The page (lane rules) owns the camera
 * and its `Rig` (`move.ts`); it sets `rig.goal` to one of these and the springs fly there, so from the city to the
 * building, into it, to one floor, out to "Exterior" and back is one move without a cut: the building opens where it
 * stands in the city (`index.ts`), nothing is swapped. Hover gives a name, a click flies there.
 */
import * as THREE from "three";
import { BUILDINGS, type Building } from "../register";
import { BASE, beyond, depth, edge, floorOf, from, ground, PARAPET, SPOTS } from "../land";
import { GATES, INCLINES, onTrack, TOWERS } from "../plan";
import { Kit } from "../kit";
import { crystals, gate, pines, ramps, terrain, tower, walls } from "../rock";
import { slabs, springs } from "../springs";
import { liftFrame } from "../lift";
import { castle, keeps, spires } from "../castle";
import { mines } from "../mines";
import { places, PLACES } from "../places";
import { track } from "../trolley";
import { weather } from "../stuff";
import { Sight, type Source } from "./sight";
import type { Level } from "./levels";

export interface Aim {
  at: THREE.Vector3;
  far: number;
  yaw: number;
  pitch: number;
}
/** Where the eye is for an aim, the way `Rig` is read. */
export const eyeOf = ({ at, far, yaw, pitch }: Aim, out = new THREE.Vector3()) =>
  out.set(at.x + Math.sin(yaw) * Math.cos(pitch) * far, at.y + Math.sin(pitch) * far, at.z + Math.cos(yaw) * Math.cos(pitch) * far);

/** The part of the picture where the city is not under the page's buttons and panel: shares from the top left. */
export interface Free {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
export const WHOLE: Free = { x0: 0, x1: 1, y0: 0, y1: 1 };
/**
 * Where the city's page (`northhold.css`) leaves the picture free: on a wide window the panel stands on the right
 * (340 px) under the buttons at the top, on a narrow one (700 px and less) it fills the lower part above the buttons
 * at the bottom. Outside a browser, the whole picture.
 */
export function pageFree(): Free {
  if (typeof window === "undefined" || !window.innerWidth) return WHOLE;
  const [W, H] = [window.innerWidth, window.innerHeight];
  if (W > 700) return { x0: 0.01, x1: Math.max(0.45, (W - 360) / W), y0: Math.min(0.15, 60 / H), y1: 1 - Math.min(0.15, 52 / H) };
  return { x0: 0.02, x1: 0.98, y0: Math.min(0.2, 92 / H), y1: Math.max(0.4, (H - 100 - 0.42 * H) / H) };
}
/**
 * How far off the eye must be for something `wide` across and `high` up on the screen (seen square on, in world units)
 * to fill `fill` of the free part of the picture, whichever of the two is tighter.
 */
const fitFar = (wide: number, high: number, fov: number, aspect: number, free: Free, fill: number) => {
  const tv = Math.tan((fov * Math.PI) / 360);
  return Math.max(wide / (2 * tv * aspect * (free.x1 - free.x0) * fill), high / (2 * tv * (free.y1 - free.y0) * fill));
};
/** What a w by d floor plan `h` high looks like across and up from a look `side` off its front and `pitch` down. */
const across = (w: number, d: number, h: number, side: number, pitch: number) => {
  const [c, s] = [Math.abs(Math.cos(side)), Math.abs(Math.sin(side))];
  return { wide: w * c + d * s, high: (w * s + d * c) * Math.sin(pitch) + h * Math.cos(pitch) };
};
/**
 * The aim moved so that what it looks at stands in the middle of the free part of the picture, not under the panel:
 * the point looked at goes the other way along the camera's right and up.
 */
export function shiftFor(aim: Aim, fov: number, aspect: number, free: Free): Aim {
  const [nx, ny] = [free.x0 + free.x1 - 1, 1 - (free.y0 + free.y1)];
  if (Math.abs(nx) < 1e-3 && Math.abs(ny) < 1e-3) return aim;
  const tv = Math.tan((fov * Math.PI) / 360);
  const fwd = new THREE.Vector3(-Math.sin(aim.yaw) * Math.cos(aim.pitch), -Math.sin(aim.pitch), -Math.cos(aim.yaw) * Math.cos(aim.pitch));
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
  const at = aim.at.clone().addScaledVector(right, -nx * aim.far * tv * aspect).addScaledVector(up, -ny * aim.far * tv);
  return { ...aim, at };
}

/**
 * Looking at a building: from the street before it ("out"), at all its floors with the near walls gone ("all"), or
 * down into one floor. A little from the side, so a front and a side show, and from where its front looks. Near enough
 * that one floor fills most of the free part of the picture (the tour asks for half of its width at least).
 */
export function aimAt(b: Building, levels: readonly Level[] | null, floor: number | "all" | "out", fov = 30, aspect = 1.6, free: Free = WHOLE): Aim {
  return shiftFor(aimCore(b, levels, floor, fov, aspect, free), fov, aspect, free);
}
function aimCore(b: Building, levels: readonly Level[] | null, floor: number | "all" | "out", fov: number, aspect: number, free: Free): Aim {
  const top = levels?.length ? levels[levels.length - 1].y + levels[levels.length - 1].h : b.high;
  const yaw = b.face + 0.5;
  if (floor === "out" || !levels?.length) {
    const a = across(b.w, b.d, b.high, 0.5, 0.38);
    return { at: new THREE.Vector3(b.x, b.y + b.high * 0.42, b.z), far: fitFar(a.wide, a.high, fov, aspect, free, 0.8), yaw, pitch: 0.38 };
  }
  // The floors' own plan, not the register's box (a place's box is its whole round of ground, and its hall may stand
  // off its middle): how big, and where its middle is in the world.
  const plan = (ls: readonly Level[]) => {
    const xs = ls.flatMap((l) => l.loops.flatMap((o) => o.pts.map((p) => p[0])));
    const zs = ls.flatMap((l) => l.loops.flatMap((o) => o.pts.map((p) => p[1])));
    if (!xs.length) return { w: b.w, d: b.d, x: b.x, z: b.z };
    const [mx, mz] = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...zs) + Math.min(...zs)) / 2];
    const [c, s] = [Math.cos(b.face), Math.sin(b.face)];
    return { w: Math.max(...xs) - Math.min(...xs), d: Math.max(...zs) - Math.min(...zs), x: b.x + mx * c + mz * s, z: b.z - mx * s + mz * c };
  };
  // Open to the sky (the Pit), all of it is one floor: looked down into like one.
  if (floor === "all" && levels.some((l) => !l.open)) {
    const p = plan(levels);
    // From a little higher, so the top floor shows into its rooms; a tall tower is not backed off from until all of it
    // fits (the eye would end in the mountain or another tower): no further than a few times its width.
    const pitch = 0.5;
    const a = across(p.w, p.d, top - levels[0].y, 0.5, pitch);
    const far = Math.min(fitFar(a.wide, a.high, fov, aspect, free, 0.85), Math.max(26, Math.max(p.w, p.d) * 3 + 10));
    return { at: new THREE.Vector3(p.x, b.y + Math.max((levels[0].y + top) / 2, top - far * 0.35), p.z), far, yaw, pitch };
  }
  const l = levels[floor === "all" ? 0 : Math.max(0, Math.min(levels.length - 1, floor))];
  const { w, d, x, z } = plan([l]);
  // Down into it from a little over the walls' height; how far off is found by looking: the floor's corners (and as
  // high as its furniture) are put through a camera like the page's until they fill three fifths of the picture's
  // width, and no more of its height than the free part holds (sums of sizes overshot some floors and missed others).
  const at = new THREE.Vector3(x, b.y + l.y + 0.4, z);
  const [c, sn] = [Math.cos(b.face), Math.sin(b.face)];
  const corners = l.loops.flatMap((o) => o.pts).flatMap(([u, v]) => [0, l.h * 0.45].map((hh) => new THREE.Vector3(b.x + u * c + v * sn, b.y + l.y + hh, b.z - u * sn + v * c)));
  // A floor sunk under the street (a house whose foot is below the paving round it) is looked into from higher, so the
  // street before it doesn't hide it (The Ticket Shop, Odds and Ends: feet 1.5 to 2 under the street).
  const sunk = Math.max(0, ground(x, z) - (b.y + l.y));
  const pitch = Math.min(1.3, 0.7 + sunk * 0.45);
  const a = across(w, d, l.h * 0.2, 0.5, pitch);
  const far = frame(corners, { at, far: fitFar(a.wide, a.high, fov, aspect, free, 0.95), yaw, pitch }, fov, aspect, free);
  // Never inside the building or right at its wall: at least its own size off.
  return { at, far: Math.max(far, Math.max(w, d) * 0.6 + 1.6), yaw, pitch };
}
/** Where to look so that a floor's corners at its own height (every other point) stand round the middle of the picture. */
function centred(pts: readonly THREE.Vector3[], aim: Aim, fov: number, aspect: number): THREE.Vector3 {
  Object.assign(wideCam, { fov, aspect });
  wideCam.updateProjectionMatrix();
  eyeOf(aim, wideCam.position);
  wideCam.lookAt(aim.at);
  wideCam.updateMatrixWorld(true);
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  const v = new THREE.Vector3();
  let behind = false;
  pts.forEach((p, i) => {
    if (i % 2) return;
    v.copy(p).project(wideCam);
    if (v.z > 1 || v.z < -1) behind = true;
    [x0, x1, y0, y1] = [Math.min(x0, v.x), Math.max(x1, v.x), Math.min(y0, v.y), Math.max(y1, v.y)];
  });
  if (behind || !isFinite(x0)) return aim.at.clone();
  const tv = Math.tan((fov * Math.PI) / 360);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(wideCam.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(wideCam.quaternion);
  return aim.at.clone().addScaledVector(right, ((x0 + x1) / 2) * aim.far * tv * aspect).addScaledVector(up, ((y0 + y1) / 2) * aim.far * tv);
}
/** How much of the picture's width a floor takes from an aim: its corners at its own height (every other point). */
const wideCam = new THREE.PerspectiveCamera(30, 1, 0.1, 2000);
function wideOf(pts: readonly THREE.Vector3[], aim: Aim, fov: number, aspect: number): number {
  Object.assign(wideCam, { fov, aspect });
  wideCam.updateProjectionMatrix();
  eyeOf(aim, wideCam.position);
  wideCam.lookAt(aim.at);
  wideCam.updateMatrixWorld(true);
  let [x0, x1] = [Infinity, -Infinity];
  const v = new THREE.Vector3();
  pts.forEach((p, i) => {
    if (i % 2) return;
    v.copy(p).project(wideCam);
    [x0, x1] = [Math.min(x0, Math.max(-1, v.x)), Math.max(x1, Math.min(1, v.x))];
  });
  return x1 > x0 ? (x1 - x0) / 2 : 0;
}
/** How far off to stand so that these points fill four fifths of the width (the floor itself then three fifths), within the free part's height. */
function frame(pts: readonly THREE.Vector3[], aim: Aim, fov: number, aspect: number, free: Free): number {
  if (!pts.length) return aim.far;
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.1, 2000);
  let far = aim.far;
  // The corners are the outer walls' and stand up to half a floor high: what shows of the floor itself is about three
  // quarters as wide, so the corners may fill a little more than the free part.
  const wantW = Math.min(0.86, (free.x1 - free.x0) * 1.12);
  // (On a phone held upright the free part is a short band over the panel: there the far walls may go further past it.)
  // The floor itself (its corners at its own height, every other point) must stay within the free part's height; the
  // walls over it may go past (a tall castle hall's outline was cut by a third when its wall tops were fitted instead).
  const mostH = (free.y1 - free.y0) * (aspect < 1 ? 1.2 : 1.0);
  for (let i = 0; i < 6; i++) {
    eyeOf({ ...aim, far }, cam.position);
    cam.lookAt(aim.at);
    cam.updateMatrixWorld(true);
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    let behind = false;
    pts.forEach((p, i) => {
      const v = p.clone().project(cam);
      if (v.z > 1 || v.z < -1) behind = true;
      [x0, x1] = [Math.min(x0, v.x), Math.max(x1, v.x)];
      if (i % 2 === 0) [y0, y1] = [Math.min(y0, v.y), Math.max(y1, v.y)];
    });
    // A corner behind the eye (or before its near plane) says nothing of size: step back and look again.
    if (behind) {
      far *= 1.5;
      continue;
    }
    const [wide, high] = [(x1 - x0) / 2, (y1 - y0) / 2];
    const by = Math.max(wide / wantW, high / mostH);
    if (!isFinite(by) || by <= 0) break;
    far *= Math.pow(by, 0.85);
    if (Math.abs(by - 1) < 0.02) break;
  }
  return far;
}

/**
 * The same, from where nothing else stands in the way: sides round the front and steeper looks are tried in turn, and the
 * first from which the lines to the floors' middles meet no other building wins. Streets are narrow, so it often looks
 * down from over the roofs opposite.
 */
export function clearAim(
  b: Building,
  levels: readonly Level[] | null,
  floor: number | "all" | "out",
  fov = 30,
  aspect = 1.6,
  /** what else stands in the way, from the city's own triangles (`Sight.hit`) */
  // (`whole` is the line's full length: a trolley car standing at a platform is beside the floor, never its own walls.)
  blocked?: (ray: THREE.Ray, far: number, whole?: number) => boolean,
  /** where the page's panel leaves the picture free; in a browser, the city's page */
  free: Free = pageFree(),
): Aim {
  // All floors open: the camera looks into the highest floor as it does for that floor alone, from over the roofs, the
  // floors below seen through the walls that make way. A view of the whole stack from the side ended too often in a
  // ramp, a wall tower or a neighbour's gable (final tour: 41 of 755).
  if (floor === "all" && levels?.some((l) => !l.open && l.loops.length)) {
    const top = levels.map((l, i) => (!l.open && l.loops.length ? i : -1)).reduce((a, c) => Math.max(a, c), 0);
    return clearAim(b, levels, top, fov, aspect, blocked, free);
  }
  const base = aimCore(b, levels, floor, fov, aspect, free);
  const stone = stillStone();
  const steps = trackStone();
  const self = selfOf(b.id);
  const ys = (levels?.length ? (floor === "all" || floor === "out" ? levels : [levels[Math.max(0, Math.min(levels.length - 1, floor))]]) : []).map((l) => b.y + l.y + l.h * 0.4);
  const targets = (ys.length ? ys : [base.at.y, b.y + b.high * 0.5]).map((y) => new THREE.Vector3(base.at.x, y, base.at.z));
  // Looking into one floor, its corners too: a view where the middle is clear but a wall covers half the floor is no view.
  // (All floors open: the highest floor's corners, the one seen into.)
  if (floor !== "out" && levels?.length) {
    const closed = levels.filter((v) => v.loops.length);
    const l = floor === "all" ? (closed[closed.length - 1] ?? levels[levels.length - 1]) : levels[Math.max(0, Math.min(levels.length - 1, floor))];
    const xs = l.loops.flatMap((o) => o.pts.map((p) => p[0]));
    const zs = l.loops.flatMap((o) => o.pts.map((p) => p[1]));
    if (xs.length) {
      const [c, s] = [Math.cos(b.face), Math.sin(b.face)];
      const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      for (const [u, v] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) {
        const [x, z] = [(x0 + x1) / 2 + (u - (x0 + x1) / 2) * 0.75, (z0 + z1) / 2 + (v - (z0 + z1) / 2) * 0.75];
        targets.push(new THREE.Vector3(b.x + x * c + z * s, b.y + l.y + 0.3, b.z - x * s + z * c));
      }
    }
  }
  // The corners a floor is framed by, again for each side tried (`frame`).
  let frameFloor: { pts: THREE.Vector3[]; least: number } | null = null;
  if (typeof floor === "number" && levels?.length) {
    const l = levels[Math.max(0, Math.min(levels.length - 1, floor))];
    const [c, s] = [Math.cos(b.face), Math.sin(b.face)];
    const pts = l.loops.flatMap((o) => o.pts).flatMap(([u, v]) => [0, l.h * 0.45].map((hh) => new THREE.Vector3(b.x + u * c + v * s, b.y + l.y + hh, b.z - u * s + v * c)));
    const xs = l.loops.flatMap((o) => o.pts.map((p) => p[0]));
    const zs = l.loops.flatMap((o) => o.pts.map((p) => p[1]));
    if (pts.length) frameFloor = { pts, least: Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) * 0.6 + 1.6 };
  }
  // And nine points over the floor, each tried up to the floor itself (less a stride), not short of its neighbourhood: a
  // stair of the trolley's track or a bridge of the High Keep before half the floor passes between the five lines above
  // (rooms tour at 390x844: Footstop 45%, the High Keep's floor 1 56%). Of its own stone only what stays while it is
  // open counts: below the floor's top and outside its walls.
  let grid: { pts: THREE.Vector3[]; lid: number; box: number[] } | null = null;
  if (typeof floor === "number" && levels?.length) {
    const l = levels[Math.max(0, Math.min(levels.length - 1, floor))];
    const xs = l.loops.flatMap((o) => o.pts.map((p) => p[0]));
    const zs = l.loops.flatMap((o) => o.pts.map((p) => p[1]));
    if (xs.length) {
      const [c, s] = [Math.cos(b.face), Math.sin(b.face)];
      const box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      const [mx, mz] = [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2];
      const pts: THREE.Vector3[] = [];
      for (const u of [-0.85, 0, 0.85])
        for (const v of [-0.85, 0, 0.85]) {
          const [x, z] = [mx + ((box[1] - box[0]) / 2) * u, mz + ((box[3] - box[2]) / 2) * v];
          pts.push(new THREE.Vector3(b.x + x * c + z * s, b.y + l.y + 0.3, b.z - x * s + z * c));
        }
      grid = { pts, lid: b.y + l.y + l.h, box };
    }
  }
  const body = self.endsWith("*") ? self.slice(0, -1) : self;
  const [fc, fs] = [Math.cos(b.face), Math.sin(b.face)];
  const hidden = (eye: THREE.Vector3) => {
    if (!grid) return 0;
    let n = 0;
    for (const g of grid.pts) {
      ray.origin.copy(eye);
      ray.direction.subVectors(g, eye);
      const stop = ray.direction.length() - 1;
      ray.direction.normalize();
      const stays = (what: string, t: number) => {
        if (what !== body) return false;
        const p = ray.at(t, new THREE.Vector3());
        if (p.y > grid!.lid) return false;
        const [dx, dz] = [p.x - b.x, p.z - b.z];
        const [u, v] = [dx * fc - dz * fs, dx * fs + dz * fc];
        return u < grid!.box[0] - 0.6 || u > grid!.box[1] + 0.6 || v < grid!.box[2] - 0.6 || v > grid!.box[3] + 0.6;
      };
      if (stone.hit(ray, stop, self) || steps.hit(ray, stop) || (body && stone.hit(ray, stop, "", stays))) n++;
    }
    return n;
  };
  const eye = new THREE.Vector3();
  const ray = new THREE.Ray();
  const back = new THREE.Ray();
  const overhead = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
  // The sides are tried by the rules of 2a273bfaf first; the new ones (`Rules`) only when that view breaks a limit.
  const search = (rules: Rules) => {
  let best: { aim: Aim; worth: number; towers: number; close: number } | null = null;
  // Cut into the cliff, a house has rock on three sides: it is looked at from straight before it.
  // When none of those is clear, all the way round: a place cut into the mountain may open away from its front.
  const turns = b.house?.form === "rockface" ? [0, 0.18, -0.18] : [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.1, -2.1, 2.6, -2.6, Math.PI];
  // Nearer, last: on a narrow phone the eye stands far back, and the mountain may be in between.
  // (Not nearer than four fifths: from closer still a single bed fills the picture and the floor is off it.)
  // Still nothing clear (a house by the outer wall, the cliff behind it, on a narrow phone): nearer again and steeper,
  // down over its own roof (lead, A34). Only tried when every view before was blocked, so a clear one never changes.
  // Last of all, when even those are blocked, flatter looks from the side, under what stands over the floor (audit A37:
  // The House of Levers' great wheel hangs over its whole floor). The close of 0.99 marks them.
  for (const close of typeof floor === "number" ? [1, 0.88, 0.72, 0.58, 0.99] : [1, 0.8, 0.64, 0.99])
  for (const turn of turns)
    for (const up of close === 0.99 ? [-0.5, -0.35] : close < 0.8 ? [0.45, 0.7, 0.85] : [0, 0.22, 0.45, 0.7]) {
      if (close < 1 && best && best.worth > -20) break;
      // Moved for the free part of the picture first: that move takes the eye along (on a phone, up by a third of the
      // picture), and the eye that is tested must be the one the camera goes to (lead, A34: the Lamp Room's floors were
      // tested clear and then looked at from inside a wall tower).
      const yaw = base.yaw - 0.5 + 0.5 * Math.sign(turn || 1) + turn;
      const pitch = Math.min(close < 0.8 ? 1.45 : 1.35, base.pitch + up);
      // Looking into one floor from another side or higher, how far off is found again for that side (the width it
      // fills changes with the side; phones: floors at 40 % of the width when the distance of the first side was kept).
      const far0 = frameFloor ? Math.max(frame(frameFloor.pts, { at: base.at, far: base.far, yaw, pitch }, fov, aspect, free), frameFloor.least) : base.far;
      // And the floor put in the middle of the picture before it is moved into the free part: seen steeply a deep floor's
      // near edge stands further from the middle than its far edge, and a floor that fitted still ran off the bottom
      // (Ossa's Anvil Room at 2560x1440, 27%).
      const mid = { ...base, far: far0 * close, at: base.at.clone(), yaw, pitch };
      if (rules.centre && frameFloor) mid.at = centred(frameFloor.pts, mid, fov, aspect);
      const aim = shiftFor(mid, fov, aspect, free);
      eyeOf(aim, eye);
      // Towers of the wall never move, so a view through one is no view; houses in the way fold down, but fewer is better.
      let towers = 0;
      const why: string[] = [];
      for (const t of targets) {
        ray.origin.copy(eye);
        ray.direction.subVectors(t, eye);
        const far = ray.direction.length();
        ray.direction.normalize();
        // The building's own neighbourhood (its own walls, a step before its door) doesn't count: the last part of the way.
        const near = Math.max(far * 0.1, Math.max(b.w, b.d) * 0.6 + 1);
        // And back from the building to the eye, for an eye inside a tower or the mountain meets nothing on its way out.
        back.origin.copy(t).addScaledVector(ray.direction, -near);
        back.direction.copy(ray.direction).negate();
        // The machines' great wheels turn, so they aren't in the stone: each a disc. A place's own over its open floor go
        // away while it is open (rooms, d75413f55), and so does all its own stone over that floor: only other places' count
        // (lead, A40: counting the castle's own upper floors kept the camera level with the High Keep's walls).
        const wheel = WHEELS.some((w) => w.place !== b.id && discHit(ray, w, far - near));
        if (wheel || stone.hit(ray, far - near, self) || stone.hit(back, far - near + 0.6, self) || rocky(ray, far - near) || blocked?.(ray, far - near, far) || steps.hit(ray, far - 1)) towers++;
      }
      // One or two of the nine hidden may be a pillar; more is a wall before the floor. Each counts against the side, so a
      // side with all nine in view wins over a nearer one (Footstop at 390x844: two of nine hidden was still 44% of it).
      const under = hidden(eye);
      if (under > 3) towers += under - 3;
      // The eye itself must not be in the rock either, nor outside the city's walls or in the rock beside a terrace: it
      // looks in from the street side (lead, review of full3: Odds and Ends was seen from behind the wall).
      if (eye.y < solidAt(eye.x, eye.z) + 1) (towers += targets.length), why.push("ground");
      if (from(eye.x, eye.z).tier < 0 || beyond(eye.x, eye.z) >= 0) (towers += targets.length), why.push("outside");
      // Nor inside something that stays (a gate, a place, the mountain's folds): from in there all one sees is its inside.
      if (enclosed(stone, eye, self)) (towers += targets.length), why.push("enclosed");
      // Nor inside a tower of the walls (lead, A34: on a phone the Lamp Room's lower floors were looked at from inside
      // one, and the picture was sky): within its round and below its crown.
      if (insideTower(eye)) (towers += targets.length), why.push("tower");
      // Nor in the row of columns of a terrace's wall, which stands over the cliff to the next terrace up (A34: floor 1
      // of foot-m67-28 was looked at from inside Northleg's wall, and the picture was black).
      if (inWall(eye)) (towers += targets.length), why.push("wall");
      // Nor inside another house: one the eye is in is not between it and the floor, so it doesn't fold (A34: The Bent Nail).
      // Nor right by one: a house beside the lines to the floor doesn't fold either, and a few strides off its wall fills
      // half the picture (rooms tour at 390x844: Crispin's floor 2 behind foot-94-32's wall, 2.9 off the eye).
      if (insideHouse(eye, b.id, 3, rules.top)) (towers += targets.length), why.push("house");
      // Nor where a trolley car rides or stands: it moves, so it isn't in the stone, and from inside it the picture is
      // its dark rooms (A34: The Bent Nail, by the lower stop).
      if (inTrolleyWay(eye)) (towers += targets.length), why.push("trolley");
      // Nor under a deck, a bridge or an overhang (A34: The Bent Nail looked at from under the trolley's track, between
      // its columns): nothing that stays may stand over the eye within thirty units.
      overhead.origin.copy(eye);
      if (stone.hit(overhead, 30, self)) (towers += targets.length), why.push("overhead");
      // Nor with stone filling the lens: on a narrow phone one column of the trolley a few units off fills the picture,
      // and the lines to the floor pass beside it (A34: The Bent Nail). Nine lines across the picture; four that meet stone
      // before the building are too many.
      if (lensBlocked(stone, eye, aim, fov, aspect, self) >= 4) (towers += targets.length), why.push("lens");
      // Nor over a higher terrace than the building's: that is behind its cliff, where the rock's columns stand.
      const at = from(eye.x, eye.z);
      if (at.r < (BEHIND[b.tier] ?? 0)) (towers += targets.length), why.push("behind");
      const houses = blockers(eye, targets, b.id).length;
      // From the street (nothing folds there) a house before it hides it: that counts as much as a turn round.
      // A side from which the floor comes out narrow (a deep floor fitted by its height on a low window) loses to one that
      // sees it across (The Tilt House at 844x390: 48% of the free width).
      const narrow = rules.narrow && frameFloor ? Math.max(0, 0.6 * (free.x1 - free.x0) - wideOf(frameFloor.pts, aim, fov, aspect)) * 30 : 0;
      const worth = -towers * 20 - narrow - under * 4 - houses * (floor === "out" ? 3 : 0.4) - Math.abs(turn) * 0.8 - up * 3 - (1 - close) * 4;
      // For finding why a view was taken (dev/hold-rooms-probe.mjs): every side tried, when the page asks for it.
      const log = (globalThis as { holdAimLog?: unknown[] }).holdAimLog;
      if (log) log.push({ close, turn, up, towers, why: why.join(","), narrow: +narrow.toFixed(2), under, houses, worth: +worth.toFixed(1), eye: eye.toArray().map((v) => +v.toFixed(1)), blocked: targets.map((t) => { ray.origin.copy(eye); ray.direction.subVectors(t, eye); const far = ray.direction.length(); ray.direction.normalize(); const near = Math.max(far * 0.1, Math.max(b.w, b.d) * 0.6 + 1); return [stone.hit(ray, far - near, self) ? stone.last : "", rocky(ray, far - near) ? "rock" : "", blocked?.(ray, far - near, far) ? "machine" : "", steps.hit(ray, far - 1) ? "track" : ""].filter(Boolean).join("+"); }) });
      if (!best || worth > best.worth) best = { aim, worth, towers, close };
    }
  return best!;
  };
  const first = search(OLD_RULES);
  if (!frameFloor) return first.aim;
  // Kept, to the bit, when it keeps the tour's limits with a little to spare: nothing blocked, at most 22% of the floor
  // off the picture, at least 53% of the free width (lead 2026-12-29: only failing views move, so the tours stand).
  const freeW = free.x1 - free.x0;
  const lf = levels![Math.max(0, Math.min(levels!.length - 1, floor as number))];
  const floorLoops = lf.loops.map((o) => o.pts.map(([u, v]) => new THREE.Vector3(b.x + u * fc + v * fs, b.y + lf.y, b.z - u * fs + v * fc)));
  const bad = (r: { aim: Aim; towers: number; close: number }) => {
    const f = fitOf(floorLoops, r.aim, fov, aspect);
    // (A side with lines blocked the tours judged by its picture; what moves is the last resort, a flat look from the
    // street when no side was left at all: the Ticket Shop and Odds and Ends, every side refused by the house rule.)
    return (r.close === 0.99 && r.towers >= 3 ? r.towers * 20 : 0) + Math.max(0, f.cut - 0.22) * 100 + Math.max(0, 0.53 - f.wide / freeW) * 100;
  };
  const was = bad(first);
  if (was === 0) return first.aim;
  const second = search(NEW_RULES);
  return bad(second) < was ? second.aim : first.aim;
}
/** Which of the camera's later rules a search uses: the floor put in the middle, narrow sides counted against, and three
 * strides off a house only beside its walls (not over its roof). */
interface Rules {
  centre: boolean;
  narrow: boolean;
  top: boolean;
}
const OLD_RULES: Rules = { centre: false, narrow: false, top: false };
const NEW_RULES: Rules = { centre: true, narrow: true, top: true };
/** How a floor sits in the picture from an aim: the share of its outline's area off the picture (each loop clipped to
 * the picture's edges, as the tour counts its pixels) and how much of the picture's width it takes. */
export function fitOf(loops: readonly (readonly THREE.Vector3[])[], aim: Aim, fov: number, aspect: number): { cut: number; wide: number } {
  Object.assign(wideCam, { fov, aspect });
  wideCam.updateProjectionMatrix();
  eyeOf(aim, wideCam.position);
  wideCam.lookAt(aim.at);
  wideCam.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let [all, inside, x0, x1] = [0, 0, Infinity, -Infinity];
  const area = (q: number[][]) => Math.abs(q.reduce((a, p, i) => a + p[0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * p[1], 0)) / 2;
  // One edge of the picture at a time (Sutherland and Hodgman): `k` the axis, `e` the side's sign.
  const clip = (q: number[][], k: number, e: number) => {
    const out: number[][] = [];
    q.forEach((p, i) => {
      const n = q[(i + 1) % q.length];
      const [pin, nin] = [p[k] * e <= 1, n[k] * e <= 1];
      if (pin) out.push(p);
      if (pin !== nin) {
        const t = (e - p[k]) / (n[k] - p[k]);
        out.push([p[0] + (n[0] - p[0]) * t, p[1] + (n[1] - p[1]) * t]);
      }
    });
    return out;
  };
  for (const loop of loops) {
    const q: number[][] = [];
    for (const p of loop) {
      v.copy(p).project(wideCam);
      if (v.z > 1 || v.z < -1) return { cut: 1, wide: 0 };
      q.push([v.x, v.y]);
    }
    let c = q;
    for (const [k, e] of [[0, 1], [0, -1], [1, 1], [1, -1]]) if (c.length) c = clip(c, k, e);
    all += area(q);
    inside += c.length > 2 ? area(c) : 0;
    for (const p of c) [x0, x1] = [Math.min(x0, p[0]), Math.max(x1, p[0])];
  }
  return { cut: all > 0 ? 1 - inside / all : 1, wide: x1 > x0 ? (x1 - x0) / 2 : 0 };
}
/** Whether a point is inside another building's box (its own footprint, turned as it faces, and as high as it stands). */
export const insideHouse = (p: THREE.Vector3, self: string, margin = 0.6, top = false) =>
  BUILDINGS.some((o) => {
    if (o.id === self || o.kind === "place" || p.y < o.y - 1 || p.y > o.y + o.high + 1.5) return false;
    // (The wider margin only beside its walls, below its top: over its roof the eye looks past it, and on a crowded
    // terrace every side is within a few strides of some roof: the Ticket Shop at 1280x720 then had none left.)
    const m = top && p.y >= o.y + o.high ? Math.min(margin, 0.6) : margin;
    const [dx, dz] = [p.x - o.x, p.z - o.z];
    const [c, s] = [Math.cos(o.face), Math.sin(o.face)];
    return Math.abs(dx * c - dz * s) < o.w / 2 + m && Math.abs(dx * s + dz * c) < o.d / 2 + m;
  });
/** How many of nine lines across the picture, from the eye, meet stone that stays before they reach what is looked at. */
export const lensBlocked = (stone: Sight, eye: THREE.Vector3, aim: Aim, fov: number, aspect: number, self: string) => {
  const to = aim.at.clone().sub(eye);
  const far = to.length() * 0.8;
  const fwd = to.normalize();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
  const tv = Math.tan((fov * Math.PI) / 360);
  const ray = new THREE.Ray(eye.clone());
  let n = 0;
  for (const a of [-0.6, 0, 0.6])
    for (const c of [-0.6, 0, 0.6]) {
      ray.direction.copy(fwd).addScaledVector(right, a * tv * aspect).addScaledVector(up, c * tv).normalize();
      // Its own stone counts too, close to the eye: inside a place's own gears and rails is no place to stand (audit A37,
      // The House of Levers at 768x1024).
      if (stone.hit(ray, far, self) || stone.hit(ray, 3.5)) n++;
    }
  return n;
};
/** The line of every incline, a point every few units, from a little before its foot to a little past its top. */
const TRACK_LINE: readonly THREE.Vector3[] = INCLINES.flatMap((q) =>
  Array.from({ length: 61 }, (_, i) => new THREE.Vector3(...onTrack(q, -0.1 + (i / 60) * 1.2, 0, 0))),
);
/** Whether a point is where a trolley car rides or stands: near the incline's line and up to a car's height over it. */
export const inTrolleyWay = (p: THREE.Vector3) => TRACK_LINE.some((t) => Math.hypot(p.x - t.x, p.z - t.z) < 4 && p.y > t.y - 1 && p.y < t.y + 12);
/** Whether a point is in a terrace's wall: within a few strides of its line and below the top of its parapet. */
export const inWall = (p: THREE.Vector3) => {
  const w = from(p.x, p.z);
  return ([0, 1, 2, 3] as const).some((t) => {
    const e = edge(t, w.turn);
    return Number.isFinite(e) && Math.abs(w.r - e) < 2.5 && p.y < BASE[t] + PARAPET[t] + 1.5 && p.y > BASE[t] - 40;
  });
};
/** The machines' big wheels in the world, each a disc: its middle, the way its axle points, its radius. */
const WHEELS: readonly { place: string; c: THREE.Vector3; n: THREE.Vector3; r: number }[] = SPOTS.flatMap((sp) =>
  (PLACES[sp.id]?.wheels ?? [])
    .filter((w) => w.r >= 1.5)
    .map((w) => {
      const [c, s] = [Math.cos(sp.face), Math.sin(sp.face)];
      const turn = (x: number, z: number): [number, number] => [x * c + z * s, -x * s + z * c];
      const [x, z] = turn(w.at[0], w.at[2]);
      const ax = w.axis === "x" ? turn(1, 0) : w.axis === "z" ? turn(0, 1) : null;
      return { place: sp.id, c: new THREE.Vector3(sp.x + x, sp.y + w.at[1], sp.z + z), n: ax ? new THREE.Vector3(ax[0], 0, ax[1]) : new THREE.Vector3(0, 1, 0), r: w.r };
    }),
);
/** Whether a line meets a wheel's disc within `far`. */
const discHit = (ray: THREE.Ray, w: { c: THREE.Vector3; n: THREE.Vector3; r: number }, far: number) => {
  const d = ray.direction.dot(w.n);
  if (Math.abs(d) < 1e-4) return false;
  const t = w.c.clone().sub(ray.origin).dot(w.n) / d;
  if (t < 0 || t > far) return false;
  return ray.at(t, new THREE.Vector3()).distanceTo(w.c) < w.r;
};
/** Whether a point is inside a tower of the walls: within its round (and a stride more) and below the top of its crown. */
export const insideTower = (p: THREE.Vector3) =>
  TOWERS.some((t) => Math.hypot(p.x - t.x, p.z - t.z) < t.r + 1.2 && p.y < BASE[t.tier] + t.high + 4.5 && p.y > BASE[t.tier] - 30);
/**
 * Whether a point is shut in by the stone that stays: every line out of it (four ways round and up) meets it within a
 * few strides. On a terrace the mountain is never far on one side, so the test asks all of them, and close.
 */
const enclosed = (stone: Sight, p: THREE.Vector3, self: string) => {
  const ray = new THREE.Ray(p.clone());
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) {
    ray.direction.set(d[0], d[1], d[2]);
    if (!stone.hit(ray, 14, self)) return false;
  }
  return true;
};
/** Triangles of a drawing, nine numbers each, without what can be seen through. */
const trisOf = (draw: (k: Kit) => void, all = false): number[] => {
  const k = new Kit();
  draw(k);
  const out: number[] = [];
  for (const [stuff, p] of k.parts) if (all || (stuff !== "glass" && stuff !== "glow" && stuff !== "water" && stuff !== "ice")) for (const v of p.pos) out.push(v);
  return out;
};
let still: Sight | null = null;
let stairs: Sight | null = null;
/**
 * The trolley's track by itself, its stairs and rails: they run up to a station's platform, so they stand inside what is
 * left out of the test as the building's own neighbourhood, and they never fold (rooms tour at 390x844: Footstop's floor
 * looked at past the stair of the track, 45% seen). Tried up to the floor itself, less a stride.
 */
const trackStone = () => (stairs ??= new Sight([{ what: "trolley", tris: trisOf(track) }]));
/**
 * The stone that never folds, drawn again by the city's own functions: the mountain, walls, towers, gates, ramps, the
 * trolley, the mines, the castle with its towers and spires. Made once, on the first look for a building.
 */
export function stillStone(): Sight {
  if (still) return still;
  const g = terrain(weather()).geometry;
  const pos = g.getAttribute("position").array as ArrayLike<number>;
  const ix = g.index?.array;
  const ground: number[] = [];
  if (ix) for (let i = 0; i < ix.length; i++) for (let c = 0; c < 3; c++) ground.push(pos[ix[i] * 3 + c]);
  else for (let i = 0; i < pos.length; i++) ground.push(pos[i]);
  g.dispose();
  const sources: Source[] = [
    { what: "mountain", tris: ground },
    { what: "walls", tris: trisOf(walls) },
    { what: "towers", tris: trisOf((k) => TOWERS.forEach((t) => tower(k, t))) },
    { what: "gates", tris: trisOf((k) => GATES.forEach((q) => gate(k, q))) },
    { what: "ramps", tris: trisOf(ramps) },
    { what: "trolley", tris: trisOf(track) },
    { what: "mines", tris: trisOf(mines) },
    { what: "castle", tris: trisOf(castle) },

    { what: "spires", tris: trisOf(spires) },
    // And what else stands for good: the pines, the crystals, the springs' pools and slabs, the lift's frame.
    { what: "pines", tris: trisOf(pines) },
    { what: "crystals", tris: trisOf(crystals) },
    // (The springs' ice and water too: from inside a pool's ice or a column of water one sees nothing either.)
    { what: "springs", tris: trisOf((k) => (springs(k), slabs(k)), true) },
    { what: "lift", tris: trisOf(liftFrame) },
  ];
  // The places don't fold out of the way either (a halls' court, the Goods Station, the baths): each its own, so a place
  // looked into doesn't stand in its own way.
  // The castle's towers each their own too, so one opened is not hidden behind another (King's Tower at 844x390).
  const pk = new Kit();
  places(pk);
  keeps(pk);
  for (const piece of pk.pieces) {
    if (!piece.id) continue;
    const tris: number[] = [];
    for (const r of piece.runs) {
      if (r.stuff === "glass" || r.stuff === "glow" || r.stuff === "water" || r.stuff === "ice") continue;
      const pos = pk.parts.get(r.stuff)?.pos ?? [];
      for (let i = r.from * 3; i < r.to * 3; i++) tris.push(pos[i]);
    }
    if (tris.length) sources.push({ what: piece.id.startsWith("castle-") ? piece.id : `place:${piece.id}`, tris });
  }
  return (still = new Sight(sources));
}
/** Which of the still stone is the building's own: the castle and its towers, a place. */
// (The High Keep's own are its body and its towers, which fold out of the way while it is open: "castle*".)
const selfOf = (id: string) => (id === "castle" ? "castle*" : id.startsWith("castle-") ? id : id.endsWith("spire") ? "spires" : PLACE_IDS.has(id) ? `place:${id}` : "");
const PLACE_IDS = new Set(BUILDINGS.filter((b) => b.kind === "place").map((b) => b.id));
/** How far from the mountain's middle the cliff behind each terrace stands, at its least. */
const BEHIND = [0, 1, 2, 3].map((t) => (t < 3 ? Math.min(...Array.from({ length: 73 }, (_, i) => edge(t + 1, -180 + i * 5))) : 0));
/** How high what is solid stands at a point: the terrace's floor, its parapet where its wall is, the mountain elsewhere. */
const solidAt = (x: number, z: number) => {
  const w = from(x, z);
  if (w.tier >= 0 && w.off > depth(w.tier, w.turn)) return floorOf(w.tier, x, z) + PARAPET[w.tier];
  return ground(x, z);
};
/** Whether a line of sight goes into the rock, a terrace's wall or the trolley's track on its way. */
export function rocky(ray: THREE.Ray, far: number): boolean {
  const p = new THREE.Vector3();
  for (let t = 1.5; t < far - 1.5; t += 0.7) {
    ray.at(t, p);
    if (p.y < solidAt(p.x, p.z) + 0.2) return true;
    for (const q of INCLINES) {
      const [ax, ay, az] = q.a;
      const [bx, by, bz] = q.b;
      const l = (bx - ax) ** 2 + (bz - az) ** 2;
      const u = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / l));
      if (Math.hypot(p.x - (ax + (bx - ax) * u), p.z - (az + (bz - az) * u)) < 3.2 && Math.abs(p.y - (ay + (by - ay) * u) - 1) < 2.2) return true;
    }
  }
  return false;
}
/** Each building as a box one can point at: its middle, half its size, and how it is turned. */
const BOXES = BUILDINGS.map((b) => {
  const w = Math.max(b.w, b.kind === "place" ? 6 : 1);
  const d = Math.max(b.d, b.kind === "place" ? 6 : 1);
  return { id: b.id, x: b.x, y: b.y + b.high / 2, z: b.z, hw: w / 2, hh: b.high / 2, hd: d / 2, c: Math.cos(b.face), s: Math.sin(b.face), place: b.kind === "place" };
});
type Box3 = (typeof BOXES)[number];
/** How far along a line of sight it enters a box, or null. */
function through(b: Box3, ray: THREE.Ray, far: number): number | null {
  const o = ray.origin;
  const v = ray.direction;
  const [px, py, pz] = [o.x - b.x, o.y - b.y, o.z - b.z];
  const lo = [b.c * px - b.s * pz, py, b.s * px + b.c * pz];
  const ld = [b.c * v.x - b.s * v.z, v.y, b.s * v.x + b.c * v.z];
  const half = [b.hw, b.hh, b.hd];
  let t0 = 0;
  let t1 = far;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-9) {
      if (Math.abs(lo[i]) > half[i]) return null;
      continue;
    }
    let a = (-half[i] - lo[i]) / ld[i];
    let c = (half[i] - lo[i]) / ld[i];
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, c);
    if (t0 > t1) return null;
  }
  return t0 > far ? null : t0;
}
/** The same boxes with their roofs: eaves a little wider than the walls, the ridge as high again as half the walls. */
const ROOFED: Box3[] = BOXES.filter((b) => !b.place).map((b) => ({ ...b, hw: b.hw + 0.5, hd: b.hd + 0.5, hh: b.hh * 1.45 + 0.6, y: b.y + b.hh * 0.45 + 0.6 }));
/** The houses and tall ones that stand between the eye and these points, but not the one looked at. */
export function blockers(eye: THREE.Vector3, targets: readonly THREE.Vector3[], not: string, parts = false): string[] {
  const out = new Set<string>();
  const ray = new THREE.Ray();
  for (const t of targets) {
    ray.origin.copy(eye);
    ray.direction.subVectors(t, eye);
    const far = ray.direction.length();
    ray.direction.normalize();
    for (const b of ROOFED) if (b.id !== not && through(b, ray, far - 0.3) !== null) out.add(b.id);
    // The open place's own parts stand round it (the High Keep's towers): they fold out of the way as houses do.
    if (parts) for (const b of BOXES) if (b.place && b.id.startsWith(`${not}-`) && through(b, ray, far - 0.3) !== null) out.add(b.id);
  }
  return [...out];
}
/** The building under a line of sight, the nearest one hit; places only where no house is nearer. */
export function pick(ray: THREE.Ray, far = Infinity, not = ""): { id: string; at: number } | null {
  let best: { id: string; at: number } | null = null;
  for (const b of BOXES) {
    if (b.id === not) continue;
    const t = through(b, ray, far);
    if (t === null) continue;
    // A place is wide and low inside its ring: a house in front of it wins.
    const at = t + (b.place ? 2 : 0);
    if (!best || at < best.at) best = { id: b.id, at };
  }
  return best;
}

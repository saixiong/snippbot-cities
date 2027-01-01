/**
 * What a visitor sees of every floor of all 770 buildings and places, without a browser: the camera is put where the
 * page puts it for one floor (mount.ts: `alone`, `face(0.5, tilt())`, `fit`, the panel and the list of floors at the
 * sides) and the walls are cut as the card cuts them (shell.ts `gone`, alone.ts `move`). Asked of each floor:
 *   - wall: rays from the eye to the floor, a metre over it all over, meet nothing of the outside that is still drawn;
 *   - off: the floor's outline, at its feet and at head height, is within the part of the picture left free.
 * `SKY_SIGHT_EVERY=10` looks at every tenth; `SKY_SIGHT_ONLY=id,id` at those. The browser tour (dev/sky-rooms-tour.mjs)
 * goes through those that fail and a hundred by lot.
 */
import * as THREE from "three";
import { expect, test } from "vitest";
import { Inside, THICK, type Storey } from "../src/sky/inside";
import { shellOf } from "../src/sky/shell";
import type { Level } from "../src/sky/levels";
import { depth } from "../src/sky/shape";
import { asked, bodyOf, IDS, levels, mats } from "./model";

/** The canvas at 1280 x 800 under the page's bar, and what covers it inside a house of many floors (SkyView). */
const [W, H] = [1280, 695];
const INSET = { left: 200, right: 385 + 20, top: 10, bottom: 10 };
const FOV = 30;
const TAN = Math.tan((FOV * Math.PI) / 360);
const EDGES = 48;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
type P2 = [number, number];
const sides = (all: readonly P2[]) =>
  [0, 1].flatMap((i) => [Math.min(...all.map((p) => p[i])), Math.max(...all.map((p) => p[i]))]);
const areaOf = (l: readonly P2[]) =>
  l.reduce((a, [x, z], i) => {
    const [u, v] = l[(i + 1) % l.length];
    return a + (x * v - u * z) / 2;
  }, 0);

interface Shell {
  pos: Float32Array;
  nor: Float32Array;
  away: Float32Array;
  n: number;
}
const shellOfId = (id: string, lv: readonly Level[]): Shell => {
  const all = [...shellOf(bodyOf(id), lv).values()];
  const n = all.reduce((a, g) => a + g.getAttribute("position").count, 0);
  const out = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), away: new Float32Array(n * 3), n: n / 3 };
  let at = 0;
  for (const g of all) {
    out.pos.set(g.getAttribute("position").array as Float32Array, at * 3);
    out.nor.set(g.getAttribute("normal").array as Float32Array, at * 3);
    out.away.set(g.getAttribute("away").array as Float32Array, at * 3);
    at += g.getAttribute("position").count;
  }
  return out;
};

/** One floor looked at as the page does, everything in the building's own frame (its foot, its front to +z). */
function view(id: string, it: Inside, lv: readonly Level[], sh: Shell, i: number) {
  const s = it.storeys[i];
  const k = it.k;
  const lift = 0.008;
  const local = (x: number, y: number, z: number) => new THREE.Vector3(x * k, lift + y * k, z * k);
  const [x0, x1, z0, z1] = sides(s.outline.flat());
  const allOpen = it.storeys.every((x) => x.open);
  // The frame: the floor by itself (lidded), or the whole of what has no walls.
  let at: THREE.Vector3;
  let r: number;
  let h: number;
  const box = new THREE.Box3();
  for (let n = 0; n < sh.n * 3; n++) box.expandByPoint(new THREE.Vector3(sh.pos[n * 3], sh.pos[n * 3 + 1], sh.pos[n * 3 + 2]));
  if (allOpen) {
    const c = box.getCenter(new THREE.Vector3());
    r = (Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2) * 0.86;
    h = box.max.y - box.min.y;
    at = c.setY(box.min.y + h * 0.46);
  } else {
    at = local((x0 + x1) / 2, s.y + s.h * 0.24, (z0 + z1) / 2);
    r = (Math.hypot(x1 - x0, z1 - z0) / 2) * 0.92 * k;
    h = s.h * k;
  }
  const pitch = 0.62;
  const yaw = 0.5;
  const u = { w: W - INSET.left - INSET.right, h: H - INSET.top - INSET.bottom };
  const high = h * Math.cos(pitch) + r * 1.7 * Math.sin(pitch);
  const far = Math.max((r * 2.15 * H) / (u.w * 2 * TAN), (high * 1.14 * H) / (u.h * 2 * TAN)) + r * 0.5;
  const cam = new THREE.PerspectiveCamera(FOV, W / H, far * 0.02, far * 10);
  cam.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(far).add(at);
  cam.lookAt(at);
  cam.setViewOffset(W, H, (INSET.right - INSET.left) / 2, (INSET.bottom - INSET.top) / 2, W, H);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  // What the card is told (alone.ts `move` and `around`, inside the building's frame).
  const last = lv[lv.length - 1];
  const next = it.storeys[i + 1];
  const lid = allOpen ? Infinity : Math.min(s.y + s.h, (next?.y ?? Infinity) - THICK) * k;
  const seenX = (s.y + s.h * 0.07) * k;
  const seenY = s.open || allOpen ? 0 : 0.97;
  let rings: P2[][] = s.outline.map((l) => (areaOf(l) < 0 ? [...l].reverse() : l));
  const many = () => rings.reduce((a, l) => a + l.length, 0);
  const ends = (l: P2[]) => {
    const [a, b, c, d] = sides(l);
    return [[a, c], [b, c], [b, d], [a, d]] as P2[];
  };
  if (many() > EDGES) rings = rings.map(ends);
  if (many() > EDGES) rings = [...rings].sort((a, b) => Math.abs(areaOf(b)) - Math.abs(areaOf(a))).slice(0, EDGES / 4);
  const edges = rings.flatMap((l) => l.map((p, n) => [p[0] * k, p[1] * k, l[(n + 1) % l.length][0] * k, l[(n + 1) % l.length][1] * k]));
  const mid: P2 = [((x0 + x1) / 2) * k, ((z0 + z1) / 2) * k];
  const foot = lv[0].y;
  const roof = last.y + last.h;
  const floors = [...lv.map((l) => l.y), roof];
  const rootC = box.getCenter(new THREE.Vector3());
  const eyeDir = new THREE.Vector2(cam.position.x - rootC.x, cam.position.z - rootC.z).normalize();
  const E = cam.position;
  const before = (x: number, y: number, z: number, az: number) => {
    if (az < 0.1 || seenY <= 0 || y < seenX || E.y <= y) return false;
    const f = (E.y - seenX) / (E.y - y);
    let px = E.x + (x - E.x) * f;
    let pz = E.z + (z - E.z) * f;
    px = mid[0] + (px - mid[0]) / seenY;
    pz = mid[1] + (pz - mid[1]) / seenY;
    let n = 0;
    for (const e of edges) {
      if (e[1] > pz === e[3] > pz) continue;
      if (px < e[0] + ((pz - e[1]) * (e[2] - e[0])) / (e[3] - e[1])) n += e[3] > e[1] ? 1 : -1;
    }
    return n !== 0;
  };
  const floorAt = (y: number) => {
    let n = 0;
    for (let j = 0; j < floors.length - 1; j++) if (y >= floors[j] - 0.001) n = j;
    return n;
  };
  /** shell.ts `gone`, at a point of a triangle. */
  const gone = (x: number, y: number, z: number, t: number, back: boolean, ny: number) => {
    const a = [sh.away[t * 9], sh.away[t * 9 + 1], sh.away[t * 9 + 2]];
    if (y > lid - 0.02 || before(x, y, z, a[2])) return true;
    if (a[2] > 0.1 && seenY > 0.5 && back && Math.abs(ny) > 0.98) return true;
    if (a[2] < 0.5) return false;
    if (y < foot - 0.05 || y > roof || y < foot) return false;
    if (a[2] > 1.5) return a[0] * eyeDir.x + a[1] * eyeDir.y > 0.12;
    const l = Math.hypot(E.x - x, E.z - z) || 1;
    const d = (a[0] * (E.x - x) + a[1] * (E.z - z)) / l;
    if (d <= 0) return false;
    const n = floorAt(y);
    return y - floors[n] > (floors[n + 1] - floors[n]) * (1 - smooth(0, 0.25, d));
  };
  // Rays to the floor, a metre over it, every metre where one can stand.
  let hid = 0;
  let all = 0;
  const g = s.grid;
  const dir = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const pv = new THREE.Vector3();
  const tv = new THREE.Vector3();
  const qv = new THREE.Vector3();
  const nv = new THREE.Vector3();
  let worst = null as P2 | null;
  g.each((x, z, n) => {
    const [ci, cj] = [n % g.nx, Math.floor(n / g.nx)];
    if (!g.ok[n] || ci % 4 || cj % 4) return;
    // Where one stands: not against the wall, where the card leaves a hand's breadth of it.
    if (!s.outline.some((l) => depth(l, x, z) > 0.9)) return;
    all++;
    const p = local(x, s.y + 1.0, z);
    dir.copy(p).sub(E);
    const long = dir.length();
    dir.normalize();
    for (let t = 0; t < sh.n; t++) {
      const o = t * 9;
      const ax = sh.pos[o], ay = sh.pos[o + 1], az = sh.pos[o + 2];
      e1.set(sh.pos[o + 3] - ax, sh.pos[o + 4] - ay, sh.pos[o + 5] - az);
      e2.set(sh.pos[o + 6] - ax, sh.pos[o + 7] - ay, sh.pos[o + 8] - az);
      pv.crossVectors(dir, e2);
      const det = e1.dot(pv);
      if (Math.abs(det) < 1e-9) continue;
      const inv = 1 / det;
      tv.set(E.x - ax, E.y - ay, E.z - az);
      const uu = tv.dot(pv) * inv;
      if (uu < 0 || uu > 1) continue;
      qv.crossVectors(tv, e1);
      const vv = dir.dot(qv) * inv;
      if (vv < 0 || uu + vv > 1) continue;
      const d = e2.dot(qv) * inv;
      if (d <= 0 || d >= long - 0.05) continue;
      const hx = E.x + dir.x * d, hy = E.y + dir.y * d, hz = E.z + dir.z * d;
      nv.crossVectors(e1, e2).normalize();
      const back = nv.dot(dir) > 0;
      if (gone(hx, hy, hz, t, back, nv.y)) continue;
      hid++;
      worst ??= [x, z];
      if (process.env.SKY_SIGHT_WHY && hid < 6)
        console.log(id, i, "to", x.toFixed(1), z.toFixed(1), "hit", [hx, hy, hz].map((v) => v.toFixed(2)).join(","), "away", [sh.away[o], sh.away[o + 1], sh.away[o + 2]].map((v) => v.toFixed(2)).join(","), "n", [nv.x, nv.y, nv.z].map((v) => v.toFixed(2)).join(","), "lid", lid.toFixed(2), "seen", seenX.toFixed(2), "eye", [E.x, E.y, E.z].map((v) => v.toFixed(1)).join(","));
      return;
    }
  });
  // The outline on the screen, at the feet and at head height.
  const free = { l: INSET.left, r: W - INSET.right, t: INSET.top, b: H - INSET.bottom };
  let off = 0;
  const xs: number[] = [];
  for (const l of s.outline)
    for (const [x, z] of l)
      for (const up of [0, 1.8]) {
        const q = local(x, s.y + up, z).project(cam);
        const sx = (q.x * 0.5 + 0.5) * W;
        const sy = (0.5 - q.y * 0.5) * H;
        xs.push(sx);
        off = Math.max(off, free.l - sx, sx - free.r, free.t - sy, sy - free.b);
      }
  return { hid: all ? hid / all : 0, rays: all, off, wide: (Math.max(...xs) - Math.min(...xs)) / (free.r - free.l), worst };
}

/**
 * Looked at in the browser (run/high-skerry/rooms/t2) and left as they are, with the reason:
 */
const SEEN_SO: Record<string, string> = {
  // Its golden rings turn over the floor: they are the orrery, and its people are seen between them.
  "orrery 0": "rings",
  // The terraces step down toward the eye; the parapet of the top one hides a strip at its edge.
  "gardens 2": "parapet",
};
test("every floor of all 770 can be seen: no wall before it, nothing of it off the picture", () => {
  const some = Number(process.env.SKY_SIGHT_EVERY ?? 1);
  const only = process.env.SKY_SIGHT_ONLY?.split(",");
  const bad: Record<string, string[]> = { wall: [], off: [] };
  let floors = 0;
  const rows: string[] = [];
  for (const id of IDS.filter((x, i) => (only ? only.includes(x) : i % some === 0))) {
    const lv = levels(id);
    const it = new Inside({ ...asked(id), what: "", now: "", owner: "", people: [] }, mats, lv);
    while (!it.ready) it.build();
    const sh = shellOfId(id, lv);
    it.storeys.forEach((s: Storey, i) => {
      floors++;
      const v = view(id, it, lv, sh, i);
      rows.push(`${id} ${i} hid ${(v.hid * 100).toFixed(0)}% off ${v.off.toFixed(0)} wide ${(v.wide * 100).toFixed(0)}%`);
      if (v.hid > 0.1 && !SEEN_SO[`${id} ${i}`]) bad.wall.push(`${id} ${i} (${s.use}): ${(v.hid * 100).toFixed(0)}% of ${v.rays} hidden, first at ${(v.worst ?? [0, 0]).map((x) => x.toFixed(1))}`);
      if (v.off > 6) bad.off.push(`${id} ${i} (${s.use}): ${v.off.toFixed(0)} px off the picture`);
    });
    it.destroy();
  }
  console.log(`${floors} floors`, Object.fromEntries(Object.entries(bad).map(([k, v]) => [k, v.length])));
  if (process.env.SKY_SIGHT_ROWS) console.log(rows.join("\n"));
  for (const [k, v] of Object.entries(bad)) bad[k] = v.slice(0, 15).concat(v.length > 15 ? [`... ${v.length}`] : []);
  expect(bad).toEqual({ wall: [], off: [] });
}, 1_800_000);

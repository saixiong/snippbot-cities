// A3 (Exterior after zooming into an open house: how high the drawn eye flies) and A4 (how near the
// wheel comes in streets and at places). Prints; make the numbers expectations when you take it into tests/.
// On 77ae651d9: A3 71 of 71 soar; A4 street 89 of 706 stop at 17.5 or more, places 5 of 34. On 05ca2129e: 0, 2 and 0.
import { expect, it } from "vitest";
import * as THREE from "three";
import { Steer } from "../src/hold/page/steer";
import { boxes, solidAlong, type Box } from "../src/hold/page/world";
import { ground } from "../src/hold/land";
type P3 = [number, number, number];
it("r29", async () => {
  const all: Box[] = await boxes();
  let open: string | null = null;
  const d: any = { open: (id: string | null) => { open = id; } };
  const solid = (o: THREE.Vector3, dir: THREE.Vector3, far: number) => (solidAlong as any)(ground, all, o, dir, far, undefined, new Set(open ? [open] : []));
  const next = (s: any, eye: THREE.Vector3) => (s.goal ? s.goal(eye) : new THREE.Vector3(...(s.want.eye as P3)));
  const dist = (s: any) => new THREE.Vector3(...(s.want.eye as P3)).distanceTo(new THREE.Vector3(...(s.want.to as P3)));
  const worst: [string, number, number, number][] = [];
  const houses = all.filter((b) => b.kind === "house" && b.high > 4);
  for (const b of houses.filter((_, i) => i % 10 === 0)) {
    const s: any = new Steer(all, { ...d, aim: (_: string, f: any) => (f === "out" ? null : { eye: [b.x + 5, b.y + b.high + 6, b.z], to: [b.x, b.y + b.high * 0.6, b.z] }) }, () => {}, undefined, solid);
    s.show(b.id, "all");
    const eye = new THREE.Vector3(...(s.want.eye as P3));
    for (let i = 0; i < 40; i++) s.turn(0, 0, Math.exp(-0.12));
    for (let i = 0; i < 300; i++) eye.lerp(next(s, eye), 0.05);
    const y0 = eye.y;
    s.exterior();
    let top = -Infinity;
    for (let i = 0; i < 600; i++) { eye.lerp(next(s, eye), 0.05); top = Math.max(top, eye.y); }
    worst.push([b.id, +y0.toFixed(1), +s.want.eye[1].toFixed(1), +top.toFixed(1)]);
  }
  const soar = worst.filter((w) => w[3] > Math.max(w[1], w[2]) + 60);
  console.log("A3 houses", worst.length, "soaring over 60 above both ends", soar.length, JSON.stringify(soar.slice(0, 4)));
  expect(worst.length).toBeGreaterThan(60);
  expect(soar).toEqual([]);
  for (const kind of ["place", "house"]) {
    const near: number[] = [];
    for (const b of all.filter((x) => x.kind === kind)) {
      const s: any = new Steer(all, d, () => {}, undefined, solid);
      s.focus(b.id);
      for (let i = 0; i < 40; i++) s.turn(0, 0, Math.exp(-0.12));
      near.push(dist(s));
    }
    near.sort((a, b) => a - b);
    console.log("A4", kind, near.length, "median", near[near.length >> 1].toFixed(1), "17.5 or more", near.filter((x) => x >= 17.5).length);
    if (kind === "place") expect(near.filter((x) => x >= 17.5).length).toBe(0);
    expect(near[near.length >> 1]).toBeLessThan(7);
  }
  const st: number[] = [];
  let faced = 0;
  for (const b of houses) {
    const [x, z] = [b.x + Math.sin(b.face) * (b.d / 2 + 4), b.z + Math.cos(b.face) * (b.d / 2 + 4)];
    const y = ground(x, z) + 1;
    const s: any = new Steer(all, d, () => {}, undefined, solid);
    s.want = { eye: [x + Math.sin(b.face) * 20, y + 24, z + Math.cos(b.face) * 20], to: [x, y, z] };
    const e0 = new THREE.Vector3(...(s.want.eye as P3));
    for (let i = 0; i < 40; i++) s.turn(0, 0, Math.exp(-0.12));
    st.push(dist(s));
    if (dist(s) >= 17.5) {
      // Only where something steep stands in the line of sight before the street.
      const t = new THREE.Vector3(x, y, z);
      const far = t.distanceTo(e0);
      const h = solid(e0, t.clone().sub(e0).normalize(), far);
      if (h !== null && h < far - 1) faced++;
    }
  }
  st.sort((a, b) => a - b);
  console.log("A4 street", st.length, "median", st[st.length >> 1].toFixed(1), "17.5 or more", st.filter((x) => x >= 17.5).length, "of them faced", faced);
  expect(faced).toBe(st.filter((x) => x >= 17.5).length);
  expect(st.filter((x) => x >= 17.5).length).toBeLessThan(40);
}, 120000);

/**
 * Audit (lane audit): every rotor of a flying boat must push the air DOWN as it turns, or that side of the boat is pushed
 * into the ground. The blades are a little pitched; a rotor that turns the other way round needs mirrored blades.
 * The push of a thin plate moving with speed v is along its normal by (v·n); summed over a rotor's blades, its upward
 * part must be negative (air goes down, the boat goes up).
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Flyers } from "../src/hold/flyers";
import { Kit } from "../src/hold/kit";

type Rotor = { lean: THREE.Object3D; spin: THREE.Object3D; s: number };
/** A body that keeps what it was drawn with. */
const make = (draw: (k: Kit) => void) => {
  const k = new Kit();
  draw(k);
  const g = new THREE.Group();
  g.userData.kit = k;
  return g;
};
/** Air pushed upward by blades (positions in the rotor's own frame, three corners a face) turning about +y with `way` = ±1. */
export const airUp = (pos: readonly number[], way: number) => {
  let up = 0;
  for (let i = 0; i + 8 < pos.length; i += 9) {
    const [a, b, c] = [0, 3, 6].map((o) => [pos[i + o], pos[i + o + 1], pos[i + o + 2]]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n) || 1;
    const m = [(a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3];
    // speed of the middle of the face about +y: ω × r
    const v = [way * m[1], 0, -way * m[0]];
    up += ((v[0] * n[0] + v[2] * n[2]) * n[1]) / l;
  }
  return up;
};
const blades = (r: Rotor) => (r.spin.userData.kit as Kit).parts.get("plain")!.pos;

describe("audit: flying boats' rotors", () => {
  it("the measure itself: mirrored blades turning the other way push the same way", () => {
    const f = new Flyers(make);
    const r = (f as unknown as { boats: { rotors: Rotor[] }[] }).boats[0].rotors[0];
    const p = blades(r);
    const mirrored = p.map((v, i) => (i % 3 === 0 ? -v : v));
    expect(Math.sign(airUp(mirrored, -1))).toBe(Math.sign(airUp(p, 1)));
    expect(airUp(p, 1)).not.toBe(0);
  });
  it("every rotor pushes the air down while the boat rises", () => {
    const f = new Flyers(make);
    const boats = (f as unknown as { boats: { rotors: Rotor[] }[] }).boats;
    // Into the boats' rounds until each has turned its rotors at full speed for a while.
    for (let t = 0; t < 90; t += 0.5) f.move(0.5);
    const bad: string[] = [];
    let seen = 0;
    boats.forEach((b, i) =>
      b.rotors.forEach((r, j) => {
        const was = r.spin.rotation.y;
        f.move(0.01);
        const way = Math.sign(r.spin.rotation.y - was);
        if (way === 0) return;
        seen++;
        const up = airUp(blades(r), way);
        if (up >= 0) bad.push(`boat ${i} rotor ${j} (${r.s < 0 ? "left" : "right"} wing) pushes the air up: ${up.toFixed(4)}`);
      }),
    );
    expect(seen).toBeGreaterThanOrEqual(8);
    expect(bad).toEqual([]);
  });
});

/** How big the drawn city is, and how long it takes to mark what stands in the way. */
import { expect, it } from "vitest";
import * as THREE from "three";
import { castle, houses, nobles, rock, streets, wall } from "../src/sky/city";
import { Kit } from "../src/sky/kit";
import type { Stuffs } from "../src/sky/stuff";
import { track } from "../src/sky/train";
import { around, wonders } from "../src/sky/wonders";
import { Taken, WIDE } from "../src/sky/folk/errands-floor";

const mats = new Proxy({} as Stuffs, { get: () => new THREE.MeshBasicMaterial() });
it("measures", () => {
  let t = performance.now();
  const k = new Kit();
  for (const draw of [rock, houses, wall, nobles, castle, streets, track]) draw(k);
  wonders(k, mats);
  around(k, mats);
  const built = performance.now() - t;
  let tris = 0;
  for (const p of k.parts.values()) tris += p.pos.length / 9;
  t = performance.now();
  const taken = new Taken();
  taken.floors(0, WIDE);
  taken.cliffs();
  const floor = performance.now() - t;
  t = performance.now();
  taken.draw([...k.parts.values()].map((p) => p.pos));
  const marked = performance.now() - t;
  let blocked = 0;
  for (let n = 0; n < WIDE * WIDE; n++) if (taken.blocked(n)) blocked++;
  console.log(
    `kit ${built.toFixed(0)} ms, ${tris} triangles; floor ${floor.toFixed(0)} ms; marked ${marked.toFixed(0)} ms; ${blocked} of ${WIDE * WIDE} blocked`,
  );
  expect(tris).toBeGreaterThan(1000);
}, 300_000);

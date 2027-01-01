/**
 * Audit (lane audit): the goods lift's cage and tank go up and down the cliff through nothing. The cage (1.7 wide,
 * 1.5 deep, 2.5 high to its hook) and the tank (r 0.42, 1.6 high) are swept from the foot to the top: lines up their
 * edges and across them every 0.25 of the rise must meet nothing the city draws, except the lift's own frame.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BOTTOM, Lift, TOP } from "../src/hold/lift";
import { terrain } from "../src/hold/rock";
import { weather } from "../src/hold/stuff";
import { solidCity } from "./hold-solid";

const city = solidCity();
city.addGroup("mountain", terrain(weather()));
const lift = new Lift(() => new THREE.Group());
lift.group.updateMatrixWorld(true);
const w = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(lift.group.matrixWorld).toArray();

/** Boxes in the lift's own frame (x along the cliff, z out from it): what the moving parts take, at a height of the cage. */
const bodies = (cage: number, shrink = 0.06) => {
  const tank = BOTTOM + TOP - cage;
  const r = 0.42 - shrink;
  return [
    { name: "cage", x0: -0.85 + shrink, x1: 0.85 - shrink, z0: 1.55 - 0.75 + shrink, z1: 1.55 + 0.75 - shrink, y0: cage + 0.1, y1: cage + 2.4 },
    { name: "tank", x0: 1.56 - r, x1: 1.56 + r, z0: 1.55 - r, z1: 1.55 + r, y0: tank + 0.05, y1: tank + 1.25 },
  ];
};
/** What a moving part meets at a height of the cage: lines along its four upright edges and across its middle. */
export const sweptHits = (cage: number, shift = 0): string[] => {
  const out: string[] = [];
  for (const b of bodies(cage)) {
    const [z0, z1] = [b.z0 - shift, b.z1 - shift];
    const lines: [number[], number[]][] = [
      ...[b.x0, b.x1].flatMap((x) => [z0, z1].map((z): [number[], number[]] => [w(x, b.y0, z), w(x, b.y1, z)])),
      [w(b.x0, (b.y0 + b.y1) / 2, z0), w(b.x1, (b.y0 + b.y1) / 2, z0)],
      [w((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, z0), w((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, z1)],
    ];
    for (const [a, c] of lines) {
      const hit = city.meets(a, c).filter((h) => h.what !== "liftFrame" && h.stuff !== "glow" && h.stuff !== "water")[0];
      if (hit) out.push(`${b.name} meets ${hit.what} ${hit.stuff} with the cage at ${cage.toFixed(2)}`);
    }
  }
  return out;
};

describe("audit: the goods lift's way up the cliff", () => {
  it("cage and tank pass through nothing from the foot to the top", () => {
    const bad = new Set<string>();
    for (let y = BOTTOM; y <= TOP + 1e-6; y += 0.25) for (const s of sweptHits(y)) bad.add(s);
    expect([...bad].slice(0, 20)).toEqual([]);
  });
  it("planted: the same lift a unit nearer the cliff scrapes the rock", () => {
    const bad = new Set<string>();
    for (let y = BOTTOM; y <= TOP + 1e-6; y += 0.25) for (const s of sweptHits(y, 1.0)) bad.add(s);
    expect(bad.size).toBeGreaterThan(0);
  });
});

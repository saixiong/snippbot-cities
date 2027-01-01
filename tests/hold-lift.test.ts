import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BOTTOM, cageAt, Lift, LIFT_ROUND, TOP } from "../src/hold/lift";
import { solidCity } from "./hold-solid";

const make = () => new THREE.Group();
type Parts = { cage: THREE.Object3D; tank: THREE.Object3D; pulley: THREE.Object3D };
/** Faults of the lift at every moment of a round: rope, pulley, cage and tank. */
const faults = (lift: Lift, sign = 1) => {
  const p = lift as unknown as Parts;
  const out: string[] = [];
  let was = p.cage.position.y;
  let turned = p.pulley.rotation.z;
  for (let t = 0.25; t <= LIFT_ROUND; t += 0.25) {
    lift.move(0.25);
    const [c, k] = [p.cage.position, p.tank.position];
    if (Math.abs(c.y + k.y - (BOTTOM + TOP)) > 1e-6) out.push(`rope: cage ${c.y.toFixed(2)} and tank ${k.y.toFixed(2)} at ${t}`);
    // The pulley's left rim, where the rope goes down to the cage, moves up as far as the cage does.
    const rim = -(p.pulley.rotation.z - turned) * sign * 0.78;
    if (Math.abs(rim - (c.y - was)) > 1e-6) out.push(`pulley turns ${rim.toFixed(3)} for the cage's ${(c.y - was).toFixed(3)} at ${t}`);
    // Cage (half 0.85 wide, at x 0) and tank (r 0.42, at x 1.56) never in one another.
    if (Math.abs(k.x - c.x) < 0.85 + 0.42 && Math.abs(k.y - c.y) < 2.2) out.push(`tank in the cage at ${t}`);
    [was, turned] = [c.y, p.pulley.rotation.z];
  }
  return out;
};
describe("the goods lift", () => {
  it("is one rope over one pulley: the cage goes up as the tank goes down, and the pulley turns with them", () => {
    expect(faults(new Lift(make))).toEqual([]);
    // Planted: a pulley that turns the wrong way, and a tank moved into the cage's way.
    expect(faults(new Lift(make), -1).length).toBeGreaterThan(0);
    const l = new Lift(make);
    const tank = (l as unknown as Parts).tank;
    const move = l.move.bind(l);
    l.move = (dt) => (move(dt), void (tank.position.x = 0.5));
    expect(faults(l).join()).toContain("tank in the cage");
  });
  it("stands on its foot and stops level with the deck through the wall", () => {
    const city = solidCity();
    const l = new Lift(make);
    l.group.updateMatrixWorld(true);
    const at = (t: number) => {
      l.move(t - l.t);
      l.group.updateMatrixWorld(true);
      return l.where();
    };
    const low = at(1);
    expect(cageAt(1).y).toBe(BOTTOM);
    // How far the cage's floor, at a height, is from what it stands on.
    const gap = (y: number) => {
      const g = city.under(low[0], low[2], y + 0.3, y - 1.5);
      return g ? Math.abs(g.y - (y - 0.05)) : Infinity;
    };
    expect(gap(low[1])).toBeLessThan(0.2);
    const high = at(LIFT_ROUND / 2 + 1);
    expect(cageAt(LIFT_ROUND / 2 + 1).y).toBe(TOP);
    // The deck's end, a step in from the cage, is at the cage's floor.
    const d = new THREE.Vector3(0, high[1], 1.55 - 1.1).applyMatrix4(l.group.matrixWorld);
    const deck = city.under(d.x, d.z, high[1] + 0.3, high[1] - 1);
    expect(deck && Math.abs(deck.y - high[1])).toBeLessThan(0.05);
    // Planted: a cage stopping a unit over its foot is seen.
    expect(gap(low[1] + 1)).toBeGreaterThan(0.2);
  });
});

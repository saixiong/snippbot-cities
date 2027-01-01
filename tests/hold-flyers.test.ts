import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { deckAt, Flyers, pose, ROUND, WINGS } from "../src/hold/flyers";
import { DECKS } from "../src/hold/upper";
import { solidCity } from "./hold-solid";

const make = () => new THREE.Group();
/** Where a flying boat's body passes through something drawn, between two moments. */
const through = (i: number, sink = 0) => {
  const city = solidCity();
  const bad: string[] = [];
  const span = WINGS[1].tip + WINGS[1].r;
  for (let t = 0; t < ROUND; t += 0.5) {
    const [a, b] = [pose(i, t), pose(i, t + 0.5)];
    if (!a.seen || !b.seen) continue;
    // Over its own deck it stands on the deck: from a little over it.
    const lift = a.stage === "stand" ? 0.5 : 0;
    for (const s of [-1, 0, 1]) {
      const side = (p: typeof a): number[] => [p.p[0] + Math.cos(p.yaw) * s * span, p.p[1] + 0.9 + lift - sink, p.p[2] - Math.sin(p.yaw) * s * span];
      const hit = city.meets(side(a), side(b))[0];
      if (hit) bad.push(`deck ${i} ${a.stage} at ${t}s: ${hit.what} ${hit.stuff}`);
    }
  }
  return bad;
};
describe("flying boats", () => {
  it("stand on their decks and come and go smoothly", () => {
    for (let i = 0; i < DECKS.length; i++) {
      const { p } = deckAt(i);
      let was = pose(i, 0);
      let stood = 0;
      for (let t = 0.25; t < ROUND; t += 0.25) {
        const q = pose(i, t);
        if (q.stage === "stand") (stood++, expect(q.p).toEqual(p));
        if (q.seen && was.seen) {
          expect(Math.hypot(q.p[0] - was.p[0], q.p[1] - was.p[1], q.p[2] - was.p[2]), `deck ${i} ${q.stage} at ${t}s`).toBeLessThan(8);
          expect(Math.abs(Math.atan2(Math.sin(q.yaw - was.yaw), Math.cos(q.yaw - was.yaw))), `deck ${i} ${q.stage} at ${t}s`).toBeLessThan(0.3);
        }
        was = q;
      }
      expect(stood * 0.25).toBeGreaterThan(40);
    }
  });
  it("fly through nothing", () => {
    for (let i = 0; i < DECKS.length; i++) expect(through(i)).toEqual([]);
    // Planted: the same ways twenty units lower go into the city.
    expect(through(0, 20).length).toBeGreaterThan(0);
  }, 120000);
  it("turn their rotors against each other, as two mirrored bevels on one shaft must", () => {
    const f = new Flyers(make);
    f.move(1);
    const boat = (f as unknown as { boats: { rotors: { spin: THREE.Object3D; s: number }[] }[] }).boats[0];
    const [left, right] = [boat.rotors.find((r) => r.s === -1)!, boat.rotors.find((r) => r.s === 1)!];
    const sign = (s: number) => Math.sign((s < 0 ? left : right).spin.rotation.y);
    // At deck 0 at time 1 the boat stands; let it rise first.
    for (let t = 0; t < 120; t += 0.5) f.move(0.5);
    expect(sign(-1)).toBe(-sign(1));
    expect(sign(1)).not.toBe(0);
    // Planted: both bevels the same way round, and the check sees it.
    for (const r of boat.rotors) r.s = 1;
    f.move(0.5);
    expect(sign(-1)).toBe(sign(1));
  });
});

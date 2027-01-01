/**
 * Audit (lane audit): faults in Northhold's machines that `faults()` in train.ts does not look for.
 * 1. Two wheels "on one shaft" need an axle that runs from one to the other: each wheel's axle is drawn only between its
 *    own rests, so a gap between the two spans is a wheel turning in mid-air with nothing joining it to its driver.
 * 2. Two toothed wheels in mesh turn at the ratio of their radii, so their teeth must be as far apart on both rims, or the
 *    teeth drift through each other.
 * 3. Sails turn the way the wind pushes them, and stand in front of their tower, into the wind.
 */
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Kit } from "../src/hold/kit";
import { SPOT } from "../src/hold/land";
import { machines, PLACES, run, type Machine } from "../src/hold/places";
import { speeds, teethOf, Train, type Wheel } from "../src/hold/train";

const AX = { x: 0, y: 1, z: 2 } as const;
/** Where along its axis a wheel's axle and body reach: the same numbers train.ts draws with. */
const span = (w: Wheel): [number, number] => {
  const c = w.at[AX[w.axis]];
  const t = w.thick ?? 0.12;
  return [c + Math.min(0, -t, ...w.rests) - 0.14, c + Math.max(0, t, ...w.rests) + 0.14];
};
export const shaftGaps = (all: readonly Wheel[]): string[] =>
  all.flatMap((w) => {
    if (w.from?.how !== "shaft") return [];
    const p = all.find((q) => q.id === w.from!.id);
    if (!p) return [];
    const [a, b] = [span(w), span(p)];
    const gap = Math.max(a[0], b[0]) - Math.min(a[1], b[1]);
    return gap > 0.02 ? [`${w.id} hangs ${gap.toFixed(2)} from ${p.id}, the shaft that should turn it`] : [];
  });
const TOOTHED = new Set(["gear", "lantern"]);
/** what train.ts draws */
const teeth = (w: Wheel) => teethOf(w);
export const toothSlip = (all: readonly Wheel[]): string[] =>
  all.flatMap((w) => {
    if (w.from?.how !== "mesh" || !TOOTHED.has(w.look)) return [];
    const p = all.find((q) => q.id === w.from!.id);
    if (!p || !TOOTHED.has(p.look)) return [];
    const [a, b] = [(2 * Math.PI * w.r) / teeth(w), (2 * Math.PI * p.r) / teeth(p)];
    const off = Math.abs(a / b - 1);
    return off > 0.12 ? [`${w.id} (${teeth(w)} teeth on r ${w.r}) and ${p.id} (${teeth(p)} on r ${p.r}): teeth ${a.toFixed(2)} and ${b.toFixed(2)} apart`] : [];
  });

/** The wind the smoke goes with (sky.ts `plumes`), on the ground plane, as it blows. */
const wind = (): THREE.Vector3 => {
  const src = readFileSync(new URL("../src/hold/sky.ts", import.meta.url), "utf8");
  const m = /p\.xz\+=vec2\(([-\d.]+),([-\d.]+)\)\*life/.exec(src);
  if (!m) throw new Error("the smoke's wind is no longer where this test reads it (sky.ts plumes)");
  return new THREE.Vector3(+m[1], 0, +m[2]).normalize();
};
/** What a place's sails do in the wind: where the wind comes from on them, and which way it pushes them round. */
export const sailFaults = (id: string, wheels: readonly Wheel[], face: number, blow: THREE.Vector3): string[] => {
  const out: string[] = [];
  const v = speeds(wheels);
  const kits = new Map<string, Kit>();
  let n = 0;
  new Train(wheels, (draw) => {
    const k = new Kit();
    draw(k);
    kits.set(wheels[n++].id, k);
    return new THREE.Group();
  });
  for (const w of wheels) {
    if (w.power?.by !== "wind") continue;
    // The wind in the place's own frame, then in the wheel's (whose own z is its axis).
    const W = blow.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -face);
    const seat = new THREE.Object3D();
    if (w.axis === "x") seat.rotation.set(0, Math.PI / 2, 0);
    if (w.axis === "y") seat.rotation.set(-Math.PI / 2, 0, 0);
    seat.updateMatrixWorld();
    const Wl = W.clone().applyQuaternion(seat.quaternion.clone().invert());
    // Its rests are on the tower's side; the wind must come from the other side.
    const restSide = Math.sign(w.rests.reduce((a, b) => a + b, 0));
    if (Wl.z * restSide <= 0) out.push(`${id}/${w.id}: the wind comes onto the back of the sails, through the tower (${Wl.z.toFixed(2)})`);
    // The push of the wind on each face of cloth, along its normal, and the turn that gives about the axis.
    let torque = 0;
    const pos = kits.get(w.id)!.parts.get("plain")?.pos ?? [];
    for (let i = 0; i + 8 < pos.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((o) => new THREE.Vector3(pos[i + o], pos[i + o + 1], pos[i + o + 2]));
      const nrm = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
      const area = nrm.length();
      if (area < 1e-9) continue;
      nrm.divideScalar(area);
      const f = nrm.clone().multiplyScalar(Wl.dot(nrm) * area);
      const mid = a.add(b).add(c).divideScalar(3);
      torque += mid.x * f.y - mid.y * f.x;
    }
    const turn = v.get(w.id) ?? 0;
    if (Math.sign(torque) !== Math.sign(turn)) out.push(`${id}/${w.id}: the wind pushes it round ${torque > 0 ? "+" : "-"}, it turns ${turn > 0 ? "+" : "-"}`);
  }
  return out;
};

const MACHINES = Object.entries(PLACES).filter(([, p]) => p.wheels?.length);

/** Middles of every moving body of a machine that isn't one of its wheels, in the world. */
const movers = (m: Machine): THREE.Vector3[] => {
  m.group.updateMatrixWorld(true);
  const wheels = new Set(m.train.spun.values());
  const out: THREE.Vector3[] = [];
  m.group.traverse((o) => {
    const k = o.userData.kit as Kit | undefined;
    if (!k || wheels.has(o)) return;
    const c = new THREE.Vector3();
    let n = 0;
    for (const part of k.parts.values())
      for (let i = 0; i < part.pos.length; i += 3) (c.x += part.pos[i]), (c.y += part.pos[i + 1]), (c.z += part.pos[i + 2]), n++;
    if (n) out.push(o.localToWorld(c.divideScalar(n)));
  });
  return out;
};
/** What is wrong with a weight's wheel: nothing hangs from its rope that goes down while it turns. */
export const weightStill = (m: Machine, w: Wheel): string[] => {
  if (w.power?.by !== "weight") return [];
  const rope = m.group.localToWorld(new THREE.Vector3(...w.power.at));
  const near = (v: THREE.Vector3) => Math.hypot(v.x - rope.x, v.z - rope.z) < 0.6 && v.y < rope.y;
  run(m, 0, 0);
  const before = movers(m);
  for (let t = 0.25; t <= 2; t += 0.25) run(m, t, 0.25);
  const after = movers(m);
  const fell = before.some((b, i) => near(b) && after[i] && b.y - after[i].y > 0.05);
  return fell ? [] : [`${m.id}/${w.id}: it turns at ${(m.train.speed.get(w.id) ?? 0).toFixed(2)} rad/s, and no weight under its rope at ${rope.toArray().map((v) => v.toFixed(1)).join(",")} goes down`];
};

describe("audit: machines", () => {
  it("there are machines to check", () => expect(MACHINES.length).toBeGreaterThanOrEqual(6));
  it("wheels on one shaft are joined by an axle", () => {
    expect(MACHINES.flatMap(([id, p]) => shaftGaps(p.wheels!).map((s) => `${id}: ${s}`))).toEqual([]);
  });
  it("toothed wheels in mesh have their teeth as far apart", () => {
    expect(MACHINES.flatMap(([id, p]) => toothSlip(p.wheels!).map((s) => `${id}: ${s}`))).toEqual([]);
  });
  it("sails face the wind and turn the way it pushes them", () => {
    const blow = wind();
    const sails = MACHINES.filter(([, p]) => p.wheels!.some((w) => w.power?.by === "wind"));
    expect(sails.length).toBeGreaterThan(0);
    expect(sails.flatMap(([id, p]) => sailFaults(id, p.wheels!, SPOT[id].face, blow))).toEqual([]);
  });
  it("a weight that drives a wheel goes down while the wheel turns", () => {
    const made = machines((draw) => {
      const k = new Kit();
      draw(k);
      const g = new THREE.Group();
      g.userData.kit = k;
      return g;
    });
    const out: string[] = [];
    let weights = 0;
    for (const [id, p] of MACHINES)
      for (const w of p.wheels!) {
        if (w.power?.by !== "weight") continue;
        weights++;
        const m = made.get(id)!;
        out.push(...weightStill(m, w));
      }
    expect(weights).toBeGreaterThan(0);
    expect(out).toEqual([]);
  });
  it("planted: a weight that hangs still is seen, one that sinks is not", () => {
    const make = (draw: (k: Kit) => void) => {
      const k = new Kit();
      draw(k);
      const g = new THREE.Group();
      g.userData.kit = k;
      return g;
    };
    const w: Wheel = { id: "w", at: [0, 5, 0], axis: "z", r: 0.5, look: "drum", power: { by: "weight", at: [-0.5, 5, 0] }, pace: 0.5, rests: [0.3] };
    const machine = (sinks: boolean): Machine => {
      const train = new Train([w], make);
      const group = new THREE.Group();
      group.add(train.group);
      const bag = make((k) => k.box("plain", 0, 0, 0, 0.4, 0.4, 0.4, "#ccc"));
      bag.position.set(-0.5, 2, 0);
      const moves = { group: bag, move: (t: Train) => void (sinks && (bag.position.y = 2 - Math.abs(t.at("w")) * w.r)) };
      group.add(bag);
      return { id: sinks ? "sinks" : "hangs", group, train, moves, on: 1, want: 1 };
    };
    expect(weightStill(machine(true), w)).toEqual([]);
    expect(weightStill(machine(false), w).length).toBe(1);
  });
  it("planted faults are seen", () => {
    const a: Wheel = { id: "a", at: [0, 3, 0], axis: "x", r: 1, look: "gear", power: { by: "beast", round: 1 }, rests: [-0.4, 0.4] };
    const joined: Wheel = { id: "b", at: [0.8, 3, 0], axis: "x", r: 1, look: "gear", from: { id: "a", how: "shaft" }, rests: [0.3] };
    expect(shaftGaps([a, joined])).toEqual([]);
    expect(shaftGaps([a, { ...joined, at: [2.5, 3, 0] }]).length).toBe(1);
    const big: Wheel = { id: "c", at: [0, 3, 2], axis: "x", r: 1.4, look: "gear", from: { id: "a", how: "mesh" }, rests: [0.3] };
    expect(toothSlip([a, big])).toEqual([]);
    // a small wheel clamped to the fewest teeth has them nearer together than its big neighbour
    expect(toothSlip([a, { ...big, r: 0.15 }]).length).toBe(1);
    // Sails looking along +z with their tower behind them (rests at -z), the wind from +z: well; from -z: both faults.
    const sail: Wheel = { id: "s", at: [0, 5, 0], axis: "z", r: 3, look: "sail", power: { by: "wind", pitch: 1 }, rests: [-0.7] };
    const into = sailFaults("t", [sail], 0, new THREE.Vector3(0, 0, -1));
    const behind = sailFaults("t", [sail], 0, new THREE.Vector3(0, 0, 1));
    expect(into).toEqual([]);
    expect(behind.join()).toContain("back of the sails");
    expect(behind.join()).toContain("the wind pushes it round");
    // The other pitch is drawn the other way and turns the other way: also right in a wind from the front.
    expect(sailFaults("t", [{ ...sail, power: { by: "wind", pitch: -1 } }], 0, new THREE.Vector3(0, 0, -1))).toEqual([]);
  });
});

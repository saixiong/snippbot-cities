/**
 * What turns, what turns it, and what holds it: nothing goes against the lava that drives it or the wheel it meets,
 * nothing turns by itself, and nothing stands on air. Triangles are counted too, since all this is drawn sixty times a second.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { P3 } from "../src/deep/base";
import { Kit } from "../src/deep/kit";
import { RUNS, troughNear } from "../src/deep/lava";
import { MACHINES } from "../src/deep/machines";
import {
  at,
  from,
  GANTRY,
  ground,
  hole,
  on,
  rim,
  SPOT,
  under,
  WHEEL,
  WHEELS,
} from "../src/deep/stone";
import { stuffs, weather } from "../src/deep/stuff";
import { NTH, SHAFTS } from "../src/deep/town";
import { Solid } from "./deep-solid";
import {
  angleOf,
  hubOf,
  meeting,
  poseOf,
  type Link,
  type Shaft,
} from "../src/deep/trains";
import {
  gateOf,
  ALSO,
  carriers,
  CITY,
  DRIVES,
  Flow,
  gantry,
  holds,
  LINE,
  LINES,
  wheels,
} from "../src/deep/works";

const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);
/** What the 25 places had before they were rebuilt, and how much more they may have. */
const BUDGET = 87_276 * 1.4;

// ── where things are ─────────────────────────────────────────────────
const inRock = (x: number, y: number, z: number, more = 0.35) => {
  const f = from(x, z);
  return (
    f.d > hole(f.a) - 0.15 &&
    f.d < rim(f.a) + 0.15 &&
    y < ground(x, z) + more &&
    y > under(x, z) - 1
  );
};
const IDS = Object.keys(MACHINES);
const stillOf = (id: string) => {
  const k = new Kit();
  k.folk = NTH[SPOT[id].folk];
  MACHINES[id].machine.still(k);
  return k;
};
/** What moves in a place, where it is after so many seconds. */
const partsOf = (id: string, p: number) =>
  MACHINES[id].machine.parts.map((part) => {
    const k = new Kit();
    part.draw(k);
    const [o, turn] = [new THREE.Group(), new THREE.Group()];
    if (part.axis) turn.quaternion.copy(poseOf(part.axis));
    else turn.rotation.y = part.yaw ?? 0;
    if (part.axis || part.yaw) {
      turn.position.set(...part.at);
      turn.add(o);
    } else o.position.set(...part.at);
    part.move(o, p, p);
    turn.updateMatrixWorld(true);
    o.updateMatrixWorld(true);
    return { k, o, part };
  });
const inCity = (id: string, x: number, y: number, z: number) =>
  on(SPOT[id], x, y, z);
const solids = new Map<string, { solid: Solid; loose: string[] }>();
const solidOf = (id: string) => {
  if (!solids.has(id)) {
    const solid = new Solid();
    solid.add(stillOf(id));
    for (const { k, o } of partsOf(id, 3))
      solid.add(k, (p) => p.applyMatrix4(o.matrixWorld));
    const loose = solid.loose((x, y, z) => inRock(...inCity(id, x, y, z)));
    solids.set(id, { solid, loose });
  }
  return solids.get(id)!;
};

// ── the trains ───────────────────────────────────────────────────────
const TRAINS: [string, readonly Shaft[]][] = [
  ["city", CITY],
  ...IDS.map((id): [string, readonly Shaft[]] => [
    id,
    MACHINES[id].machine.shafts,
  ]),
];
/** How fast a shaft goes round just now. */
const pace = (s: Shaft, p: number) =>
  (angleOf(s, p + 1e-4) - angleOf(s, p - 1e-4)) / 2e-4;
const byLava = TRAINS.flatMap(([where, all]) =>
  all.flatMap((s) =>
    s.link.how === "lava"
      ? [{ where, s, link: s.link as Extract<Link, { how: "lava" }> }]
      : [],
  ),
);

describe("what lava drives", () => {
  it("is both great wheels, and one more in every machine that needs to turn", () => {
    expect(byLava.filter((x) => x.where === "city")).toHaveLength(2);
    expect(byLava.length).toBeGreaterThanOrEqual(14);
    for (const s of CITY) expect(DRIVES[s.id], s.id).toBeDefined();
  });
  it("goes the way the lava pushes it, and is in the lava", () => {
    for (const { where, s, link } of byLava) {
      const name = `${where}: ${s.id}`;
      const torque = V(link.touch)
        .sub(V(s.at))
        .cross(V(link.push))
        .dot(V(s.axis));
      expect(Math.abs(torque), name).toBeGreaterThan(0.5);
      expect(Math.sign(s.rate), name).toBe(Math.sign(torque));
      // The place it is hit at lies on the run, and the run goes that way there.
      const out = (p: readonly number[]): P3 =>
        where === "city" ? [p[0], p[1], p[2]] : inCity(where, p[0], p[1], p[2]);
      const touch = V(out(link.touch));
      const push = V(out(V(link.touch).add(V(link.push)).toArray())).sub(touch);
      const run = RUNS.find((r) => r.id === link.run)!;
      expect(run, `${name} in ${link.run}`).toBeTruthy();
      let best = { off: Infinity, way: 0 };
      for (let i = 0; i + 1 < run.pts.length; i++) {
        const [a, b] = [V(run.pts[i]), V(run.pts[i + 1])];
        const near = new THREE.Line3(a, b).closestPointToPoint(
          touch,
          true,
          new THREE.Vector3(),
        );
        const off = near.distanceTo(touch);
        const way = b.sub(a).normalize().dot(push.clone().normalize());
        if (off < best.off) best = { off, way };
      }
      expect(best.off, name).toBeLessThan(run.wide * 1.35 + 0.1);
      expect(best.way, name).toBeGreaterThan(0.8);
    }
  });
  it("is drawn going that way: the great wheels go down beside the fall, and their full buckets with them", () => {
    const all = wheels(stuffs(weather()));
    WHEELS.forEach((w, n) => {
      const [wheel, full] = all[n].group.children;
      const was = wheel.rotation.z;
      all[n].move(0, 0.5, [1, 1]);
      // At the point of the rim nearest the fall: up or down?
      const down = (wheel.rotation.z - was) * -Math.sign(w.x);
      expect(down, `wheel ${n}`).toBeLessThan(0);
      for (let i = 0; i < 9; i++) {
        all[n].move(0, 0.31, [1, 1]);
        all[n].group.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(full, true);
        const mid = box.getCenter(new THREE.Vector3());
        expect(Math.abs(mid.x), `buckets ${n}`).toBeLessThan(Math.abs(w.x));
      }
    });
  });
});

describe("what drives the great wheels", () => {
  it("is poured into their buckets on the side of the fall, from above", () => {
    const flow = new Flow(weather());
    const [at, own] = ["position", "own"].map((n) =>
      flow.mesh.geometry.getAttribute(n),
    );
    WHEELS.forEach((w, n) => {
      const run = RUNS.findIndex(
        (r) => r.id === `fall to dipper-${n ? "right" : "left"}`,
      );
      // What falls of this run over the wheel's own height: it ends within the buckets, before their middle.
      let [low, x] = [Infinity, 0];
      for (let i = 0; i < at.count; i++) {
        if (own.getZ(i) !== run || own.getW(i) !== 1) continue;
        if (at.getY(i) < w.y + 5) continue;
        if (at.getY(i) < low) [low, x] = [at.getY(i), at.getX(i)];
      }
      const [dx, dy] = [x - w.x, low - w.y];
      expect(Math.hypot(dx, dy), `wheel ${n}`).toBeLessThan(WHEEL + 0.6);
      expect(Math.hypot(dx, dy), `wheel ${n}`).toBeGreaterThan(WHEEL - 2.2);
      expect(dx * -Math.sign(w.x), `wheel ${n}`).toBeGreaterThan(8);
    });
    flow.destroy();
  });
  it("leaves them dark and still when it is shut", () => {
    for (const one of wheels(stuffs(weather())).slice(0, 2)) {
      const [wheel, full] = one.group.children;
      one.move(0, 0.5, [1, 1]);
      expect(full.visible).toBe(true);
      const was = wheel.rotation.z;
      one.move(0, 0.5, [0, 0]);
      expect(full.visible).toBe(false);
      expect(wheel.rotation.z).toBe(was);
    }
  });
});

describe("what turns", () => {
  it("meets what turns it: tooth in tooth, one plane, the same speed the same way", () => {
    let met = 0;
    for (const [where, all] of TRAINS)
      for (const s of all) {
        const { link } = s;
        const name = `${where}: ${s.id}`;
        if (link.how === "lava" || link.how === "under") continue;
        const by = all.find((x) => x.id === link.by)!;
        expect(by, name).toBeTruthy();
        if (link.how === "teeth") {
          const m = meeting(by, link.its, s, link.mine);
          met++;
          expect(m.off, name).toBeLessThan(0.25);
          for (const p of [0.3, 2.1, 5.7]) {
            const a = m.a.clone().multiplyScalar(pace(by, p));
            const b = m.b.clone().multiplyScalar(pace(s, p));
            expect(
              a.distanceTo(b),
              `${name}: ${a.toArray()} ${b.toArray()}`,
            ).toBeLessThan(0.06 * Math.max(0.05, a.length()));
          }
        } else if (link.how === "chain") {
          met++;
          const [i, j] = [by.wheels[link.its], s.wheels[link.mine]];
          const way = V(hubOf(s, j.on)).sub(V(hubOf(by, i.on)));
          expect(Math.abs(V(by.axis).dot(V(s.axis))), name).toBeCloseTo(1, 3);
          expect(Math.abs(way.dot(V(by.axis))), name).toBeLessThan(0.12);
          expect(way.length(), name).toBeGreaterThan(i.r + j.r);
          expect(pace(by, 1) * i.r, name).toBeCloseTo(
            pace(s, 1) * j.r * Math.sign(V(by.axis).dot(V(s.axis))),
            3,
          );
        } else if (link.how === "joint") {
          // End to end, or nearly: a joint bends, but not round a corner.
          const ends = (x: Shaft) => x.span.map((e) => V(hubOf(x, e)));
          const gap = Math.min(
            ...ends(s).flatMap((e) => ends(by).map((f) => e.distanceTo(f))),
          );
          expect(gap, name).toBeLessThan(0.5);
          expect(V(s.axis).dot(V(by.axis)), name).toBeGreaterThan(
            Math.cos(0.44),
          );
          expect(pace(s, 1), name).toBeCloseTo(pace(by, 1), 3);
        }
      }
    expect(met).toBeGreaterThan(45);
  });
  it("agrees with itself where two wheels drive one ring", () => {
    const by = (id: string) => CITY.find((s) => s.id === id)!;
    expect(by("crown").rate).not.toBe(0);
    const m = meeting(by("crown"), 0, by("right foot"), 0);
    const a = m.a.multiplyScalar(by("crown").rate);
    const b = m.b.multiplyScalar(by("right foot").rate);
    expect(ALSO).toEqual([["crown", 0, "right foot", 0]]);
    expect(m.off).toBeLessThan(0.25);
    expect(a.distanceTo(b)).toBeLessThan(0.1 * a.length());
  });
  it("can be followed back to a wheel in the lava", () => {
    for (const [where, all] of TRAINS)
      for (const s of all) {
        let x = s;
        for (let n = 0; "by" in x.link; n++) {
          const { by } = x.link;
          x = all.find((q) => q.id === by)!;
          expect(n, `${where}: ${s.id} goes round in a ring`).toBeLessThan(20);
        }
        // What comes up out of the floor hangs on the street, and the street on the Crown Wheel.
        expect(["lava", "under"], `${where}: ${s.id}`).toContain(x.link.how);
        if (where === "city") expect(x.link.how).toBe("lava");
      }
  });
  it("is on the list, whatever goes round and round", () => {
    const loose: string[] = [];
    for (const id of IDS)
      MACHINES[id].machine.parts.forEach((part, n) => {
        if (part.shaft) return;
        const o = new THREE.Group();
        const was = [0, 0, 0];
        for (let p = 0; p < 120; p += 0.05) {
          part.move(o, p, p);
          const now = [o.rotation.x, o.rotation.y, o.rotation.z];
          if (now.some((v, i) => Math.abs(v - was[i]) > Math.PI * 2)) {
            loose.push(`${id}: part ${n}`);
            return;
          }
        }
      });
    expect(loose).toEqual([]);
  });
  it("hands on to the shafts over the streets, end to end and as fast", () => {
    for (const { turn, to } of LINES) {
      const pts = SHAFTS.find((s) => s.turn === turn)!.pts;
      if (pts.length < 2) continue; // a place stands at its head
      expect(V(pts[0]).distanceTo(V(to)), `${turn}`).toBeLessThan(0.5);
    }
    for (const s of CITY)
      if (s.id.startsWith("line")) expect(s.rate, s.id).toBeCloseTo(LINE, 6);
  });
  it("lets a street go at the clutch: its cone goes on with the riser, and the shaft behind stands", () => {
    const all = wheels(stuffs(weather()));
    const lines = CITY.filter((s) => s.id.startsWith("line"));
    expect(lines.length).toBeGreaterThan(3);
    for (const s of lines) {
      const one = all.find((x) => x.group.position.distanceTo(V(s.at)) < 1e-6)!;
      const [street, cone] = one.group.children;
      one.move(0, 0.5, [1, 1, 1]);
      expect(street.rotation.z, s.id).toBeCloseTo(cone.rotation.z, 9);
      const was = [street.rotation.z, cone.rotation.z];
      one.move(0, 0.5, [1, 1, 0]);
      expect(street.rotation.z, s.id).toBe(was[0]);
      expect(cone.rotation.z, s.id).toBeCloseTo(was[1] + s.rate * 0.5, 6);
      // And when all is shut, all stands; when it comes again, it goes on from there.
      const still = cone.rotation.z;
      one.move(0, 0.5, [0, 0, 0]);
      expect(cone.rotation.z, s.id).toBe(still);
      one.move(0, 0.001, [1, 1, 1]);
      expect(Math.abs(cone.rotation.z - still), s.id).toBeLessThan(0.01);
    }
  });
  it("shuts a branch at the branch: no gate stands in the trough it comes from", () => {
    const taps = RUNS.filter((r) => r.kind === "tap");
    expect(taps.length).toBeGreaterThan(10);
    for (const r of taps) {
      const [[x, , z]] = gateOf(r);
      const near = troughNear(x, z);
      expect(near.d, r.id).toBeGreaterThan(near.run.wide + 0.4);
    }
  });
  it("is nothing for show: no toothed wheel is drawn into what stands still", () => {
    const real = Kit.prototype.gear;
    let many = 0;
    Kit.prototype.gear = function (...a) {
      many++;
      return real.apply(this, a);
    };
    try {
      const k = new Kit();
      carriers(k);
      gantry(k);
    } finally {
      Kit.prototype.gear = real;
    }
    expect(many).toBe(0);
  });
  it("comes to a stop, and doesn't creep on for ever, when its lava is shut", () => {
    const flow = new Flow(weather());
    flow.set(new Map(RUNS.map((r) => [r.id, 1])));
    flow.move(0);
    flow.set(new Map());
    for (let i = 0; i < 3000; i++) flow.move(1 / 60);
    for (const r of RUNS) expect(flow.heat(r.id), r.id).toBe(0);
    flow.destroy();
  });
  it("stands still when its machine is shut", () => {
    for (const id of IDS)
      for (const part of MACHINES[id].machine.parts) {
        const [a, b] = [new THREE.Group(), new THREE.Group()];
        part.move(a, 4, 9);
        if (!part.shaft) continue;
        // Time alone doesn't turn it.
        part.move(b, 4, 30);
        expect(b.rotation.z, `${id}: ${part.shaft}`).toBe(a.rotation.z);
      }
  });
});

describe("what carries it", () => {
  it("holds every shaft of a place in something that stands on the rock", () => {
    const bad: string[] = [];
    for (const id of IDS)
      for (const s of MACHINES[id].machine.shafts) {
        if (!s.held.length) bad.push(`${id}: ${s.id} has no bearing`);
        for (const h of s.held)
          for (const to of h.to)
            if (!solidOf(id).solid.has(to))
              bad.push(`${id}: ${s.id} at ${to.map((v) => v.toFixed(1))}`);
      }
    expect(bad).toEqual([]);
  }, 60_000);
  it("leaves nothing of a place in the air", () => {
    const bad = IDS.flatMap((id) =>
      solidOf(id).loose.map((x) => `${id}: ${x}`),
    );
    expect(bad).toEqual([]);
  }, 60_000);
  it("holds the shafts between the fall and the streets, and the Crown Wheel", () => {
    const solid = new Solid();
    const k = new Kit();
    gantry(k);
    holds(k);
    carriers(k);
    solid.add(k);
    for (const id of ["helm", "dippers", "sluice"])
      solid.add(stillOf(id), (p) => p.set(...inCity(id, p.x, p.y, p.z)));
    const loose = solid.loose((x, y, z) => inRock(x, y, z));
    const bad: string[] = [];
    for (const s of CITY) {
      if (!s.held.length && s.id !== "crown") bad.push(`${s.id}: no bearing`);
      for (const h of s.held)
        for (const to of h.to)
          if (!solid.has(to))
            bad.push(`${s.id}: ${to.map((v) => v.toFixed(1))}`);
    }
    expect(bad).toEqual([]);
    expect(loose).toEqual([]);
  }, 60_000);
  it("props whatever stands out over the hole or the rim", () => {
    const bad: string[] = [];
    for (const id of IDS) {
      const k = stillOf(id);
      const s = SPOT[id];
      const all = [...k.parts].flatMap(([stuff, { pos }]) => {
        const out: P3[] = [];
        if (stuff !== "glow")
          for (let i = 0; i < pos.length; i += 3)
            out.push([pos[i], pos[i + 1], pos[i + 2]]);
        return out;
      });
      let [far, high] = [0, 0];
      for (const p of all) {
        const [x, , z] = inCity(id, ...p);
        const f = from(x, z);
        const o = Math.max(hole(f.a) - f.d, f.d - rim(f.a));
        if (o > far) [far, high] = [o, p[1]];
      }
      if (far < 0.3) continue;
      // Its foot hangs out: then something goes from there into the rock, well below the edge.
      if (high < 3) {
        const deep = all.filter(
          (p) =>
            p[1] < -1.5 - far * 0.4 &&
            inRock(...inCity(id, ...p), -1) &&
            solidOf(id).solid.has(p),
        );
        if (deep.length < 6) bad.push(`${id}: ${far.toFixed(2)} on nothing`);
      } else {
        // An arm: a strut under it, halfway out, that leads back.
        const q = all.filter((p) => {
          const r = Math.hypot(p[0], p[2] + 1);
          return r > 2 && r < 4.5 && p[1] < high - 4 && p[1] > high - 7;
        });
        if (!q.length) bad.push(`${id}: an arm at ${high.toFixed(1)}`);
      }
      void s;
    }
    expect(bad).toEqual([]);
  }, 60_000);
  it("stands on the stone with all four corners: the towers of the great wheels", () => {
    for (const [x, , z] of GANTRY)
      for (const i of [-2.35, 2.35])
        for (const j of [-1.65, 1.65]) {
          const f = from(x + i, z + j);
          expect(f.d).toBeGreaterThan(hole(f.a));
          expect(f.d).toBeLessThan(rim(f.a));
        }
    expect(at(0, 0)[1]).toBeGreaterThan(30);
  });
});

it("doesn't cost more than it may", () => {
  let many = 0;
  const count = (k: Kit) => {
    for (const { pos } of k.parts.values()) many += pos.length / 9;
  };
  for (const id of IDS) {
    count(stillOf(id));
    for (const { k } of partsOf(id, 0)) count(k);
  }
  expect(many).toBeLessThan(BUDGET);
});

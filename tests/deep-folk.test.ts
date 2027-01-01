import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Crew, shapeOf, type Doing } from "../src/deep/figure";
import type { People } from "../src/deep/types";
import {
  armOf,
  buildOf,
  HEEL,
  legOf,
  limbs,
  lowest,
  poseOf,
  STEPS,
  strideOf,
  walkOf,
  type Build,
  type Pose,
  type Sits,
  type Stands,
} from "../src/deep/walkers";

const FOLKS: People[] = ["goblin", "gnome", "troll", "orc", "human", "dwarf"];
// Written so that a new act without a line here doesn't compile.
const STANDS = Object.keys({
  ...{ stand: 1, idle: 1, scratch: 1, akimbo: 1, talk: 1, laugh: 1, wave: 1 },
  ...{ point: 1, drink: 1, give: 1, take: 1, heave: 1, hammer: 1, pick: 1 },
  ...{ swing: 1, stoke: 1, stir: 1, crank: 1, polish: 1, grind: 1, drum: 1 },
  ...{ pull: 1, gong: 1, peer: 1, write: 1, wash: 1, weave: 1, warm: 1 },
  ...{ pluck: 1, admire: 1, shovel: 1, brush: 1, hawk: 1, argue: 1 },
} satisfies Record<Stands, 1>) as Stands[];
const SITS = Object.keys({
  ...{ lounge: 1, tankard: 1, eat: 1, tinker: 1, doze: 1, chuckle: 1 },
} satisfies Record<Sits, 1>) as Sits[];
const FRAMES = Array.from({ length: 60 }, (_, i) => i / 10);

const plain = new THREE.MeshBasicMaterial();
const crew = (most: number, far = false) =>
  new Crew(most, { plain, glow: plain }, { far });
const some = (folk: People, i: number) => shapeOf(`${folk}-${i}`, { folk });
/** The lowest and highest point that is drawn of these parts, over the floor. */
const ends = (it: Crew, parts?: string[]) => {
  let [low, high] = [Infinity, -Infinity];
  const [m, v] = [new THREE.Matrix4(), new THREE.Vector3()];
  for (const mesh of it.group.children as THREE.InstancedMesh[]) {
    if (mesh.name === "blot" || (parts && !parts.includes(mesh.name))) continue;
    const at = mesh.geometry.getAttribute("position");
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      for (let n = 0; n < at.count; n++) {
        const y = v.fromBufferAttribute(at, n).applyMatrix4(m).y;
        [low, high] = [Math.min(low, y), Math.max(high, y)];
      }
    }
  }
  return { low, high };
};
const alone = (it: Crew, who: ReturnType<typeof some>, how: Partial<Doing>) => {
  it.begin();
  it.add(who, {
    ...{ at: new THREE.Vector3(), face: 0.7, size: 1, t: 0 },
    pose: poseOf(who.build, "stand", 0),
    ...how,
  });
  it.end();
};
const numbers = (p: Pose) =>
  [p.hip, p.chest, p.head, ...p.hands, ...p.feet, p.tip, p.tool].flat();

describe("the six peoples", () => {
  it("are each built in their own way", () => {
    const sort = (f: (b: Build) => number) =>
      [...FOLKS].sort((a, b) => f(buildOf(a)) - f(buildOf(b)));
    const share = (b: Build) => legOf(b) / (b.hip + b.spine + b.neck[1]);
    // A head is a larger part of the small ones, and a troll has the longest arms.
    expect(sort((b) => b.head[1] / b.spine)[0]).toBe("troll");
    expect(sort(armOf)[5]).toBe("troll");
    expect(sort((b) => b.wide / b.hip)[0]).toBe("human");
    expect(sort((b) => b.lean).slice(-2)).toEqual(["troll", "goblin"]);
    expect(sort(share)[0]).toBe("gnome");
    for (const [i, a] of FOLKS.entries())
      for (const b of FOLKS.slice(i + 1)) {
        const [x, y] = [buildOf(a), buildOf(b)];
        const parts = (["hip", "spine", "wide", "lean", "foot"] as const).map(
          (n) => Math.abs(x[n] - y[n]),
        );
        expect(
          parts.reduce((s, n) => s + n),
          `${a} and ${b}`,
        ).toBeGreaterThan(0.15);
      }
  });
  it("walk each in their own way", () => {
    const ways = FOLKS.map((f) => STEPS[f].pace / STEPS[f].stride);
    expect(Math.max(...ways)).toBe(ways[FOLKS.indexOf("goblin")]);
    expect(Math.min(...ways)).toBe(ways[FOLKS.indexOf("troll")]);
    expect(new Set(FOLKS.map((f) => JSON.stringify(STEPS[f]))).size).toBe(6);
  });
});

describe("somebody", () => {
  it("looks the same each time, whoever else was asked for before", () => {
    for (const folk of FOLKS) {
      const a = JSON.stringify(some(folk, 3));
      some(folk, 4);
      expect(JSON.stringify(some(folk, 3))).toBe(a);
    }
  });
  it("doesn't look like the neighbours", () => {
    for (const folk of FOLKS) {
      const all = Array.from({ length: 40 }, (_, i) => some(folk, i));
      expect(new Set(all.map((s) => JSON.stringify(s))).size).toBe(40);
      expect(all.some((s) => s.woman) && all.some((s) => !s.woman)).toBe(true);
      const ages = all.map((s) => s.age);
      expect(Math.min(...ages)).toBeLessThan(0.2);
      expect(Math.max(...ages)).toBeGreaterThan(0.7);
      // Next door to each other, two that one would mix up: same coat, same hair, same parts.
      const look = (i: number) =>
        [
          all[i].coat.getHex(),
          all[i].hair.getHex(),
          ...all[i].bits.map((b) => b.part),
        ].join();
      for (let i = 1; i < 40; i++) expect(look(i)).not.toBe(look(i - 1));
    }
  });
});

describe("their feet", () => {
  it("are on the floor, whatever is done standing", () => {
    for (const folk of FOLKS)
      for (let i = 0; i < 4; i++) {
        const b = some(folk, i).build;
        for (const act of STANDS)
          for (const t of FRAMES)
            for (const o of [{}, { high: 0.3, far: 0.5 }, { high: 1.9 }]) {
              const p = poseOf(b, act, t, o);
              const low = Math.min(lowest(b, p, 0), lowest(b, p, 1));
              if (!(Math.abs(low) < 0.03))
                expect.fail(`${folk} ${act} at ${t}: ${low}`);
              if (!numbers(p).every(Number.isFinite))
                expect.fail(`${folk} ${act} at ${t}: not a number`);
            }
      }
  });
  it("are drawn there, too, and so is the rest of them", () => {
    for (const folk of FOLKS)
      for (let i = 0; i < 4; i++) {
        const who = some(folk, i);
        const it = crew(1);
        for (const act of STANDS) {
          alone(it, who, { pose: poseOf(who.build, act, 1.3) });
          const foot = ends(it, ["boot", "paw"]).low;
          expect(Math.abs(foot), `${folk} ${act}`).toBeLessThan(0.03);
          expect(ends(it).low, `${folk} ${act}`).toBeGreaterThan(-0.03);
        }
        it.destroy();
      }
  });
  it("don't slide as they walk", () => {
    for (const folk of FOLKS) {
      const b = some(folk, 1).build;
      const long = strideOf(b);
      const N = 600;
      let worst = 0;
      for (const j of [0, 1] as const) {
        /** Where the part of the foot that carries is in the street: the heel, and at the end the toes. */
        const at = (i: number) => {
          const p = walkOf(b, i / N, { stride: long });
          const tip = p.tip[j];
          const out = tip > 0 ? b.foot * (1 - HEEL) : -b.foot * HEEL;
          const x = out * Math.cos(tip) - b.ankle * Math.sin(tip);
          return {
            ...{ low: lowest(b, p, j), on: tip > 0 },
            x: (i / N) * long + p.feet[j][0] + x,
          };
        };
        let from: ReturnType<typeof at> | null = null;
        let flat = 0;
        for (let i = 0; i < N * 2; i++) {
          const now = at(i);
          expect(now.low).toBeGreaterThan(-1e-6);
          if (now.low > 1e-6) from = null;
          else {
            flat++;
            if (!from || from.on !== now.on) from = now;
            worst = Math.max(worst, Math.abs(now.x - from.x));
          }
        }
        expect(flat / (N * 2)).toBeGreaterThan(0.5);
      }
      expect(worst, folk).toBeLessThan(0.01);
    }
  });
  it("hang when a chair is too high, and never go through the floor", () => {
    for (const folk of FOLKS) {
      const b = buildOf(folk);
      for (const act of SITS)
        for (const seat of [0.2, 0.42, 0.6, 0.9])
          for (const t of [0, 1.7, 4.1]) {
            const p = poseOf(b, act, t, { seat });
            for (const i of [0, 1] as const)
              expect(lowest(b, p, i), `${folk} ${act}`).toBeGreaterThan(-0.03);
            expect(p.hip[2]).toBeGreaterThan(seat);
          }
    }
  });
});

describe("arms and legs", () => {
  it("are as long in every pose as they are", () => {
    const len = (a: number[], b: number[]) =>
      Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (const folk of FOLKS) {
      const b = buildOf(folk);
      const poses = [
        ...STANDS.map((a) => poseOf(b, a, 2.2)),
        ...FRAMES.map((t) => walkOf(b, t / 6)),
      ];
      for (const p of poses)
        for (const i of [0, 1] as const) {
          const { arm, leg } = limbs(b, p, i);
          expect(len(arm[0], arm[1])).toBeCloseTo(b.upper, 2);
          expect(len(arm[1], arm[2])).toBeCloseTo(b.fore, 2);
          expect(Math.abs(len(leg[0], leg[1]) - b.thigh)).toBeLessThan(0.03);
          expect(Math.abs(len(leg[1], leg[2]) - b.shin)).toBeLessThan(0.03);
        }
    }
  });
});

describe("a crowd", () => {
  it("of five hundred takes few calls, and nobody more gets in", () => {
    const it = crew(500, true);
    it.begin();
    for (let i = 0; i < 520; i++) {
      const who = some(FOLKS[i % 6], i);
      it.add(who, {
        ...{ at: new THREE.Vector3(i % 25, 0, i / 25), face: i, size: 1 },
        ...{ t: i, pose: walkOf(who.build, i * 0.17) },
      });
    }
    it.end();
    expect(it.drawn().many).toBe(500);
    expect(it.drawn().calls).toBeLessThan(60);
    it.destroy();
  });
});

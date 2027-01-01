/** Every house, tall one and cliff dwelling: it stands on something, holds together, and its roof lies on its walls. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { corners, dice, mix } from "../src/deep/base";
import { piecesOf } from "../src/deep/alone";
import { topOf } from "../src/deep/camera";
import { mannerOf } from "../src/deep/crests";
import { bodyIn, Models } from "../src/deep/grow";
import { home, type Manner } from "../src/deep/homes";
import { Kit, type V3 } from "../src/deep/kit";
import { levelsOf } from "../src/deep/levels";
import { places } from "../src/deep/machines";
import { BRIDGES, CLIFFS, footOf, LANDMARKS, LOTS } from "../src/deep/plan";
import { BUILDING, BUILDINGS } from "../src/deep/register";
import { from, ground, hole, rim } from "../src/deep/stone";
import { stuffs, weather } from "../src/deep/stuff";
import { bridge, city, cliff, house, landmark } from "../src/deep/town";
import { Solid } from "./deep-solid";

/** Triangles as they stand in the city. */
const each = (k: Kit, see: (p: V3[], stuff: string) => void) => {
  for (const [stuff, { pos }] of k.parts)
    for (let i = 0; i < pos.length; i += 9)
      see(
        [0, 3, 6].map((j) => pos.slice(i + j, i + j + 3) as V3),
        stuff,
      );
};
const covers = (p: readonly (readonly number[])[], x: number, z: number) => {
  const s = [0, 1, 2].map((i) => {
    const [a, b] = [p[i], p[(i + 1) % 3]];
    return (b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0]);
  });
  return s.every((v) => v >= -1e-6) || s.every((v) => v <= 1e-6);
};
const ONES = [
  ...LOTS.map((l, i) => ({ id: `house ${i}`, l, draw: (k: Kit) => house(k, l) })), // prettier-ignore
  ...LANDMARKS.map((l, i) => ({ id: `tall ${i}`, l, draw: (k: Kit) => landmark(k, l) })), // prettier-ignore
];

describe("a house on the stone", () => {
  it("has rock under every corner, and nothing low of it hangs over an edge", () => {
    const bad: string[] = [];
    for (const { id, l, draw } of ONES) {
      const k = new Kit();
      draw(k);
      for (const [x, z] of corners(l)) {
        const f = from(x, z);
        if (f.d < hole(f.a) || f.d > rim(f.a)) bad.push(`${id}: corner in the air`); // prettier-ignore
        if (footOf(l) - 1.4 > ground(x, z)) bad.push(`${id}: over the ground`);
      }
      let worst = 0;
      each(k, (p) => {
        for (const [x, y, z] of p) {
          const f = from(x, z);
          const over = Math.max(hole(f.a) - f.d, f.d - rim(f.a));
          // Eaves and caps may look over the edge, if they are high and don't go far.
          const may = y > ground(x, z) + 2 ? 1.2 : 0;
          worst = Math.max(worst, over - may);
        }
      });
      if (worst > 0) bad.push(`${id}: ${worst.toFixed(2)} over the edge`);
    }
    expect(bad).toEqual([]);
  }, 120_000);
  it("holds together: nothing of it is in the air", () => {
    const bad: string[] = [];
    for (const { id, draw } of ONES) {
      const k = new Kit();
      draw(k);
      const s = new Solid();
      s.add(k);
      for (const x of s.loose((x, y, z) => y < ground(x, z) + 0.35))
        bad.push(`${id}: ${x}`);
    }
    expect(bad).toEqual([]);
  }, 240_000);
  it("is no higher than the eye expects, which flies over the roofs", () => {
    const bad: string[] = [];
    for (const { id, l, draw } of ONES) {
      const b = BUILDINGS.find((b) => Math.hypot(b.x - l.x, b.z - l.z) < 0.01)!;
      const k = new Kit();
      draw(k);
      let top = -Infinity;
      each(k, (p) => (top = Math.max(top, ...p.map((v) => v[1]))));
      if (top > topOf(b) + 1.7) bad.push(`${id}: ${(top - topOf(b)).toFixed(1)}`); // prettier-ignore
    }
    expect(bad).toEqual([]);
  }, 120_000);
  it("keeps its low parts on its own ground, out of the street", () => {
    const bad: string[] = [];
    for (const { id, l, draw } of ONES.slice(0, LOTS.length)) {
      const k = new Kit();
      draw(k);
      let far = 0;
      const [c, s] = [Math.cos(l.face), Math.sin(l.face)];
      each(k, (p) => {
        for (const [x, y, z] of p) {
          const up = y - ground(x, z);
          if (up < 0.15 || up > 1.1) continue;
          const [dx, dz] = [x - l.x, z - l.z];
          far = Math.max(
            far,
            Math.abs(c * dx - s * dz) - l.w / 2,
            Math.abs(s * dx + c * dz) - l.d / 2,
          );
        }
      });
      if (far > 0.55) bad.push(`${id}: ${far.toFixed(2)}`);
    }
    expect(bad).toEqual([]);
  }, 120_000);
});
it("a dwelling at a bridge's end has the ledge under all of it", () => {
  const bad: string[] = [];
  for (const [i, c] of CLIFFS.entries()) {
    const k = new Kit();
    // Its back stands in what goes into the wall.
    const root = new Kit();
    bridge(k, BRIDGES[c.bridge], root);
    const own = new Kit();
    cliff(own, c);
    const feet = corners(c);
    const open = new Set(feet);
    const look = (p: V3[]) => {
      for (const q of open)
        if (covers(p, ...q) && p.every((v) => Math.abs(v[1] - c.y) < 0.6))
          open.delete(q);
    };
    each(k, look);
    each(root, look);
    if (open.size)
      bad.push(
        `cliff ${i}: ${open.size} corners, ${feet.flatMap((q, n) => (open.has(q) ? [n] : []))}`,
      );
    const s = new Solid();
    s.add(own);
    for (const x of s.loose((_x, y) => y < c.y + 0.1)) bad.push(`cliff ${i}: ${x}`); // prettier-ignore
  }
  expect(bad).toEqual([]);
}, 60_000);

describe("whose house it is", () => {
  it("can be told by who lives there, and guests sleep in cut stone", () => {
    const guests = LOTS.filter((l) => mannerOf(l) === "guest");
    expect(guests.length).toBeGreaterThan(15);
    expect(guests.length).toBeLessThan(70);
    for (const l of LOTS)
      if (!guests.includes(l)) expect(mannerOf(l)).toBe(l.folk);
  });
});

describe("a roof", () => {
  let models: Models;
  beforeAll(() => {
    const town = new Kit();
    city(town, new Kit());
    places(town);
    models = new Models(town.meshes(stuffs(weather())), piecesOf(town.pieces), []); // prettier-ignore
  }, 120_000);
  it("lies on the walls of the highest room, in every building", () => {
    const bad: string[] = [];
    // (Of the twenty-five places several have their highest room up in the roof; `deep-mechanics` asks what holds that.)
    for (const { id } of BUILDINGS) {
      const at = BUILDING[id];
      const back = new THREE.Matrix4().makeRotationY(at.face);
      back.setPosition(at.x, at.y, at.z).invert();
      const body = bodyIn(models.parts(id), back);
      const all = levelsOf(id, body);
      for (const [n, l] of all.entries())
        if (!l.loops.length) bad.push(`${id}: floor ${n} has no walls`);
      const top = all[all.length - 1];
      if (!top.loops.length || top.open) continue;
      const pts = (top.heads[0] ?? top.loops[0]).pts;
      const mid = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]); // prettier-ignore
      const y = top.y + top.h;
      // A gable or a cone is high over the middle, but at the walls it comes down to them.
      const spots = pts.map((p) => [mix(mid[0], p[0], 0.93), mix(mid[1], p[1], 0.93)]); // prettier-ignore
      let gap = 0;
      for (const [x, z] of spots) {
        let low = Infinity;
        for (const { stuff, pos } of body.soups) {
          if (stuff === "glow") continue;
          for (let t = 0; t < pos.length; t += 9) {
            const p = [0, 3, 6].map((j) => [...pos.subarray(t + j, t + j + 3)]);
            const h = Math.max(...p.map((v) => v[1]));
            if (h > top.y + top.h * 0.6 && h < low && covers(p, x, z)) low = h;
          }
        }
        gap = Math.max(gap, low - y);
      }
      if (gap > 0.6) bad.push(`${id}: ${gap.toFixed(2)} over its walls`);
    }
    expect(bad).toEqual([]);
  }, 240_000);
});

describe("a house of its people", () => {
  const FLOORS = [[0.3, 2.6], [2.9, 2.5]] as [number, number][]; // prettier-ignore
  const one = (manner: Manner, seed: number) => {
    const k = new Kit();
    home(k, {
      manner,
      w: 5.4,
      d: 6,
      floors: FLOORS,
      seed,
      shop: false,
      tap: false,
    });
    return k;
  };
  const ALL = ["troll", "orc", "goblin", "gnome", "guest"] as const;
  it("has its door in the wall, and not in the air before it", () => {
    const bad: string[] = [];
    const [ray, box, v] = [new THREE.Ray(), new THREE.Triangle(), new THREE.Vector3()]; // prettier-ignore
    for (const m of ALL)
      for (let seed = 1; seed < 40; seed++) {
        const x = (dice(seed * 3.7 + 40) - 0.5) * 5.4 * 0.3;
        let near = Infinity;
        // From just behind the dark of the doorway into the house.
        ray.set(new THREE.Vector3(x + 0.03, 1.02, 3.005), new THREE.Vector3(0, 0, -1)); // prettier-ignore
        each(one(m, seed), (p, stuff) => {
          if (stuff === "glow") return;
          p.forEach((c, i) => [box.a, box.b, box.c][i].set(...c));
          if (ray.intersectTriangle(box.a, box.b, box.c, false, v))
            near = Math.min(near, v.distanceTo(ray.origin));
        });
        // A gnome's door is the lid of a tube that goes this far back to the stem.
        if (near > (m === "gnome" ? 0.55 : 0.12))
          bad.push(`${m} ${seed}: ${near.toFixed(2)}`);
      }
    expect(bad.slice(0, 20)).toEqual([]);
  });
  it("has more than one shape, whoever lives there", () => {
    for (const m of ALL) {
      const outlines = new Set<string>();
      for (let seed = 1; seed < 40; seed++) {
        const at = (up: number) => {
          let [x, z] = [0, 0];
          each(one(m, seed), (p, stuff) => {
            if (stuff !== "stone") return;
            for (const c of p)
              if (Math.abs(c[1] - up) < 0.05) [x, z] = [Math.max(x, c[0]), Math.min(z, c[2])]; // prettier-ignore
          });
          return `${Math.round(x * 4)}/${Math.round(z * 4)}`;
        };
        outlines.add(`${at(0.3)} ${at(5.4)}`);
      }
      expect(outlines.size, m).toBeGreaterThanOrEqual(3);
    }
  });
  it("is drawn the same each time, and in numbers", () => {
    for (const m of ALL)
      for (const seed of [2, 11, 23.7, 31]) {
        const [a, b] = [one(m, seed), one(m, seed)];
        for (const [stuff, p] of a.parts) {
          expect([...p.pos, ...p.nor, ...p.col].every(Number.isFinite), `${m} ${seed} ${stuff}`).toBe(true); // prettier-ignore
          expect(b.parts.get(stuff)!.pos).toEqual(p.pos);
        }
      }
  });
});
it("no shader takes a power of what may be below nothing: one such pixel turns the whole picture black", () => {
  const dir = join(import.meta.dirname, "../src/deep");
  const bad = readdirSync(dir).filter((f) =>
    /pow\(\s*1\.0*\s*-\s*(abs|dot)/.test(readFileSync(join(dir, f), "utf8")),
  );
  expect(bad).toEqual([]);
});

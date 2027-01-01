/** The twenty-five places: their floors come from their walls, and each has a room that is made for it alone. */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { DENS } from "../src/deep/dens";
import { MAIN, PLACE_FLOORS } from "../src/deep/floors";
import { grown } from "../src/deep/grow";
import { heatOf, Inside, type About, type Plan } from "../src/deep/inside";
import { Kit, type Stuff } from "../src/deep/kit";
import { HUTS, levelsOf } from "../src/deep/levels";
import { MACHINES } from "../src/deep/machines";
import { paving } from "../src/deep/paving";
import { Body, depth, type P2 } from "../src/deep/shape";
import { SPOT, SPOTS } from "../src/deep/stone";
import type { Stuffs } from "../src/deep/stuff";
import { NTH } from "../src/deep/town";

const IDS = SPOTS.map((s) => s.id);
/** Rooms that hang in a part that swings. */
const SWINGS = new Set(["dangle"]);
const known = new Map<string, Body>();
const bodyOf = (id: string): Body => {
  if (known.has(id)) return known.get(id)!;
  const { spot, machine } = MACHINES[id];
  const k = new Kit();
  k.folk = NTH[spot.folk];
  machine.still(k);
  if (SWINGS.has(id))
    for (const p of machine.parts) k.at(...p.at, p.yaw ?? 0, () => p.draw(k));
  const body = new Body(
    [...k.parts].map(([stuff, p]) => ({
      ...{ stuff, pos: new Float32Array(p.pos) },
      ...{ nor: new Float32Array(p.nor), col: new Float32Array(p.col) },
      win: new Float32Array(stuff === "stone" ? p.win : []),
    })),
  );
  known.set(id, body);
  return body;
};
/** The same drawing after it stood in the city: far from the middle, turned, and brought back a hair less exact. */
const cityBody = (id: string): Body => {
  const { x: X, y: Y, z: Z, face } = SPOT[id];
  const [c, n] = [Math.cos(face), Math.sin(face)];
  return new Body(
    bodyOf(id).soups.map((soup) => {
      const [there, pos] = [
        new Float32Array(soup.pos.length),
        new Float32Array(soup.pos.length),
      ];
      for (let i = 0; i < pos.length; i += 3) {
        const [x, y, z] = soup.pos.slice(i, i + 3);
        there.set([x * c + z * n + X, y + Y, z * c - x * n + Z], i);
        const [a, b] = [there[i] - X, there[i + 2] - Z];
        pos.set([a * c - b * n, there[i + 1] - Y, a * n + b * c], i);
      }
      return { ...soup, pos };
    }),
  );
};
const about = (id: string, s: number, seed = 5): About => ({
  ...{ seed, words: "", kind: "", folk: SPOT[id].folk, q: () => 0.5 },
  ...{ s, many: 5 },
});
const drawn = (id: string, plan: Plan) => {
  const k = new Kit();
  k.seed = 5;
  k.folk = NTH[SPOT[id].folk];
  k.things = [];
  plan.draw(k);
  return k;
};
const none = new Proxy({} as Record<Stuff, THREE.Material>, {
  get: () => new THREE.MeshBasicMaterial(),
}) as unknown as Stuffs;
const inside = (id: string, made?: unknown) => {
  const it = new Inside(
    {
      ...{ id, name: id, kind: "place", role: id, what: "", now: "" },
      ...{ owner: "", people: [] },
      made,
    } as ConstructorParameters<typeof Inside>[0],
    none,
    levelsOf(id, bodyOf(id)),
  );
  while (!it.build());
  return it;
};
const middle = (pts: readonly P2[]): P2 => [
  pts.reduce((a, p) => a + p[0], 0) / pts.length,
  pts.reduce((a, p) => a + p[1], 0) / pts.length,
];
/** What is nearest over or beside a point of a floor: whether something drawn is round it at some height. */
const reachOf = (id: string, y: number, h: number) => {
  // Its widest and narrowest corner at each height, by what is drawn there and not by the city's own cut.
  const far = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
  for (const { pos } of bodyOf(id).soups)
    for (let t = 0; t < pos.length; t += 9)
      for (let e = 0; e < 3; e++) {
        const [a, b] = [t + e * 3, t + ((e + 1) % 3) * 3];
        const [p, q] = [pos[a + 1], pos[b + 1]];
        if (Math.max(p, q) < y - 0.2 || Math.min(p, q) > y + h) continue;
        for (const f of [0, 1]) {
          const up = p + (q - p) * f;
          const c = Math.min(y + h, Math.max(y - 0.2, up));
          const g = Math.abs(q - p) < 1e-6 ? f : (c - p) / (q - p);
          const x = pos[a] + (pos[b] - pos[a]) * g;
          const z = pos[a + 2] + (pos[b + 2] - pos[a + 2]) * g;
          far.x0 = Math.min(far.x0, x);
          far.x1 = Math.max(far.x1, x);
          far.z0 = Math.min(far.z0, z);
          far.z1 = Math.max(far.z1, z);
        }
      }
  return far;
};

describe("the floors of the places", () => {
  it("are as many as they have uses, each with one known room", () => {
    expect(IDS).toHaveLength(25);
    expect(Object.keys(PLACE_FLOORS).sort()).toEqual([...IDS].sort());
    for (const id of IDS) {
      expect(levelsOf(id, bodyOf(id)).length, id).toBe(PLACE_FLOORS[id].length);
      expect(PLACE_FLOORS[id].filter((f) => f === "main").length, id).toBe(1);
      expect(MAIN[id], id).toBeTruthy();
    }
    expect(new Set(IDS.map((id) => MAIN[id])).size).toBe(25);
  });
  it("are read the same from the city itself, where numbers are less exact", () => {
    for (const id of IDS) {
      const all = levelsOf(id, cityBody(id));
      levelsOf(id, bodyOf(id)).forEach((l, i) => {
        const was = l.loops.map((o) => Math.round(o.area * 2));
        const now = all[i].loops.map((o) => Math.round(o.area * 2));
        expect(now.length, `${id} ${i}`).toBe(was.length);
        now.forEach((a, j) =>
          expect(Math.abs(a - was[j]), `${id} ${i}`).toBeLessThan(2),
        );
      });
    }
  });
  it("lie one over the other, have walls, and one can stand up in them", () => {
    for (const id of IDS) {
      const all = levelsOf(id, bodyOf(id));
      all.forEach((l, i) => {
        const at = `${id} ${i}`;
        expect(l.loops.length, at).toBeGreaterThan(0);
        for (const o of l.loops) expect(o.area, at).toBeGreaterThan(1.15);
        expect(l.h, at).toBeGreaterThanOrEqual(1.6);
        if (i)
          expect(l.y, at).toBeGreaterThan(all[i - 1].y + all[i - 1].h - 0.01);
      });
    }
  });
  it("don't reach out of what is drawn", () => {
    for (const id of IDS)
      levelsOf(id, bodyOf(id)).forEach((l, i) => {
        const far = reachOf(id, l.y, l.h);
        for (const [x, z] of l.loops.flatMap((o) => o.pts)) {
          expect(x, `${id} ${i}`).toBeGreaterThan(far.x0 - 0.06);
          expect(x, `${id} ${i}`).toBeLessThan(far.x1 + 0.06);
          expect(z, `${id} ${i}`).toBeGreaterThan(far.z0 - 0.06);
          expect(z, `${id} ${i}`).toBeLessThan(far.z1 + 0.06);
        }
      });
  });
  it("have a stair between each two, but for the one that hangs", () => {
    for (const id of IDS) {
      const { stairs } = inside(id);
      stairs.forEach((s, i) => {
        const chains = SWINGS.has(id) && i === stairs.length - 1;
        expect(s.length > 0, `${id} ${i}`).toBe(!chains);
      });
    }
  });
  it("become one and three more, with walls of their own", () => {
    for (const id of IDS)
      for (const many of [1, 3]) {
        const was = levelsOf(id, bodyOf(id));
        const { soups, to } = grown(id, bodyOf(id), many);
        const now = levelsOf(id, new Body(soups), to);
        const at = `${id} and ${many}`;
        expect(now.length, at).toBe(was.length + many);
        const size = (l: (typeof now)[number]) =>
          l.loops.reduce((a, o) => a + o.area, 0);
        const last = size(was[was.length - 1]);
        now.forEach((l, i) => {
          expect(l.loops.length, `${at}: ${i}`).toBeGreaterThan(0);
          if (i < was.length)
            expect(size(l) / size(was[i]), `${at}: ${i}`).toBeCloseTo(1, 1);
          else if (!HUTS[id]) {
            expect(size(l) / last, `${at}: ${i}`).toBeGreaterThan(0.6);
            expect(size(l) / last, `${at}: ${i}`).toBeLessThan(1.35);
          }
        });
        for (const { pos } of soups) expect(pos.some(Number.isNaN)).toBe(false);
      }
  }, 60_000);
});

describe("the known rooms of the places", () => {
  it("are twenty-five, with room for those who work and those who come", () => {
    expect(Object.keys(DENS).sort()).toEqual([...IDS].sort());
    const looks = new Set<string>();
    for (const id of IDS) {
      const plan = DENS[id](about(id, 1));
      expect(plan.posts.length, id).toBeGreaterThanOrEqual(5);
      expect(plan.seats.length, id).toBeGreaterThanOrEqual(5);
      const { things } = drawn(id, plan);
      const names = [...new Set(things!.map((t) => t.name))].sort();
      expect(names.length, `${id}: ${names}`).toBeGreaterThanOrEqual(5);
      looks.add(names.join());
    }
    expect(looks.size).toBe(25);
  });
  it("draw nothing outside their rectangle, whichever way round", () => {
    const out: string[] = [];
    for (const id of IDS)
      for (const s of [1, -1]) {
        const plan = DENS[id](about(id, s));
        const { things, parts } = drawn(id, plan);
        for (const [stuff, { pos }] of parts)
          for (let i = 0; i < pos.length; i += 3) {
            const by = Math.max(
              Math.abs(pos[i]) - plan.w / 2,
              Math.abs(pos[i + 2]) - plan.d / 2,
              -pos[i + 1],
            );
            if (!(by > 0.15)) continue;
            const of = things!.find(({ box: [a, b] }) =>
              [0, 1, 2].every(
                (n) => pos[i + n] >= a[n] - 1e-4 && pos[i + n] <= b[n] + 1e-4,
              ),
            );
            const why = `${id} ${s}: ${of?.name ?? stuff}`;
            if (!out.some((x) => x.startsWith(why)))
              out.push(`${why} by ${by.toFixed(2)}`);
          }
      }
    expect(out).toEqual([]);
  });
  it("fit their floor, are not too high for it, and leave everybody a spot", () => {
    const bad: string[] = [];
    for (const id of IDS) {
      const it = inside(id);
      const nth = PLACE_FLOORS[id].indexOf("main");
      const floor = it.storeys[nth];
      const room = floor.rooms.find((r) => r.kind === "main");
      if (!room) {
        bad.push(`${id}: no space for its room`);
        continue;
      }
      if (room.size < 0.8) bad.push(`${id}: only ${room.size.toFixed(2)}`);
      let top = 0;
      const k = drawn(id, DENS[id](about(id, 1)));
      for (const { pos } of k.parts.values())
        for (let i = 1; i < pos.length; i += 3) top = Math.max(top, pos[i]);
      if (top * room.size > floor.h + 0.05)
        bad.push(`${id}: ${top.toFixed(1)} high under ${floor.h.toFixed(1)}`);
      for (const [x, z] of [...room.plan.posts, ...room.plan.seats]) {
        const [a, b] = it.place(room, x, z);
        if (!floor.grid.free(a, b))
          bad.push(
            `${id}: nobody can stand at ${x.toFixed(1)}, ${z.toFixed(1)}`,
          );
      }
      // And the room lies within the walls.
      for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        const f = room.plan.round ? 0.7 : 1;
        const p = it.place(room, (x * f * room.plan.w) / 2, (z * f * room.plan.d) / 2); // prettier-ignore
        if (!floor.outline.some((o) => depth(o, ...p) > -0.05))
          bad.push(`${id}: a corner outside, ${middle([p])}`);
      }
    }
    expect(bad).toEqual([]);
  }, 60_000);
});

describe("what somebody has put on a floor", () => {
  it("is there, however full the floor is, and a sofa keeps off the walls", () => {
    const id = "glass";
    const it_ = (more: { what: string; id: string }[]) => {
      const one = inside(id, {
        rooms: [],
        floors: { 0: { more, gone: [] } },
      } as never);
      while (!one.build());
      return one.storeys[0];
    };
    const count = (what: string, n: number) => {
      const more = Array.from({ length: n }, (_, i) => ({ what, id: `m${i}` }));
      return it_(more).things.length - it_([]).things.length;
    };
    expect(count("bed", 12)).toBe(12);
    expect(count("sofa", 1)).toBe(1);
    const all = it_([{ what: "sofa", id: "m0" }]);
    const sofa = all.things.find((t) => t.name === "sofa")!;
    const near = Math.min(
      ...all.outline[0].map(([x, z], i, loop) => {
        const [a, b] = loop[(i + 1) % loop.length];
        const [dx, dz] = [a - x, b - z];
        const t = Math.max(0, Math.min(1, ((sofa.at[0] - x) * dx + (sofa.at[2] - z) * dz) / (dx * dx + dz * dz))); // prettier-ignore
        return Math.hypot(sofa.at[0] - x - dx * t, sofa.at[2] - z - dz * t);
      }),
    );
    expect(near).toBeGreaterThan(0.9);
  });
});

describe("the light of the lava in a room", () => {
  it("comes from the biggest hot patch, and not from lamps or crystals", () => {
    const k = new Kit();
    k.box("glow", 0, 1, 0, 1, 0.2, 1, "#ff7a22");
    expect(heatOf(new Kit())).toBeNull();
    const one = heatOf(k)!;
    k.box("glow", 12, 1, 0, 0.3, 0.2, 0.3, "#ff7a22"); // a small one far off doesn't pull it over
    k.box("glow", -9, 1, 0, 4, 2, 4, "#8fe8ff"); // nor does a big crystal
    for (const lamp of ["#d8f07a", "#ffd58a", "#8fd8ff", "#ff9a5a"])
      k.box("glow", 6, 1, 9, 2, 2, 2, lamp); // nor the lamps of any people
    const both = heatOf(k)!;
    expect(both.much).toBeCloseTo(one.much);
    both.at.forEach((v, i) => expect(v).toBeCloseTo(one.at[i]));
  });
  it("is there in the rooms that work with lava", () => {
    const cold = ["smelter", "foundry", "glass", "dippers"].filter((id) => {
      const it = inside(id);
      while (!it.build());
      return !it.storeys.some((s) => s.heat);
    });
    expect(cold).toEqual([]);
  });
});

describe("the rings of a mushroom's floor", () => {
  it("go all the way to the wall, whatever the seed", () => {
    const area = (p: readonly (readonly [number, number])[]) =>
      Math.abs(
        p.reduce((n, [x, z], i) => {
          const [a, b] = p[(i + 1) % p.length];
          return n + x * b - a * z;
        }, 0) / 2,
      );
    for (const r of [4.1, 5.6, 6, 6.8])
      for (let seed = 1; seed < 40; seed += 3) {
        const round = Array.from({ length: 12 }, (_, i): [number, number] => [
          Math.cos((i / 12) * Math.PI * 2) * r,
          Math.sin((i / 12) * Math.PI * 2) * r,
        ]);
        const laid = paving("rings", round, [0, 0], seed);
        // The rest is the joints between them.
        const share = laid.reduce((n, s) => n + area(s.pts), 0) / area(round);
        expect(share, `${r} ${seed}`).toBeGreaterThan(0.9);
        // And in no direction does the outermost one stop short.
        for (const [x, z] of round) {
          const far = Math.max(...laid.flatMap((s) => s.pts.map((p) => (p[0] * x + p[1] * z) / r))); // prettier-ignore
          expect(far, `${r} ${seed}`).toBeGreaterThan(r * 0.985);
        }
      }
  });
});

/** Every trade's known room, for each people and several houses: is it full, can one walk in it, and is it another one next door? */
import { describe, expect, it } from "vitest";
import { dice } from "../src/deep/base";
import { ROLES } from "../src/deep/floors";
import type { About, Plan, Stand } from "../src/deep/inside";
import { Kit, type Thing } from "../src/deep/kit";
import { ALL_LAYOUTS, layoutOf, ROOMS } from "../src/deep/rooms";
import { FOLKS } from "../src/deep/stone";

const SEEDS = [11, 257, 1409, 7321, 40507, 90011];
const about = (folk: About["folk"], seed: number, words = ""): About => {
  const q = (n: number) => dice(seed * 1.7 + n);
  return {
    ...{
      seed,
      folk,
      q,
      words: words || `house ${seed}`,
      kind: words || "House",
    },
    ...{ s: q(1) > 0.5 ? 1 : -1, many: 3 },
  };
};
/** Layouts that only one kind of maker has: they need the word. */
const NAMED: Record<string, readonly string[]> = {
  arms: ["Club maker"],
  craft: ["Boot maker", "Toy maker", "Headstone cutter"],
  cloth: ["Dye works"],
  farm: ["Snail farm"],
};
const drawn = (plan: Plan, a: About) => {
  const k = new Kit();
  k.folk = ["goblin", "gnome", "troll", "orc"].indexOf(a.folk) + 1;
  k.seed = a.seed;
  k.things = [];
  plan.draw(k);
  return k;
};
/** What takes floor: not rugs, not lamps on chains. */
const onFloor = (t: Thing) => t.box[1][1] >= 0.15 && t.box[0][1] < 1.75;
const depth = (p: Thing, q: Thing) =>
  Math.min(
    ...[0, 1, 2].map(
      (i) =>
        Math.min(p.box[1][i], q.box[1][i]) - Math.max(p.box[0][i], q.box[0][i]),
    ),
  );
const from = (t: Thing, x: number, z: number) =>
  Math.hypot(
    Math.max(t.box[0][0] - x, 0, x - t.box[1][0]),
    Math.max(t.box[0][2] - z, 0, z - t.box[1][2]),
  );
/** Whether whoever stands at the first of them gets to all others, with this much room to each side. */
const together = (
  plan: Plan,
  things: Thing[],
  pts: readonly Stand[],
  elbow: number,
) => {
  const step = 0.1;
  const [nx, nz] = [Math.round(plan.w / step), Math.round(plan.d / step)];
  const at = (n: number) => [
    ((n % nx) + 0.5) * step - plan.w / 2,
    (Math.floor(n / nx) + 0.5) * step - plan.d / 2,
  ];
  const ok = Array.from({ length: nx * nz }, (_, n) => {
    const [x, z] = at(n);
    return things.every((t) => from(t, x, z) >= elbow);
  });
  const near = (n: number, p: Stand) => {
    const [x, z] = at(n);
    return Math.hypot(x - p[0], z - p[1]) < 0.6;
  };
  const parts: Set<number>[] = [];
  ok.forEach((free, start) => {
    if (!free || parts.some((p) => p.has(start))) return;
    const part = new Set([start]);
    for (const n of part) {
      const i = n % nx;
      for (const m of [i ? n - 1 : -1, i < nx - 1 ? n + 1 : -1, n - nx, n + nx])
        if (ok[m]) part.add(m);
    }
    parts.push(part);
  });
  return parts.some((part) =>
    pts.every((p) => [...part].some((n) => near(n, p))),
  );
};

describe.each(ROLES.map((r) => [r]))("the known room of a %s", (role) => {
  const said = ["", ...(NAMED[role] ?? [])];
  const all = FOLKS.flatMap((folk) =>
    said
      .flatMap((words) => SEEDS.map((seed) => [seed, words] as const))
      .map(([seed, words]) => {
        const a = about(folk, seed, words);
        const plan = ROOMS[role](a);
        const k = drawn(plan, a);
        const name = `${role} ${folk} ${seed} (${layoutOf(role, a)})`;
        return { a, plan, k, name, floor: k.things!.filter(onFloor) };
      }),
  );
  it("stays within its walls and on its floor", () => {
    for (const { plan, k, name } of all)
      for (const t of k.things!) {
        const [lo, hi] = t.box;
        const out = Math.max(
          hi[0] - plan.w / 2,
          -plan.w / 2 - lo[0],
          hi[2] - plan.d / 2,
          -plan.d / 2 - lo[2],
          -lo[1],
        );
        expect(out, `${name}: ${t.name}`).toBeLessThan(0.12);
        expect(hi[1], `${name}: ${t.name}`).toBeLessThan(3.3);
      }
  });
  it("is full, and nothing in it stands in something else", () => {
    for (const { k, name, floor } of all) {
      expect(k.things!.length, name).toBeGreaterThanOrEqual(9);
      const hang = k.things!.filter((t) => t.box[0][1] >= 1.75);
      for (const [i, p] of floor.entries())
        for (const q of [...floor.slice(i + 1), ...hang])
          expect(depth(p, q), `${name}: ${p.name} in ${q.name}`).toBeLessThan(
            0.08,
          );
    }
  });
  it("floats nowhere: what isn't on the floor hangs from the ceiling", () => {
    for (const { k, name } of all)
      for (const t of k.things!)
        expect(
          t.box[0][1] < 0.11 || t.box[1][1] > 3,
          `${name}: ${t.name} from ${t.box[0][1]} to ${t.box[1][1]}`,
        ).toBe(true);
  });
  it("has free spots for whoever keeps it and whoever comes in, and ways to them", () => {
    for (const { plan, name, floor } of all) {
      expect(plan.posts.length, name).toBeGreaterThanOrEqual(4);
      const dry = plan.seats.filter((x) => !x[3]);
      expect(dry.length, name).toBeGreaterThanOrEqual(4);
      const stands = [...plan.posts, ...dry];
      for (const [i, [x, z]] of stands.entries()) {
        expect(Math.abs(x), name).toBeLessThan(plan.w / 2);
        expect(Math.abs(z), name).toBeLessThan(plan.d / 2);
        for (const t of floor)
          expect(
            from(t, x, z),
            `${name}: ${i} at ${x.toFixed(2)} ${z.toFixed(2)} by ${t.name}`,
          ).toBeGreaterThan(0.2);
        for (const [p, q] of stands.slice(i + 1))
          expect(Math.hypot(p - x, q - z), name).toBeGreaterThan(0.7);
      }
      expect(together(plan, floor, stands, 0.38), `${name}: no way`).toBe(true);
      // Whoever sits in the water sits in something with water.
      for (const [x, z] of plan.seats.filter((s) => s[3]))
        expect(
          floor.some((t) => /pool|bath|tub/.test(t.name) && !from(t, x, z)),
          name,
        ).toBe(true);
    }
  });
  it("leaves the front low, where one looks in", () => {
    for (const { plan, name, floor } of all)
      for (const t of floor)
        if (t.box[1][2] > plan.d / 2 - 0.5)
          expect(t.box[1][1], `${name}: ${t.name}`).toBeLessThan(2);
  });
  it("isn't the same in the next house", () => {
    const names = new Set(
      all
        .filter(({ a }) => a.kind === "House")
        .map(({ a }) => layoutOf(role, a)),
    );
    expect(names.size).toBeGreaterThanOrEqual(role === "home" ? 6 : 3);
    // Another name must be another room: what stands first is its centrepiece.
    const looks = new Map<string, string>();
    for (const { a, k } of all)
      looks.set(
        layoutOf(role, a),
        k
          .things!.slice(0, 6)
          .map((t) => t.name)
          .join(),
      );
    expect(new Set(looks.values()).size).toBe(looks.size);
  });
});
it("a house shows what is said about it", () => {
  const say = (role: string, words: string) =>
    new Set(SEEDS.map((s) => layoutOf(role, about("goblin", s, words))));
  expect(say("cook", "Pie shop, cap pies")).toEqual(new Set(["pie ovens"]));
  expect(say("cook", "Cook house, roast beetle")).toEqual(
    new Set(["long pit"]),
  );
  expect(say("bath", "Laundry, clean shirts")).toEqual(new Set(["wash house"]));
});
it("the same house is always the same", () => {
  const a = about("gnome", 77);
  const [p, q] = [0, 1].map(() =>
    drawn(ROOMS.gizmo(a), a).things!.map((t) => [t.name, t.at]),
  );
  expect(p).toEqual(q);
});
it("knows every trade of the city, and draws each layout for somebody", () => {
  expect(Object.keys(ROOMS).sort()).toEqual([...ROLES].sort());
  for (const [role, names] of Object.entries(ALL_LAYOUTS)) {
    const seen = new Set<string>();
    for (const folk of FOLKS)
      for (let s = 1; s < 120; s++)
        for (const words of ["", ...(NAMED[role] ?? [])])
          seen.add(layoutOf(role, about(folk, s * 37, words)));
    expect([...seen].sort(), role).toEqual([...names].sort());
  }
});

import { describe, expect, it } from "vitest";
import type { FloorKind } from "../src/deep/floors";
import { FLOOR_NAMES } from "../src/deep/floors";
import { Kit, type Thing } from "../src/deep/kit";
import type { Folk } from "../src/deep/stone";
import { UPSTAIRS } from "../src/deep/upstairs";

type Kind = Exclude<FloorKind, "main">;
const KINDS = (Object.keys(FLOOR_NAMES) as FloorKind[]).filter(
  (k): k is Kind => k !== "main",
);
const FOLK: Folk[] = ["goblin", "gnome", "troll", "orc"];
const SIZES = [
  [4, 3.3],
  [6, 4.5],
  [9.5, 7],
  [12.5, 9.5],
];
const SEEDS = [101, 4177, 90210];
const WORDS = ["Mushroom farm", "Gizmos and gears", "Cloth", "Grubb's"];
/** What lies flat, hangs, or stands on something else. */
const ground = (t: Thing) => t.box[0][1] < 0.12 && t.box[1][1] > 0.13;

const drawn = (kind: Kind, f: number, w: number, d: number, seed: number) => {
  const room = UPSTAIRS[kind]({
    ...{ w, d, seed, folk: FOLK[f], s: seed % 2 ? 1 : -1 },
    words: WORDS[(seed + f) % WORDS.length],
  });
  const k = new Kit();
  k.folk = f + 1;
  k.seed = seed;
  k.things = [];
  room.draw(k);
  return { room, k, things: k.things };
};
/** What is wrong with one room, in words. */
const faults = (kind: Kind, f: number, w: number, d: number, seed: number) => {
  const { room, k, things } = drawn(kind, f, w, d, seed);
  const out: string[] = [];
  let [low, wide, deep, high] = [0, 0, 0, 0];
  for (const { pos } of k.parts.values())
    for (let i = 0; i < pos.length; i += 3) {
      if (!Number.isFinite(pos[i] + pos[i + 1] + pos[i + 2]))
        return ["not a number"];
      wide = Math.max(wide, Math.abs(pos[i]));
      deep = Math.max(deep, Math.abs(pos[i + 2]));
      low = Math.min(low, pos[i + 1]);
      high = Math.max(high, pos[i + 1]);
    }
  if (wide > w / 2 + 0.12) out.push(`out at the side: ${wide}`);
  if (deep > d / 2 + 0.12) out.push(`out at the back or front: ${deep}`);
  if (low < -0.05) out.push(`under the floor: ${low}`);
  if (high > 3.05) out.push(`through a low ceiling: ${high}`);
  if (w * d > 40 && things.length < 7) out.push(`empty: ${things.length}`);
  if (things.length < 3) out.push(`bare: ${things.length}`);
  const on = things.filter(ground);
  on.forEach((a, i) =>
    on.slice(i + 1).forEach((b) => {
      const by = [0, 2].map(
        (x) =>
          Math.min(a.box[1][x], b.box[1][x]) -
          Math.max(a.box[0][x], b.box[0][x]),
      );
      if (Math.min(...by) > 0.12) out.push(`${a.name} in ${b.name}: ${by}`);
    }),
  );
  // Where one is to stand is floor, inside, and nobody else's.
  const all = [...room.posts, ...room.seats];
  if (all.length < 2) out.push(`${all.length} places to stand`);
  all.forEach(([x, z], i) => {
    if (Math.abs(x) > w / 2 - 0.25 || Math.abs(z) > d / 2 - 0.25)
      out.push(`stands in the wall: ${x},${z}`);
    for (const t of things)
      if (
        t.box[0][1] < 1.6 &&
        t.box[1][1] > 0.14 &&
        x > t.box[0][0] - 0.2 &&
        x < t.box[1][0] + 0.2 &&
        z > t.box[0][2] - 0.2 &&
        z < t.box[1][2] + 0.2
      )
        out.push(`stands in ${t.name}`);
    for (const o of all.slice(i + 1))
      if (Math.hypot(o[0] - x, o[1] - z) < 0.75) out.push("two in one place");
  });
  return out;
};

describe("the rooms upstairs", () => {
  it("have one for every kind of floor", () => {
    expect(Object.keys(UPSTAIRS).sort()).toEqual([...KINDS].sort());
    expect(KINDS).toHaveLength(29);
  });
  for (const kind of KINDS)
    it(`${kind}: fits every floor and every people`, () => {
      const wrong: string[] = [];
      for (const f of [0, 1, 2, 3])
        for (const [w, d] of SIZES)
          for (const seed of SEEDS)
            for (const x of faults(kind, f, w, d, seed))
              wrong.push(`${FOLK[f]} ${w}x${d} #${seed}: ${x}`);
      expect(wrong).toEqual([]);
    });
  it("differ from house to house and from people to people, and stay as they were", () => {
    const names = (kind: Kind, f: number, seed: number) =>
      drawn(kind, f, 8, 6.4, seed)
        .things.map((t) => t.name)
        .sort()
        .join();
    for (const kind of KINDS) {
      const looks = new Set(
        Array.from({ length: 12 }, (_, i) => names(kind, 0, i * 37 + 5)),
      );
      expect(looks.size, kind).toBeGreaterThan(3);
      // The first three things, the biggest in the room, are what one knows a layout by.
      const first = new Set(
        Array.from({ length: 12 }, (_, i) =>
          drawn(kind, 0, 8, 6.4, i * 37 + 5)
            .things.filter(ground)
            .slice(0, 3)
            .map((t) => t.name)
            .join(),
        ),
      );
      expect(first.size, kind).toBeGreaterThan(1);
      expect(names(kind, 1, 5)).toBe(names(kind, 1, 5));
    }
    for (const kind of ["bunks", "lodge"] as const)
      expect(
        new Set([0, 1, 2, 3].map((f) => names(kind, f, 42))).size,
        kind,
      ).toBeGreaterThan(2);
  });
});

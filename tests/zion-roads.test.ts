/**
 * From every city road there is a route to the arena floor and its tiers (USER_DIRECTION_DRAGON.md, "Checks"). A
 * tower's terraces are joined by its stairs, so a tower is one place on the map; bridges, the wing bone and the jaw join
 * towers; the skull's spire has its stair and portal up into the crack under the lowest tier. It failed before: the
 * old skull had no way in at all, and the arena floor no opening.
 */
import { describe, expect, it } from "vitest";
import { ROCKS } from "../src/zion/plan";
import { BRIDGES, landings, walkable } from "../src/zion/ropes";
import { JAW_BONE, WING_BONE } from "../src/zion/strewn";

describe("zionnel roads", () => {
  it("lead from every tower with a road to the skull's spire, and so up into the arena", () => {
    const links = new Map<string, Set<string>>();
    const join = (a: string, b: string) => {
      for (const [p, q] of [[a, b], [b, a]]) links.set(p, (links.get(p) ?? new Set()).add(q));
    };
    for (const b of BRIDGES) join(b.from.rock, b.to.rock);
    for (const s of [WING_BONE, JAW_BONE]) join(s.rocks[0], s.rocks[1]);
    const start = ROCKS.find((k) => k.why === "carries the Skull")!.id;
    const seen = new Set([start]);
    const todo = [start];
    while (todo.length) for (const n of links.get(todo.pop()!) ?? []) if (!seen.has(n)) seen.add(n), todo.push(n);
    const roads = [...links.keys()];
    const cut = roads.filter((r) => !seen.has(r));
    expect(links.get(start)?.size ?? 0).toBeGreaterThan(0);
    expect(cut).toEqual([]);
  });
  it("end bridges only on terraces people can walk on", () => {
    for (const b of BRIDGES)
      for (const e of [b.from, b.to]) {
        const k = ROCKS.find((r) => r.id === e.rock)!;
        expect(walkable(k.bodies[e.body])).toBe(true);
      }
    void landings;
  });
});

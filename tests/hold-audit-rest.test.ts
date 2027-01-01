/**
 * Audit (lane audit): what is stuck on a wall must touch the wall. The crystals that line the walls (rock.ts `crystals`)
 * each grow from a base point; the base must lie in the stone of a wall, tower or gate, or within the crystal's own
 * radius of its face. Measured along the wall's own outward line at the base's height, from outside in.
 */
import { describe, expect, it } from "vitest";
import { Kit, type V3 } from "../src/hold/kit";
import { GATES, TOWERS } from "../src/hold/plan";
import { crystals, gate, tower, walls } from "../src/hold/rock";
import { Solid } from "./hold-solid";

type Shard = { stuff: string; p: V3; tip: V3; r: number };
/** Every crystal a drawing makes: where it grows from, where its tip is, how thick its base is. */
export const shardsOf = (draw: (k: Kit) => void): Shard[] => {
  const k = new Kit();
  const out: Shard[] = [];
  const tube = k.tube.bind(k);
  k.tube = ((...a: Parameters<Kit["tube"]>) => {
    const [stuff, path, r] = a;
    if (path.length === 4) out.push({ stuff, p: k.to(path[0]), tip: k.to(path[3]), r: Array.isArray(r) ? r[0] : r });
    return tube(...a);
  }) as Kit["tube"];
  draw(k);
  return out;
};
/** How far a crystal's base stands off the stone, looking from outside in along the line it leans out on. 0 when in it. */
export const gapOf = (stone: Solid, s: Shard): number => {
  const d = [s.tip[0] - s.p[0], s.tip[2] - s.p[2]];
  const l = Math.hypot(d[0], d[1]) || 1;
  const [ox, oz] = [d[0] / l, d[1] / l];
  const reach = 3;
  const from = [s.p[0] + ox * reach, s.p[1], s.p[2] + oz * reach];
  const to = [s.p[0] - ox * reach, s.p[1], s.p[2] - oz * reach];
  const hit = stone.meets(from, to).filter((h) => h.stuff === "stone")[0];
  if (!hit) return Infinity;
  // the face is at reach·(1-2·at) outside the base; past the base it stands off
  const face = reach * (1 - 2 * hit.at);
  return Math.max(0, -face);
};

describe("audit: crystals on the walls", () => {
  const stone = new Solid();
  stone.add("walls", walls);
  stone.add("towers", (k) => TOWERS.forEach((t) => tower(k, t)));
  stone.add("gates", (k) => GATES.forEach((g) => gate(k, g)));
  const all = shardsOf(crystals);
  it("there are crystals to check", () => expect(all.length).toBeGreaterThan(50));
  it("each touches the stone it grows from", () => {
    const off = all
      .map((s) => ({ s, gap: gapOf(stone, s) }))
      .filter(({ s, gap }) => gap > s.r)
      .map(({ s, gap }) => `${s.stuff} crystal at ${s.p.map((v) => v.toFixed(1)).join(",")}: ${gap === Infinity ? "no stone within 3" : `${gap.toFixed(2)} off the stone`} (base r ${s.r.toFixed(2)})`);
    expect(off.length, off.slice(0, 30).join("\n")).toBe(0);
  });
  it("planted: the same crystals moved six units out from the walls are seen (their roots go deep)", () => {
    const moved = all.slice(0, 12).map((s) => {
      const d = [s.tip[0] - s.p[0], s.tip[2] - s.p[2]];
      const l = Math.hypot(d[0], d[1]) || 1;
      const p: V3 = [s.p[0] + (d[0] / l) * 6, s.p[1], s.p[2] + (d[1] / l) * 6];
      return { ...s, p, tip: [s.tip[0] + (d[0] / l) * 6, s.tip[1], s.tip[2] + (d[1] / l) * 6] as V3 };
    });
    expect(moved.filter((s) => gapOf(stone, s) > s.r).length).toBeGreaterThan(9);
  });
});

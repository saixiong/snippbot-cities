/**
 * Audit (lane audit): a house cut into the cliff (`rockface` in plan.ts) has the rock behind it and round it, not over
 * its front: otherwise its windows and door are under stone, and when it is opened its rooms are behind rock.
 */
import { describe, expect, it } from "vitest";
import { GATES, TOWERS } from "../src/hold/plan";
import { BUILDINGS, type Building } from "../src/hold/register";
import { gate, terrain, tower, walls } from "../src/hold/rock";
import { weather } from "../src/hold/stuff";
import { Solid } from "./hold-solid";

const rock = new Solid();
rock.add("walls", walls);
rock.add("towers", (k) => TOWERS.forEach((t) => tower(k, t)));
rock.add("gates", (k) => GATES.forEach((g) => gate(k, g)));
rock.addGroup("mountain", terrain(weather()));

/** A point of a building's own frame (+z its front) in the world. */
const world = (b: Building, x: number, y: number, z: number): number[] => {
  const [c, s] = [Math.cos(b.face), Math.sin(b.face)];
  return [b.x + x * c + z * s, b.y + y, b.z - x * s + z * c];
};
/**
 * Where the rock's face is before each third of a house's front, at half its height: how far behind its front plane
 * the first stone is met, coming from the street. Negative: the stone stands before the front and covers it.
 */
export const faceBehind = (b: Building, solid = rock): { at: number; what: string }[] => {
  const hd = b.d / 2;
  return [-0.3, 0, 0.3].map((fx) => {
    const a = world(b, fx * b.w, b.high * 0.5, hd + 6);
    const e = world(b, fx * b.w, b.high * 0.5, -hd - 4);
    const h = solid.meets(a, e).filter((q) => q.stuff === "stone" || q.what === "mountain")[0];
    return h ? { at: h.at * (2 * hd + 10) - 6, what: h.what } : { at: Infinity, what: "nothing" };
  });
};
/** A front is seen when the stone is at least this far behind it everywhere: its windows and door are not under rock. */
const PROUD = 0.15;
export const covered = (b: Building, solid = rock) =>
  faceBehind(b, solid).filter((f) => f.at < PROUD).map((f) => `${f.what} ${(-f.at).toFixed(2)} before the front`);
const CLIFF = BUILDINGS.filter((b) => b.house?.form === "rockface");

describe("audit: houses cut into the cliff", () => {
  it("there are some", () => expect(CLIFF.length).toBeGreaterThan(10));
  it("each stands out of its cliff: no stone over its front", () => {
    const bad = CLIFF.map((b) => ({ b, r: covered(b) })).filter(({ r }) => r.length).map(({ b, r }) => `${b.id}: ${r.join("; ")}`);
    expect(bad.length, `${bad.length} of ${CLIFF.length}\n${bad.join("\n")}`).toBe(0);
  }, 120000);
  it("planted: a house brought a unit out of its cliff is clear, the same pushed a unit back is covered", () => {
    const b = CLIFF[0];
    const by = (u: number) => ({ ...b, x: b.x + Math.sin(b.face) * u, z: b.z + Math.cos(b.face) * u });
    const deepest = Math.max(0, ...faceBehind(b).filter((f) => f.at < 9).map((f) => PROUD - f.at));
    expect(covered(by(deepest + 1))).toEqual([]);
    expect(covered(by(-1)).length).toBeGreaterThan(0);
  });
});

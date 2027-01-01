/**
 * AUDIT-31 and 37 (drawing): faults the overall lead's audit of Northhold found after its sign-off, looked for in
 * Labyrinth. Open findings are `test.fails` (failing today); the lane that mends one turns it into `test`.
 */
import * as THREE from "three";
import { describe, expect, test } from "vitest";
import { placeAt } from "../src/laby/rooms/people";
import { insideOf } from "../src/laby/rooms/plan";
import { Indoors } from "../src/laby/rooms/walk";
import { closeRuns } from "../src/laby/flow";
import { RUNS } from "../src/laby/glim";
import { Life } from "../src/laby/life";
import { bakeGroundFromDrawing } from "../src/laby/life/drawn";
import { allLifts, bakeLifts } from "../src/laby/life/ground";
import { lineAt, wayLength } from "../src/laby/life/paths";

const T = { timeout: 600_000 };
const PLACES = ["kitchen", "looms", "choir", "seedhouse"];

describe("AUDIT-31 (rooms): while an inside is looked at, nobody jumps or turns into another", () => {
  const who = (p: { folk: { name?: string; kindred?: string; seed?: number } }) => JSON.stringify([p.folk.name, p.folk.kindred, p.folk.seed]);
  test("a visitor keeps who it is from one five minutes to the next (same id, same name, kindred and looks)", T, () => {
    const changed: string[] = [];
    for (const id of PLACES) {
      const s = insideOf(id);
      if (!s) continue;
      for (let h = 9; h < 17; h += 1 / 12) {
        const a = new Map(placeAt(s, h).map((p) => [p.folk.id, who(p)]));
        for (const p of placeAt(s, h + 1 / 12)) if (a.has(p.folk.id) && a.get(p.folk.id) !== who(p)) changed.push(`${id} ${p.folk.id} at ${h.toFixed(2)}`);
      }
    }
    expect(changed.slice(0, 5)).toEqual([]);
  });
  test("nobody awake goes from one room to another without walking there (the walker is kept, not made anew)", T, () => {
    const jumped: string[] = [];
    for (const id of PLACES) {
      const s = insideOf(id);
      if (!s) continue;
      const ind = new Indoors({});
      let t = 0;
      ind.sync(s, placeAt(s, 9), t);
      for (let h = 9 + 1 / 12; h < 17; h += 1 / 12) {
        const before = new Map(ind.list().map((w) => [w.base.folk.id, w]));
        ind.sync(s, placeAt(s, h), (t += 0.5));
        for (const w of ind.list()) {
          const b = before.get(w.base.folk.id);
          if (b && !b.base.asleep && !w.base.asleep && b !== w && Math.hypot(b.x - w.x, b.z - w.z) > 0.3) jumped.push(`${id} ${w.base.folk.id} at ${h.toFixed(2)}`);
        }
      }
    }
    expect(jumped.slice(0, 5)).toEqual([]);
  });
});

describe("AUDIT-37 (life, lead): what the rules close stands still in the drawing", () => {
  test("close the lifts through the world's own path (closeRuns, as the page's closed list does): every lift stands", T, () => {
    bakeGroundFromDrawing();
    bakeLifts(lineAt, wayLength);
    allLifts();
    const life = new Life(new THREE.Scene());
    try {
      closeRuns(new Set(["lift"]));
      const moving = life.machines.lifts.filter((l) => {
        const ys = Array.from({ length: 12 }, (_, i) => life.machines.liftAt(l, 9 + i * 0.37).y);
        return Math.max(...ys) - Math.min(...ys) > 0.01;
      });
      expect(moving.map((l) => l.id)).toEqual([]);
    } finally {
      closeRuns(new Set());
      life.machines.runs = RUNS;
    }
  });
});

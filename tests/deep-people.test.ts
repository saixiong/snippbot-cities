/** Everybody in the streets: ground under their feet, nothing solid in their way, and something to do. */
import { beforeAll, describe, expect, it } from "vitest";
import type * as THREE from "three";
import { reach } from "../src/deep/base";
import { Kit } from "../src/deep/kit";
import { places } from "../src/deep/machines";
import { along, BRIDGES, CLIFFS, LANDMARKS, LOTS } from "../src/deep/plan";
import { LAMPS } from "../src/deep/rock";
import { from, ground, rim, SPOT, SPOTS } from "../src/deep/stone";
import { LOAD_WIDE, pointAt, Streets, type Walker } from "../src/deep/errands";
import { shapeOf } from "../src/deep/figure";
import { BUILDING } from "../src/deep/register";
import { errandOf, walkerAt } from "../src/deep/stroll";
import {
  footprint,
  goingAt,
  saysOf,
  Traffic,
  vehicles,
} from "../src/deep/beasts";
import { shafts } from "../src/deep/air";
import { stuffs, weather } from "../src/deep/stuff";
import { city } from "../src/deep/town";
import { carriers, gantry, holds } from "../src/deep/works";

// ── what is drawn, seen from above ───────────────────────────────────
const CELL = 0.2;
const HALF = 125;
const WIDE = Math.ceil((HALF * 2) / CELL);
/** Whether something solid stands there between somebody's knee and their chest. */
const solid = new Uint8Array(WIDE * WIDE);
const cell = (x: number, z: number) =>
  Math.floor((z + HALF) / CELL) * WIDE + Math.floor((x + HALF) / CELL);
let streets: Streets;
let WALKERS: Walker[] = [];
beforeAll(() => {
  const town = new Kit();
  city(town, new Kit());
  places(town);
  // What carries the lava, the wheels and the cables stands in the streets, too.
  carriers(town);
  gantry(town);
  holds(town);
  shafts(town, stuffs(weather()));
  for (const { pos } of town.parts.values())
    for (let i = 0; i < pos.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(i, i + 9);
      if (Math.hypot(ax, az) > HALF - 8) continue;
      const g = ground(ax, az);
      if (Math.min(ay, by, cy) > g + 6 || Math.max(ay, by, cy) < g - 2)
        continue;
      const long = Math.max(
        Math.hypot(bx - ax, by - ay, bz - az),
        Math.hypot(cx - ax, cy - ay, cz - az),
        Math.hypot(cx - bx, cy - by, cz - bz),
      );
      const n = Math.ceil(long / (CELL * 0.6)) + 1;
      for (let p = 0; p <= n; p++)
        for (let q = 0; q <= n - p; q++) {
          const [u, v] = [p / n, q / n];
          const [x, y, z] = [
            ax + (bx - ax) * u + (cx - ax) * v,
            ay + (by - ay) * u + (cy - ay) * v,
            az + (bz - az) * u + (cz - az) * v,
          ];
          const up = y - ground(x, z);
          if (up > 0.3 && up < 0.9 && Math.hypot(x, z) < HALF - 2)
            solid[cell(x, z)] = 1;
        }
    }
  streets = new Streets([...town.parts.values()].map((p) => p.pos));
  streets.work();
  WALKERS = streets.walkers;
}, 120_000);

/** How far the feet are over or under the floor that is there, or Infinity where there is none. */
const over = (x: number, y: number, z: number): number => {
  const { out, a, d } = from(x, z);
  let best = Infinity;
  if (out > 0.004 && d < rim(a) - 0.2) best = Math.abs(y - ground(x, z));
  for (const b of BRIDGES) {
    const [dx, dz] = [b.b[0] - b.a[0], b.b[2] - b.a[2]];
    const l = Math.hypot(dx, dz);
    const t = ((x - b.a[0]) * dx + (z - b.a[2]) * dz) / l / l;
    const s = ((x - b.a[0]) * dz - (z - b.a[2]) * dx) / l;
    if (t >= 0 && t <= 1 && Math.abs(s) < b.wide / 2)
      best = Math.min(best, Math.abs(y - along(b, t)[1]));
    // Taking the step from the stone up to the deck: anywhere between the two.
    if (Math.abs(t * l) < 0.2 && Math.abs(s) < b.wide / 2) {
      const [low, high] = [ground(x, z), along(b, 0)[1]].sort((p, q) => p - q);
      best = Math.min(best, Math.max(0, low - y, y - high));
    }
    // The crag at its end, flat and as wide as the houses on it.
    if (t > 1 && t * l < l + 7 && Math.abs(s) < (b.end === "ledge" ? 7.6 : 4.8))
      best = Math.min(best, Math.abs(y - b.b[1]));
  }
  return best;
};
/** Over the deck, where the stone below doesn't count. */
const onBridge = (x: number, z: number) =>
  BRIDGES.some((b) => {
    const [dx, dz] = [b.b[0] - b.a[0], b.b[2] - b.a[2]];
    const l = Math.hypot(dx, dz);
    const t = ((x - b.a[0]) * dx + (z - b.a[2]) * dz) / l;
    return (
      t > -0.3 &&
      Math.abs(((x - b.a[0]) * dz - (z - b.a[2]) * dx) / l) < b.wide / 2
    );
  });
const buildOf = () => shapeOf("somebody", { folk: "gnome" }).build;
/** As `errandOf` has it with a register that gives back the id. */
const nameOf = (w: Walker, n: 0 | 1) =>
  BUILDING[w.ends[n].id]?.name ?? w.ends[n].id;
const TIMES = Array.from({ length: 160 }, (_, i) => i * 4.7 + 0.3);

describe("somebody in the street", () => {
  it("has something under the feet at every step", () => {
    const wrong = new Map<string, string>();
    let points = 0;
    for (const w of WALKERS)
      for (const t of TIMES) {
        const p = walkerAt(w, t);
        points++;
        const off = over(p.x, p.y, p.z);
        if (!(off < 0.15)) {
          const { turn, out } = from(p.x, p.z);
          wrong.set(
            w.id,
            `${w.id}: ${off.toFixed(2)} at ${turn.toFixed(0)}/${out.toFixed(3)}`,
          );
        }
      }
    console.log(
      `feet: ${WALKERS.length} walkers, ${points} points, ${wrong.size} walkers over nothing`,
    );
    expect([...wrong.values()].slice(0, 12)).toEqual([]);
  });
  it("walks through nothing solid", () => {
    const wrong = new Map<string, string>();
    for (const w of WALKERS)
      for (const t of TIMES) {
        const { x, z } = walkerAt(w, t);
        const { turn, out } = from(x, z);
        const house = [...LOTS, ...LANDMARKS, ...CLIFFS].some(
          (l) =>
            Math.abs(l.x - x) < 6 &&
            Math.abs(l.z - z) < 6 &&
            reach(l, x, z) < 0.05,
        );
        if (house || (out < 0.99 && !onBridge(x, z) && solid[cell(x, z)]))
          wrong.set(
            w.id,
            `${w.id}: ${house ? "a house" : "something"} at ${turn.toFixed(1)}/${out.toFixed(3)} near ${SPOTS.find((s) => Math.hypot(s.x - x, s.z - z) < s.room + 1)?.id ?? "the street"}`,
          );
      }
    console.log(
      `walls: ${wrong.size} of ${WALKERS.length} walkers go through something`,
    );
    expect([...wrong.values()].slice(0, 12)).toEqual([]);
  });
  it("has an errand with two ends that are really there, and something to see of it", () => {
    const kinds: Record<string, number> = {};
    const wrong: string[] = [];
    let carry = 0;
    for (const w of WALKERS) {
      kinds[w.errand] = (kinds[w.errand] ?? 0) + 1;
      for (const [i, e] of w.ends.entries()) {
        const there =
          e.kind === "building"
            ? !!BUILDING[e.id]
            : e.kind === "place"
              ? !!SPOT[e.id]
              : e.kind === "stall"
                ? streets.stalls.some((s) => s.id === e.id)
                : e.kind === "lamp"
                  ? !!LAMPS[+e.id.replace("lamp ", "")]
                  : true;
        // At the door, and not on the other side of the street from it.
        const n = i ? w.pts.length - 3 : 0;
        const stands =
          w.errand === "lamps"
            ? 0
            : Math.hypot(w.pts[n] - e.x, w.pts[n + 1] - e.z);
        if (!there || (e.kind !== "stop" && stands > 1.8))
          wrong.push(
            `${w.id} ${w.errand}: ${e.id} is ${stands.toFixed(1)} off`,
          );
      }
      const props = w.steps.filter((s) => s.prop).length;
      const does = w.steps.filter(
        (s) => !s.go && !["stand", "idle"].includes(s.act),
      ).length;
      if (props) carry++;
      if (!does) wrong.push(`${w.id} ${w.errand}: does nothing`);
      if (
        !props &&
        w.steps.length > 1 &&
        !["argue", "wave", "laugh"].some((a) =>
          w.steps.some((s) => !s.go && s.act === a),
        )
      )
        wrong.push(`${w.id} ${w.errand}: nothing to see`);
      const say = errandOf(w, (id) => id, 0);
      if (/[{}]/.test(say) || say.length > 130) wrong.push(`${w.id}: ${say}`);
    }
    console.log(
      `errands: ${WALKERS.length} people, ${carry} with something in their hands, ${JSON.stringify(kinds)}`,
    );
    expect(wrong.slice(0, 12)).toEqual([]);
    expect(WALKERS.length).toBeGreaterThan(450);
    expect(Object.keys(kinds).length).toBeGreaterThan(22);
  });
  it("never jumps, turns on the spot at one blow or drops the arms, when a step ends or a round", () => {
    const wrong = new Map<string, string>();
    const b = buildOf();
    for (const w of WALKERS) {
      // Just before and just after each change of what they do, over a whole round and into the next.
      let at = (1 - w.phase) * w.round;
      const ends = [at, ...w.steps.map((s) => (at += s.secs))];
      for (const [n, e] of ends.entries()) {
        const [p, q] = [walkerAt(w, e - 0.004), walkerAt(w, e + 0.004)];
        const say = (what: string) => wrong.set(`${w.errand} ${what}`, `${w.id} ${w.errand}: ${what} at end ${n}`); // prettier-ignore
        if (Math.hypot(p.x - q.x, p.y + p.up - q.y - q.up, p.z - q.z) > 0.05) say("jumps"); // prettier-ignore
        const turn = Math.abs(Math.atan2(Math.sin(p.face - q.face), Math.cos(p.face - q.face))); // prettier-ignore
        if (turn > 0.35) say(`turns by ${turn.toFixed(2)}`);
        if (w.steps.length < 2 || !w.long) continue;
        const [i, j] = [p.pose(b), q.pose(b)];
        for (const h of [0, 1])
          if (Math.hypot(...i.hands[h].map((v, k) => v - j.hands[h][k])) > 0.12) say(`drops hand ${h}`); // prettier-ignore
      }
    }
    expect([...wrong.values()].slice(0, 20)).toEqual([]);
  });
  it("walks no faster than legs go", () => {
    let most = 0;
    for (const w of WALKERS)
      for (let t = 0; t < w.round; t += 0.9) {
        const [p, q] = [walkerAt(w, t), walkerAt(w, t + 0.05)];
        const v = Math.hypot(p.x - q.x, p.z - q.z) / 0.05;
        most = Math.max(most, v / w.speed);
      }
    expect(most).toBeLessThan(1.6);
  });
  it("doesn't go through whoever goes with them", () => {
    const wrong = new Map<string, string>();
    let pairs = 0;
    const by = new Map(WALKERS.map((w) => [w.id, w]));
    for (const w of WALKERS) {
      const first = w.lead && by.get(w.lead);
      if (!first || first === w) continue;
      pairs++;
      for (let t = 0; t < w.round; t += 0.21) {
        const [p, q] = [walkerAt(w, t), walkerAt(first, t)];
        const gap = Math.hypot(p.x - q.x, p.z - q.z);
        if (gap < 0.3) wrong.set(w.id, `${w.id} ${w.errand}: ${gap.toFixed(2)} from ${first.id}`); // prettier-ignore
      }
    }
    expect(pairs).toBeGreaterThan(20);
    expect([...wrong.values()].slice(0, 12)).toEqual([]);
  });
  it("has room for what they carry, and brings home what it came in", () => {
    const wrong: string[] = [];
    let loads = 0;
    for (const w of WALKERS) {
      const out = w.steps[1];
      if (!out?.go || !["yoke", "barrow"].includes(out.prop ?? "")) continue;
      loads++;
      for (let s = 0; s < w.long; s += 0.2) {
        const [x, , z] = pointAt(w.pts, w.gone, s);
        const room = streets.room(x, z);
        // The plan of the ground is in squares of a quarter: that much it may miss by.
        if (room < LOAD_WIDE - 0.08) wrong.push(`${w.id} ${w.errand}: ${room.toFixed(2)}`); // prettier-ignore
      }
      const back = w.steps[3];
      if (back.go && back.prop !== out.prop) wrong.push(`${w.id}: left the ${out.prop} there`); // prettier-ignore
    }
    expect(loads).toBeGreaterThan(15);
    expect(wrong.slice(0, 12)).toEqual([]);
  });
  it("isn't said to bring what it has brought already", () => {
    const wrong: string[] = [];
    for (const w of WALKERS) {
      if (!w.home) continue;
      let t = (1 - w.phase) * w.round + w.steps[0].secs + 0.5;
      const name = (id: string) => id;
      const out = errandOf(w, name, t);
      t += w.steps[1].secs + w.steps[2].secs;
      const home = errandOf(w, name, t);
      if (out !== w.say.replace("{a}", nameOf(w, 0)).replace("{b}", nameOf(w, 1))) wrong.push(`${w.id}: ${out}`); // prettier-ignore
      if (/[{}]|undefined/.test(home) || home.length > 130) wrong.push(home);
      if (w.errand !== "guard" && home === out) wrong.push(`${w.errand}: ${home}`); // prettier-ignore
    }
    expect(wrong.slice(0, 12)).toEqual([]);
  });
});

describe("what goes round in the streets", () => {
  it("has a way every bit of it looks: without one the whole picture goes black", () => {
    const t = new Traffic(streets, stuffs(weather()));
    const bad: string[] = [];
    let many = 0;
    t.group.traverse((o) => {
      const n = (o as THREE.Mesh).geometry?.getAttribute("normal");
      for (let i = 0; n && i < n.count; i++, many++)
        if (!(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 1e-4)) {
          bad.push(`${o.parent?.children.indexOf(o)} of ${n.count}`);
          break;
        }
    });
    expect(many).toBeGreaterThan(20_000);
    expect(bad).toEqual([]);
  });
  it("meets nobody and nothing, and stops where it is needed", () => {
    const all = vehicles(streets.loops);
    const many = (s: string) => all.filter((v) => v.sort === s).length;
    const wrong = new Map<string, string>();
    let nearest = Infinity;
    let points = 0;
    for (const t of TIMES) {
      const prints = all.map((v) => footprint(v, t));
      const people = WALKERS.map((w) => ({ w, p: walkerAt(w, t) }));
      prints.forEach((mine, i) => {
        for (const c of mine) {
          points++;
          const { turn, out } = from(c.x, c.z);
          const say = (what: string) =>
            wrong.set(
              `${all[i].id} ${what}`,
              `${all[i].id} ${what} at ${turn.toFixed(1)}/${out.toFixed(3)}, ${t.toFixed(0)} s`,
            );
          if (out < 0.004 || out > 0.995) say("is over the edge");
          for (const l of [...LOTS, ...LANDMARKS])
            if (
              Math.abs(l.x - c.x) < 7 &&
              Math.abs(l.z - c.z) < 7 &&
              reach(l, c.x, c.z) < c.r - 0.05
            )
              say("is in a house");
          // The middle of a square that is taken, well inside.
          for (let p = -2; p <= 2; p++)
            for (let q = -2; q <= 2; q++) {
              const n = cell(c.x, c.z) + p + q * WIDE;
              const [mx, mz] = [
                ((n % WIDE) + 0.5) * CELL - HALF,
                (Math.floor(n / WIDE) + 0.5) * CELL - HALF,
              ];
              if (solid[n] && Math.hypot(mx - c.x, mz - c.z) < c.r - 0.1)
                say("drives over something");
            }
          for (let j = i + 1; j < prints.length; j++)
            for (const o of prints[j]) {
              const gap = Math.hypot(o.x - c.x, o.z - c.z) - o.r - c.r;
              nearest = Math.min(nearest, gap);
              if (gap < 0) say(`is in ${all[j].id}`);
            }
          for (const { w, p } of people)
            if (Math.hypot(p.x - c.x, p.z - c.z) < c.r + 0.12)
              say(`is in ${w.id} (${w.errand})`);
        }
      });
    }
    // Everybody stops, and goes on.
    for (const v of all) {
      const at = Array.from({ length: 400 }, (_, i) => goingAt(v, i));
      if (!at.some((g) => g.stands !== null) || !at.some((g) => g.v > 0))
        wrong.set(v.id, `${v.id} never stops, or never goes`);
      expect(saysOf(v)).not.toMatch(/[{}]/);
    }
    console.log(
      `traffic: ${many("ore")} ore carts, ${many("steam") + many("one")} chariots, ${many("bus")} buses, ${many("snails")} rows of snails, ${many("forge")} walking forges on ${streets.loops.length} rounds; ${points} points, ${wrong.size} wrong; two of them come as near as ${nearest.toFixed(2)}`,
    );
    expect([...wrong.values()].slice(0, 12)).toEqual([]);
    expect(many("ore")).toBeGreaterThanOrEqual(12);
    expect(many("steam") + many("one")).toBeGreaterThanOrEqual(15);
    for (const s of ["bus", "snails", "forge"])
      expect(many(s), s).toBeGreaterThan(0);
  });
});

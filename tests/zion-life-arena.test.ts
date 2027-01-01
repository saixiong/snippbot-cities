/**
 * The Skull's crowd (stage 3): 400 and more watching the afternoon show, of all five callings, in groups, with cushions,
 * food and flags; the show's people and the morning's training out of the hatch; nobody through a bench, nobody in
 * another's seat, a way in for everybody and to every block; and the arena drawn in at most 1.5 ms a picture. Each
 * check is shown to fail on a planted fault.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ERRANDS, HATCH, isOut, where, type Errand } from "../src/zion/life/errands";
import { blocksWithoutWay, noWayIn, offTheSeat, sharedSeats, sittersDrawn, throughBenches } from "../src/zion/life/arenacheck";
import { HOMES } from "../src/zion/homes";
import { longTableSeats } from "../src/zion/fronts";
import { footing } from "../src/zion/life/roads";
import { standFloor } from "../src/zion/stands";
import { rowFront, rowY, seats, sectors, STAND, standEnds, wallAt, WALKWAY } from "../src/zion/stands";
import { toLocal, toWorld } from "../src/zion/dragon";
import { life } from "../src/zion/life/index";
import { seatLift, SPOTS } from "../src/zion/life/arena";

const SHOWFOLK = ["spectator", "fighter", "judge", "drummer", "sweeper", "trainee", "trainer", "runner"];
// the box guests and the gap's children (ids skull/<n>) stand on the bone at the rim, not on the stands
const arena = ERRANDS.filter((e) => SHOWFOLK.includes(String(e.kind)) && !/^skull\/\d+$/.test(e.id));
const crowd = arena.filter((e) => e.kind === "spectator");

describe("the Skull's crowd", () => {
  it("fills the stands at the afternoon show, in groups, of all five callings, with cushions, food and flags", () => {
    for (const [h, t] of [[15, 600], [15, 5000], [9, 600]] as const) {
      const now = arena.filter((e) => isOut(e, h)).map((e) => ({ e, n: where(e, t, false) })).filter((x) => !x.n.hidden);
      const seated = now.filter((x) => x.n.seated !== undefined);
      console.log("hour", h, "t", t, "in the arena or on the way", now.length, "seated", seated.length, "on the skin", now.filter((x) => x.e.steps.some((s) => s.kind === "do" && s.role)).length);
    }
    const seated = crowd.filter((e) => isOut(e, 15) && where(e, 600, false).seated !== undefined);
    expect(seated.length).toBeGreaterThanOrEqual(400);
    expect(new Set(seated.map((e) => e.who.calling)).size).toBe(5);
    const groups = new Set(crowd.filter((e) => e.group).map((e) => e.group!.lead));
    expect(groups.size).toBeGreaterThan(100);
    const loads = new Set(crowd.map((e) => e.steps[3].kind === "do" ? e.steps[3].load : null));
    expect([...loads].sort()).toEqual(["cushion", "flag", "tray"]);
    // Nobody stands on the bone's own tiers any more: only the box guests and the children of the gap are on the bone.
    expect(SPOTS.every((s) => s.kind === "box" || s.kind === "gap")).toBe(true);
    // The morning's training: twenty or more.
    const morning = arena.filter((e) => isOut(e, 9) && !where(e, 600, false).hidden);
    expect(morning.length).toBeGreaterThanOrEqual(20);
  });
  it("has watchers in every row of the stands, a tenth of its seats or more (A25)", () => {
    const all = seats();
    const rowOf = (at: number[]) => {
      // the seat nearest the feet's hip point
      let best = all[0];
      let d = Infinity;
      for (const st of all) {
        const q = Math.hypot(st.hip[0] - at[0], st.hip[2] - at[2]) + Math.abs(st.hip[1] - STAND.rise - at[1]) * 3;
        if (q < d) (d = q), (best = st);
      }
      return d < 0.3 ? best.row : -1;
    };
    const thin = (people: Errand[]) => {
      const sat = new Map<number, number>();
      for (const e of people) {
        if (!isOut(e, 15)) continue;
        const n = where(e, 600, false);
        if (n.seated === undefined) continue;
        const r = rowOf(n.at);
        sat.set(r, (sat.get(r) ?? 0) + 1);
      }
      const n = new Map<number, number>();
      for (const st of all) n.set(st.row, (n.get(st.row) ?? 0) + 1);
      return [...n.entries()].filter(([r, k]) => (sat.get(r) ?? 0) < k / 10).map(([r, k]) => `row ${r}: ${sat.get(r) ?? 0} of ${k}`);
    };
    expect(thin(crowd)).toEqual([]);
    // Planted: only those in the lower half of the stands come.
    expect(thin(crowd.filter((e) => { const s = e.steps[3]; return s.kind === "do" && rowOf(s.at) < 12; })).length).toBeGreaterThan(5);
  }, 120_000);
  it("ends every stand against the bone or its own back wall, its sides closed where a neighbour is lower (A29)", () => {
    const S = sectors();
    const open = (ends: ReturnType<typeof standEnds>) => {
      const out: string[] = [];
      const backs = new Set(ends.backWall);
      for (const [j, s] of S.entries()) {
        if (!s.rows) continue;
        const back = rowFront((s.front[0] + s.front[1]) / 2, s.rows);
        const w = wallAt((s.a0 + s.a1) / 2, rowY(s.rows - 1) + 0.75);
        if (!(Number.isFinite(w) && w - back <= 1) && !backs.has(j)) out.push(`sector ${j}: open behind its top row`);
        for (const [nb, e] of [[S[(j + 1) % S.length], 1], [S[(j - 1 + S.length) % S.length], 0]] as const)
          if (nb.rows < s.rows && !ends.cheeks.some((c) => c.sector === j && c.edge === e && c.from <= nb.rows && c.to >= s.rows)) out.push(`sector ${j}: side ${e} open over rows ${nb.rows} to ${s.rows}`);
      }
      return out;
    };
    const ends = standEnds();
    expect(open(ends)).toEqual([]);
    // Planted: the back walls left out; the cheeks left out.
    expect(open({ ...ends, backWall: [] }).length).toBeGreaterThan(20);
    expect(open({ ...ends, cheeks: [] }).length).toBeGreaterThan(20);
  });
  it("walks nobody through a bench", () => {
    expect(throughBenches(arena).slice(0, 5)).toEqual([]);
    // Planted: the way to the seat cut straight from the aisle's foot up over the rows.
    const cut = crowd.slice(0, 40).map((e): Errand => {
      const s = e.steps[2];
      if (s.kind !== "walk") return e;
      const end = s.pts[s.pts.length - 1];
      const foot = s.pts.findIndex((p) => toLocal(p)[1] > WALKWAY.y + 0.01);
      return { ...e, steps: e.steps.map((x, i) => (i === 2 && x.kind === "walk" ? { ...x, pts: [...x.pts.slice(0, Math.max(1, foot)), end] } : x)) };
    });
    expect(throughBenches(cut).length).toBeGreaterThan(30);
  });
  it("sits nobody in another's seat", () => {
    expect(sharedSeats(arena)).toEqual([]);
    // Planted: twenty of them twice, under other names.
    const twice = crowd.slice(0, 20).map((e) => ({ ...e, id: `${e.id}/again` }));
    expect(sharedSeats([...arena, ...twice]).length).toBeGreaterThanOrEqual(10);
  });
  it("has a way in for everybody and into every block", () => {
    expect(noWayIn(arena, HATCH.door)).toEqual([]);
    expect(blocksWithoutWay()).toEqual([]);
    // Planted: the climb inside left out (they would appear at the hatch from nowhere); the aisles closed.
    const noClimb = crowd.slice(0, 10).map((e) => ({ ...e, steps: e.steps.filter((_, i) => i !== 1) }));
    expect(noWayIn(noClimb, HATCH.door).length).toBe(10);
    expect(blocksWithoutWay(sectors().map((s) => (s.aisle ? { ...s, rows: 0 } : s))).length).toBeGreaterThan(50);
  });
  it("draws the arena's people in at most 1.5 ms a picture", () => {
    const stuff = { plain: new THREE.MeshStandardMaterial(), glow: new THREE.MeshBasicMaterial() };
    // Only the arena's people, seen from a seat: the whole of the time is theirs.
    const all = ERRANDS.splice(0, ERRANDS.length, ...arena);
    try {
      const l = life({ small: false, stuff });
      const eye = new THREE.Vector3(28.8, 193.0, -81.3);
      for (let i = 0; i < 10; i++) l.tick(i / 60, 15, eye);
      // The best of three runs of two seconds each (other jobs share the computer): the people's part of a picture.
      let ms = Infinity;
      for (let run = 0; run < 3; run++) {
        let sum = 0;
        for (let i = 0; i < 120; i++) l.tick(1000 + run * 3 + i / 60, 15, eye), (sum += l.last.parts.people);
        ms = Math.min(ms, sum / 120);
      }
      console.log("arena people", ms.toFixed(2), "ms a picture", JSON.stringify(l.last));
      expect(l.last.out).toBeGreaterThan(400);
      expect(ms).toBeLessThan(1.5);
    } finally {
      ERRANDS.splice(0, ERRANDS.length, ...all);
    }
  });
});

describe("the Long Table under the Ribs", () => {
  const atTable = (list: Errand[], hour: number, t: number) => list.filter((e) => e.kind === "guest" && isOut(e, hour) && where(e, t, false).seated).length;
  it("seats 40 or more at noon and at dusk, with cooks and carriers, nobody in another's place", () => {
    const guests = ERRANDS.filter((e) => e.kind === "guest");
    for (const [h, t] of [[12.5, 600], [12.5, 4000], [18.5, 600], [18.5, 4000]] as const) {
      const n = atTable(guests, h, t);
      console.log("Long Table", h, t, "seated", n);
      expect(n).toBeGreaterThanOrEqual(40);
    }
    const staff = ERRANDS.filter((e) => e.kind === "cook" && isOut(e, 12.5));
    expect(staff.length).toBeGreaterThanOrEqual(6);
    expect(staff.some((e) => e.steps.some((s) => s.kind === "walk" && s.load === "tray"))).toBe(true);
    expect(sharedSeats(guests, [600, 4000], 12.5)).toEqual([]);
    // Planted: the noon guests sent to the table at midnight instead.
    const late = guests.map((e) => (e.hours[0] < 14 ? { ...e, hours: [0, 2] as [number, number] } : e));
    expect(atTable(late, 12.5, 600)).toBeLessThan(40);
  });
});

describe("everybody who sits", () => {
  it("sits on the seat as drawn, the feet on the ground (lead's review: never sunk in the bench)", () => {
    const table = HOMES.find((h) => h.id === "stop:table")!;
    const places = longTableSeats(table);
    const seatAt = (e: Errand, at: number[]) => {
      if (e.kind === "guest") {
        const p = places.reduce((b, q) => (Math.hypot(q.at[0] - at[0], q.at[2] - at[2]) < Math.hypot(b.at[0] - at[0], b.at[2] - at[2]) ? q : b));
        // the street under the place, looked for from under its boards
        const ground = footing([p.at[0], p.at[1] - 0.18, p.at[2]], 0, 0.6, 0.05);
        return ground === null ? null : { seat: p.at[1] + 0.02, ground };
      }
      // the stands: the hip over its row's tread, the feet on the tread below
      const [x, , z] = toLocal(at as [number, number, number]);
      const f = standFloor(x, z);
      return f ? { seat: toWorld([x, f.y, z])[1], ground: toWorld([x, f.y - STAND.rise, z])[1] } : null;
    };
    const sitters = ERRANDS.filter((e) => e.kind === "guest" || (e.kind === "spectator" && e.steps.length > 5));
    const bad = offTheSeat(sitters, seatAt);
    console.log("sitters", sitters.length, "off the seat", bad.length, JSON.stringify(bad.slice(0, 3)));
    expect(bad).toEqual([]);
    // Planted: the guests as they sat before the review (the feet 0.22 under the street, the hips a cushion lower).
    const sunk = sitters.filter((e) => e.kind === "guest").slice(0, 30).map((e) => ({ ...e, steps: e.steps.map((s) => (s.kind === "do" && s.dine !== undefined ? { ...s, at: [s.at[0], s.at[1] - 0.22, s.at[2]] as [number, number, number] } : s)) }));
    expect(offTheSeat(sunk, seatAt).length).toBe(30);
    // Planted: the guests as they sat before A31, the street looked for from 0.1 under the place (the walk at the
    // bench's height found for 32 of 70 places): the hip lowered by the lift that gave.
    const squat = sitters.filter((e) => e.kind === "guest").map((e) => ({ ...e, steps: e.steps.map((s) => {
      if (s.kind !== "do" || s.dine === undefined) return s;
      const p = places.reduce((b, q) => (Math.hypot(q.at[0] - s.at[0], q.at[2] - s.at[2]) < Math.hypot(b.at[0] - s.at[0], b.at[2] - s.at[2]) ? q : b));
      const old = footing([p.at[0], p.at[1] - 0.1, p.at[2]], 0, 0.6, 0.15) ?? p.at[1] - 0.23;
      return { ...s, at: [s.at[0], old, s.at[2]] as [number, number, number], lift: seatLift(e.who.tall, false, p.at[1] + 0.02 - old) };
    }) }));
    const squats = offTheSeat(squat, seatAt).filter((f) => f.why.startsWith("squats"));
    console.log("planted squatters", squats.length, JSON.stringify(squats.slice(0, 2)));
    expect(squats.length).toBeGreaterThan(10);
    // Planted: the guests as they sat on 12cfbca2d (the commit of the audit's l10/street-noon.jpg): lifted half a unit
    // over a seat of 0.53, so the hips stood high over straight legs, as if standing on the bench.
    const high = sitters.filter((e) => e.kind === "guest").slice(0, 30).map((e) => ({ ...e, steps: e.steps.map((s) => (s.kind === "do" && s.dine !== undefined ? { ...s, at: [s.at[0], s.at[1] - 0.22, s.at[2]] as [number, number, number], lift: seatLift(e.who.tall, true, 0.53) } : s)) }));
    const high_ = offTheSeat(high, seatAt);
    console.log("as on 12cfbca2d:", high_.length, JSON.stringify(high_.slice(0, 2)));
    expect(high_.length).toBeGreaterThanOrEqual(25);
  });
});

describe("sitters near the eye (A30)", () => {
  it("are drawn whole and sitting on a fresh page, after a jump in time and at the Burning", () => {
    const stuff = { plain: new THREE.MeshStandardMaterial(), glow: new THREE.MeshBasicMaterial() };
    const l = life({ small: false, stuff });
    // as zion-look's look(): the world's clock from 0 to 4 s in twenty steps, at the hour asked, the eye at the table
    const eye = new THREE.Vector3(-203.3, 154.9, -182);
    const look = (hour: number) => {
      for (let k = 1; k <= 20; k++) l.tick((4 * k) / 20, hour, eye);
      return sittersDrawn(ERRANDS, l.last.whole, [eye.x, eye.y - 0.85, eye.z], 4, hour);
    };
    const first = look(19);
    const noon = look(12.5);
    const dusk = look(19);
    const near = ERRANDS.filter((e) => isOut(e, 19) && !where(e, 4, false).hidden && where(e, 4, false).seated && Math.hypot(where(e, 4, false).at[0] - eye.x, where(e, 4, false).at[2] - eye.z) < 3).length;
    console.log("sitters within 3 of the eye at dusk", near, "faults: first look", first.length, "noon", noon.length, "dusk after noon", dusk.length, JSON.stringify([...first, ...dusk].slice(0, 3)));
    expect(near).toBeGreaterThan(3);
    expect([...first, ...noon, ...dusk]).toEqual([]);
    // Planted: the near sitters left as far figures; drawn standing.
    const whole = l.last.whole;
    expect(sittersDrawn(ERRANDS, [], [eye.x, eye.y - 0.85, eye.z], 4, 19).length).toBe(near);
    expect(sittersDrawn(ERRANDS, whole.map((w) => ({ ...w, hip: 0.95 })), [eye.x, eye.y - 0.85, eye.z], 4, 19).length).toBeGreaterThan(3);
  });
});

describe("watchers near a seat (A32)", () => {
  it("in view within 10 m (5 units) are drawn whole, those beside and behind the eye give way", () => {
    const stuff = { plain: new THREE.MeshStandardMaterial(), glow: new THREE.MeshBasicMaterial() };
    // the audit's arena-seat: high in the stands, looking down at the skin
    const eye = new THREE.Vector3(8.8, 196.6, -94.2);
    const dir = new THREE.Vector3(16, 189, -67).sub(eye).normalize();
    const inView = (at: readonly number[]) => {
      const v = [at[0] - eye.x, at[1] + 0.5 - eye.y, at[2] - eye.z];
      const r = Math.hypot(v[0], v[1], v[2]);
      // within 10 m, and in the picture (a 60-degree view 1.7 wide reaches about 55 degrees off its middle at the corners)
      return r < 5 && (v[0] * dir.x + v[1] * dir.y + v[2] * dir.z) / r >= 0.57;
    };
    const run = (withLook: boolean) => {
      const l = life({ small: false, stuff });
      let faults = 0, seen = 0;
      // as zion-look's look(): the clock from 0 to 4 s in twenty steps; and at later moments of the afternoon
      for (const t0 of [0, 900, 2700, 4500]) {
        for (let k = 1; k <= 20; k++) l.tick(t0 + (4 * k) / 20, 15, eye, withLook ? dir : null);
        const whole = new Set(l.last.whole.map((w) => w.i));
        ERRANDS.forEach((e, i) => {
          if (!isOut(e, 15)) return;
          const n = where(e, t0 + 4, false);
          if (n.hidden || !inView(n.at)) return;
          seen++;
          if (!whole.has(i)) faults++;
        });
      }
      return { faults, seen };
    };
    const now = run(true);
    // Planted: whole figures by distance alone, as before (the eye's direction not known)
    const before = run(false);
    console.log("A32 in view within 5:", now.seen, "not whole: with the look", now.faults, "by distance alone", before.faults);
    expect(now.seen).toBeGreaterThan(3);
    expect(now.faults).toBe(0);
    expect(before.faults).toBeGreaterThan(0);
  });
});

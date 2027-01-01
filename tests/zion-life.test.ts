/**
 * Life outdoors in Zionnel (section 18.4): footing under every walker at every hour, no flyer, swing or skiff through
 * anything, everything that moves driven by wind, weight or wings, an errand for everybody outdoors, and named citizens
 * with a home, a job, a shift, friends and a grudge. Each check is shown to fail on a planted fault; and all of it is
 * drawn in under 3 ms a picture.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Beasts } from "../src/zion/life/beasts";
import { unmet, blocked, countAt, cramped, errandless, footless, inTheOpen, sliding, thin, throughCompanions, twins, uncaught, undriven, unknown, untrue } from "../src/zion/life/checks";
import { DROP } from "../src/zion/life/drop";
import { rideFaults, rides } from "../src/zion/life/rides";
import { CITIZENS, ERRANDS, MADE, WELL_USED, type Errand } from "../src/zion/life/errands";
import { Far, FAR_HOLDS, farHoldGaps, farHoldOf, loadGaps, lookOf, seatedWearBelow, type FarHoldKind } from "../src/zion/life/folk";
import { KINDS } from "../src/zion/life/kinds";
import { FERRIES, POSTS } from "../src/zion/life/post";
import { clearOf, loopOf } from "../src/zion/life/flight";
import { BURN, BURN_ROOM, BURNER, burnAt, burnPath } from "../src/zion/life/burning";
import { ROOSTS } from "../src/zion/cloth";
import { HOUR_JUMP, HOUR_RATE, life } from "../src/zion/life/index";
import { easeHour, HOUR_STEP } from "../src/zion/page/hours";
import { SPOTS } from "../src/zion/life/arena";
import { DRIVES, LIFTS, SWINGS } from "../src/zion/life/machines";
import { network, skinY, WAVE } from "../src/zion/life/roads";
import { SKINS } from "../src/zion/plan";
import { MOODS } from "../src/zion/world";

const stuff = { plain: new THREE.MeshStandardMaterial(), glow: new THREE.MeshBasicMaterial() };
const beasts = new Beasts(stuff.plain, stuff.glow, false);
console.log("beasts made", JSON.stringify(beasts.took));
const loops = [...beasts.loops.courier, ...beasts.loops.great, ...beasts.loops.dray, ...beasts.loops.cliff, ...beasts.loops.wyrm];
/** A copy of an errand with its walks moved: the planted fault. */
const moved = (e: Errand, by: [number, number, number]): Errand => ({
  ...e,
  steps: e.steps.map((s) => (s.kind === "walk" ? { ...s, pts: s.pts.map((p) => [p[0] + by[0], p[1] + by[1], p[2] + by[2]] as [number, number, number]) } : { ...s, at: [s.at[0] + by[0], s.at[1] + by[1], s.at[2] + by[2]] as [number, number, number] })),
});

describe("zionnel's creatures", () => {
  it("are all drawn: none has more of a part than its mesh has room for", () => {
    // One too many and the card draws none of that part: the skydrays flew without wings.
    const most: Record<string, number> = {};
    const over: string[] = [];
    for (let hour = 0; hour < 24; hour += 1.5) {
      beasts.tick(hour * 100, hour, null);
      beasts.group.traverse((o) => {
        if (!(o instanceof THREE.InstancedMesh)) return;
        const room = o.instanceMatrix.count;
        most[o.uuid] = Math.max(most[o.uuid] ?? 0, o.count);
        if (o.count > room || (o.instanceColor && o.instanceColor.count < o.count)) over.push(`${o.uuid}: ${o.count} of ${room} at ${hour}`);
      });
    }
    expect(over).toEqual([]);
    expect(Object.values(most).filter((n) => n > 0).length).toBeGreaterThan(15);
  });
});

describe("zionnel life outdoors", () => {
  it("has a city of people on errands, on roads that join", () => {
    console.log("life", JSON.stringify({ errands: ERRANDS.length, citizens: CITIZENS.length, swings: SWINGS.length, lifts: LIFTS.length, loops: loops.length, ...network() }));
    expect(ERRANDS.length).toBeGreaterThan(600);
    expect(CITIZENS.length).toBeGreaterThanOrEqual(30);
    expect(network().joined).toBeGreaterThan(300);
  });
  it("keeps footing under every walker at every hour", () => {
    const faults = footless(ERRANDS);
    expect(faults.slice(0, 5)).toEqual([]);
    // (every way point by point, every errand: tests/zion-life-ways.test.ts, in four parts)
    // Planted: the same walkers four units off to the side, or a unit and a half in the air.
    const some = ERRANDS.filter((e) => e.kind === "porter").slice(0, 20);
    expect(footless(some.map((e) => moved(e, [0, 1.5, 0]))).length).toBeGreaterThan(some.length * 0.6);
    expect(footless(ERRANDS.filter((e) => e.kind === "mender").slice(0, 10).map((e) => moved(e, [4, 0, 4]))).length).toBeGreaterThan(0);
  });
  it("lets nobody appear or vanish in the open near the eye when the hours pass (Hostile Audit 4)", () => {
    expect(HOUR_STEP).toBeLessThan(HOUR_JUMP);
    // the page's +6 h: the hour shown eased step by step from 12 to 18, a picture every 50 ms, life ticked with it
    const run = (ease: (shown: number, target: number) => number, eye: THREE.Vector3, from: number, to: number, opts = {}) => {
      const l = life({ small: false, stuff, ...opts });
      let [hour, t, pops, steps] = [from, 100, 0, 0];
      for (let k = 0; k < 40; k++) l.tick((t += 0.05), hour, eye);
      while (Math.abs(hour - to) > 0.01 && steps < 400) {
        hour = ease(hour, to);
        l.tick((t += 0.05), hour, eye);
        pops += l.last.pops;
        steps++;
      }
      for (let k = 0; k < 40; k++) l.tick((t += 0.05), hour, eye), (pops += l.last.pops);
      return { pops, steps };
    };
    const street = new THREE.Vector3(-205, 157, -180);
    const now = run(easeHour, street, 12, 18);
    // a box of the Skull, whose watcher has no door, as the show's hours begin at 13
    const box = SPOTS.find((s) => s.kind === "box")!.at;
    const atBox = new THREE.Vector3(box[0] + 2, box[1] + 1.5, box[2] + 2);
    const show = run(easeHour, atBox, 12.6, 13.4);
    // Planted: the page's step as on cdfb27c0e (15 % of the gap, 0.9 h at first), and the doorless switched where they stand.
    const before = run((s, g) => (((s + ((((g - s + 36) % 24) - 12) * 0.15)) % 24) + 24) % 24, street, 12, 18);
    const showBefore = run(easeHour, atBox, 12.6, 13.4, { doorlessAsBefore: true });
    console.log("pops near the eye: +6 h", now.pops, "in", now.steps, "steps; at the box", show.pops, "| planted: the old step", before.pops, "; doorless as before", showBefore.pops);
    expect(now.pops).toBe(0);
    expect(show.pops).toBe(0);
    expect(before.pops).toBeGreaterThan(0);
    expect(showBefore.pops).toBeGreaterThan(0);
  });
  it("lets a change of weather throw no hide forward (audit A37)", () => {
    // life ticked picture by picture with the world's wind, still until 600 s, then the gale at once
    const wind = { value: MOODS.still.wind };
    const l = life({ small: false, stuff, s: { wind } });
    const s = SKINS.find((k) => k.id === "vermeil")!;
    const [x, z] = [s.x + s.a * 0.3, s.z + s.b * 0.2];
    let [prev, step, change] = [0, 0, 0];
    for (let k = 0; k <= 700 * 60; k += 1) {
      const t = k / 60;
      if (t < 590 && k % 60) continue; // a picture a second until near the change, then every picture
      if (t >= 600) wind.value = MOODS.gale.wind;
      l.tick(t, 15, null);
      const y = skinY(s, x, z, t);
      if (t > 590 && t < 600) step = Math.max(step, Math.abs(y - prev));
      if (t >= 600 && t < 600.05) change = Math.max(change, Math.abs(y - prev));
      prev = y;
    }
    console.log("A37 the hide's move in an ordinary picture", step.toFixed(4), "; in the picture the gale comes", change.toFixed(4), "; the wind now", WAVE.wind.toFixed(2));
    expect(change).toBeLessThan(Math.max(step * 3, 0.01));
    expect(WAVE.wind).toBeCloseTo(MOODS.gale.wind, 1);
    // With a world, its own wind and windT are read as they are: the feet keep to the hide the cloth and tents draw.
    const w2 = { wind: { value: 1.1 }, windT: { value: 777 } };
    const l2 = life({ small: false, stuff, s: w2 });
    l2.tick(800, 15, null);
    expect([WAVE.wind, WAVE.windT]).toEqual([1.1, 777]);
    // Planted: the hide worked out from the elapsed time times the wind, as before.
    const kept = WAVE.windT;
    WAVE.windT = null;
    const old = Math.abs(skinY(s, x, z, 600 + 1 / 60, MOODS.gale.wind) - skinY(s, x, z, 600, MOODS.still.wind));
    WAVE.windT = kept;
    expect(old).toBeGreaterThan(Math.max(step * 3, 0.01));
  });
  it("lets nobody pop however many page steps fall between two pictures", () => {
    // the page eases the hour by at most HOUR_STEP every 50 ms; life sees it once a picture: 1, 2 or 3 page steps between
    expect(HOUR_STEP / 0.05).toBeLessThan(HOUR_RATE);
    const eye = new THREE.Vector3(206, 114.9, 121.5); // Old Vermeil's lane
    const run = (a: number, b: number, per: number, rate = HOUR_RATE) => {
      const l = life({ small: false, stuff });
      let [hour, t, pops] = [a, 100, 0];
      for (let k = 0; k < 40; k++) l.tick((t += 0.05), hour, eye);
      for (let k = 0; k < 80 && Math.abs(((hour - b + 36) % 24) - 12) > 0.01; k++) {
        for (let j = 0; j < per; j++) hour = easeHour(hour, b);
        // planted: a picture's clock that hardly moves, as if the hour came all at once
        l.tick((t += rate === HOUR_RATE ? 0.05 * per : 0.001), hour, eye);
        pops += l.last.pops;
      }
      return pops;
    };
    const got: Record<string, number> = {};
    for (const [a, b] of [[6, 12], [23, 5]]) for (const per of [1, 2, 3]) got[`${a}-${b} x${per}`] = run(a, b, per);
    const jumped = run(6, 12, 2, 0);
    console.log("R30 A2 pops near the eye", JSON.stringify(got), "| planted, the hour all at once:", jumped);
    expect(Object.values(got).every((n) => n === 0)).toBe(true);
    expect(jumped).toBeGreaterThan(0);
  });
  it("lets the old phoenix leave its roost through nothing (Hostile Audit 3)", () => {
    expect(BURNER).not.toBeNull();
    const r = BURNER!.roost.at;
    // the path checked is the one flown: burnAt's bird, every twentieth of a second of the climb, the hang and the fall
    const flown: [number, number, number][] = [];
    for (let s = 0; s < BURN.climb + BURN.hang + BURN.fall; s += 0.05) flown.push(burnAt(s)!.bird!);
    expect(flown.length).toBe(burnPath(r).length);
    expect(flown.every((p, i) => Math.hypot(p[0] - burnPath(r)[i][0], p[1] - burnPath(r)[i][1], p[2] - burnPath(r)[i][2]) < 1e-9)).toBe(true);
    expect(clearOf(flown, BURN_ROOM, { ends: 0 })).toBe(true);
    // no leap anywhere along it (from the hang to the fall it leapt six units in one picture): at 60 a second,
    // never more than twice the farthest step of the climb's last second
    const fine = burnPath(r, 1 / 60);
    const steps = fine.slice(1).map((p, i) => Math.hypot(p[0] - fine[i][0], p[1] - fine[i][1], p[2] - fine[i][2]));
    const hangEnd = Math.round((BURN.climb + BURN.hang) * 60);
    const usual = Math.max(...steps.slice(hangEnd - 60, hangEnd - 1), ...steps.slice(hangEnd + 1, hangEnd + 60));
    console.log("A18 the step from hang to fall", steps[hangEnd - 1].toFixed(3), "usual near it", usual.toFixed(3));
    expect(steps[hangEnd - 1]).toBeLessThan(Math.max(usual * 2, 0.5));
    // Planted: the fall from the climb's axis, as on cdfb27c0e: six units from where the hang ended.
    const hungAt = fine[hangEnd - 1];
    expect(Math.hypot(hungAt[0] - r[0], hungAt[2] - r[2])).toBeGreaterThan(Math.max(usual * 2, 0.5));
    // Planted: from its old roost on the same tent, on a pole under the cloth, as on cdfb27c0e.
    const old = ROOSTS.filter((q) => q.skin === BURNER!.roost.skin).sort((a, b) => Math.hypot(a.at[0] - r[0], a.at[2] - r[2]) - Math.hypot(b.at[0] - r[0], b.at[2] - r[2]))[0];
    expect(clearOf(burnPath(old.at).slice(0, 30), BURN_ROOM, { ends: 0 })).toBe(false);
  });
  it("lets no flyer, swing or skiff pass through stone, cloth, bone or cable", () => {
    expect(loops.length).toBeGreaterThan(10);
    expect(blocked(loops)).toEqual([]);
    // Planted: a courier's loop sunk 60 units, into the towers; a swing turned through its own tower.
    const sunk = loopOf("sunk", beasts.loops.courier[0].pts.map((p) => [p[0], p[1] - 60, p[2]]), 2.5);
    expect(blocked([sunk], []).map((f) => f.id)).toEqual(["sunk"]);
    if (SWINGS.length) {
      const s = SWINGS[0];
      const through = { ...s, id: "through", b: [s.a[0] + (s.a[0] - s.b[0]), s.b[1], s.a[2] + (s.a[2] - s.b[2])] as [number, number, number] };
      expect(blocked([], [through]).length).toBeGreaterThan(0);
    }
  });
  it("always catches the one who falls on purpose", () => {
    expect(uncaught(DROP)).toEqual([]);
    // Planted: the dragon is two seconds late.
    if (DROP) expect(uncaught({ ...DROP, dCatch: DROP.dCatch + 20 }).length).toBe(1);
  });
  it("rides through nothing", () => {
    const list = rides(beasts);
    console.log("rides", list.map((r) => `${r.id} ${r.len.toFixed(0)}s`).join(", "));
    // Section 16's rides, every one: a great phoenix, a clinger, the Long Swings, a fog-skiff at night, a drop-and-catch,
    // a lap of Socketing, and the egg's way.
    expect(list.map((r) => r.id).sort()).toEqual(["clinger", "drop-and-catch", "egg-way", "fog-skiff", "great-phoenix", "long-swings", "socketing"]);
    const egg = list.find((r) => r.id === "egg-way");
    console.log("egg rope through rock at", egg?.through?.length ?? 0, "points", JSON.stringify(egg?.through?.slice(0, 3)));
    const bad = rideFaults(list);
    console.log("ride faults", JSON.stringify(bad));
    expect(bad).toEqual([]);
    // Planted: the phoenix ride forty units lower, through the towers.
    const low = list.map((r) => ({ ...r, through: undefined, at: (s: number) => { const v = r.at(s); return { eye: [v.eye[0], v.eye[1] - 120, v.eye[2]] as [number, number, number], look: v.look }; } }));
    expect(rideFaults(low).length).toBeGreaterThan(0);
  });
  it("drives everything that moves by wind, weight or wings, and keeps a hauler at every swing's landing", () => {
    expect(DRIVES.length).toBeGreaterThan(0);
    expect(undriven(ERRANDS)).toEqual([]);
    // Planted: the haulers go home, and a machine claims to run on nothing.
    expect(undriven(ERRANDS.filter((e) => e.kind !== "hauler")).length).toBe(SWINGS.length * 2 + LIFTS.length);
    expect(LIFTS.length).toBeGreaterThan(0);
    expect(undriven(ERRANDS, [...DRIVES, { id: "x", what: "a wheel", by: "nothing" as "wind", seen: "" }]).map((f) => f.id)).toContain("x");
  });
  it("gives everybody outdoors an errand with a reason, a beginning and an end", () => {
    expect(errandless(ERRANDS)).toEqual([]);
    const e = ERRANDS[0];
    expect(errandless([{ ...e, reason: "" }, { ...e, steps: e.steps.filter((s) => s.kind === "walk") }]).length).toBe(2);
  });
  it("gives named citizens a home, a job, a shift, two friends and a grudge", () => {
    expect(unknown(CITIZENS)).toEqual([]);
    const c = CITIZENS[0];
    expect(unknown([...CITIZENS.slice(1), { ...c, friends: ["Nobody Atall", c.friends[1]] }]).length).toBe(1);
    expect(unknown([...CITIZENS.slice(1), { ...c, grudge: "" }]).length).toBe(1);
    expect(unknown([...CITIZENS.slice(1), { ...c, homeId: "nowhere" }]).length).toBe(1);
  });
  it("has a table of at least 16 kinds of errand, each said both ways", () => {
    console.log("made", JSON.stringify(MADE));
    // The table, as the DONE file shows it: one row a kind, with a person of the books who does it.
    for (const k of KINDS) {
      const e = ERRANDS.find((x) => x.kind === k.id);
      const to = Object.entries(k.to).map(([a, b]) => `${a} ${Array.isArray(b) ? b.join("/") : b}`).join(" ");
      console.log(`TABLE | ${k.id} | ${k.who === "any" ? "any" : k.who.join("/")}${k.from ? " from " + k.from.join("/") : ""} | ${to} | ${k.out ?? "-"} | ${k.back ?? "-"} | ${k.there} / ${k.here} | ${e ? e.reason : k.say} | ${e ? e.back : k.home} | ${e?.id ?? "-"} |`);
    }
    expect(KINDS.length).toBeGreaterThanOrEqual(16);
    const made = new Set(ERRANDS.map((e) => e.kind));
    expect(KINDS.filter((k) => made.has(k.id)).length).toBeGreaterThanOrEqual(16);
    for (const k of KINDS) expect(k.say !== k.home && k.say.includes("{a}") && k.home.includes("{a}")).toBe(true);
    // Each errand of a person in the books carries their id; ids are not given twice, except a second errand of the
    // evening, which starts only after the day's has ended.
    const ids = ERRANDS.filter((e) => !e.evening).map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const day = new Map(ERRANDS.filter((e) => !e.evening).map((e) => [e.id, e]));
    for (const e of ERRANDS.filter((x) => x.evening && day.has(x.id))) expect(e.hours[0]).toBeGreaterThan(day.get(e.id)!.hours[1]);
    expect(ERRANDS.filter((e) => /\/(p|w)\d+$/.test(e.id)).length).toBeGreaterThan(1200);
  });
  it("says what is true both ways", () => {
    const list = ERRANDS.filter((e) => e.turn !== undefined);
    expect(untrue(list).slice(0, 5)).toEqual([]);
    // Planted: the way home says the way out; an egg carried home instead of a fish.
    const some = list.filter((e) => e.kind === "egg" || e.kind === "porter").slice(0, 20);
    expect(untrue(some.map((e) => ({ ...e, back: e.reason }))).length).toBe(some.length);
    const egg = list.filter((e) => e.kind === "egg").slice(0, 5);
    expect(untrue(egg.map((e) => ({ ...e, steps: e.steps.map((s, i) => (i === e.turn && s.kind === "walk" ? { ...s, load: "egg" as const } : s)) }))).length).toBe(egg.length);
  });
  it("keeps room for the load all the way, door to door", () => {
    // every fourth errand here, none (every errand at every point: tests/zion-life-ways.test.ts, in four parts)
    const some = ERRANDS.filter((e, i) => e.turn !== undefined && i % 4 === 0);
    const bad = cramped(some);
    console.log("cramped", bad.length, "of", some.length, JSON.stringify(bad.slice(0, 3)));
    expect(bad).toEqual([]);
    // Planted: loads four times as wide (a unit across): they meet rock and cables on most ways.
    expect(cramped(some, 3, 4).length).toBeGreaterThan(some.length * 0.05);
  });
  it("lets no companion walk through another", () => {
    const groups = ERRANDS.filter((e) => e.group);
    expect(groups.length).toBeGreaterThan(30);
    expect(throughCompanions(groups)).toEqual([]);
    // Planted: each walks the first's own way, a fifth of a second behind it, and stands where the first stands.
    const lead = new Map(groups.filter((e) => e.group!.k === 0).map((e) => [e.id, e]));
    const tight = groups.slice(0, 80).map((e) => {
      const l = lead.get(e.group!.lead) ?? e;
      return { ...e, steps: l.steps, period: l.period, offset: l.offset - 0.2 * e.group!.k };
    });
    const many = new Set(groups.filter((e) => e.group!.k > 0).map((e) => e.group!.lead)).size;
    expect(throughCompanions(tight).length).toBeGreaterThanOrEqual(Math.min(5, Math.ceil(many * 0.6)));
  });
  it("counts people at 8, 12, 20 and 3: a crowd at noon, on every well-used bridge", () => {
    for (const h of [3, 8, 12, 20]) {
      const c = countAt(ERRANDS, h, 1000);
      console.log("hour", h, "out", c.out, "busy", c.busy, JSON.stringify(Object.fromEntries([...c.on.entries()].filter(([k]) => !k.startsWith("bridge-") && !k.startsWith("skin ") || k === "skin vermeil"))), "bridges", [...c.on.keys()].filter((k) => k.startsWith("bridge-")).length);
    }
    const faults = thin(ERRANDS, WELL_USED);
    expect(faults.slice(0, 8)).toEqual([]);
    // Planted: everybody out all night long; the people at work on the bridges gone home.
    expect(thin(ERRANDS.map((e) => ({ ...e, hours: [0, 24] as [number, number] })), WELL_USED).map((f) => f.id)).toContain("3");
    expect(thin(ERRANDS.filter((e) => !["mender", "knots", "fisher", "splint", "fryer", "watcher"].includes(String(e.kind))), WELL_USED).length).toBeGreaterThan(10);
  });
  it("lets nobody appear or vanish in the open", () => {
    const some = ERRANDS.filter((_, i) => i % 5 === 0);
    expect(inTheOpen(some)).toEqual([]);
    // Planted: the change made at once, wherever they are.
    expect(inTheOpen(some, (_e, _shown, want) => want).length).toBeGreaterThan(10);
  });
  it("gives no two neighbours the same look, and slides no foot", () => {
    expect(twins(ERRANDS)).toEqual([]);
    // Planted: one seed for everybody of a calling.
    expect(twins(ERRANDS.map((e) => ({ ...e, who: lookOf(e.who.calling, 7) })) ).length).toBeGreaterThan(10);
    expect(sliding(ERRANDS)).toEqual([]);
    // Planted: the foot goes back a sixth slower than the body goes on.
    expect(sliding(ERRANDS, 1.2).length).toBeGreaterThan(0);
  });
  it("rests every load on what carries it", () => {
    const gaps = loadGaps();
    console.log("load gaps", JSON.stringify(gaps.map((g) => [g.load, +g.gap.toFixed(3)])));
    expect(gaps.filter((g) => Math.abs(g.gap) > 0.05)).toEqual([]);
    // Planted: the basket's base set where it was on 27 December, a hand's width over the head.
    expect(loadGaps(0.19).filter((g) => Math.abs(g.gap) > 0.05).map((g) => g.load)).toEqual(["basket"]);
  });
  it("dresses whoever sits so that nothing goes through the seat (A31: apron strings like shins behind the bench)", () => {
    expect(seatedWearBelow()).toEqual([]);
    // Planted: the standing garments on a seated body, as before: apron strings, aprons, coat and cloak through the seat.
    expect(seatedWearBelow(true).map((f) => f.calling).sort()).toEqual(["carver", "fogfolk", "kettler", "rigger", "wingfolk"]);
  });
  it("holds what is carried far off with arms (FINISH 8b: no box floating before the coat)", () => {
    // every way of holding has a hand on its load, within 3 cm of the box or the pole
    expect(farHoldGaps()).toEqual([]);
    // the drawing puts the hold's arms on whoever carries, in the coat's colour, and takes them away when the hands are empty
    const far = new Far({ carver: 1, rigger: 0, wingfolk: 0, kettler: 0, fogfolk: 0 }, 1, 0, stuff.plain);
    const who = lookOf("carver", 7);
    const kinds = Object.keys(FAR_HOLDS) as FarHoldKind[];
    const scale = (kd: FarHoldKind) => Math.hypot(...Array.from(far.arms[kinds.indexOf(kd)].instanceMatrix.array.slice(0, 3)));
    for (const [load, kd] of [["tray", "front"], ["barrel", "barrel"], ["basket", "basket"], ["lantern", "pole"], ["yoke", "yoke"]] as const) {
      expect(farHoldOf(load)?.kind).toBe(kd);
      far.place(0, 0, who, [0, 0, 0], 0, 0.3, false, load);
      expect(kinds.filter((k) => scale(k) > 0)).toEqual([kd]);
    }
    far.place(0, 0, who, [0, 0, 0], 0, 0.3, false, null);
    expect(kinds.filter((k) => scale(k) > 0)).toEqual([]);
    // Planted: the arms left out (as the far figure was until now), and the hands where the arms hung beside the coat.
    const none = Object.fromEntries(kinds.map((k) => [k, { ...FAR_HOLDS[k], hands: [] }])) as unknown as typeof FAR_HOLDS;
    expect(farHoldGaps(none).map((f) => f.kind)).toEqual(kinds);
    const hanging = Object.fromEntries(kinds.map((k) => [k, { ...FAR_HOLDS[k], hands: FAR_HOLDS[k].hands.map(([x]) => [Math.sign(x || 1) * 0.24, 0.75, 0] as [number, number, number]) }])) as typeof FAR_HOLDS;
    expect(new Set(farHoldGaps(hanging).map((f) => f.kind))).toEqual(new Set(kinds));
  });
  it("lands its couriers and its skydray, with somebody there to hand over", () => {
    console.log("posts", POSTS.length, "ferries", FERRIES.length, "keepers", ERRANDS.filter((e) => e.post).length);
    expect(POSTS.length).toBeGreaterThanOrEqual(2);
    expect(FERRIES.length).toBeGreaterThanOrEqual(1);
    expect(unmet(ERRANDS)).toEqual([]);
    // Planted: the keepers stay at home.
    expect(unmet(ERRANDS.filter((e) => !e.post)).length).toBeGreaterThanOrEqual(POSTS.length * 2);
  });
  it("draws all of it in under 3 ms a picture", () => {
    const l = life({ small: false, stuff });
    const eye = new THREE.Vector3(200, 160, 200);
    for (let i = 0; i < 10; i++) l.tick(i / 60, 12, eye);
    // The best of three runs of a second each: other jobs share the computer.
    let ms = Infinity;
    for (let run = 0; run < 3; run++) {
      const t0 = performance.now();
      for (let i = 0; i < 60; i++) l.tick(10 + run + i / 60, 12, eye);
      ms = Math.min(ms, (performance.now() - t0) / 60);
    }
    console.log("life tick", ms.toFixed(2), "ms", JSON.stringify(l.last), JSON.stringify(l.took));
    expect(ms).toBeLessThan(3);
  });
});

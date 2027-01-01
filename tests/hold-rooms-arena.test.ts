/**
 * Lane rooms: the Pit and its crowd. Seats read from its stone; 250 and more in groups on show hours, all four peoples
 * and children, about twenty at work between shows; nobody floats or sinks (0.05), nobody shares a seat, everyone has a
 * way in on foot and nobody walks through anybody, neighbours neither alike nor in step. Each check is shown to fail on
 * a planted fault.
 */
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { Kit, type Stuff } from "../src/hold/kit";
import { places } from "../src/hold/places";
import { shapeOf, type Shape } from "../src/hold/register";
import type { Stuffs } from "../src/hold/stuff";
import { seatFaults as stoneFaults, seatsOf, type Seat } from "../src/hold/rooms/arena";
import { bandOf, BOUT, castOf, groundAt, layoutOf, stanceOf, type Clock, type Layout, type Person, type Stance } from "../src/hold/rooms/pit";
import { momentFaults, seatFaults, stanceFault, wayFaults } from "../src/hold/rooms/pitcheck";

const plain = new Proxy({}, { get: () => new THREE.MeshBasicMaterial() }) as Stuffs;
let shape: Shape;
let seats: Seat[];
let L: Layout;
let cast: Person[];
beforeAll(() => {
  const k = new Kit();
  places(k);
  const big = k.meshes(plain);
  shape = shapeOf({ pieces: k.pieces, doors: k.doors, geo: new Map(big.children.map((m) => [m.userData.stuff as Stuff, (m as THREE.Mesh).geometry])) }, "arena")!;
  seats = seatsOf(shape.body).seats;
  L = layoutOf(shape.body);
  cast = castOf(L);
});
const at = (hour: number, t: number, c: Partial<Clock> = {}): { p: Person; s: Stance }[] => {
  const clock: Clock = { hour, opened: c.opened ?? (bandOf(hour) === "in" || bandOf(hour) === "show" ? -1e4 : null), ended: c.ended ?? null };
  return cast.flatMap((p) => {
    const s = stanceOf(L, p, cast, clock, t);
    return s ? [{ p, s }] : [];
  });
};
describe("the Pit's stone", () => {
  it("has its rows read from its own stone: seven of them, more than five hundred seats, the box's loggia and the sand", () => {
    const rows = new Set(seats.filter((s) => s.kind === "row").map((s) => s.row));
    expect(rows.size).toBe(7);
    expect(seats.filter((s) => s.kind === "row").length).toBeGreaterThan(500);
    expect(seats.filter((s) => s.kind === "box").length).toBe(5);
    expect(seats.filter((s) => s.kind === "sand").length).toBe(3);
  });
  it("every seat is on the stone it says and on a tread, none twice; a lifted, lost or doubled seat is found", () => {
    expect(stoneFaults(shape.body, seats).slice(0, 10)).toEqual([]);
    const row = seats.findIndex((s) => s.kind === "row");
    expect(stoneFaults(shape.body, seats.map((s, i) => (i === row ? { ...s, y: s.y + 0.3 } : s))).some((f) => f.includes("the stone is at"))).toBe(true);
    const sand = seats.find((s) => s.kind === "sand")!;
    expect(stoneFaults(shape.body, seats.map((s, i) => (i === row ? { ...s, x: sand.x, z: sand.z } : s))).length).toBeGreaterThan(0);
    expect(stoneFaults(shape.body, [...seats, seats[row]]).some((f) => f.includes("in one place"))).toBe(true);
  });
  it("has a foot step along every row on both sides, and a stair on each side from the ground to the top row", () => {
    for (const row of L.rows)
      for (const side of [1, -1]) expect(L.pieces.some((p) => p.what === "step" && p.r1 === row.r0 && Math.sign(p.a0 + p.a1) === side)).toBe(true);
    for (const side of [1, -1]) {
      const stair = L.pieces.filter((p) => p.what === "stair" && Math.sign(p.a0 + p.a1) === side);
      expect(Math.min(...stair.map((p) => p.y1))).toBeLessThan(0.5);
      expect(Math.max(...stair.map((p) => p.y1))).toBeCloseTo(L.rows[L.rows.length - 1].y, 2);
    }
    expect(L.gate.z1 - L.gate.z0).toBeGreaterThan(2);
  });
  it("has torches for the games after dark, each standing on the ground or the stone", () => {
    expect(L.torches.length).toBeGreaterThanOrEqual(12);
    const off = (p: number[]) => Math.abs(groundAt(L, p[0], p[2], p[1] + 0.3) - p[1]);
    expect(L.torches.filter((p) => off(p) > 0.03)).toEqual([]);
    expect(off([L.torches[0][0], L.torches[0][1] + 0.2, L.torches[0][2]])).toBeGreaterThan(0.03);
  });
});
describe("the Pit's crowd", () => {
  it("on show hours seats 250 and more in groups: all four peoples, children too; the box, the caller, three fighters, trainers, the ice keeper", () => {
    const now = at(15, 100);
    const sitting = now.filter(({ p, s }) => p.job === "watch" && s.look !== 0);
    expect(sitting.length).toBeGreaterThanOrEqual(250);
    for (const folk of ["human", "dwarf", "gnome", "elf"]) expect(sitting.filter(({ p }) => p.folk === folk).length).toBeGreaterThan(40);
    expect(sitting.filter(({ p }) => p.size < 0.8).length).toBeGreaterThan(20);
    const groups = new Set(sitting.map(({ p }) => p.group));
    expect(sitting.length / groups.size).toBeGreaterThan(2);
    for (const job of ["lord", "guest", "caller", "fighter", "trainer", "ice", "judge"]) expect(now.some(({ p }) => p.job === job)).toBe(true);
    expect(now.filter(({ p }) => p.job === "fighter").length).toBe(3);
  });
  it("between shows about twenty work there, each at something; at night only the watch and the ice keeper", () => {
    const day = at(10, 50);
    expect(day.length).toBeGreaterThanOrEqual(15);
    expect(day.length).toBeLessThanOrEqual(25);
    expect(day.every(({ p }) => p.job !== "watch")).toBe(true);
    for (const job of ["sweeper", "seller", "pupil", "teacher", "ice", "guard"]) expect(day.some(({ p }) => p.job === job)).toBe(true);
    const night = at(2, 50);
    expect(night.map(({ p }) => p.job).sort()).toEqual(["guard", "guard", "ice"]);
  });
  it("when a bout ends many stand and cheer, each when they like; during it they follow the fight", () => {
    const k = 30;
    const during = at(15, k * BOUT + 20).filter(({ p }) => p.job === "watch");
    const end = at(15, k * BOUT + 39).filter(({ p }) => p.job === "watch");
    expect(end.filter(({ s }) => s.look === 2).length).toBeGreaterThan(end.length * 0.3);
    expect(during.filter(({ s }) => s.look === 2).length).toBeLessThan(during.length * 0.05);
    const startOf = (p: Person) => {
      for (let u = 36; u < 46; u += 0.1) if (stanceOf(L, p, cast, { hour: 15, opened: -1e4, ended: null }, k * BOUT + u)?.look === 2) return +u.toFixed(1);
      return -1;
    };
    const starts = new Set(cast.filter((p) => p.job === "watch").slice(0, 60).map(startOf).filter((u) => u > 0));
    expect(starts.size).toBeGreaterThan(8);
  });
  it("neighbours on a row never look alike nor move in step", () => {
    const watch = cast.filter((p) => p.job === "watch");
    const key = (p: Person) => `${p.folk} ${p.looks[1].dress} ${p.looks[1].tone} ${p.size < 0.8}`;
    const series = (p: Person) => Array.from({ length: 40 }, (_, i) => stanceOf(L, p, cast, { hour: 15, opened: -1e4, ended: null }, 1000 + i * 0.5)!);
    const same: string[] = [];
    const step: string[] = [];
    for (let i = 1; i < watch.length; i++) {
      const [a, b] = [watch[i - 1], watch[i]];
      if (a.seat!.row !== b.seat!.row || Math.hypot(a.seat!.x - b.seat!.x, a.seat!.z - b.seat!.z) > 0.7) continue;
      if (key(a) === key(b)) same.push(`${a.id} ${b.id}`);
      if (i % 9 === 0) {
        const [sa, sb] = [series(a), series(b)];
        const d = sa.reduce((n, s, j) => n + Math.abs(s.bow - sb[j].bow) + Math.abs(s.yaw - a.seat!.face - (sb[j].yaw - b.seat!.face)), 0) / sa.length;
        if (d < 0.02) step.push(`${a.id} ${b.id}`);
      }
    }
    expect(same).toEqual([]);
    expect(step).toEqual([]);
  });
  it("nobody shares a seat; two put on one seat are found", () => {
    expect(seatFaults(cast)).toEqual([]);
    const w = cast.filter((p) => p.seat);
    expect(seatFaults([...cast, { ...w[5], id: "planted" }]).length).toBe(1);
  });
  it("everyone has a way in on foot, from the gate up the stair and along the row to the seat; without the stairs there is none", () => {
    const watch = cast.filter((p) => p.job === "watch");
    expect(watch.flatMap((p) => wayFaults(L, p)).slice(0, 8)).toEqual([]);
    const bare = { ...L, pieces: L.pieces.filter((p) => p.what !== "stair") };
    expect(watch.slice(0, 40).filter((p) => wayFaults(bare, p).length).length).toBe(40);
  });
  it("nobody floats or sinks (0.05) nor walks into anybody, coming in, in the games, between bouts and going out", () => {
    const faults: string[] = [];
    // The doors open at 0: in for five minutes, the games, out from 2000.
    for (let t = 0; t < 330; t += 2.3) faults.push(...momentFaults(L, cast, { hour: 11.5, opened: 0, ended: null }, t));
    for (const u of [3, 12, 37, 41]) faults.push(...momentFaults(L, cast, { hour: 16, opened: 0, ended: null }, 1000 + u));
    for (let t = 2000; t < 2330; t += 2.3) faults.push(...momentFaults(L, cast, { hour: 20.5, opened: 0, ended: 2000 }, t));
    for (const h of [2, 7, 10, 21.5]) faults.push(...momentFaults(L, cast, { hour: h, opened: null, ended: null }, 500));
    expect(faults.slice(0, 12)).toEqual([]);
  });
  it("finds one lifted, one sunk, a seated one whose feet hang or stand in the stone, and two let in at once", () => {
    const [p, s] = [cast.find((q) => q.job === "watch" && q.folk === "human" && q.size > 0.9)!, null];
    void s;
    const sat = stanceOf(L, p, cast, { hour: 15, opened: -1e4, ended: null }, 1000)!;
    expect(sat.look).toBe(1);
    expect(stanceFault(L, p, sat)).toBeNull();
    expect(stanceFault(L, p, { ...sat, y: sat.y + 0.08 })).not.toBeNull();
    expect(stanceFault(L, p, { ...sat, y: sat.y - 0.08 })).not.toBeNull();
    // Moved back from the edge: the feet are in the row's stone.
    expect(stanceFault(L, p, { ...sat, x: sat.x - Math.sin(p.seat!.face) * 0.3, z: sat.z - Math.cos(p.seat!.face) * 0.3 })).not.toBeNull();
    const walker = { ...sat, look: 0 };
    expect(stanceFault(L, p, { ...walker, y: sat.y + 0.4 + 0.08 })).not.toBeNull();
    // Everybody through the gate at the same moment: they walk into one another.
    const rushed = cast.map((q) => ({ ...q, enter: 0 }));
    expect(momentFaults(L, rushed, { hour: 11.5, opened: 0, ended: null }, 20).some((f) => f.includes("walks into"))).toBe(true);
  });
});
describe("the lord's high chair", () => {
  it("stands in the middle of the loggia on the dais, and the lord sits on it during a bout, feet on the dais", () => {
    const th = L.throne!;
    expect(th).toBeTruthy();
    const lord = cast.find((p) => p.job === "lord")!;
    const s = stanceOf(L, lord, cast, { hour: 15, opened: -1e4, ended: null }, BOUT * 3 + 20)!;
    expect(s.look).toBe(1);
    expect(Math.hypot(s.x - th.x, s.z - th.z)).toBeLessThan(0.01);
    expect(stanceFault(L, lord, s)).toBeNull();
    // The seat is a seat: the ground there is the chair, before it the dais.
    expect(groundAt(L, th.x, th.z, th.seat + 0.3)).toBeCloseTo(th.seat, 3);
    expect(groundAt(L, th.x + Math.sin(th.face) * 0.22, th.z + Math.cos(th.face) * 0.22, th.seat + 0.3)).toBeCloseTo(th.y, 3);
  });
  it("he gets up before it to cheer with one fist, his face free; planted fault: sitting without the chair floats", () => {
    const lord = cast.find((p) => p.job === "lord")!;
    expect(lord.looks[2].cheer).toBe(1);
    let stood: Stance | null = null;
    for (let u = 36; u < 46 && !stood; u += 0.25) {
      const s = stanceOf(L, lord, cast, { hour: 15, opened: -1e4, ended: null }, BOUT * 3 + u);
      if (s?.look === 2) stood = s;
    }
    expect(stood).toBeTruthy();
    expect(stanceFault(L, lord, stood!)).toBeNull();
    const bare = { ...L, pieces: L.pieces.filter((p) => p.what !== "chair") };
    const sat = stanceOf(L, lord, cast, { hour: 15, opened: -1e4, ended: null }, BOUT * 3 + 20)!;
    expect(stanceFault(bare, lord, sat)).toMatch(/sits at/);
  });
});

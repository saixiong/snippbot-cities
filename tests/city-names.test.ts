// @vitest-environment jsdom
/** The names the module writes on the picture, in every city (src/city/names.ts). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { floorsOf } from "../src/city/floors";
import { bare, CLOSE, type Mark, Names, nearest, Sight } from "../src/city/names";
import type { Hit, Point } from "../src/city/types";

const boxes: HTMLElement[] = [];
/** Buildings at points of the picture, and the names over them. */
const make = (at: Record<string, Point | null>, wide = 1280, covered?: { left: number; right: number; top?: number; bottom?: number }) => {
  const box = document.body.appendChild(document.createElement("div"));
  boxes.push(box);
  Object.defineProperty(box, "clientWidth", { value: wide });
  Object.defineProperty(box, "clientHeight", { value: covered?.bottom ? 800 : 0 });
  const city = { at, quiet: false, called: {} as Record<string, string>, asked: [] as string[], marks: [] as Mark[] };
  const names = new Names(box, {
    ids: () => Object.keys(city.at),
    name: (id) => city.called[id] ?? id,
    top: (id) => (city.asked.push(id), city.at[id] ?? null),
    marks: () => city.marks,
    quiet: () => city.quiet,
    covered: covered && (() => covered),
  });
  const all = () => [...box.querySelectorAll<HTMLElement>(".cv-name")];
  return {
    ...{ city, names, all },
    seen: () => all().filter((e) => e.style.visibility !== "hidden").map((e) => e.textContent),
    where: (id: string) => /translate\((-?[\d.]+)px, (-?[\d.]+)px\)$/.exec(all().find((e) => e.textContent === (city.called[id] ?? id))!.style.transform)?.slice(1).map(Number),
    /** a picture, some time later */
    later: (ms: number) => (vi.advanceTimersByTime(ms), names.picture()),
  };
};
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }));
afterEach(() => {
  vi.useRealTimers();
  boxes.splice(0).forEach((b) => b.remove());
});
const is = (h: Hit) => h && (h.kind === "building" ? h.id : h.kind);
/** Somebody, and a floor. */
const body = (name: string, at: Point | null): Mark => ({ key: `person ${name}`, name, hit: { kind: "person", words: `${name}, a miller` }, at: () => at });
const level = (i: number, at: Point): Mark => ({ key: `floor ${i}`, name: `Floor ${i}`, hit: { kind: "floor", floor: i }, at: () => at, beside: true });
/** How high each stands. */
const heights = (v: { all(): HTMLElement[] }) => v.all().map((e) => Number(/translate\([^)]*\) translate\([^,]*, ([-\d.]+)px\)/.exec(e.style.transform)![1]));
/** A row of buildings far enough from each other. */
const row = (n: number, step = 50) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`h${i}`, [60, 40 + i * step] as Point]));

describe("names on the picture", () => {
  it("stand over their buildings, with their foot on the top", () => {
    const v = make({ mill: [100, 80], well: [400.26, 90], far: null });
    v.city.called.mill = "The Mill";
    v.names.set(true);
    expect(v.seen()).toEqual(["The Mill", "well"]);
    expect(v.where("mill")).toEqual([100, 80]);
    expect(v.where("well")).toEqual([400.3, 90]);
    expect(v.all()[0].style.transform).toMatch(/^translate\(-50%, -100%\)/);
  });
  it("are never one over another: the one that matters more stays", () => {
    const v = make({ castle: [200, 100], hut: [210, 105], barn: [200, 130] });
    v.names.set(true);
    expect(v.seen()).toEqual(["castle", "barn"]);
    v.city.at.hut = [500, 100];
    v.later(400);
    expect(v.seen()).toEqual(["castle", "barn", "hut"]);
  });
  it("aren't written under what covers the foot of the picture, a phone's sheet", () => {
    const v = make({ under: [200, 700], half: [400, 645], over: [600, 640] }, 1280, { left: 0, right: 0, bottom: 160 });
    v.names.set(true);
    expect(v.seen()).toEqual(["over"]);
  });
  it("nor under what covers its head", () => {
    const v = make({ under: [200, 110], below: [400, 160] }, 1280, { left: 0, right: 0, top: 100 });
    v.names.set(true);
    expect(v.seen()).toEqual(["below"]);
  });
  it("aren't cut off at the top either", () => {
    const v = make({ high: [200, 12], low: [400, 22] });
    v.names.set(true);
    expect(v.seen()).toEqual(["low"]);
  });
  it("say whose they are at a point, a little round them for a finger", () => {
    const v = make({ mill: [100, 80], well: [400, 90] });
    expect(is(v.names.at(100, 70))).toBe(null); // none are written yet
    v.names.set(true);
    expect([is(v.names.at(100, 70)), is(v.names.at(120, 61)), is(v.names.at(400, 85))]).toEqual(["mill", "mill", "well"]);
    expect([is(v.names.at(100, 81)), is(v.names.at(100, 58)), is(v.names.at(140, 70))]).toEqual([null, null, null]);
    expect([is(v.names.at(100, 87, 8)), is(v.names.at(100, 53, 8))]).toEqual(["mill", "mill"]);
    v.city.at.mill = null; // it went behind something
    v.later(20);
    expect(is(v.names.at(100, 70))).toBe(null);
    v.city.quiet = true;
    v.later(20);
    expect(is(v.names.at(400, 85))).toBe(null);
  });
  it("aren't cut off at the picture's edge or under the panel", () => {
    // Each is about 45 pixels wide.
    const at: Record<string, Point> = { edge: [10, 80], open: [240, 80], tips: [890, 80], under: [990, 80] };
    const v = make(at, 1280, { left: 0, right: 385 });
    v.names.set(true);
    expect(v.seen()).toEqual(["open"]);
    const w = make(at);
    w.names.set(true);
    expect(w.seen()).toEqual(["open", "tips", "under"]);
  });
  it("keep a little room between them", () => {
    // Each is about 6.8 pixels wide for a letter, with 18 round it.
    const wide = 4 * 6.8 + 18;
    const v = make({ aaaa: [200, 100], bbbb: [200 + wide + 7, 100], cccc: [200, 124] });
    v.names.set(true);
    expect(v.seen()).toEqual(["aaaa"]);
    v.city.at = { aaaa: [200, 100], bbbb: [200 + wide + 9, 100], cccc: [200, 126] };
    v.later(400);
    expect(v.seen()).toEqual(["aaaa", "bbbb", "cccc"]);
  });
  it("are 22 at most, and 8 on a phone", () => {
    const [wide, phone] = [make(row(40)), make(row(40), 390)];
    for (const v of [wide, phone]) v.names.set(true);
    expect(wide.seen()).toHaveLength(22);
    expect(phone.seen()).toEqual(Array.from({ length: 8 }, (_, i) => `h${i}`));
  });
  it("go with their building with every picture, and only a few looks are taken at all of them", () => {
    const v = make({ ...row(3), hidden: null, crowded: [61, 41] });
    v.names.set(true);
    expect(v.city.asked).toHaveLength(5);
    v.city.asked.length = 0;
    v.city.at.h0 = [300, 40];
    v.city.at.h1 = null;
    v.later(16);
    expect(v.where("h0")).toEqual([300, 40]);
    expect(v.seen()).toEqual(["h0", "h2"]);
    expect(v.city.asked).toEqual(["h0", "h1", "h2"]); // only those that are written
    v.city.at.h1 = [60, 90];
    v.later(16);
    expect(v.seen()).toEqual(["h0", "h1", "h2"]);
  });
  it("follow the city: another name, a building that is gone, a new one", () => {
    const v = make(row(2));
    v.names.set(true);
    v.city.called.h0 = "The Hall";
    v.city.at = { h0: [60, 40], new: [60, 200] };
    v.later(400);
    expect(v.seen()).toEqual(["The Hall", "new"]);
    expect(v.all()).toHaveLength(2);
  });
  it("are gone on a ride, and come back after it", () => {
    const v = make(row(3));
    v.names.set(true);
    v.city.quiet = true;
    v.later(16);
    expect(v.all()).toEqual([]);
    v.city.quiet = false;
    v.later(400);
    expect(v.seen()).toHaveLength(3);
  });
  it("are written at once when they are asked for, and all gone when they aren't", () => {
    const v = make(row(3));
    v.later(1000);
    expect(v.all()).toEqual([]);
    v.names.set(true);
    expect(v.seen()).toHaveLength(3);
    v.names.set(false);
    expect(v.all()).toEqual([]);
    v.later(1000);
    expect(v.all()).toEqual([]);
    v.names.set(true);
    expect(v.seen()).toHaveLength(3);
  });
  it("aren't one over another either when the last picture of a move came right after a look", () => {
    // A drawing need not draw while nothing moves, so no other picture comes.
    const v = make({ castle: [200, 100], hut: [500, 100] });
    v.names.set(true);
    v.city.at.hut = [205, 100];
    v.later(50);
    vi.advanceTimersByTime(1000);
    expect(v.seen()).toEqual(["castle"]);
    v.names.set(false);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("of floors stand to the left of them, and of people over their heads, before the buildings'", () => {
    const v = make({ mill: [400, 100] });
    v.city.marks = [level(1, [300, 200]), body("Ada", [400, 105])];
    v.names.set(true);
    expect(v.seen()).toEqual(["Floor 1", "Ada"]); // the mill's would lie over Ada's
    expect(v.where("Floor 1")).toEqual([294, 200]);
    expect(v.all()[0].style.transform).toMatch(/^translate\(-100%, -50%\)/);
    expect(v.where("Ada")).toEqual([400, 105]);
    // "Floor 1" is about 66 pixels wide and 20 high
    expect([v.names.at(290, 208), v.names.at(230, 192), v.names.at(297, 200), v.names.at(290, 212)]).toEqual([{ kind: "floor", floor: 1 }, { kind: "floor", floor: 1 }, null, null]);
    expect(v.names.at(400, 100)).toEqual({ kind: "person", words: "Ada, a miller" });
  });
  it("of people make room for each other by going up, twice at most, with a line down to them", () => {
    const v = make({});
    v.city.marks = ["Ada", "Ben", "Cid", "Dot"].map((name, i) => body(name, [300 + i, 200]));
    v.names.set(true);
    expect(v.seen()).toEqual(["Ada", "Ben", "Cid"]);
    expect(["Ada", "Ben", "Cid"].map((n) => v.where(n)![1])).toEqual([200, 174, 148]);
    expect(v.all().map((e) => e.style.getPropertyValue("--up"))).toEqual(["0px", "26px", "52px"]);
    expect(v.names.at(301, 165)).toEqual({ kind: "person", words: "Ben, a miller" });
    v.city.marks.shift(); // Ada went out: they come down again
    v.later(400);
    expect(["Ben", "Cid", "Dot"].map((n) => v.where(n)![1])).toEqual([200, 174, 148]);
  });
  it("of floors that lie close together stand one on the other, the lowest at the bottom, and every one is there on a phone too, with the people", () => {
    const v = make({}, 390);
    v.city.marks = [...Array.from({ length: 9 }, (_, i) => level(i, [300, 500 - i * 9])), body("Ada", [200, 480])];
    v.names.set(true);
    expect(v.seen()).toEqual([...Array.from({ length: 9 }, (_, i) => `Floor ${i}`), "Ada"]);
    const high = heights(v).slice(0, 9);
    expect(high[0]).toBe(500);
    for (let i = 1; i < 9; i++) expect(high[i - 1] - high[i], `${i}`).toBeCloseTo(25.5, 1); // 20 high, and room between them
    expect(v.names.at(290, high[4])).toEqual({ kind: "floor", floor: 4 });
    expect(v.all().map((e) => e.style.getPropertyValue("--up"))).toEqual(Array(10).fill("0px")); // no line: it isn't a head's
    // far enough apart each is level with its floor
    v.city.marks = [level(0, [300, 500]), level(1, [300, 460])];
    v.later(400);
    expect([v.where("Floor 0")![1], v.where("Floor 1")![1]]).toEqual([500, 460]);
  });
  it("of floors that lie close together under the top of the picture come down to it, and push the others down", () => {
    const v = make({}, 390, { left: 0, right: 0, top: 50, bottom: 300 });
    v.city.marks = Array.from({ length: 9 }, (_, i) => level(i, [300, 140 - i * 10]));
    v.names.set(true);
    expect(v.seen()).toEqual(Array.from({ length: 9 }, (_, i) => `Floor ${i}`));
    const high = heights(v);
    expect(high[8]).toBe(60); // no less than half its height from the top
    for (let i = 1; i < 9; i++) expect(high[i - 1] - high[i], `${i}`).toBeCloseTo(25.5, 1);
    // one whose floor isn't in the picture has none; and of too many for the picture as many as there is room for
    v.city.marks.push(level(9, [300, 40]));
    v.later(400);
    expect(v.seen()).toHaveLength(9);
    // (in the middle: neither from the lowest up nor from the highest down is there room for all, but there is in the picture)
    v.city.marks = Array.from({ length: 17 }, (_, i) => level(i, [300, 350 - i * 9]));
    v.later(400);
    expect(v.seen()).toHaveLength(17); // 450 pixels
    v.city.marks = Array.from({ length: 30 }, (_, i) => level(i, [300, 400 - i * 10]));
    v.later(400);
    expect(v.seen()).toHaveLength(17);
  });
  it("of floors lie over the floor's end where there is no room beside it, rather than be cut off", () => {
    const v = make({}, 1280, { left: 190, right: 400 });
    v.city.marks = [level(0, [230, 300]), level(1, [300, 200]), body("Ada", [262, 312])];
    v.names.set(true);
    // about 66 pixels wide: it ends 256 from the left, and not 224
    expect(v.where("Floor 0")![0]).toBeCloseTo(190 + 7 * 6.8 + 18.5, 1);
    expect(v.where("Floor 1")).toEqual([294, 200]);
    expect(v.where("Ada")![1]).toBeLessThan(290); // and she makes room for it
    v.city.marks[0].at = () => [280, 300]; // it moved to the right
    v.later(400);
    expect(v.where("Floor 0")![0]).toBe(274);
  });
  it("of floors are there however long they are and wherever the free part of the picture begins", () => {
    for (let left = 100; left < 101; left += 0.13)
      for (let n = 1; n < 40; n++) {
        const v = make({}, 1280, { left, right: 400 });
        v.city.marks = [{ ...level(0, [110, 300]), name: "x".repeat(n) }];
        v.names.set(true);
        expect(v.seen(), `${n} letters from ${left}`).toHaveLength(1);
        v.names.set(false);
      }
  });
  it("go with somebody who walks, and wait for whoever is behind something", () => {
    let at: Point | null = [300, 200];
    const v = make({});
    v.city.marks = [{ ...body("Ada", null), at: () => at }];
    v.names.set(true);
    at = [320, 210];
    v.later(16);
    expect(v.where("Ada")).toEqual([320, 210]);
    at = null;
    v.later(16);
    expect(v.seen()).toEqual([]);
    at = [340, 220];
    v.later(16);
    expect(v.seen()).toEqual(["Ada"]);
  });
  it("never lie one over another between two looks either, nor over the edge", () => {
    const at: Record<string, Point> = { Ada: [300, 200], Ben: [500, 200] };
    const v = make({}, 800, { left: 100, right: 100 });
    v.city.marks = ["Ada", "Ben"].map((n) => ({ ...body(n, null), at: () => at[n] }));
    v.names.set(true);
    at.Ben = [310, 205]; // he walks past her
    v.later(16);
    expect(v.seen()).toEqual(["Ada"]);
    expect(v.names.at(310, 190)).toEqual({ kind: "person", words: "Ada, a miller" });
    v.later(400);
    expect(v.seen()).toEqual(["Ada", "Ben"]); // and has a place over hers
    expect(v.where("Ben")![1]).toBeLessThan(180);
    at.Ada = [90, 200];
    v.later(16);
    expect(v.seen()).toEqual(["Ben"]);
  });
  it("are asked for before any is moved, and a building only once in each look whether something hides it", () => {
    const did: string[] = [];
    const box = document.createElement("div");
    let t = 0;
    const names = new Names(box, {
      ids: () => ["mill", "well"],
      name: (id) => id,
      top: (id, still) => (did.push(`${id}${still ? " still" : ""}${[...box.children].map((e) => (e as HTMLElement).style.transform.split("translate(")[2]).join()}`), id === "mill" ? [100 + t, 80] : [300 + t, 80]),
      quiet: () => false,
      now: () => t,
    });
    names.set(true);
    expect(did).toEqual(["mill", "well"]);
    t = 16;
    did.length = 0;
    names.picture();
    expect(did).toEqual(["mill still100.0px, 80.0px),300.0px, 80.0px)", "well still100.0px, 80.0px),300.0px, 80.0px)"]); // both stood where they had been
    names.set(false);
  });
  it("that made room lie behind those they made room for, with their line", () => {
    const v = make({});
    v.city.marks = ["Ada", "Ben", "Cid"].map((name, i) => body(name, [300 + i, 200]));
    v.names.set(true);
    expect(v.all().map((e) => e.style.zIndex)).toEqual(["2", "1", "0"]);
  });
  it("are found out by and by also when the drawing rests, and nothing is looked at once they are off", () => {
    const v = make({});
    let looks = 0;
    const sight = new Sight();
    const folk = ["Ada", "Ben", "Cid"].map((name, i) => ({ name, at: [300 + i * 200, 200] as Point }));
    const slow = () => (vi.advanceTimersByTime(7), null); // each takes 7 thousandths of a second: one in each look
    Object.defineProperty(v.city, "marks", { get: () => (looks++, sight.of(folk, { x: 0, y: 0, z: 0 }, (f) => f.name, (f) => [f.at[0], 0, 0], slow).map((f) => body(f.name, f.at))) });
    v.names.set(true); // and no picture after this one
    vi.advanceTimersByTime(1500);
    expect(v.seen()).toEqual(["Ada", "Ben", "Cid"]);
    v.names.set(false);
    looks = 0;
    vi.advanceTimersByTime(5000);
    expect([looks, vi.getTimerCount()]).toEqual([0, 0]);
  });
  it("of people are counted with the others", () => {
    const v = make(row(20), 390);
    v.city.marks = [0, 1, 2].map((i) => body(`p${i}`, [250, 60 + i * 60]));
    v.names.set(true);
    expect(v.seen()).toEqual(["p0", "p1", "p2", "h0", "h1", "h2", "h3", "h4"]);
  });
});

describe("who and what is near enough to be named", () => {
  const all = Array.from({ length: 40 }, (_, i) => 39 - i);
  it("the nearest first, and never too many", () => {
    expect(nearest(all, "person", (n) => n)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(nearest(all, "building", (n) => n)).toEqual(Array.from({ length: 24 }, (_, i) => i));
  });
  it("none too far off, nor any that isn't to be seen; and no more is looked at than needed", () => {
    expect(nearest(all, "person", (n) => CLOSE.person - 2 + n)).toEqual([0, 1]);
    expect(nearest(all, "building", (n) => CLOSE.building - 2 + n)).toEqual([0, 1]);
    const asked: number[] = [];
    expect(nearest(all, "person", (n) => n, (n) => (asked.push(n), n % 2 === 1))).toEqual([1, 3, 5, 7, 9, 11, 13, 15]);
    expect(asked).toHaveLength(16);
  });
});

describe("who can be seen", () => {
  const folk = "abcdefg".split("").map((id, i) => ({ id, at: [i * 10, 0, 0] as [number, number, number] }));
  /** One for whom every answer takes so many milliseconds. */
  const make = (cost: number) => {
    let t = 0;
    const sight = new Sight(() => t);
    /** who was asked for, and who is said to be seen; `hidden`: something stands before them, `out`: they aren't in the picture */
    return (eye: [number, number, number], hidden = "", all = folk, out = "") => {
      const asked: string[] = [];
      const [x, y, z] = eye;
      const met = (p: readonly number[]) => {
        const { id } = all.find((f) => f.at[0] === p[0])!;
        t += cost;
        asked.push(id);
        return out.includes(id) ? undefined : hidden.includes(id) ? Math.hypot(p[0] - x, y, z) - 5 : null;
      };
      const seen = sight.of(all, { x, y, z }, (f) => f.id, (f) => f.at, met);
      return [asked.join(""), seen.map((f) => f.id).join("")];
    };
  };
  it("nobody before whom something stands, nor who isn't in the picture; what is met at their head is themselves", () => {
    expect([bare(null, 20), bare(20, 20), bare(19.5, 20), bare(19.3, 20), bare(3, 20)]).toEqual([true, true, true, false, false]);
    expect(make(0)([0, 50, 0], "bf", folk, "c")).toEqual(["abcdefg", "adeg"]);
  });
  it("as many are looked at each time as there is time for, in turn, and no more once all are known", () => {
    const ask = make(2.5);
    ask([0, 50, 0], "bf"); // (the view has just come there)
    expect(ask([0, 50, 0], "bf")).toEqual(["bcd", "acd"]);
    expect(ask([0, 50, 0], "bf")).toEqual(["efg", "acdeg"]);
    expect(ask([0, 50, 0], "bf")).toEqual(["", "acdeg"]);
  });
  it("whoever moves is looked at again, and everybody when the eye does: fewer while it goes, until then the last answer holds", () => {
    const ask = make(2.5);
    for (let i = 0; i < 4; i++) ask([0, 50, 0]);
    const all = folk.map((f) => (f.id === "c" ? { ...f, at: [21, 0, 0] as [number, number, number] } : f));
    expect(ask([0, 50, 0], "c", all)).toEqual(["c", "abdefg"]);
    expect(ask([5, 50, 0], "a", all)).toEqual(["a", "bdefg"]);
    expect(ask([9, 50, 0], "ab", all)).toEqual(["b", "defg"]);
    expect(ask([9, 50, 0], "ab", all)).toEqual(["def", "defg"]);
    expect(ask([9, 50, 0], "ab", all)).toEqual(["gca", "cdefg"]);
  });
  it("one that costs a whole picture each is asked for in each look when the view stands, and in every fourth while it moves", () => {
    const ask = make(16);
    ask([0, 50, 0]), ask([0, 50, 0]);
    expect(Array.from({ length: 9 }, (_, i) => ask([3 + i, 50, 0])[0].length)).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    for (const id of "abc") expect(ask([11, 50, 0])[0], id).toHaveLength(1);
  });
  it("an answer is asked for again after a while: a door may have shut, or somebody gone by", () => {
    const ask = make(0);
    ask([0, 50, 0], "b");
    const later = Array.from({ length: 14 }, () => ask([0, 50, 0], "a"));
    expect(later.filter(([asked]) => asked)).toHaveLength(1);
    expect(later.pop()).toEqual(["", "bcdefg"]);
  });
  it("forgets whoever is no longer there", () => {
    const ask = make(0);
    ask([0, 50, 0]);
    expect(ask([0, 50, 0], "", folk.slice(1))).toEqual(["", "bcdefg"]);
    expect(ask([0, 50, 0], "a")).toEqual(["a", "bcdefg"]);
  });
});

it("the floors of an open building: who belongs on each, and how many of them are there", () => {
  const storeys = [{ name: "Ground floor", use: "shop", y: 0 }, { name: "2nd floor", use: "home", y: 3 }, { name: "Attic", use: "stores", y: 6 }];
  const folk = [["a", 0, true], ["b", 0, false], ["c", 1, false], ["d", 0, true]].map(([id, floor, here]) => ({ id, floor, here })) as { id: string; floor: number; here: boolean }[];
  expect(floorsOf(storeys, folk)).toEqual([
    { name: "Ground floor", use: "shop", people: ["a", "b", "d"], here: 2 },
    { name: "2nd floor", use: "home", people: ["c"], here: 0 },
    { name: "Attic", use: "stores", people: [], here: 0 },
  ]);
});

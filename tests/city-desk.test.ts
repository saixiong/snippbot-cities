/** What a press, a key and a button do is the same in every city (src/city/desk.ts): tried on a city of two houses. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NEAR_FINGER, NEAR_MIDDLE, PACE } from "../src/controls";
import { Desk, TOLD } from "../src/city/desk";
import type { CityScene, Floor, Hit, Point } from "../src/city/types";

/** Two houses, a person and a street, at fixed points of an 800 x 600 canvas that begins at 100, 50 on the page. */
const make = (named?: (x: number, y: number, slack: number) => Hit) => {
  const did: string[] = [];
  let [time, eye] = [10_000, 0];
  const spots: [number, number, Hit][] = [
    [100, 100, { kind: "building", id: "mill" }],
    [300, 100, { kind: "building", id: "well" }],
    [500, 100, { kind: "person", words: "Ada, a baker" }],
    [600, 100, { kind: "person", words: "Tam, the keeper", id: "tam" }],
    [400, 400, { kind: "ground" }],
  ];
  let open: { id: string; floor: Floor } | null = null;
  const at = (x: number, y: number, slack: number): Hit => {
    if (open && y > 500) return { kind: "floor", floor: 1 };
    return spots.find(([a, b]) => Math.hypot(a - x, b - y) <= 10 + slack)?.[2] ?? null;
  };
  const scene: CityScene = {
    turn: (a, b, c) => void did.push(`turn ${a} ${b} ${c}`),
    move: (a, b, c) => void did.push(`move ${a} ${b} ${c}`),
    zoom: (a) => void did.push(`zoom ${a.toFixed(2)}`),
    at,
    top: (id) => (id === "mill" ? [100 + eye, 60] : id === "well" ? [300 + eye, 60] : null),
    people: () => [],
    near: () => [],
    edge: () => null,
    middle: () => [300, 300],
    eye: () => [eye, 10, 10, 0, 0, 0],
    seen: () => ({ what: "city", id: "", floor: "all" }),
    shot: () => "",
    open: (id, floor) => (did.push(`open ${id} ${floor}`), (open = { id, floor }), id !== "well"),
    exterior: (id) => void did.push(`exterior ${id}`),
    leave: () => (did.push("leave"), void (open = null)),
    whole: () => void did.push("whole"),
    aim: (x, y) => (did.push(`aim ${x} ${y}`), true),
    level: (id) => void did.push(`level ${id}`),
    ride: (id) => (did.push(`ride ${id}`), id !== "ship"),
    hour: () => {},
    inset: () => {},
    destroy: () => {},
  };
  const box = (x: number, y: number, w: number, h: number) => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h }) as DOMRect;
  const seen = { opened: [] as string[], people: [] as string[], follow: [] as Point[], cursor: [] as boolean[] };
  const desk: Desk = new Desk(scene, {
    named,
    name: (id) => `The ${id}`,
    onOpen: (id) => void seen.opened.push(id),
    onPerson: (id) => void seen.people.push(id),
    canvas: () => box(100, 50, 800, 600),
    tag: () => (desk.tag?.id ? box(100 + desk.tag.at[0] - 40, 50 + desk.tag.at[1] - 50, 80, 50) : null),
    follow: (p) => void seen.follow.push(p),
    cursor: (p) => void seen.cursor.push(p),
    now: () => time,
  });
  /** a press at a point of the canvas, as the controls tell it: on the page */
  const press = (x: number, y: number, slack = 0) => {
    time += 500;
    desk.picture();
    time += 500;
    desk.hands.press(x + 100, y + 50, slack);
  };
  const point = (x: number, y: number) => {
    time += 1000;
    return desk.hands.hover([x + 100, y + 50]);
  };
  return { desk, scene, did, seen, press, point, go: (by: number) => (eye += by), wait: (ms: number) => (time += ms) };
};

describe("one set of rules for every city", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("a press on a building goes in at once, with all its floors, and its page opens", () => {
    const { desk, did, seen, press } = make();
    press(100, 100);
    expect(did).toEqual(["open mill all"]);
    expect(desk.view).toMatchObject({ what: "inside", id: "mill", floor: "all" });
    expect(seen.opened).toEqual(["mill"]);
  });
  it("what has no inside is shown from outside, and says so", () => {
    const { desk, press } = make();
    press(300, 100);
    expect(desk.view).toMatchObject({ what: "outside", id: "well" });
  });
  it("a building one points at has its name there, also where something stands before its middle; not once it is out of the picture", () => {
    const { desk, scene, point, wait } = make();
    const top = scene.top;
    // (a trunk before the mill's middle: a list of names leaves it out, but beside the trunk one points at it)
    scene.top = (id, still) => (still ? top(id) : null);
    point(100, 100);
    expect(desk.tag).toMatchObject({ id: "mill", inside: true });
    wait(16);
    desk.picture();
    expect(desk.tag).toMatchObject({ id: "mill" });
    scene.top = () => null;
    desk.picture();
    expect(desk.tag).toBeNull();
  });
  describe("at a building's edge, where the quick answer for a pointer and the exact one for a press differ", () => {
    // the pointer finds the mill a little farther out than a press does
    const edge = (beside: Hit, named?: Parameters<typeof make>[0]) => {
      const city = make(named);
      const { at } = city.scene;
      city.scene.over = (x, y) => at(x, y, 6);
      city.scene.at = (x, y, slack) => at(x, y, slack) ?? beside;
      return city;
    };
    const rest = (city: ReturnType<typeof make>, x: number, y: number) => {
      city.point(x, y);
      city.desk.picture();
    };
    it.each<[string, Hit]>([
      ["nothing", null],
      ["the street", { kind: "ground" }],
      ["the next house", { kind: "building", id: "well" }],
    ])("a press opens the building whose name is there, also when the drawing says %s", (_, beside) => {
      const city = edge(beside);
      rest(city, 114, 100);
      expect(city.desk.tag).toMatchObject({ id: "mill" });
      city.press(114, 100);
      expect(city.did).toEqual(["open mill all"]);
    });
    it("somebody who stands there is told of first", () => {
      const city = edge({ kind: "person", words: "Ada, a baker" });
      rest(city, 114, 100);
      expect(city.desk.tag).toMatchObject({ id: "mill" });
      city.press(114, 100);
      expect(city.desk.told).toMatchObject({ words: "Ada, a baker" });
      expect(city.did).toEqual([]);
    });
    it("and a floor of the open building is that floor", () => {
      const city = edge({ kind: "floor", floor: 1 });
      city.press(100, 100);
      city.desk.setFloors([1, 2, 3].map((n) => ({ name: `${n}`, use: "", people: 0 })));
      rest(city, 314, 100);
      expect(city.desk.tag).toMatchObject({ id: "well" });
      city.press(314, 100);
      expect(city.did).toEqual(["open mill all", "open mill 1"]);
    });
    it("a hand that slips a little still presses what the name says, one that is farther off does not", () => {
      const city = edge({ kind: "ground" });
      rest(city, 112, 100);
      city.press(114, 102);
      expect(city.did).toEqual(["open mill all"]);
      const other = edge({ kind: "ground" });
      rest(other, 112, 100);
      other.press(115, 102);
      expect(other.did).toEqual(["aim 115 102"]);
    });
    it("for a finger the drawing decides, also where a mouse rests", () => {
      const city = edge({ kind: "ground" });
      city.scene.at = () => ({ kind: "ground" });
      rest(city, 114, 100);
      expect(city.desk.tag).toMatchObject({ id: "mill" });
      city.press(114, 100, NEAR_FINGER);
      expect(city.did).toEqual(["aim 114 100"]);
    });
    it("for Enter, too: it is for the middle, though a mouse rests beside it", () => {
      const city = edge({ kind: "ground" });
      city.scene.middle = () => [114, 100];
      city.scene.at = () => ({ kind: "ground" });
      rest(city, 114, 100);
      expect(city.desk.tag).toMatchObject({ id: "mill" });
      city.press(114, 100, NEAR_MIDDLE);
      expect(city.did).toEqual(["aim 114 100"]);
    });
    it("somebody the mouse rests on is told of, also when the hand slips off them", () => {
      const city = make();
      rest(city, 510, 100);
      city.press(513, 100);
      expect(city.desk.told).toMatchObject({ words: "Ada, a baker" });
      expect(city.did).toEqual([]);
    });
    it("also once nothing is under the pointer any more, though neither it nor the view moved", () => {
      const city = edge({ kind: "ground" });
      rest(city, 114, 100);
      expect(city.desk.tag).toMatchObject({ id: "mill" });
      city.scene.over = () => ({ kind: "ground" });
      city.press(114, 100);
      expect(city.did).toEqual(["aim 114 100"]);
    });
    it("a hand that slips off a building, off a name the page wrote or off the name over it still presses that", () => {
      // (this city has one answer for both)
      const city = make();
      rest(city, 110, 100);
      city.press(113, 100);
      expect(city.did).toEqual(["open mill all"]);
      const written = make((x) => (x < 60 ? { kind: "building", id: "well" } : null));
      rest(written, 59, 300);
      written.press(62, 300);
      expect(written.did).toEqual(["open well all"]);
      const over = make();
      rest(over, 100, 100);
      rest(over, 153, 40); // 13 beside the name
      expect(over.desk.tag).toMatchObject({ id: "mill" });
      over.press(156, 40);
      expect(over.did).toEqual(["open mill all"]);
    });
    it("a press that had to wait is for what was there when it was made", () => {
      for (const [x, y] of [[114, 100], [150, 40], [60, 300]]) { // the mill's edge, the name over it, its name elsewhere on the picture
        let written = true;
        const city = edge({ kind: "ground" }, (a, b) => (written && a === 60 && b === 300 ? { kind: "building", id: "mill" } : null));
        let [kept, busy] = [null as (() => void) | null, false];
        city.scene.waits = (again) => (busy && again && (kept = again), busy);
        rest(city, 110, 100);
        rest(city, x, y);
        expect(city.desk.tag).toMatchObject({ id: "mill" });
        busy = true;
        city.press(x, y);
        city.point(400, 300);
        expect(city.desk.tag).toBeNull();
        [busy, written] = [false, false];
        kept!();
        expect(city.did).toEqual(["open mill all"]);
      }
    });
  });
  it("the second press of a double click means nothing", () => {
    const { desk, did, press } = make();
    press(100, 100);
    desk.hands.press(400, 150, 0); // at once, on the other house
    expect(did).toEqual(["open mill all"]);
    press(300, 100);
    expect(did).toEqual(["open mill all", "open well all"]);
  });
  it("nor on the ground, on somebody, on a floor or on a ride; two presses far apart are two", () => {
    const { desk, did, seen, press, wait } = make();
    const again = (x: number, y: number, ms = 200) => (wait(ms), desk.hands.press(x + 100, y + 50, 0));
    press(400, 400);
    again(402, 399);
    again(402, 399); // a third is no first one either
    expect(did).toEqual(["aim 400 400"]);
    again(402, 399, 600);
    expect(did).toEqual(["aim 400 400", "aim 402 399"]);
    again(600, 100);
    expect(seen.people).toEqual(["tam"]);
    again(600, 100);
    expect(seen.people).toEqual(["tam"]);
    press(100, 100);
    desk.setFloors([1, 2, 3].map((n) => ({ name: `${n}`, use: "", people: 0 })));
    press(300, 550);
    again(300, 550);
    expect(desk.view.floor).toBe(1);
    expect(did.slice(2)).toEqual(["open mill all", "open mill 1"]);
    desk.ride("train");
    did.length = 0;
    press(500, 300);
    again(500, 300);
    expect(did).toEqual([`move -200 0 ${PACE.aim}`]);
  });
  it("half a second counts from the press that did something, so steady clicking goes on", () => {
    const { desk, did, press, wait } = make();
    press(400, 400);
    for (let i = 0; i < 4; i++) (wait(300), desk.hands.press(500, 450, 0));
    expect(did).toEqual(["aim 400 400", "aim 400 400", "aim 400 400"]); // at 0, 600 and 1200 of 0, 300, 600, 900, 1200
  });
  it("counts from hand to hand, however late a busy page hears of them", () => {
    const { desk, scene, did, wait } = make();
    const { open } = scene;
    // The house takes two seconds to open; the second press and one of an impatient hand wait behind it.
    scene.open = (id, floor) => (wait(2000), open(id, floor));
    desk.hands.press(200, 150, 0, 10_000);
    desk.hands.press(200, 550, 0, 10_120);
    desk.hands.press(200, 550, 0, 11_500);
    expect(did).toEqual(["open mill all"]);
    // And the first picture of it takes one more: what was pressed before was meant for the city, whenever it is heard of.
    desk.setFloors([1, 2, 3].map((n) => ({ name: `${n}`, use: "", people: 0 })));
    wait(950);
    desk.hands.press(200, 600, 0, 12_700);
    wait(50);
    desk.picture();
    desk.hands.press(200, 600, 0, 12_900);
    // Within half a second of it nothing counts, and what doesn't count is no first press of two either.
    wait(400);
    desk.picture();
    desk.hands.press(200, 600, 0, 13_400);
    expect(did).toEqual(["open mill all"]);
    wait(200);
    desk.hands.press(200, 600, 0, 13_550);
    expect(did).toEqual(["open mill all", "open mill 1"]);
    // A browser with a clock of its own for them is not believed: then it is now.
    wait(1000);
    desk.hands.press(500, 450, 0, 1.7e12);
    wait(200);
    desk.hands.press(500, 450, 0, 1.7e12);
    expect(did.slice(2)).toEqual(["aim 400 400"]);
  });
  it("a drawing that never says it made a picture is pressed after five seconds all the same", () => {
    const { desk, did, press, wait } = make();
    press(100, 100);
    desk.setFloors([1, 2, 3].map((n) => ({ name: `${n}`, use: "", people: 0 })));
    wait(4900);
    desk.hands.press(200, 600, 0);
    expect(did).toEqual(["open mill all"]);
    wait(200);
    desk.hands.press(200, 600, 0);
    expect(did).toEqual(["open mill all", "open mill 1"]);
  });
  it("nor when the first one has to wait for the drawing, however long that takes", () => {
    const { desk, scene, did, press, wait } = make();
    let kept: (() => void) | undefined;
    let busy = true;
    scene.waits = (p) => (busy && p && (kept = p), busy);
    press(100, 100);
    wait(200);
    desk.hands.press(200, 150, 0);
    wait(3000);
    busy = false;
    kept!();
    expect(did).toEqual(["open mill all"]);
    // The rooms are made now, and the second press of a double click on the house comes meanwhile.
    busy = true;
    kept = undefined;
    wait(-2800);
    desk.hands.press(200, 150, 0);
    expect(kept).toBeUndefined();
  });
  it("a name that the interface wrote is its building, whatever is drawn behind it", () => {
    const { did, press, point, desk } = make((x, y, slack) => (Math.abs(x - 400) <= 20 + slack && Math.abs(y - 395) <= 10 + slack ? { kind: "building", id: "well" } : null));
    expect(point(400, 400)).toBe(true);
    expect(desk.tag).toMatchObject({ id: "well", words: "The well" });
    press(400, 400);
    press(426, 395, 8); // a finger beside it
    press(300, 300);
    expect(did).toEqual(["open well all", "open well all"]);
  });
  it("what has no inside says so before anybody goes there, or at least from then on", () => {
    const { desk, scene, press, point } = make();
    point(300, 100);
    expect(desk.tag).toMatchObject({ id: "well", inside: true }); // nobody has said yet
    press(300, 100);
    desk.back();
    point(300, 100);
    expect(desk.tag).toMatchObject({ id: "well", inside: false });
    scene.rooms = (id) => id !== "mill";
    expect(["mill", "well", "inn"].map((id) => desk.hasInside(id))).toEqual([false, false, true]);
  });
  it("in the open house a press goes to that floor, and on a floor to what was pressed", () => {
    const { desk, did, press } = make();
    press(100, 100);
    desk.setFloors([1, 2, 3].map((n) => ({ name: `${n}`, use: "", people: 0 })));
    press(300, 550);
    expect(desk.view.floor).toBe(1);
    press(300, 550);
    expect(did.slice(1)).toEqual(["open mill 1", "aim 300 550"]);
  });
  it("in a house of one floor a press goes to what was pressed", () => {
    const { desk, did, press } = make();
    press(100, 100);
    desk.setFloors([{ name: "1", use: "", people: 0 }]);
    press(300, 550);
    expect(did.slice(1)).toEqual(["aim 300 550"]);
  });
  it("a floor up or down, and past the last the whole house", () => {
    const { desk, press } = make();
    expect(desk.climb(1)).toBe(false);
    press(100, 100);
    desk.setFloors([1, 2, 3].map((n) => ({ name: `${n}`, use: "", people: 0 })));
    const way = [1, 1, 1, 1, -1, -1].map((by) => (desk.climb(by), desk.view.floor));
    expect(way).toEqual([0, 1, 2, "all", 2, 1]);
  });
  it("Exterior, See Inside and Back to the city", () => {
    const { desk, did, press } = make();
    press(100, 100);
    desk.exterior();
    expect(desk.view).toMatchObject({ what: "outside", id: "mill" });
    desk.inside();
    expect(desk.view.what).toBe("inside");
    expect(desk.back()).toBe(true);
    expect(desk.view).toMatchObject({ what: "city", id: "" });
    expect(desk.back()).toBe(false);
    expect(did).toEqual(["open mill all", "exterior mill", "open mill all", "leave"]);
  });
  it("a press on the ground makes it the middle, with a ring; the sky is no place to go to", () => {
    const { desk, did, press } = make();
    press(400, 400);
    expect(did).toEqual(["aim 400 400"]);
    expect(desk.ring?.at).toEqual([400, 400]);
    vi.runAllTimers();
    expect(desk.ring).toBeNull();
    press(700, 550);
    expect(did).toHaveLength(1);
  });
  it("a press on somebody tells who they are for nine seconds, or until the view goes; who has a page opens it", () => {
    const { desk, seen, press } = make();
    press(500, 100);
    expect(desk.told?.words).toBe("Ada, a baker");
    vi.advanceTimersByTime(TOLD - 1);
    expect(desk.told).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(desk.told).toBeNull();
    press(600, 100);
    expect(seen.people).toEqual(["tam"]);
    desk.hands.turn(0.1, 0, PACE.hand);
    expect(desk.told).toBeNull();
  });
  it("the page's buttons go nearer, turn and lean by one step each, a third nearer and about 13 and 9 degrees", () => {
    const { desk, did } = make();
    desk.zoom(1);
    desk.zoom(-1);
    expect(did.splice(0)).toEqual(["zoom 0.74", "zoom 1.35"]);
    desk.turn(1, 0);
    desk.turn(0, -1);
    expect(did).toEqual([`turn 0.22 0 ${PACE.turn}`, expect.stringMatching(/^turn -?0 -0\.15 /)]);
  });
  it("Enter presses the middle of what the panel leaves free", () => {
    const { did, press } = make();
    press(1, 1, NEAR_MIDDLE);
    expect(did).toEqual([]); // nothing is drawn at 300, 300
    const other = make();
    other.desk.hands.press(0, 0, NEAR_MIDDLE);
    expect(other.desk.view.what).toBe("city");
  });
  it("the name over a building goes with it, is a button, and is gone when the building is", () => {
    const { desk, did, seen, point, go, wait } = make();
    expect(point(100, 100)).toBe(true);
    expect(desk.tag).toMatchObject({ id: "mill", words: "The mill", at: [100, 60] });
    // up to its button, over what stands behind it
    expect(point(100, 40)).toBe(true);
    expect(desk.tag?.id).toBe("mill");
    go(30);
    desk.picture();
    expect(seen.follow).toEqual([[130, 60]]);
    wait(1000);
    desk.hands.press(230, 80, 0);
    expect(did).toEqual(["open mill all"]);
    expect(desk.tag).toBeNull();
  });
  it("while the drawing can't say what is where, the last press waits for it, and no name is shown", () => {
    const { desk, scene, did, press, point, wait } = make();
    let kept: (() => void) | null = null;
    let busy = true;
    scene.waits = (again) => (busy && again && (kept = again), busy);
    press(300, 100);
    press(100, 100);
    expect(point(100, 100)).toBe(false);
    expect(desk.tag).toBeNull();
    expect(did).toEqual([]);
    busy = false;
    wait(1000);
    desk.picture(); // the first one after it: the pointer rests on the mill
    expect(desk.tag?.id).toBe("mill");
    kept!();
    expect(did).toEqual(["open mill all"]);
  });
  it("a pointer that rests is asked for again when the view under it stands", () => {
    const { desk, point, go, wait, seen } = make();
    point(105, 105);
    expect(desk.tag?.id).toBe("mill");
    desk.hands.hover(null);
    expect(desk.tag).toBeNull();
    point(400, 400);
    expect(desk.tag).toBeNull();
    desk.picture();
    go(200);
    wait(1000);
    desk.picture(); // it goes
    expect(seen.cursor).toEqual([]);
    wait(1000);
    desk.picture(); // it stands
    expect(seen.cursor).toEqual([false]);
    desk.picture();
    expect(seen.cursor).toHaveLength(1);
  });
  it("on a ride a press looks there, a building isn't offered, and Escape ends it", () => {
    const { desk, did, press, point } = make();
    expect(desk.ride("train")).toBe(true);
    expect(point(100, 100)).toBe(false);
    press(100, 100);
    expect(did).toEqual(["ride train", `move 200 200 ${PACE.aim}`]);
    expect(desk.hands.riding()).toBe(true);
    expect(desk.back()).toBe(true);
    expect(desk.view.ride).toBeNull();
    expect(desk.ride("ship")).toBe(false);
    expect(desk.view.ride).toBeNull();
  });
  it("a ride that leads somewhere opens it", () => {
    const { desk, did } = make();
    desk.ride("wick");
    desk.arrived("mill");
    expect(desk.view).toMatchObject({ what: "inside", id: "mill", ride: null });
    expect(did).toEqual(["ride wick", "open mill all"]);
  });
  it("a level stays until the whole city is asked for", () => {
    const { desk, did, press } = make();
    desk.level("top");
    press(100, 100);
    desk.back();
    expect(desk.view.level).toBe("top");
    desk.whole();
    expect(desk.view.level).toBeNull();
    expect(did).toEqual(["level top", "open mill all", "leave", "level null", "whole"]);
  });
});

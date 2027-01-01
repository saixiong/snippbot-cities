/**
 * The one set of controls (docs/SPEC_CITY_CONTROLS.md) on a canvas: what each press, drag, finger, wheel and key
 * asks of a city, with High Skerry's own numbers read from its code. And Northhold's camera doing what it is asked.
 */
// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cityControls,
  BUTTON,
  LINE,
  NEAR_FINGER,
  NEAR_MIDDLE,
  NEARER,
  PACE,
  PAD,
  LEAN,
  QUARTER,
  SLIP,
  STEP,
  TILT,
  TURN,
  WHEEL,
  type CityHands,
} from "../src/controls";
import { follow } from "../src/over";
import { ground } from "../src/hold/land";
import { Steer, type Drawer } from "../src/hold/page/steer";
import {
  hitBox,
  solidAlong,
  type Box,
  type View,
} from "../src/hold/page/world";
import { BUILDINGS } from "../src/hold/register";

const read = (f: string) => readFileSync(`src/${f}`, "utf8");
let canvas: HTMLCanvasElement;
let asked: [string, ...unknown[]][];
let off: () => void;
let city: CityHands;
let open = true;
let riding = false;
let grips = 0;
const near = (a: unknown, b: number) => expect(a as number).toBeCloseTo(b, 6);
beforeEach(() => {
  canvas = document.body.appendChild(document.createElement("canvas"));
  asked = [];
  open = true;
  riding = false;
  const say =
    (k: string) =>
    (...a: unknown[]) =>
      void asked.push([k, ...a]);
  city = {
    grip: () => void grips++,
    turn: say("turn"),
    move: say("move"),
    riding: () => riding,
    zoom: say("zoom"),
    press: say("press"),
    hover: () => false,
    climb: (by) => (say("climb")(by), open),
    back: () => (say("back")(), open),
  };
  off = cityControls(canvas, city);
});
afterEach(() => {
  off();
  canvas.remove();
});
const point = (
  type: string,
  x: number,
  y: number,
  more: Partial<PointerEvent> = {},
) => {
  const e = new MouseEvent(type, {
    clientX: x,
    clientY: y,
    bubbles: true,
    cancelable: true,
    button: more.button ?? 0,
    shiftKey: more.shiftKey,
  });
  Object.defineProperties(e, {
    pointerId: { value: more.pointerId ?? 1 },
    pointerType: { value: more.pointerType ?? "mouse" },
    ...(more.timeStamp !== undefined && { timeStamp: { value: more.timeStamp } }),
  });
  canvas.dispatchEvent(e);
  return e;
};
const drag = (more: Partial<PointerEvent> = {}) => (
  point("pointerdown", 100, 100, more),
  point("pointermove", 140, 120, more),
  point("pointerup", 140, 120, more)
);
const press = (
  k: string,
  on: EventTarget = canvas,
  type = "keydown",
  shiftKey = false,
) => {
  const e = new KeyboardEvent(type, {
    key: k,
    shiftKey,
    bubbles: true,
    cancelable: true,
  });
  on.dispatchEvent(e);
  return e;
};

describe("one set of controls", () => {
  it("a drag turns to the side and moves the picture up and down, and never asks to go nearer", () => {
    drag();
    expect(asked.map((a) => a[0])).toEqual(["turn", "move"]);
    near(asked[0][1], -40 * TURN);
    near(asked[0][2], 0);
    expect(asked[1]).toEqual(["move", 0, 20, PACE.hand]);
  });
  it("with shift, and on a ride, a drag looks from higher or lower instead", () => {
    for (const more of [{ shiftKey: true }, {}]) {
      asked.length = 0;
      drag(more);
      expect(asked.map((a) => a[0])).toEqual(["turn"]);
      near(asked[0][1], -40 * TURN);
      near(asked[0][2], 20 * TILT);
      riding = true;
    }
    asked.length = 0;
    press("ArrowUp", canvas, "keydown", true);
    press("ArrowLeft", canvas, "keydown", true);
    expect(asked).toEqual([
      ["turn", -0, LEAN, PACE.turn],
      ["turn", -QUARTER, 0, PACE.turn],
    ]);
  });
  it("with space, the middle or the right button it moves the picture every way", () => {
    for (const more of [{ button: 1 }, { button: 2 }]) {
      asked.length = 0;
      drag(more);
      expect(asked).toEqual([["move", 40, 20, PACE.hand]]);
    }
    asked.length = 0;
    press(" ", window);
    drag();
    press(" ", window, "keyup");
    expect(asked).toEqual([["move", 40, 20, PACE.hand]]);
    asked.length = 0;
    drag();
    expect(asked[0][0]).toBe("turn");
  });
  it("space in the middle of a drag goes on as a move; in a text field it only types", () => {
    point("pointerdown", 100, 100);
    point("pointermove", 120, 100);
    press(" ", window);
    point("pointermove", 130, 100);
    expect(asked.map((a) => a[0])).toEqual(["turn", "move"]);
    press(" ", window, "keyup");
    point("pointerup", 130, 100);
    const field = document.body.appendChild(document.createElement("input"));
    expect(press(" ", field).defaultPrevented).toBe(false);
    field.remove();
  });
  it("space tapped during a drag with the right button leaves it a move", () => {
    point("pointermove", 90, 100);
    point("pointerdown", 100, 100, { button: 2 });
    point("pointermove", 120, 100);
    press(" ", window);
    press(" ", window, "keyup");
    point("pointermove", 140, 100);
    expect(asked.map((a) => a[0])).toEqual(["move", "move"]);
    point("pointerup", 140, 100, { button: 2 });
  });
  it("a press that hardly slips is a click, a finger may slip more; the right button never clicks", () => {
    const tap = (by: number, more: Partial<PointerEvent> = {}) => {
      asked.length = 0;
      (point("pointerdown", 50, 50, more),
        point("pointermove", 50 + by, 50, more),
        point("pointerup", 50 + by, 50, more));
      return asked.map((a) => a[0]).join();
    };
    expect(tap(SLIP.mouse)).toBe("press");
    expect(asked[0].slice(1, 4)).toEqual([50 + SLIP.mouse, 50, 0]);
    expect(tap(SLIP.mouse + 1)).toBe("turn");
    expect(tap(SLIP.touch, { pointerType: "touch" })).toBe("press");
    expect(tap(0, { button: 2 })).toBe("");
  });
  it("a press is as old as the moment the hand went down; a key held down is one press", () => {
    const at = (e: Event, timeStamp: number) => Object.defineProperty(e, "timeStamp", { value: timeStamp });
    canvas.addEventListener("pointerdown", (e) => at(e, 100), { capture: true, once: true });
    canvas.addEventListener("pointerup", (e) => at(e, 900), { capture: true, once: true });
    point("pointerdown", 50, 50);
    point("pointerup", 50, 50);
    expect(asked).toEqual([["press", 50, 50, 0, 100]]);
    asked.length = 0;
    for (const repeat of [false, true, true]) {
      const e = new KeyboardEvent("keydown", { key: "Enter", repeat, bubbles: true, cancelable: true });
      canvas.dispatchEvent(e);
      expect(e.defaultPrevented).toBe(true);
    }
    expect(asked.map((x) => x[0])).toEqual(["press"]);
  });
  it("two fingers zoom and move at once and never click; the one left over does nothing; a third makes no jump", async () => {
    const picture = () => new Promise((r) => requestAnimationFrame(r));
    const f = (pointerId: number) => ({ pointerId, pointerType: "touch" });
    point("pointerdown", 100, 100, f(1));
    point("pointerdown", 200, 100, f(2));
    point("pointermove", 300, 100, f(2));
    await picture();
    expect(asked).toEqual([]); // the other one may still tell of itself
    await picture();
    near(asked[0][1], 0.5); // twice as far apart: twice as near
    expect(asked[1]).toEqual(["move", 50, 0, PACE.hand]);
    // The browser tells of one after the other. Together they went to the side, and never nearer and back.
    asked.length = 0;
    point("pointermove", 160, 100, f(1));
    point("pointermove", 360, 100, f(2));
    expect(asked).toEqual([]);
    await picture();
    expect(asked).toEqual([["move", 60, 0, PACE.hand]]);
    // Also when a picture is drawn between the word of one and the word of the other.
    asked.length = 0;
    for (const x of [10, 20, 30]) {
      point("pointermove", 160 + x, 100, f(1));
      await picture();
      point("pointermove", 360 + x, 100, f(2));
      await picture();
    }
    expect(asked).toEqual(Array(3).fill(["move", 10, 0, PACE.hand]));
    // One that moves alone goes with every picture, one later: until then the other may still tell of itself.
    asked.length = 0;
    for (const [x, was, now] of [[400], [410, 390, 400], [420, 400, 410], [0, 410, 420]]) {
      asked.length = 0;
      if (x) point("pointermove", x, 100, f(2));
      await picture();
      expect(asked.map((a) => a[0])).toEqual(was ? ["zoom", "move"] : []);
      if (was) near(asked[0][1], (was - 190) / (now - 190)); // as far as it was at the picture before
    }
    // It moved alone, and now both go the same way, the lone one telling first: no nearer and back, over two pictures too.
    asked.length = 0;
    for (const x of [10, 20]) {
      point("pointermove", 420 + x, 100, f(2));
      await picture();
      point("pointermove", 190 + x, 100, f(1));
      await picture();
    }
    expect(asked).toEqual(Array(2).fill(["move", 10, 0, PACE.hand]));
    for (const [id, x] of [[1, 190], [2, 420]]) point("pointermove", x, 100, f(id)); // back again
    await picture();
    // A third changes nothing for the two, wherever it goes, and what they did before it came isn't lost.
    asked.length = 0;
    point("pointermove", 200, 100, f(1));
    point("pointerdown", 600, 600, f(3));
    point("pointermove", 700, 700, f(3));
    point("pointermove", 430, 100, f(2));
    await picture();
    expect(asked).toEqual([["move", 10, 0, PACE.hand]]);
    // Nor when it is lifted between the word of the one and the word of the other. It isn't even a new hold.
    asked.length = 0;
    const held = grips;
    point("pointerdown", 650, 600, f(4));
    point("pointermove", 210, 100, f(1));
    point("pointerup", 650, 600, f(4));
    expect(asked).toEqual([]);
    await picture();
    point("pointermove", 440, 100, f(2));
    await picture();
    expect(asked).toEqual([["move", 10, 0, PACE.hand]]);
    expect(grips).toBe(held);
    for (const [id, x] of [[1, 200], [2, 430]]) point("pointermove", x, 100, f(id)); // back again
    await picture();
    // Lifted after half a word: the picture goes along, and never nearer for it.
    asked.length = 0;
    point("pointermove", 210, 100, f(1));
    point("pointerup", 210, 100, f(1));
    expect(asked).toEqual([["move", 5, 0, PACE.hand]]);
    asked.length = 0;
    point("pointermove", 440, 100, f(2)); // now with the third: 700, 700
    point("pointermove", 710, 700, f(3));
    point("pointerup", 710, 700, f(3)); // both told before one was lifted
    expect(asked).toEqual([["move", 10, 0, PACE.hand]]);
    // One that has moved alone for a picture and is lifted: its last word isn't lost, nearer or further.
    asked.length = 0;
    point("pointerdown", 540, 100, f(5));
    point("pointermove", 590, 100, f(5));
    await picture();
    point("pointermove", 640, 100, f(5));
    point("pointerup", 640, 100, f(5));
    near(asked[0][1], 0.5);
    expect(asked[1]).toEqual(["move", 50, 0, PACE.hand]);
    asked.length = 0;
    point("pointermove", 340, 140, f(2));
    point("pointerup", 340, 140, f(2));
    await picture();
    expect(asked).toEqual([]);
  });
  it("goes by where two fingers stood at one time, however their words fall between the pictures", async () => {
    const picture = () => new Promise((r) => requestAnimationFrame(r));
    const set = (type: string, id: number, x: number, timeStamp?: number) => point(type, x, 100, { pointerId: id, pointerType: "touch", timeStamp });
    // Both go to the right by 10 every 8 thousandths of a second, each told of by itself: [finger, how far, when]; 0 is a picture.
    const orders: ([number, number, number] | 0)[][] = [
      // the word of one comes late, together with the next one of the other
      [[2, 10, 0], 0, [1, 10, 1], [2, 20, 8], 0, [1, 20, 9], [2, 30, 16], 0, [1, 30, 17], 0],
      // one is ahead at the first picture already
      [[1, 10, 0], [2, 10, 1], [1, 20, 8], 0, [2, 20, 9], [1, 30, 16], 0, [2, 30, 17], 0],
      // many words in a picture that took long
      [[1, 10, 0], [2, 10, 1], [1, 20, 8], [2, 20, 9], [1, 30, 16], 0, 0],
      // one didn't stir at first, and then both are told of at the same time
      [[2, 10, 0], 0, [1, 20, 8], [2, 20, 8], 0, [1, 30, 16], [2, 30, 16], 0],
    ];
    for (const [i, words] of orders.entries()) {
      set("pointerdown", 1, 100);
      set("pointerdown", 2, 300);
      asked.length = 0;
      for (const w of words) {
        if (w) set("pointermove", w[0], (w[0] === 1 ? 100 : 300) + w[1], 1000 + w[2]);
        else await picture();
      }
      const zooms = asked.filter((a) => a[0] === "zoom");
      // (in the third the last word of the other never comes: then one did go further by itself, a picture later)
      expect([i, zooms.length]).toEqual([i, i === 2 ? 1 : 0]);
      near(asked.filter((a) => a[0] === "move").reduce((n, a) => n + (a[1] as number), 0), i === 2 ? 25 : 30);
      set("pointerup", 1, 0);
      set("pointerup", 2, 0);
    }
    // A very first word by one alone, one picture, and it is lifted: the picture goes along, and no nearer.
    set("pointerdown", 1, 100);
    set("pointerdown", 2, 300);
    asked.length = 0;
    set("pointermove", 2, 310);
    await picture();
    set("pointerup", 2, 310);
    expect(asked).toEqual([["move", 5, 0, PACE.hand]]);
    // With a second one it has moved alone, whether a picture was drawn meanwhile or not, and nothing is lost.
    for (const pictures of [0, 1, 2]) {
      set("pointerdown", 2, 300);
      asked.length = 0;
      for (const x of [320, 340]) {
        set("pointermove", 2, x);
        if (pictures > (x === 320 ? 0 : 1)) await picture();
      }
      set("pointerup", 2, 340);
      near(asked.filter((a) => a[0] === "zoom").reduce((n, a) => n * (a[1] as number), 1), 200 / 240);
      near(asked.filter((a) => a[0] === "move").reduce((n, a) => n + (a[1] as number), 0), 20);
    }
    // Going apart: a last word that waits for the other's counts when one is lifted, before a picture and after one.
    for (const pictures of [0, 1]) {
      set("pointerdown", 2, 300);
      asked.length = 0;
      for (const [id, x, t] of [[1, 90, 0], [2, 310, 1], [1, 80, 8]]) set("pointermove", id, x, 2000 + t);
      if (pictures) await picture();
      set("pointerup", 2, 310);
      near(asked.filter((a) => a[0] === "zoom").reduce((n, a) => n * (a[1] as number), 1), 200 / 230);
      set("pointerup", 1, 80);
      set("pointerdown", 1, 100);
    }
    // One is told of late, after two words of the other: the second of these doesn't wait for longer than a picture.
    set("pointerdown", 2, 300);
    asked.length = 0;
    for (const [id, x, t] of [[2, 310, 0], [2, 320, 8]]) set("pointermove", id, x, 3000 + t);
    await picture();
    expect(asked).toEqual([]);
    set("pointermove", 1, 90, 3001);
    await picture();
    near(asked.filter((a) => a[0] === "zoom").reduce((n, a) => n * (a[1] as number), 1), 200 / 230);
    set("pointerup", 1, 90);
    set("pointerup", 2, 320);
    set("pointerdown", 1, 100);
    // With a third resting, the two that are left lead on, with a new hold and without a jump.
    set("pointerdown", 2, 300);
    set("pointerdown", 3, 500);
    asked.length = 0;
    const held = grips;
    set("pointerup", 1, 100);
    expect([asked, grips]).toEqual([[], held + 1]);
    set("pointermove", 2, 310);
    set("pointermove", 3, 510);
    await picture();
    expect(asked).toEqual([["move", 10, 0, PACE.hand]]);
  });
  it("taken off, the controls do nothing more, also with two fingers just moved", async () => {
    const f = (pointerId: number) => ({ pointerId, pointerType: "touch" });
    point("pointerdown", 100, 100, f(1));
    point("pointerdown", 200, 100, f(2));
    point("pointermove", 90, 100, f(1));
    point("pointermove", 260, 100, f(2));
    asked.length = 0;
    off();
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
    expect(asked).toEqual([]);
    // Taken off by the city itself while it is asked to move: that was the last it hears.
    off = cityControls(canvas, { ...city, move: (...a) => (asked.push(["move", ...a]), off()) });
    point("pointerdown", 100, 100, f(1));
    point("pointerdown", 200, 100, f(2));
    for (const [id, x, timeStamp] of [[1, 110, 0], [2, 210, 1], [1, 120, 8]]) point("pointermove", x, 100, { ...f(id), timeStamp });
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
    expect(asked).toEqual([["move", 10, 0, PACE.hand]]);
  });
  it("the wheel zooms by how far it turned, a pinch on a trackpad too; the page doesn't scroll", () => {
    for (const [deltaY, ctrlKey, by] of [[100, false, Math.exp(100 * WHEEL)], [-10, true, Math.exp(-10 * PAD)]] as const) {
      asked.length = 0;
      const e = new WheelEvent("wheel", { deltaY, ctrlKey, cancelable: true });
      canvas.dispatchEvent(e);
      near(asked[0][1], by);
      expect(e.defaultPrevented).toBe(true);
    }
  }); // prettier-ignore
  it("arrows move, q and e turn, + and - zoom, Page Up and Down change floors, Escape goes back, Enter presses", () => {
    for (const k of [
      "ArrowUp",
      "ArrowLeft",
      "q",
      "e",
      "+",
      "=",
      "-",
      "PageUp",
      "PageDown",
      "Escape",
      "Enter",
    ])
      expect(press(k).defaultPrevented, k).toBe(true);
    expect(asked.map((a) => a.slice(0, a[0] === "move" ? 3 : 2))).toEqual([
      ["move", 0, STEP], ["move", STEP, 0], ["turn", -QUARTER], ["turn", QUARTER], ["zoom", 1 / NEARER], ["zoom", 1 / NEARER], ["zoom", NEARER],
      ["climb", 1], ["climb", -1], ["back"], ["press", 0],
    ]); // prettier-ignore
    // Where there is nothing to do, and any other key, is left to the page.
    open = false;
    for (const k of ["PageUp", "Escape", "a", "Tab"])
      expect(press(k).defaultPrevented, k).toBe(false);
  });
  it("the numbers are High Skerry's own, as its code has them", () => {
    const sky = read("sky/mount.ts");
    const view = read("react/SkyView.tsx");
    const has = (s: string, from = sky) =>
      expect(from.includes(s), s).toBe(true);
    has(`drag.yaw - dx * ${TURN}`);
    has(`drag.pitch + dy * ${TILT}`);
    has(`e.pointerType === "touch" ? ${SLIP.touch} : ${SLIP.mouse}`);
    has(`e.ctrlKey ? ${PAD} : ${WHEEL}`);
    has(`ArrowUp: [0, ${STEP}]`);
    has(`ArrowLeft: [${STEP}, 0]`);
    has(`e.key === "q" ? -${QUARTER} : ${QUARTER}`);
    has(`setFar(goal.far / ${NEARER})`);
    has(`pan: spaced || e.button === 1 || e.button === 2,`);
    has(`tilt: e.shiftKey`);
    has(`tiltBy(y > 0 ? ${LEAN} : -${LEAN})`);
    has(`tiltBy(${BUTTON.lean})`, view);
    has(`const FLIGHT = ${PACE.flight}`);
    has(`choose(local(e), e.pointerType === "touch" ? ${NEAR_FINGER} : 0)`);
    has(`inset.top + use().h / 2], ${NEAR_MIDDLE})`);
    has(`e.deltaMode ? ${LINE} : 1`);
    // How fast the eye follows, where each is set: the wheel, the hand, a pressed point, `q` and `e`, the arrows.
    const paces = [...sky.matchAll(/rig\.pace = (\d+)/g)].map((m) =>
      Number(m[1]),
    );
    expect(paces).toEqual([
      PACE.wheel,
      PACE.hand,
      PACE.hand,
      PACE.aim,
      PACE.turn,
      PACE.turn,
      PACE.keys,
    ]);
    // How far it tilts over the city and in an open building, here and in Northhold.
    expect(sky.replace(/\s+/g, " ")).toContain("single() ? 1.5 : 1.35");
    expect(readFileSync("src/hold/page/steer.ts", "utf8")).toContain(
      '=== "inside" ? 1.5 : 1.35',
    );
    has(`zoomBy(${BUTTON.nearer})`, view);
    has(`turnBy(${BUTTON.turn})`, view);
  });
});

const all: Box[] = BUILDINGS.map((b) => ({
  id: b.id,
  kind: b.kind,
  tier: b.tier,
  x: b.x,
  y: b.y,
  z: b.z,
  face: b.face,
  w: b.w,
  d: b.d,
  high: b.high,
  floors: b.floors,
}));
const solid = (o: THREE.Vector3, d: THREE.Vector3, far: number) =>
  solidAlong(ground, all, o, d, far);
const make = () => {
  const d = {
    now: null as string | null,
    open: (id: string | null) => void (d.now = id),
  } satisfies Drawer & { now: string | null };
  const views: View[] = [];
  return {
    d,
    views,
    s: new Steer(all, d, (v) => views.push(v), undefined, solid),
  };
};
const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);
const buried = (s: Steer) =>
  V(s.want.eye).y < ground(s.want.eye[0], s.want.eye[2]) ||
  all.some(
    (b) =>
      b.kind !== "place" &&
      hitBox(V(s.want.eye), new THREE.Vector3(0, 1, 0), b) === 0 &&
      s.want.eye[1] < b.y + b.high,
  );

describe("Northhold's camera", () => {
  it("the world goes with the hand: to the right by as much as the hand moved, and back again", () => {
    const { s } = make();
    const [e0, t0] = [V(s.want.eye), V(s.want.to)];
    const cam = new THREE.PerspectiveCamera(40, 1.6, 0.5, 2000);
    const seen = () => (
      cam.position.copy(V(s.want.eye)),
      cam.lookAt(V(s.want.to)),
      cam.updateMatrixWorld(),
      t0.clone().project(cam)
    );
    s.move(100, 0, 800);
    near(seen().x, 100 / (800 * 1.6) / 0.5); // the old middle is 100 pixels further right
    near(V(s.want.eye).sub(V(s.want.to)).distanceTo(e0.clone().sub(t0)), 0); // neither turned nor nearer
    s.move(-100, 60, 800);
    expect(seen().y).toBeLessThan(0); // dragged down, it is lower
    s.move(0, -60, 800);
    near(V(s.want.to).distanceTo(t0), 0);
  });
  it("up and down the picture goes with the hand by just as much, and the city comes no nearer", () => {
    for (const tier of [null, 0, 1, 2, 3])
      for (const dy of [90, -90]) {
        const { s } = make();
        s.level(tier);
        const [e0, t0] = [V(s.want.eye), V(s.want.to)];
        const ahead = t0.clone().sub(e0).normalize();
        s.move(0, dy, 800);
        const went = V(s.want.eye).sub(e0);
        const what = `level ${tier}, ${dy}`;
        // Straight across the picture: nothing of it along the line of sight, and the view neither turned nor tilted.
        expect(Math.abs(went.dot(ahead)), what).toBeLessThan(1e-6);
        expect(V(s.want.to).sub(t0).distanceTo(went), what).toBeLessThan(1e-6);
        // (Down, the ground may stop it; it may not turn it into anything else.)
        if (dy > 0) {
          const cam = new THREE.PerspectiveCamera(40, 1.6, 0.5, 2000);
          cam.position.copy(V(s.want.eye));
          cam.lookAt(V(s.want.to));
          cam.updateMatrixWorld();
          near(t0.clone().project(cam).y * 400, -dy);
        } else if (tier === null) expect(went.y, what).toBeLessThan(-0.01);
        else expect(went.y, what).toBeLessThanOrEqual(0);
      }
  });
  it("turned all the way round, with the mountain in the way, it stays as far off as it was and comes back down", () => {
    for (const tier of [null, 0, 1, 2, 3]) {
      const { s } = make();
      s.level(tier);
      const far = () => V(s.want.eye).distanceTo(V(s.want.to));
      const [d, y] = [far(), s.want.eye[1]];
      const all = Math.round((2 * Math.PI) / TURN / 12);
      let off = 0;
      for (let i = 0; i < all; i++) {
        s.turn((2 * Math.PI) / TURN / all, 0);
        off = Math.max(off, Math.abs(far() - d));
        expect(buried(s), `level ${tier}, step ${i}`).toBe(false);
      }
      expect(off, `level ${tier}`).toBeLessThan(0.01);
      expect(Math.abs(s.want.eye[1] - y), `level ${tier}`).toBeLessThan(0.01);
    }
  });
  it("moved all over the city from every level the eye is never in the rock or a house", () => {
    let bad = 0;
    for (const tier of [null, 0, 1, 2, 3]) {
      const { s } = make();
      s.level(tier);
      s.turn(0, 0, 0.35);
      for (let i = 0; i < 160; i++) {
        s.move(Math.cos(i * 0.37) * 160, Math.sin(i * 0.23) * 160, 800);
        if (buried(s)) bad++;
      }
      expect(Math.hypot(s.want.to[0], s.want.to[2] + 70)).toBeLessThan(241);
    }
    expect(bad).toBe(0);
  });
  it("wheel zoom still works after a vertical drag", () => {
    const { s } = make();
    s.move(0, 60, 800);
    const radius = () => V(s.want.eye).distanceTo(V(s.want.to));
    const before = radius();
    s.turn(0, 0, 0.8);
    expect(radius()).toBeLessThan(before);
  });
  it("moved out over lower ground the wheel still comes down to it, and what a move went up it comes down again", () => {
    const { s } = make();
    s.level(3);
    for (let i = 0; i < 14; i++) s.move(-60, 0, 800);
    const over = () =>
      s.want.eye[1] - Math.max(0, ground(s.want.eye[0], s.want.eye[2]));
    for (let i = 0; i < 30; i++) s.turn(0, 0, 0.6);
    expect(over()).toBeLessThan(26);
    // Over a tower and back: as high as before.
    const t = make().s;
    const square = all.filter((b) => b.kind === "place")[5];
    t.aimAt(new THREE.Vector3(square.x, square.y, square.z));
    t.turn(0, 0, 0.12);
    t.turn(0, -30);
    const y0 = t.want.eye[1];
    let top = 0;
    const start = V(t.want.eye);
    const ahead = V(t.want.to).sub(start).normalize();
    for (let i = 0; i < 40; i++) {
      t.move(60, 0, 800);
      expect(Math.abs(V(t.want.eye).sub(start).dot(ahead))).toBeLessThan(1e-6);
      top = Math.max(top, t.want.eye[1]);
    }
    for (let i = 0; i < 40; i++) t.move(-60, 0, 800);
    expect(top).toBeGreaterThan(y0 + 5);
    near(t.want.eye[1], y0);
  });
  it("a point that was pressed becomes the middle, the eye never in the rock or a house", () => {
    const { s } = make();
    const off = V(s.want.eye).sub(V(s.want.to));
    for (const b of all.filter((x) => x.kind === "place").slice(0, 12)) {
      s.aimAt(new THREE.Vector3(b.x, b.y, b.z));
      expect(Math.hypot(s.want.to[0] - b.x, s.want.to[2] - b.z)).toBeLessThan(
        0.01,
      );
      near(s.want.to[1], b.y);
      expect(
        V(s.want.eye).sub(V(s.want.to)).setY(0).distanceTo(off.clone().setY(0)),
      ).toBeLessThan(1e-6);
      expect(buried(s)).toBe(false);
    }
  });
  it("just over a roof the wheel stops, and turning, moving and going back out still work", () => {
    const s = new Steer(
      [],
      { open() {} },
      () => {},
      undefined,
      (o, d, far) => solidAlong(() => 0, [], o, d, far),
    );
    s.want = { eye: [0, 0.4, 0], to: [0, -50, -100] };
    for (let i = 0; i < 5; i++) s.turn(0, 0, 0.8);
    const far = () => V(s.want.eye).distanceTo(V(s.want.to));
    expect(far()).toBeGreaterThan(1);
    const [d, x] = [far(), s.want.eye[0]];
    s.turn(0, 0, 1.25);
    expect(far()).toBeGreaterThan(d);
    s.move(50, 0, 800);
    expect(s.want.eye[0]).not.toBeCloseTo(x, 2);
  });
  it("a move after a zoom doesn't drop by what a move before it went up; far out it doesn't jump back", () => {
    const { s } = make();
    s.level(0);
    s.turn(0, 0, 0.5);
    let top = s.want.eye[1];
    for (let i = 0; i < 60 && s.want.eye[1] < top + 4; i++) s.move(60, 0, 800);
    s.turn(0, 0, 0.8);
    top = s.want.eye[1];
    s.move(1, 0, 800);
    expect(Math.abs(s.want.eye[1] - top)).toBeLessThan(2.1);
    s.aimAt(new THREE.Vector3(0, ground(0, -480), -480));
    const z = s.want.to[2];
    s.move(1, 0, 800);
    expect(Math.abs(s.want.to[2] - z)).toBeLessThan(3);
  });
  it("back in the city from any building the eye is in the open", () => {
    let bad = 0;
    for (const b of all.filter((_, i) => i % 9 === 0)) {
      const { s } = make();
      s.show(b.id, "all");
      s.back();
      const near1 = V(s.want.eye).distanceTo(V(s.want.to)); // (the plain view itself may stand close; further off it mayn't)
      if (buried(s) && near1 > 40) bad++;
    }
    expect(bad).toBe(0);
  });
  it("a level stays chosen only for its own buildings", () => {
    const { s } = make();
    const [low, high] = [0, 2].map(
      (tier) => all.find((b) => b.kind !== "place" && b.tier === tier)!.id,
    );
    s.level(0);
    s.show(low, "all");
    expect(s.view.level).toBe(0);
    s.show(high, "all");
    s.back();
    expect(s.view.level).toBeNull();
  });
  it("Page Up and Down go through the floors and the whole house; Escape goes back to the city near it", () => {
    const { s, d } = make();
    const b = all.find((x) => x.kind === "house" && x.floors >= 3)!;
    expect(s.climb(1, 3)).toBe(false);
    expect(s.back()).toBe(false);
    s.show(b.id, "all");
    const floors = [1, 1, 1, 1, -1].map((by) => (s.climb(by, 3), s.view.floor));
    expect(floors).toEqual([0, 1, 2, "all", 2]);
    expect(s.back()).toBe(true);
    expect([d.now, s.view.what, s.view.id]).toEqual([null, "city", ""]);
    expect(Math.hypot(s.want.to[0] - b.x, s.want.to[2] - b.z)).toBeLessThan(12);
  });
  it("on a ride one turns one's head and the ride goes on; Escape ends it", () => {
    const { s } = make();
    s.ride("trolley");
    s.tick(0.1);
    const way = () => V(s.want.to).sub(V(s.want.eye)).normalize();
    const was = way();
    s.look(0.5, 0);
    s.tick(0.0001);
    expect(way().angleTo(was)).toBeGreaterThan(0.3);
    expect(s.view.from).toBe("trolley");
    expect(s.back()).toBe(true);
    expect(s.view.from).toBeNull();
  });
});

describe("the drawn eye after the hand (over.ts)", () => {
  const at = (yaw: number, pitch: number, r = 40) => new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(r);
  const pitchOf = (e: THREE.Vector3) => Math.asin(e.y / e.length());
  it("goes round, never nearer, and up over a rock's edge no faster than one can follow", () => {
    const [eye, to] = [at(0, 0.4), new THREE.Vector3()];
    const want = { eye: at(1.2, 1.1), to: new THREE.Vector3() };
    let last = pitchOf(eye);
    for (let i = 0; i < 90; i++) {
      follow(eye, to, want, 1 - Math.exp(-PACE.hand / 60), 1 / 60);
      expect(eye.length()).toBeCloseTo(40, 6);
      expect(pitchOf(eye) - last).toBeLessThan(2.5 / 60 + 1e-9);
      last = pitchOf(eye);
    }
    expect(eye.distanceTo(want.eye)).toBeLessThan(0.05);
  });
  it("the short way round, over the back too", () => {
    const [eye, to] = [at(3.1, 0.4), new THREE.Vector3()];
    follow(eye, to, { eye: at(-3.1, 0.4), to: new THREE.Vector3() }, 0.5, 1 / 60);
    expect(eye.distanceTo(at(Math.PI, 0.4))).toBeLessThan(0.01);
  });
});

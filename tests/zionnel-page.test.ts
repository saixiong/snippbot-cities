// @vitest-environment jsdom
/** Zionnel's page (src/zion/page): what it shows, what it sends, and that its stand-in stands where the drawing does. */
import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { fakeZion } from "../dev/zionnel-fake";
import { mountZionPage, tideAt, type ZionPageHandle } from "../src/zion/page/page";
import { RIDES } from "../src/zion/page/scene";
import { noteOf } from "../src/zion/page/sound";
import { GREAT_AT, STOP_AT } from "../src/zion/page/standin";

let page: ZionPageHandle | null = null;
afterEach(() => {
  page?.destroy();
  page = null;
  document.body.replaceChildren();
});

const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
const mount = async (opts: Parameters<typeof fakeZion>[0] = {}) => {
  const root = document.createElement("div");
  document.body.append(root);
  const client = fakeZion(opts);
  page = mountZionPage(root, client, { small: false });
  await flush();
  return { root, client };
};
const byText = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll("button")].find((b) => b.textContent === text) as HTMLButtonElement | undefined;

test("the stand-in puts the stops and the great skins where the drawing does", () => {
  const ropes = readFileSync("src/zion/ropes.ts", "utf8");
  const stops = [...ropes.split("STOPS_AT")[1].split("];")[0].matchAll(/\["(\w+)", "[^"]+", (-?\d+), (-?\d+)\]/g)];
  expect(stops.length).toBe(11);
  for (const [, id, x, z] of stops) expect(STOP_AT[id]).toEqual([Number(x), Number(z)]);
  const plan = readFileSync("src/zion/plan.ts", "utf8");
  const great = [...plan.matchAll(/\["(\w+)", "[^"]+", "\w+", (-?\d+), (-?\d+), (\d+), (\d+), (\d+),/g)];
  expect(great.map((g) => [g[1], +g[2], +g[3], +g[5], +g[6], +g[4]])).toEqual(GREAT_AT);
});

test("the page opens on the canyon, with the clock, the mood and the next Burning", async () => {
  const { root } = await mount();
  expect(root.querySelector(".zion-mood")?.textContent).toBe("Still");
  expect(root.querySelector(".zion-sky")?.textContent).toContain("still day");
  expect(root.textContent).toContain("next Burning is at dusk");
  expect(root.querySelector("canvas")).not.toBeNull();
});

test("a pick opens all floors as soon as the city has said how many there are; Exterior closes it", async () => {
  const { root } = await mount();
  const scene = page!.scene;
  const focus = vi.spyOn(scene, "focus");
  const open = vi.spyOn(scene, "open");
  const close = vi.spyOn(scene, "close");
  page!.pick("kitchens");
  await flush();
  expect(focus).toHaveBeenCalledWith("kitchens");
  expect(root.querySelector(".zion-panel h2")?.textContent).toBe("The Thousand-Crack Kitchens");
  expect(page!.seen().what).toBe("inside");
  expect(open).toHaveBeenLastCalledWith("kitchens", "all", 3);
  expect(root.textContent).toContain("Suet Barrowmere: cracking an egg");
  byText(root, "Level 2")!.click();
  expect(open).toHaveBeenLastCalledWith("kitchens", 1, 3);
  expect(page!.seen()).toMatchObject({ what: "inside", id: "kitchens", floor: 1 });
  expect(root.textContent).toContain("Nobody here just now");
  byText(root, "Exterior")!.click();
  expect(close).toHaveBeenCalled();
  expect(page!.seen().what).toBe("outside");
  byText(root, "Whole city")!.click();
  expect(page!.seen()).toMatchObject({ what: "city", id: "" });
});

/** The scene as the real one answers: it knows its floors, who is where, and what is drawn under a point. */
const answering = (o: { pick?: string | null; person?: string | null; floorAt?: number | null } = {}) => {
  const s = page!.scene;
  const now = { pick: null, person: null, floorAt: null, ...o };
  s.levels = () => 3;
  s.buildingId = (id) => (id === "kitchens" ? "stop:kitchens" : id);
  s.pick = () => now.pick;
  s.person = () => now.person;
  s.floorAt = () => now.floorAt;
  s.aim = vi.fn();
  s.away = vi.fn();
  s.turn = vi.fn();
  s.where = () => null;
  return now;
};
const press = (root: HTMLElement, x = 300, y = 300) => {
  const canvas = root.querySelector("canvas")!;
  for (const type of ["pointerdown", "pointerup"]) canvas.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }), { pointerId: 1, pointerType: "mouse" }));
};

test("where the scene knows the floors, one press opens the inside at once: no flight to the outside first", async () => {
  const { root } = await mount();
  const now = answering({ pick: "kitchens" });
  const focus = vi.spyOn(page!.scene, "focus");
  const open = vi.spyOn(page!.scene, "open");
  press(root);
  // before anything has answered
  expect(open).toHaveBeenCalledWith("kitchens", "all", 3);
  expect(page!.seen()).toMatchObject({ what: "inside", id: "kitchens", floor: "all" });
  expect(focus).not.toHaveBeenCalled();
  expect(now.pick).toBe("kitchens");
  await flush();
  expect(byText(root, "All floors")).toBeDefined();
});

test("while one building is open another one can be pressed; its own floors and what stands behind them mean the open one", async () => {
  vi.spyOn(performance, "now").mockImplementation(((t = 1000) => () => (t += 1000))());
  const { root } = await mount();
  const now = answering({ pick: "kitchens" });
  press(root);
  await flush();
  now.pick = "stop:kitchens"; // the open one by its other name
  press(root);
  expect(page!.seen()).toMatchObject({ id: "kitchens", floor: "all" });
  expect(page!.scene.aim).toHaveBeenCalledTimes(1);
  Object.assign(now, { pick: "table", floorAt: 1 });
  press(root);
  expect(page!.seen()).toMatchObject({ id: "kitchens", floor: 1 });
  now.floorAt = null;
  // somebody in the street outside still says who they are
  now.person = "Siba Fogstep: reads the knots of bridge 303";
  press(root);
  expect(root.querySelector(".zion-told")!.textContent).toContain("Siba Fogstep");
  expect(page!.seen().id).toBe("kitchens");
  now.person = null;
  press(root);
  expect(page!.seen()).toMatchObject({ what: "inside", id: "table", floor: "all" });
  vi.restoreAllMocks();
});

test("a press on somebody tells who they are, until the view moves; nothing opens", async () => {
  const { root } = await mount();
  answering({ person: "Rosy Featherspoon: carries two baskets" });
  press(root);
  const told = root.querySelector<HTMLElement>(".zion-told")!;
  expect(told.hidden).toBe(false);
  expect(told.textContent).toContain("Rosy Featherspoon");
  expect(page!.seen().what).toBe("city");
  expect(page!.scene.aim).not.toHaveBeenCalled();
  root.querySelector("canvas")!.dispatchEvent(new KeyboardEvent("keydown", { key: "q", bubbles: true, cancelable: true }));
  expect(told.hidden).toBe(true);
});

test("somebody's name goes when the pointer does; a building's name stays reachable, and goes when the building is hidden", async () => {
  const { root } = await mount();
  const now = answering({ person: "Rosy Featherspoon: carries two baskets" });
  const canvas = root.querySelector("canvas")!;
  const tip = root.querySelector<HTMLElement>(".zion-tip:not(.zion-told)")!;
  // the tag as the browser would lay it out: right over the pointer
  tip.getBoundingClientRect = () => ({ left: 260, right: 340, top: 270, bottom: 290 }) as DOMRect;
  const over = (x: number, y: number) => canvas.dispatchEvent(Object.assign(new MouseEvent("pointermove", { clientX: x, clientY: y, bubbles: true }), { pointerId: 1, pointerType: "mouse" }));
  over(300, 300);
  expect(tip.hidden).toBe(false);
  expect(tip.textContent).toContain("Rosy");
  now.person = null;
  over(320, 300); // still under the tag
  expect(tip.hidden).toBe(true);
  // a building: its tag can be reached and pressed
  let at: [number, number] | null = [300, 300];
  page!.scene.tagAt = () => at;
  now.pick = "table";
  over(300, 300);
  now.pick = null;
  over(300, 285);
  expect(tip.hidden).toBe(false);
  // its middle went behind something, but one still points at it: the name comes to where that is
  const tag = vi.fn(() => (at = [310, 305]));
  page!.scene.tag = tag;
  [at, now.pick] = [null, "table"];
  over(320, 340);
  expect(tag).toHaveBeenCalledWith("table", 320, 340);
  expect(tip.hidden).toBe(false);
  over(321, 340);
  expect(tag).toHaveBeenCalledTimes(1);
  now.pick = null;
  // behind a rock: the name goes with it, and a press there means what one sees
  at = null;
  press(root, 300, 285);
  expect(page!.seen().what).toBe("city");
  expect(page!.scene.aim).toHaveBeenCalled();
});

test("Enter means the middle also when a name lies over the canvas's own middle; a slow double click is still one", async () => {
  const clock = vi.spyOn(performance, "now");
  const { root } = await mount();
  const now = answering({ pick: "table" });
  const canvas = root.querySelector("canvas")!;
  const tip = root.querySelector<HTMLElement>(".zion-tip:not(.zion-told)")!;
  tip.getBoundingClientRect = () => ({ left: -40, right: 40, top: -20, bottom: 0 }) as DOMRect;
  page!.scene.tagAt = () => [0, 10];
  page!.scene.middle = () => [123, 45];
  canvas.dispatchEvent(Object.assign(new MouseEvent("pointermove", { clientX: 0, clientY: 30, bubbles: true }), { pointerId: 1, pointerType: "mouse" }));
  now.pick = null;
  canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  expect(page!.scene.aim).toHaveBeenCalledWith(123, 45);
  expect(page!.seen().what).toBe("city");
  Object.assign(now, { pick: "kitchens", floorAt: 1 });
  clock.mockReturnValue(50000);
  press(root);
  clock.mockReturnValue(50450);
  press(root);
  expect(page!.seen()).toMatchObject({ what: "inside", id: "kitchens", floor: "all" });
  clock.mockReturnValue(50600);
  press(root);
  expect(page!.seen().floor).toBe(1);
  vi.restoreAllMocks();
});

test("Back and Escape leave one near the building; Whole city goes out to all of it", async () => {
  const { root } = await mount();
  answering();
  const focus = vi.spyOn(page!.scene, "focus");
  page!.pick("kitchens");
  await flush();
  byText(root, "Back to the city")!.click();
  expect(page!.scene.away).toHaveBeenCalledWith("kitchens");
  expect(focus).not.toHaveBeenCalled();
  expect(page!.seen()).toMatchObject({ what: "city", id: "" });
  page!.pick("kitchens");
  await flush();
  byText(root, "Whole city")!.click();
  expect(page!.scene.away).toHaveBeenCalledTimes(1);
  expect(focus).toHaveBeenCalledWith(null);
});

test("Enter presses the middle of what the panel leaves free", async () => {
  const { root } = await mount();
  answering();
  page!.scene.middle = () => [123, 45];
  root.querySelector("canvas")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  expect(page!.scene.aim).toHaveBeenCalledWith(123, 45);
});

test("an action at a place is sent and its answer shown", async () => {
  const { root, client } = await mount();
  page!.pick("table");
  await flush();
  byText(root, "Sit at the Long Table")!.click();
  await flush();
  expect(client.calls).toContainEqual(["act", "table", "sit", ""]);
  expect(root.querySelector(".zion-toast")?.textContent).toContain("Long Table");
});

test("time: hours on, and the jump to just before the next Burning", async () => {
  const { root, client } = await mount();
  byText(root, "+6 h")!.click();
  await flush();
  expect(client.calls).toContainEqual(["wait", 6]);
  byText(root, "Next Burning")!.click();
  await flush();
  expect(client.calls).toContainEqual(["jump"]);
  expect(page!.state()!.burning - page!.state()!.hour).toBe(1);
});

test("a cable of the egg's way is cut from the panel", async () => {
  const { root, client } = await mount();
  byText(root, "The egg's way")!.click();
  await flush();
  const row = [...root.querySelectorAll(".zion-legs li")].find((li) => li.textContent?.startsWith("The Candling Tower →"))!;
  (row.querySelector("button") as HTMLButtonElement).click();
  await flush();
  expect(client.calls).toContainEqual(["change", { do: "cut", where: "candling-exchange" }]);
});

test("the guide is sent what is on the screen, and the page looks again after a change", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const { root, client } = await mount({ chat: true });
  byText(root, "Guide")!.click();
  await flush();
  page!.pick("candling");
  byText(root, "Guide")!.click();
  await flush();
  const input = root.querySelector(".zion-say input") as HTMLInputElement;
  input.value = "Cut the cable here";
  root.querySelector(".zion-say")!.dispatchEvent(new Event("submit", { cancelable: true }));
  await flush();
  const said = client.calls.find((c) => c[0] === "say")!;
  expect(said[1]).toBe("Cut the cable here");
  expect(said[2]).toMatchObject({ what: "inside", id: "candling", floor: "all" });
  expect(root.querySelector(".zion-line.did")?.textContent).toContain("Candling Tower");
  vi.advanceTimersByTime(1200);
  await flush();
  expect(client.calls.some((c) => c[0] === "look")).toBe(true);
  vi.useRealTimers();
});

test("without a guide the chat says how to connect one", async () => {
  const { root } = await mount();
  byText(root, "Guide")!.click();
  await flush();
  expect(root.textContent).toContain("No guide is connected");
});

test("seven rides, the tide of the rules, and a note for each skin", () => {
  expect(RIDES.map((r) => r.id)).toEqual(["phoenix", "clinger", "swings", "skiff", "drop", "socketing", "egg"]);
  expect(tideAt(0, "still")).toBeCloseTo(50);
  expect(tideAt(12, "still")).toBeCloseTo(0);
  expect(tideAt(0, "high_fog")).toBeCloseTo(110);
  const notes = Array.from({ length: 36 }, (_, i) => noteOf(i));
  expect(new Set(notes.map((n) => n.toFixed(2))).size).toBe(36);
});

test("the mounted canvas drives the camera, climbs floors and releases its keys on destroy", async () => {
  const { root } = await mount();
  const canvas = root.querySelector("canvas")!;
  const move = vi.fn();
  page!.scene.move = move;
  const key = (key: string) => canvas.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  key("ArrowUp");
  expect(move).toHaveBeenCalledWith(0, 70, 7);
  page!.pick("kitchens");
  await flush();
  key("PageUp");
  expect(page!.seen().floor).toBe(0);
  key("PageDown");
  expect(page!.seen().floor).toBe("all");
  key("Escape");
  expect(page!.seen().what).toBe("city");
  page!.destroy();
  page = null;
  key("ArrowUp");
  expect(move).toHaveBeenCalledTimes(1);
});

test("a delayed room response cannot reopen a building after Back", async () => {
  const { client } = await mount();
  const floorData = await client.inside("kitchens");
  let finish!: (data: typeof floorData) => void;
  vi.spyOn(client, "inside").mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const open = vi.spyOn(page!.scene, "open");
  page!.pick("kitchens");
  page!.pick(null);
  finish(floorData);
  await flush();
  expect(open).not.toHaveBeenCalled();
  expect(page!.seen().what).toBe("city");
});

test("the guide and the panel use the five floors of the Skull without losing its place id", async () => {
  const { root, client } = await mount();
  const base = await client.inside("skull");
  page!.scene.buildingId = () => "place:skull";
  page!.scene.levels = () => 5;
  vi.spyOn(client, "inside").mockImplementation(async (id) => ({
    ...base, id, now: base.what, floors: Array.from({ length: id === "skull" ? 1 : 5 }, (_, i) => ({ ...base.floors[0], name: "Tier " + i })),
  }));
  page!.pick("skull");
  await flush();
  expect(page!.seen().id).toBe("skull");
  expect(page!.seen().floors).toHaveLength(5);
  expect(root.querySelector(".zion-what")?.textContent).toBe(base.what);
  expect(root.querySelector(".zion-now")).toBeNull();
  byText(root, "Level 5")!.click();
  expect(root.querySelector(".zion-floor h3")?.textContent).toContain("Tier 4");
});

/** The real scene without a card: its rig on a plain wall, `drawn` far off wherever one looks. */
const bare = async (o: { drawn?: number | null; shift?: number; riding?: boolean } = {}) => {
  const { RealScene, CITY } = await import("../src/zion/page/real");
  const { Steer } = await import("../src/zion/page/steer");
  const { Rig } = await import("../src/zion/rooms/move");
  const { Euler, PerspectiveCamera } = await import("three");
  const rig = new Rig(CITY);
  const camera = new PerspectiveCamera(38, 1.6, 0.5, 6500);
  const place = () => {
    if (o.shift) camera.setViewOffset(1280, 800, o.shift, 0, 1280, 800);
    rig.place(camera);
    camera.updateMatrixWorld();
  };
  place();
  const picture = { depthAt: vi.fn(() => (o.drawn === undefined ? 300 : o.drawn)) };
  const steer = new Steer(rig, { open: () => true, sees: () => true }, { fov: () => 38, tall: () => 800 });
  const scene: InstanceType<typeof RealScene> = Object.assign(Object.create(RealScene.prototype), {
    camera, inside: { rig }, steer, picture, frames: 9, shift: o.shift ?? 0, riding: o.riding ? {} : null, spots: [], homes: [], ruleOf: new Map(),
    gaze: new Euler(0, 0, 0, "YXZ"), lens: 1, head: { yaw: 0, pitch: 0, lens: 1, pace: 16 },
    canvas: { clientHeight: 800, getBoundingClientRect: () => ({ width: 1280, height: 800 }) },
  });
  return { scene, rig, camera, place, picture };
};

test("a press on the ground makes that very point the middle of what the panel leaves free, near or far; Enter there changes nothing", async () => {
  const { Vector3 } = await import("three");
  for (const shift of [0, 200])
    for (const drawn of [60, 300, 900]) {
      const { scene, rig, camera, place } = await bare({ drawn, shift });
      const selected = new Vector3(...scene.pointAt(320, 500)!);
      expect(selected.distanceTo(camera.position)).toBeCloseTo(drawn, 6);
      const far = rig.far.to;
      scene.aim(320, 500);
      rig.jump({ aim: [rig.ax.to, rig.ay.to, rig.az.to], far: rig.far.to, yaw: rig.yaw.to, pitch: rig.pitch.to });
      place();
      expect(rig.far.x).toBeCloseTo(far, 6);
      const p = selected.clone().project(camera);
      const [mx, my] = scene.middle();
      expect(mx).toBeCloseTo(640 - shift, 6);
      expect(((p.x + 1) / 2) * 1280).toBeCloseTo(mx, 3);
      expect(((1 - p.y) / 2) * 800).toBeCloseTo(my, 3);
      // the wheel goes nearer to it from now on
      scene.zoom(0.5, 9);
      expect(new Vector3(rig.ax.to, rig.ay.to, rig.az.to).distanceTo(selected)).toBeLessThan(1e-6);
    }
  const { scene, rig } = await bare({ drawn: null });
  const was = rig.ax.to;
  scene.aim(320, 100);
  expect(rig.ax.to).toBe(was); // the sky is no place to go to
});

test("only what one sees can be pressed: a home behind rock can't, one before it can, and a home comes before the hide it stands on", async () => {
  const { Vector3 } = await import("three");
  const { scene, camera, picture } = await bare();
  const at = (far: number) => (scene as unknown as { ray(x: number, y: number): { at(t: number, v: InstanceType<typeof Vector3>): InstanceType<typeof Vector3> } }).ray(640, 400).at(far, new Vector3());
  const shapes: Record<string, { mid: number[]; r: number }> = { "home:a": { mid: at(200).toArray(), r: 4 }, "stall:b": { mid: at(320).toArray(), r: 5 } };
  Object.assign(scene, {
    homes: Object.keys(shapes).map((id) => ({ id })),
    spots: [
      { id: "vermeil", kind: "skin", at: at(325).toArray(), r: 30, home: null },
      { id: "candling", kind: "stop", at: at(600).toArray(), r: 9, home: null },
    ],
    // its hide and tent are a flat thing: 20 along the line, whatever its place's ball holds
    lib: {
      shapeOf: (h: { id: string }) => ({ id: h.id, frame: { at: shapes[h.id].mid } }), sizeOf: ({ id }: { id: string }) => ({ ...shapes[id], lo: -shapes[id].r, hi: shapes[id].r }), toSkull: () => 99,
      isOwn: (h: { id: string }, p: number[]) => new Vector3(...p).distanceTo(new Vector3(...shapes[h.id].mid)) < shapes[h.id].r, REACH: [8, 30], // prettier-ignore
      inSkins: (p: number[]) => (Math.abs(new Vector3(...p).distanceTo(camera.position) - 335) < 10 ? { id: "vermeil" } : null),
    },
  });
  const drawn = (far: number | null) => (picture.depthAt.mockReturnValue(far as number), scene.pick(640, 400));
  expect(camera.position.length()).toBeGreaterThan(0);
  expect(drawn(198)).toBe("home:a");
  expect(drawn(120)).toBe(null); // rock right before all of them
  expect(drawn(319)).toBe("stall:b"); // past the first: its outline is there, but one sees the stall
  expect(drawn(340)).toBe("vermeil"); // the hide round it
  expect(drawn(352)).toBe(null); // the rock right under the hide is rock
  expect(drawn(null)).toBe("candling"); // only sky there: a mast is thin, close by it is meant
});

test("a big building's name shows where one points at it, moves with it, and keeps clear of the panel", async () => {
  const { Vector3 } = await import("three");
  const { scene, rig, camera, place } = await bare({ drawn: 300, shift: 200 });
  const at = (x: number, y: number, far: number) => (scene as unknown as { ray(x: number, y: number): { at(t: number, v: InstanceType<typeof Vector3>): InstanceType<typeof Vector3> } }).ray(x, y).at(far, new Vector3()).toArray() as [number, number, number];
  const small = at(300, 400, 300);
  Object.assign(scene, { spot: new Map([["skull", { at: at(1186, 130, 500) }], ["kitchens", { at: small }]]), byId: new Map() });
  scene.tag("skull", 512, 600);
  expect(scene.tagAt("skull")![0]).toBeCloseTo(512, 3);
  expect(scene.tagAt("skull")![1]).toBeCloseTo(600, 3);
  scene.move(70, 0, 16);
  rig.step(1);
  place();
  expect(camera.position.length()).toBeGreaterThan(0);
  expect(scene.tagAt("skull")![0]).toBeGreaterThan(527);
  // a small one has it at its middle, wherever on it one points
  scene.tag("kitchens", scene.where("kitchens")![0] + 8, scene.where("kitchens")![1]);
  expect(scene.tagAt("kitchens")).toEqual(scene.where("kitchens"));
});

test("on a ride a drag turns the head by its angle on screen at once; a button turns it on the way, not in one picture", async () => {
  const { MathUtils } = await import("three");
  const { PACE, TURN } = await import("../src/controls");
  const { scene } = await bare({ riding: true });
  const s = scene as unknown as { gaze: { x: number; y: number }; lens: number; nod(k: number): void };
  scene.turn(144 * TURN, 0, PACE.hand);
  expect(s.gaze.y).toBeCloseTo((-144 * MathUtils.degToRad(38)) / 800, 6);
  scene.move(144, 0, PACE.hand);
  expect(s.gaze.y).toBeCloseTo(0, 6);
  scene.turn(0.22, 0, PACE.turn);
  scene.zoom(1 / 1.35, PACE.wheel);
  expect(s.gaze.y).toBeCloseTo(0, 6);
  expect(s.lens).toBe(1);
  const k = 1 - Math.exp(-PACE.turn / 60);
  let most = 0;
  for (let i = 0; i < 90; i++) {
    const was = s.gaze.y;
    s.nod(k);
    most = Math.max(most, Math.abs(s.gaze.y - was));
  }
  expect(most).toBeLessThan(0.03);
  expect(s.gaze.y).toBeCloseTo(-0.22, 3);
  expect(s.lens).toBeCloseTo(1 / 1.35, 3);
});

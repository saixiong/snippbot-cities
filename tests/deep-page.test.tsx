// @vitest-environment jsdom
/** The underground city's page: what it shows and sends. And the numbers of its rides: smooth, and never through a wall. */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import * as THREE from "three";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { fakeDeep } from "../dev/deep-fake";
import { dice } from "../src/deep/base";
import { clearSide, Rig, room } from "../src/deep/camera";
import { BUILDINGS, ends, viewOf } from "../src/deep/register";
import { LavaRide, lavaWay, STOPS } from "../src/deep/ride";
import { on, SPOTS } from "../src/deep/stone";
import { abroad } from "../src/deep/stroll";
import { DeepView } from "../src/react/DeepView";

const mount = vi.hoisted(() => ({ fails: true, calls: [] as unknown[][] }));
vi.mock("../src/deep/mount", async (real) => {
  const it = await real<typeof import("../src/deep/mount")>();
  // A city that only writes down what is asked of it.
  const pretend = (
    _: HTMLCanvasElement,
    __: unknown,
    opts: {
      onAlone?(id: string | null): void;
      onView?(v: string | null): void;
    },
  ) =>
    new Proxy({} as Record<string, unknown>, {
      get:
        (_t, name: string) =>
        (...a: unknown[]) => {
          mount.calls.push([name, ...a]);
          if (name === "alone") opts.onAlone?.(a[0] as string | null);
          if (name === "view") opts.onView?.(a[0] as string | null);
          return true;
        },
    });
  return {
    ...it,
    mountDeep: (...a: Parameters<typeof it.mountDeep>) =>
      mount.fails
        ? it.mountDeep(...a)
        : pretend(...(a as never as [never, never, never])),
  };
});
// The page loads the drawing when it is needed. That takes seconds on a busy machine, and isn't what is tested here.
beforeAll(async () => void (await import("../src/deep/mount")), 60_000);
class Nothing {
  observe() {}
  disconnect() {}
}
beforeEach(() => {
  mount.fails = true;
  mount.calls.length = 0;
  vi.stubGlobal("ResizeObserver", Nothing);
  vi.stubGlobal("IntersectionObserver", Nothing);
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const tab = (name: string) =>
  fireEvent.click(screen.getByRole("tab", { name }));
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));

test("the city has the name the state gives it, and works without a drawing", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  render(<DeepView client={fakeDeep()} />);
  expect(
    await screen.findByRole("heading", { level: 1, name: "Emberhollow" }),
  ).toBeTruthy();
  expect(screen.getByText("Day 2, 10:00")).toBeTruthy();
  expect(
    await screen.findByText(/can't draw the city in 3D|didn't load/),
  ).toBeTruthy();
  // No chat with a client that has none.
  expect(screen.queryByRole("tab", { name: "Chat" })).toBeNull();
});
test("time goes on when it is asked to", async () => {
  mount.fails = false;
  render(<DeepView client={fakeDeep()} />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Let an hour pass" }),
  );
  expect(await screen.findByText("Day 2, 11:00")).toBeTruthy();
});
test("a contraption that is shut says what stops, and the drawing is told", async () => {
  mount.fails = false;
  render(<DeepView client={fakeDeep()} />);
  await waitFor(() => expect(mount.calls.length).toBeGreaterThan(0));
  fireEvent.click(
    await screen.findByRole("button", { name: /The Six Hammers/ }),
  );
  press("Shut it");
  expect(await screen.findByText(/The Six Hammers: shut/)).toBeTruthy();
  expect(
    screen.getByText(/What stops with it: Beat plates and nails/),
  ).toBeTruthy();
  const last = mount.calls.filter((c) => c[0] === "setState").pop()![1];
  expect((last as { still: string[] }).still).toEqual(["hammers"]);
});
test("an overview ray reaches the cavern before the far wall blocks it", () => {
  const pitch = 0.24;
  const distance = ends(
    [0, 73.5556, 227.02],
    [0, -Math.sin(pitch), -Math.cos(pitch)],
    900,
  );
  expect(distance).toBeGreaterThan(50);
  expect(distance).toBeLessThan(900);
  expect(ends([0, 75, 0], [1, 0, 0], 250)).toBeGreaterThan(100);
  expect(ends([0, 75, 0], [1, 0, 0], 250)).toBeLessThan(210);
});

test("the two view buttons tilt the camera in opposite directions", async () => {
  mount.fails = false;
  render(<DeepView client={fakeDeep()} />);
  await screen.findByRole("heading", { level: 1 });
  fireEvent.click(
    await screen.findByRole("button", { name: "Look from higher" }),
  );
  press("Look from lower");
  expect(mount.calls.filter(([name]) => name === "tiltBy")).toEqual([
    ["tiltBy", 0.15],
    ["tiltBy", -0.15],
  ]);
});

test("all houses can be found, and a click in the list flies there", async () => {
  mount.fails = false;
  render(<DeepView client={fakeDeep()} />);
  await screen.findByRole("heading", { level: 1 });
  tab("Houses");
  const b = BUILDINGS[40];
  fireEvent.change(await screen.findByLabelText("Find a house or a place"), {
    target: { value: b.name },
  });
  fireEvent.click(
    await screen.findByRole("button", { name: new RegExp(`^${b.name}`) }),
  );
  await waitFor(() =>
    expect(mount.calls).toContainEqual([
      "focus",
      { kind: "building", id: b.id },
    ]),
  );
  press("See Inside");
  await waitFor(() => expect(mount.calls).toContainEqual(["alone", b.id]));
  expect(await screen.findByText(/Nob Number 1/)).toBeTruthy();
});
test("the ride has a caption, and with the hole closed no ship flies", async () => {
  mount.fails = false;
  render(<DeepView client={fakeDeep({ mood: "closed" })} />);
  fireEvent.click(await screen.findByRole("button", { name: "Rides" }));
  const rides = within(screen.getByRole("group", { name: "Rides" }));
  const ship = rides.getByRole("button", { name: /Airship/ });
  expect(ship.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(ship);
  expect(mount.calls.filter((c) => c[0] === "view")).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Rides" }));
  fireEvent.click(screen.getByRole("button", { name: /Follow the lava/ }));
  expect(mount.calls).toContainEqual(["view", "lava"]);
});

// ── numbers ──────────────────────────────────────────────────────────
test("the way of the lava passes every contraption, and nothing solid comes near", () => {
  const w = lavaWay();
  expect(w.stops.map((s) => s.id)).toEqual([...STOPS]);
  for (const p of w.eye) expect(room(...p).off).toBeGreaterThan(1.7);
});
test("the ride never jerks, not even when one skips", () => {
  const r = new LavaRide();
  const sight = () => {
    const { eye, look } = r.at();
    const d = look.map((v, k) => v - eye[k]);
    const far = Math.hypot(...d);
    return { eye, far, to: d.map((v) => v / far) };
  };
  let was = sight();
  let [turn, way, time] = [0, 0, 0];
  const go = () => {
    r.step(1 / 60);
    time += 1 / 60;
    const now = sight();
    const cos = now.to.reduce((n, v, k) => n + v * was.to[k], 0);
    turn = Math.max(turn, (Math.acos(Math.min(1, cos)) * 180) / Math.PI);
    way = Math.max(
      way,
      Math.hypot(...now.eye.map((v, k) => v - was.eye[k])) / now.far,
    );
    was = now;
  };
  while (!r.done && time < 200) go();
  expect(time).toBeLessThan(110);
  expect([turn < 2, way < 0.05]).toEqual([true, true]);
  for (let n = 0; n < 8; n++) {
    r.skip(-1);
    for (let i = 0; i < 150; i++) go();
  }
  expect(r.stop).toBe(0);
  expect([turn < 6, way < 0.15]).toEqual([true, true]);
});
test("a flight between any two houses goes over and round, not through", () => {
  const all = [
    ...BUILDINGS.map((b) => {
      const { aim, side, down, far } = viewOf(b, 1, 0);
      return {
        at: new THREE.Vector3(...aim),
        far: far * 1.1,
        yaw: b.face + side,
        pitch: down,
      };
    }),
    ...SPOTS.flatMap((s) => {
      const [far, pitch, side = -0.3, up = 0] = s.view;
      const at = new THREE.Vector3(
        ...on(s, 0, s.tall * 0.4 + up, s.room * 0.25),
      );
      return Array(5).fill({ at, far, yaw: s.face + side, pitch });
    }),
  ].map((q) => ({ ...q, yaw: clearSide(q.at, q.far, q.yaw, q.pitch) }));
  const pick = (n: number) => all[Math.floor(dice(n) * all.length)];
  const rig = new Rig(pick(1));
  rig.step(0, true);
  let [through, deepest, way, turn] = [0, 0, 0, 0];
  const FLIGHTS = 200;
  for (let n = 2; n < FLIGHTS + 2; n++) {
    const to = pick(n * 1.7);
    const by = to.yaw - rig.goal.yaw;
    rig.pace = 3.7;
    rig.goal.at.copy(to.at);
    Object.assign(rig.goal, { far: to.far, pitch: to.pitch });
    rig.goal.yaw += Math.atan2(Math.sin(by), Math.cos(by));
    rig.hop();
    let least = 9;
    const eye = rig.eye.clone();
    const sight = () => rig.now.at.clone().sub(rig.eye).normalize();
    let was = sight();
    for (let t = 0; t < 300; t++) {
      rig.step(1 / 60, false);
      const r = room(rig.eye.x, rig.eye.y, rig.eye.z);
      // The mountain is cut open for whoever is outside.
      if (r.id !== "the mountain") least = Math.min(least, r.off);
      way = Math.max(way, eye.distanceTo(rig.eye) / rig.now.far);
      const now = sight();
      turn = Math.max(turn, (now.angleTo(was) * 180) / Math.PI);
      eye.copy(rig.eye);
      was = now;
    }
    if (least < 0) through++;
    deepest = Math.min(deepest, least);
  }
  // What is measured is a little bigger than what is drawn: a graze of it is not seen.
  expect(through).toBeLessThanOrEqual(FLIGHTS / 100);
  expect(deepest).toBeGreaterThan(-0.7);
  expect(way).toBeLessThan(0.15);
  expect(turn).toBeLessThan(6);
}, 60000);
test("fewer are out at night", () => {
  // Who is out, where they go and that nobody jumps is in deep-people.test.ts.
  expect(abroad(3)).toBeLessThan(abroad(12) * 0.6);
});

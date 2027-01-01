/**
 * scripts/check-all-seen.mjs says so when it saw nothing: run as it is, with a pretend browser that holds a pretend city. Audit r60:
 * an empty list, or a flight that led to another building, passed. Audit r81: so did a list that was a little too short.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "all-seen-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
mkdirSync(join(dir, "node_modules/playwright"), { recursive: true });
writeFileSync(join(dir, "package.json"), "{}");
writeFileSync(
  join(dir, "node_modules/playwright/index.js"),
  `const { n, fault } = JSON.parse(process.env.CITY);
  let at = { what: "city", id: "" };
  globalThis.requestAnimationFrame = (f) => setImmediate(f);
  globalThis.document = { querySelector: () => ({ clientWidth: 1280, clientHeight: 800 }) };
  // the panel's lists: the first hundred at once, all others in a part of their own
  const rows = (from, to) => [...Array(Math.max(0, to - from)).keys()].map((i) => ({ text: "x", go: { to: "place", id: "home-" + (from + i) } }));
  const content = { places: () => [{ rows: rows(0, Math.min(n, 100)) }, { rows: [{ go: { to: "part", id: "rest" } }] }],
    part: (_, id) => [{ rows: [...rows(100, n), { go: { to: "part", id } }] }] };
  const fly = (id) => {
    if (id !== "home-7" || !fault) return void (at = { what: "outside", id });
    if (fault === "elsewhere") at = { what: "outside", id: "home-3" };
    if (fault === "nowhere") at = { what: "city", id: "" };
    if (fault === "open") at = { what: "inside", id };
    if (fault === "hidden") at = { what: "outside", id, hidden: true };
    if (fault === "aside") at = { what: "outside", id, aside: true };
    if (fault === "little") at = { what: "outside", id, little: true };
    if (fault === "small") at = { what: "outside", id, small: true };
  };
  // the free part of the picture is 862 wide: its middle is at 431, 409
  const named = (x, y) => (at.hidden || (at.aside && x > 300) || (at.little && x + y > 200) || (at.small && Math.hypot(x - 431, y - 409) > 30) ? null : at.id || null);
  const shut = (id) => (id === "home-7" && fault === "shut") || (id === "home-9" && fault === "bare");
  const desk = { floors: [], get view() { return at; }, exterior: () => fly(at.id),
    open: (id) => { at = { what: fault === "bare" && id === "home-9" ? "outside" : "inside", id }; desk.floors = shut(id) ? [] : [{}]; } };
  const scene = { waits: () => false, rooms: (id) => !(fault === "bare" && id === "home-9"), eye: () => [0, 0, 1, 0, 0, 0], middle: () => [431, 409],
    at: (x, y) => (named(x, y) ? { kind: "building", id: named(x, y) } : { kind: "ground" }) };
  globalThis.window = { city: { desk, scene }, plug: { client: { state: async () => ({}) }, content } };
  // (ten seconds are over at once)
  let t = 0;
  globalThis.performance = { now: () => (t += 50) };
  const page = { on() {}, goto: async () => {}, waitForTimeout: async () => {}, screenshot: async () => {}, evaluate: async (f, x) => (typeof f === "string" ? (0, eval)(f) : f(x)),
    waitForFunction: async (f, x) => { if (!f(x)) throw new Error("never"); } };
  module.exports = { chromium: { launch: async () => ({ newPage: async () => page, close: async () => {} }) } };`,
);
const run = (city: { n: number; fault?: string }, ...more: string[]) => {
  const r = spawnSync(process.execPath, [join(__dirname, "../scripts/check-all-seen.mjs"), "labyrinth", "http://none", ...more], {
    cwd: dir,
    env: { ...process.env, CITY: JSON.stringify(city) },
    encoding: "utf8",
  });
  return { ends: r.status, says: r.stdout + r.stderr };
};
describe("from outside", () => {
  it("passes a city whose every building was gone to and is named there", () => {
    const { ends, says } = run({ n: 828 });
    expect(says).toContain("828 seen from outside (0 at one or two points only, 0 not in the middle)");
    expect(ends).toBe(0);
  });
  it.each([
    ["an empty list", { n: 0 }, "ONLY 0"],
    ["a list with one building missing", { n: 827 }, "ONLY 827"],
    ["a flight that leads to another building", { n: 828, fault: "elsewhere" }, "NOT GONE TO"],
    ["one that leads nowhere", { n: 828, fault: "nowhere" }, "NOT GONE TO"],
    ["one that opens instead of being seen from outside", { n: 828, fault: "open" }, "NOT GONE TO"],
    ["a building that is named nowhere", { n: 828, fault: "hidden" }, "HIDDEN"],
  ])("ends with a fault for %s", (_, city, says) => {
    const got = run(city);
    expect(got.says).toContain(says);
    expect(got.ends).toBe(1);
  });
  it("passes a small building in the middle, between the points of the net", () => {
    const { ends, says } = run({ n: 828, fault: "small" });
    expect(says).toContain("828 seen from outside (0 at one or two points only, 0 not in the middle)");
    expect(ends).toBe(0);
  });
  it.each([
    ["aside", 'ASIDE {"id":"home-7"'],
    ["little", 'LITTLE {"id":"home-7"'],
  ])("tells which building is seen %s, and passes", (fault, says) => {
    const got = run({ n: 828, fault });
    expect(got.says).toContain(says);
    expect(got.ends).toBe(0);
  });
});
describe("inside", () => {
  it("passes a city whose every building opens", () => {
    const { ends, says } = run({ n: 828 }, "inside");
    expect(says).toContain("828 opened, 0 have no rooms, 0 didn't open");
    expect(ends).toBe(0);
  });
  it("passes one that the drawing says has no rooms, and counts it apart", () => {
    const { ends, says } = run({ n: 828, fault: "bare" }, "inside");
    expect(says).toContain("827 opened, 1 have no rooms, 0 didn't open");
    expect(ends).toBe(0);
  });
  it.each([
    ["one that lists no floors", { n: 828, fault: "shut" }, `DOESN'T OPEN {"id":"home-7"`],
    ["a list with one building missing", { n: 827 }, "ONLY 827"],
  ])("ends with a fault for %s", (_, city, says) => {
    const got = run(city, "inside");
    expect(got.says).toContain(says);
    expect(got.ends).toBe(1);
  });
});

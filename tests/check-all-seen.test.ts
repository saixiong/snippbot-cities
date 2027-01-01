/**
 * scripts/check-all-seen.mjs says so when it saw nothing: run as it is, with a pretend browser that holds a pretend city. Audit r60:
 * an empty list, or a flight that led to another building, passed.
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
  `const { n, fault, zion } = JSON.parse(process.env.CITY);
  let at = { what: "city", id: "" };
  globalThis.requestAnimationFrame = (f) => setImmediate(f);
  globalThis.document = { querySelector: () => ({ clientWidth: 1280, clientHeight: 800 }) };
  const names = () => [...Array(n).keys()].map((i) => ({ id: "home-" + i, kind: "bole" }));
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
  let opened = "";
  const city = {
    desk: { open: (id) => (opened = id), exterior: () => fly(opened), get view() { return at; } },
    // (Zionnel's list is of homes, some of them in one building with others)
    scene: { waits: () => false, ...(zion ? { canyon: { homes: [...names(), { id: "flat-1" }], buildingId: (id) => (id === "flat-1" ? "home-1" : undefined) } } : { laby: { names } }), eye: () => [0, 0, 1, 0, 0, 0], middle: () => [431, 409],
      at: (x, y) => (named(x, y) ? { kind: "building", id: named(x, y) } : { kind: "ground" }) },
  };
  globalThis.window = { labyRooms: {}, city };
  const page = { on() {}, goto: async () => {}, waitForTimeout: async () => {}, screenshot: async () => {}, evaluate: async (f, x) => (typeof f === "string" ? (0, eval)(f) : f(x)),
    waitForFunction: async (f, x) => { if (!f(x)) throw new Error("never"); } };
  module.exports = { chromium: { launch: async () => ({ newPage: async () => page, close: async () => {} }) } };`,
);
const run = (city: { n: number; fault?: string; zion?: boolean }) => {
  const r = spawnSync(process.execPath, [join(__dirname, "../scripts/check-all-seen.mjs"), city.zion ? "zionnel" : "labyrinth", "http://none"], {
    cwd: dir,
    env: { ...process.env, CITY: JSON.stringify(city) },
    encoding: "utf8",
  });
  return { ends: r.status, says: r.stdout + r.stderr };
};
describe("on the interface of all cities", () => {
  it("passes a city whose every building was gone to and is named there", () => {
    const { ends, says } = run({ n: 826 });
    expect(says).toContain("826 seen from outside (0 at one or two points only, 0 not in the middle)");
    expect(ends).toBe(0);
  });
  it.each([
    ["an empty list", { n: 0 }, "ONLY 0"],
    ["a list with buildings missing", { n: 20 }, "ONLY 20"],
    ["a flight that leads to another building", { n: 826, fault: "elsewhere" }, "NOT GONE TO"],
    ["one that leads nowhere", { n: 826, fault: "nowhere" }, "NOT GONE TO"],
    ["one that opens instead of being seen from outside", { n: 826, fault: "open" }, "NOT GONE TO"],
    ["a building that is named nowhere", { n: 826, fault: "hidden" }, "HIDDEN"],
  ])("ends with a fault for %s", (_, city, says) => {
    const got = run(city);
    expect(got.says).toContain(says);
    expect(got.ends).toBe(1);
  });
  it("asks Zionnel for its buildings, each once, and lets one stand open at once there", () => {
    const all = run({ n: 760, zion: true });
    expect(all.says).toContain("zionnel: 760 buildings asked for; 760 seen from outside");
    expect(all.ends).toBe(0);
    const open = run({ n: 760, zion: true, fault: "open" });
    expect(open.says).toContain("759 seen from outside (0 at one or two points only, 0 not in the middle), 1 opened at once");
    expect(open.ends).toBe(0);
    expect(run({ n: 760, zion: true, fault: "elsewhere" }).ends).toBe(1);
    expect(run({ n: 700, zion: true }).says).toContain("ONLY 700");
  });
  it("passes a small building in the middle, between the points of the net", () => {
    const { ends, says } = run({ n: 826, fault: "small" });
    expect(says).toContain("826 seen from outside (0 at one or two points only, 0 not in the middle)");
    expect(ends).toBe(0);
  });
  it.each([
    ["aside", 'ASIDE {"id":"home-7"'],
    ["little", 'LITTLE {"id":"home-7"'],
  ])("tells which building is seen %s, and passes", (fault, says) => {
    const got = run({ n: 826, fault });
    expect(got.says).toContain(says);
    expect(got.ends).toBe(0);
  });
});

/**
 * The tent towns full of people (stage 3): from eye height in Old Vermeil's main lane, 60 or more in view by day and
 * 40 by night, most of them carrying or doing something; their walks keep to the open ground (never through a tent).
 * (Within three cells, a unit and a half each way, of their own door or work they may pass between the low things
 * of its yard: kettles, nests, a rug.) Shown to fail on
 * planted faults: the townsfolk kept at home, a walk cut straight across the tents.
 */
import { describe, expect, it } from "vitest";
import { ERRANDS, isOut, LANE, lanePoint, where, type Errand } from "../src/zion/life/errands";
import { SKINS } from "../src/zion/plan";
import { freeOnHide, HOME, ROCKY, TALLED, TENTED, TOWN } from "../src/zion/tents";

// The main lane: Old Vermeil's market street, the first of the four lanes of stalls out from the market ring round its
// middle pole (decided 28 Dec: the market is the great market skin's main street; the lanes in from the gates lead to
// it). The eye stands in it just out from the ring, looking out along it.
const vermeil = SKINS.find((k) => k.id === "vermeil")!;
const at = lanePoint(vermeil, 0, LANE.from + 1, 0);
const to = lanePoint(vermeil, 0, LANE.from + 30, 0);
const eye = [at[0], at[1] + 0.85, at[2]];
const dir = Math.atan2(to[0] - at[0], to[2] - at[2]);
const grid = TOWN.vermeil.grid;
/** Nothing of the town (a tent, a tall yard thing, a home, rock, a washing line) between the eye and a point. */
const seen = (p: number[]) => {
  const L = Math.hypot(p[0] - eye[0], p[2] - eye[2]);
  for (let s = 0.6; s < L - 0.4; s += 0.25) {
    const [x, z] = [eye[0] + ((p[0] - eye[0]) * s) / L, eye[2] + ((p[2] - eye[2]) * s) / L];
    const [ci, cj] = grid.ij(x, z);
    const c = cj * grid.n + ci;
    const m = grid.l[c];
    if (m === TENTED || m === TALLED || m === HOME || m === ROCKY || grid.sight[c]) return false;
  }
  return true;
};
/** Who is in view from the lane at eye height: within 45 and 40° of the look, nothing of the town in the way. */
const inView = (list: Errand[], hour: number, t: number) =>
  list.filter((e) => {
    if (!isOut(e, hour)) return false;
    const n = where(e, t, false);
    if (n.hidden) return false;
    const [dx, dy, dz] = [n.at[0] - eye[0], n.at[1] - eye[1], n.at[2] - eye[2]];
    const d = Math.hypot(dx, dz);
    let a = Math.atan2(dx, dz) - dir;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    return d > 1 && d < 45 && Math.abs(a) < 0.7 && Math.abs(dy) < 6 && seen(n.at);
  });
export const LANE_EYE = { eye, to: [to[0], to[1] + 0.8, to[2]] };
const far2 = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[2] - b[2]);
describe("the tent towns' lanes", () => {
  it("has 60 or more in view in Old Vermeil's main lane by day and 40 by night, busy", () => {
    for (const [h, need] of [[11, 60], [15, 60], [21, 40]] as const) {
      for (const t of [600, 2400]) {
        const v = inView(ERRANDS, h, t);
        const busy = v.filter((e) => { const n = where(e, t, false); return n.load || n.step === null; });
        console.log("eye", JSON.stringify(LANE_EYE), "in view at", h, t, v.length, "busy", busy.length, JSON.stringify(Object.entries(v.reduce((m, e) => ((m[e.kind] = (m[e.kind] ?? 0) + 1), m), {} as Record<string, number>))));
        expect(v.length).toBeGreaterThanOrEqual(need);
        expect(busy.length).toBeGreaterThanOrEqual(v.length * 0.75);
      }
    }
    // Planted: the townsfolk stay in their tents.
    expect(inView(ERRANDS.filter((e) => e.kind !== "walker" && e.kind !== "worker"), 21, 600).length).toBeLessThan(40);
  });
  it("walks nobody through a tent", () => {
    const folk = ERRANDS.filter((e) => e.kind === "walker" || e.kind === "worker");
    const through = (list: Errand[]) =>
      list.filter((e) => e.steps.some((s) => s.kind === "walk" && s.skins?.[1] && s.pts.some((p) => far2(p, s.pts[0]) > 3.2 && far2(p, s.pts[s.pts.length - 1]) > 3.2 && !freeOnHide(s.skins![1]!.id, p[0], p[2]))));
    expect(through(folk)).toEqual([]);
    // Planted: their walks cut straight from end to end.
    const straight = folk.filter((e) => e.kind === "walker" && e.steps[0].kind === "walk" && e.steps[0].pts.length > 25).slice(0, 60).map((e) => ({ ...e, steps: e.steps.map((s) => (s.kind === "walk" && s.pts.length > 2 ? { ...s, pts: Array.from({ length: 30 }, (_, i) => { const [a, b] = [s.pts[0], s.pts[s.pts.length - 1]]; const f = i / 29; return [a[0] + (b[0] - a[0]) * f, a[1], a[2] + (b[2] - a[2]) * f] as [number, number, number]; }) } : s)) }));
    expect(through(straight).length).toBeGreaterThan(20);
  });
});

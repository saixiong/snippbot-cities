/**
 * The checks of the Skull's crowd (stage 3), each answering with what is wrong (empty when all is well) and each shown
 * to fail on a planted fault in tests/zion-life-arena.test.ts:
 *
 * - `throughBenches`: nobody walks through a bench: on the stands the feet are on the tread under them (along a row at
 *   its height, in an aisle on its half steps), and no riser stands in the body's way.
 * - `sharedSeats`: no two people sit in one seat.
 * - `noWayIn`: everybody of the crowd comes from their own door, goes in at the stairwell's door, comes up out of the
 *   hatch and walks to their seat; the show's people come up out of the hatch. `blocksWithoutWay`: every block of the
 *   stands has an aisle that leads up into it.
 */
import { far, type P3 } from "../base";
import { ARENA, toLocal } from "../dragon";
import { HOME } from "../homes";
import { sectors, standFloor, STAND, type Sector } from "../stands";
import type { Errand } from "./errands";
import { isOut, MADE, where } from "./errands";
import type { Fault } from "./checks";
import { KNEE_BENT } from "./arena";

/** Is a point (world) in the Skull's arena, low enough to be on the skin or the stands? */
const inArena = (p: P3) => {
  const [x, Y, z] = toLocal(p);
  return Math.abs(x + 16) < 60 && Math.abs(z) < 50 && Y > ARENA.floor - 1.5 && Y < ARENA.floor + 12;
};
/** Every walk of these errands, sampled every `step` along: on the stands, the feet on what is under them. */
export const throughBenches = (errands: readonly Errand[], step = 0.1): Fault[] => {
  const out: Fault[] = [];
  for (const e of errands)
    for (const s of e.steps) {
      if (s.kind !== "walk") continue;
      let bad = "";
      for (let i = 1; i < s.pts.length && !bad; i++) {
        const [a, b] = [s.pts[i - 1], s.pts[i]];
        if (!inArena(a) && !inArena(b)) continue;
        const n = Math.max(1, Math.ceil(far(a, b) / step));
        for (let k = 0; k <= n && !bad; k++) {
          const f = k / n;
          const [x, Y, z] = toLocal([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
          const fl = standFloor(x, z);
          if (!fl) continue;
          // along a row or the walkway: at its height; in an aisle: on a half step or rising to the next
          const ok = fl.aisle && fl.row >= 0 ? Y >= fl.y - 0.07 && Y <= fl.y + STAND.rise / 2 + 0.02 : Math.abs(Y - fl.y) <= (fl.row < 0 ? 0.13 : 0.03);
          if (!ok) bad = `feet at ${Y.toFixed(2)} where the ${fl.row < 0 ? "walkway" : fl.aisle ? "aisle step" : `row ${fl.row}`} is at ${fl.y.toFixed(2)}`;
          // no riser into the body: just before and behind the feet, nothing higher than a knee's lift
          for (const d of [-0.15, 0.15]) {
            const r = Math.hypot(x + 16, z) || 1;
            const q = standFloor(x + ((x + 16) / r) * d, z + (z / r) * d);
            if (!bad && q && q.y > Y + 0.3) bad = `a riser at ${q.y.toFixed(2)} in front of feet at ${Y.toFixed(2)}`;
          }
        }
      }
      if (bad) {
        out.push({ id: e.id, why: bad });
        break;
      }
    }
  return out;
};
/** At each of `ts`, everybody seated in the stands: no two within 0.3 of each other. */
export const sharedSeats = (errands: readonly Errand[], ts = [300, 4000, 9000], hour = 15): Fault[] => {
  const out: Fault[] = [];
  for (const t of ts) {
    const cells = new Map<string, { id: string; at: P3 }[]>();
    for (const e of errands) {
      if (!isOut(e, hour)) continue;
      const n = where(e, t, false);
      if (n.hidden || !n.seated) continue;
      const key = (x: number, z: number) => `${Math.floor(x / 0.5)},${Math.floor(z / 0.5)}`;
      const [cx, cz] = [Math.floor(n.at[0] / 0.5), Math.floor(n.at[2] / 0.5)];
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (const o of cells.get(`${cx + i},${cz + j}`) ?? [])
            if (Math.hypot(o.at[0] - n.at[0], o.at[2] - n.at[2]) < 0.3 && Math.abs(o.at[1] - n.at[1]) < 0.3) out.push({ id: e.id, why: `sits in ${o.id}'s seat at ${t} s` });
      const k = key(n.at[0], n.at[2]);
      (cells.get(k) ?? cells.set(k, []).get(k)!).push({ id: e.id, at: n.at });
    }
  }
  return out;
};
/** The crowd's and the show's ways in: from their own door (the crowd) or the hatch (the show) to where they stay. */
export const noWayIn = (errands: readonly Errand[], hatch: P3): Fault[] => {
  const out: Fault[] = [];
  const doors = MADE.doors;
  for (const e of errands) {
    const st = e.steps;
    const sit = st.findIndex((s) => s.kind === "do" && s.watch !== undefined);
    if (sit >= 0) {
      const first = st[0];
      const h = e.home ? HOME[e.home] : undefined;
      if (first.kind !== "walk" || !h || far(first.pts[0], h.sill) > 2) out.push({ id: e.id, why: "doesn't leave from their own door" });
      else if (st[1].kind !== "in" || !doors.some((d) => far((st[1] as { at: P3 }).at, [d[0], d[1], d[2]]) < 0.6)) out.push({ id: e.id, why: "doesn't go in at a stairwell's door" });
      else if (st[2].kind !== "walk" || far(st[2].pts[0], hatch) > 0.3) out.push({ id: e.id, why: "doesn't come up out of the hatch" });
      else {
        const end = st[2].pts[st[2].pts.length - 1];
        const s = st[sit];
        if (s.kind !== "do" || Math.hypot(end[0] - s.at[0], end[2] - s.at[2]) > 0.7) out.push({ id: e.id, why: "doesn't walk to the seat" });
      }
      continue;
    }
    if (st.some((s) => s.kind === "do" && s.role) && (st[0].kind !== "walk" || far(st[0].pts[0], hatch) > 0.3)) out.push({ id: e.id, why: "a show's person not out of the hatch" });
  }
  return out;
};
/** Each block of seats (sectors between two aisles) has an aisle, not the gate, that climbs as high as its rows. */
export const blocksWithoutWay = (S: readonly Sector[] = sectors()): Fault[] => {
  const out: Fault[] = [];
  const n = S.length;
  S.forEach((s, j) => {
    if (s.aisle || s.rows < 2) return;
    let ok = false;
    for (const d of [-1, 1])
      for (let k = 1; k < n; k++) {
        const o = S[(j + d * k + n) % n];
        if (o.aisle) {
          if (!o.gate && o.rows >= Math.min(s.rows, 2)) ok = true;
          break;
        }
        if (!o.rows) break;
      }
    if (!ok) out.push({ id: `sector ${j}`, why: "no aisle leads into its block" });
  });
  return out;
};
/**
 * Whoever sits sits on the seat (lead's review, 28 Dec: "chest-deep in the bench"): at a moment when they are seated, the
 * seat of the trousers (0.08 m under the hip joint, plus their own cushion's 0.07 m if they sat on one) is at the seat's
 * height as drawn, and the feet are on the ground under them. `seatAt(e, at)` gives the drawn seat's height and the
 * ground's under a seated person, or null when unknown.
 */
export const offTheSeat = (errands: readonly Errand[], seatAt: (e: Errand, at: P3) => { seat: number; ground: number } | null, tol = 0.04): Fault[] => {
  const out: Fault[] = [];
  for (const e of errands) {
    const i = e.steps.findIndex((s) => s.kind === "do" && (s.dine !== undefined || s.watch !== undefined));
    if (i < 0) continue;
    const t = e.steps.slice(0, i).reduce((d, s) => d + s.dur, 0) - e.offset + 1;
    const n = where(e, t, true);
    if (n.hidden || !n.seated) continue;
    // the knees bent: from hip to ankle shorter than a straight leg, near figure; and the far figure seated too
    for (const f of n.pose.feet) {
      const len = Math.hypot(f[0] - n.pose.hip[0], n.pose.hip[2] - (f[2] + 0.07));
      if (len > KNEE_BENT + 0.01) out.push({ id: e.id, why: `sits with a straight leg (hip to ankle ${len.toFixed(2)})` });
    }
    // a grown-up's feet on the ground under them, not hanging (a child's may hang)
    if (!e.who.child && n.pose.feet.some((f) => f[2] > 0.05)) out.push({ id: e.id, why: "feet hang off the ground" });
    // nor squatting on a seat at the height of the feet, the knees up at the chest (A31: hips at 0.13)
    if (!e.who.child && n.pose.hip[2] < 0.35) out.push({ id: e.id, why: `squats, the hip ${n.pose.hip[2].toFixed(2)} over the feet` });
    if (!where(e, t, false).seated) out.push({ id: e.id, why: "drawn standing far off" });
    if (out.length && out[out.length - 1].id === e.id) continue;
    const want = seatAt(e, n.at);
    if (!want) continue;
    const k = e.who.tall * 0.5;
    const cushion = n.load === "cushion" ? 0.07 : 0;
    const bottom = n.at[1] + (n.pose.hip[2] - 0.08 - cushion) * k;
    if (Math.abs(bottom - want.seat) > tol) out.push({ id: e.id, why: `sits ${(bottom - want.seat).toFixed(2)} off the seat` });
    else if (!e.who.child && Math.abs(n.at[1] - want.ground) > 0.06) out.push({ id: e.id, why: `feet ${(n.at[1] - want.ground).toFixed(2)} off the ground` });
  }
  return out;
};
/**
 * Who sits near the eye is drawn whole and sitting (audit A30, 28 Dec: on a fresh page the diners at two metres were far
 * figures; after a jump in time, and at the Burning's hush, whole figures standing on the benches). `whole` is what the
 * picture drew (life's `last.whole`: errand index and the hip's height in the pose).
 */
export const sittersDrawn = (errands: readonly Errand[], whole: readonly { i: number; hip: number }[], eye: P3, t: number, hour: number, within = 3, look?: P3): Fault[] => {
  const out: Fault[] = [];
  const drawn = new Map(whole.map((w) => [w.i, w.hip]));
  errands.forEach((e, i) => {
    if (!isOut(e, hour)) return;
    const n = where(e, t, false);
    if (n.hidden || !n.seated || far(n.at, eye) > within) return;
    // with `look`: only who is in view (within about 45 degrees of where the eye looks; A32)
    if (look) {
      const v = [n.at[0] - eye[0], n.at[1] + 0.5 - eye[1], n.at[2] - eye[2]];
      if ((v[0] * look[0] + v[1] * look[1] + v[2] * look[2]) / Math.hypot(v[0], v[1], v[2]) < 0.7) return;
    }
    const hip = drawn.get(i);
    if (hip === undefined) out.push({ id: e.id, why: `sits ${far(n.at, eye).toFixed(1)} from the eye but is not drawn whole` });
    else if (hip > 0.85) out.push({ id: e.id, why: `drawn standing (hip ${hip.toFixed(2)}) where it sits` });
  });
  return out;
};

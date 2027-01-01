/**
 * The rides of "Scale and feel" as camera paths: a velamoth's route, a stem lift, the creeper from the roots to the
 * crown, a runner pod, a root-canal gondola at night, and a flight after one drop of glim round the whole loop. Each
 * is a function from 0 to 1 to an eye and a point to look at, riding on the very thing that moves, and checked to
 * pass through nothing.
 */
import { curve, far, mix, type V3 } from "../base";
import { JOINTS, RUNS, type Run } from "../glim";
import { cellOf, grownAir, isFree, pull, route } from "./airgrid";
import { flightAt, pointOn, type Beasts } from "./beasts";
import type { Machines } from "./machines";
import { eyeWhy } from "./checks";
import { LAUGH_LENGTH, onLaugh, SLIDE_HOURS, slidDown } from "./sliders";

export interface Ride {
  id: string;
  name: string;
  /** seconds it takes at the pace one would want to watch it */
  seconds: number;
  /** the clock hour it is best seen at, and how many hours of the clock it spans */
  hour: number;
  span: number;
  at(f: number): { eye: V3; look: V3 };
}
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** The line a drop of glim takes: from the highest cup down the dawn arm, through the Still Heart to the dark water,
 * and up the Tree again inside its wood. */
export const dropLine = (runs: readonly Run[] = RUNS): V3[] => {
  const out: V3[] = [];
  let at = "cup-high";
  const seen = new Set<string>();
  for (let guard = 0; guard < 400; guard++) {
    // down: the arm of the dawn first, then on through what comes next; never back to a joint already passed
    const next = runs.filter((r) => r.from === at && !r.water && !seen.has(r.to) && r.kind !== "pool" && r.kind !== "rise");
    const pick = next.find((r) => r.to.startsWith("dawn") || r.to.startsWith("choir") || r.to.startsWith("laddering") || r.to.startsWith("kitchen") || r.to.startsWith("looms")) ?? next.find((r) => r.to === "heart" || r.to === "lip" || r.to === "underglow") ?? next.find((r) => !r.to.startsWith("elder") && !/-tip$|-head$|basin|lift|foot/.test(r.to));
    if (!pick) break;
    out.push(...(out.length ? pick.pts.slice(1) : pick.pts));
    seen.add(at);
    at = pick.to;
    if (at === "underglow") break;
  }
  // drunk again by a root mouth, and up inside the wood, behind the long windows of amber
  const rise = runs.filter((r) => r.kind === "rise");
  let from = "underglow";
  const drink = runs.find((r) => r.from === "underglow" && r.to === "mouth-0") ?? runs.find((r) => r.from === "underglow" && r.to.startsWith("mouth"));
  if (drink) {
    out.push(...drink.pts.slice(1));
    from = drink.to;
  }
  for (let guard = 0; guard < 50; guard++) {
    const r = rise.find((x) => x.from === from);
    if (!r) break;
    out.push(...r.pts.slice(1));
    from = r.to;
    if (from === "cup-high") break;
  }
  if (from !== "cup-high" && JOINTS.get("cup-high")) out.push(JOINTS.get("cup-high")!.p);
  return out;
};

export const rides = (beasts: Beasts, machines: Machines): Ride[] => {
  const out: Ride[] = [];
  // ── a velamoth: in its gondola, looking ahead along the route ──
  const moth = beasts.flights.find((f) => f.kind === "velamoth");
  if (moth) {
    const L = moth.cum[moth.cum.length - 1];
    const legs = moth.stops.length;
    const T = L / moth.speed + legs * moth.dwell;
    out.push({
      id: "velamoth",
      name: "A velamoth's route",
      seconds: 150,
      hour: 9,
      span: T,
      at(f) {
        const a = flightAt(moth, 9 + f * T, 0);
        const p = pointOn(moth.pts, moth.cum, a.d);
        const q = pointOn(moth.pts, moth.cum, a.d + 24);
        return { eye: add(p.p, [0, -2.6, 0]), look: add(q.p, [0, -4, 0]) };
      },
    });
  }
  // ── a stem lift: up from the water to under the hat, turning to look round ──
  const lift = machines.lifts[0];
  if (lift) {
    out.push({
      id: "lift",
      name: `The stem lift of ${lift.cap}`,
      seconds: 40,
      hour: 10,
      span: 0,
      at(f) {
        const y = mix(lift.low, lift.high, f * f * (3 - 2 * f)) + 1.5;
        const a = f * 4.2;
        return { eye: [lift.x, y, lift.z], look: [lift.x + Math.sin(a) * 30, y + 4 - f * 6, lift.z + Math.cos(a) * 30] };
      },
    });
  }
  // ── the creeper up the coil of Anwe, from the roots to the crown ──
  const coil = machines.creepers.find((c) => c.id === "creeper-coil");
  if (coil) {
    const whole = coil.cum[coil.cum.length - 1];
    const eyeAt = (d: number) => {
      const p = pointOn(coil.pts, coil.cum, d);
      const i = Math.min(coil.out.length - 1, Math.round(d / (whole / coil.out.length)));
      const o = coil.out[i];
      return add(p.p, [o[0] * 0.95, 1.7, o[2] * 0.95]);
    };
    // up to the last point where the eye is clear: at its head the coil passes under the crown's limbs
    let L = whole;
    for (let d = whole; d > whole * 0.5; d -= 1) {
      let ok = true;
      for (let e = d; e > d - 40 && ok; e -= 0.5) ok = !eyeWhy(eyeAt(e));
      if (ok) {
        L = d - 4;
        break;
      }
    }
    while (L > 0 && [...Array(Math.ceil(L / 2))].some((_, k) => !!eyeWhy(eyeAt(k * 2)))) L -= 20;
    out.push({
      id: "creeper",
      name: "The creeper from the roots to the crown",
      seconds: 240,
      hour: 16.5,
      span: L / coil.speed,
      at(f) {
        const d = f * L;
        const p = pointOn(coil.pts, coil.cum, d);
        const i = Math.min(coil.out.length - 1, Math.round(d / (whole / coil.out.length)));
        const o = coil.out[i];
        const eye = add(p.p, [o[0] * 0.95, 1.7, o[2] * 0.95]);
        // looking ahead and a little outward, over the city
        const q = pointOn(coil.pts, coil.cum, Math.min(L, d + 18));
        return { eye, look: add(q.p, [o[0] * 6, 1.2, o[2] * 6]) };
      },
    });
  }
  // ── a runner pod, down the longest line ──
  const run = [...machines.runners].sort((a, b) => b.long - a.long)[0];
  if (run) {
    out.push({
      id: "runner",
      name: "A runner pod",
      seconds: 14,
      hour: 15,
      span: 0,
      at(f) {
        // unhooked at the landing, a few steps before the street round the trunk
        const u = Math.pow(f, 1.35) * (1 - 6 / run.long);
        const p: V3 = [mix(run.a[0], run.b[0], u), mix(run.a[1], run.b[1], u) - Math.sin(u * Math.PI) * run.long * 0.012 - 0.1, mix(run.a[2], run.b[2], u)];
        return { eye: p, look: [run.b[0], run.b[1] - 1, run.b[2]] };
      },
    });
  }
  // ── a root-canal gondola at night ──
  const boat = machines.gondolas[0];
  if (boat) {
    out.push({
      id: "gondola",
      name: "A root-canal gondola at night",
      seconds: 60,
      hour: 22.5,
      span: 0.5,
      at(f) {
        const h = 22.5 + f * 0.5;
        const { p } = machines.boatAt(boat, h);
        const q = machines.boatAt(boat, h + 0.03).p;
        return { eye: add(p, [0, 1.6, 0]), look: add(q, [0, 1.2, 0]) };
      },
    });
  }
  // ── the Long Laugh, sitting in its trough from the pumps down to the Still Heart ──
  out.push({
    id: "laugh",
    name: "The Long Laugh",
    seconds: 150,
    hour: 11,
    span: SLIDE_HOURS,
    at(f) {
      const d = Math.min(LAUGH_LENGTH - 0.5, slidDown(f * SLIDE_HOURS));
      const p = onLaugh(d).p;
      const q = onLaugh(d + 14).p;
      return { eye: add(p, [0, 1.0, 0]), look: add(q, [0, 0.7, 0]) };
    },
  });
  // ── one drop of glim round the whole loop ──
  const line = dropLine();
  if (line.length > 4) {
    const g = grownAir(1);
    // the eye keeps beside the drop, out from the Tree's axis, in the nearest free air
    const eyes: V3[] = [];
    for (let i = 0; i < line.length; i += 3) {
      const p = line[i];
      const l = Math.hypot(p[0], p[2]) || 1;
      const outward: V3 = [p[0] / l, 0, p[2] / l];
      let e: V3 | null = null;
      for (let d = 10; d < 90 && !e; d += 2.5)
        for (const up of [3, 8, -2, 14]) {
          const q = add(p, [outward[0] * d, up, outward[2] * d]);
          if (!e && isFree(g, q) && !eyeWhy(q)) e = q;
        }
      if (e) eyes.push(e);
    }
    // from anchor to anchor through the free air, so that no stretch between two eyes cuts through wood
    const anchors = eyes.filter((_, i) => i % 6 === 0);
    const joined: V3[] = [anchors[0]];
    for (let i = 1; i < anchors.length; i++) {
      const way = route(g, joined[joined.length - 1], anchors[i]);
      if (way) joined.push(...pull(g, way).slice(1), anchors[i]);
    }
    const smooth = curve(joined, 4);
    const sampleOk = (pts: V3[]) => pts.every((p, i) => i === 0 || [0.25, 0.5, 0.75, 1].every((t) => !eyeWhy([mix(pts[i - 1][0], p[0], t), mix(pts[i - 1][1], p[1], t), mix(pts[i - 1][2], p[2], t)])));
    const path = sampleOk(smooth) ? smooth : curve(joined, 1.5);
    const cum = new Float32Array(path.length);
    for (let i = 1; i < path.length; i++) cum[i] = cum[i - 1] + far(path[i - 1], path[i]);
    const lc = new Float32Array(line.length);
    for (let i = 1; i < line.length; i++) lc[i] = lc[i - 1] + far(line[i - 1], line[i]);
    out.push({
      id: "drop",
      name: "One drop of glim round the loop",
      seconds: 300,
      hour: 18.6,
      span: 0,
      at(f) {
        const eye = pointOn(path, cum, f * cum[cum.length - 1] * 0.999).p;
        const look = pointOn(line, lc, f * lc[lc.length - 1] * 0.999).p;
        return { eye, look };
      },
    });
  }
  return out;
};
void cellOf;

/**
 * The rides of Labyrinth's page as numbers only: a path of points, evened out, and where the eye is and looks at any
 * moment of it. The points come from the world (`scene.ts` hands them in); nothing here reads the world itself, so the
 * tests can check every ride for smoothness without drawing anything.
 */
export type P = [number, number, number];

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const far = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A Catmull-Rom curve through the points, then points at even steps along it. */
export function evenOut(pts: readonly P[], step = 2): P[] {
  if (pts.length < 2) return pts.map((p) => [...p] as P);
  const fine: P[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    const n = Math.max(2, Math.ceil(far(b, c) / (step / 2)));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      fine.push([0, 1, 2].map(
        (j) => 0.5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3),
      ) as P);
    }
  }
  fine.push([...pts[pts.length - 1]] as P);
  const out: P[] = [fine[0]];
  let left = step;
  for (let i = 1; i < fine.length; i++) {
    let a = fine[i - 1];
    const b = fine[i];
    let d = far(a, b);
    while (d >= left) {
      a = mix(a, b, left / d);
      out.push(a);
      d -= left;
      left = step;
    }
    left -= d;
  }
  // It ends exactly where the path ends, with one shorter step if need be.
  const end = fine[fine.length - 1];
  if (far(out[out.length - 1], end) > 1e-9) out.push(end);
  return out;
}

export interface Ride {
  id: string;
  /** the path the eye travels, at even steps */
  pts: P[];
  /** units a second */
  speed: number;
  /** the hour it is best seen at, if it has one (the night gondola) */
  hour?: number;
  /** how far ahead along the path the eye looks, in points; or a fixed point it keeps looking at */
  ahead: number;
  lookAt?: P;
  /** raised above the path: a seat is under the eye */
  lift: number;
}

export function seconds(r: Ride): number {
  return ((r.pts.length - 1) * 2) / r.speed;
}

/** Where the eye is and what it looks at, `t` seconds into the ride. Ends where the path ends. */
export function rideAt(r: Ride, t: number): { eye: P; at: P; done: boolean } {
  const n = r.pts.length - 1;
  const f = Math.max(0, Math.min(n, (t * r.speed) / 2));
  const i = Math.min(n - 1, Math.floor(f));
  const p = mix(r.pts[i], r.pts[i + 1] ?? r.pts[i], f - i);
  const eye: P = [p[0], p[1] + r.lift, p[2]];
  let at: P;
  if (r.lookAt) at = r.lookAt;
  else {
    const j = Math.min(n, Math.floor(f) + r.ahead);
    const q = r.pts[j];
    at = j === Math.floor(f) || far(q, p) < 1 ? [p[0] + 1, p[1] + r.lift, p[2]] : [q[0], q[1] + r.lift * 0.6, q[2]];
  }
  return { eye, at, done: f >= n };
}

/** The Long Laugh: nine turns round the Tree, from its pumps down to the Still Heart. */
export function laughPath(top: number, bottom: number, radiusAt: (y: number, turn: number) => number, start = 0): P[] {
  const pts: P[] = [];
  const turns = 9;
  const n = turns * 24;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const turn = start - t * turns * Math.PI * 2;
    const y = top + (bottom - top) * t;
    const r = radiusAt(y, turn);
    pts.push([Math.sin(turn) * r, y, Math.cos(turn) * r]);
  }
  return evenOut(pts, 2);
}

/** The largest turn between two steps of a path, in radians: a ride that jerks has a big one. */
export function sharpest(pts: readonly P[]): number {
  let most = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = sub(pts[i], pts[i - 1]);
    const b = sub(pts[i + 1], pts[i]);
    const la = Math.hypot(...a);
    const lb = Math.hypot(...b);
    if (la < 1e-6 || lb < 1e-6) continue;
    const c = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb);
    most = Math.max(most, Math.acos(Math.max(-1, Math.min(1, c))));
  }
  return most;
}

/** The longest step between two points of a path. */
export function longestStep(pts: readonly P[]): number {
  let most = 0;
  for (let i = 1; i < pts.length; i++) most = Math.max(most, far(pts[i - 1], pts[i]));
  return most;
}

/** For lost mode: the place the wick leads to, one not yet seen, the same for the same list. */
export function wickTo(all: readonly string[], seen: ReadonlySet<string>, n: number): string | null {
  const left = all.filter((x) => !seen.has(x));
  if (!left.length) return null;
  return left[Math.abs(Math.floor(Math.sin(n * 12.9898 + left.length * 78.233) * 43758.5453)) % left.length];
}

/** Lost mode may start anywhere. Route around the Tree on the shorter arc when a direct
 * flight crosses its core. The camera applies local clearance on the way past Elders. */
export function wickPath(a: P, b: P): P[] {
  const high = Math.max(a[1], b[1]) + 40;
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const t = Math.min(1, Math.max(0, -(a[0] * dx + a[2] * dz) / (dx * dx + dz * dz || 1)));
  if (Math.hypot(a[0] + t * dx, a[2] + t * dz) >= 70 || Math.min(a[1], b[1]) >= 300)
    return evenOut([a, [(a[0] + b[0]) / 2, high, (a[2] + b[2]) / 2], b]);
  const start = Math.atan2(a[0], a[2]);
  const delta = Math.atan2(b[0], b[2]) - start;
  const angle = Math.atan2(Math.sin(delta), Math.cos(delta));
  const pts: P[] = [a];
  const steps = Math.max(4, Math.ceil(Math.abs(angle) * 5));
  for (let i = 1; i < steps; i++) {
    const u = i / steps;
    const yaw = start + angle * u;
    const radius = Math.max(72, (1 - u) * Math.hypot(a[0], a[2]) + u * Math.hypot(b[0], b[2]));
    const y = a[1] + (b[1] - a[1]) * u;
    pts.push([radius * Math.sin(yaw), y + (high - y) * Math.sin(Math.PI * u), radius * Math.cos(yaw)]);
  }
  return evenOut([...pts, b]);
}

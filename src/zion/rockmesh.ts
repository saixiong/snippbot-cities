/**
 * Rock as triangles: strips round a body (drawBody, drawMass) into plain arrays. Free of three.js and the baked surfaces,
 * so that a worker can make them (rockwork.ts); mesh.ts turns the arrays into a geometry.
 */
import { clamp, cos, dice, mix, sin, smooth, TAU, type P3 } from "./base";
import { bandY, breaks, crownAt, dip, edge, kerbAt, place, rock, wallAt, type Body } from "./stone";

/** The arrays of one parcel of rock, ready for a geometry (and for sending from a worker without a copy). */
export interface RockArrays {
  pos: Float32Array;
  nor: Int8Array;
  loc: Int16Array;
  idx: Uint32Array;
}
/** Corners with a place in the rock's own terms (for its bands) and how much light a nook gets. */
export class Strips {
  pos: number[] = [];
  nor: number[] = [];
  loc: number[] = [];
  idx: number[] = [];
  /** `tint` is 0 for the beds as they are, or 1 + 16 × a tone of `TONES` + how much of the beds shows (0 to 15). */
  corner(p: P3, n: P3, loc: P3, light: number, tint = 0) {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0] * 127, n[1] * 127, n[2] * 127, 0);
    this.loc.push(loc[0] * 50, loc[1] * 50, loc[2] * 50, Math.round(clamp(light) * 63) + tint * 64);
    return this.pos.length / 3 - 1;
  }
  arrays(): RockArrays {
    return {
      pos: new Float32Array(this.pos),
      nor: new Int8Array(this.nor),
      loc: new Int16Array(this.loc.map((v) => clamp(v, -32767, 32767))),
      idx: new Uint32Array(this.idx),
    };
  }
}
interface Row {
  /** height over the street's floor, or a plain height where there is no street */
  w: number;
  r: "kerb" | "wall" | "rock";
  light: number;
}
/** One body of rock, from `low` up to its crown. `fine` is 1 on a desktop, less on a phone. */
export function drawBody(s: Strips, b: Body, low: number, fine = 1) {
  const sides = Math.round(clamp((9 + b.r * 0.95) * fine, 9, 64));
  const st = b.street;
  const step = (2.1 + b.r * 0.035) / fine;
  const unitRows: Row[] = [];
  if (st) {
    unitRows.push({ w: 0, r: "kerb", light: 0.8 }, { w: 0, r: "wall", light: 0.55 });
    unitRows.push({ w: st.high * 0.55, r: "wall", light: 0.7 }, { w: st.high, r: "wall", light: 0.42 });
    const n = Math.max(2, Math.round((st.pitch - st.high - 1) / step));
    for (let i = 0; i <= n; i++) unitRows.push({ w: mix(st.high, st.pitch - 0.9, i / n), r: "rock", light: i ? 1 : 0.6 });
    unitRows.push({ w: st.pitch - 0.8, r: "kerb", light: 0.9 });
  }
  const start = Math.max(b.lo, low);
  const rows: { v: number; r: Row["r"]; light: number }[] = [];
  if (st) {
    const turns = Math.ceil((b.top - start) / st.pitch) + 1;
    for (let k = turns; k >= 0; k--) for (const u of unitRows) rows.push({ v: b.top - k * st.pitch + u.w, r: u.r, light: u.light });
  } else {
    const n = Math.max(4, Math.round((b.top - start) / step));
    for (let i = 0; i <= n; i++) rows.push({ v: mix(start, b.top, i / n), r: "rock", light: 1 });
  }
  const off = [dice(b.seed) * 300, dip(b.x, b.z), dice(b.seed + 1) * 300];
  const angle = (j: number) => ((j / sides) * TAU + TAU) % TAU;
  const point = (j: number, row: (typeof rows)[0]): P3 => {
    const a = angle(j);
    // Round the seam the street is one turn higher: the rows wind with it.
    const t = st ? (st.way > 0 ? j / sides : 1 - j / sides) : 0;
    const y0 = st ? row.v + st.pitch * t : row.v;
    const y = clamp(y0, start, b.top);
    const q = st && j === (st.way > 0 ? sides : 0) ? a - st.way * 1e-7 : a;
    const cut = y !== y0;
    const r = cut ? edge(b, q, y0 > y ? b.top - 1e-4 : y) : row.r === "rock" ? rock(b, a, y) : row.r === "wall" ? wallAt(b, a, y0 - 0) : kerbAt(b, a, y);
    return [sin(a) * r, y, cos(a) * r];
  };
  const nrm = (a: P3, c: P3, d: P3): P3 => {
    const [ux, uy, uz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const [vx, vy, vz] = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  };
  const turn = (n: P3, p: P3): P3 => {
    // A direction is turned the way its point is: by the difference of two places.
    if (!b.tilt && !b.bend) return n;
    const q = place(b, p);
    const o = place(b, [p[0] + n[0] * 0.5, p[1] + n[1] * 0.5, p[2] + n[2] * 0.5]);
    const l = Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) || 1;
    return [(o[0] - q[0]) / l, (o[1] - q[1]) / l, (o[2] - q[2]) / l];
  };
  let below: P3[] | null = null;
  for (let i = 0; i < rows.length; i++) {
    const line = Array.from({ length: sides + 1 }, (_, j) => point(j, rows[i]));
    if (below) {
      const flat: P3[] = [];
      let any = false;
      for (let j = 0; j < sides; j++) {
        const [p, q, r, t] = [below[j], below[j + 1], line[j + 1], line[j]];
        const [n1, n2] = [nrm(p, q, r), nrm(p, r, t)];
        const n: P3 = [n1[0] + n2[0], n1[1] + n2[1], n1[2] + n2[2]];
        if (Math.hypot(...n) > 1e-3) any = true;
        flat.push(n);
      }
      if (any) {
        const from = s.pos.length / 3;
        for (let j = 0; j <= sides; j++) {
          const [f, g] = [flat[(j + sides - 1) % sides], flat[j % sides]];
          const n: P3 = [f[0] + g[0], f[1] + g[1], f[2] + g[2]];
          const l = Math.hypot(...n) || 1;
          n[0] /= l;
          n[1] /= l;
          n[2] /= l;
          for (const [p, light] of [[below[j], rows[i - 1].light], [line[j], rows[i].light]] as const)
            s.corner(place(b, p), turn(n, p), [p[0] + off[0], p[1] + off[1], p[2] + off[2]], light);
        }
        for (let j = 0; j < sides; j++) {
          if (Math.hypot(...flat[j]) < 1e-4) continue;
          const o = from + j * 2;
          s.idx.push(o, o + 2, o + 3, o, o + 3, o + 1);
        }
      }
    }
    below = line;
  }
  // The crown: flat enough to live on, with a few swells.
  if (!below) return;
  const rings = b.r > 8 ? 3 : 1;
  const up = turn([0, 1, 0], [0, b.top, 0]);
  const first = s.pos.length / 3;
  for (let k = 0; k <= rings; k++)
    for (let j = 0; j <= sides; j++) {
      const p = below[j];
      const f = 1 - k / (rings + 1);
      const q: P3 = [p[0] * f, b.top + (k ? 0.12 * sin(j * 1.7 + k * 2 + b.seed) : 0), p[2] * f];
      s.corner(place(b, q), up, [q[0] + off[0], q[1] + off[1], q[2] + off[2]], 1);
    }
  const mid = s.corner(place(b, [0, b.top, 0]), up, [off[0], b.top + off[1], off[2]], 1);
  for (let k = 0; k < rings; k++)
    for (let j = 0; j < sides; j++) {
      const o = first + k * (sides + 1) + j;
      const n = o + sides + 1;
      s.idx.push(o, o + 1, n + 1, o, n + 1, n);
    }
  for (let j = 0; j < sides; j++) {
    const o = first + rings * (sides + 1) + j;
    s.idx.push(o, o + 1, mid);
  }
  // What stands on a foot can be seen from below.
  if (b.lo >= low) {
    const n = turn([0, -1, 0], [0, b.lo, 0]);
    const c = s.corner(place(b, [0, b.lo, 0]), n, [off[0], b.lo + off[1], off[2]], 0.4);
    let last = -1;
    for (let j = 0; j <= sides; j++) {
      const a = angle(j);
      const r = rock(b, a, b.lo);
      const p: P3 = [sin(a) * r, b.lo, cos(a) * r];
      const k = s.corner(place(b, p), n, [p[0] + off[0], p[1] + off[1], p[2] + off[2]], 0.4);
      if (last >= 0) s.idx.push(c, k, last);
      last = k;
    }
  }
}


/**
 * One mass of a stack, from `low` (or its sole) to its crown, which may dome, slope and break at the rim. Each column
 * goes up to its own rim, so a sloping crown is a sloping wall top, not a flat lid on a tilted drum.
 */
export function drawMass(s: Strips, b: Body, low: number, fine = 1) {
  const sides = Math.round(clamp((12 + b.r * 1.15) * fine, 10, 76));
  const step = (1.7 + b.r * 0.028) / fine;
  const start = Math.max(b.lo, low);
  const A = (j: number) => (j / sides) * TAU;
  const rim = Array.from({ length: sides }, (_, j) => crownAt(b, A(j), 1));
  const most = Math.max(...rim);
  const rows: { p: P3[]; light: number }[] = [];
  const ring = (f: (a: number, j: number) => [number, number], light: number) =>
    rows.push({
      light,
      p: Array.from({ length: sides }, (_, j) => {
        const [r, y] = f(A(j), j);
        return [sin(A(j)) * r, y, cos(A(j)) * r] as P3;
      }),
    });
  const sole = b.lo >= low;
  if (sole) {
    const n = clamp(Math.round(b.r / 3.5), 1, 5);
    for (let k = 0; k < n; k++) {
      const f = k / n;
      ring((a) => [rock(b, a, b.lo) * f, b.lo - (b.sole ?? 0) * b.r * (1 - f * f)], 0.4);
    }
  }
  // Rows at even steps, and at every height where the outline breaks (shelves, notches, faces), so corners stay sharp.
  const n = Math.max(3, Math.round((most - start) / step));
  const ys = Array.from({ length: n + 1 }, (_, i) => mix(start, most, i / n));
  for (const y of breaks(b)) if (y > start + 0.05 && y < most - 0.05) ys.push(y);
  ys.sort((p, q) => p - q);
  const rowsY = ys.filter((y, i) => i === 0 || y - ys[i - 1] > 0.04);
  for (const Y of rowsY) ring((a, j) => {
    const y = Math.min(Y, rim[j]);
    return [rock(b, a, y), y];
  }, 1);
  ring((a, j) => [rock(b, a, rim[j]), rim[j]], 1);
  const cap = clamp(Math.round(b.r / 2.6), 2, 8);
  const edge = rows[rows.length - 1].p.map((p) => Math.hypot(p[0], p[2]));
  for (let k = 1; k <= cap; k++) {
    const f = 1 - k / cap;
    // The first ring in is a little lower: a rim worn round, not a sawn edge.
    ring((a, j) => [edge[j] * (k === 1 ? 0.97 : f), crownAt(b, a, f) - (k === 1 ? 0.25 + b.rough * 0.3 : 0)], 1);
  }
  // Into the canyon, then normals from the faces round each corner.
  const world = rows.map((r) => r.p.map((p) => place(b, p)));
  const nor = world.map((r) => r.map(() => [0, 0, 0] as P3));
  for (let i = 0; i < world.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      const [p, q, r, t] = [world[i][j], world[i][k], world[i + 1][k], world[i + 1][j]];
      const u: P3 = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      const v: P3 = [t[0] - q[0], t[1] - q[1], t[2] - q[2]];
      const c: P3 = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]];
      for (const [a, bb] of [[i, j], [i, k], [i + 1, k], [i + 1, j]]) {
        const o = nor[a][bb];
        o[0] -= c[0];
        o[1] -= c[1];
        o[2] -= c[2];
      }
    }
  const off = [dice(b.seed) * 300, 0, dice(b.seed + 1) * 300];
  const tint = b.bands?.tone !== undefined ? 1 + b.bands.tone * 16 + Math.round(clamp(b.bands.show ?? 1) * 15) : 0;
  const first = s.pos.length / 3;
  for (let i = 0; i < world.length; i++)
    for (let j = 0; j < sides; j++) {
      const n = nor[i][j];
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      const m: P3 = [n[0] / l, n[1] / l, n[2] / l];
      const p = rows[i].p[j];
      // Under an overhang and in the crease over the mass below, less of the sky gets in.
      const foot = sole ? 1 - 0.35 * smooth(3, 0, p[1] - b.lo) : 1;
      const light = rows[i].light * (1 - 0.45 * Math.max(0, -m[1])) * foot;
      s.corner(world[i][j], m, [p[0] + off[0], bandY(b, p[1]), p[2] + off[2]], light, tint);
    }
  for (let i = 0; i < world.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      const [a, c, d, e] = [first + i * sides + j, first + i * sides + k, first + (i + 1) * sides + k, first + (i + 1) * sides + j];
      s.idx.push(a, c, d, a, d, e);
    }
}

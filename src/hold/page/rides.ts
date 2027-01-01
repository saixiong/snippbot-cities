/**
 * The rides on the page of all cities: along the streets, the track and the road that the city really has, so that no
 * ride goes through a wall. (Northhold's own page keeps its short ones, `ridePath` in `world.ts`.)
 */
import * as THREE from "three";
import type { P3 } from "../base";
import { deckAt } from "../flyers";
import { INCLINES, onTrack, ROADS } from "../plan";
import { nearest, NODES, route } from "../ways";
import { MIDDLE, type Box, type Ride, type Shot } from "./world";

export interface Trip {
  secs: number;
  /** where one is, 0 at the start and 1 at the end */
  at(t: number): Shot;
}
/** A point of the way: where the eye is, and what it looks at (else the way before it). */
interface Leg {
  p: P3;
  to?: P3;
}
const STRIDE = 1.5;
/** The street point before a building's door. */
const before = (b: Box) => {
  const out = b.d / 2 + 2;
  return nearest(b.x + Math.sin(b.face) * out, b.z + Math.cos(b.face) * out, b.tier, 16);
};
/** On foot from one place to the next, the eye so high over the street. */
const onFoot = (from: number | undefined, to: number | undefined, high: number): Leg[] =>
  from === undefined || to === undefined ? [] : (route(from, to)?.ids ?? []).map((i) => ({ p: [NODES[i].p[0], NODES[i].p[1] + high, NODES[i].p[2]] }));

const walk = (by: (id: string) => Box | undefined): Leg[] => {
  const tour = ["market", "exchange", "barracks", "levers", "baths", "arena"].map(by).filter(Boolean) as Box[];
  const legs = tour.flatMap((b, i) => (i ? onFoot(before(tour[i - 1])?.id, before(b)?.id, 1.8) : []));
  return legs;
};
const caravan = (by: (id: string) => Box | undefined): Leg[] => {
  const road = ROADS.find((r) => r.gate === "maingate")?.pts ?? [];
  const [market, yard] = [by("market"), by("yard")];
  const last = road[0];
  const gate = last && nearest(last[0], last[2] - 6, 0, 16)?.id;
  const [m, y] = [market && before(market)?.id, yard && before(yard)?.id];
  return [...[...road].reverse().map((p): Leg => ({ p: [p[0], p[1] + 3.4, p[2]] })), ...onFoot(gate, m, 3.4), ...onFoot(m, y, 3.4)];
};
/** Up by its three inclines, a little over the cars, and over the street from the head of one to the foot of the next. */
const trolley = (by: (id: string) => Box | undefined): Leg[] => {
  const lines = INCLINES.filter((i) => i.line === "people");
  const keep = by("castle");
  const out: Leg[] = [];
  lines.forEach((q, n) => {
    if (n) {
      const [from, to] = [lines[n - 1].b, q.a].map((p) => nearest(p[0], p[2], q.tier, 14)?.id);
      out.push(...onFoot(from, to, 3.6));
    }
    // Out of the lower station already; at each top over the wheel and the wall it stands behind.
    for (let i = n ? 0 : 2; i <= 12; i++) out.push({ p: onTrack(q, i / 12, 0, 3.6 + 4 * Math.max(0, i / 3 - 3)) });
  });
  // Up there one looks at the castle.
  if (keep) for (const l of out.slice(-3)) l.to = [keep.x, keep.y + 22, keep.z];
  return out;
};
const boat = (): Leg[] => {
  const { p, out } = deckAt(0);
  const round = (turn: number, r: number, y: number): Leg => ({ p: [MIDDLE[0] + Math.sin(turn) * r, y, MIDDLE[2] + Math.cos(turn) * r], to: MIDDLE });
  const off = (far: number, up: number): P3 => [p[0] + Math.sin(out) * far, p[1] + up, p[2] + Math.cos(out) * far];
  const deck: P3 = [p[0], p[1] + 1, p[2]];
  return [
    ...Array.from({ length: 13 }, (_, i) => round(-1.15 + i * 0.19, 235 - i * 5, 150 - i * 4)),
    { p: off(70, 34), to: deck },
    { p: off(30, 20), to: deck },
    { p: off(12, 8), to: deck },
  ];
};

/** A line through the points, in steps of the same length, with its corners worn round. */
function smooth(pts: THREE.Vector3[], round: number): THREE.Vector3[] {
  const even: THREE.Vector3[] = [];
  let left = 0;
  for (let i = 1; i < pts.length; i++) {
    const long = pts[i].distanceTo(pts[i - 1]);
    for (; left < long; left += STRIDE) even.push(pts[i - 1].clone().lerp(pts[i], left / long));
    left -= long;
  }
  even.push(pts[pts.length - 1].clone());
  const n = Math.round(round / STRIDE);
  return even.map((_, i) => {
    // (as many before as behind, so both ends stay where they are)
    const k = Math.min(n, i, even.length - 1 - i);
    const sum = new THREE.Vector3();
    for (let j = i - k; j <= i + k; j++) sum.add(even[j]);
    return sum.divideScalar(2 * k + 1);
  });
}
const PACES: Record<Ride, number> = { walk: 9, caravan: 9, trolley: 8, boat: 26 };

export function trip(kind: Ride, all: readonly Box[]): Trip | null {
  const by = (id: string) => all.find((b) => b.id === id);
  const legs = kind === "walk" ? walk(by) : kind === "caravan" ? caravan(by) : kind === "trolley" ? trolley(by) : boat();
  if (legs.length < 3) return null;
  const line = smooth(legs.map((l) => new THREE.Vector3(...l.p)), kind === "boat" ? 30 : 3);
  const ahead = Math.round((kind === "trolley" ? 16 : 12) / STRIDE);
  // What one looks at: the way some steps on, and past its end in the same direction.
  const end = line[line.length - 1];
  const way = end.clone().sub(line[Math.max(0, line.length - 6)]).normalize();
  const looks = line.map((p, i) => {
    const leg = legs.reduce((a, b) => (p.distanceTo(new THREE.Vector3(...b.p)) < p.distanceTo(new THREE.Vector3(...a.p)) ? b : a));
    if (leg.to) return new THREE.Vector3(...leg.to);
    const on = i + ahead - (line.length - 1);
    return on <= 0 ? line[i + ahead].clone() : end.clone().addScaledVector(way, on * STRIDE);
  });
  const n = Math.round((kind === "boat" ? 45 : 7) / STRIDE);
  const soft = looks.map((_, i) => {
    const [a, b] = [Math.max(0, i - n), Math.min(looks.length - 1, i + n)];
    const sum = new THREE.Vector3();
    for (let j = a; j <= b; j++) sum.add(looks[j]);
    return sum.divideScalar(b - a + 1);
  });
  const read = (list: THREE.Vector3[], t: number): P3 => {
    const x = Math.max(0, Math.min(1, t)) * (list.length - 1);
    const i = Math.min(list.length - 2, Math.floor(x));
    const p = list[i].clone().lerp(list[i + 1], x - i);
    return [p.x, p.y, p.z];
  };
  return { secs: ((line.length - 1) * STRIDE) / PACES[kind], at: (t) => ({ eye: read(line, t), to: read(soft, t) }) };
}

/**
 * The Guest as it is drawn: the upturned skull in its spire, the spine with blade-spined vertebrae down into the fog,
 * the keeled ribs over the covered bridge, the claw on its tower, the wing bone and the lower jaw as bridges on their
 * bearings, the hollow bones with their windows, and the small bones stuck in the rock.
 */
import * as THREE from "three";
import { add, cos, cross, curve, dice, dot, far, lerp3, mix, sin, sub, unit, type P3 } from "./base";
import { type Shine } from "./cloth";
import { CLAW, CLAW_TOWER, NECK, RIBS, RIGHT, VERTEBRAE } from "./guest";

const CLAW_AT = CLAW_TOWER.at;
import { Kit, type V3 } from "./kit";
import { namedSolid, solid } from "./mesh";
import { ROCKS } from "./plan";
import { COATS, person, skullKit, skullMesh, skullWay } from "./skull";
import { BONE, flip, FREE, head, HORN_WINDOWS, toWorld } from "./dragon";
import { JAW_DECK, JAW_HALVES, LIVED, spursOf, STUCK, WING_BONE, type Span } from "./strewn";
import { HOME } from "./homes";

const melt = (a: number, b: number, k: number) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const cutOut = (a: number, b: number, k: number) => -melt(-a, b, k);
/**
 * A dragon's vertebra in its own terms: x along the back, y up out of it, z to the side. A spool, a tall blade swept
 * back on top, wings to the sides, and the hole the cord went through.
 */
const vertebra = (n: number) => (x: number, y: number, z0: number) => {
  const z = Math.abs(z0);
  let d = Math.max(Math.hypot(y + 1, z) - (6.4 - 0.9 * cos((Math.min(Math.abs(x), 5) / 5) * Math.PI * 0.5)), Math.abs(x) - 5.2);
  // The blade: thin, tall, leaning back, narrowing to its top.
  const h = 22 + (n % 3) * 3;
  const sx = x + y * 0.3;
  const t = Math.max(0, Math.min(1, (y - 4) / h));
  const blade = Math.max(Math.abs(z) - mix(1.7, 0.9, t), Math.abs(sx) - mix(5, 2.2, t), y - 4 - h, 3 - y);
  d = melt(d, blade, 2.5);
  // Wings to the sides, a little down at their ends.
  const wing = Math.max(Math.abs(y - 1 + 0.12 * z) - mix(1.6, 0.8, z / 17), Math.abs(x) - mix(3.6, 2, z / 17), z - 16 - (n % 2) * 2);
  d = melt(d, wing, 2);
  // The arch over the cord.
  d = melt(d, Math.max(Math.hypot(y - 6.5, z) - 4.6, Math.abs(x) - 3.4), 1.5);
  return cutOut(d, Math.max(Math.hypot(y - 6.5, z) - 2.4, Math.abs(x) - 20), 1);
};
/** The four kinds of vertebra's surfaces, from the bake or worked out. */
export const vertebraSolids = (small: boolean) =>
  [0, 1, 2, 3].map((n) => namedSolid(`vertebra-${n}${small ? "-small" : ""}`, () => solid(vertebra(n), [-14, -9, -21], [10, 34, 21], small ? 1.5 : 0.95, false, 1, false)));
const moved = (g: THREE.BufferGeometry, to: (p: P3) => P3) => {
  const [pos, nor] = [g.getAttribute("position"), g.getAttribute("normal")];
  const o = to([0, 0, 0]);
  const col = new Float32Array(pos.count * 3);
  // Ivory, as the ribs are: a plain white base read cool and grey under the violet sky.
  for (let i = 0; i < pos.count; i++) col.set([0.95, 0.86, 0.68], i * 3);
  for (let i = 0; i < pos.count; i++) {
    const n = unit(sub(to([nor.getX(i), nor.getY(i), nor.getZ(i)]), o));
    pos.setXYZ(i, ...to([pos.getX(i), pos.getY(i), pos.getZ(i)]));
    nor.setXYZ(i, ...n);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
};
const IVORY = "#f2e6cc";
const ROPE = "#c9a56a";
const IRON = "#3a3430";
const WOOD = "#7a4f2e";

/** A great bone laid as a bridge: rope collars and iron staples at its seats, a trodden path of planks, rails. */
function spanBone(k: Kit, w: Kit, s: Span, teeth = false) {
  const n = 16;
  const d = unit(sub(s.b, s.a));
  const side = unit(cross(d, [0, 1, 0]));
  const pts = Array.from({ length: n + 1 }, (_, i) => add(lerp3(s.a, s.b, i / n), [0, 1, 0], 1.6 * sin((Math.PI * i) / n)));
  if (!teeth) {
    // its ends swell sideways in the flattened knobs below; the shaft stays under the boards (audit A3)
    k.tube("plain", pts, pts.map(() => s.r), IVORY, 14);
  } else {
    // The lower jaw: two halves from the hinges, joined at the chin, teeth along the top.
    for (const sd of [1, -1]) {
      const half = pts.map((p, i) => add(p, side, sd * 17 * (1 - i / n) ** 1.3));
      k.tube("plain", half, half.map((_, i) => s.r * (1.25 - 0.4 * (i / n))), IVORY, 10);
      for (let i = 2; i < n; i += 1) {
        const p = add(half[i], side, -sd * 0.6);
        k.tube("plain", [add(p, [0, 1, 0], s.r * 0.8), add(add(p, [0, 1, 0], s.r * 0.8 + 3.4 + dice(i + sd) * 2.2), unit(sub(s.a, s.b)), 0.8)], [1.1, 0.12], "#fff2dc", 6);
      }
    }
  }
  // The path: planks on top, rails on posts.
  // A boardwalk lying on the bone's back: boards across, close together, a post and a rail on each side, people.
  const L = far(s.a, s.b);
  const along = (t: number): P3 => add(add(lerp3(s.a, s.b, t), [0, 1, 0], 1.6 * sin(Math.PI * t)), [0, 1, 0], s.r * 0.97);
  const boards = Math.floor(L / 1.05);
  const feet: P3[] = [];
  for (let i = 2; i < boards - 2; i++) {
    const [a, b] = [along(i / boards), along((i + 0.85) / boards)];
    const m = lerp3(a, b, 0.5);
    plank(w, add(m, side, -2), add(m, side, 2), 0.95 * (L / boards), i % 5 ? WOOD : "#8a5d38");
    if (i % 3 === 0 || i === boards - 3) feet.push(m);
  }
  // Posts, and both rails running from post to post through each post: the hand rail on the tops, a rope rail lashed
  // at knee height. (Before, 27 Dec: the lower rail was a thin three-sided tube on its own points, which near to looked
  // like loose bits of rod missing the posts.)
  for (const sd of [1, -1]) {
    const foot = feet.map((m) => add(m, side, sd * 1.9));
    for (const f of foot) w.beam("plain", f, add(f, [0, 1, 0], 1.5), 0.11, WOOD, 6);
    w.tube("plain", foot.map((f) => add(f, [0, 1, 0], 1.45)), 0.1, WOOD, 6);
    w.tube("plain", foot.map((f) => add(f, [0, 1, 0], 0.72)), 0.06, ROPE, 6);
    // a lashing where the rope rail meets each post
    for (const f of foot) w.ball("plain", ...add(f, [0, 1, 0], 0.72), 0.14, ROPE, 6);
  }
  for (let j = 0; j < 16; j++) person(w, add(add(along(0.12 + j * 0.048 + dice(j + L) * 0.03), side, (dice(j * 3 + L) - 0.5) * 2.4), [0, 0.3, 0]), COATS[(j * 3 + Math.round(L)) % COATS.length]);
  // At both seats: rope collars, iron staples into the rock, and wedges.
  for (const [e, o] of [[s.a, s.b], [s.b, s.a]] as const) {
    const dd = unit(sub(o, e));
    for (const f of [2.5, 4.2]) {
      const c = add(e, dd, f);
      const ring = Array.from({ length: 9 }, (_, j) => {
        const q = (j / 8) * Math.PI * 2;
        return add(add(c, side, cos(q) * s.r * 1.15), [0, 1, 0], sin(q) * s.r * 1.15);
      });
      w.tube("plain", ring, 0.3, ROPE, 4);
    }
    for (const sd of [1, -1]) {
      w.beam("plain", add(add(e, side, sd * s.r * 0.9), [0, 1, 0], s.r * 0.6), add(add(e, side, sd * (s.r + 2.2)), [0, -1, 0], s.r * 0.9), 0.3, IRON, 4);
      w.box("plain", ...(add(add(e, side, sd * (s.r + 0.9)), [0, -1, 0], s.r * 0.95) as [number, number, number]), 1.4, 1.1, 2.2, "#6b4a2e");
    }
  }
}
/**
 * A hollow bone open at both ends: an outer wall and an inner one, and at each end a rim of bone as thick as the wall,
 * jagged where it broke or was sawn off long ago.
 */
function hollowTube(k: Kit, pts0: P3[], radii0: number[], wall: number, sides0: number, seed: number, holes: readonly Hole[] = []) {
  // With windows, a fine grid, so that the cells inside each window can be left out and the hole is the window's shape
  // to within the frame's width.
  const pts: P3[] = [];
  const radii: number[] = [];
  pts0.forEach((p, i) => {
    if (i === pts0.length - 1) return void (pts.push(p), radii.push(radii0[i]));
    const m = holes.length ? Math.max(1, Math.ceil(far(p, pts0[i + 1]) / 0.55)) : 1;
    for (let s = 0; s < m; s++) pts.push(lerp3(p, pts0[i + 1], s / m)), radii.push(radii0[i] + (radii0[i + 1] - radii0[i]) * (s / m));
  });
  const sides = holes.length ? Math.max(sides0, 52) : sides0;
  const n = pts.length;
  const frames = pts.map((p, i) => {
    const t = unit(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]));
    const ref: P3 = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const s = unit(cross(t, ref));
    return { p, t, s, u: unit(cross(s, t)) };
  });
  const ring = (i: number, r: number, jag = 0): V3[] =>
    Array.from({ length: sides + 1 }, (_, j) => {
      const q = (j / sides) * Math.PI * 2;
      const f = frames[i];
      const rr = r * (1 + (jag ? 0.08 * sin(q * 5 + seed) : 0));
      const along = jag * (0.5 * sin(q * 3 + seed) + 0.3 * sin(q * 7 + seed * 2));
      return add(add(add(f.p, f.s, cos(q) * rr), f.u, sin(q) * rr), f.t, along);
    });
  const outer = pts.map((_, i) => ring(i, radii[i], i === 0 ? -1 : i === n - 1 ? 1 : 0));
  const inner = pts.map((_, i) => ring(i, radii[i] - wall, i === 0 ? -1 : i === n - 1 ? 1 : 0));
  // Is this cell of the wall inside a window? Seen along the window's own out, within its rectangle.
  const cut = (i: number, j: number) => {
    if (!holes.length) return false;
    const c = lerp3(lerp3(outer[i][j], outer[i][j + 1], 0.5), lerp3(outer[i + 1][j], outer[i + 1][j + 1], 0.5), 0.5);
    return holes.some((h) => {
      const d = sub(c, h.at);
      if (Math.abs(dot(d, h.out)) > 1.5) return false;
      return Math.abs(dot(d, h.right)) < h.w / 2 && Math.abs(dot(d, h.up)) < h.h / 2;
    });
  };
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < sides; j++) {
      if (cut(i, j)) continue;
      k.quad("plain", [outer[i][j], outer[i][j + 1], outer[i + 1][j + 1], outer[i + 1][j]], IVORY);
      k.quad("plain", [inner[i][j + 1], inner[i][j], inner[i + 1][j], inner[i + 1][j + 1]], "#cdbb98");
    }
  for (const i of [0, n - 1])
    for (let j = 0; j < sides; j++) k.quad("plain", [outer[i][j], inner[i][j], inner[i][j + 1], outer[i][j + 1]], "#e2d4b4");
}
/** A plank as a thin board from a to b, `wide` across, lying flat. */
const plank = (w: Kit, a: P3, b: P3, wide: number, col: string) => {
  const d = unit(sub(b, a));
  const s = unit(cross(d, [0, 1, 0]));
  const P = (p: P3, k: number, y: number): V3 => add(add(p, s, k * wide * 0.5), [0, 1, 0], y);
  w.quad("plain", [P(a, -1, 0.25), P(a, 1, 0.25), P(b, 1, 0.25), P(b, -1, 0.25)], col);
  w.quad("plain", [P(a, 1, 0), P(a, -1, 0), P(b, -1, 0), P(b, 1, 0)], "#5a3a22");
  for (const k of [-1, 1]) w.quad("plain", [P(a, k, 0), P(b, k, 0), P(b, k, 0.25), P(a, k, 0.25)], "#6b4a2e");
};
/** The lower jaw: two deep bones joined at the chin, teeth along their tops as posts, beams on bone, planks on beams. */
function drawJaw(k: Kit, w: Kit) {
  for (const h of JAW_HALVES) {
    const n = h.length;
    const d = (i: number) => unit(sub(h[Math.min(n - 1, i + 1)].at, h[Math.max(0, i - 1)].at));
    const rows = h.map((q, i) => {
      const s = unit(cross(d(i), [0, 1, 0]));
      const th = 1.1 + 0.5 * (1 - i / (n - 1));
      const at = (k2: number, y: number): V3 => add(add(q.at, s, k2 * th), [0, 1, 0], y - q.at[1]);
      return [at(-1, q.top), at(1, q.top), at(1, q.bottom), at(-1, q.bottom)];
    });
    for (let i = 0; i < n - 1; i++)
      for (let c = 0; c < 4; c++) {
        const e = (c + 1) % 4;
        k.quad("plain", [rows[i][c], rows[i][e], rows[i + 1][e], rows[i + 1][c]], IVORY);
      }
    // The hinge: a knob at the back, on the rock.
    const back = h[0];
    k.ball("plain", back.at[0], back.top - 0.6, back.at[2], 2.2, IVORY, 10);
  }
  for (const p of JAW_DECK.posts) k.tube("plain", [p.foot, p.top], [0.75, 0.12], "#fff2dc", 7);
  for (let s = 0; s < 2; s++) {
    const tops = JAW_DECK.posts.slice(s * (JAW_DECK.posts.length / 2), (s + 1) * (JAW_DECK.posts.length / 2)).map((p) => add(p.top, [0, -0.4, 0]));
    if (tops.length > 1) w.tube("plain", tops, 0.09, ROPE, 3);
  }
  for (const [a, b] of JAW_DECK.beams) w.beam("plain", add(a, [0, 0.15, 0]), add(b, [0, 0.15, 0]), 0.32, WOOD, 5);
  for (const [i, p] of JAW_DECK.planks.entries()) plank(w, p.a, p.b, p.wide, i % 3 ? WOOD : "#8a5d38");
}
/** A hollow bone with its windows, door, shutters, a chimney and some washing. */
/** A window seen as a hole in a wall: where, out of the wall, and the rectangle's two axes. */
interface Hole {
  at: P3;
  out: P3;
  right: P3;
  up: P3;
  w: number;
  h: number;
}
const holeOf = (win: { at: P3; out: P3; w: number; h: number }): Hole => {
  const right = unit(cross([0, 1, 0], win.out));
  return { at: win.at, out: win.out, right, up: unit(cross(win.out, right)), w: win.w, h: win.h };
};
function livedIn(k: Kit, w: Kit, glow: Kit, l: (typeof LIVED)[number], lamps: Shine[]) {
  const holes = l.windows.map(holeOf);
  hollowTube(k, l.pts, l.r, l.wall, l.kind === "vertebra" ? 20 : 16, dice(l.pts[0][0]) * 9, holes);
  // The great vertebra: its blade and wings too, as rooms.
  for (const q of spursOf(l)) k.tube("plain", [q.a, q.b], q.r, IVORY, 8);
  l.windows.forEach((win, wi) => {
    const { out: o, right, up } = holes[wi];
    const P = (u: number, v: number, f = 0.05): V3 => add(add(add(win.at, right, u), up, v), o, f);
    const [hw, hh] = [win.w / 2, win.h / 2];
    // Cut through the wall: the reveal on all four sides, as deep as the bone is thick, in the bone's cut colour.
    const D = l.wall + 0.25;
    const corner: [number, number][] = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
    for (let c = 0; c < 4; c++) {
      const [a, b] = [corner[c], corner[(c + 1) % 4]];
      k.quad("plain", [P(a[0], a[1], 0.15), P(a[0], a[1], -D), P(b[0], b[1], -D), P(b[0], b[1], 0.15)], c === 0 ? "#d9c8a4" : c === 2 ? "#a8977a" : "#c4b18e");
    }
    // The pane, set in the middle of the wall: shell glows warm when lit, skin lets through a deeper light, an open one
    // shows the room behind (the bone's inner wall, lit or dark).
    const pane: [V3, V3, V3, V3] = [P(-hw, -hh, -D * 0.5), P(hw, -hh, -D * 0.5), P(hw, hh, -D * 0.5), P(-hw, hh, -D * 0.5)];
    if (win.glazed !== "open") (win.lit ? glow : w).quad(win.lit ? "glow" : "plain", pane, win.lit ? (win.glazed === "shell" ? "#ffcf8a" : "#e0883a") : win.glazed === "shell" ? "#d8cbb0" : "#9a6a3a");
    else if (win.lit) glow.quad("glow", [P(-hw, -hh, -D - 1.5), P(hw, -hh, -D - 1.5), P(hw, hh, -D - 1.5), P(-hw, hh, -D - 1.5)], "#c9803e");
    // A wooden frame all round, standing a little proud of the bone, and a sill.
    const F = 0.32;
    for (const [a, b] of [[[-hw - F, -hh - F], [hw + F, -hh - F]], [[hw + F, -hh - F], [hw + F, hh + F]], [[hw + F, hh + F], [-hw - F, hh + F]], [[-hw - F, hh + F], [-hw - F, -hh - F]]] as [number, number][][])
      w.beam("plain", P(a[0], a[1], 0.2), P(b[0], b[1], 0.2), F * 0.75, WOOD, 4);
    w.box("plain", ...(P(0, -hh - F - 0.1, 0.45) as [number, number, number]), win.w + 0.9, 0.22, 0.6, "#8a5d38");
    if (dice(win.at[0] * 0.7 + win.at[2]) < 0.4) w.quad("plain", [P(hw + 0.1, -hh, 0.2), P(hw + 1.3, -hh, 0.5), P(hw + 1.3, hh, 0.5), P(hw + 0.1, hh, 0.2)], ["#3f6f8f", "#8f3f3a", "#c9a24a"][Math.floor(dice(win.at[2]) * 3)]);
    if (dice(win.at[1] + win.at[0]) < 0.2) w.box("plain", ...(P(0, -hh - 0.55, 0.6) as [number, number, number]), win.w, 0.5, 0.8, "#4f7a3a");
    if (win.lit) lamps.push({ x: win.at[0] + o[0] * 2, y: win.at[1], z: win.at[2] + o[2] * 2, r: 9, colour: new THREE.Color("#ff9a48"), power: 0.1 });
  });
  // the door where the register puts it (homes.ts boneDoor: on ground reached at both tides), else strewn.ts's
  const h = HOME[`bone:${l.id}`];
  const doors = h ? [{ at: [h.sill[0] - sin(h.face) * 1.5, h.sill[1] + 1.3, h.sill[2] - cos(h.face) * 1.5] as P3, out: [sin(h.face), 0, cos(h.face)] as P3 }] : l.doors;
  for (const d of doors) {
    const right = unit(cross([0, 1, 0], d.out));
    const P = (u: number, v: number): V3 => add(add(add(d.at, right, u), [0, 1, 0], v), d.out, 0.3);
    w.quad("plain", [P(-1.1, -1.3), P(1.1, -1.3), P(1.1, 1.2), P(-1.1, 1.2)], "#3a2214");
    w.box("plain", ...(P(0, -1.5) as [number, number, number]), 3, 0.25, 2, WOOD);
  }
  // A chimney through the top, and a line of washing to the next window.
  const top = l.pts[Math.floor(l.pts.length * 0.4)];
  const r = l.r[Math.floor(l.pts.length * 0.4)];
  k.tube("plain", [add(top, [0, 1, 0], r * 0.8), add(top, [0, 1, 0], r + 2.6)], [0.7, 0.6], "#9a5a3a", 6);
  if (l.windows.length > 3) {
    const [a, b] = [l.windows[0], l.windows[2]];
    const p = add(a.at, a.out, 1.2);
    const q = add(b.at, b.out, 1.2);
    w.beam("plain", p, q, 0.05, ROPE, 3);
    for (let j = 1; j < 5; j++) {
      const c = lerp3(p, q, j / 5);
      w.quad("plain", [c, add(c, sub(q, p), 0.12), add(add(c, sub(q, p), 0.12), [0, -1.2, 0]), add(c, [0, -1.2, 0])], ["#e9e2d0", "#c94a3a", "#3a6fa8", "#e0b040"][j % 4]);
    }
  }
}

/**
 * What the people who live in and on the skull and ribs light at night: windows along the snout and the free horn,
 * lamps hung along every rib, and braziers round the arena (in `skullKit`'s ring, see `arenaFires`).
 */
function nightLights(glow: Kit, lamps: Shine[]) {
  const lamp = (p: P3, r: number, col: string, reach: number, power: number) => {
    glow.ball("glow", ...p, r, col, 6);
    lamps.push({ x: p[0], y: p[1], z: p[2], r: reach, colour: new THREE.Color(col), power });
  };
  // Snout windows: a light inside the hollow behind each hole.
  for (let k = 0; 28 + k * 6.5 < 66; k++)
    for (const y of [-3.5, 4.5])
      for (const side of [1, -1]) {
        const x = 28 + k * 6.5 + (y > 0 ? 2 : 0);
        let z = 0;
        while (z < 40 && head(x, y, z) < 0) z += 0.5;
        lamp(toWorld(flip([x, y, side * (z - BONE - 0.8)])), 0.9, "#9a6a3a", 10, 0.12);
      }
  // Horn windows: a light just inside each, towards the horn's middle.
  for (const w of HORN_WINDOWS) {
    const c = FREE.reduce((p, q) => (far(q, w) < far(p, w) ? q : p));
    lamp(toWorld(flip(lerp3(w, c, 0.45))), 0.8, "#9a6a3a", 9, 0.1);
  }
  // Lamps on the spine's blades, down the stair.
  for (const [i, v] of VERTEBRAE.entries()) if (i % 2 === 0) lamp([v.at[0], v.at[1] + 7 * v.size, v.at[2]], 0.6, "#c98a3a", 14, 0.14);
  // Lamps along the ribs, as along a street.
  for (const r of RIBS)
    for (const i of [6, 12, 18]) {
      const p = r.pts[Math.min(i, r.pts.length - 1)];
      lamp([p[0], p[1] - r.thick[i] - 0.9, p[2]], 0.55, "#c98a3a", 14, 0.16);
    }
}
export function guest(boneMat: THREE.Material, plainMat: THREE.Material, glowMat: THREE.Material, small: boolean, lamps: Shine[]): THREE.Group {
  const g = new THREE.Group();
  const add_ = (geo: THREE.BufferGeometry, m: THREE.Material = boneMat) => {
    const o = new THREE.Mesh(geo, m);
    o.castShadow = o.receiveShadow = true;
    g.add(o);
  };
  g.add(skullMesh(boneMat, small));
  // The spine: vertebra by vertebra, each turned along the back.
  const kinds = vertebraSolids(small);
  VERTEBRAE.forEach((v, i) => {
    const t = v.to;
    const side = RIGHT;
    const up0 = unit(cross(side, t));
    const out: P3 = up0[1] < 0 ? [-up0[0], -up0[1], -up0[2]] : up0;
    const s = v.size * (1 + (dice(i) - 0.5) * 0.08);
    add_(moved(kinds[i % 4].clone(), (p) => add(add(add(v.at, t, p[0] * s), out, p[1] * s), side, p[2] * s)));
  });
  const k = new Kit();
  // The neck: long, low vertebrae hung on two cables between the back and the skull (guest.ts NECK). A neck vertebra
  // is a long body flaring at both ends where it met the next, a low ridge on top and short processes to the sides,
  // not a back vertebra squashed (that read as plates, 27 Dec).
  NECK.bones.forEach((v) => {
    const t = v.to;
    const side = unit(cross(t, [0, 1, 0]));
    const up = unit(cross(side, t));
    // broad enough to lead the eye from the back to the skull (review 9: at 3.6 the neck still read as a gap)
    const [L, r] = [NECK.long / NECK.bones.length - 1.2, 5.4 * v.size];
    const body = Array.from({ length: 9 }, (_, j) => add(v.at, t, (j / 8 - 0.5) * L));
    k.tube("plain", body, body.map((_, j) => r * (0.78 + 0.5 * Math.abs(j / 8 - 0.5) ** 2 * 4)), IVORY, 14);
    k.tube("plain", [add(add(v.at, t, -L * 0.3), up, r * 0.7), add(add(v.at, t, 0), up, r * 1.5), add(add(v.at, t, L * 0.3), up, r * 0.7)], [r * 0.35, r * 0.3, r * 0.35], IVORY, 8);
    for (const sd of [1, -1]) k.tube("plain", [add(v.at, side, sd * r * 0.6), add(add(v.at, side, sd * r * 2.2), t, -L * 0.15)], [r * 0.45, r * 0.18], IVORY, 8);
  });
  {
    // The two cables through the vertebrae's side wings, made fast at both ends; a plank walk on their backs.
    const side = unit(cross(sub(NECK.b, NECK.a), [0, 1, 0]));
    const line = Array.from({ length: 25 }, (_, i) => NECK.at(i / 24));
    for (const sd of [1, -1]) {
      const c = line.map((p) => add(add(p, side, sd * 8.2), [0, 1, 0], 0.6));
      k.tube("plain", c, 0.32, "#b98f55", 5);
      // collars round the first vertebra, and iron pins into the skull
      k.hoop("plain", ...c[0], 1.6, 0.35, "#a0794a", true, 8);
      k.beam("plain", c[c.length - 1], add(c[c.length - 1], unit(sub(NECK.b, NECK.a)), 3), 0.4, "#4a3b3a", 5);
    }
    // Planks on the vertebrae's backs, a hand-line on each side.
    // on the low ridges (r × 1.8 over the middle, r = 3.6 × size)
    const deck = (t: number): P3 => add(NECK.at(t), [0, 1, 0], 5.4 * 1.1 * 1.8 + 0.3);
    for (let i = 1; i < 40; i++) {
      const [p, q] = [deck(i / 40), deck((i + 0.8) / 40)];
      plank(k, add(lerp3(p, q, 0.5), side, -1.4), add(lerp3(p, q, 0.5), side, 1.4), far(p, q), i % 4 ? "#8a5a36" : "#a06d42");
    }
    for (const sd of [1, -1]) k.tube("plain", Array.from({ length: 13 }, (_, i) => add(add(deck(0.04 + (0.92 * i) / 12), side, sd * 1.5), [0, 1, 0], 1.3)), 0.06, "#c9a56a", 5);
  }
  // The ribs: broad near the spine, thinner round the curve.
  for (const r of RIBS) k.tube("plain", r.pts, r.thick, IVORY, 9);
  // The claw: a dragon's foot, not a hand (lead's review 6, 27 Dec: smooth round fingers with round knuckles read as a
  // human hand). Three toes forward and one back. Each toe bone is angular, six-sided, broad at its base and tapering;
  // each joint is a pair of condyles side by side, as in a reptile's foot; a row of bony scales runs along the top of each
  // toe; and the talons are long, hooked and of dark horn, from a sheath at their root, their points in the rock.
  for (const t of CLAW.toes) {
    const body = t.pts.slice(0, -1);
    const bonesOf = [[0, 1], [1, 2, 3], [3, 4, 5]].filter((g) => g[g.length - 1] < body.length);
    bonesOf.forEach((g, i) => {
      const [a, b] = [body[g[0]], body[g[g.length - 1]]];
      const r = t.thick * [1.0, 0.82, 0.64][i];
      const da = unit(sub(g.length > 2 ? body[g[1]] : b, a));
      const db = unit(sub(b, g.length > 2 ? body[g[1]] : a));
      const inner = g.length > 2 ? [body[g[1]]] : [add(lerp3(a, b, 0.5), unit(sub(lerp3(a, b, 0.5), [CLAW_AT[0], lerp3(a, b, 0.5)[1], CLAW_AT[2]])), 0.6)];
      const [s0, s1] = [add(a, da, r * 0.9), add(b, db, -r * 0.5)];
      const shaft = curve([s0, ...inner, s1], 10);
      const n = shaft.length - 1;
      // broad at the base, tapering, a little flared again at the head
      k.tube("plain", shaft, shaft.map((_, j) => r * (1.05 - 0.4 * (j / n) + 0.25 * (j / n) ** 6)), IVORY, 6);
      // the joint at its head: two condyles side by side, across the toe
      const side = unit(cross(db, [0, 1, 0]));
      for (const sd of [1, -1]) k.ball("plain", ...add(add(s1, side, sd * r * 0.42), db, r * 0.15), r * 0.55, IVORY, 10, 0.8);
      // bony scales along its top, overlapping, each a little smaller towards the talon
      const up = unit(cross(side, db));
      for (let j = 1; j < n; j += 2) {
        const p = add(shaft[j], up[1] >= 0 ? up : [-up[0], -up[1], -up[2]], r * (1.05 - 0.4 * (j / n)) * 0.92);
        const f = unit(sub(shaft[Math.min(n, j + 1)], shaft[j - 1]));
        const w = r * 0.5 * (1 - 0.3 * (j / n));
        k.tube("plain", [add(p, f, -w * 0.8), add(add(p, f, w * 0.6), up[1] >= 0 ? up : [-up[0], -up[1], -up[2]], w * 0.35)], [w * 0.55, w * 0.15], "#d8c49c", 5);
      }
    });
    const [b0, b1] = [t.pts[t.pts.length - 2], t.pts[t.pts.length - 1]];
    // The talon: long, hooked, of dark horn, from a sheath at its root, its point deep in the rock.
    const out = unit(sub(b0, [CLAW.wrist[0], b0[1], CLAW.wrist[2]]));
    const tip = add(add(b1, [0, -1, 0], 12), out, -3);
    const hook = curve([b0, add(add(lerp3(b0, tip, 0.35), out, 6.5), [0, 1, 0], 1.5), add(lerp3(b0, tip, 0.75), out, 3.5), tip], 6);
    k.tube("plain", hook, hook.map((_, i) => t.thick * 1.15 * (1 - i / (hook.length - 1)) ** 0.75 + 0.05), "#2f241b", 8);
    k.tube("plain", [b0, lerp3(hook[0], hook[2], 0.8)], [t.thick * 1.3, t.thick * 1.15], "#4a3a2c", 8);
  }
  // Where the toes meet: a few small bones of the foot, no palm.
  for (let i = 0; i < 4; i++) k.ball("plain", CLAW.wrist[0] + (dice(i) - 0.5) * 6, CLAW.wrist[1] + (dice(i + 9) - 0.5) * 3, CLAW.wrist[2] + (dice(i + 5) - 0.5) * 6, 2.6 + dice(i + 2) * 0.8, IVORY, 10);
  const w = new Kit();
  const glow = new Kit();
  spanBone(k, w, WING_BONE);
  // The wing bone's two ends are its own rounded knobs.
  // flattened so their tops stay under the boards (audit A3: the walk ran through them)
  for (const e of [WING_BONE.a, WING_BONE.b]) k.ball("plain", ...e, WING_BONE.r * 1.55, IVORY, 12, 0.55);
  drawJaw(k, w);
  for (const l of LIVED) livedIn(k, w, glow, l, lamps);
  for (const s of STUCK) {
    k.tube("plain", s.pts, s.r, s.kind === "tooth" || s.kind === "claw" ? "#f5ecd8" : IVORY, 10);
    // The end out of the rock is rounded, as a bone's end is, never one flat face.
    if (s.end === "knob") k.ball("plain", ...s.pts[s.pts.length - 1], s.r[s.r.length - 1] * 1.18, IVORY, 10);
    // a point worn round at its tip, not a cut disc (review 13)
    else k.ball("plain", ...s.pts[s.pts.length - 1], s.r[s.r.length - 1], IVORY, 8);
  }
  skullKit(w, undefined, glow, lamps);
  nightLights(glow, lamps);
  skullWay(w, ROCKS.find((r) => r.why === "carries the Skull")!.bodies);
  for (const m of k.meshes({ plain: boneMat } as never).children) add_((m as THREE.Mesh).geometry);
  for (const m of w.meshes({ plain: plainMat } as never).children) add_((m as THREE.Mesh).geometry, plainMat);
  for (const m of glow.meshes({ glow: glowMat } as never).children) {
    const o = new THREE.Mesh((m as THREE.Mesh).geometry, glowMat);
    g.add(o);
  }
  return g;
}
export { mix };

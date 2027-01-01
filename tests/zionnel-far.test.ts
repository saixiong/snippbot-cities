/**
 * The rules lane's stage 2 (audit A6, A9, A10, A15): awnings clear of the fangs, the blocks round the skull's crown
 * showing and leaning on the bone, the far land with form, no tower that reads as a pole. Each check is shown failing
 * on a fault planted in the test itself.
 *   npx vitest run tests/zionnel-far.test.ts --maxWorkers=2 --minWorkers=1
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { mix, TAU, type P3 } from "../src/zion/base";
import { FANGS, toLocal, toSkull, type Fang } from "../src/zion/dragon";
import { FAR, FAR_FOG, farLand, skyline } from "../src/zion/far";
import { ROCKS } from "../src/zion/plan";
import { poles } from "../src/zion/poles";
import { breadth, measure } from "../src/zion/unpole";

/** Towers still slender after flaring: those that aren't the dragon's own pillars (kept exactly) may be this many. */
const POLES_LEFT = 2;
import { AWNINGS, awningAt, inFang, type Awning } from "../src/zion/skull";
import { feetOn, inBone, inSkull, SPIRE_TOP } from "../src/zion/spire";
import { gap, place, type Body } from "../src/zion/stone";

const SPIRE = ROCKS.find((k) => k.why === "carries the Skull")!;

/** Grid points of an awning (25 by 9, as the audit samples them) more than 0.2 inside a fang. */
const cut = (w: Awning) => {
  let n = 0;
  for (let u = 0; u <= 24; u++) for (let v = 0; v <= 8; v++) if (inFang(awningAt(w, u / 24, v / 8)) > 0.2) n++;
  return n;
};

describe("the skull's awnings (audit A6)", () => {
  it("has an awning between each pair of near fangs, none of its cloth inside a fang", () => {
    expect(AWNINGS.length).toBe(21);
    expect(AWNINGS.map((w) => `${w.side} ${w.i}: ${cut(w)}`).filter((s) => !s.endsWith(": 0"))).toEqual([]);
  });
  it("fails on the old ties (inner edge straight down and in, no pull towards the gap's middle)", () => {
    // Planted: the awning of 28d7b7083, tied 0.35 off each fang and falling 3.2 and 7 in: the audit found 3 to 18% of
    // every one inside a fang.
    const old = AWNINGS.map((w) => {
      const row = FANGS.filter((f) => Math.sign(f.root[2]) === w.side && !f.gap).sort((a, b) => b.root[0] - a.root[0]);
      const [a, b] = [row[w.i], row[w.i + 1]];
      const c = (f: Fang): P3 => [mix(f.root[0], f.tip[0], 0.72), mix(f.root[1], f.tip[1], 0.72), mix(f.root[2], f.tip[2], 0.72)];
      const rAt = (f: Fang) => (f.wide / 2) * (1 - 0.88 * Math.pow(0.72, 1.3)) + 0.15 + 0.35;
      const towards = (from: P3, to: P3, by: number): P3 => {
        const l = Math.hypot(to[0] - from[0], to[2] - from[2]) || 1;
        return [from[0] + ((to[0] - from[0]) / l) * by, from[1], from[2] + ((to[2] - from[2]) / l) * by];
      };
      const [pa, pb] = [towards(c(a), c(b), rAt(a)), towards(c(b), c(a), rAt(b))];
      return { ...w, pa, pb, inA: [pa[0], pa[1] - 3.2, pa[2] - w.side * 7] as P3, inB: [pb[0], pb[1] - 3.2, pb[2] - w.side * 7] as P3 };
    });
    expect(old.filter((w) => cut(w) > 0).length).toBeGreaterThan(5);
  });
  it("ties every awning near its fangs, not hanging free (at most 1.65 off each fang's surface)", () => {
    for (const w of AWNINGS) for (const t of [0, 1]) expect(inFang(awningAt(w, t, 0)), `${w.side} ${w.i}`).toBeGreaterThan(-1.65);
    const w = AWNINGS[0];
    const loose = { ...w, pa: [w.pa[0], w.pa[1], w.pa[2] - w.side * 3] as P3 };
    expect(inFang(awningAt(loose, 0, 0))).toBeLessThan(-1.65);
  });
});

/** Share of a block's rock inside the bone only, sampled as the audit's A15 does. */
const boneShare = (b: Body) => {
  let [rock, bone] = [0, 0];
  for (let y = b.lo; y <= b.top; y += 1)
    for (let a = 0; a < 16; a++)
      for (const f of [0.2, 0.5, 0.8]) {
        const q = (a / 16) * TAU;
        const p = place(b, [Math.sin(q) * b.r * f * 1.2, y, Math.cos(q) * b.r * f * 1.2]);
        if (gap(b, p) >= 0) continue;
        rock++;
        if (toSkull(p) < 0) bone++;
      }
  return bone / rock;
};
/** How near the block's rock comes to the skull (below 0: it is in it, so it touches). */
const nearest = (b: Body) => {
  let d = Infinity;
  for (let y = b.lo; y <= b.top; y += 1)
    for (let a = 0; a < 24; a++)
      for (const f of [0.2, 0.4, 0.6, 0.8, 1, 1.2]) {
        const q = (a / 24) * TAU;
        const p = place(b, [Math.sin(q) * b.r * f, y, Math.cos(q) * b.r * f]);
        if (gap(b, p) < 0) d = Math.min(d, inSkull(p));
      }
  return d;
};

describe("the blocks round the skull's crown (audit A15, A12)", () => {
  const top = SPIRE.bodies[SPIRE_TOP];
  const blocks = SPIRE.bodies.slice(SPIRE_TOP + 1, SPIRE_TOP + 10);
  it("are nine, each standing on the top drum (at least 12 of 16 foot points over its crown)", () => {
    expect(blocks.length).toBe(9);
    for (const b of blocks) expect(b.lo).toBeCloseTo(top.top - 1.5, 5);
    expect(blocks.map((b, i) => `${i}: ${feetOn(b, top)}`).filter((s) => +s.split(": ")[1] < 12)).toEqual([]);
  });
  it("show: at most a third of each inside the skull, its bone or its hollow, and at most half in the bone", () => {
    expect(blocks.map((b, i) => `${i}: ${inBone(b).toFixed(2)}`).filter((s) => +s.split(": ")[1] > 0.34)).toEqual([]);
    expect(blocks.map((b, i) => `${i}: ${boneShare(b).toFixed(2)}`).filter((s) => +s.split(": ")[1] > 0.5)).toEqual([]);
  });
  it("lean on the bone: each touches it", () => {
    expect(blocks.map((b, i) => `${i}: ${nearest(b).toFixed(2)}`).filter((s) => +s.split(": ")[1] > 0.3)).toEqual([]);
  });
  it("go round the head, not all on one side: some on each side of the skull's long axis", () => {
    const sides = blocks.map((b) => Math.sign(toSkullSide(b)));
    expect(sides.filter((s) => s > 0).length).toBeGreaterThanOrEqual(2);
    expect(sides.filter((s) => s < 0).length).toBeGreaterThanOrEqual(2);
  });
  it("fails on planted faults: a block moved to the drum's middle (into the hollow), one moved off the drum, one moved away from the bone", () => {
    const b = blocks[0];
    const at = (x: number, z: number): Body => ({ ...b, x, z });
    // the middle of the drum: hardly in the bone, but stood up into the skull's hollow
    expect(inBone(at(top.x, top.z))).toBeGreaterThan(0.34);
    // out by the drum's radius: off the drum
    const [dx, dz] = [b.x - top.x, b.z - top.z];
    const l = Math.hypot(dx, dz);
    expect(feetOn(at(b.x + (dx / l) * top.r, b.z + (dz / l) * top.r), top)).toBeLessThan(12);
    // 30 lower, by the drum's side under the skull: not touching the bone
    expect(nearest({ ...b, lo: b.lo - 30, top: b.top - 30, tilt: b.tilt && { ...b.tilt, y: b.tilt.y - 30 } })).toBeGreaterThan(0.3);
  });
});
/** Which side of the skull's long axis a block stands on (local z). */
const toSkullSide = (b: Body) => toLocal([b.x, b.lo, b.z])[2];

describe("the far land (audit A9)", () => {
  const ring0 = FAR.filter((f) => f.ring === 0).sort((a, b) => a.a - b.a);
  it("is three rings of forms of every size, never a row of alike shapes", () => {
    for (const r of [0, 1, 2]) expect(FAR.filter((f) => f.ring === r).length).toBeGreaterThan(8);
    // neighbours differ in length, height or kind: no two in a row within 12% of each other in all three
    let alike = 0;
    for (let i = 0; i + 1 < ring0.length; i++) {
      const [a, b] = [ring0[i], ring0[i + 1]];
      if (a.kind === b.kind && Math.abs(a.half - b.half) < 0.12 * a.half && Math.abs(a.top - b.top) < 0.12 * a.top && a.cliffs === b.cliffs) alike++;
    }
    expect(alike).toBeLessThanOrEqual(1);
    const kinds = new Set(FAR.map((f) => f.kind));
    for (const k of ["mesa", "butte", "steps", "arch"]) expect(kinds.has(k as never), k).toBe(true);
  });
  it("has gaps in the near row through which the next ring shows, and three arches, two in the first view", () => {
    // angles not covered by any form of ring 0, over the whole round
    let open = 0;
    for (let i = 0; i < 720; i++) if (skyline((i / 720) * TAU, 0) === -Infinity) open++;
    expect(open / 720).toBeGreaterThan(0.08);
    expect(open / 720).toBeLessThan(0.6);
    // the far ring closes the horizon: no hole down to the fog
    for (let i = 0; i < 720; i++) expect(skyline((i / 720) * TAU, 2), `ring 2 at ${i / 2} degrees`).toBeGreaterThan(FAR_FOG + 100);
    const arches = FAR.filter((f) => f.kind === "arch");
    expect(arches.length).toBe(3);
    expect(arches.filter((f) => f.a > (120 / 180) * Math.PI && f.a < (185 / 180) * Math.PI).length).toBeGreaterThanOrEqual(2);
  });
  /** Shares of a mesh's points whose faces the afternoon sun lights well, leaves in shade, that face up (ledges, talus)
   * and that face the city's middle. */
  const formOf = (g: THREE.BufferGeometry) => {
    const n = g.getAttribute("normal");
    const p = g.getAttribute("position");
    const sun = new THREE.Vector3(-0.56, 0.78, 0.53).normalize();
    let [lit, shade, up, inward] = [0, 0, 0, 0];
    for (let i = 0; i < n.count; i++) {
      const v = new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i));
      const d = v.dot(sun);
      if (d > 0.5) lit++;
      if (d < 0.1) shade++;
      if (v.y > 0.45 && v.y < 0.97) up++;
      const toMid = new THREE.Vector3(-p.getX(i), 0, -p.getZ(i)).normalize();
      if (v.y < 0.3 && v.dot(toMid) > 0.9) inward++;
    }
    return { lit: lit / n.count, shade: shade / n.count, up: up / n.count, inward: inward / n.count };
  };
  const real = (f: ReturnType<typeof formOf>) => f.lit > 0.15 && f.shade > 0.15 && f.up > 0.1 && f.inward > 0.05;
  it("has real form: faces turned every way, so the sun lights some and leaves others in shade, and ledges that face up", () => {
    const land = farLand(false);
    expect(land.group.children.length).toBe(3);
    const f = formOf((land.group.children[0] as THREE.Mesh).geometry);
    expect(f.lit, "lit").toBeGreaterThan(0.15);
    expect(f.shade, "shade").toBeGreaterThan(0.15);
    expect(f.up, "ledges").toBeGreaterThan(0.1);
    expect(f.inward, "faces to the city").toBeGreaterThan(0.05);
    // the shader lights by those normals as made, never turned by which way a face is wound (that left every face
    // turned to the city unlit, 27 Dec, s2c pictures)
    expect((land.stuff[0] as THREE.ShaderMaterial).fragmentShader).not.toMatch(/gl_FrontFacing/);
  });
  it("fails on the old far walls: one row of level faces round the city", () => {
    // Planted: the walls of before (world.ts walls(), 27 Dec): quads from -200 up to the skyline, faces level, turned
    // to the city.
    const pos: number[] = [];
    const nrm: number[] = [];
    for (let i = 0; i < 520; i++) {
      const [a, b] = [(i / 520) * TAU, ((i + 1) / 520) * TAU];
      const top = 250 + 60 * Math.sin(i * 0.3);
      const [ax, az, bx, bz] = [Math.sin(a) * 2700, Math.cos(a) * 2700, Math.sin(b) * 2700, Math.cos(b) * 2700];
      pos.push(ax, -200, az, bx, -200, bz, bx, top, bz, ax, -200, az, bx, top, bz, ax, top, az);
      const m = (a + b) / 2;
      for (let v = 0; v < 6; v++) nrm.push(-Math.sin(m), 0, -Math.cos(m));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    expect(real(formOf(g))).toBe(false);
    expect(real(formOf((farLand(false).group.children[0] as THREE.Mesh).geometry))).toBe(true);
  });
});

describe("no tower reads as a pole (audit A10)", () => {
  const list = poles();
  it("no tower with a cap on a slender shaft, and at most a few slender ones left at all", () => {
    const capped = list.filter((p) => p.pole && p.cap > 1.15);
    expect(capped.map((p) => `${p.id} ${p.slender.toFixed(1)} cap ${p.cap.toFixed(2)}`)).toEqual([]);
    expect(list.filter((p) => p.pole && !/^carries the/.test(p.why)).map((p) => `${p.id} ${p.slender.toFixed(1)}`).length).toBeLessThanOrEqual(POLES_LEFT);
  });
  it("never makes a mass monstrous, under the fog either: no profile over six times its radius", () => {
    // On 79b833005 four rounds of flaring compounded under the fog (needle-120 at 61 times its radius, 335 wide, hidden
    // in the fog but cutting through the rides and the neighbours' feet).
    const fat = (bodies: readonly Body[]) => bodies.filter((b) => Math.max(...b.prof.map((p) => p[1])) > 6).length;
    expect(ROCKS.filter((k) => fat(k.bodies) > 0).map((k) => k.id)).toEqual([]);
    const k = ROCKS.find((r) => r.id === "needle-120")!;
    expect(fat([{ ...k.bodies[0], prof: [[0, 50], [1, 1]] }])).toBe(1);
  });
  it("crowns and skins stay where they were: flaring changes nothing at or over the top of a stretch", () => {
    for (const k of ROCKS) for (const b of k.bodies) expect(Number.isFinite(b.top)).toBe(true);
    const k = ROCKS.find((r) => r.id === "needle-142")!;
    const top = Math.max(...k.bodies.map((b) => b.top));
    expect(breadth(k.bodies, top - 0.5)).toBeLessThan(12);
  });
  it("fails on planted faults: an even shaft, 6 broad and 100 high with a plate on it", () => {
    const k = ROCKS.find((r) => r.id === "needle-142")!;
    const shaft: Body = { ...k.bodies[0], x: 0, z: 0, r: 3, lo: -200, from: 0, top: 160, prof: [[0, 1], [1, 1]], aside: false, steps: undefined, shelves: undefined, notches: undefined, splits: undefined, skews: undefined, planes: undefined, street: undefined, tilt: undefined, bend: undefined };
    const plate: Body = { ...shaft, r: 9, lo: 160, from: 160, top: 166 };
    const m = measure({ id: "planted", why: "planted", x: 0, z: 0, bodies: [shaft, plate] });
    expect(m.pole).toBe(true);
    expect(m.cap).toBeGreaterThan(1.15);
  });
});

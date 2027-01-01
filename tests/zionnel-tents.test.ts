/**
 * The tent towns on the skins (rules lane, stage 3; src/zion/tents.ts), each check shown to fail on a planted fault:
 *
 * - the baked file says what laying them out afresh says;
 * - free hide: from eye height nobody looks over more than 12 bodies of empty hide in a skin's middle two thirds;
 * - a lane at least three bodies wide from every gate to the market ring (or the middle square);
 * - no tent or tall yard thing through a pole, a rope, a bone, rock, the great tent's cloth or another tent;
 * - every tent and yard thing stands on the hide as drawn (cloth.ts's rings, on a desktop and on a phone);
 * - every skin's town its own: kinds, colours and plan;
 * - life's list: every door and place of work on open ground, every lane on the hide;
 * - cheap: the far mesh is one call of few triangles, the whole shapes a few dozen calls.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

(globalThis as { ZION_NO_TOWN_BAKE?: boolean }).ZION_NO_TOWN_BAKE = true;
type M = typeof import("../src/zion/tents");
let m: M;
beforeAll(async () => {
  m = await import("../src/zion/tents");
}, 600_000);

const boxCorners = (o: { x: number; z: number; face: number; w: number; d: number }, more = 0): [number, number][] => {
  const [fx, fz] = [Math.sin(o.face), Math.cos(o.face)];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([u, v]) => [o.x + fz * u * (o.w / 2 + more) + fx * v * (o.d / 2 + more), o.z - fx * u * (o.w / 2 + more) + fz * v * (o.d / 2 + more)]);
};
/** Two turned boxes seen from above overlap (separating axes), less a little for touching. */
const overlap = (a: { x: number; z: number; face: number; w: number; d: number }, b: typeof a, give = 0.02) => {
  const axes = [a.face, a.face + Math.PI / 2, b.face, b.face + Math.PI / 2].map((f) => [Math.sin(f), Math.cos(f)]);
  const ca = boxCorners(a).slice(0, 4);
  const cb = boxCorners(b).slice(0, 4);
  return axes.every(([x, z]) => {
    const pa = ca.map((p) => p[0] * x + p[1] * z);
    const pb = cb.map((p) => p[0] * x + p[1] * z);
    return Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) > give;
  });
};

describe("zionnel's tent towns", () => {
  it("are baked as they are laid out afresh", () => {
    const baked = JSON.parse(readFileSync(join(__dirname, "../src/zion/baked-towns.json"), "utf8"));
    expect(baked.key, "made from other rocks, walks or homes: run dev/zionnel-tentbake.ts").toBe(m.townsKey());
    const fresh = JSON.stringify(m.TOWNS.map(m.bakeTown));
    expect(JSON.stringify(baked.towns) === fresh, "towns differ: run dev/zionnel-tentbake.ts").toBe(true);
    // Planted fault: the bake with one tent moved.
    const moved = structuredClone(baked.towns);
    moved[0].tents[0][2] += 1;
    expect(JSON.stringify(moved) === fresh).toBe(false);
  }, 600_000);

  it("fill every skin: many tents, and nobody looks over more than 12 bodies of empty hide", () => {
    expect(m.TOWNS.length).toBe(36);
    const thin = m.TOWNS.filter((t) => t.tents.length < Math.max(8, (t.skin.a * t.skin.b) / 40));
    expect(thin.map((t) => `${t.skin.id} ${t.tents.length}`)).toEqual([]);
    const far = m.TOWNS.flatMap((t) => m.viewMisses(t, 3, 32).map((v) => `${t.skin.id} from ${v.from.map((q) => q.toFixed(0))} looks over ${v.run.toFixed(1)}`));
    expect(far.slice(0, 5)).toEqual([]);
    // Planted fault: Old Vermeil with every tent in a square of 24 taken away (the lead's market.ts left such plains).
    const t = m.TOWN.vermeil;
    const g = t.grid;
    const saved = g.l.slice();
    const [cx, cz] = [t.skin.x + 30, t.skin.z - 6];
    for (let j = 0; j < g.n; j++)
      for (let i = 0; i < g.n; i++) {
        const [x, z] = g.xz(i, j);
        const c = j * g.n + i;
        if (Math.abs(x - cx) < 12 && Math.abs(z - cz) < 12 && (g.l[c] === m.TENTED || g.l[c] === m.TALLED || g.l[c] === m.LOW)) g.l[c] = m.FREE;
      }
    expect(m.viewMisses(t, 3, 32).length).toBeGreaterThan(0);
    g.l.set(saved);
  }, 600_000);

  it("have a lane at least three bodies wide from every gate to the market ring", () => {
    const shut = m.TOWNS.flatMap((t) => m.shutGates(t).map((g) => g.id));
    expect(shut).toEqual([]);
    for (const t of m.TOWNS) {
      expect(t.gates.length, t.skin.id).toBeGreaterThanOrEqual(2);
      expect(t.lanes.filter((l) => l.wide >= m.LANE_LEAST).length, t.skin.id).toBeGreaterThanOrEqual(t.gates.length);
    }
    // Planted fault: a tent across the first lane of Old Vermeil, where it leaves its gate.
    const t = m.TOWN.vermeil;
    const g = t.grid;
    const saved = g.l.slice();
    const p = t.gates[0].at;
    g.disc(p[0], p[2], 4, (c) => void (g.l[c] = m.TENTED));
    expect(m.shutGates(t).map((x) => x.id)).toContain(t.gates[0].id);
    g.l.set(saved);
  }, 600_000);

  it("have no tent through a pole, a rope, a bone, rock, the great tent's cloth or another tent", async () => {
    const { toWire, TENT, tentAt } = await import("../src/zion/ropes");
    const { toRock } = await import("../src/zion/plan");
    const { HOMES } = await import("../src/zion/homes");
    const faults = (t: (typeof m.TOWNS)[number], tents = t.tents) => {
      const out: string[] = [];
      const tall = [...tents, ...t.props.filter((p) => m.TALL[p.kind])];
      const poles = TENT[t.skin.id].poles;
      const homes = HOMES.filter((h) => h.id.startsWith(`stall:${t.skin.id}/`));
      for (const o of tall) {
        for (const [x, z] of boxCorners(o)) {
          for (const f of [0.1, 0.5, 1]) {
            const p: [number, number, number] = [x, o.y + o.h * f, z];
            if (toWire(p).off < 0.1) out.push(`${o.id} in ${toWire(p).id}`);
            if (toRock(p, 4).off < 0.05) out.push(`${o.id} in rock`);
          }
          if (tentAt(TENT[t.skin.id], x, z).y < o.y + o.h + 0.3) out.push(`${o.id} through the cloth`);
        }
        for (const pl of poles) {
          // a pole of 0.55 against the box grown by that much
          const [fx, fz] = [Math.sin(o.face), Math.cos(o.face)];
          const [dx, dz] = [pl.foot[0] - o.x, pl.foot[2] - o.z];
          if (Math.abs(dx * fx + dz * fz) < o.d / 2 + 0.6 && Math.abs(dx * fz - dz * fx) < o.w / 2 + 0.6) out.push(`${o.id} through ${pl.id}`);
        }
        for (const h of homes) {
          const r = h.wide / 2;
          const [hx, hz] = [h.sill[0] - Math.sin(h.face) * (r + 0.8), h.sill[2] - Math.cos(h.face) * (r + 0.8)];
          if (overlap(o, { x: hx, z: hz, face: 0, w: r * 1.6, d: r * 1.6 })) out.push(`${o.id} in ${h.id}`);
        }
      }
      for (let i = 0; i < tall.length; i++) for (let j = i + 1; j < tall.length; j++) if (Math.hypot(tall[i].x - tall[j].x, tall[i].z - tall[j].z) < 9 && overlap(tall[i], tall[j])) out.push(`${tall[i].id} in ${tall[j].id}`);
      return out;
    };
    const all = m.TOWNS.flatMap((t) => faults(t));
    expect(all.slice(0, 8)).toEqual([]);
    // Planted faults: a tent moved onto a pole, and one onto its neighbour.
    const t = m.TOWN.cousin;
    const pole = TENT.cousin.poles[1];
    expect(faults(t, t.tents.map((x, i) => (i === 0 ? { ...x, x: pole.foot[0], z: pole.foot[2] } : x))).some((f) => f.includes("pole"))).toBe(true);
    expect(faults(t, t.tents.map((x, i) => (i === 1 ? { ...x, x: t.tents[2].x + 0.5, z: t.tents[2].z } : x))).some((f) => f.includes(t.tents[2].id))).toBe(true);
  }, 600_000);

  it("stand on the hide as drawn, on a desktop and on a phone", () => {
    const faults = (list: { id: string; skin: string; x: number; z: number; y: number; face: number; w: number; d: number }[]) => {
      const out: string[] = [];
      for (const o of list) {
        const s = m.TOWN[o.skin].skin;
        for (const [x, z] of boxCorners(o))
          for (const small of [false, true]) {
            const gap = m.hideAt(s, x, z, small) - o.y;
            // never off the hide (floating), and no corner deeper in it than a step (a hall on the slope by the rim)
            if (gap < -0.01) out.push(`${o.id} floats ${(-gap).toFixed(2)}${small ? " (phone)" : ""}`);
            if (gap > 0.6) out.push(`${o.id} sinks ${gap.toFixed(2)}${small ? " (phone)" : ""}`);
          }
      }
      return out;
    };
    const all = m.TOWNS.flatMap((t) => [...t.tents, ...t.props]);
    expect(faults(all).slice(0, 8)).toEqual([]);
    // Planted fault: one tent lifted by 0.3.
    expect(faults([{ ...all[0], y: all[0].y + 0.3 }]).length).toBeGreaterThan(0);
  }, 600_000);

  it("each skin's town is its own: kinds, colours and plan", () => {
    const sign = (t: (typeof m.TOWNS)[number]) => {
      const kinds = m.TENT_KINDS.map((k) => t.tents.filter((x) => x.kind === k).length / Math.max(1, t.tents.length));
      const cloth = [...new Set(t.tents.flatMap((x) => x.colours))].sort().join();
      // the plan, from the skin's middle: the lanes' directions and the squares' places
      const plan = t.lanes.map((l) => Math.round(Math.atan2(l.pts[0][2] - t.skin.z, l.pts[0][0] - t.skin.x) * 10)).join();
      return { kinds, cloth, plan };
    };
    const alike = (a: ReturnType<typeof sign>, b: ReturnType<typeof sign>) => a.cloth === b.cloth && a.plan === b.plan && a.kinds.every((v, i) => Math.abs(v - b.kinds[i]) < 0.04);
    const twins: string[] = [];
    m.TOWNS.forEach((a, i) => m.TOWNS.slice(i + 1).forEach((b) => alike(sign(a), sign(b)) && twins.push(`${a.skin.id} = ${b.skin.id}`)));
    expect(twins).toEqual([]);
    // every outline somewhere, and on the big skins at least five outlines and five trades
    for (const k of m.TENT_KINDS) expect(m.TOWNS.some((t) => t.tents.some((x) => x.kind === k)), k).toBe(true);
    for (const t of m.TOWNS.filter((x) => x.skin.a > 50)) {
      expect(new Set(t.tents.map((x) => x.kind)).size, t.skin.id).toBeGreaterThanOrEqual(5);
      expect(new Set(t.tents.map((x) => x.trade)).size, t.skin.id).toBeGreaterThanOrEqual(5);
    }
    // Planted fault: a skin whose town is a copy of Old Vermeil's.
    expect(alike(sign(m.TOWN.vermeil), sign({ ...m.TOWN.vermeil, tents: [...m.TOWN.vermeil.tents] }))).toBe(true);
  }, 600_000);

  it("are cheap: one far mesh of few triangles, a few dozen calls near, nothing whole far from the eye", async () => {
    const THREE = await import("three");
    const { tentTowns } = await import("../src/zion/tents-draw");
    const { shared } = await import("../src/zion/look");
    const plain = new THREE.MeshStandardMaterial();
    const l = { small: false, s: shared() as never, stuff: { rock: plain, bone: plain, plain, glow: new THREE.MeshBasicMaterial(), egg: plain }, homes: [], lamps: [] };
    const d = tentTowns(l);
    const meshes = d.group.children as import("three").Mesh[];
    const far = meshes.filter((o) => !(o as import("three").InstancedMesh).isInstancedMesh);
    const near = meshes.filter((o) => (o as import("three").InstancedMesh).isInstancedMesh);
    expect(far.length).toBe(1);
    const tris = far[0].geometry.getAttribute("position").count / 3;
    // a tent's far shape is a box and a roof: some 14 triangles; a tall yard thing 10
    expect(tris).toBeLessThan(300_000);
    expect(near.length).toBeLessThanOrEqual(60);
    // far from every skin nothing whole is drawn; at Old Vermeil's middle its town is
    const camera = new THREE.PerspectiveCamera();
    const visible = () => near.filter((o) => o.visible && (o as import("three").InstancedMesh).count > 0).length;
    camera.position.set(-333, 340, 382);
    far[0].onBeforeRender(null as never, null as never, camera, null as never, null as never, null as never);
    const fromFirstView = visible();
    camera.position.set(212, 114, 128);
    far[0].onBeforeRender(null as never, null as never, camera, null as never, null as never, null as never);
    const atVermeil = visible();
    expect(fromFirstView).toBe(0);
    expect(atVermeil).toBeGreaterThan(10);
    // the tents sway with the hide as cloth.ts does (audit A37): by the time and the added-up wind, never time * wind
    const swaysRight = (src: string) => src.includes("t*1.1+windT*1.6") && src.includes("uTime,uWindT,uWind") && !/\*\s*\(\s*1\.1\s*\+\s*wind/i.test(src);
    const mats = [far[0].material, ...near.map((o) => o.material)] as import("three").Material[];
    const shaderOf = (mat: import("three").Material) => {
      const sh = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      mat.onBeforeCompile(sh as never, null as never);
      return sh;
    };
    const swaying = mats.filter((mt) => (mt as import("three").MeshStandardMaterial).isMeshStandardMaterial).map(shaderOf);
    expect(swaying.length).toBeGreaterThan(1);
    for (const sh of swaying) {
      expect(swaysRight(sh.vertexShader)).toBe(true);
      expect("uWindT" in sh.uniforms).toBe(true);
    }
    // Planted fault: the old phase, the whole time times the wind
    expect(swaysRight(swaying[0].vertexShader.split("t*1.1+windT*1.6").join("t*(1.1+wind*1.6)"))).toBe(false);
    // no blank board (A28): the school's slate has its lesson in chalk, every letter drawn
    const { SIGNS } = await import("../src/zion/letters");
    const blank = (list: typeof SIGNS) => list.filter((x) => !x.text.trim() || x.runs < x.text.replace(/[^A-Za-z]/g, "").length);
    const slate = SIGNS.filter((x) => x.text === "TWO TUGS MEANS GLAD");
    expect(slate.length).toBeGreaterThan(0);
    expect(blank(slate)).toEqual([]);
    expect(blank([{ text: "TWO TUGS MEANS GLAD", runs: 0 }] as typeof SIGNS).length).toBe(1);
    // Planted fault: an eye that never moves away keeps the whole shapes everywhere it went (none here: it fills anew)
    camera.position.set(-333, 340, 382);
    far[0].onBeforeRender(null as never, null as never, camera, null as never, null as never, null as never);
    expect(visible()).toBe(0);
  }, 600_000);

  it("tell life its lanes, doors and places of work, all on open ground", () => {
    expect(m.TOWN_PLACES.length).toBe(36);
    const bad: string[] = [];
    for (const p of m.TOWN_PLACES) {
      if (!p.lanes.length || !p.doors.length || !p.works.length) bad.push(`${p.skin} has nothing`);
      for (const d of p.doors) if (!m.freeOnHide(p.skin, d.at[0], d.at[2])) bad.push(`${d.tent}'s door shut`);
      for (const w of p.works) if (!m.freeOnHide(p.skin, w.at[0], w.at[2])) bad.push(`${p.skin}: '${w.what}' at a shut place`);
    }
    expect(bad.slice(0, 8)).toEqual([]);
    // a walk from a gate to a door goes over open ground only
    const t = m.TOWN.vermeil;
    const d = m.TOWN_PLACES[0].doors[5];
    const walk = m.townRoute("vermeil", [t.gates[0].at[0], t.gates[0].at[2]], [d.at[0], d.at[2]]);
    // (pulled straight: as few points as the open ground allows, ending at the door)
    expect(walk && walk.length).toBeGreaterThanOrEqual(2);
    expect(Math.hypot(walk![walk!.length - 1][0] - d.at[0], walk![walk!.length - 1][2] - d.at[2])).toBeLessThan(0.8);
    expect(walk!.every((p) => m.freeOnHide("vermeil", p[0], p[2]))).toBe(true);
    // every door opens onto ground that leads to a lane, the square or the rim, over open ground only
    const shutDoors = (t: (typeof m.TOWNS)[number]) => {
      const g = t.grid;
      const N = g.n;
      const seen = new Uint8Array(N * N);
      const q: number[] = [];
      for (let c = 0; c < N * N; c++) if (g.l[c] === m.LANE || g.l[c] === m.SQUARE || g.l[c] === m.MARKET || g.l[c] === m.RIM) (seen[c] = 1), q.push(c);
      for (let h = 0; h < q.length; h++) {
        const [i, j] = [q[h] % N, Math.floor(q[h] / N)];
        for (const [a2, b2] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
          const e = b2 * N + a2;
          if (a2 < 0 || b2 < 0 || a2 >= N || b2 >= N || seen[e] || !m.walkableLabel(g.l[e])) continue;
          seen[e] = 1;
          q.push(e);
        }
      }
      return t.tents.filter((x) => !x.store).filter((x) => {
        const [i, j] = g.ij(x.door[0], x.door[2]);
        return !seen[j * N + i];
      }).map((x) => x.id);
    };
    expect(m.TOWNS.flatMap(shutDoors).slice(0, 8)).toEqual([]);
    // tents shut in by others all round (stores, their doors not given to life) are few
    const stores = m.TOWNS.reduce((a, t) => a + t.tents.filter((x) => x.store).length, 0);
    console.log("stores", stores, "of", m.TOWNS.reduce((a, t) => a + t.tents.length, 0));
    expect(stores).toBeLessThan(m.TOWNS.reduce((a, t) => a + t.tents.length, 0) * 0.05);
    // and a walk over a skin keeps to open ground the whole way, not only at its corners
    const openWalk = (pts: [number, number, number][]) =>
      pts.every((p, i) => {
        if (!i) return true;
        const q = pts[i - 1];
        const l = Math.hypot(p[0] - q[0], p[2] - q[2]);
        for (let k = 0; k <= l; k += 0.25) if (!m.freeOnHide("vermeil", q[0] + ((p[0] - q[0]) * k) / l, q[2] + ((p[2] - q[2]) * k) / l)) return false;
        return true;
      });
    for (const d2 of m.TOWN_PLACES[0].doors.slice(0, 40)) {
      const w = m.townRoute("vermeil", [t.gates[0].at[0], t.gates[0].at[2]], [d2.at[0], d2.at[2]]);
      if (w) expect(openWalk(w), `to ${d2.tent}`).toBe(true);
    }
    // Planted faults: a walk drawn straight through a tent; a door walled in by its yard's things.
    const x0 = t.tents[3];
    expect(openWalk([[x0.x - 6, 0, x0.z], [x0.x + 6, 0, x0.z]])).toBe(false);
    {
      const g = t.grid;
      const saved = g.l.slice();
      const x1 = t.tents.find((x) => !shutDoors({ ...t, tents: [x] }).length)!;
      g.disc(x1.door[0], x1.door[2], 2.2, (c) => void (g.l[c] !== m.TENTED && (g.l[c] = m.LOW)));
      g.disc(x1.door[0], x1.door[2], 0.4, (c) => void (g.l[c] = m.APRON));
      expect(shutDoors({ ...t, tents: [x1] })).toEqual([x1.id]);
      g.l.set(saved);
    }
    // Planted fault: a door in the middle of its own tent.
    const x = t.tents[3];
    expect(m.freeOnHide("vermeil", x.x, x.z)).toBe(false);
  }, 600_000);
});

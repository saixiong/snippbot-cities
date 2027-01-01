/**
 * The force field is one clear dome of glass (docs/SPEC_HIGH_SKERRY.md, section 8): light on it, and nothing else.
 * How it looks from all sides is measured in a browser (scripts/check-sky-field.mjs).
 */
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { BOLT, BRIGHT, Glass, WIDE } from "../src/sky/glass";
import { shader } from "./glsl";
import { AT, DESK, lit, looking, PHONE } from "./sky-glass-light";

const make = (small = false) =>
  new Glass(
    new THREE.Vector3(0, 15, -10),
    new THREE.Vector3(178, 150, 165),
    { sun: { value: new THREE.Vector3(0.5, 0.6, 0.6) }, night: { value: 0 } },
    [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, -99)),
    small,
  ).mesh;

describe("the dome of glass", () => {
  it("adds light and nothing else: no depth, no lines along its triangles, never so bright that it hides the city", () => {
    const m = make().material;
    expect(m.blending).toBe(THREE.AdditiveBlending);
    expect(m.depthWrite).toBe(false);
    expect(m.wireframe).toBe(false);
    expect(m.fragmentShader).not.toMatch(/bary|wire|fwidth/i);
    expect(BRIGHT).toBeLessThanOrEqual(0.5);
  });
  it("is dark but for one side: the light on it is far narrower than half the dome", () => {
    expect(WIDE.heart).toBeLessThan(WIDE.light);
    expect(WIDE.light).toBeLessThan(WIDE.sheen);
    expect(WIDE.sheen * 2).toBeLessThan(Math.PI / 2);
  });
  it("is one closed dome, with fewer triangles on a phone", () => {
    const [big, small] = [make(), make(true)].map(
      (m) => m.geometry.index!.count,
    );
    expect(small).toBeLessThan(big / 3);
  });
  it("lies on one whole side at rest, from every direction, and goes over only when the light is clearly on the other", () => {
    const at = new THREE.Vector3(0, 15, -10);
    const glass = new Glass(at, new THREE.Vector3(178, 150, 165), { sun: { value: new THREE.Vector3(0, 0.6, 0.8) }, night: { value: 0 } }, []);
    const side = () => glass.mesh.material.uniforms.uSide.value as number;
    const eye = (q: number) => new THREE.Vector3(at.x + Math.sin(q) * 470, 60, at.z + Math.cos(q) * 470);
    const seen = new Set<number>();
    for (let i = 0; i < 120; i++) {
      glass.side(eye((i / 120) * Math.PI * 2), 0);
      // which of the two is which the shader says: the test after this one asks it
      const to = Math.sin((i / 120) * Math.PI * 2);
      if (Math.abs(to) > 0.12) expect(side()).toBe(to > 0 ? 1 : 0);
      else expect(side() % 1).toBe(0);
      seen.add(side());
    }
    expect(seen.size).toBe(2);
    // a hand that trembles right before the light changes nothing
    glass.side(eye(0.3), 0);
    const was = side();
    for (let i = 0; i < 40; i++) glass.side(eye(i % 2 ? 0.05 : -0.05), 1 / 60), expect(side()).toBe(was);
    // over to the other side in about a second, never at once
    let [n, most, last] = [0, 0, side()];
    while (side() !== 1 - was && n < 200) glass.side(eye(-0.6), 1 / 60), (most = Math.max(most, Math.abs(side() - last))), (last = side()), n++;
    expect(n).toBeGreaterThan(30);
    expect(n).toBeLessThan(90);
    expect(most).toBeLessThan(0.05);
    glass.side(eye(0.6), 1 / 60, true);
    expect(side()).toBe(was);
  });
  it("goes over by the clock as the page draws it, picture by picture, and is there at once where less motion is asked for", () => {
    let now = 5000;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => now);
    try {
      const { glass, u } = lit(false, new THREE.Vector3(0, 0.6, 0.8));
      const camera = new THREE.PerspectiveCamera();
      const draw = (q: number, gap: number) => {
        now += gap * 1000;
        camera.position.set(AT.x + Math.sin(q) * 470, 60, AT.z + Math.cos(q) * 470);
        (glass.mesh.onBeforeRender as (...x: unknown[]) => void)(null, null, camera);
        return u.uSide.value as number;
      };
      for (const pictures of [60, 25, 12]) {
        for (let i = 0; i < 200; i++) draw(0.6, 1 / pictures);
        expect(u.uSide.value).toBe(1);
        let both = 0;
        for (let t = 0; t < 2; t += 1 / pictures) {
          const one = draw(-0.6, 1 / pictures);
          if (one > 0.1 && one < 0.9) both += 1 / pictures;
        }
        expect(u.uSide.value).toBe(0);
        expect(both).toBeGreaterThan(0.6);
        expect(both).toBeLessThan(0.9);
      }
      // the first picture after the page was away for a minute doesn't make it leap
      expect(draw(0.6, 60)).toBeLessThan(0.12);
      glass.calm = true;
      expect([draw(0.6, 0.02), draw(-0.6, 0.02), draw(0.6, 0.02)]).toEqual([1, 0, 1]);
    } finally {
      clock.mockRestore();
    }
  });
  it("lies on the side towards the sun or the moon, between the light and whoever looks, in both shaders; from every direction", () => {
    for (const small of [false, true])
      for (const sunAt of [0.6, 2.7, 4.4]) {
        const { glass, given, frag, at } = lit(small, new THREE.Vector3(Math.sin(sunAt) * 0.8, 0.6, Math.cos(sunAt) * 0.8));
        let sides = 0;
        for (let i = 0; i < 24; i++) {
          const q = (i / 24) * Math.PI * 2 + 0.05;
          const by = Math.atan2(Math.sin(sunAt - q), Math.cos(sunAt - q)); // from the eye round to the light, the short way
          if (Math.abs(Math.sin(by)) < 0.15) continue; // right before it or behind it either side would do
          const eye = new THREE.Vector3(AT.x + Math.sin(q) * 470, 60, AT.z + Math.cos(q) * 470);
          glass.side(eye, 0);
          frag.set({ ...given(), cameraPosition: eye.toArray(), vMost: [3, 3], vThin: 1, vBack: 1 });
          let [towards, away] = [0, 0];
          for (let a = -1.5; a <= 1.5; a += 0.02) {
            const g = at(new THREE.Vector3(Math.sin(q + a), 0.3, Math.cos(q + a)));
            if (a * by > 0) towards += g;
            else away += g;
          }
          expect(towards, JSON.stringify({ small, sunAt, q })).toBeGreaterThan(0.5);
          expect(away).toBeLessThan(towards * 0.02);
          sides |= by > 0 ? 1 : 2;
        }
        expect(sides).toBe(3);
      }
  });
  it("is in the picture, whole, from every direction: also in a phone's narrow one, and beside the panel", () => {
    for (const [small, page, ways] of [[true, PHONE, [[620, 0.1], [620, 0.3], [430, 0.3]]], [false, DESK, [[470, 0.06], [470, 0.4]]], [false, { w: 780, h: 800 }, [[470, 0.1]]]] as const) {
      const it = lit(small);
      let [nearest, where] = [1, ""];
      for (const [far, pitch] of ways)
        for (let i = 0; i < 12; i++) {
          const row = looking(it, page, { yaw: (i / 12) * Math.PI * 2, pitch, far });
          for (const y of [0.35, 0.5, 0.65, 0.8]) {
            const g = row(y, 3);
            const at = g.indexOf(Math.max(...g));
            expect(g[at]).toBeGreaterThan(0.02);
            const off = (Math.min(at, g.length - 1 - at) + 0.5) / g.length;
            if (off < nearest) [nearest, where] = [off, JSON.stringify({ small, far, pitch, i, y })];
          }
        }
      // of the picture's width from its side; it was 0.004 on a phone, and nearer by it lay outside
      expect(nearest, where).toBeGreaterThan(0.03);
    }
  });
  it("lightning lights it up round where it struck, four at once brighter than the glint ever is, and is gone after a moment", () => {
    for (const small of [false, true]) {
      const { u, given, frag, at } = lit(small);
      const eye = [AT.x, 60, AT.z + 470];
      const [struck, beside] = [new THREE.Vector3(-0.3, 0.45, 0.8), new THREE.Vector3(0.75, 0.45, -0.3)].map((x) => x.normalize());
      const seen = (dir: THREE.Vector3, ago: number) => {
        (u.uHits.value as THREE.Vector4[])[0].set(struck.x * 178, struck.y * 150, struck.z * 165, 50 - ago);
        u.uTime.value = 50;
        frag.set({ ...given(), cameraPosition: eye, vMost: [3, 3], vThin: 1, vBack: 1 });
        return at(dir);
      };
      const [none, now, soon, gone] = [9, 0.02, 0.8, 2.6].map((ago) => seen(struck, ago));
      expect(now, JSON.stringify({ small, none, now, soon, gone })).toBeGreaterThan(Math.max(none + 0.05, 0.1));
      expect(now).toBeLessThan(BOLT);
      expect(none).toBeLessThan(BRIGHT);
      expect(soon).toBeLessThan(now * 0.5 + none);
      expect(gone).toBe(none);
      expect(seen(beside, 0.02)).toBeCloseTo(seen(beside, 9), 2);
      // four at one place are no brighter than that either, though brighter than any glint
      for (const h of u.uHits.value as THREE.Vector4[]) h.copy((u.uHits.value as THREE.Vector4[])[0]).setW(49.99);
      frag.set({ ...given(), cameraPosition: eye, vMost: [3, 3], vThin: 1, vBack: 1 });
      expect(at(struck)).toBeGreaterThan(BRIGHT);
      expect(at(struck)).toBeLessThan(BOLT);
    }
  });
  it("has no lone point of light at its rim: what the light goes by is taken inside the glass, never beyond its edge", () => {
    // (a phone draws the rim's pixels from places in them where there is no glass; seen in a real browser: scripts/check-sky-field.mjs)
    const { vertexShader, fragmentShader } = lit(false).glass.mesh.material;
    for (const s of [vertexShader, fragmentShader]) expect(s).toMatch(/centroid varying vec3 vDir,\s*vW;/);
  });
  it("is there from top to bottom with little charge too: only its colour is another", () => {
    for (const [small, page, far] of [[true, PHONE, 620], [false, DESK, 470]] as const)
      for (const yaw of [0.3, 1.9, 3.4, 5]) {
        const it = lit(small);
        const peaks = (charge: number) => {
          it.u.uCharge.value = charge;
          const row = looking(it, page, { yaw, pitch: 0.1, far });
          return [0.25, 0.4, 0.55, 0.7, 0.85].map((y) => Math.max(...row(y, 3)));
        };
        const [full, little] = [peaks(0.64), peaks(0.06)];
        for (const [i, g] of little.entries()) expect(g, JSON.stringify({ small, yaw, full, little })).toBeGreaterThan(Math.max(0.02, full[i] * 0.7));
      }
  });
  it("on a phone the shard a point is in, and how near its border is, come out the same from eight cells as from all; planted: with more spread, or other cells, they don't", () => {
    const { fragmentShader, defines } = make(true).material;
    // The shader's own `shard`, asked where its `main` asks it. All the cells: the same shader without FEW.
    const where = fragmentShader.match(/ s=shard\((.*)\);/)![1];
    const { FEW, FROM, ...rest } = defines!;
    expect([FEW, FROM]).toEqual(["", 0]);
    const missed = (text: string, spread = rest.SPREAD, points = 6000) => {
      const [few, all] = [{ FEW, FROM }, { FROM: -1 }].map((more) => shader(`${text}\nvec4 there(vec3 dir){ return shard(${where}); }`, { ...rest, ...more, SPREAD: spread }));
      let n = 0;
      for (let i = 0; i < points; i++) {
        const [q, y] = [i * 2.39996, 1 - (2 * (i + 0.5)) / points];
        const r = Math.sqrt(1 - y * y);
        const dir = [r * Math.cos(q), y, r * Math.sin(q)];
        const [a, z] = [few, all].map((x) => x.call("there", dir) as number[]);
        // (right on a border either of the two is right: there a shard is like its neighbour)
        if (Math.abs(a[3] - z[3]) > 1e-3 || [0, 1, 2].some((k) => Math.abs(a[k] - z[k]) * z[3] > 1e-3)) n++;
      }
      return n;
    };
    expect(missed(fragmentShader, rest.SPREAD, 20000)).toBe(0);
    expect(missed(fragmentShader, "0.9")).toBeGreaterThan(20);
    expect(fragmentShader).toContain("floor(p-.5)");
    expect(missed(fragmentShader.replace("floor(p-.5)", "floor(p)"))).toBeGreaterThan(20);
  });
});

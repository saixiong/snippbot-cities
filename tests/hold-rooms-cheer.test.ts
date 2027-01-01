/**
 * Lane rooms, review 9: in the Pit nobody cheers with the fists before the face. Every way to cheer keeps the face free
 * and has a hand up by the head or above it; there are five ways and more, the watchers use them all, and no two
 * neighbours cheer alike. The face check is shown to fail on the street's own "cheer" (both fists at the face's height).
 */
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { BODY, bodyGeometry, type Dress, type Look } from "../src/hold/figure";
import { Kit, type Stuff } from "../src/hold/kit";
import type { Folk } from "../src/hold/land";
import { places } from "../src/hold/places";
import { shapeOf } from "../src/hold/register";
import { CHEER_WAYS, CHEERS, cheerGeometry, faceFault, POINT } from "../src/hold/rooms/cheer";
import { castOf, layoutOf, type Person } from "../src/hold/rooms/pit";
import type { Stuffs } from "../src/hold/stuff";

const FOLKS: Folk[] = ["human", "dwarf", "gnome", "elf"];
const DRESSES: Dress[] = ["coat", "work", "ride", "apron", "fur", "royal", "fight"];
const ARMS = new Set([3, 4, 6, 7]);
/**
 * Which points are arms: those the plain standing body hangs at the shoulders (a held arm may be marked as the body),
 * without the shoulder itself (a guard's or a lord's steel ball sits there whatever the arm does).
 */
const armsOf = (l: Look, coarse = false) => {
  const g = bodyGeometry({ ...l, load: "none", pose: "stand" }, coarse);
  const [h, p] = [g.getAttribute("hinge"), g.getAttribute("position")];
  const out = Array.from({ length: h.count }, () => false);
  for (const limb of [3, 4]) {
    const mine = Array.from({ length: h.count }, (_, i) => i).filter((i) => Math.round(h.getX(i)) === limb);
    const ys = mine.map((i) => p.getY(i));
    const top = Math.max(...ys);
    const low = Math.min(...ys);
    const at = (pick: (y: number) => boolean) => {
      const m = new THREE.Vector3();
      const sel = mine.filter((i) => pick(p.getY(i)));
      for (const i of sel) m.add(new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)));
      return m.divideScalar(sel.length);
    };
    const S = at((y) => y > top - 0.03);
    const long = S.distanceTo(at((y) => y < low + 0.03));
    for (const i of mine) out[i] = Math.hypot(p.getX(i) - S.x, p.getY(i) - S.y, p.getZ(i) - S.z) > long * 0.3;
  }
  return out;
};
/** What is wrong with how a body holds its arms: an arm before the face or through the head, or no hand up by the head. */
function armFaults(g: THREE.BufferGeometry, folk: Folk, arms?: boolean[]): string[] {
  const b = BODY[folk];
  const eyes = b.high - b.head * 2.1 + b.head * 1.1;
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const hinge = g.getAttribute("hinge") as THREE.BufferAttribute;
  const out: string[] = [];
  let top = -1;
  const n = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    if (arms ? !arms[i] : !ARMS.has(Math.round(hinge.getX(i)))) continue;
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    top = Math.max(top, y);
    n[faceFault(folk, x, y, z)]++;
  }
  if (n[1]) out.push(`${n[1]} points of an arm before the face`);
  if (n[2]) out.push(`${n[2]} points of an arm through the head`);
  if (top < eyes) out.push(`no hand up by the head (highest ${top.toFixed(2)}, eyes ${eyes.toFixed(2)})`);
  return out;
}

describe("ways to cheer", () => {
  it("are five and more, and every one keeps the face free with a hand up, for every people and dress, near and far", () => {
    expect(CHEER_WAYS.length).toBeGreaterThanOrEqual(5);
    expect(new Set(CHEERS.map((c) => c.name)).size).toBe(CHEERS.length);
    const faults: string[] = [];
    for (const [k, c] of CHEERS.entries())
      for (const folk of FOLKS)
        for (const dress of DRESSES)
          for (const coarse of [false, true]) {
            const l: Look = { folk, dress, load: "none", tone: k % 2, pose: "stand" };
            for (const f of armFaults(cheerGeometry(l, c, coarse), folk, armsOf(l, coarse))) faults.push(`${c.name} ${folk} ${dress}${coarse ? " far" : ""}: ${f}`);
          }
    expect(faults).toEqual([]);
  });
  it("turn only the arms: the same triangles as the plain standing body, body and head where they were", () => {
    const l: Look = { folk: "dwarf", dress: "coat", load: "none", tone: 1, pose: "stand" };
    const plain = bodyGeometry(l);
    const g = cheerGeometry(l, CHEERS[0]);
    const [a, b] = [plain.getAttribute("position"), g.getAttribute("position")];
    const h = plain.getAttribute("hinge");
    expect(b.count).toBe(a.count);
    let moved = 0;
    for (let i = 0; i < a.count; i++) {
      const d = Math.hypot(a.getX(i) - b.getX(i), a.getY(i) - b.getY(i), a.getZ(i) - b.getZ(i));
      if (ARMS.has(Math.round(h.getX(i)))) moved += d > 0.01 ? 1 : 0;
      else expect(d).toBe(0);
    }
    expect(moved).toBeGreaterThan(10);
  });
  it("planted fault: the street's own cheer, both fists at the face's height, is caught", () => {
    const bad = FOLKS.flatMap((folk) => armFaults(bodyGeometry({ folk, dress: "coat", load: "cheer", tone: 0, pose: "stand" }), folk));
    expect(bad.some((f) => f.includes("before the face"))).toBe(true);
    // And arms that hang are caught as no hand up.
    expect(armFaults(bodyGeometry({ folk: "human", dress: "coat", load: "none", tone: 0, pose: "stand" }), "human").some((f) => f.startsWith("no hand up"))).toBe(true);
  });
});

describe("the Pit's watchers cheer", () => {
  let cast: Person[];
  const plain = new Proxy({}, { get: () => new THREE.MeshBasicMaterial() }) as Stuffs;
  beforeAll(() => {
    const k = new Kit();
    places(k);
    const big = k.meshes(plain);
    const shape = shapeOf({ pieces: k.pieces, doors: k.doors, geo: new Map(big.children.map((m) => [m.userData.stuff as Stuff, (m as THREE.Mesh).geometry])) }, "arena")!;
    cast = castOf(layoutOf(shape.body));
  });
  /** Ways used by the watchers, and pairs of neighbours on a row who cheer alike. */
  const survey = (people: Person[]) => {
    const w = people.filter((p) => p.job === "watch");
    const used = new Map<number, number>();
    for (const p of w) used.set(p.looks[2].cheer!, (used.get(p.looks[2].cheer!) ?? 0) + 1);
    let alike = 0;
    for (let i = 1; i < w.length; i++) if (w[i].group === w[i - 1].group && w[i].looks[2].cheer === w[i - 1].looks[2].cheer) alike++;
    return { used, alike, w };
  };
  it("in every way there is, none of them before the face, and no two neighbours alike; pointing has its own way", () => {
    const { used, alike, w } = survey(cast);
    expect(w.length).toBeGreaterThan(250);
    expect([...used.keys()].sort()).toEqual([...CHEER_WAYS].sort());
    // Each way by at least one in twelve, so none is a rarity.
    for (const n of used.values()) expect(n).toBeGreaterThan(w.length / (CHEER_WAYS.length * 2.5));
    expect(alike).toBe(0);
    expect(w.every((p) => p.looks[2].load !== "cheer" && p.looks[3].cheer === POINT)).toBe(true);
    // Lord, caller and fighters cheer too, faces free.
    expect(cast.filter((p) => p.job !== "watch").every((p) => p.looks[2].cheer !== undefined && p.looks[2].load !== "cheer")).toBe(true);
  });
  it("keep the crowd's store small: the ways add bodies of the street's coarse kind only, under 300 shapes and 480,000 corners", () => {
    const keys = new Map<string, Look & { cheer?: number }>();
    for (const p of cast) for (const l of p.looks) keys.set(`${l.folk} ${l.dress} ${l.load} ${l.tone % 4} ${l.pose} ${l.cheer ?? ""}`, l);
    let corners = 0;
    for (const l of keys.values()) for (const coarse of [true, true]) corners += (l.cheer === undefined ? bodyGeometry(l, coarse) : cheerGeometry(l, CHEERS[l.cheer], coarse)).getAttribute("position").count;
    console.log(`Pit crowd: ${keys.size} shapes, ${corners} corners`);
    expect(keys.size).toBeLessThan(300);
    expect(corners).toBeLessThan(480_000);
  });
  it("planted fault: everybody cheering the same way is caught as neighbours alike", () => {
    const same = cast.map((p) => ({ ...p, looks: p.looks.map((l, i) => (i === 2 ? { ...l, cheer: 0 } : l)) }));
    expect(survey(same).alike).toBeGreaterThan(50);
  });
});

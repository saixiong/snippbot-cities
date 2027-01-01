/**
 * Every building and place one can open, and the triangles it is drawn with, in its own frame. The rooms
 * (`./rooms`) take their walls, floors, doors and windows from here, so what one sees outside is what one stands
 * in. Nothing here draws, and the ids stay the same as long as a building stands where it stood.
 */
import * as THREE from "three";
import { footOf, houseFloors, houseOn, landmarkFloors, LANDMARKS, LOTS, type House } from "./plan";
import { SPOT, SPOTS, type Folk } from "./land";
import { KEEPS } from "./keeps";
import { RAD } from "./base";
import type { Kit, Piece, Stuff } from "./kit";
import { Body, type Soup } from "./shape";

export const TIER_NAMES = ["Northfoot", "Northleg", "Northbod", "Northhead"] as const;
const SHORT = ["foot", "leg", "bod", "head"] as const;

export interface Building {
  /** `foot-12-m40` for a house (tier, then x and z rounded, m for minus), the place's own id for a place */
  id: string;
  kind: "house" | "landmark" | "place";
  tier: 0 | 1 | 2 | 3;
  folk: Folk;
  /** where its foot is in the world, and which way its front looks (+z of its own frame turned by `face`) */
  x: number;
  y: number;
  z: number;
  face: number;
  /** width along its own x, depth along its own z, height over its foot */
  w: number;
  d: number;
  high: number;
  /** how many floors the windows outside say it has */
  floors: number;
  /** houses only: how it was built, from the same numbers that draw it */
  house?: House;
}

const name = (tier: number, x: number, z: number) =>
  `${SHORT[tier]}-${Math.round(x)}-${Math.round(z)}`.replace(/--/g, "-m");

/** The id of a lot or landmark, for `Kit.own`. */
const ID_OF = new Map<object, string>();
export const idOf = (lot: object) => ID_OF.get(lot)!;
export const BUILDINGS: readonly Building[] = (() => {
  const out: Building[] = [];
  const used = new Set<string>();
  const own = (b: Building, of?: object) => {
    let id = b.id;
    for (let n = 2; used.has(id); n++) id = `${b.id}.${n}`;
    used.add(id);
    out.push({ ...b, id });
    if (of) ID_OF.set(of, id);
  };
  for (const l of LANDMARKS)
    own({ id: name(l.tier, l.x, l.z), kind: "landmark", tier: l.tier, folk: l.folk, x: l.x, y: footOf(l), z: l.z, face: l.face, w: l.w, d: l.d, high: l.high, floors: landmarkFloors(l) }, l);
  for (const l of LOTS) {
    const h = houseOn(l);
    own({ id: name(l.tier, l.x, l.z), kind: "house", tier: l.tier, folk: l.folk, x: l.x, y: h.y, z: l.z, face: l.face, w: l.w, d: l.d, high: h.high, floors: houseFloors(h), house: h }, l);
  }
  for (const s of SPOTS)
    own({ id: s.id, kind: "place", tier: s.tier, folk: s.folk, x: s.x, y: s.y, z: s.z, face: s.face, w: s.room * 2, d: s.room * 2, high: s.tall, floors: 0 });
  // The castle's six towers, each its own.
  for (const t of KEEPS) {
    const c = SPOT.castle;
    const a = t.turn * RAD;
    own({ id: `castle-${t.id}`, kind: "place", tier: 3, folk: "human", x: c.x + Math.sin(a) * t.from, y: c.y, z: c.z + Math.cos(a) * t.from, face: a, w: t.r * 2, d: t.r * 2, high: t.high + 3.6, floors: 0 });
  }
  return out;
})();
export const BUILDING: ReadonlyMap<string, Building> = new Map(BUILDINGS.map((b) => [b.id, b]));

export interface Door {
  /** in the building's own frame: foot y 0, front to +z */
  x: number;
  y: number;
  z: number;
  /** which way it opens out, in its own frame */
  face: number;
  w: number;
  h: number;
  /** 1 humans, 2 dwarves, 3 gnomes, 4 snow elves: who it was made for */
  folk: number;
}
export interface Shape {
  building: Building;
  /** its triangles, by stuff, in its own frame; `win` says where windows are */
  body: Body;
  doors: Door[];
}

/** What `World` keeps of its drawing (`world.drawn`): who owns which triangles, the doors, the big meshes. */
export interface Drawn {
  pieces: readonly Piece[];
  doors: Kit["doors"];
  geo: ReadonlyMap<Stuff, THREE.BufferGeometry>;
}
/**
 * A building's own triangles and doors, moved into its own frame. `city()`, `castle()`, `spires()` and `places()`
 * give each piece its building's id.
 */
export function shapeOf(kit: Drawn, id: string): Shape | null {
  const b = BUILDING.get(id);
  const mine: Piece[] = kit.pieces.filter((p) => p.id === id);
  if (!b || !mine.length) return null;
  const piece = { runs: mine.flatMap((p) => p.runs), doors: mine.flatMap((p) => kit.doors.slice(...p.doors)) };
  const back = new THREE.Matrix4().makeRotationY(b.face).setPosition(b.x, b.y, b.z).invert();
  const v = new THREE.Vector3();
  const soups: Soup[] = piece.runs.map(({ stuff, from, to }) => {
    const g = kit.geo.get(stuff)!;
    const p = { pos: g.attributes.position.array, nor: g.attributes.normal.array, col: g.attributes.color.array, win: g.attributes.win?.array };
    const pos = new Float32Array((to - from) * 3);
    const nor = new Float32Array((to - from) * 3);
    const col = new Float32Array((to - from) * 3);
    const win = new Float32Array((to - from) * 4);
    const turn = new THREE.Matrix3().setFromMatrix4(back);
    for (let i = 0; i < to - from; i++) {
      const j = (from + i) * 3;
      v.set(p.pos[j], p.pos[j + 1], p.pos[j + 2]).applyMatrix4(back).toArray(pos, i * 3);
      v.set(p.nor[j], p.nor[j + 1], p.nor[j + 2]).applyMatrix3(turn).toArray(nor, i * 3);
      for (let c = 0; c < 3; c++) col[i * 3 + c] = p.col[j + c];
      if (p.win) for (let c = 0; c < 4; c++) win[i * 4 + c] = p.win[(from + i) * 4 + c];
    }
    return { stuff: stuff as Stuff, pos, nor, col, win };
  });
  const doors = piece.doors.map((d): Door => {
    v.set(...d.at).applyMatrix4(back);
    return { x: v.x, y: v.y, z: v.z, face: d.face - b.face, w: d.w, h: d.h, folk: d.folk };
  });
  return { building: b, body: new Body(soups), doors };
}

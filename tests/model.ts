/** The models of the city as the tests need them: each building's own part of the drawing, from its foot. */
import * as THREE from "three";
import { piecesOf } from "../src/sky/alone";
import { castle, houses, nobles, rock, wall } from "../src/sky/city";
import { Kit } from "../src/sky/kit";
import { levelsOf } from "../src/sky/levels";
import { SPOT, SPOTS } from "../src/sky/plan";
import { BUILDING, BUILDINGS } from "../src/sky/register";
import { Body, type Soup } from "../src/sky/shape";
import type { Stuffs } from "../src/sky/stuff";
import { around, wonders } from "../src/sky/wonders";
import trades from "../server/cities/data/skerry_trades.json";

export const mats = new Proxy({} as Stuffs, {
  get: () => new THREE.MeshBasicMaterial(),
});
const k = new Kit();
for (const draw of [rock, houses, wall, nobles, castle]) draw(k);
const special = wonders(k, mats);
around(k, mats);
export const drawn = { k, own: piecesOf(k.pieces) };
export const IDS = [...SPOTS, ...BUILDINGS].map((x) => x.id);

export const ROLE: Record<string, string> = {};
for (const [role, line] of Object.entries(trades.roles))
  for (const one of (line as string).split("|")) ROLE[one.split("=")[0]] = role;
/** What the city's server says of a building: its trade, and the part it plays. */
export const asked = (id: string) => ({
  ...{
    id,
    name: BUILDING[id]?.name ?? id,
    kind: BUILDING[id]?.kind ?? "place",
  },
  role: BUILDING[id] ? ROLE[BUILDING[id].kind] : id,
});

const made = new Map<string, Body>();
export function bodyOf(id: string): Body {
  const known = made.get(id);
  if (known) return known;
  const b = BUILDING[id] ?? SPOT[id];
  const [c, s] = [Math.cos(b.face), Math.sin(b.face)];
  const home = ([x, y, z]: number[]) => {
    const [p, q, r] = [x - b.x, y - b.y, z - b.z];
    return [c * p - s * r, q, s * p + c * r];
  };
  const soups: Soup[] = drawn.own.get(id)!.runs.map(({ stuff, from, to }) => {
    const p = k.parts.get(stuff)!;
    const pos = new Float32Array((to - from) * 3);
    for (let i = from; i < to; i++)
      pos.set(home(p.pos.slice(i * 3, i * 3 + 3)), (i - from) * 3);
    const part = (a: number[], n: number) =>
      new Float32Array(a.slice(from * n, to * n));
    return {
      ...{ stuff, pos, nor: part(p.nor, 3), col: part(p.col, 3) },
      win: part(p.win, 4),
    };
  });
  // What turns is a part of it, too: whole floors do in two of the places.
  for (const m of special.moving.filter((m) => m.of === id)) {
    m.group.updateMatrixWorld(true);
    m.group.traverse((o) => {
      const at = (o as THREE.Mesh).geometry?.getAttribute("position");
      if (!at) return;
      const v = new THREE.Vector3();
      const pos = new Float32Array(at.count * 3);
      for (let i = 0; i < at.count; i++) {
        v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
        pos.set(home(v.toArray()), i * 3);
      }
      soups.push({ stuff: o.userData.stuff, pos, nor: pos, col: pos });
    });
  }
  const body = new Body(soups);
  made.set(id, body);
  return body;
}
export const levels = (id: string) => levelsOf(id, bodyOf(id));

/**
 * From a building's id to its rooms, without drawing anything on a screen: its shape from the city's own triangles,
 * its floors, what each is for, and the furnished inside. The live view (`index.ts`) and the checks (`checks.ts`) both
 * come through here, so what is checked is what is shown.
 */
import { shapeOf, type Building, type Drawn, type Shape } from "../register";
import type { Stuffs } from "../stuff";
import { guestsOf, Inside } from "./inside";
import { levelsOf, type Level } from "./levels";
import { placeFloors, placeRoom } from "./places";
import { peopleAt } from "./folk";
import { floorsOf, roleOf, type FloorKind, type Role } from "./roles";

export interface Prepared {
  b: Building;
  shape: Shape;
  role: Role;
  kinds: FloorKind[];
  levels: Level[];
  inside: Inside;
  top: number;
}
export function prepare(drawn: Drawn, id: string, stuffs: Stuffs): Prepared {
  const shape = shapeOf(drawn, id);
  if (!shape) throw new Error(`no building ${id}`);
  const b = shape.building;
  const role = b.kind === "place" ? placeRoom(b) : roleOf(b);
  const levels = levelsOf(b, shape.body).filter((l) => l.loops.length);
  if (!levels.length) throw new Error(`${id}: no floor has walls round it`);
  const named = b.kind === "place" ? placeFloors(b, levels.length) : null;
  const kinds: FloorKind[] = named?.kinds ?? floorsOf(b, role).slice(0, levels.length);
  while (kinds.length < levels.length) kinds.push("store");
  const inside = new Inside(b, role, kinds, levels, stuffs, named?.names);
  inside.doors = shape.doors.map((d) => ({ x: d.x, z: d.z, face: d.face }));
  let top = 0;
  shape.body.tops.forEach((t) => (top = Math.max(top, t)));
  return { b, shape, role, kinds, levels, inside, top };
}
/** Who is in it at an hour, once all its floors are made. */
export const peopleIn = (p: Prepared, hour: number) =>
  peopleAt(
    p.b.id,
    p.role,
    p.b.folk,
    p.b.tier,
    p.inside.storeys.map((s) => ({ kind: s.kind, spots: s.spots })),
    guestsOf(p.b.folk, p.b.tier),
    hour,
  );

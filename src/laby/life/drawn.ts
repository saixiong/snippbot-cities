/**
 * The drawn ground without a page: the drawing's own sums are run once into its sheets of triangles, as the world
 * does, and `drawnGround` is built from them. For tests and the audit, which measure feet against what is drawn.
 */
import { Grow, Lamps } from "../mesh";
import type { Leaves } from "../leaves";
import { ground } from "../ground";
import { anwe, elders } from "../tree";
import { greatCaps, lesserCaps } from "../caps";
import { hourWays, roads } from "../roads";
import { hollows } from "../hollow-grown";
import { swings } from "../swings-grown";
import { vines } from "../vines";
import { homes } from "../dwell";
import { decks } from "../decks";
import { places } from "../places";
import { buildGround, groundReady, type Tris } from "./ground";
import { market } from "./market";

/** A stand-in for the leaves: they are not ground, and nothing here is drawn. */
const stub = new Proxy({ tufts: [], mirror: [] }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => {}) }) as unknown as Leaves;

export const bakeGroundFromDrawing = () => {
  if (groundReady()) return;
  const [g, fine, hours, lamps] = [new Grow(), new Grow(62), new Grow(125), new Lamps()];
  ground(g, stub);
  anwe(g, stub);
  elders(g, stub);
  greatCaps(g);
  lesserCaps(g);
  roads(g, fine, stub);
  hollows(g, fine, stub, lamps);
  swings(g, fine, stub, lamps);
  hourWays(hours, lamps);
  vines(g, fine, stub);
  homes(g, fine, stub, lamps);
  decks(g, fine, stub, lamps);
  places(g, fine, stub, lamps);
  // the Moonmarket's stalls, as the life lane grows them when the city has not
  market(g, fine, stub, lamps);
  const sources: Tris[] = [];
  for (const gr of [g, fine, hours])
    for (const c of gr.chunks.values()) sources.push({ pos: c.pos.done, idx: c.idx.done, tint: c.col.done });
  return buildGround(sources);
};

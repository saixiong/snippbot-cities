/** Who stays in one place out of doors, and what they do there: at a stall, a hearth, a wheel, a table, a gate. */
import { choose, dice, type P3 } from "./base";
import type { Dress, Load, Look } from "./figure";
import { BASE, edge, floorOf, on, radial, SPOT, WALL, type Folk } from "./land";
import { GATES, TOWERS } from "./plan";
import { liftSpot } from "./lift";
import { LENS } from "./castle";
import { DECKS, LENS_RING, TABLES } from "./upper";

export interface Post {
  id: string;
  /** the place it belongs to, and with what it turns when it stands on something that goes round */
  place: string;
  on?: string;
  /** in the place's own directions when it turns, else in the world; for whoever sits, the top of the seat */
  p: P3;
  face: number;
  look: Look;
  does: string;
  /** how hard one works with one's hands, and whether one walks where one is, as in a wheel */
  work: number;
  step: number;
  /** how fast, in radians a second */
  pace: number;
  hours: [number, number];
}
type Row = [
  right: number, up: number, out: number, face: number, folk: Folk, dress: Dress, load: Load, does: string,
  more?: { work?: number; step?: number; pace?: number; pose?: Look["pose"]; on?: string; hours?: [number, number] },
];
const sit = { pose: "sit" as const };
const busy = { work: 1, pace: 4 };
const slow = { work: 0.6, pace: 2.2 };
const F: readonly Folk[] = ["human", "dwarf", "gnome", "elf"];
const ringOf = (n: number, r: number, x: number, z: number, f: (i: number, a: number) => Row | null, from = 0): Row[] =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * Math.PI * 2;
    const q = f(i, a);
    return q && ([x + Math.sin(a) * r + q[0], q[1], z + Math.cos(a) * r + q[2], q[3], q[4], q[5], q[6], q[7], q[8]] as Row);
  }).filter((q): q is Row => !!q);
const deg = (a: number) => (a * 180) / Math.PI;
const AT: Record<string, readonly Row[]> = {
  yard: [
    [-1.4, 0, 3.4, 200, "human", "work", "sack", "hangs sacks on the rope that goes up to the hay loft", slow],
    [-4.6, 3.84, 1.9, 100, "gnome", "work", "rope", "takes the sacks off the rope", busy],
    [5.3, 0, -2.6, 90, "human", "apron", "broom", "brushes snow out of a mammoth's coat", busy],
    [-5.4, 0, 4.4, 0, "elf", "work", "yoke", "fills the trough with warm water"],
    [5.6, 0, 3.4, 60, "dwarf", "work", "none", "counts barrels before they go on a mammoth"],
    [0, 0, -3.6, 0, "human", "work", "papers", "writes down which mammoth goes where"],
    [-6, 0, -2.8, -90, "dwarf", "work", "rake", "forks hay into the racks", busy],
  ],
  market: [
    // Behind each stall somebody who sells, and before every second one somebody who looks.
    ...[[4.6, 7, 0.5], [6.9, 10, 0.2]].flatMap(([r, n, off]) =>
      ringOf(n, 1, 0, 0.6, (i, a) => {
        const [x, z] = [Math.sin(a) * r, 0.6 + Math.cos(a) * r];
        if (z < -2.6 || (Math.abs(x) < 1.6 && z > 2)) return null;
        // The table is .7 deep; whoever sells stands on its low side.
        const s = r < 5 ? -1 : 1;
        const o = r + s * 0.78 - 1;
        return [Math.sin(a) * o, 0, Math.cos(a) * o, deg(a) + (s > 0 ? 180 : 0), choose(F, i * 3 + r), "work", "none", choose(["sells turnips and frost apples", "sells river trout", "sells wool by the yard", "sells pots", "sells black bread", "sells chips of crystal to warm a bed"], i + Math.round(r))] as Row;
      }, off),
    ),
    // Round the hot well: some fill buckets, some warm their hands, some only talk.
    ...ringOf(8, 2.4, 0, 0.6, (i, a) => [0, 0, 0, deg(a) + 180, choose(F, i + 1), i % 3 ? "work" : "fur", choose(["yoke", "basket", "bucket", "cup", "pot"] as Load[], i), choose(["warms cold hands at the hot well", "fills a bucket at the hot well", "waits a turn at the hot well", "tells the news of the mines at the well"], i), i % 2 ? slow : undefined]),
    [-4.4, 0, -3.2, 180, "dwarf", "coat", "papers", "reads the great scales out loud"],
    // Knots of three in the open end of the square, facing each other: they bargain, gossip and show what they bought.
    ...[[0, 4.3], [0.1, 6.3], [4.7, -3.3], [2.0, -3.2], [-1.6, -3.1]].flatMap(([x, z], k) =>
      [0, 1, 2].map((i): Row => {
        const a = (i / 3) * Math.PI * 2 + k;
        return [x + Math.sin(a) * 0.55, 0, z + Math.cos(a) * 0.55, deg(a) + 180, choose(F, k * 3 + i), choose(["coat", "fur", "work"] as Dress[], k + i), choose(["basket", "none", "bread", "hides", "cup", "satchel"] as Load[], k * 2 + i), choose(["bargains over a bolt of wool", "shows off a new fur hat", "argues the price of coal", "hears who won at the Pit", "counts out coppers"], k + i)];
      }),
    ),
  ],
  ribhall: [
    [-6, 0.26, -1.2, 90, "dwarf", "work", "cup", "has a mug of hot mead under the ribs", { ...sit, hours: [10, 27] }],
    [-6, 0.26, 0, 90, "human", "work", "cup", "tells how the first mammoth was found", { ...sit, hours: [10, 27] }],
    [6, 0.26, -1.2, -90, "human", "mine", "cup", "has a mug of hot mead under the ribs", { ...sit, hours: [10, 27] }],
    [6, 0.26, 0, -90, "elf", "work", "cup", "plays for a bowl of soup", { ...sit, hours: [10, 27] }],
    [2.6, 0, 7, 0, "gnome", "apron", "tray", "carries mugs out to the benches", { hours: [10, 27] }],
    [-2.5, 0, 6.9, 20, "human", "apron", "broom", "keeps the step dry", slow],
  ],
  smithy: [
    [5.4, 0.38, 2.2, 0, "dwarf", "work", "none", "walks in the wheel that lifts the hammers", { step: 0.9, pace: 3.4 }],
    [-1.62, 0, 0.05, 180, "dwarf", "apron", "hammer", "turns a horseshoe for a mammoth under the hammer", busy],
    [0.9, 0, -0.15, 220, "dwarf", "apron", "hammer", "draws out a bar", busy],
    [2.6, 0, -0.5, 230, "human", "apron", "hammer", "makes nails", busy],
    [-3.6, 0, -0.9, 180, "dwarf", "apron", "rake", "feeds the hearth", slow],
    [-4.4, 0, 2.1, 0, "human", "apron", "rope", "cools a blade in the trough", slow],
    [0.4, 0, 4.6, 180, "gnome", "apron", "tools", "looks for the one with a crack"],
    [-6, 0, 2.9, 200, "human", "work", "sack", "brings charcoal"],
  ],
  sorting: [
    ...[0, 1, 2, 3, 4].map((i): Row => [-6.6 + i * 1.72, 0, 6.2 + Math.sin(i * 1.2) * 0.5, 180, choose(F, i * 3 + 1), "mine", i % 2 ? "rake" : "none", choose(["picks out gold", "picks out silver", "picks out copper", "picks out blue stones", "picks out red stones"], i), slow]),
    [2.3, 0, 5.8, 180, "dwarf", "mine", "rake", "fills the buckets that go up to the sieve", busy],
    [-4.6, 0, 3.1, 180, "human", "mine", "pick", "breaks what is too big for the sieve", busy],
    [-1.2, 0, -1.1, 30, "gnome", "work", "tools", "greases the bearings"],
  ],
  wool: [
    [2.6, 0, 3.9, 180, "human", "work", "bale", "feeds fleece to the combing drum", slow],
    [0.5, 0, 0.2, 0, "elf", "work", "rope", "winds the combed wool", busy],
    [-4.5, 0, 4.2, 0, "elf", "apron", "none", "hangs dyed cloth out in the warm wind", slow],
    [-3.6, 0, 7, 180, "human", "work", "basket", "takes dry cloth down"],
    [4.6, 0, 0.6, 20, "gnome", "work", "broom", "sweeps up fluff", busy],
  ],
  lowstation: [
    // A queue before the car, not on the bench under it: the car stands over the bench while it waits.
    [0.2, 0, 4.5, 80, "human", "coat", "satchel", "queues to step into the car to Northleg"],
    [-0.45, 0, 4.7, 80, "dwarf", "work", "basket", "queues to step into the car to Northleg"],
    [-1.1, 0, 4.85, 75, "elf", "coat", "book", "queues to step into the car to Northleg"],
    [-1.75, 0, 5.0, 70, "gnome", "fur", "letters", "queues with the post for Northleg"],
    [0.9, 0, 4.4, 60, "gnome", "ride", "pole", "calls out the cars"],
  ],
  goods: [
    [0.7, 0, -2.2, -60, "gnome", "work", "rope", "works the crane", busy],
    [1.9, 0, 4.6, 200, "dwarf", "work", "papers", "ticks off barrels"],
    [-3, 0, 4.4, 200, "human", "work", "crate", "loads a car for Northleg"],
  ],
  barracks: [
    [-3, 0.05, 1, 180, "human", "fight", "sword", "learns to hit a man of straw", busy],
    [-1, 0.05, 0.2, 180, "dwarf", "fight", "sword", "learns to hit a man of straw", busy],
    [1, 0.05, 0.2, 180, "gnome", "fight", "sword", "learns to hit a man of straw", { work: 1, pace: 6 }],
    [3, 0.05, 1, 180, "elf", "fight", "sword", "learns to hit a man of straw", busy],
    [0, 0.05, 3.6, 180, "dwarf", "guard", "cane", "shouts at the new ones"],
    [-0.9, 0, -3.5, 0, "human", "guard", "halberd", "stands at the door of the barracks", { hours: [0, 24] }],
    [0.9, 0, -3.5, 0, "elf", "guard", "halberd", "stands at the door of the barracks", { hours: [0, 24] }],
    [-4.8, 0, 4.6, 30, "human", "guard", "broom", "cleans spears", slow],
  ],
  exchange: [
    [-5.6, 0.5, 4.2, -90, "gnome", "coat", "pole", "writes up the price of silver", slow],
    [-1.4, 0.32, 4.9, 60, "human", "coat", "papers", "bets on the price of wool"],
    [-0.7, 0.32, 5, -70, "dwarf", "coat", "papers", "won't sell under nine"],
    [2, 0, 6.6, 160, "elf", "coat", "chest", "waits for a buyer of blue stones"],
    [4.4, 0.5, 4.8, 200, "human", "guard", "halberd", "keeps an eye on everybody's purse"],
  ],
  masters: [
    [-1.2, 0, 3.2, 40, "dwarf", "coat", "papers", "argues over the width of an arch"],
    [-0.4, 0, 3.8, 220, "gnome", "coat", "papers", "says it will hold"],
    [2, 0, 4.6, 180, "dwarf", "apron", "hammer", "trims a block for the masters to judge", busy],
    [-5, 0, 5.4, 160, "gnome", "apron", "tools", "polishes the sign of the guild", slow],
  ],
  playhouse: [
    [-3.2, 0, 5.4, 180, "gnome", "work", "rope", "winds the weight up again", busy],
    ...[-1.6, -0.6, 0.6, 1.6].map((x, i): Row => [x, 0, 7.2, 180, choose(F, i), "coat", "none", "watches the sun chase the moon"]),
    [2.6, 0, 6, 200, "human", "robe", "papers", "sells tickets"],
  ],
  cutters: [
    [-3.6, 0.42, 3, 0, "gnome", "work", "none", "runs in the wheel that turns the laps", { step: 1, pace: 6 }],
    ...[-0.9, 0.9, 2.7].map((x, i): Row => [x, 0.42, 1.9, 180, choose(["elf", "dwarf", "elf"] as Folk[], i), "apron", "none", "holds a stone to the lap", { pose: "sit" }]),
    [0.6, 0, 4.6, 180, "elf", "coat", "none", "looks through a stone at the light", slow],
    [2.6, 0, 4.6, 180, "human", "coat", "papers", "writes down colours"],
  ],
  warmhouse: [
    ...[-3.4, 3.4].flatMap((x, j) => ringOf(4, 1.05, x, 3.3, (i, a) => [0, 0.02, 0, deg(a) + 180, choose(F, i + j * 3 + 1), "bath", "none", "sits in hot water with snow on their nose", sit], 0.5 + j)),
    [0, 0, 1.2, 0, "dwarf", "bath", "tray", "brings hot cider to the pools"],
  ],
  // The Pit's rows, its box and its sand are lane rooms' (`rooms/arena.ts`): nobody of these sits on its treads.
  baths: [
    ...([[0, 1.75, 0.6, 1.1, 4], [-3.5, 1.05, 2.4, 1.3, 4], [3.5, 1.05, 2.4, 1.3, 4]] as const).flatMap(([x, y, z, r, n], j) =>
      ringOf(n, r, x, z, (i, a) => [0, y - 0.02, 0, deg(a) + 180, choose(F, i * 3 + j), "bath", i % 3 ? "none" : "cup", "lies in water from under the mountain", { pose: "sit", hours: [7, 25] }], j * 0.7)),
    // Only the front of the lowest pool: at its back the next one stands.
    ...[-1.3, -0.65, 0, 0.65, 1.3].map((a, i): Row => [Math.sin(a) * 2.1, 0.23, 4.9 + Math.cos(a) * 2.1, deg(a) + 180, choose(F, i + 2), "bath", i % 2 ? "cup" : "none", "lies in water from under the mountain", { pose: "sit", hours: [7, 25] }]),
    [-5.6, 0, 4.2, 120, "elf", "bath", "tray", "brings towels and iced plums", { hours: [7, 25] }],
  ],
  landing: [
    [5.4, 0, -1, -90, "gnome", "ride", "papers", "checks what came in against the list"],
    [2, 0, 5, 200, "human", "ride", "satchel", "waits for a boat to High Skerry"],
    [2.9, 0, 5.2, 230, "elf", "coat", "chest", "waits for a boat to High Skerry"],
    // On every deck a gnome beside where the boat stands, under the reach of its wing, who takes the crates off it.
    ...DECKS.map((d, i): Row => {
      const [s, c] = [Math.sin(d.turn), Math.cos(d.turn)];
      const [r, side] = [d.out - 0.8, (i % 2 ? 1 : -1) * 1.9];
      return [s * r + c * side, d.y, c * r - s * side, deg(d.turn) + (i % 2 ? -90 : 90), "gnome", "ride", "crate", "takes the crates off the flying boat", { hours: [0, 24] }];
    }),
  ],
  levers: [
    [-3.6, 0, 6.2, 180, "gnome", "coat", "none", "pulls levers until something happens", busy],
    [-4.6, 0, 6.3, 160, "human", "robe", "none", "would like a turn at the levers"],
    [4.7, 0, 1.6, 100, "gnome", "work", "tools", "keeps the steam steady", slow],
    ...TABLES.flatMap((t, i) => {
      const n = 7 - i;
      return Array.from({ length: n }, (_, j) => j).flatMap((j) =>
        [-1, 1].map((e): Row => {
          const a = (j / n) * Math.PI * 2;
          const r = (2.25 + t.r) / 2 + 0.25;
          const folk = F[Math.floor(dice(i * 13 + j * 5 + e) * 4)];
          return [Math.sin(a) * r + Math.cos(a) * e * 0.66, 0.26, Math.cos(a) * r - Math.sin(a) * e * 0.66, deg(Math.atan2(-Math.cos(a) * e, Math.sin(a) * e)), folk, "robe", "cup", "dines while the city goes by", { pose: "sit", on: `ring${i}`, hours: [11, 26] }];
        }),
      );
    }),
  ],
  vault: [
    [-2.8, 0, 3.6, 0, "dwarf", "guard", "halberd", "guards the round door", { hours: [0, 24] }],
    [2.8, 0, 3.6, 0, "dwarf", "guard", "halberd", "guards the round door", { hours: [0, 24] }],
    [0, 0, 4.4, 180, "gnome", "robe", "papers", "asks when it opens"],
  ],
  opera: [
    [-1.6, 0, 7, 60, "elf", "robe", "none", "waits for a friend who is late", { hours: [15, 25] }],
    [1.6, 0, 7, -30, "human", "robe", "book", "learns the words by heart"],
    [0.2, 0, 7.2, 180, "gnome", "work", "broom", "polishes the step", busy],
  ],
  glasshouse: [
    [1.6, 0.17, 1.6, 220, "elf", "apron", "saw", "trims an orange tree", slow],
    [-1.7, 0.17, 2.2, 140, "gnome", "apron", "yoke", "waters the palms"],
    [-2.6, 0.17, 0.2, 90, "human", "apron", "crate", "picks oranges"],
  ],
  // The clerks who walk the lenses round, behind the bar, a step out from the turntable.
  frostspire: [[2.95, LENS.frostspire - LENS_RING, 0.34, 180, "elf", "robe", "none", "walks the lens round from road to road", { on: "lens", step: 1, work: 0.5, pace: 1.4, hours: [0, 24] }]],
  emberspire: [[2.95, LENS.emberspire - LENS_RING, -0.34, 0, "gnome", "robe", "none", "walks the lens round from road to road", { on: "lens", step: 1, work: 0.5, pace: 1.8, hours: [0, 24] }]],
  ballroom: [
    [-1.4, 0, 7.4, 30, "elf", "robe", "none", "practises a bow", { hours: [9, 25] }],
    [1.4, 0, 7.4, -30, "human", "robe", "cane", "waits to be asked for a dance", { hours: [9, 25] }],
  ],
  royalbaths: [
    ...([[0, 4, 1], [-3.6, 3.4, 0.6], [3.6, 3.4, 0.6]] as const).flatMap(([x, z, r], j) => ringOf(3, r, x, z, (i, a) => [0, 0.02, 0, deg(a) + 180, choose(["elf", "dwarf", "human", "gnome"] as Folk[], i + j), "bath", "none", "rests in the royal spring", { pose: "sit", hours: [7, 24] }], j)),
  ],
  swords: [
    // Onlookers along the low wall, and a page who brings drink round between the bouts.
    ...ringOf(9, 4.5, 0, 0, (i, a) => (Math.abs(Math.sin(a)) > 0.75 && Math.cos(a) < 0.2 ? null : Math.cos(a) < -0.3 ? null : [0, 0.12, 0, deg(a) + 180, choose(F, i * 2 + 1), choose(["coat", "robe", "fur"] as Dress[], i), choose(["none", "cup", "cane", "flag"] as Load[], i), choose(["watches the swordplay", "cheers a good stroke", "bets with a neighbour on the bout", "shouts advice nobody asked for"], i)]), -1.3),
    [1.8, 0.12, 3.2, 200, "gnome", "apron", "tray", "carries cups round to the onlookers", { work: 0.3, pace: 2 }],
    [-3.1, 0.12, 2.6, 120, "human", "work", "sword", "a squire who holds the next sword ready", slow],
    [-0.8, 0.12, 0.2, 90, "human", "fight", "sword", "trains for the royal guard", busy],
    [0.4, 0.12, 0.2, -90, "elf", "fight", "sword", "trains for the royal guard", { work: 1, pace: 4.6 }],
    [-2.4, 0.12, 1.6, 60, "dwarf", "fight", "sword", "trains for the royal guard", { work: 1, pace: 3.6 }],
    [2.4, 0.12, -1.4, 200, "human", "royal", "cane", "counts the strokes"],
  ],
  lances: [
    // Onlookers in two rows before the rail, a page with a tray, squires with the next lances.
    ...ringOf(11, 4.1, 0, 0, (i, a) => (Math.cos(a) < 0.12 || (Math.abs(Math.sin(a)) > 0.72 && Math.abs(Math.sin(a)) < 0.92) ? null : [0, 0.12, 0, deg(a) + 180, choose(F, i * 3 + 2), choose(["coat", "robe", "fur", "work"] as Dress[], i), choose(["none", "flag", "cup", "cane"] as Load[], i + 1), choose(["watches the tilting at the ring", "cheers when the ring is caught", "groans when it is missed", "explains the rules to a child"], i)]), -1.45),
    ...ringOf(6, 3.5, 0, 0, (i, a) => (Math.cos(a) < 0.75 ? null : [0, 0.12, 0, deg(a) + 180, choose(F, i + 3), choose(["coat", "fur"] as Dress[], i), choose(["none", "flag"] as Load[], i), "leans on the rope to see better"]), -0.5),
    [0.3, 0.12, 4.1, 180, "elf", "apron", "tray", "brings hot cider to the onlookers", { work: 0.3, pace: 2 }],
    [-3.6, 0.12, 0.1, 90, "human", "work", "pole", "a squire who hands up the next lance", slow],
    [3.6, 0.12, 0.1, -90, "dwarf", "work", "pole", "a squire who waits with a spare lance", slow],
    [-1.8, 0.12, 2.6, 60, "dwarf", "fight", "pole", "learns to hold a lance", slow],
    [1.4, 0.12, 2.7, -40, "gnome", "fight", "pole", "is told the lance is too long"],
    [2.4, 0.12, -1.2, 220, "dwarf", "royal", "cane", "shouts at the lancers"],
  ],
};
/** Everybody who stands, sits or works in one place out of doors. */
export const POSTS: readonly Post[] = (() => {
  const all: Post[] = [];
  for (const [place, rows] of Object.entries(AT)) {
    const s = SPOT[place];
    rows.forEach(([right, up, out, face, folk, dress, load, does, m = {}], i) => {
      // On a table of the House of Levers the height is over the table; on anything else it is over the place.
      const p: P3 = m.on?.startsWith("ring") ? [right, TABLES[+m.on.slice(4)].y + up, out] : m.on ? [right, up, out] : on(s, right, up, out);
      // Whoever stands on the bare ground stands on it as it lies there.
      if (!m.on && !up) p[1] = floorOf(s.tier, p[0], p[2]);
      all.push({
        ...{ id: `${place}-${i}`, place, on: m.on, p, does },
        face: (face * Math.PI) / 180 + (m.on ? 0 : s.face),
        look: { folk, dress, load, tone: i % 2, pose: m.pose },
        ...{ work: m.work ?? 0, step: m.step ?? 0, pace: m.pace ?? 1.3, hours: m.hours ?? [6, 21] },
      });
    });
  }
  // Guards at every gate: two before it, the others behind it in two rows. More of them the higher one comes.
  for (const g of GATES) {
    const dress: Dress = g.tier === 3 ? "royal" : "guard";
    for (let i = 0; i < g.guards; i++) {
      const s = i % 2 ? 1 : -1;
      const row = Math.floor(i / 2);
      const r = row ? edge(g.tier, g.turn) - WALL[g.tier] - g.wide / 2 - 0.5 - (row - 1) * 0.8 : edge(g.tier, g.turn) + 0.5;
      const [x, z] = radial(g.turn, r);
      const f = (g.turn * Math.PI) / 180;
      const side = s * (g.wide / 2 - (row ? 0.35 : 0.75));
      all.push({
        ...{ id: `${g.id}-${i}`, place: g.id, does: g.tier === 3 ? "guards the way to the castle" : "guards the gate" },
        p: [x + Math.cos(f) * side, row ? floorOf(g.tier, x + Math.cos(f) * side, z - Math.sin(f) * side) : BASE[g.tier] + 0.06, z - Math.sin(f) * side],
        face: row ? f - s * 1.2 : f,
        look: { folk: choose(["human", "dwarf", "elf", "human", "gnome"] as Folk[], i + g.turn), dress, load: "halberd", tone: i % 2 },
        ...{ work: 0, step: 0, pace: 1, hours: [0, 24] },
      });
    }
  }
  // At the goods lift: one on the deck at the valve that fills the tank, one at the foot who unloads the cage.
  {
    const deck = liftSpot(0.55, BASE[3], -1.1);
    const foot = liftSpot(-1.7, 0, 1.55);
    all.push({
      ...{ id: "lift-0", place: "lift", does: "opens the valve that fills the lift's tank", p: deck.p, face: deck.face },
      look: { folk: "gnome", dress: "work", load: "tools", tone: 0 },
      ...{ work: 0.7, step: 0, pace: 2.6, hours: [6, 22] as [number, number] },
    });
    all.push({
      ...{ id: "lift-1", place: "lift", does: "unloads the crates the lift brings down", p: [foot.p[0], floorOf(2, foot.p[0], foot.p[2]), foot.p[2]], face: foot.face + Math.PI / 2 },
      look: { folk: "dwarf", dress: "work", load: "crate", tone: 1 },
      ...{ work: 1, step: 0, pace: 3, hours: [6, 22] as [number, number] },
    });
  }
  // One on every tower, looking out.
  for (const t of TOWERS) {
    const f = (t.turn * Math.PI) / 180;
    all.push({
      ...{ id: `watch-${t.id}`, place: t.id, does: "keeps watch from the tower" },
      p: [t.x + Math.sin(f) * t.r * 0.6, BASE[t.tier] + t.high + 0.2, t.z + Math.cos(f) * t.r * 0.6],
      face: f + (dice(t.seed) - 0.5),
      look: { folk: choose(["human", "elf", "dwarf", "gnome", "elf"] as Folk[], t.seed), dress: t.tier === 3 ? "royal" : "guard", load: "halberd", tone: t.seed % 2 },
      ...{ work: 0, step: 0, pace: 1, hours: [0, 24] },
    });
  }
  return all;
})();

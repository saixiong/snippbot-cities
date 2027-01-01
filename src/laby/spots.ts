/**
 * The places everybody knows by name: the stations of both arms, the Still Heart, the Great Caps, what stands along
 * the seven boughs, and the nine places that make people stop. Each has a door on the living roads, floors one can
 * open and something that bears it.
 */
import { add, along, clamp, dice, flat, lengthOf, mix, mul, nearest, polar, TAU, turnGap, turnOf, type V3 } from "./base";
import { bed, BOUGHS, CAPS, type District, districtAt, ELDERS, girth, GREAT_CAPS, trunkAt } from "./plan";
import { BOWL, HEART, STATIONS } from "./glim";
import { capTop, clearOf, grow, NODE, type Way } from "./net";
import { clearOfWays, doorBy, free, type Level, nodes, taken, type Use, ways } from "./room";

export type Shape =
  // the stations
  | "choir" | "laddering" | "kitchen" | "looms" | "laugh" | "stage" | "steeps" | "seedhouse" | "heart" | "bowl"
  // the Great Caps have the shapes of `plan.ts`
  | "greatcap"
  // along the boughs
  | "fountain" | "cup" | "gourd" | "shutter" | "drum" | "shell" | "vats" | "swing" | "guest" | "trumpet"
  // the nine
  | "wrong" | "noodles" | "post" | "court" | "upside" | "mending" | "museum" | "stair" | "rain";
export interface Spot {
  id: string;
  n: number;
  name: string;
  line: string;
  shape: Shape;
  sort: "station" | "cap" | "venue" | "place";
  /** the bough, arm or group it belongs to */
  of: string;
  district: District;
  p: V3;
  r: number;
  h: number;
  door: { node: number; p: V3; turn: number };
  floors: Level[];
  held: { by: string; at: V3 }[];
  seed: number;
  col: string;
  under: string;
  /** a play place of Tumble with a build of its own over its floor (tumble.ts) */
  play?: "maze" | "basins" | "nets";
}
export const SPOTS: Spot[] = [];
const put = (s: Omit<Spot, "n" | "district" | "seed">) => {
  const n = SPOTS.length;
  // a bough's own places are the bough's, also where one hangs out over the next district
  const own = BOUGHS.find((b) => b.id === s.of);
  SPOTS.push({ ...s, n, seed: n * 13 + 7, district: own ? (own.id as District) : districtAt(s.p) });
  return SPOTS[n];
};
const level = (p: V3, r: number, use: Use, dy = 0, h = 2.7, core = 0): Level => ({ y: p[1] + dy, m: [p[0], p[2]], r: () => r, h, core, use });

// ── the eight stations: out from the great coil, on a limb of their own ──
const LINES: Record<string, string> = {
  choir: "Seven hollow limbs. Glim fills the pods beneath them, and the pods breathe them through the hours.",
  laddering: "Four baskets, two up and two down. The vine that is fed grows short; the one that is drained lets go.",
  kitchen: "Whoever is hungry eats, and whoever has eaten stirs. A hundred hands is a low guess.",
  looms: "The warp is drawn by tendon-vines, so the looms seem to breathe. They weave silk, rope and sails.",
  laugh: "Pods push water up inside the bark to the mouth of the slide. Nine turns round the Tree follow.",
  stage: "The scenery is planted in the first act and in fruit by the third.",
  steeps: "Seven pools, one below the other, each a little cooler and a little more honest.",
  seedhouse: "Every seed lies in a drawer with its story. You may borrow one, if you bring back two.",
};
const STATION_USES: Record<string, Use[]> = {
  choir: ["show", "machine"], laddering: ["machine", "store"], kitchen: ["kitchen", "table"], looms: ["work", "store"],
  laugh: ["machine", "pool"], stage: ["stage", "seats"], steeps: ["pool", "bath"], seedhouse: ["seeds", "study"],
};
const STATION_COLS: Record<string, [string, string]> = {
  choir: ["#c9a15a", "#f0dcae"], laddering: ["#8fae5a", "#e3e6b4"], kitchen: ["#d8704a", "#f7d9ae"], looms: ["#d6cfe8", "#8d7fb8"],
  laugh: ["#4fb3a5", "#d8f0dc"], stage: ["#b8486a", "#f3c9c0"], steeps: ["#5fa0b4", "#e2efe6"], seedhouse: ["#a5793f", "#f0d69a"],
};
for (const s of STATIONS) {
  // The coil runs past its inner edge.
  const at = nearestOn(ways.filter((w) => w.form === "coil" && w.on === "anwe" || (w.on === "anwe" && w.kind !== "root")), polar(turnOf(s.p), girth(s.y, turnOf(s.p)) + 9.6, s.y));
  const node = grow.cut(at.w.id, at.d);
  const turn = turnOf(s.p) + Math.PI;
  const [a, b] = STATION_USES[s.id];
  put({
    ...{ id: s.id, name: s.name, line: LINES[s.id], shape: s.id as Shape, sort: "station", of: s.arm, p: s.p, r: s.r, h: 13 },
    door: { node, p: nodes[node].p, turn },
    floors: [level(s.p, s.r * 0.9, a), level(s.p, s.r * 0.62, b, s.id === "steeps" ? -3.2 : 3.6, 2.6, s.r * 0.2)],
    held: [0, 1, 2].map((k) => {
      const t = turnOf(s.p) + (k - 1) * 0.2;
      return { by: "anwe", at: polar(t, trunkAt(t, s.y - 11) - 0.8, s.y - 11) };
    }),
    ...{ col: STATION_COLS[s.id][0], under: STATION_COLS[s.id][1] },
  });
}
function nearestOn(list: Way[], p: V3) {
  let best = { w: list[0], d: 0, off: Infinity };
  for (const w of list) {
    const n = nearest(w.pts, p);
    if (n.off < best.off) best = { w, d: n.d, off: n.off };
  }
  return best;
}
{
  const p: V3 = [0, HEART.y, 0];
  const at = nearestOn(ways.filter((w) => w.on === "anwe"), polar(0, girth(HEART.y, 0) + 9.6, HEART.y));
  const node = grow.cut(at.w.id, at.d);
  put({
    ...{ id: "heart", name: "The Still Heart", shape: "heart", sort: "station", of: "both", p, r: HEART.r, h: 15 },
    line: "Both arms end here. Nothing moves and nobody sells anything. In the far wall is the Door That Grew.",
    ...{ door: { node, p: nodes[node].p, turn: 0 }, floors: [level(p, HEART.r * 0.94, "still", 0, 8)] },
    ...{ held: [{ by: "anwe", at: [0, HEART.y - 2, 0] as V3 }], col: "#8a5f3c", under: "#e8c088" },
  });
  const b = BOWL.p;
  const bat = nearestOn(ways.filter((w) => w.on === "anwe"), b);
  const bn = grow.cut(bat.w.id, bat.d);
  put({
    ...{ id: "bowl", name: "The Listening Bowl", shape: "bowl", sort: "station", of: "both", p: b, r: BOWL.r, h: 6 },
    line: "It gathers the pour and shares it between two arms. Put an ear to the rim and you hear who is late.",
    ...{ door: { node: bn, p: nodes[bn].p, turn: 0 }, floors: [level([b[0], b[1] - 6.6, b[2]], BOWL.r * 0.6, "machine")] },
    ...{ held: [{ by: "anwe", at: polar(0, girth(270, 0) - 1, 270) }], col: "#b98a55", under: "#f0dcae" },
  });
}
// ── the Great Caps ───────────────────────────────────────────────────
const CAP_LINES: Record<string, string> = {
  mirror: "Filled to the brim, so that swimmers seem to hang in the sky.",
  drumcap: "The skin throws you three times your height. The ball is a live seedpod that wants to go home.",
  gills: "Rows of silk cells between the gills. Speaking is not forbidden, but no one ever has.",
  spill: "Three pools joined by two slides, full of children and at least one dignified elder.",
  steeping: "Seven baths, seven scents, kept warm by what ferments in the stalk.",
  saucer: "Reed jetties, floating stools, and one fish named Uncle, whom nobody has landed.",
  ward: "Knee-high houses in rows. Their future owners come with watering cans.",
  moonmarket: "Folded by day. At night the cap opens, and four hundred stalls light up at once.",
};
const CAP_USES: Record<string, Use> = { mirror: "pool", drumcap: "store", gills: "still", spill: "bath", steeping: "bath", saucer: "store", ward: "seeds", moonmarket: "shop" };
for (const c of GREAT_CAPS) {
  const node = ways.filter((w) => w.on === c.id && w.form === "ring")[0].a;
  const p = nodes[node].p;
  put({
    ...{ id: c.id, name: c.name, line: CAP_LINES[c.id], shape: "greatcap", sort: "cap", of: c.form, p: [c.x, c.y, c.z], r: c.r, h: c.dome + 8 },
    door: { node, p, turn: Math.atan2(p[0] - c.x, p[2] - c.z) },
    // the deck itself, the hall between the gills, and rooms in the stalk
    floors: [
      ...[0, 1].map((k) => level([c.x, c.y - c.r * 0.42 - 6 + k * 3, c.z], c.stalk - 0.5, k ? "store" : "work")),
      level([c.x, c.y - (c.form === "deep" ? c.r * 0.5 : c.r * 0.33) + 1.2, c.z], c.stalk + c.r * 0.22, CAP_USES[c.id], 0, 3.2),
    ],
    ...{ held: [{ by: c.id, at: [c.x, bed(c.x, c.z) - 1, c.z] as V3 }], col: c.col, under: c.under },
  });
}
// ── along the seven boughs ───────────────────────────────────────────
type Venue = [string, Shape, Use, string, string];
const VENUES: Record<string, Venue[]> = {
  firstwater: [
    ["The Braided Spring", "fountain", "pool", "#59b7c9", "Three jets that plait themselves, and unplait when a child counts them."],
    ["Ring Basin", "fountain", "show", "#7fd0c4", "Each drop has a note. On feast days the whole basin is tuned."],
    ["The Mist Run", "fountain", "bath", "#a6dbe0", "Water leaps and falls as mist, for children to run in and elders to have been in."],
    ["Pitcher Hall", "gourd", "store", "#6fae6a", "Striped pitchers as cisterns. The oldest remembers a rain nobody else does."],
    ["Dipper's Rest", "cup", "table", "#e6a7c0", "Cold water in eleven kinds, and an opinion with each."],
  ],
  song: [
    ["Leafdrum Floor", "drum", "stage", "#d8a24a", "A dance floor of drumskin leaf. It answers every step a little late."],
    ["The Hollow Told", "shell", "seats", "#b86a8a", "Stories only. If you leave before the end, you must bring one back."],
    ["Horn Thicket", "trumpet", "show", "#e8c24a", "Instruments still growing on the branch. The low ones need another decade."],
    ["Emberwing Stage", "shell", "stage", "#e0785a", "Good singers are seen from across the city by the moths above them."],
    ["Second Verse", "cup", "table", "#c77fd0", "Where singers eat after, and explain what went wrong."],
  ],
  elsewhere: [
    ["The Landing Leaf", "guest", "hall", "#8fb84f", "Where the lost are cheerfully collected. Bring nothing; you will be given soup."],
    ["Wick-Lenders", "shutter", "shop", "#e0b04a", "A beetle for a favor. It sulks when ignored."],
    ["House of Other Words", "guest", "study", "#6fa6b8", "Translators, for speech, gesture and pie."],
    ["Moth's Kindness", "guest", "sleep", "#c79ad0", "Beds for people from the rim. They complain that it sways; it does."],
    ["The Far Kettle", "cup", "kitchen", "#e07a55", "Every guest cooks one dish from home. Some should have stayed there."],
  ],
  tumble: [
    ["Topmost Swing", "swing", "deck", "#e0a03a", "It goes out over nothing and comes back. So does everybody."],
    ["The Net Field", "drum", "store", "#7fbf6a", "Fall as you like. That is the whole of the rules."],
    ["Knotwork", "swing", "work", "#b9874a", "A rope maze that is retied on Thirdday by whoever lost on Secondday."],
    ["Leaping Pools", "fountain", "pool", "#5fc0d0", "Seven basins one jumps between. The sixth is farther than it looks."],
    ["Crumb and Bruise", "gourd", "kitchen", "#d8684a", "Buns and bandages."],
  ],
  barter: [
    ["Long Cord Exchange", "shutter", "shop", "#c98a3a", "Bring your cord. Nobody trusts a bare one."],
    ["Resin and Amber", "shutter", "shop", "#e8a03a", "Windowpanes, buttons and one fly nobody will sell."],
    ["Living Rope", "shutter", "work", "#8a9a4a", "It mends itself, and resents scissors."],
    ["Eleven Honeys", "gourd", "shop", "#e8c04a", "The eleventh is green. It is an acquired trust."],
    ["Iron from Lavahold", "shutter", "show", "#9a6a5a", "Hinges, gears and blown glass, worn like jewels and priced like weddings."],
  ],
  supper: [
    ["The Open Flower", "cup", "table", "#f08a6a", "Dishes float by on a stream. You take what you like, and what you took says who you are."],
    ["Gourd and Ladle", "gourd", "kitchen", "#d89a3a", "Seven soups, one ladle, long friendship."],
    ["The Smoking Bean", "gourd", "table", "#a8643a", "Nothing burns. It only smells so."],
    ["Petal by Petal", "cup", "table", "#f0b8cf", "A meal of twelve courses, each served on the last one's plate."],
    ["Late Bowl", "cup", "kitchen", "#c0507a", "Opens at the Kindling, closes at the last guest."],
  ],
  hands: [
    ["The Dye Vats", "vats", "work", "#5a6ab8", "Everybody here has blue elbows."],
    ["Fallen Wood Carvers", "vats", "work", "#a8784a", "Only what fell. They ask the tree anyway."],
    ["The Maskgrowers", "shell", "show", "#d06a5a", "A mask takes a summer to grow and a night to choose you."],
    ["Nine Noses", "gourd", "work", "#c78ad8", "Perfumers. The ninth nose is a moth."],
    ["Reel and Shuttle", "vats", "work", "#d8c06a", "Silk is asked for in the morning and spun by noon."],
  ],
};
const PLAY: Record<string, Spot["play"]> = { Knotwork: "maze", "Leaping Pools": "basins", "The Net Field": "nets" };
const boughWays = (id: string) => ways.filter((w) => w.on === id && w.form === "along");
for (const b of BOUGHS) {
  const list = VENUES[b.id];
  const whole = lengthOf(b.pts);
  list.forEach(([name, shape, use, col, line], i) => {
    const r = shape === "drum" ? 6.4 : shape === "fountain" ? 5 : 4.7;
    let done = false;
    for (let k = 0; k < 140 && !done; k++) {
      const s = (i + Math.floor(k / 70)) % 2 ? 1 : -1;
      const want = mix(0.14, 0.9, (i + 0.5) / list.length) + ((k % 70) / 70 - 0.5) * (k < 70 ? 0.16 : 0.5);
      const { p } = along(b.pts, whole * clamp(want, 0.1, 0.95));
      const hit = nearestOn(boughWays(b.id), p);
      if (hit.off > 1.5) continue;
      const q = along(hit.w.pts, hit.d);
      const l = Math.hypot(q.dir[0], q.dir[2]) || 1;
      const out: V3 = [(q.dir[2] / l) * s, 0, (-q.dir[0] / l) * s];
      const c = add(q.p, mul(out, b.half(want) * 1.08 + r + 0.9));
      c[1] = q.p[1] - 0.4;
      if (!free([c[0], c[1] + 2, c[2]], r + 1.2) || !clearOfWays([c[0], c[1] + 3, c[2]], r, 3.4, [hit.w.id])) continue;
      if (clearOf([c, add(c, [0, 5, 0])], r * 2, [b.id]) < 0.2) continue;
      const turn = Math.atan2(-out[0], -out[2]);
      const door = add(c, mul(out, -r - 0.2));
      const node = doorBy(hit.w, hit.d, door, { but: [b.id], kind: "vine", reach: 3.4, w: 1.9 });
      if (node === null) continue;
      const open = shape === "drum" || shape === "fountain";
      put({
        ...{ id: `${b.id}-${i}`, name, line, shape, sort: "venue", of: b.id, p: c, r, h: 6.5, ...(PLAY[name] ? { play: PLAY[name] } : {}) },
        door: { node, p: door, turn },
        floors: open ? [level(c, r * 0.86, use, 0.1, 3)] : [level(c, r * 0.84, use, 0.1, 2.8), level(c, r * 0.6, shape === "guest" ? "sleep" : shape === "cup" ? "table" : "store", 3, 2.2, r * 0.18)],
        held: [-0.5, 0.5].map((x) => ({ by: b.id, at: add(q.p, add(mul([out[2], 0, -out[0]], x * r), [out[0] * b.half(want) * 0.5, -b.half(want) * 0.8, out[2] * b.half(want) * 0.5])) })),
        ...{ col, under: "#f2e2bc" },
      });
      taken.push({ p: c, r });
      done = true;
    }
    if (!done) console.warn(`no room for ${name}`);
  });
}
// ── the nine places ──────────────────────────────────────────────────
type Nine = [string, string, Shape, number, number, Use[], string, string, (p: V3) => number];
const front = (x: number, z: number) => (p: V3) => Math.hypot(p[0] - x, p[2] - z);
const NINE: Nine[] = [
  ["wrong", "The House of Wrong Turns", "wrong", 8, 0, ["hall", "sleep", "sleep"], "#8a6fa8", "An inn that only the lost can find. Those who look for it are given directions, all of them true.", front(-150, -190)],
  ["noodles", "Surrender Noodles", "noodles", 8, 0, ["kitchen", "table"], "#c94f3a", "An army marched in three hundred years ago. Its banners are the tablecloths now.", front(-88, 172)],
  ["post", "The Whispering Post", "post", 6.5, 0, ["shop", "work"], "#e8b33e", "Speak into a flower. A bee will carry it, and will not say what it thought.", front(140, 120)],
  ["court", "The Court of Six Shells", "court", 11, 0, ["council"], "#7f9a5a", "Where the Mossbacks deliberate. The council waits for the end of the sentence.", front(120, -60)],
  ["mending", "The Mending Hollow", "mending", 7.5, 0, ["heal", "heal", "sleep"], "#a8c48a", "A tree that closes round whoever is hurt, and opens when they are bored of it.", front(-150, 40)],
  ["museum", "The Museum of Straight Lines", "museum", 7.5, 0, ["show", "show"], "#b8b8c4", "A ruler. A brick. A door that is the same on both sides. Visitors have had to be helped out, laughing.", front(170, 30)],
  ["rain", "The Rain Room", "rain", 9, 0, ["seats", "stage"], "#5f7fb0", "A theater with one performer, which is a storm.", front(-60, -150)],
];
for (const [id, name, shape, r, , uses, col, line, cost] of NINE) {
  const why = { free: 0, ways: 0, caps: 0, elders: 0, far: 0, door: 0 };
  let best: { cost: number; go: () => boolean } | null = null;
  const tries: { cost: number; go: () => boolean }[] = [];
  for (const w of ways.filter((x) => x.kind === "root" && (x.form === "root" || x.form === "ring") && x.long > 14 && !x.lane)) {
    const n = Math.floor((w.long - 12) / 4);
    for (let i = 0; i <= n; i++)
      for (const [s, extra] of [[-1, 2.6], [1, 2.6], [-1, 6], [1, 6]]) {
        const d = 6 + i * 4;
        const { p, dir } = along(w.pts, d);
        const l = Math.hypot(dir[0], dir[2]) || 1;
        const off = Math.max(...w.w) / 2 + r + extra;
        const c: V3 = [p[0] + (dir[2] / l) * s * off, Math.max(5, p[1] - 0.6), p[2] - (dir[0] / l) * s * off];
        tries.push({
          cost: cost(c),
          go: () => {
            if (!free([c[0], c[1] + 2, c[2]], r + 2)) return (why.free++, false);
            if (!clearOfWays([c[0], c[1] + 3, c[2]], r, 4, [w.id])) return (why.ways++, false);
            if (!CAPS.every((q) => Math.hypot(q.x - c[0], q.z - c[2]) > r + (q.y - q.r * 0.4 < c[1] + 13 ? q.r : q.stalk * 1.6) + 1)) return (why.caps++, false);
            if (!ELDERS.every((q) => Math.hypot(q.x - c[0], q.z - c[2]) > r + q.r * 1.5 + 1.5)) return (why.elders++, false);
            if (Math.hypot(c[0], c[2]) > 312 || Math.hypot(c[0], c[2]) < 78) return (why.far++, false);
            const turn = Math.atan2(p[0] - c[0], p[2] - c[2]);
            const door: V3 = [c[0] + Math.sin(turn) * (r + 0.5), c[1] + 0.05, c[2] + Math.cos(turn) * (r + 0.5)];
            const at = nearest(w.pts, p);
            const node = doorBy(w, at.d, door, { but: [], kind: "root", reach: Math.min(5.4, w.long / 2 - 3), w: 2.6 });
            if (node === null) return (why.door++, false);
            put({
              ...{ id, name, line, shape, sort: "place", of: "nine", p: c, r, h: 4 + uses.length * 3.2 },
              door: { node, p: door, turn },
              floors: uses.map((u, k) => level(c, r * (k ? 0.72 : 0.86), u, 0.1 + k * 3.3, 3, k ? r * 0.2 : 0)),
              held: [0, 1, 2, 3].map((k): { by: string; at: V3 } => {
                const a = turn + Math.PI + (k - 1.5) * 1.1;
                const f: V3 = [c[0] + Math.sin(a) * r * 0.8, 0, c[2] + Math.cos(a) * r * 0.8];
                return { by: "stilt-roots", at: [f[0], bed(f[0], f[2]) - 0.5, f[2]] };
              }),
              ...{ col, under: "#efe0bd" },
            });
            taken.push({ p: c, r: r + 2 });
            return true;
          },
        });
      }
  }
  tries.sort((a, b) => a.cost - b.cost);
  if (!tries.some((t) => t.go())) console.warn(`no room for ${name}`, JSON.stringify(why));
  void best;
}
{
  // The Upside Garden hangs from Barter and is picked by swing.
  const b = BOUGHS.find((x) => x.id === "barter")!;
  let done = false;
  const why = { free: 0, ways: 0, door: 0 };
  for (let k = 0; k < 720 && !done; k++) {
    const t = 0.16 + (k % 120) / 150;
    const s = Math.floor(k / 120) % 2 ? -1 : 1;
    const away = [5, 7.5, 10][Math.floor(k / 240)];
    const hit = nearestOn(boughWays(b.id), along(b.pts, lengthOf(b.pts) * t).p);
    const q = along(hit.w.pts, hit.d);
    const l = Math.hypot(q.dir[0], q.dir[2]) || 1;
    const out: V3 = [(q.dir[2] / l) * s, 0, (-q.dir[0] / l) * s];
    const c = add(q.p, mul(out, b.half(t) + away));
    c[1] = q.p[1] - 3;
    if (!free([c[0], c[1] - 4, c[2]], 6)) { why.free++; continue; }
    if (!clearOfWays([c[0], c[1] + 1, c[2]], 5, 5, [hit.w.id])) { why.ways++; continue; }
    const door = add(c, mul(out, -(away - 2)));
    const node = doorBy(hit.w, hit.d, door, { but: [b.id], kind: "vine", reach: 3.4, w: 1.8 });
    if (node === null) { why.door++; continue; }
    put({
      ...{ id: "upside", name: "The Upside Garden", shape: "upside", sort: "place", of: "nine", p: c, r: 6, h: 9 },
      line: "It grows downward from the bough. You pick by swing, and you are quick about it.",
      ...{ door: { node, p: door, turn: Math.atan2(-out[0], -out[2]) }, floors: [level(c, 3.2, "garden", 0, 3)] },
      ...{ held: [{ by: b.id, at: add(q.p, [0, -b.half(t), 0]) }], col: "#7fb84a", under: "#f0c0d0" },
    });
    taken.push({ p: add(c, [0, -4, 0]), r: 7 });
    done = true;
  }
  if (!done) console.warn("no room for the Upside Garden", JSON.stringify(why));
  const n = NODE["last-stair"] ?? nodes.findIndex((x) => x.name === "The Last Stair");
  const p = nodes[n].p;
  put({
    ...{ id: "stair", name: "The Last Stair", shape: "stair", sort: "place", of: "nine", p, r: 5, h: 5 },
    line: "It climbs to the crown and is one step longer every year. The newest step is still green.",
    door: { node: n, p, turn: turnOf(p) },
    ...{ floors: [level(p, 3, "deck", 0.1, 3)], held: [{ by: "crown", at: p }], col: "#a8c24f", under: "#f0e2b0" },
  });
}
export const SPOT = Object.fromEntries(SPOTS.map((s) => [s.id, s]));
void flat;
void dice;
void TAU;
void turnGap;
void capTop;

/**
 * What Zionnel has to say, as data for the one interface of all cities (src/city): its places and houses, its people, the
 * egg's way with its cables, its sky and its news. What the city's page server tells, and the short register of its 853
 * buildings; nothing is asked for here.
 */
import { Button } from "../react/ui";
import type { Act, Answer, Block, Content, Event, PersonPage, PlacePage, Row, Use } from "../city/types";
import { has, people as folk, plain } from "../city/words";
import { floorName, HOME, HOMES, houseOf, KINDS, PEOPLE, ROCK, ruleOf, type Home } from "./register";
import type { ZionEvent, ZionInside, ZionLeg, ZionMood, ZionOrder, ZionPerson, ZionSkin, ZionState } from "./page/types";

export const ID = "zionnel";
/** Who is inside a place, with the building of it where the city counts that apart (the Skull: one place, five floors). */
export type ZionHouse = ZionInside & { house?: ZionInside };
export type Order = (order: ZionOrder) => Promise<Answer<ZionState>>;

const MOODS: Record<ZionMood, string> = {
  ...{ still: "Still", gale: "The Gale", high_fog: "High fog" },
  ...{ ash: "Ash-fall", lightning: "Dry lightning", baring: "The Baring" },
};
const USES: Record<string, string> = {
  ...{ trade: "market", food: "food market", theatre: "theatre", law: "court", healing: "healing halls" },
  ...{ flyers: "landing ground", children: "playground", work: "workshops", rest: "place to rest" },
};
/** the houses that everybody knows, in the order one meets them */
const WELL: Record<string, [kind: string, what: string]> = {
  "place:knuckle": ["tavern", "A round tavern under the toes of a giant claw. Its windows look out between them."],
  "place:yolk": ["public bath", "A public bath in half of a giant eggshell. The water glows like gold."],
  "place:library": ["library", "Books hang on lines between tall posts, hundreds of them, in every colour."],
  "place:observatory": ["observatory", "A tower with a dome. Its great telescope points down, at the fog."],
  "place:knots": ["museum", "A low hall on the lowest ledge. Its front is hung with knotted ropes that were found below."],
  "place:lost-luggage": ["lost and found", "Nets full of trunks, crates and one birdcage hang all round this bell house."],
  "place:no-side": ["house", "Built in the gap between two rocks that lean on each other. Both sides ask it for tax."],
  "place:sulking": ["perch", "A ring of logs, open to the sky, for dragons who lost a match. The sign says nothing."],
  "place:nursery": ["rookery", "A tall chimney with forty young phoenixes round its top, and their keeper's rooms."],
  "place:bell": ["bell tower", "A huge bell in a frame of beams. Its clapper is tied with rope, so nobody can ring it."],
  "place:last-tent": ["tent", "The first tent of the caravan that founded the city. By now it is all patches."],
};
const HAS: Record<string, string> = {
  ...{ eggs: "Eggs", quick: "Eggs with a chick in them", still: "Eggs with none", candled: "Eggs looked through" },
  ...{ to_kitchens: "Eggs for the Kitchens", to_kettlery: "Eggs for the Kettlery", batter: "Bowls of batter" },
  ...{ plates: "Plates of food", shell: "Shells", ash: "Ash", dust: "Shell dust", base: "Pots of brew", potions: "Potions" },
  ...{ for_spells: "Pots for the House of Unfinished Spells", lens: "How clear the lens is, of 100" },
};
/** work that isn't at one place */
const JOBS: Record<string, string> = {
  ...{ poise: "keeps the balance of The Hesitation", rigging: "rigger, on the cables", tuning: "tunes the great skins" },
  ...{ hatchers: "hatcher, in the Warm Halls", fishing: "fishes in the fog", masons: "mason" },
};
const SERVICES: Record<string, string> = {
  riggers: "They mend the cables.",
  tuners: "They keep the great skins tight.",
  fishers: "They fish in the fog, and feed the birds.",
  hatchers: "They look after the newly hatched.",
  ferries: "They carry rope and people from tower to tower.",
  poise: "They keep The Hesitation from tipping over.",
};
const DAYS: [key: string, name: string, unit?: string][] = [
  ["birds", "Nesting birds"],
  ["laid", "Eggs laid in a day"],
  ["served", "Plates eaten in a day"],
  ["plates_left", "Plates left on the Long Table"],
  ["potions", "Potions made in a day"],
  ["content", "Contentment", "%"],
  ["coins", "Shell coins in the city"],
  ["wear", "Wear of the cables", "%"],
];
const count = (n: number) => Math.round(n).toLocaleString("en-US");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sentence = (s: string) => (/[.!?]$/.test(s) ? cap(s) : `${cap(s)}.`);
export const hours = (n: number) => `${n} hour${n === 1 ? "" : "s"}`;
const floorsOf = (n: number) => (n === 1 ? "One floor" : `${n} floors`);
const to = (id: string) => ({ to: "place", id }) as const;
const who = (id: string) => ({ to: "person", id }) as const;

const placeOf = (s: ZionState, id: string) => s.places.find((p) => p.id === ruleOf(id));
const skinOf = (s: ZionState, id: string) => s.skins.find((k) => k.id === ruleOf(id));
const kindOf = (h: Home) => WELL[h.id]?.[0] ?? KINDS.find((k) => k.of(h))?.kind ?? "house";
const name = (s: ZionState, id: string) => placeOf(s, id)?.name ?? skinOf(s, id)?.name ?? HOME[id]?.name ?? (id === ID ? s.name : id);
const nameOf = (s: ZionState, id: string) => (id === "you" ? "You" : (s.people.find((p) => p.id === id)?.name ?? id));
const stops = (s: ZionState) => Object.keys(s.chain.stops);

const events = (s: ZionState, list: ZionEvent[]): Event[] =>
  list.map((e) => ({
    id: e.id,
    hour: e.hour,
    text: cap(e.told.replace(/\{who\}/g, e.who.map((x) => nameOf(s, x)).join(" and ") || "Somebody")),
    // (what a whole day was like is told from the market, and isn't about it)
    place: e.action !== "day" && (placeOf(s, e.place) || skinOf(s, e.place)) ? { id: e.place, name: name(s, e.place) } : undefined,
  }));
/** Everything that is told, once, the newest first. */
const told = (s: ZionState, ...more: ZionEvent[]) =>
  [...new Map([...more, ...s.record, ...s.news].map((e) => [e.id, e])).values()].sort((a, b) => b.hour - a.hour || b.id - a.id);

// ------------------------------------------------------------ places and houses
const house = (h: Home): Row => ({ key: h.id, name: h.name, line: h.trade ? `Sells ${h.trade}.` : undefined, side: kindOf(h), go: to(h.id) });
const skin = (k: ZionSkin): Row => ({ key: k.id, name: k.name, side: USES[k.use] ?? k.use, go: to(k.id) });
const leg = (g: ZionLeg) =>
  g.cut ? "The cable is cut" : g.carries <= 0 ? "The cable has frayed through" : g.carries < 1 ? `Slower, the cable is ${Math.round(g.wear)}% worn` : `The cable is ${Math.round(g.wear)}% worn`;
/** Where a house stands. */
const where = (h: Home) => {
  const market = h.id.startsWith("stall:") && HOME[`tent:${h.id.slice(6).split("/")[0]}`];
  const rock = ROCK[h.rock];
  const at = market ? `On the skin of ${market.name}.` : h.build === "hung" && h.id.startsWith("home:bridge") ? `It hangs under bridge ${h.rock}.` : `On rock ${h.rock}${rock ? `, called ${rock}` : ""}.`;
  return `${at} ${floorsOf(h.floors)}.`;
};
/** The floors of what stands there, each with its use, or why nobody is on it. */
const floors = (id: string, x: ZionHouse | null): Block[] => {
  const h = HOME[houseOf(id)];
  const list = (x?.house ?? x)?.floors ?? [];
  if (!h || list.length < 2) return [];
  const own = list.length === h.floors;
  const rows = list.map((f, i) => {
    const level = floorName(i, h.ground);
    const same = own && f.name !== level;
    return { key: `f${i}`, name: own ? level : f.name, line: [same && sentence(f.name), sentence(f.use), f.why && sentence(f.why)].filter(Boolean).join(" ") };
  });
  return [{ key: "floors", title: "Its floors", rows: own ? rows.reverse() : rows }];
};
/** Everybody the city knows to be in there: those with a name of their own in the city first. */
const inIt = (s: ZionState, id: string, x: ZionHouse | null): Pick<PlacePage, "people"> => {
  const known = s.people.filter((p) => p.at === ruleOf(id));
  const rows: Row[] = known.map((p) => ({ key: p.id, name: p.name, line: sentence(p.does), side: p.kind ?? "Citizen", go: who(p.id) }));
  if (!x) return { people: rows.length ? rows : undefined };
  const seen = new Set(rows.map((r) => r.name));
  for (const part of [x.house, x])
    part?.floors.forEach((f, i) =>
      f.people.forEach((p, n) => {
        if (seen.has(p.name)) return;
        seen.add(p.name);
        const citizen = s.people.find((c) => c.name === p.name);
        const why = (p as { who?: string }).who;
        rows.push({
          key: `${part === x ? "" : "h"}${i}.${n}`,
          name: p.name,
          line: [sentence(p.does), why && sentence(why)].filter(Boolean).join(" "),
          side: p.out ? "Out now" : part.floors.length < 2 ? undefined : part.floors.length === HOME[houseOf(id)]?.floors ? floorName(i, HOME[houseOf(id)]!.ground) : f.name,
          go: citizen && who(citizen.id),
        });
      }),
    );
  return { people: rows };
};
/** A stop's own: what lies there now, and where the baskets come from and go to. */
const onTheWay = (s: ZionState, id: string): Block[] => {
  const stop = s.chain.stops[id];
  if (!stop) return [];
  const held = Object.entries(stop.has).filter(([, n]) => n > 0);
  const legs = Object.values(s.chain.legs).filter((g) => g.from === id || g.to === id);
  return [
    {
      key: "has",
      title: "What it has now",
      facts: held.map(([k, n]) => [HAS[k] ?? cap(k.replace(/_/g, " ")), count(n)]),
      empty: "Nothing, it all went on.",
    },
    {
      key: "way",
      title: "On the egg's way",
      rows: legs.map((g) => {
        const other = g.from === id ? g.to : g.from;
        return { key: `${g.from}-${g.to}`, name: name(s, other), line: `${leg(g)}.`, side: g.from === id ? "Sends to" : "Gets from", go: to(other) };
      }),
    },
  ];
};
function place(s: ZionState, id: string, inside: ZionHouse | null): PlacePage | null {
  const rule = ruleOf(id);
  const p = placeOf(s, id);
  const k = skinOf(s, id);
  const h = HOME[houseOf(id)];
  if (!p && !k && (!h || (h.id !== id && rule === id))) return null;
  const x = inside?.id === id ? inside : null;
  const past = events(s, told(s, ...(p?.past ?? [])).filter((e) => e.place === rule && e.action !== "day")).slice(0, 8);
  const page = { id, name: name(s, id), ...inIt(s, id, x) };
  if (p || k) {
    const about = p?.what ?? `A great dragon skin, stretched between towers: ${USES[k!.use] ?? k!.use}.`;
    const now = x?.now ?? p?.now;
    const coin = s.you.carries;
    const stalls = k ? HOMES.filter((o) => o.id.startsWith(`stall:${k.id}/`)) : [];
    return {
      ...page,
      kind: k ? `great skin, ${USES[k.use] ?? k.use}` : stops(s).includes(rule) ? "egg's way" : "place",
      about,
      where: h && where(h),
      now: now && now !== about ? now : undefined,
      carry: `You carry: ${Object.entries(coin).filter(([, n]) => n > 0).map(([c, n]) => `${n} ${c === "coin" ? `shell coin${n === 1 ? "" : "s"}` : c.replace(/_/g, " ")}`).join(", ") || "nothing"}.`,
      acts: p?.actions.map((a): Act => ({ id: a.id, name: a.name, what: sentence(a.what), words: a.words })),
      own: [
        ...onTheWay(s, rule),
        ...(k
          ? [
              {
                key: "skin",
                title: "The skin",
                facts: [
                  ["Its note", sentence(k.note)],
                  ["How tight", `${Math.round(k.tension)}. At 78 it rings its proper note.`],
                  ...(k.cut ? [["Cut cables", count(k.cut)]] : []),
                ] as [string, string][],
              },
            ]
          : []),
        ...(rule === "hesitation" ? [{ key: "one", title: "Whose home is open", rows: [house(HOME[houseOf(rule)]!)], text: "Sixty homes are cut into this rock. In the picture one of them stands open. Press any other to go in there." }] : []),
        ...floors(id, x),
      ],
      past,
      near: stalls.length ? stalls.map(house) : h && nextTo(h),
      part: k ? { id: "skins", name: "Great skins" } : undefined,
    };
  }
  const well = WELL[id];
  const kind = KINDS.find((o) => o.of(h!));
  return {
    ...page,
    kind: kindOf(h!),
    // (what the city says of a well-known house is only how it is built)
    about: well?.[1] ?? x?.what ?? kind?.what,
    where: where(h!),
    now: [h!.trade && `Sells ${h!.trade}.`, x?.now].filter(Boolean).join(" ") || undefined,
    own: floors(id, x),
    near: nextTo(h!),
    part: kind && { id: kind.id, name: kind.name },
  };
}
/** The nearest that one can go to: on the same rock, on the same skin, or under the same bridge. */
const nextTo = (h: Home): Row[] => {
  const market = h.id.startsWith("stall:") && h.id.slice(0, h.id.indexOf("/") + 1);
  const all = HOMES.filter((o) => o.id !== h.id && (market ? o.id.startsWith(market) : !!h.rock && o.rock === h.rock && o.id.startsWith("home:bridge") === h.id.startsWith("home:bridge")));
  const at = all.findIndex((o) => HOMES.indexOf(o) > HOMES.indexOf(h));
  return [...all.slice(at < 0 ? 0 : at), ...all.slice(0, at < 0 ? 0 : at)].slice(0, 6).map((o) => ({ ...house(o), key: `n${o.id}`, go: to(ruleOf(o.id)) }));
};

const find = (s: ZionState, words: string): Row[] => {
  const want = plain(words);
  const first = (rows: { row: Row; name: string }[]) => {
    const score = (n: string) => (plain(n) === want ? 0 : plain(n).startsWith(want) ? 1 : plain(n).includes(want) ? 2 : 3);
    return rows.sort((a, b) => score(a.name) - score(b.name)).map((x) => x.row);
  };
  const isPlace = new Set(s.places.map((p) => p.id));
  return [
    ...first(s.places.filter((p) => has(words, p.name, p.what)).map((p) => ({ name: p.name, row: { key: p.id, name: p.name, side: "A place you can use", go: to(p.id) } }))),
    ...first(s.skins.filter((k) => !isPlace.has(k.id) && has(words, k.name, USES[k.use], k.use, "great skin")).map((k) => ({ name: k.name, row: skin(k) }))),
    ...first(
      HOMES.filter((h) => ruleOf(h.id) === h.id && has(words, h.name, h.trade, kindOf(h), h.calling, WELL[h.id]?.[1], h.rock && `rock ${h.rock}`, ROCK[h.rock])).map((h) => ({ name: h.name, row: house(h) })),
    ),
  ];
};
const PARTS = [{ id: "skins", name: "Great skins", what: "Shed skins of elder dragons, stretched between the towers. Markets, theatres and gardens stand on them." }, ...KINDS];

// ------------------------------------------------------------ people
const jobOf = (s: ZionState, p: ZionPerson) => JOBS[p.job ?? ""] ?? (p.job ? `works at ${name(s, p.job)}` : "");
const atOf = (s: ZionState, p: ZionPerson) => (p.at === "home" ? "At home" : p.at === "fog" ? "In the fog" : name(s, p.at));
const two = (h: number) => `${String(h).padStart(2, "0")}:00`;
function person(s: ZionState, id: string): PersonPage | null {
  const p = s.people.find((x) => x.id === id);
  if (!p) return null;
  const at = (x: string | undefined, key: string, side: string): Row[] => (x && placeOf(s, x) ? [{ key, name: name(s, x), side, go: to(x) }] : []);
  const other = (x: string): Row[] => {
    const o = s.people.find((q) => q.id === x);
    return o ? [{ key: o.id, name: o.name, side: o.kind ?? cap(jobOf(s, o)), go: who(o.id) }] : [];
  };
  const today = Math.floor(s.hour / 24);
  const [from, until] = p.shift ?? [];
  return {
    id,
    name: p.name,
    kind: p.kind ?? jobOf(s, p),
    now: p.at === "home" ? sentence(p.does) : `${atOf(s, p)}: ${p.does}.`,
    places: [...at(p.at, "at", "Is here now"), ...(p.job !== p.at ? at(p.job, "job", "Works here") : [])],
    facts: [
      ...(p.calling ? [["Belongs to", `the ${p.calling}`] as [string, string]] : []),
      ...(p.look ? [["Looks", sentence(p.look)] as [string, string]] : []),
      ...(p.home ? [["Lives in", sentence(p.home)] as [string, string]] : []),
      ...(from !== undefined ? [["Works", `${two(from)} to ${two(until)}`] as [string, string]] : []),
    ],
    blocks: [
      ...(p.friends?.length ? [{ key: "friends", title: "Friends", rows: p.friends.flatMap(other) }] : []),
      ...(p.grudge ? [{ key: "grudge", title: "Has a quarrel with", rows: other(p.grudge) }] : []),
    ],
    past: events(s, told(s).filter((e) => e.who.includes(id) && Math.floor(e.hour / 24) === today)).slice(0, 12),
  };
}

// ------------------------------------------------------------ the city
const cutNow = (s: ZionState) => [...Object.values(s.chain.legs), ...Object.values(s.chain.services)].filter((x) => x.cut).length;
/** Cables and services, each with its button: what is behind a cut one piles up, and what is before it runs out. */
const Switches = ({ list, use, undo }: { list: { id: string; name: string; line: string; off: boolean; words: [string, string]; go(): Promise<Answer<unknown>> }[]; use: Use; undo?(): Promise<Answer<unknown>> }) => (
  <>
    <ul className="cv-rows">
      {list.map((x) => (
        <li key={x.id}>
          <div>
            <span className="tv-grow">
              <b>{x.name}</b>
              <span>{x.line}</span>
            </span>
            <Button look="small" busy={use.busy} label={`${x.words[x.off ? 1 : 0]}: ${x.name}`} onClick={() => void use.send(x.go)}>
              {x.words[x.off ? 1 : 0]}
            </Button>
          </div>
        </li>
      ))}
    </ul>
    {undo && (
      <Button busy={use.busy} onClick={() => void use.send(undo)}>
        Undo the last change
      </Button>
    )}
  </>
);
/** hours to the next Burning */
export const next = (s: ZionState) => Math.max(0, s.burning - s.hour);

export const content = (order: Order): Content<ZionState, ZionHouse> => ({
  name,
  glance: (s) => ({
    hour: s.hour,
    running: s.running,
    weather: MOODS[s.mood],
    weatherNote: `${s.moulting ? "Moulting week. " : ""}Burning in ${hours(next(s))}`,
    alarm: cutNow(s) > 0 || s.feels.length > 0,
    people: `${folk(PEOPLE)}, ${count(s.measures.birds)} nesting birds`,
    light: s.made.light ?? null,
  }),
  tryWords: "a trade, such as lanterns",
  landmarks: (s) => {
    const first = ["skull", "vermeil", "hesitation"];
    const rest = [...stops(s), ...s.places.map((p) => p.id), ...Object.keys(WELL), ...s.skins.map((k) => k.id)];
    return [...new Set([...first, ...rest])].filter((id) => name(s, id) !== id);
  },
  places: (s) => {
    const row = (id: string, line?: string): Row => ({ key: id, name: name(s, id), line, go: to(id) });
    const way = stops(s);
    return {
      about: s.about,
      blocks: [
        { key: "places", title: "Places", rows: s.places.filter((p) => !way.includes(p.id)).map((p) => row(p.id, p.what)) },
        {
          key: "way",
          title: "The egg's way",
          text: "Follow an egg from the nest to the kitchen, and its shell back to the nest.",
          rows: way.map((id) => ({ ...row(id, s.chain.stops[id].words), side: s.chain.stops[id].on ? "At work" : "Resting" })),
        },
        { key: "well", title: "Houses that everybody knows", rows: Object.entries(WELL).map(([id, [kind]]) => ({ ...row(id), side: kind })) },
        {
          key: "parts",
          title: "All houses, by kind",
          rows: PARTS.map((x) => ({
            key: x.id,
            name: x.name,
            side: "of" in x ? HOMES.filter((h) => x.of(h)).length : s.skins.length,
            go: { to: "part", id: x.id },
          })),
          note: "Every house has rooms and people of its own. Press one, here or in the picture, to go in.",
        },
      ],
    };
  },
  find,
  part: (s, id) => {
    const x = PARTS.find((o) => o.id === id);
    if (!x) return null;
    const rows = "of" in x ? HOMES.filter((h) => x.of(h)).map((h) => ({ ...house(h), side: h.trade ? undefined : h.rock && `Rock ${h.rock}` })) : s.skins.map(skin);
    return { name: x.name, note: `${x.what} There are ${rows.length}.`, rows };
  },
  place,
  people: (s) => {
    const row = (p: ZionPerson): Row => ({ key: p.id, name: p.name, line: p.kind ?? cap(jobOf(s, p)), side: atOf(s, p), go: who(p.id) });
    return [
      {
        key: "citizens",
        title: "Citizens",
        text: `${folk(PEOPLE)} live here. These are the ones that everybody knows. Each has a job, friends and a quarrel.`,
        rows: s.people.filter((p) => !p.kind).map(row),
      },
      { key: "creatures", title: "Creatures", text: "They work here too, in their own way.", rows: s.people.filter((p) => p.kind).map(row) },
    ];
  },
  person,
  city: (s, use) => {
    const m = s.measures;
    const way = (id: string) => name(s, id);
    return [
      {
        key: "now",
        title: "How the city is doing",
        text: `${count(m.birds)} nesting birds lay about ${count(s.laying)} eggs a day. ${m.hungry ? `${count(m.hungry)} homes went short today.` : "Every home ate."}`,
        stats: [
          [count(PEOPLE), "People"],
          [count(m.birds), "Nesting birds"],
          [`${Math.round(m.content)}%`, "Contentment"],
          [count(m.plates_left), "Plates of food left"],
          [count(m.coins), "Shell coins"],
          [count(m.chest), "In the city's chest"],
          [`${Math.round(m.wear)}%`, "Wear of the cables"],
          [count(m.rope), "Arms of rope in store"],
        ],
      },
      ...(s.feels.length ? [{ key: "feels", title: "What the city feels", rows: s.feels.map((f, i) => ({ key: `${i}`, name: f })) }] : []),
      {
        key: "sky",
        title: "The sky",
        text: s.sky,
        facts: [
          ["Next Burning", next(s) ? `At dusk, in ${hours(next(s))}` : "Now"],
          ...(s.moulting ? [["This week", "Moulting week. Dragons carry a new skin in"] as [string, string]] : []),
          ...s.coming.map((x) => [`In ${hours(x.in)}`, MOODS[x.is]] as [string, string]),
        ],
        note: "At a Burning an old phoenix goes up in flames, and comes out of the ash young again.",
      },
      {
        key: "cables",
        title: "Cables of the egg's way",
        text: "Cut one and see what piles up behind it.",
        body: (
          <Switches
            use={use}
            undo={s.made.log.length ? () => order({ do: "undo" }) : undefined}
            list={Object.entries(s.chain.legs).map(([id, g]) => ({
              ...{ id, off: g.cut, words: ["Cut", "Mend"] as [string, string] },
              name: `${way(g.from)} to ${way(g.to)}`,
              line: `${leg(g)}.`,
              go: () => order({ do: g.cut ? "mend" : "cut", where: id }),
            }))}
          />
        ),
      },
      {
        key: "services",
        title: "Who keeps it going",
        body: (
          <Switches
            use={use}
            list={Object.entries(s.chain.services).map(([id, v]) => ({
              ...{ id, name: v.name, off: v.cut, words: ["Stop", "Back to work"] as [string, string] },
              line: v.cut ? "They have stopped." : (SERVICES[id] ?? "At work."),
              go: () => order({ do: v.cut ? "mend" : "cut", where: id }),
            }))}
          />
        ),
      },
      {
        key: "days",
        title: "Day by day",
        lines: {
          days: s.days.map((d) => d.day),
          lines: DAYS.map(([key, title, unit]) => ({ name: title, unit, values: s.days.map((d) => d[key] ?? 0) })),
        },
      },
    ];
  },
  news: (s) => ({ city: events(s, s.news), you: events(s, s.record) }),
});

/** What Northhold has to say, as data for the one interface of all cities (src/city): its places, people, numbers and news. */
import type { Answer, Block, Content, Event, PersonPage, PlacePage, Row, Talk, Use } from "../city/types";
import { clock, has, people as folkOf, plain } from "../city/words";
import { Button } from "../react/ui";
import { listed, type Drawn } from "./page/listed";
import type { HoldBusiness, HoldDay, HoldEvent, HoldInside, HoldOrder, HoldPerson, HoldState, HoldTalk, Weather } from "./page/types";
import { BUILDINGS, TIER_NAMES, type Building } from "./register";
import { nameOf } from "./rooms/names";
import { folkWord, kindOf } from "./words";

export const ID = "northhold";
/** Who is in an open building by the city's books, and whom its drawing shows there. */
export interface Inside extends HoldInside {
  drawn?: { people: Drawn[]; floors: string[] } | null;
}
export const SKIES: Record<Weather, string> = {
  clear: "Clear",
  cloud: "Cloudy",
  snow: "Snow",
  frost: "Frost",
  blizzard: "Blizzard",
};
/** What one can sell, in words, and what the server calls it. */
const WARES: Record<string, string> = { cut: "cut stone", gem: "rough stone", pot: "pot", orange: "orange" };
export const wareOf = (words: string) => Object.keys(WARES).find((k) => WARES[k] === words) ?? words;
const CHANGED: Record<string, string> = {
  ...{ coin: "Coins", gem: "Rough stones", cut: "Cut stones", bread: "Loaves", pot: "Pots", pick: "Picks" },
  ...{ orange: "Oranges", mark: "Guild marks", pass: "Passes to Northhead" },
};
const IS: Record<HoldBusiness["is"], string | undefined> = {
  home: undefined,
  open: "Open now.",
  closed: "Closed at this hour.",
  shut: "Shut. It waits for somebody to run it.",
  broken: "Too worn to work in. It waits to be mended.",
};
/** What the buildings are, in groups: by the rules' own word for each. */
const KINDS: [role: string, name: string][] = [
  ["tavern", "Taverns and ale halls"],
  ["inn", "Inns"],
  ["eatery", "Cookshops and dining rooms"],
  ["bakery", "Bakeries"],
  ["stall", "Shops and sellers"],
  ["weaver", "Weavers, tailors and laundries"],
  ["forge", "Makers in leather, wood and iron"],
  ["smithy", "Smithies"],
  ["cutter", "Gem cutters and jewellers"],
  ["atelier", "Workshops of the fine crafts"],
  ["merchant", "Merchant houses and banks"],
  ["hall", "Guard houses and halls"],
  ["tower", "Towers, spires and tall chimneys"],
  ["home", "Homes and lodgings"],
];
const LEVELS = ["the lowest level", "the second level", "the third level", "the top level"];
/** The city's work is one chain: what each part of it is called. */
export const LINKS: Record<string, string> = {
  mines: "The mines",
  mammoths: "The thrums",
  sorting: "The Sorting House",
  smithy: "The smithies",
  cutters: "The gem cutters",
  mill: "The Wool Mill",
  caravans: "The caravans",
  boats: "The flying boats",
  trolley: "The water trolley",
  springs: "The hot springs",
  crystals: "The wall crystals",
  guards: "The watch",
  bakers: "The bakers",
  exchange: "The Silver Exchange",
};
/** Where the households say they work, when that is a place. */
const JOBS: Record<string, string> = { "the watch at the gates": "barracks", "the trolley": "lowstation" };
const DAYS: { key: keyof HoldDay; name: string; unit?: string }[] = [
  { key: "people", name: "People living here" },
  { key: "content", name: "Contentment", unit: "%" },
  { key: "warmth", name: "Warmth inside the walls", unit: "%" },
  { key: "open", name: "Trades that are open" },
  { key: "coin", name: "Coins in the city" },
  { key: "crown", name: "Coins of the crown" },
  { key: "meals", name: "Meals sold in a day" },
  { key: "dug", name: "Baskets of ore dug in a day" },
  { key: "cover", name: "Watches stood at the gates", unit: "%" },
  { key: "hungry", name: "Hungry households" },
];
/** The names that matter most, for when there is no room for all of them. */
const FIRST = ["castle", "market", "arena", "opera", "exchange", "landing", "playhouse", "ribhall", "smithy", "glasshouse", "baths", "frostspire", "emberspire"]; // prettier-ignore
/** So many of those in a building are listed. */
const MANY = 40;

const count = (n: number) => n.toLocaleString("en-US");
const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const full = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
const hour = (h: number) => `${String(Math.floor(h) % 24).padStart(2, "0")}:00`;
const to = (id: string) => ({ to: "place", id }) as const;
const coins = (n: number) => (n === 1 ? "1 coin" : `${count(n)} coins`);
/** "a loaf, 2 pots and an orange" */
const list = (all: string[]) => (all.length < 2 ? (all[0] ?? "nothing") : `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}`);

// ------------------------------------------------------------ names
const BUILDING = new Map(BUILDINGS.map((b) => [b.id, b]));
const group = (b: Building) => (b.kind === "place" ? "place" : b.kind === "landmark" ? "tower" : (nameOf(b.id)?.role ?? "hall"));
const name = (s: HoldState, id: string) =>
  id === ID ? s.name : (nameOf(id)?.name ?? s.places.find((p) => p.id === id)?.name ?? s.names[id] ?? id);
/** The city's own books have another name for some places, and the news is written with it. */
const also = (s: HoldState, id: string) => {
  const theirs = s.places.find((p) => p.id === id)?.name;
  const bare = (x: string) => plain(x).replace(/^the /, "");
  return theirs && bare(theirs) !== bare(name(s, id)) ? theirs : undefined;
};
const personOf = (s: HoldState, id: string) =>
  id === "you" ? "You" : (s.people.find((p) => p.id === id)?.name ?? s.visitors.find((v) => v.id === id)?.name ?? s.names[id] ?? id);
const jobOf = (s: HoldState, job: string) =>
  JOBS[job] ?? s.places.find((p) => plain(p.name).replace(/^the /, "") === plain(job).replace(/^the /, ""))?.id;

const events = (s: HoldState, all: readonly HoldEvent[]): Event[] =>
  all
    .filter((e) => e.told)
    .map((e) => ({
      id: e.id,
      hour: e.hour,
      text: e.told,
      place: e.place ? { id: e.place, name: name(s, e.place) } : undefined,
      changes: e.changes.map(([k, a, b]) => `${CHANGED[k] ?? first(k)}: ${a} to ${b}`),
    }));
const newest = (all: readonly HoldEvent[]) =>
  [...new Map(all.map((e) => [e.id, e])).values()].sort((a, b) => b.hour - a.hour || b.id - a.id);
/** Where all are from the city's book of lines that is said once, under them; else at each line that is. */
const booked = (all: readonly HoldTalk[]) => all.length > 0 && all.every((t) => t.lines.every((l) => l.stock));
const BOOK = "These lines come from the city's own book of talk. No language model wrote them.";
const talks = (s: HoldState, all: readonly HoldTalk[]): Talk[] =>
  all.map((t) => ({
    id: t.id,
    hour: t.hour,
    place: { id: t.place, name: t.place === "home" ? "At home" : name(s, t.place) },
    lines: t.lines.map((l) => ({
      who: l.who,
      name: personOf(s, l.who),
      text: l.text,
      note: l.stock && !booked(all) ? "a set answer" : undefined,
    })),
  }));

// ------------------------------------------------------------ places and buildings
const building = (s: HoldState, b: Building): Row => ({
  key: b.id,
  name: name(s, b.id),
  side: `${nameOf(b.id)?.kind ?? "Building"}${s.buildings[b.id]?.is === "shut" ? ", shut" : ""}`,
  go: to(b.id),
});
/** A list for people to read: the trades first, by what they are, and then the homes. */
const ORDER = new Map<string, number>([["place", -1], ...KINDS.map(([k], i): [string, number] => [k, i])]);
const inOrder = (all: Building[]) => all.sort((a, b) => (ORDER.get(group(a)) ?? 99) - (ORDER.get(group(b)) ?? 99));
const PARTS: { id: string; name: string; note: string; all: Building[] }[] = [
  ...TIER_NAMES.map((x, i) => {
    const all = inOrder(BUILDINGS.filter((b) => b.tier === i));
    return { id: `level-${i}`, name: x, note: `${first(LEVELS[i])}. ${all.length} buildings and places.`, all };
  }).reverse(),
  ...KINDS.map(([k, x]) => {
    const all = BUILDINGS.filter((b) => group(b) === k);
    return { id: `kind-${k}`, name: x, note: `${all.length} in the city.`, all };
  }),
];
const nextTo = (b: Building) =>
  BUILDINGS.filter((x) => x !== b && x.tier === b.tier)
    .map((x) => ({ x, far: Math.hypot(x.x - b.x, x.z - b.z) }))
    .sort((a, c) => a.far - c.far)
    .slice(0, 5)
    .map(({ x }) => x);

/** Everybody the drawing shows in it, with what they do there, and after them those of the house who are out. */
function whoIs(s: HoldState, id: string, inside: Inside | null): Pick<PlacePage, "people" | "more"> {
  if (inside?.id !== id) return {};
  const known = new Set(s.people.map((p) => p.id));
  const { drawn } = inside;
  const all: Row[] = drawn
    ? listed(drawn.people, inside.people, kindOf(id)).map((p, i) => {
        // "Bera Kettle, a customer": the name, and what they are here
        const [who, role] = p.name.split(/, (.*)/);
        return {
          key: `${p.id ?? "drawn"} ${i}`,
          name: who,
          line: `${first(folkWord(p.folk))}${role ? `, ${role}` : ""}. ${full(first(p.what))}`,
          side: p.out ? "Out" : p.here ? drawn.floors[p.floor ?? 0] : "Elsewhere in it",
          go: p.id && known.has(p.id) ? ({ to: "person", id: p.id } as const) : undefined,
        };
      })
    : inside.people.map((p, i) => ({
        key: `${p.id} ${i}`,
        name: p.name,
        line: `${first(folkWord(p.folk))}. ${full(first(p.what))}`,
        side: p.here ? undefined : "Out",
        go: known.has(p.id) ? ({ to: "person", id: p.id } as const) : undefined,
      }));
  return { people: all.slice(0, MANY), more: all.length > MANY ? `And ${count(all.length - MANY)} more.` : undefined };
}
/** What a house or a trade did, by the city's own books. */
function business(s: HoldState, id: string): Block[] {
  const x = s.buildings[id];
  if (!x || (!x.people && x.is === "home")) return [];
  const home = x.is === "home";
  const at = x.job ? jobOf(s, x.job) : undefined;
  return [
    {
      key: "business",
      title: home ? "How they live" : "Its business",
      facts: [
        [home ? "Live here" : "Household", folkOf(x.people)],
        ...(x.hands ? [[home ? "Go to work" : "Work in it", folkOf(x.hands)] as [string, string]] : []),
        ...(x.stock ? [["In stock", first(x.stock)] as [string, string]] : []),
        ["Coins", count(x.coin)],
        ["Contentment", `${x.content}%`],
        ["Today", full(first(x.today))],
        ["Yesterday", full(first(x.before || "nothing yet"))],
        ["Wear", `${x.worn}%`],
      ],
      rows: x.job
        ? [{ key: "work", name: at ? name(s, at) : first(x.job), side: "They work there", go: at ? to(at) : undefined }]
        : undefined,
    },
  ];
}
function place(s: HoldState, id: string, inside: Inside | null): PlacePage | null {
  const p = s.places.find((x) => x.id === id);
  const b = BUILDING.get(id);
  if (!p && !b) return null;
  const table = nameOf(id);
  const mine = inside?.id === id ? inside : null;
  const tier = b?.tier ?? p!.tier;
  const floors = mine?.drawn?.floors.length || b?.floors || 0;
  const other = also(s, id);
  const you = s.visitors.find((v) => v.id === "you");
  return {
    id,
    name: name(s, id),
    kind: table?.kind ?? "Mine",
    about: table?.line ?? p?.what,
    where: [
      `${TIER_NAMES[tier]}, ${LEVELS[tier]}.`,
      floors > 0 && (floors === 1 ? "One floor." : `${floors} floors.`),
      other && `The city's news calls it ${other.replace(/^The /, "the ")}.`,
    ]
      .filter(Boolean)
      .join(" "),
    // (the household is out, and still there are others in it whom one sees)
    now: (mine?.now || p?.now || (s.buildings[id] && IS[s.buildings[id].is]))?.replace("Nobody is in", mine?.drawn?.people.length ? "None of them is in" : "Nobody is in"),
    acts: p?.actions.map((a) => ({
      id: a.id,
      name: a.name,
      what: a.what,
      items: a.items.length ? a.items.map((x) => WARES[x] ?? x) : undefined,
      words: a.words || undefined,
    })),
    carry: you && `You have ${coins(you.coin)} and carry ${list(you.carries)}.`,
    own: business(s, id),
    ...whoIs(s, id, inside),
    past: events(s, newest([...(p?.past ?? []), ...s.record, ...s.news]).filter((e) => e.place === id)).slice(0, 8),
    near: b && nextTo(b).map((x) => building(s, x)),
    part: { id: `level-${tier}`, name: TIER_NAMES[tier] },
  };
}

// ------------------------------------------------------------ people
function person(s: HoldState, p: HoldPerson): PersonPage {
  const today = Math.floor(s.hour / 24);
  const home = p.at === "home";
  const spoke = s.talks.filter((t) => t.a === p.id || t.b === p.id);
  const works = `${hour(p.start)} to ${hour(p.end)}`;
  return {
    id: p.id,
    name: p.name,
    kind: `${first(folkWord(p.folk))}, ${low(p.job)}`,
    now: home ? "At home now." : `At ${name(s, p.at)} now.`,
    places: [
      ...(home ? [] : [{ key: "at", name: name(s, p.at), side: "Is here now", go: to(p.at) }]),
      ...(p.work === p.at ? [] : [{ key: "work", name: name(s, p.work), side: `Works here, ${works}`, go: to(p.work) }]),
    ],
    facts: [
      ["Folk", first(folkWord(p.folk))],
      ["Lives in", TIER_NAMES[p.tier]],
      ["Is", full(first(p.traits))],
      ["Before", p.history],
      ["Wants", p.drive],
      ["Good at", full(first(p.skills))],
      ["Works", `${name(s, p.work)}, ${works}`],
    ],
    past: events(s, newest(s.news).filter((e) => e.who.includes(p.id) && Math.floor(e.hour / 24) === today)).slice(0, 12),
    blocks: [
      { key: "talks", title: "Talks", talks: talks(s, spoke).slice(0, 8), empty: `Nobody has written down a talk with ${p.name} yet.`, note: booked(spoke) ? BOOK : undefined },
    ],
  };
}

// ------------------------------------------------------------ the city
/** One part of the city's work, with the button that stops it or lets it go on. */
function Chain({ s, use, change }: { s: HoldState; use: Use; change?(o: HoldOrder): Promise<Answer<unknown>> }) {
  return (
    <div className="cv-cards">
      {s.links.map((l) => {
        const called = LINKS[l.id] ?? first(l.id);
        return (
          <div key={l.id} className={l.cut ? "cv-card cv-card-on" : "cv-card"}>
            <div className="tv-row">
              <span className="tv-grow">
                <b>{called}</b>
                <br />
                <span className="cv-soft">{l.cut ? `Stopped: ${l.when}.` : "At work."}</span>
              </span>
              {change && (
                <Button
                  look="small"
                  busy={use.busy}
                  label={`${l.cut ? "Let go on" : "Stop"}: ${called}`}
                  onClick={() => void use.send(() => change({ do: l.cut ? "open" : "shut", link: l.id }))}
                >
                  {l.cut ? "Let it go on" : "Stop it"}
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
const boat = (s: HoldState, b: HoldState["boats"][number]) =>
  b.off
    ? "Won't fly"
    : s.hour < b.lands
      ? `Lands at ${hour(b.lands)}`
      : s.hour < b.leaves
        ? `Here until ${hour(b.leaves)}`
        : `Landed at ${hour(b.lands)}, gone again`;

function city(s: HoldState, use: Use, change?: (o: HoldOrder) => Promise<Answer<unknown>>): Block[] {
  const n = s.doing.now;
  return [
    {
      key: "now",
      title: "How the city is doing",
      text: "It lives by itself: its people work, buy, eat and move about without an agent or a language model. Code counts all of it.",
      stats: [
        [count(n.people), "People"],
        [`${n.content}%`, "Contentment"],
        [count(n.open), "Trades that are open"],
        [`${n.warmth}%`, "Warmth inside the walls"],
        [`${n.flow}%`, "Hot springs"],
        [count(n.crystals), "New stones for the wall crystals today"],
        [`${s.watch.on}/${s.watch.need}`, "Watch at the gates"],
        [count(n.hungry), "Hungry households"],
        [count(n.coin), "Coins in the city"],
        [count(n.crown), "Coins of the crown"],
        [count(n.exchange), "Coins of the Exchange"],
        [count(n.purse), "Coins in the Deep Purse"],
      ],
    },
    {
      key: "moods",
      title: "How content they are",
      facts: ["Labourers", "Artisans", "Nobles"].map((x, i) => [x, `${n.moods[i] ?? 0}%`]),
    },
    {
      key: "sky",
      title: "The sky",
      text: s.sky,
      facts: s.coming.map((c) => [c.in === 1 ? "In 1 hour" : `In ${c.in} hours`, SKIES[c.is]]),
      rows: [{ key: "lens", name: name(s, "frostspire"), side: "Look through its lens", go: to("frostspire") }],
    },
    {
      key: "kingsnight",
      title: "Kingsnight",
      text: s.kingsnight.on
        ? "It is on now. The court dances in the Rime Ballroom, and the great games are on in the Pit."
        : `It begins on ${low(clock(s.kingsnight.next))}. The court dances in the Rime Ballroom then, and the great games are on in the Pit.`,
      rows: [
        { key: "ballroom", name: name(s, "ballroom"), side: "The dance", go: to("ballroom") },
        { key: "arena", name: name(s, "arena"), side: "The great games", go: to("arena") },
      ],
    },
    {
      key: "ways",
      title: "Boats and the trolley",
      rows: [
        ...s.boats.map((b) => ({ key: b.id, name: b.name, line: `A flying boat from ${b.from}`, side: boat(s, b), go: to("landing") })),
        {
          key: "trolley",
          name: "The water trolley",
          line: `Between the levels, on spring water. Worn to ${s.trolley.worn}%`,
          side: s.trolley.runs ? "Runs" : "Stands still",
          go: to("lowstation"),
        },
      ],
      note: s.boats.length ? undefined : "No flying boat comes today.",
    },
    ...(s.doing.days.length
      ? [
          {
            key: "days",
            title: "Day by day",
            lines: {
              days: s.doing.days.map((d, i) => d.day ?? i + 1),
              lines: DAYS.map((l) => ({ name: l.name, unit: l.unit, values: s.doing.days.map((d) => Number(d[l.key] ?? 0)) })),
            },
          },
        ]
      : []),
    {
      key: "chain",
      title: "What the city hangs on",
      text: "Its work is one chain: each part needs what another makes. Stop a part, let some time pass, and see what the city does without it.",
      body: <Chain s={s} use={use} change={change} />,
    },
  ];
}

/** `change`: how a part of the chain is stopped, and let go on. */
export const contentOf = (change?: (o: HoldOrder) => Promise<Answer<unknown>>): Content<HoldState, Inside> => ({
  name,
  glance: (s) => ({
    hour: s.hour,
    running: s.running,
    weather: SKIES[s.weather],
    weatherNote: `${s.warmth >= 60 ? "Mild" : s.warmth >= 40 ? "Cool" : "Cold"} inside the walls`,
    alarm: s.warmth < 40,
    people: folkOf(s.doing.now.people),
    light: s.made.light,
  }),
  tryWords: "a trade, such as bakery",
  landmarks: (s) => [
    ...new Set([
      ...FIRST,
      ...s.places.map((p) => p.id),
      ...BUILDINGS.filter((b) => b.kind === "landmark").map((b) => b.id),
    ]),
  ],
  places: (s) => ({
    about: s.about,
    blocks: [
      {
        key: "places",
        title: "Places",
        // (the mines come last: their mouths can be seen, but there is nothing to look into)
        rows: [...s.places.filter((p) => BUILDING.has(p.id)), ...s.places.filter((p) => !BUILDING.has(p.id))].map((p) => ({
          key: p.id,
          name: name(s, p.id),
          line: p.now,
          go: to(p.id),
        })),
      },
      {
        key: "levels",
        title: "Buildings, by level",
        rows: PARTS.slice(0, 4).map((x) => ({ key: x.id, name: x.name, side: x.all.length, go: { to: "part", id: x.id } })),
      },
      {
        key: "kinds",
        title: "Buildings, by what they are",
        rows: PARTS.slice(4).map((x) => ({ key: x.id, name: x.name, side: x.all.length, go: { to: "part", id: x.id } })),
        note: "Each building can be looked into. The city's own people live, work and buy there by themselves; you can do something at the places.",
      },
    ],
  }),
  find(s, words) {
    const want = plain(words);
    const rank = (n: string, kind: string) => {
      const x = plain(n).replace(/^the /, "");
      const w = want.replace(/^the /, "");
      return x === w ? 0 : x.startsWith(w) ? 1 : has(want, n) ? 2 : has(want, kind) ? 3 : 4;
    };
    const mines = s.places
      .filter((p) => !BUILDING.has(p.id) && has(want, p.name, p.what))
      .map((p) => ({ row: { key: p.id, name: p.name, side: "Mine", go: to(p.id) } as Row, at: rank(p.name, "mine") }));
    const others = BUILDINGS.filter((b) => {
      const n = nameOf(b.id);
      return has(want, n?.name, n?.kind, n?.line, TIER_NAMES[b.tier], also(s, b.id));
    }).map((b) => {
      const n = nameOf(b.id)!;
      const at = Math.min(rank(n.name, n.kind), also(s, b.id) ? rank(also(s, b.id)!, n.kind) : 4);
      // (a place one can do something at comes before the houses that only begin with the word)
      return { row: building(s, b), at: at - (b.kind === "place" ? 1.5 : 0) };
    });
    return [...mines, ...others].sort((a, b) => a.at - b.at).map((x) => x.row);
  },
  part(s, id) {
    const x = PARTS.find((p) => p.id === id);
    return x ? { name: x.name, note: x.note, rows: x.all.map((b) => building(s, b)) } : null;
  },
  place,
  people(s) {
    const you = s.visitors.find((v) => v.id === "you");
    return [
      {
        key: "citizens",
        title: "Citizens",
        text: "They live here and aren't your agents. Each has a job, a history and a way of speaking of their own.",
        rows: s.people.map((p) => ({
          key: p.id,
          name: p.name,
          line: `${first(folkWord(p.folk))}, ${low(p.job)}`,
          side: p.at === "home" ? "At home" : name(s, p.at),
          go: { to: "person", id: p.id },
        })),
        note: `${count(s.doing.now.people)} people live in Northhold. Open a building to see who is in it, and what they do.`,
      },
      ...(you
        ? [
            {
              key: "you",
              title: "You",
              text: `You have ${coins(you.coin)} and carry ${list(you.carries)}.`,
              rows: [{ key: "at", name: name(s, you.at), side: "You are here", go: to(you.at) }],
            },
          ]
        : []),
      {
        key: "talks",
        title: "What they said to each other",
        talks: talks(s, s.talks).slice(0, 12),
        empty: "Nothing was written down yet.",
        note: booked(s.talks) ? BOOK : undefined,
        folded: true,
      },
    ];
  },
  person(s, id) {
    const p = s.people.find((x) => x.id === id);
    return p ? person(s, p) : null;
  },
  city: (s, use) => city(s, use, change),
  news: (s) => ({ city: events(s, newest(s.news)).slice(0, 80), you: events(s, newest(s.record)) }),
});

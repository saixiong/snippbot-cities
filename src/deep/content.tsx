/** What Lavahold has to say, as data for the one interface of all cities (src/city): its places, people, numbers and news. */
import type {
  Block,
  Caption,
  Content,
  Event,
  PersonPage,
  PlacePage,
  Row,
  Talk,
  Use,
} from "../city/types";
import { has, people as peopleOf, time } from "../city/words";
import { Button } from "../react/ui";
import type { DeepRide } from "./mount";
import {
  BUILDING,
  BUILDINGS,
  find,
  nextTo,
  PARTS,
  type Building,
} from "./register";
import type {
  DeepBusiness,
  DeepDay,
  DeepEvent,
  DeepInside,
  DeepMachine,
  DeepMood,
  DeepPerson,
  DeepShip,
  DeepState,
  DeepTalk,
  DeepTied,
  DeepVisitor,
  People,
} from "./types";

export const ID = "lavahold";
/** Who has to do with what stands open; and when the drawing knows it, on which floor each of them is. */
export type Within = DeepInside & { on?: Record<string, string> };

const MOODS: Record<DeepMood, [name: string, what: string]> = {
  calm: ["Calm", "The mountain keeps to itself."],
  surge: ["Surge", "The fall runs higher and hotter than anybody ordered."],
  ash: ["Ash", "Ash comes down the hole, and lamps burn at noon."],
  gas: ["Gas", "Yellow gas climbs out of the bed. Canaries are on duty."],
  quake: ["Quake", "The mountain turns over in its sleep."],
  closed: ["Hole closed", "The hole is shut: no daylight, no ships."],
};
const FOLK: Record<People, string> = {
  ...{ goblin: "Goblin", gnome: "Gnome", troll: "Troll", orc: "Orc" },
  ...{ human: "Human", dwarf: "Dwarf" },
};
const TIES: Record<DeepTied["tie"], string> = {
  owns: "Owns it",
  keeps: "Keeps it",
  works: "Works here",
  lives: "Lives here",
  visits: "Came by",
};
const IS: Record<DeepBusiness["is"], string | undefined> = {
  home: undefined,
  open: "Open now.",
  closed: "Closed at this hour.",
  shut: "Shut. It waits for a new keeper.",
  broken: "Too worn to work in. It waits to be mended.",
  cold: "Cold: its lava or its shaft stands still, so nothing gets made.",
};
/** The contraptions, one after the other as the lava comes to them. */
const WAY = [
  ...["dippers", "highpot", "hammers", "crusher", "smelter", "cutter"],
  ...["lungs", "hoist", "glass", "clock", "engine", "sluice"],
  ...["boiler", "spit", "lifts", "foundry"],
];
const LINES: {
  key: keyof DeepDay;
  name: string;
  unit?: string;
  of?: keyof DeepDay;
}[] = [
  { key: "lava", name: "Lava caught", unit: "%" },
  { key: "air", name: "Air", unit: "%" },
  { key: "content", name: "Contentment", unit: "%" },
  { key: "people", name: "People living here" },
  { key: "busy", name: "Businesses that did something", of: "trading" },
  { key: "coin", name: "Snippbits in the city" },
  { key: "ore", name: "Ore in store" },
  { key: "metal", name: "Metal in store" },
  { key: "goods", name: "Goods on the shelves" },
  { key: "food", name: "Food in store" },
];
/** So much of the news is listed. */
const MANY = 120;

const count = (n: number) => n.toLocaleString("en-US");
const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const small = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** What the city says in a few words, as a whole sentence. */
const sentence = (s: string) => s.replace(/[.\s]*$/, ".");
const to = (id: string) => ({ to: "place", id }) as const;
const carried = (x: { carries: string[] }) => x.carries.join(", ") || "nothing";
const guests = (s: DeepState) => s.visitors.filter((v) => v.id !== "you");
const works = (m: DeepMachine) =>
  m.runs ? "Runs" : m.shut ? "Shut" : m.worn >= 100 ? "Broken" : "Stands still";

const name = (s: DeepState, id: string) =>
  id === ID
    ? s.name
    : (s.places.find((p) => p.id === id)?.name ??
      BUILDING[id]?.name ??
      s.names[id] ??
      id);
const nameOf = (s: DeepState, id: string) =>
  id === "you"
    ? "You"
    : (s.people.find((p) => p.id === id)?.name ??
      s.visitors.find((v) => v.id === id)?.name ??
      id);
const events = (s: DeepState, list: DeepEvent[], most = MANY): Event[] =>
  list
    .filter((r) => r.told && r.action !== "go")
    .slice(0, most)
    .map((r) => ({
      id: r.id,
      hour: r.hour,
      text: r.told,
      place: r.place ? { id: r.place, name: name(s, r.place) } : undefined,
      changes: r.changes.map(([k, a, b]) => `${k}: ${a} to ${b}`),
      mark: s.places.some((p) => p.together.some((t) => t.id === r.action))
        ? "Together"
        : undefined,
    }));
const talks = (s: DeepState, who: string): Talk[] =>
  s.talks
    .filter((t) => t.a === who || t.b === who)
    .map((t) => ({
      id: t.id,
      hour: t.hour,
      place: { id: t.place, name: name(s, t.place) },
      lines: t.lines.map((l) => line(s, l)),
    }));
const line = (s: DeepState, l: DeepTalk["lines"][number]) => ({
  who: l.who,
  name: nameOf(s, l.who),
  text: l.text,
  agent: s.visitors.some((v) => v.id === l.who),
  note: l.stock ? "a set answer" : undefined,
});

// ------------------------------------------------------------ places and buildings
const building = (s: DeepState, b: Building): Row => {
  const is = s.buildings[b.id]?.is;
  const off = is === "shut" || is === "cold" || is === "broken";
  return {
    key: b.id,
    name: b.name,
    side: `${b.kind}${off ? `, ${is}` : ""}`,
    go: to(b.id),
  };
};
/** Who is there now with a page of their own, and who has a tie to it by the city's own books. */
const about = (
  s: DeepState,
  id: string,
  x: Within | null,
): Pick<PlacePage, "people" | "more"> => {
  const known = x?.id === id ? x : null;
  const tied = known?.people ?? [];
  const here = [
    ...s.people.map((p) => ({ p, is: p.job })),
    ...guests(s).map((p) => ({ p, is: "Visitor" })),
  ].filter(({ p }) => p.at === id && !tied.some((t) => t.id === p.id));
  if (!known && !here.length) return {};
  const more = (known?.ties ?? tied.length) - tied.length;
  const words = [
    more > 0 && `And ${count(more)} more belong to it.`,
    tied.some((p) => !p.here) && "Whoever is out now is pale in the picture.",
  ].filter(Boolean);
  return {
    people: [
      ...here.map(({ p, is }) => ({
        key: p.id,
        name: p.name,
        line: `${FOLK[p.folk]}. ${sentence(is)}`,
        side: "Is here now",
        go: { to: "person", id: p.id } as const,
      })),
      ...tied.map((p) => ({
        key: p.id,
        name: p.name,
        line: [
          `${FOLK[p.folk]}.`,
          p.what && sentence(p.what),
          !p.here && !/ now\.?$/.test(p.what) && "Out now.",
          known?.on?.[p.id] && `${known.on[p.id]}.`,
        ]
          .filter(Boolean)
          .join(" "),
        side: TIES[p.tie],
        go: p.citizen
          ? ({ to: "person", id: p.id } as const)
          : p.home && p.home !== id
            ? to(p.home)
            : undefined,
      })),
    ],
    more: words.join(" ") || undefined,
  };
};
/** One contraption: what it does, how it stands, and what the city goes without while it stands still. */
const contraption = (m: DeepMachine): Block => ({
  key: "contraption",
  title: "The contraption",
  text: m.runs
    ? undefined
    : [
        m.shut ? "Somebody shut it." : "It stands still.",
        m.why && sentence(first(m.why)),
        `What stops with it: ${sentence(m.job)}`,
      ]
        .filter(Boolean)
        .join(" "),
  facts: [
    ["Its job", sentence(m.job)],
    ["Now", works(m)],
    ["Lava it gets", `${m.heat}%`],
    ["Wear", `${m.worn}%`],
  ],
  note: m.runs
    ? "If somebody shuts it, the city goes without that until it is opened again."
    : undefined,
});
/** What a building did, by the city's own books. */
const business = (s: DeepState, b: Building): Block[] => {
  const x = s.buildings[b.id];
  if (!x) return [];
  const home = x.is === "home";
  const hands =
    x.hands === 1 ? "1 household works" : `${x.hands} households work`;
  const facts: [string, string][] = [
    [
      home ? "People" : "Runs it",
      `${peopleOf(x.people)}${x.hands > 0 ? `, and ${hands} here` : ""}`,
    ],
    ...(x.stock ? [["In stock", first(x.stock)] as [string, string]] : []),
    ["Snippbits", count(x.coin)],
    ["Today", x.today],
    ...(x.before ? [["Yesterday", x.before] as [string, string]] : []),
    ["Wear", `${x.worn}%`],
  ];
  return [
    {
      key: "business",
      title: home ? "How they live" : "Its business",
      text: IS[x.is],
      facts,
      rows: x.job
        ? [
            {
              key: "work",
              name: name(s, x.job),
              side: "They work there",
              go: to(x.job),
            },
          ]
        : undefined,
    },
  ];
};
function place(
  s: DeepState,
  id: string,
  inside: Within | null,
): PlacePage | null {
  const p = s.places.find((x) => x.id === id);
  if (p) {
    const you = s.visitors.find((x) => x.id === "you");
    const m = s.machines[id];
    // The lists hold the newest of the whole city. What the place itself keeps may be older.
    const past = [
      ...new Map(
        [...p.past, ...s.record, ...s.news].map((r) => [r.id, r]),
      ).values(),
    ]
      .filter((r) => r.place === id)
      .sort((a, b) => b.hour - a.hour || b.id - a.id);
    return {
      id,
      name: p.name,
      kind: "Place",
      about: p.what,
      now: p.now,
      carry: `You carry: ${you ? carried(you) : "nothing"}.`,
      acts: p.actions,
      own: [
        ...(m ? [contraption(m)] : []),
        ...p.together.map((x) => ({
          key: x.id,
          title: "Takes two",
          text: `${x.name}. ${x.what}`,
        })),
      ],
      ...about(s, id, inside),
      past: events(s, past, 8),
    };
  }
  const b = BUILDING[id];
  if (!b) return null;
  return {
    id,
    name: b.name,
    kind: b.kind,
    about: b.about,
    where: `${b.where}. ${b.floors === 1 ? "One floor" : `${b.floors} floors`}, built by ${b.folk}s.${b.tap ? " Lava from the trough beside it heats its hearth." : ""}`,
    own: business(s, b),
    ...about(s, id, inside),
    past: events(
      s,
      s.news.filter((r) => r.place === id),
      8,
    ),
    near: nextTo(b).map((x) => building(s, x)),
    part: PARTS.find((x) => x.id === b.part),
  };
}

// ------------------------------------------------------------ people
function citizen(s: DeepState, p: DeepPerson): PersonPage {
  const today = Math.floor(s.hour / 24);
  const did = s.news.filter(
    (r) => r.who.includes(p.id) && Math.floor(r.hour / 24) === today,
  );
  const hours = `${p.start}:00 to ${p.end}:00`;
  return {
    id: p.id,
    name: p.name,
    kind: `${FOLK[p.folk]}, ${small(p.job)}`,
    now: `At ${name(s, p.at)}, carrying ${carried(p)}.`,
    places: [
      { key: "at", name: name(s, p.at), side: "Is here now", go: to(p.at) },
      ...(p.work === p.at
        ? []
        : [
            {
              key: "work",
              name: name(s, p.work),
              side: `Works here, ${hours}`,
              go: to(p.work),
            },
          ]),
    ],
    facts: [
      ["Is", p.traits],
      ["Before", p.history],
      ...(p.hides ? [["Hides", p.hides] as [string, string]] : []),
      ["Wants", p.drive],
      ["Good at", p.skills],
      ["Works", `${name(s, p.work)}, ${hours}`],
    ],
    past: events(s, did, 12),
    blocks: [
      {
        key: "talks",
        title: "Talks",
        talks: talks(s, p.id),
        empty: `Nobody has talked with ${p.name.split(" ")[0]} yet.`,
      },
    ],
  };
}
const visitor = (s: DeepState, a: DeepVisitor): PersonPage => ({
  id: a.id,
  name: a.name,
  kind: `${FOLK[a.folk]}, visiting`,
  now: `At ${name(s, a.at)}, carrying ${carried(a)}${a.owes > 0 ? `, and owes ${count(a.owes)} snippbits` : ""}.`,
  places: [
    { key: "at", name: name(s, a.at), side: "Is here now", go: to(a.at) },
  ],
  facts: [],
  blocks: [
    {
      key: "did",
      title: "What they did",
      events: events(
        s,
        s.record.filter((r) => r.who.includes(a.id)),
        12,
      ),
      empty: "Nothing yet.",
    },
    { key: "talks", title: "Talks", talks: talks(s, a.id), empty: "None yet." },
  ],
});

// ------------------------------------------------------------ the city
const ship = (x: DeepShip, hour: number, shut: boolean): Row => ({
  key: x.id,
  name: x.name,
  line: `Brings ${small(x.brings)}, takes ${small(x.takes)}.`,
  side: x.off
    ? "Turned back"
    : x.leaves <= hour
      ? "Gone"
      : x.lands > hour
        ? `Lands at ${time(x.lands)}`
        : shut
          ? "Cast off"
          : "At the dock",
});
function city(s: DeepState, use: Use): Block[] {
  const n = s.doing.now;
  return [
    {
      key: "now",
      title: "How the city is doing",
      text: "It lives by itself: its people work, buy, eat and move about without an agent or a language model. Code counts all of it.",
      stats: [
        [count(n.people), "People"],
        [`${n.open}/${n.trading}`, "Businesses with a keeper"],
        [`${n.lava}%`, "Lava caught"],
        [`${n.air}%`, "Air"],
        [`${n.content}%`, "Contentment"],
        [count(n.coin), "Snippbits"],
        [count(n.chest), "In the city's chest"],
        [count(n.metal), "Metal"],
        [count(n.food), "Food"],
      ],
    },
    {
      key: "mountain",
      title: `The mountain: ${(MOODS[s.mood] ?? MOODS.calm)[0].toLowerCase()}`,
      text: `${(MOODS[s.mood] ?? MOODS.calm)[1]} ${s.sky}`,
      body: use.drawn ? (
        <Button onClick={() => use.ride("lava")}>Follow the lava</Button>
      ) : undefined,
    },
    {
      key: "coming",
      title: "What the seers expect",
      facts: s.coming.map((x) => [
        x.in === 1 ? "In an hour" : `In ${x.in} hours`,
        (MOODS[x.is] ?? MOODS.calm)[0],
      ]),
      empty: "They are not saying.",
    },
    {
      key: "ships",
      title: "Ships",
      rows: s.ships
        .slice(0, 6)
        .map((x) => ship(x, s.hour, s.mood === "closed")),
      empty: "None is expected.",
    },
    {
      key: "days",
      title: "Day by day",
      lines: {
        days: s.doing.days.map((d) => d.day),
        lines: LINES.map((l) => ({
          name: l.name,
          unit: l.unit,
          values: s.doing.days.map((d) => d[l.key]),
          of: l.of && s.doing.days.map((d) => d[l.of!]),
        })),
      },
    },
  ];
}
/** On the way along the lava: which contraption it is, and what it does. `still`: there is nothing to pause. */
export function along(s: DeepState, r: DeepRide, still = false): Caption {
  const p = s.places.find((x) => x.id === r.stop);
  const m = s.machines[r.stop];
  return {
    title: p?.name ?? "The bed",
    count: `${r.here ? "" : "Next, "}${r.nth + 1} of ${r.many}`,
    text: !p
      ? "Here all of it ends, after doing a day's work for the city. The mountain sends it up again, and nobody has asked how."
      : [
          p.what,
          m &&
            `${m.runs ? "Its job:" : "It stands still. Undone:"} ${sentence(m.job)}`,
        ]
          .filter(Boolean)
          .join(" "),
    at: p?.id,
    paused: r.paused,
    first: r.nth === 0,
    last: r.nth === r.many - 1,
    still: still || r.done,
  };
}

export const content: Content<DeepState, Within> = {
  name,
  glance: (s) => {
    const n = guests(s).length;
    return {
      hour: s.hour,
      running: s.running,
      weather: (MOODS[s.mood] ?? MOODS.calm)[0],
      weatherNote: `Lava ${s.doing.now.lava}%, air ${s.doing.now.air}%`,
      alarm: s.mood !== "calm",
      people: `${peopleOf(s.doing.now.people)}${n ? `, ${n === 1 ? "1 visitor" : `${n} visitors`}` : ""}`,
      light: s.made?.light ?? null,
    };
  },
  tryWords: "a trade, such as baker",
  landmarks: (s) => s.places.map((p) => p.id),
  places: (s) => ({
    about: s.about,
    blocks: [
      {
        key: "way",
        title: "The way of the lava",
        rows: WAY.flatMap((id) => {
          const [p, m] = [s.places.find((x) => x.id === id), s.machines[id]];
          if (!p || !m) return [];
          return [
            { key: id, name: p.name, line: p.now, side: works(m), go: to(id) },
          ];
        }),
      },
      {
        key: "places",
        title: "The other places",
        rows: s.places
          .filter((p) => !s.machines[p.id])
          .map((p) => ({ key: p.id, name: p.name, line: p.now, go: to(p.id) })),
      },
      {
        key: "parts",
        title: "Buildings, by part of the city",
        rows: PARTS.map((x) => ({
          key: x.id,
          name: x.name,
          side: BUILDINGS.filter((b) => b.part === x.id).length,
          go: { to: "part", id: x.id },
        })),
        note: `Each building does its trade by itself, and the citizens buy there. You and the other visitors can use the ${s.places.length} places.`,
      },
    ],
  }),
  find: (s, words) => [
    ...s.places
      .filter((p) => has(words, p.name, p.what))
      .map((p) => ({
        key: p.id,
        name: p.name,
        side: "A place you can use",
        go: to(p.id),
      })),
    ...find(words).map((b) => building(s, b)),
  ],
  part: (s, id) => {
    const part = PARTS.find((x) => x.id === id);
    if (!part) return null;
    const list = BUILDINGS.filter((b) => b.part === id);
    return {
      name: part.name,
      note: `${list.length} buildings.`,
      rows: list.map((b) => building(s, b)),
    };
  },
  place,
  people: (s) => [
    {
      key: "citizens",
      title: "Citizens",
      text: "They live down here and aren't your agents. Each has a job, a history and a way of speaking of their own.",
      rows: s.people.map((x) => ({
        key: x.id,
        name: x.name,
        line: `${FOLK[x.folk]}, ${small(x.job)}`,
        side: name(s, x.at),
        go: { to: "person", id: x.id },
      })),
    },
    {
      key: "visitors",
      title: "Visitors",
      text: "They come down by ship or over a bridge. Whoever visits can use the places, carries what they were given, and pays their debts, or not.",
      rows: guests(s).map((x) => ({
        key: x.id,
        name: x.name,
        line: FOLK[x.folk],
        side: name(s, x.at),
        go: { to: "person", id: x.id },
      })),
      note: guests(s).length ? undefined : "Nobody is visiting now.",
    },
  ],
  person: (s, id) => {
    const p = s.people.find((x) => x.id === id);
    if (p) return citizen(s, p);
    const a = guests(s).find((x) => x.id === id);
    return a ? visitor(s, a) : null;
  },
  city,
  news: (s) => ({ city: events(s, s.news), you: events(s, s.record) }),
};

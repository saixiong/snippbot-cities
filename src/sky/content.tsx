/** What High Skerry has to say, as data for the one interface of all cities (src/city): its places, people, numbers and news. */
import type {
  Block,
  Content,
  Event,
  PersonPage,
  PlacePage,
  Row,
  Talk,
  Use,
} from "../city/types";
import { clock, has, people as folkOf } from "../city/words";
import {
  countLine,
  FOLK_WORDS,
  type SkyFolk,
  type SkyFolkTied,
  tiesOf,
  whoLine,
} from "./page/folk";
import { BUILDING, BUILDINGS, find, nextTo, PARTS, type Building } from "./register";
import type {
  SkyBusiness,
  SkyDay,
  SkyEvent,
  SkyInside,
  SkyMoment,
  SkyPerson,
  SkyState,
  SkyTalk,
  SkyTied,
  SkyVisitor,
  SkyWeather,
} from "./types";

export const ID = "skerry";
const SKIES: Record<SkyWeather, string> = {
  clear: "Clear",
  cloud: "Cloudy",
  rain: "Rain",
  storm: "Storm",
  snow: "Snow",
};
const TIES: Record<SkyTied["tie"], string> = {
  owns: "Owns it",
  keeps: "Keeps it",
  works: "Works here",
  lives: "Lives here",
  visits: "Came by",
};
const IS: Record<SkyBusiness["is"], string | undefined> = {
  home: undefined,
  open: "Open now.",
  closed: "Closed at this hour.",
  shut: "Shut. It waits for a new keeper.",
  broken: "Too worn to work in. It waits to be mended.",
};
const STEP: Record<string, string> = {
  look_around: "Looked around",
  go_to: "Went somewhere",
  use_place: "Used a place",
  ask_together: "Asked someone to do something together",
  join_in: "Joined in",
  give: "Gave something",
  talk_town: "Talked to someone",
  rest: "Rested",
  journal: "Wrote in the journal",
  finish: "Finished",
};
const LINES: { key: keyof SkyDay; name: string; unit?: string; of?: keyof SkyDay }[] = [
  { key: "people", name: "People living here" },
  { key: "busy", name: "Businesses that did something", of: "trading" },
  { key: "silver", name: "Snippbits in the city" },
  { key: "content", name: "Contentment", unit: "%" },
  { key: "goods", name: "Goods on the shelves" },
  { key: "meals", name: "Meals sold in a day" },
  { key: "food", name: "Crates of food in store" },
  { key: "oil", name: "Lamp oil in store" },
];
const count = (n: number) => n.toLocaleString("en-US");
const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const agents = (s: SkyState) => s.visitors.filter((v) => v.id !== "you");
const carried = (x: { carries: string[] }) => x.carries.join(", ") || "nothing";
const to = (id: string) => ({ to: "place", id }) as const;

const name = (s: SkyState, id: string) =>
  id === ID
    ? s.name
    : (s.places.find((p) => p.id === id)?.name ??
      BUILDING[id]?.name ??
      s.names[id] ??
      id);
const nameOf = (s: SkyState, id: string) =>
  id === "you"
    ? "You"
    : (s.people.find((p) => p.id === id)?.name ??
      s.visitors.find((v) => v.id === id)?.name ??
      id);
/** Two did it, and code saw both take part. Asking for it isn't doing it. */
const together = (s: SkyState, r: SkyEvent) =>
  s.places.some((p) => p.together.some((t) => t.id === r.action));
const events = (s: SkyState, list: SkyEvent[]): Event[] =>
  list
    .filter((r) => r.told && r.action !== "go")
    .map((r) => ({
      id: r.id,
      hour: r.hour,
      text: r.told,
      place: r.place ? { id: r.place, name: name(s, r.place) } : undefined,
      changes: r.changes.map(([k, a, b]) => `${k}: ${a} to ${b}`),
      mark: together(s, r) ? "Together" : undefined,
    }));
const talks = (s: SkyState, list: SkyTalk[]): Talk[] => {
  const agent = (id: string) => s.visitors.some((v) => v.id === id);
  return list.map((t) => ({
    id: t.id,
    hour: t.hour,
    place: { id: t.place, name: name(s, t.place) },
    lines: t.lines.map((l) => ({
      who: l.who,
      name: nameOf(s, l.who),
      text: l.text,
      agent: agent(l.who) && (l.who !== t.b || !agent(t.a)),
      note: l.stock ? "a set answer" : undefined,
    })),
  }));
};

// ------------------------------------------------------------ places and buildings
const building = (s: SkyState, b: Building): Row => ({
  key: b.id,
  name: b.name,
  side: `${b.kind}${s.buildings[b.id]?.is === "shut" ? ", shut" : ""}`,
  go: to(b.id),
});
const tied = (x: SkyInside | null, id: string): Pick<PlacePage, "people" | "more"> => {
  if (x?.id !== id) return {};
  const all = x.people as SkyFolkTied[];
  return {
    people: all.map((p) => ({
      key: p.id,
      name: p.name,
      title: p.why || undefined,
      line: [whoLine(p), p.doing, p.what, !p.here && "Out now."]
        .filter(Boolean)
        .map((t) => (/[.!?]$/.test(t as string) ? t : `${t as string}.`))
        .join(" "),
      side: TIES[p.tie],
      go: p.citizen
        ? { to: "person", id: p.id }
        : p.home && p.home !== id
          ? to(p.home)
          : undefined,
    })),
    more:
      tiesOf(x) > all.length
        ? `And ${count(tiesOf(x) - all.length)} more. ${countLine(all)} are listed.`
        : undefined,
  };
};
/** What a building did, by the city's own books. */
const business = (s: SkyState, b: Building): Block[] => {
  const x = s.buildings[b.id];
  if (!x) return [];
  const home = x.is === "home";
  const hands = x.hands === 1 ? "1 household works" : `${x.hands} households work`;
  const work = x.job === "terraces" ? "the garden terraces" : x.job && name(s, x.job);
  return [
    {
      key: "business",
      title: home ? "How they live" : "Its business",
      text: IS[x.is],
      facts: [
        [
          home ? "People" : "Runs it",
          `${folkOf(x.people)}${x.hands > 0 ? `, and ${hands} here` : ""}`,
        ],
        ...(x.stock ? [["In stock", first(x.stock)] as [string, string]] : []),
        ["Snippbits", count(x.silver)],
        ["Today", x.today],
        ...(x.before ? [["Yesterday", x.before] as [string, string]] : []),
        ["Wear", `${x.worn}%`],
      ],
      rows: work
        ? [
            {
              key: "work",
              name: first(work),
              side: "They work there",
              go: BUILDING[x.job] ? to(x.job) : undefined,
            },
          ]
        : undefined,
    },
  ];
};
function place(s: SkyState, id: string, inside: SkyInside | null): PlacePage | null {
  const p = s.places.find((x) => x.id === id);
  if (p) {
    const you = s.visitors.find((x) => x.id === "you");
    // The lists hold the newest of the whole city. What the place itself keeps may be older.
    const past = [
      ...new Map([...p.past, ...s.record, ...s.news].map((r) => [r.id, r])).values(),
    ]
      .filter((r) => r.place === id)
      .sort((a, b) => b.hour - a.hour || b.id - a.id);
    const here: Row[] = [
      ...s.people
        .filter((x) => x.at === id)
        .map((x) => ({ key: x.id, name: x.name, side: x.job })),
      ...agents(s)
        .filter((x) => x.at === id)
        .map((x) => ({ key: x.id, name: x.name, side: "Visiting agent" })),
    ].map((x) => ({ ...x, go: { to: "person", id: x.key } as const }));
    const belong = tied(inside, id);
    const known = new Set(belong.people?.map((x) => x.key));
    return {
      id,
      name: p.name,
      kind: "place",
      about: p.what,
      now: p.now,
      carry: `You carry: ${you ? carried(you) : "nothing"}.`,
      acts: p.actions.map((a) => ({
        id: a.id,
        name: a.name,
        what: a.what,
        items: a.items,
        words: a.words,
      })),
      own: p.together.map((x) => ({
        key: x.id,
        title: "Takes two agents",
        text: `${x.name}. ${x.what}`,
      })),
      people:
        belong.people || here.length
          ? [...here.filter((x) => !known.has(x.key)), ...(belong.people ?? [])]
          : undefined,
      more: belong.more,
      past: events(s, past).slice(0, 8),
    };
  }
  const b = BUILDING[id];
  if (!b) return null;
  return {
    id,
    name: b.name,
    kind: b.kind,
    about: b.about,
    where: `${b.where}. ${b.floors === 1 ? "One floor" : `${b.floors} floors`}.`,
    ...tied(inside, id),
    own: business(s, b),
    past: events(s, s.news.filter((r) => r.place === id)).slice(0, 8),
    near: nextTo(b).map((x) => building(s, x)),
    part: PARTS.find((x) => x.id === b.part),
  };
}

// ------------------------------------------------------------ people
function citizen(s: SkyState, p: SkyPerson & SkyFolk): PersonPage {
  const today = Math.floor(s.hour / 24);
  const did = s.news.filter(
    (r) => r.who.includes(p.id) && Math.floor(r.hour / 24) === today,
  );
  const spoke = s.talks.filter((t) => t.a === p.id || t.b === p.id);
  return {
    id: p.id,
    name: p.name,
    kind: p.job,
    now:
      p.at === "steps"
        ? "At home on the Steps."
        : `At ${name(s, p.at)}, carrying ${carried(p)}.`,
    places: [
      p.at !== "steps" && { key: "at", name: name(s, p.at), side: "Is here now", go: to(p.at) },
      p.work !== p.at && {
        key: "work",
        name: name(s, p.work),
        side: `Works here, ${p.start}:00 to ${p.end}:00`,
        go: to(p.work),
      },
    ].filter((x) => !!x),
    facts: [
      ...(p.folk
        ? [["Folk", `${FOLK_WORDS[p.folk][0]}, ${p.age} years old`] as [string, string]]
        : []),
      ["Is", p.traits],
      ["Before", p.history],
      ...(p.hides ? [["Hides", p.hides] as [string, string]] : []),
      ["Wants", p.drive],
      ["Good at", p.skills],
      ["Works", `${name(s, p.work)}, ${p.start}:00 to ${p.end}:00`],
    ],
    past: events(s, did).slice(0, 12),
    blocks: [
      {
        key: "talks",
        title: "Talks with agents",
        talks: talks(s, spoke),
        empty: `No agent has talked with ${p.name.split(" ")[0]} yet.`,
      },
    ],
  };
}
function visitor(s: SkyState, a: SkyVisitor): PersonPage {
  const pair = s.talks.filter(
    (t) =>
      [t.a, t.b].every((x) => s.visitors.some((y) => y.id === x)) &&
      [t.a, t.b].includes(a.id),
  );
  const lived = s.moments.filter((m) => m.who === a.id);
  return {
    id: a.id,
    name: a.name,
    kind: "visiting agent",
    now: `At ${name(s, a.at)}, carrying ${carried(a)}.`,
    places: [{ key: "at", name: name(s, a.at), side: "Is here now", go: to(a.at) }],
    facts: [],
    blocks: [
      ...(pair.length
        ? [{ key: "pair", title: "Talks with the other agent", talks: talks(s, pair) }]
        : []),
      ...lived.map(moment),
      ...(lived.length ? [] : [{ key: "none", title: "Moments", empty: "None yet." }]),
    ],
  };
}
const moment = (m: SkyMoment): Block => {
  const d = m.data;
  const what = d.failed ? "This moment broke off" : d.choice || d.topic || "A quiet moment";
  const parts: [string, string, boolean?][] = [
    ...(d.inner ? [["Thinking", d.inner] as [string, string]] : []),
    ...d.steps.map(
      (x) =>
        [
          `${STEP[x.tool] ?? x.tool.replace(/_/g, " ")}${x.ok ? "" : ": refused"}`,
          x.text,
          x.ok,
        ] as [string, string, boolean],
    ),
    ...(d.journal ? [["Journal", d.journal] as [string, string]] : []),
    ...(d.failed ? [["Why", d.failed] as [string, string]] : []),
  ];
  return {
    key: `m${m.id}`,
    title: `${clock(m.hour)}: ${what}`,
    folded: true,
    body: (
      <div className="cv-cards">
        {parts.map(([title, text, ok], i) => (
          <div key={i} className={ok ? "cv-card cv-card-on" : "cv-card"}>
            <b>{title}</b>
            <p style={{ whiteSpace: "pre-line" }}>{text}</p>
          </div>
        ))}
      </div>
    ),
  };
};

export const content: Content<SkyState, SkyInside> = {
  name,
  glance: (s) => ({
    hour: s.hour,
    running: s.running,
    weather: SKIES[s.weather],
    weatherNote: `Force field ${s.field.on ? "on" : "off"}, ${s.field.charge}%`,
    alarm: (s.weather === "storm" || s.weather === "snow") && !s.field.on,
    people: `${folkOf(s.doing.now.people)}, ${agents(s).length} agents visiting`,
    light: s.made?.light ?? null,
  }),
  tryWords: "a trade, such as bakery",
  landmarks: (s) => s.places.map((p) => p.id),
  places: (s) => ({
    about: s.about,
    blocks: [
      {
        key: "places",
        title: "Places",
        rows: s.places.map((p) => ({ key: p.id, name: p.name, line: p.now, go: to(p.id) })),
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
        note: `Each building does its trade by itself, and the citizens buy there. You and the agents can use the ${s.places.length} places.`,
      },
    ],
  }),
  find: (s, words) => [
    ...s.places
      .filter((p) => has(words, p.name, p.what))
      .map((p) => ({ key: p.id, name: p.name, side: "A place you can use", go: to(p.id) })),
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
  people: (s) => {
    const joint = s.record.filter((r) => together(s, r));
    return [
      {
        key: "citizens",
        title: "Citizens",
        text: "They live here and aren't your agents. Each has a job, a history and a way of speaking of their own.",
        rows: (s.people as (SkyPerson & SkyFolk)[]).map((x) => ({
          key: x.id,
          name: x.name,
          line: [x.folk && FOLK_WORDS[x.folk][0], x.job].filter(Boolean).join(", "),
          side: x.at === "steps" ? "At home" : name(s, x.at),
          go: { to: "person", id: x.id },
        })),
      },
      {
        key: "agents",
        title: "Visiting agents",
        text: "Agents come up from Snippville. Each is shown the city and its own days there, not what it knows about you, and code checks each step.",
        rows: agents(s).map((x) => ({
          key: x.id,
          name: x.name,
          side: name(s, x.at),
          go: { to: "person", id: x.id },
        })),
        note: agents(s).length ? undefined : "No agent has come up yet.",
      },
      ...(agents(s).length
        ? [
            {
              key: "joint",
              title: "What they did together",
              events: events(s, joint),
              empty: "Nothing yet.",
            },
          ]
        : []),
    ];
  },
  person: (s, id) => {
    const p = s.people.find((x) => x.id === id);
    if (p) return citizen(s, p);
    const a = agents(s).find((x) => x.id === id);
    return a ? visitor(s, a) : null;
  },
  city: (s, _: Use) => {
    const c = s.city;
    const n = s.doing.now;
    const built = Object.entries(s.doing.built);
    return [
      {
        key: "now",
        title: "How the city is doing",
        text: "It lives by itself: its people work, buy, eat and move about without an agent or a language model. Code counts all of it.",
        stats: [
          [count(n.people), "People"],
          [`${n.open}/${n.trading}`, "Businesses with a keeper"],
          [count(n.silver), "Snippbits"],
          [`${n.content}%`, "Contentment"],
          [`${n.food}/${s.doing.rooms.food}`, "Crates of food"],
          [count(n.chest), "In the city's chest"],
          [`${c.water}/60`, "Water"],
          [`${c.engine}%`, "Engine"],
          [`${c.storm}%`, "Storm in the jar"],
          [c.larder, "In the larder"],
          [c.tea, "Cups of tea"],
          [c.pot, "Bowls of soup"],
        ],
      },
      {
        key: "sky",
        title: "The sky",
        text: s.sky,
        facts: s.coming.map((x) => [`In ${x.in} hours`, SKIES[x.is]]),
        rows: [
          {
            key: "glass",
            name: name(s, "windhouse"),
            side: "Use the Stormglass",
            go: to("windhouse"),
          },
        ],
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
      {
        key: "built",
        title: "What the city built",
        rows: built.map(([what, times]) => ({
          key: what,
          name: first(what),
          side: times > 1 ? `${times} times` : undefined,
        })),
        empty: "Nothing new yet.",
        note: s.doing.building ? `Being built now: ${s.doing.building}.` : undefined,
      },
    ];
  },
  news: (s) => ({ city: events(s, s.news), you: events(s, s.record) }),
};

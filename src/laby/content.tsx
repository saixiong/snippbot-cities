/**
 * What Labyrinth has to say, as data for the one interface of all cities (src/city): its places and homes, its people, the
 * way its light goes, its stores and its news. It is made for a client, since a part of the light's way can be closed from here.
 */
import type { Block, Content, Event, PersonPage, PlacePage, Row, Talk, Use } from "../city/types";
import { has, people as folkOf, time } from "../city/words";
import { Button, SelectField } from "../react/ui";
import { listed as listOf, livingIn } from "./page/listed";
import { LINKS, MOODS, type LabyClient, type LabyEvent, type LabyInside, type LabyOrder, type LabyPerson, type LabyPlace, type LabyState } from "./page/types";
import { BUILDING, BUILDINGS, find, floorName, nextTo, PARTS, PEOPLES, SORTS, useOf, type Building, type Kindred } from "./register";

export const ID = "labyrinth";
/** So much of the news is listed: the city writes a few hundred lines in two weeks. */
const NEWS = 100;
const SKIES: Record<string, string> = {
  clear: "Clear",
  rain: "Great rain",
  mist: "Mist",
  bloom: "Bloom",
  spores: "Spore night",
  moult: "Moult",
  hush: "The Hush",
};
/** The places in groups; the first is open. */
const GROUPS: { title: string; sorts: LabyPlace["sort"][] }[] = [
  { title: "The way of the light", sorts: ["loop", "station"] },
  { title: "The great caps", sorts: ["cap"] },
  { title: "Places that make people stop", sorts: ["place"] },
  { title: "Along the boughs", sorts: ["venue"] },
];
/** The same way as the parts of it that can be closed. */
const WAYS: { part: (typeof LINKS)[number]["part"]; title: string }[] = [
  { part: "loop", title: "Open or close: the round of the light" },
  { part: "station", title: "Open or close: the stations" },
  { part: "bough", title: "Open or close: the boughs" },
  { part: "return", title: "Open or close: what goes back to the roots" },
];
const STORES: Record<string, [name: string, room: number]> = {
  harvest: ["Harvest", 6000],
  food: ["Food", 6000],
  goods: ["Goods", 6000],
  scraps: ["Scraps", 4000],
  beds: ["In the mushroom beds", 4000],
  soil: ["Soil", 1500],
  wood: ["Fallen wood", 3000],
};
/** What the changes of an event are called. */
const CHANGED: Record<string, string> = {
  ...{ cord: "Knots in the cord", knots: "Knots in the city", beds: "Mushroom beds", mouths: "Root mouths" },
};
const AGES: Record<string, string> = { grown: "Grown-up", elder: "Elder", child: "Child", kin: "Kin" };

const count = (n: number) => Math.round(n).toLocaleString("en-US");
const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ended = (s: string) => (/[.!?”"]$/.test(s) ? s : `${s}.`);
const to = (id: string) => ({ to: "place", id }) as const;
const knots = (n: number) => (n === 1 ? "1 knot" : `${count(n)} knots`);
const guests = (s: LabyState) => s.visitors.filter((v) => v.id !== "you");
const known = (s: LabyState, id: string) => !!BUILDING[id] || s.places.some((p) => p.id === id);
const pages = (s: LabyState) => new Map(s.places.map((p) => [p.id, p]));

const name = (s: LabyState, id: string) =>
  id === ID ? s.name : (s.places.find((p) => p.id === id)?.name ?? BUILDING[id]?.name ?? id);
const nameOf = (s: LabyState, id: string) =>
  id === "you"
    ? "You"
    : (s.people.find((p) => p.id === id)?.name ?? s.visitors.find((v) => v.id === id)?.name ?? "Someone");

const event = (s: LabyState, e: LabyEvent): Event => {
  const who = e.who.filter((x) => x !== "you" && nameOf(s, x) !== "Someone");
  return {
    id: e.id,
    hour: e.hour,
    text: e.told.replace("{who}", e.who[0] ? nameOf(s, e.who[0]) : "Someone"),
    place: known(s, e.place) ? { id: e.place, name: name(s, e.place) } : undefined,
    who: who.length ? who.map((id) => ({ id, name: nameOf(s, id) })) : undefined,
    changes: e.changes
      .filter(([, a, b]) => typeof a === "number" && typeof b === "number")
      .map(([k, a, b]) => `${CHANGED[k] ?? first(k.replace(/[-_]/g, " "))}: ${count(a as number)} to ${count(b as number)}`),
  };
};
/** The newest first, each once. */
const events = (s: LabyState, ...lists: LabyEvent[][]) =>
  [...new Map(lists.flat().map((e) => [e.id, e])).values()].sort((a, b) => b.hour - a.hour || b.id - a.id).map((e) => event(s, e));
const talks = (s: LabyState, list: LabyState["talks"]): Talk[] =>
  list.map((t) => ({
    id: t.id,
    hour: t.hour,
    place: { id: t.place, name: name(s, t.place) },
    lines: t.lines.map((l) => ({
      who: l.who,
      name: nameOf(s, l.who),
      text: l.text,
      agent: s.visitors.some((v) => v.id === l.who),
    })),
  }));

// ------------------------------------------------------------ places and homes
const row = (b: Building): Row => ({ key: b.id, name: b.name, side: b.kind, go: to(b.id) });
const listed = (p: LabyPlace): Row => ({ key: p.id, name: p.name, line: p.now, go: to(p.id) });
/** Who is in a home, those one sees there on their floors, and who of the house is out. */
function household(x: LabyInside): Row[] {
  const drawn = x.drawn?.() ?? null;
  return listOf(drawn, livingIn(x) ?? []).map((p) => {
    const what = p.citizen ? `${first(p.craft ?? "")}, lives here` : /^an? /.test(p.is) ? first(p.is) : AGES[p.age];
    return {
      key: p.id,
      name: p.name,
      line: `${what}. ${ended(first(p.does))}`,
      side: p.out ? "Out now" : drawn ? floorName(p.floor) : "In",
      title: p.line,
      go: p.citizen ? ({ to: "person", id: p.id } as const) : undefined,
    };
  });
}
/** Who is at a place, by name; the rest is counted. */
function there(s: LabyState, id: string): Row[] {
  return [
    ...s.people
      .filter((p) => p.at === id)
      .map((p) => ({ key: p.id, name: p.name, line: ended(first(p.doing)), side: first(p.craft), go: { to: "person", id: p.id } as const })),
    ...guests(s)
      .filter((v) => v.at === id)
      .map((v) => ({ key: v.id, name: v.name, side: "Visiting agent", go: { to: "person", id: v.id } as const })),
  ];
}
const homeOf = (x: LabyInside): Block | null =>
  x.home
    ? {
        key: "home",
        title: "How they live",
        facts: [
          ["In the books", `${folkOf(x.home.people)}, ${x.home.craft}s`],
          ["Work", x.home.shift === "night" ? "At night" : "By day"],
          ["Their cord", `Owes ${knots(x.home.owes)}, is owed ${count(x.home.owed)}`],
          ["Fed", x.home.hungry > 0 ? "Not everybody ate today" : "Everybody ate"],
          ["Contentment", `${x.home.content}%`],
        ],
        note: "Kin live here too, and aren't in the books.",
      }
    : null;
function place(s: LabyState, id: string, inside: LabyInside | null): PlacePage | null {
  const p = s.places.find((x) => x.id === id);
  const b = BUILDING[id];
  if (!p && !b) return null;
  const x = inside?.id === id ? inside : null;
  const you = s.visitors.find((v) => v.id === "you");
  const floors = b?.floors ?? [];
  const part = b && PARTS.find((q) => q.id === b.part)!;
  const up = floors.length === 1 ? "One floor" : `${floors.length} floors`;
  const home = x && homeOf(x);
  const crowd = x?.crowd || s.crowds[id] || 0;
  // A place may keep more of its own past than the news of the whole city still has.
  const past = events(s, p?.past ?? [], s.record.filter((e) => e.place === id), s.news.filter((e) => e.place === id));
  return {
    id,
    name: p?.name ?? b!.name,
    kind: p ? SORTS[p.sort] : b!.kind,
    about: p?.what ?? b!.about,
    where: b && [b.form ? `${b.form} in ${part!.name}` : `In ${part!.name}`, floors.length ? `${up}: ${floors.map(useOf).join(", ")}` : ""].filter(Boolean).join(". ") + ".",
    now: p ? (p.now === p.what ? undefined : p.now) : x?.home?.kindling ? "The Kindling is on, and they hum with the city." : x?.home?.working ? "They are at work at this hour." : undefined,
    acts: p?.actions.map((a) => ({ id: a.id, name: a.name, what: a.what || a.name, words: a.words })),
    carry: p?.actions.length ? `You carry: ${you?.carries.join(", ") || "nothing"}. Your cord has ${knots(you?.owes ?? 0)} in it: that is how many favors you owe.` : undefined,
    own: home ? [home] : undefined,
    people: b?.kindred ? (x ? household(x) : undefined) : there(s, id),
    // (the drawing shows people in every open place, at any hour)
    more: crowd ? `About ${count(crowd)} others are at work here.` : b?.kindred || !floors.length ? undefined : "Those you see here come and go. You know none of them by name.",
    past: past.slice(0, 8),
    near: b && nextTo(b).map(row),
    part,
  };
}

// ------------------------------------------------------------ people
const stands = (p: LabyPerson) => (p.at === p.home ? "At home." : null);
function citizen(s: LabyState, p: LabyPerson): PersonPage {
  const today = Math.floor(s.hour / 24);
  const at = (key: string, id: string, side: string): Row[] => (known(s, id) ? [{ key, name: name(s, id), side, go: to(id) }] : []);
  return {
    id: p.id,
    name: p.name,
    kind: `${PEOPLES[p.kindred as Kindred] ?? first(p.kindred)} ${p.craft}`,
    now: stands(p) ?? `At ${name(s, p.at)}, ${ended(p.doing)}`,
    places: [
      ...at("at", p.at, p.home === p.at ? "Lives here, is in" : p.work === p.at ? "Works here, is in" : "Is here now"),
      ...(p.work === p.at ? [] : at("work", p.work, "Works here")),
      ...(p.home === p.at ? [] : at("home", p.home, "Lives here")),
    ],
    facts: [
      ...(p.look ? [["Looks", p.look] as [string, string]] : []),
      ["Works", `${name(s, p.work)}, ${p.shift === "night" ? "at night" : "by day"}`],
      ["Cord", `Owes ${knots(p.cord.owes)}, is owed ${count(p.cord.owed)}`],
      ...(p.cord.oldest ? [["Oldest knot", `Tied with ${p.cord.oldest}`] as [string, string]] : []),
      ...(p.grudge ? [["Grudge", ended(first(p.grudge))] as [string, string]] : []),
    ],
    blocks: [
      ...(p.friends.length
        ? [
            {
              key: "friends",
              title: "Friends",
              rows: p.friends.map((id): Row => {
                const f = s.people.find((x) => x.id === id);
                return { key: id, name: nameOf(s, id), side: f && first(f.craft), go: f && { to: "person", id } };
              }),
            },
          ]
        : []),
      {
        key: "talks",
        title: "Talks",
        talks: talks(s, s.talks.filter((t) => t.a === p.id || t.b === p.id)),
        empty: `Nobody has heard ${p.name.split(" ")[0]} talk yet.`,
      },
    ],
    past: events(s, s.news.filter((e) => e.who.includes(p.id) && Math.floor(e.hour / 24) === today)).slice(0, 12),
  };
}
function guest(s: LabyState, v: LabyState["visitors"][number]): PersonPage {
  return {
    id: v.id,
    name: v.name,
    kind: "visiting agent",
    now: `At ${name(s, v.at)}, carrying ${v.carries.join(", ") || "nothing"}.`,
    places: known(s, v.at) ? [{ key: "at", name: name(s, v.at), side: "Is here now", go: to(v.at) }] : [],
    facts: [["Cord", `Owes ${knots(v.owes)}`]],
    past: events(s, s.record.filter((e) => e.who.includes(v.id))).slice(0, 12),
  };
}

// ------------------------------------------------------------ the city
/** One part of the light's way: how it is lit, and the button that closes or opens it. */
const link = (s: LabyState, l: (typeof LINKS)[number], use: Use, ask: (o: LabyOrder) => void): Row => {
  const closed = s.glim.closed.includes(l.id);
  const power = s.glim.power[l.id];
  const colour = s.glim.colour[l.id];
  return {
    key: l.id,
    name: l.name,
    line: closed
      ? "Closed"
      : power === undefined
        ? "Open"
        : power
          ? `Lit ${power}%${colour && colour !== "dark" ? `, ${colour}` : ""}`
          : "Dark: no light comes here",
    side: (
      <Button look="small" busy={use.busy} label={`${closed ? "Open" : "Close"} ${l.name}`} onClick={() => ask({ do: closed ? "open" : "close", what: l.id })}>
        {closed ? "Open" : "Close"}
      </Button>
    ),
  };
};
function city(s: LabyState, use: Use, client: LabyClient): Block[] {
  const { glim: g, trade: t } = s;
  const last = s.kindling.last[s.kindling.last.length - 1];
  const day = t.yesterday as Record<string, number | undefined>;
  const lived: [string, number | undefined][] = [
    ["Meals eaten", day.eaten],
    ["Went hungry", day.hungry],
    ["Knots tied", day.tied],
    ["Knots untied", day.untied],
    ["Food made", day.made_food],
    ["Goods made", day.made_goods],
    ["Goods sent out", day.exported],
    ["Visits to the baths", day.baths],
  ];
  const ask = (o: LabyOrder) => void use.send(() => client.change(o));
  const mood = s.made.mood;
  return [
    {
      key: "now",
      title: "How the city is doing",
      text: "There is no money here. A favor ties a knot in two cords, and helping back unties it.",
      stats: [
        [count(t.people), "People"],
        [count(t.homes), "Homes"],
        [count(t.knots), "Knots between cords"],
        ...(day.content === undefined ? [] : [[`${count(day.content)}%`, "Contentment"] as [string, string]]),
        [`${count(g.lift)}%`, "Lifts that go"],
        [`${count(t.ways)}%`, "Paths kept open"],
        [`${count(t.travel)}%`, "Speed on the way"],
        [`${count(t.asking)} of 100`, "Times the tree says yes"],
      ],
    },
    {
      key: "light",
      title: "The way of the light",
      text: "By day the Tree drinks and turns water into glim, its light. At dusk it pours the glim down two arms, and what is left feeds the roots.",
      stats: [
        [g.loop ? "Whole" : "Broken", "The round of the light"],
        [count(g.pour), "Last pour"],
        [`${count(g.met)}%`, "Of what was needed"],
        [count(g.cups), "In the Thousand Cups"],
        [count(g.held), "Held in the stations"],
        [count(g.water), "Dark water below"],
        [`${count(g.roots)}%`, "Roots"],
        [`${count(g.mouths)}%`, "Root mouths clear"],
        [count(g.heart), "In the Still Heart"],
      ],
      note: g.closed.length ? `Closed now: ${g.closed.map((id) => LINKS.find((l) => l.id === id)?.name ?? id).join(", ")}. What hangs on it is dark.` : "Any part of the way can be closed below, and one sees what goes dark. Undo is under Chat.",
      body: g.closed.length > 0 && (
        <Button busy={use.busy} onClick={() => ask({ do: "open", what: "all" })}>
          Open everything
        </Button>
      ),
    },
    ...WAYS.map(
      (w): Block => ({
        key: `way-${w.part}`,
        title: w.title,
        folded: true,
        rows: LINKS.filter((l) => l.part === w.part).map((l) => link(s, l, use, ask)),
      }),
    ),
    {
      key: "sky",
      title: "The weather",
      text: s.words,
      facts: s.coming.map((c) => [`In ${c.in} hours`, [c.sky, ...c.moods].map((x) => SKIES[x] ?? first(x)).join(", ")]),
      body: (
        <SelectField
          label="Ask the forest for another, for 12 hours"
          value={mood?.is ?? "own"}
          onChange={(is) => !use.busy && ask({ do: "mood", mood: is, hours: "12" })}
          options={MOODS.map((m) => ({ id: m.id, name: m.id === "own" ? "As it comes" : (SKIES[m.id] ?? m.name) }))}
        />
      ),
    },
    {
      key: "kindling",
      title: "The Kindling",
      text: `Every dusk at ${time(s.kindling.from)} the light comes down the Tree. To see it, choose it under Rides.`,
      facts: last && [
        ["Last time", `Day ${last.day + 1}`],
        ["Poured", count(last.pour)],
        ["Reached", `${last.reached.length} of 15 stations and boughs`],
        ...(last.hush ? [["And", "Nobody hummed: it was the Hush"] as [string, string]] : []),
      ],
    },
    {
      key: "stores",
      title: "In store",
      facts: [
        ...Object.entries(t.stores).map(([k, n]): [string, string] => [STORES[k]?.[0] ?? first(k), STORES[k] ? `${count(n)} of ${count(STORES[k][1])}` : count(n)]),
        ...Object.entries(t.imports).map(([k, n]): [string, string] => [`${first(k)}, from outside`, count(n)]),
      ],
    },
    {
      key: "yesterday",
      title: "Yesterday",
      facts: lived.filter(([, n]) => n !== undefined).map(([k, n]) => [k, count(n!)]),
      empty: "The city hasn't lived a whole day yet.",
    },
  ];
}

export const contentFor = (client: LabyClient): Content<LabyState, LabyInside> => ({
  name,
  glance: (s) => ({
    hour: s.hour,
    running: s.running,
    weather: SKIES[s.mood] ?? first(s.mood),
    weatherNote: s.glim.loop ? `Light of the Tree: ${count(s.glim.met)}%` : "The light's way is broken",
    alarm: !s.glim.loop || s.glim.hush,
    people: `${folkOf(s.trade.people)}, ${count(s.trade.homes)} homes`,
    light: s.light,
  }),
  tryWords: "what a home is, such as nest, or a part of the city, such as Barter",
  landmarks: (s) => [...new Set([...s.places.map((p) => p.id), ...BUILDINGS.filter((b) => !b.kindred).map((b) => b.id)])],
  places: (s) => ({
    about: s.about,
    blocks: [
      ...GROUPS.map(
        (g, i): Block => ({
          key: g.title,
          title: g.title,
          folded: i > 0,
          rows: s.places.filter((p) => g.sorts.includes(p.sort)).map(listed),
        }),
      ).filter((g) => g.rows!.length),
      {
        key: "parts",
        title: "Homes and places, by part of the city",
        rows: PARTS.map((p) => ({
          key: p.id,
          name: p.name,
          side: BUILDINGS.filter((b) => b.part === p.id).length,
          go: { to: "part", id: p.id },
        })),
        note: `You can go into every home. In the ${s.places.filter((p) => p.actions.length).length} places above there is something to do.`,
      },
    ],
  }),
  find(s, words) {
    const mine = pages(s);
    const places = s.places.filter((p) => has(words, p.name, p.what)).map((p): Row => ({ key: p.id, name: p.name, side: SORTS[p.sort], go: to(p.id) }));
    const shown = new Set(places.map((p) => p.key));
    const all = find(words).filter((b) => !shown.has(b.id));
    return [...places, ...all.map((b) => (mine.has(b.id) ? { ...row(b), side: SORTS[mine.get(b.id)!.sort] } : row(b)))];
  },
  part(s, id) {
    const part = PARTS.find((p) => p.id === id);
    if (!part) return null;
    const all = BUILDINGS.filter((b) => b.part === id);
    const homes = all.filter((b) => b.kindred).length;
    return {
      name: part.name,
      note: `${homes} homes and ${all.length - homes} places. It smells of ${part.smells}.`,
      rows: all.map((b) => ({ ...row(b), line: b.kindred ? undefined : (s.places.find((p) => p.id === b.id)?.what ?? b.about) })),
    };
  },
  place,
  people: (s) => [
    {
      key: "citizens",
      title: "Citizens",
      text: "They live here and aren't your agents. The Bole grow houses in the trunks, the Cap cook, brew and heal, the Reed live on the water, and the Skein weave and carry messages.",
      rows: s.people.map((p) => ({
        key: p.id,
        name: p.name,
        line: `${PEOPLES[p.kindred as Kindred] ?? first(p.kindred)} ${p.craft}.${stands(p) ? "" : ` ${ended(first(p.doing))}`}`,
        side: p.at === p.home ? "At home" : name(s, p.at),
        go: { to: "person", id: p.id },
      })),
    },
    ...(guests(s).length
      ? [
          {
            key: "agents",
            title: "Visiting agents",
            rows: guests(s).map((v): Row => ({ key: v.id, name: v.name, side: name(s, v.at), go: { to: "person", id: v.id } })),
          },
        ]
      : []),
    { key: "talks", title: "Heard in the city", talks: talks(s, s.talks), empty: "Nobody has been heard talking yet." },
  ],
  person(s, id) {
    const p = s.people.find((x) => x.id === id);
    if (p) return citizen(s, p);
    const v = guests(s).find((x) => x.id === id);
    return v ? guest(s, v) : null;
  },
  city: (s, use) => city(s, use, client),
  news: (s) => ({ city: events(s, s.news).slice(0, NEWS), you: events(s, s.record) }),
});

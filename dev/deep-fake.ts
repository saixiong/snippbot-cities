/** A made-up underground city for the page's tests and for looking at it without a server. No rules, only answers. */
import { dice } from "../src/deep/base";
import { PLACE_FLOORS } from "../src/deep/floors";
import { hotRuns, RUNS } from "../src/deep/lava";
import { BUILDING, BUILDINGS } from "../src/deep/register";
import { SPOTS } from "../src/deep/stone";
import type {
  DeepAnswer,
  DeepClient,
  DeepDay,
  DeepInside,
  DeepMachine,
  DeepMood,
  DeepPerson,
  DeepSaid,
  DeepState,
  People,
} from "../src/deep/types";

const JOBS: Record<string, [string, string]> = {
  dippers: ["The Two Dippers", "Catch lava for everybody else"],
  highpot: ["The High Pot", "Share the lava out evenly"],
  hammers: ["The Six Hammers", "Beat plates and nails for every roof"],
  crusher: ["The Jaw", "Make small stones out of big ones"],
  smelter: ["The Old Smelter", "Make iron out of ore, and most of the noise"],
  cutter: ["The Gear Cutter", "Cut gears for anything that turns"],
  lungs: ["The Lungs", "Keep the air fit to breathe"],
  hoist: ["The Long Hoist", "Bring ore up and tired trolls down"],
  glass: ["The Glass House", "Blow bottles, windows and one good eye"],
  clock: ["The Clock", "Tell the hour, and what the mountain does next"],
  engine: ["The Everturning Engine", "Turn the shafts over all the streets"],
  sluice: ["The Last Sluice", "Let out what is left"],
  boiler: ["The Boiler", "Make steam, hot baths and soup"],
  spit: ["The Great Spit", "Roast dinner for four hundred"],
  lifts: ["The Everlift", "Take people up and down"],
  foundry: ["The Bell Foundry", "Cast bells, and pots that sound like bells"],
};
const named = (id: string) =>
  JOBS[id]?.[0] ?? `The ${id[0].toUpperCase()}${id.slice(1)}`;
const FOLK: People[] = ["goblin", "gnome", "troll", "orc", "human", "dwarf"];
const PEOPLE = [
  ...["Mossel Quickfinger", "Orla Brasswhistle", "Bodo Undershelf"],
  ...["Sergeant Hruk", "Pim Coppernose", "Grelda Snagtooth"],
  ...["Old Dunt", "Vasha Two-Hammers"],
];

export function fakeDeep({
  mood = "calm",
  hour = 34,
  chat = false,
  still = [],
  tour = false,
}: {
  mood?: DeepMood;
  hour?: number;
  chat?: boolean;
  still?: string[];
  tour?: boolean;
} = {}): DeepClient {
  let now = hour;
  let running = false;
  const shut = new Set(still);
  let rooms: Record<string, number> = {};
  let log: { n: number; hour: number; where: string; text: string }[] = [];
  let news: DeepState["news"] = [];
  let carries: string[] = [];
  let said: DeepSaid[] = [];
  const machine = (id: string): DeepMachine => {
    const all = shut.has("dippers")
      ? new Set([...shut, "dipper-left", "dipper-right"])
      : shut;
    const hot = hotRuns(all);
    const heat = RUNS.some(
      (r) => r.to === id && r.from !== id && hot.has(r.id),
    );
    const runs = !shut.has(id) && (heat || id === "dippers");
    return {
      job: JOBS[id][1],
      shut: shut.has(id),
      worn: Math.round(dice(id.length * 3.3) * 60),
      heat: heat || id === "dippers" ? 100 : 0,
      runs,
      why: runs
        ? ""
        : shut.has(id)
          ? "somebody pulled the big lever"
          : "no lava gets to it",
    };
  };
  const people: DeepPerson[] = PEOPLE.map((name, i) => ({
    ...{ id: name.split(" ")[0].toLowerCase(), name, folk: FOLK[i % 4] },
    ...{
      job: "keeper of a contraption",
      traits: "Careful, loud, fond of soup.",
    },
    ...{
      history: "Came down a rope and never went up it again.",
      drive: "Quiet.",
    },
    ...{ skills: "Knots, valves, shouting.", work: SPOTS[i * 2].id },
    ...{ start: 7, end: 17, at: SPOTS[(i * 3 + 1) % SPOTS.length].id },
    carries: i % 2 ? ["a spanner"] : [],
  }));
  const day = (d: number): DeepDay => ({
    ...{ day: d, people: 2100 + d * 3, coin: 90000 + d * 700, chest: 1200 },
    ...{ ore: 300 + d * 9, metal: 220 + d * 4, parts: 90, goods: 1500 },
    ...{ food: 800 - d * 6, air: 88 - d, lava: 100, content: 71 + d },
    ...{ open: 402, busy: 311, trading: 421, meals: 1300 },
  });
  const state = (): DeepState => ({
    ...{ name: "Emberhollow", hour: now, mood, running, news, talks: [] },
    about:
      "Goblins, gnomes, trolls and orcs live here on one leaning stone, and lava does the work.",
    sky: "The fall runs evenly, the air is fit to breathe, and the bed glows as it should.",
    coming: [
      { in: 6, is: "calm" },
      { in: 14, is: "ash" },
    ],
    names: Object.fromEntries(
      BUILDINGS.slice(0, 40).map((b) => [b.id, b.name]),
    ),
    machines: Object.fromEntries(
      Object.keys(JOBS).map((id) => [id, machine(id)]),
    ),
    choked: false,
    still: [
      ...shut,
      ...(shut.has("dippers") ? ["dipper-left", "dipper-right"] : []),
    ],
    ships: [
      {
        ...{ id: "s1", name: "The Patient Kettle", lands: now + 2 },
        ...{ leaves: now + 4, brings: "flour", takes: "nails", off: false },
      },
    ],
    doing: { now: day(3), days: [1, 2, 3].map(day), roles: { home: 390 } },
    buildings: Object.fromEntries(
      BUILDINGS.map((b, i) => [
        b.id,
        {
          is: b.role === "home" ? "home" : i % 23 ? "open" : "cold",
          ...{ people: 1 + (i % 5), coin: 40 + i, worn: i % 60, hands: 0 },
          ...{ stock: "", job: b.role === "home" ? "engine" : "" },
          ...{ today: "Sold a little.", before: "Sold a little less." },
        },
      ]),
    ) as DeepState["buildings"],
    places: SPOTS.map((s) => ({
      ...{ id: s.id, name: named(s.id) },
      what: JOBS[s.id]
        ? "It is old, loud and hot, and it stands where it always stood."
        : "It stands where it always stood, and people meet there.",
      now: shut.has(s.id) ? "It stands still." : "It goes round as it should.",
      past: [],
      actions: [
        {
          ...{ id: "look", name: "Look closely", what: "Look at it closely." },
          ...{ items: [], words: false },
        },
        ...(JOBS[s.id]
          ? [
              shut.has(s.id)
                ? {
                    ...{ id: "open", name: "Open it again" },
                    ...{ what: "Push the big lever back.", items: [] },
                    words: false,
                  }
                : {
                    ...{ id: "shut", name: "Shut it" },
                    ...{ what: "Pull the big lever.", items: [] },
                    words: false,
                  },
            ]
          : []),
      ],
      together: [],
    })),
    people,
    visitors: [
      {
        ...{ id: "you", name: "You", folk: "human", at: "dock" },
        ...{ carries, owes: 0 },
      },
      {
        ...{ id: "nate", name: "Nate", folk: "human", at: "dock" },
        ...{ carries: ["a lamp"], owes: 3 },
      },
    ],
    record: [],
    made: { rooms, light: null, log },
  });
  const answer = (text: string, ok = true): DeepAnswer => ({
    ...{ ok, text, state: state() },
  });
  let n = 0;
  const tell = (place: string, action: string, told: string) => {
    news = [
      {
        ...{ id: ++n, hour: now, who: ["you"], place, action, told },
        changes: [],
      },
      ...news,
    ];
  };
  return {
    tour,
    state: async () => state(),
    act: async (place, action) => {
      if (action === "shut") shut.add(place);
      if (action === "open") shut.delete(place);
      if (action === "look") carries = ["a good look"];
      const text = `${named(place)}: ${action === "look" ? "you looked" : action === "shut" ? "it runs down and stands" : "it starts again"}.`;
      tell(place, action, text);
      return answer(text);
    },
    inside: async (id): Promise<DeepInside> => {
      const b = BUILDING[id];
      const spot = SPOTS.find((s) => s.id === id);
      const home = b?.folk ?? spot?.folk ?? "goblin";
      const floors = b?.floors ?? PLACE_FLOORS[id]?.length ?? 1;
      const ties = ["keeps", "works", "lives", "lives"] as const;
      return {
        ...{ id, name: b?.name ?? named(id), kind: b?.kind ?? "place" },
        ...{ role: b?.role ?? id, what: "", now: "", owner: "" },
        people: [
          ...Array.from(
            { length: Math.min(4, 1 + (id.length % 5)) },
            (_, i) => ({
              ...{ id: `${id}-${i}`, name: `Nob Number ${i + 1}`, folk: home },
              ...{ tie: ties[i], what: "Minds the fire.", here: i !== 2 },
            }),
          ),
          // As in the city: somebody for each floor who is always in.
          ...Array.from({ length: floors }, (_, i) => ({
            ...{ id: `kin.${id}.${i}`, name: `Nib Number ${i + 1}` },
            ...{ folk: home, tie: ties[1 + (i % 2)], here: true },
            what: "Isn't in the city's books yet.",
          })),
          ...people
            .filter((p) => p.at === id)
            .map((p) => ({
              ...{ id: p.id, name: p.name, folk: p.folk, citizen: true },
              ...{ tie: "visits" as const, what: p.job, here: true },
            })),
        ],
      };
    },
    wait: async (hours) => {
      now += hours;
      return answer(`${hours === 1 ? "An hour" : `${hours} hours`} went by.`);
    },
    ...(tour
      ? {}
      : {
          run: async (on: boolean) => {
            running = on;
            return answer(on ? "Time runs by itself now." : "Time waits.");
          },
        }),
    change: async (order) => {
      if (order.do === "undo") {
        log = log.slice(1);
        rooms = {};
        return answer("Undone.");
      }
      const where = String(order.where);
      rooms = { ...rooms, [where]: (rooms[where] ?? 0) + 1 };
      log = [{ n: ++n, hour: now, where, text: `A room at ${where}` }, ...log];
      return answer("A room was added.");
    },
    ...(chat
      ? {
          chat: async () => ({ on: true, lines: said, busy: false }),
          say: async (
            text: string,
            seen: { what: string },
            _: string,
            on: (
              p: { t: "text"; text: string } | { t: "kept" | "end" },
            ) => void,
          ) => {
            on({ t: "kept" });
            const back = `You are looking at the ${seen.what}.`;
            on({ t: "text", text: back });
            on({ t: "end" });
            said = [
              ...said,
              { who: "you", text },
              { who: "agent", text: back },
            ];
          },
        }
      : {}),
    reset: async () => {
      shut.clear();
      [rooms, log, news] = [{}, [], []];
      return answer("The city is as it was.");
    },
  };
}

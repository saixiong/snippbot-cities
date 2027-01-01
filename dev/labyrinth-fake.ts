/** A made-up Labyrinth for the page without a server: `?fake`, and the page's tests. It keeps what is closed and
 * answers the chat like the pretend guide of the server, with the same pieces. */
import { LINKS, type LabyAnswer, type LabyClient, type LabyOrder, type LabyPiece, type LabyState } from "../src/laby/page/types";

const PLACES: [string, string, LabyState["places"][number]["sort"], string[]][] = [
  ["thirst", "The Thirst", "loop", ["listen_thirst"]],
  ["cups", "The Thousand Cups", "loop", ["look_cups", "hum"]],
  ["kitchen", "The Kitchen of a Hundred Hands", "station", ["eat", "stir"]],
  ["looms", "The Breathing Looms", "station", ["weave"]],
  ["heart", "The Still Heart", "station", ["sit_still", "touch_door"]],
  ["moonmarket", "The Moonmarket", "cap", ["trade_night"]],
  ["wrong", "The House of Wrong Turns", "place", ["find_inn"]],
];
const STATIONS = ["choir", "laddering", "kitchen", "looms", "laugh", "stage", "steeps", "seedhouse"];

export function fakeLabyrinth(o: { hour?: number } = {}): LabyClient & { closed: Set<string>; owes: number } {
  const closed = new Set<string>();
  let hour = 24 + (o.hour ?? 11);
  let owes = 0;
  let changes = 1;
  let mood: string | null = null;
  const log: string[] = [];
  const state = (): LabyState => {
    const power = Object.fromEntries(
      LINKS.filter((l) => l.part === "station" || l.part === "bough").map((l) => {
        const arm = STATIONS.indexOf(l.id) >= 4 || ["song", "tumble", "supper"].includes(l.id) ? "dusk" : "dawn";
        return [l.id, closed.has(l.id) || closed.has(arm) || closed.has("pour") ? 0 : 100];
      }),
    );
    return {
      changes, name: "Labyrinth", about: "A jungle city that was never built, only grown.", hour,
      clock: `day ${Math.floor(hour / 24) + 1}, ${String(hour % 24).padStart(2, "0")}:00`,
      mood: (mood as LabyState["mood"]) ?? "clear", words: "The sky over the sinkhole is clear.", sky: "clear", moods: [],
      running: true, coming: [3, 6, 9, 12].map((n) => ({ in: n, sky: "clear" as const, moods: [] })), light: null,
      kindling: { from: 18.35, long: 2.6, last: [] },
      glim: {
        water: 8000, rising: 100, cups: 1500, held: 300, spent: 100, pour: 700, met: 100, heart: 40, roots: 90, mouths: 90,
        hush: false, lift: closed.has("lift") ? 0 : 100, power,
        colour: Object.fromEntries(Object.keys(power).map((k) => [k, power[k] ? "white-gold" : "dark"])) as LabyState["glim"]["colour"],
        closed: [...closed].sort(), blocked: [], loop: ![...closed].some((x) => ["thirst", "ripen", "pour", "giving"].includes(x)),
      },
      trade: {
        stores: { harvest: 3000, food: 4000, goods: 2500, scraps: 500, beds: 1800, soil: 1200, wood: 800 }, ways: 92,
        imports: { iron: 20 }, knots: 1200, exported: 0, asking: 92, travel: 100, yesterday: {}, people: 3300, homes: 800,
      },
      places: PLACES.map(([id, name, sort, actions]) => ({
        id, name, sort, what: `${name}, made up.`, now: `${name} stands as it always does.`, past: [],
        actions: actions.map((a) => ({ id: a, name: a.replace("_", " "), what: "", words: false })),
      })),
      people: [{ id: "mabbet", name: "Mabbet Loud Ladle", kindred: "cap", craft: "cook", shift: "day", home: "home-1",
                 work: "kitchen", friends: [], grudge: "her brother", look: "", at: "kitchen", doing: "stirring",
                 cord: { owes: 2, owed: 9, oldest: "Saffron Kitchen" } }],
      visitors: [{ id: "you", name: "You", at: "elsewhere-0", carries: [], owes }],
      crowds: { kitchen: 40 }, record: [], news: [], talks: [],
      made: { closed: [...closed], mood: mood ? { is: mood, from: hour, until: hour + 12 } : null, light: null, log: [...log], n: log.length },
    };
  };
  const answer = (ok: boolean, text: string): LabyAnswer => ({ ok, text, state: state() });
  const change = (order: LabyOrder): LabyAnswer => {
    if (order.do === "close" || order.do === "open") {
      const what = order.what.toLowerCase().replace(/^the /, "").replace(/ arm$/, "");
      if (order.do === "open" && what === "all") {
        closed.clear();
      } else {
        if (!LINKS.some((l) => l.id === what)) return answer(false, `There is nothing called “${what}” that can be closed.`);
        if ((order.do === "close") === closed.has(what)) return answer(false, "It is like that already.");
        order.do === "close" ? closed.add(what) : closed.delete(what);
      }
      log.push(`${order.do} ${what}`);
    } else if (order.do === "mood") {
      mood = order.mood === "own" ? null : order.mood;
      log.push(`mood ${order.mood}`);
    } else if (order.do === "undo") {
      if (!log.length) return answer(false, "There is nothing to undo.");
      const last = log.pop()!;
      const [d, w] = last.split(" ");
      if (d === "close") closed.delete(w);
      if (d === "open") closed.add(w);
    }
    changes++;
    return answer(true, `Done: ${order.do}.`);
  };
  return {
    closed,
    get owes() {
      return owes;
    },
    state: async () => state(),
    inside: async (id) => ({
      id, name: PLACES.find((p) => p[0] === id)?.[1] ?? "Slowring Hollow", what: "A home that grew.", kindred: "bole", form: "hollow",
      floors: ["hall", "kitchen", "sleep"],
      people: [{ name: "Orrin", age: "grown", does: "binding a young vine", floor: 0, out: false },
               { name: "Wenna", age: "child", does: "playing", floor: 2, out: false }],
      home: { craft: "grower", shift: "day", people: 2, owes: 1, owed: 3, hungry: 0, content: 80 },
    }),
    act: async (place, action) => {
      if (action === "eat") {
        owes++;
        return answer(true, "A bowl is put in your hands. A knot goes into your cord.");
      }
      if (action === "stir") {
        if (!owes) return answer(false, "Your cord is bare: you owe nobody a stir yet. Eat first.");
        owes--;
        return answer(true, "You stir. The knot comes untied.");
      }
      return answer(true, `You did ${action} at ${place}.`);
    },
    change: async (order) => change(order),
    wait: async (h) => ((hour += h), answer(true, "Waited.")),
    run: async () => answer(true, "Done."),
    reset: async () => (closed.clear(), (hour = 24 + 11), answer(true, "The city is back to how it began.")),
    chat: async () => ({ on: true, lines: [], busy: false, model: "pretend" }),
    look: async () => {},
    say: async (text, _seen, on) => {
      const w = text.toLowerCase();
      const out: LabyPiece[] = [{ t: "kept" }];
      const close = w.match(/^(?:close|shut) (?:the )?(.+?)\.?$/);
      if (close) {
        const a = change({ do: "close", what: close[1] });
        out.push({ t: "did", ok: a.ok, text: a.ok ? a.text : `Not done: ${a.text}` }, { t: "text", text: a.text });
      } else if (/kindling/.test(w)) out.push({ t: "did", ok: true, text: "Jumped to just before the Kindling." }, { t: "show", where: "kindling" });
      else if (/take me to the kitchen/.test(w)) out.push({ t: "did", ok: true, text: "Went to the Kitchen." }, { t: "show", where: "kitchen" });
      else out.push({ t: "text", text: "I am a pretend guide." });
      out.push({ t: "end" });
      for (const p of out) on(p);
    },
  };
}

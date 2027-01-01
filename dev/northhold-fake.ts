/** A made-up Northhold for the page without its server (`?fake`), and for tests. Refusals and answers by small rules. */
import type { HoldAnswer, HoldClient, HoldInside, HoldPiece, HoldState, Weather } from "../src/hold/page/types";

const LINKS = ["mines", "mammoths", "sorting", "smithy", "cutters", "mill", "caravans", "boats", "trolley", "springs", "crystals", "guards", "bakers", "exchange"];
const PLACES = [
  { id: "market", name: "Meltwater Market", tier: 0, actions: [{ id: "buy_bread", name: "Buy bread", what: "A loaf. Costs one.", items: [], words: false }] },
  { id: "yard", name: "Tusk Yard", tier: 0, actions: [{ id: "feed", name: "Feed a thrum", what: "Costs two.", items: [], words: false }] },
  { id: "exchange", name: "The Exchange", tier: 1, actions: [] },
  { id: "landing", name: "The Perch", tier: 2, actions: [] },
  { id: "castle", name: "The Cloven Keep", tier: 3, actions: [{ id: "petition", name: "Petition the court", what: "Say what you ask.", items: [], words: true }] },
];

export function fakeHold(o: { hour?: number; weather?: Weather; chat?: boolean } = {}): HoldClient & { calls: unknown[][] } {
  let hour = o.hour ?? 34;
  let running = true;
  let changes = 1;
  const cut = new Set<string>();
  const calls: unknown[][] = [];
  const day = { people: 2400, coin: 30000, crown: 900, exchange: 700, purse: 1200, warmth: 80, flow: 100, crystals: 90, content: 72, moods: [70, 74, 76], open: 260, hungry: 0, starving: 0, cover: 100, meals: 2400, dug: 300, sorted: 280, caravans: 1, boats: 2, stolen: 0, stocks: {} };
  const state = (): HoldState => ({
    changes, name: "Northhold", about: "A fortress city.", hour, clock: `day ${Math.floor(hour / 24) + 1}, ${String(hour % 24).padStart(2, "0")}:00`,
    weather: o.weather ?? "snow", warmth: cut.has("crystals") ? 35 : 80, sky: "Snow is falling outside the walls. Inside it is mild.",
    coming: [{ in: 3, is: "snow" }], running,
    kingsnight: { on: Math.floor(hour / 24) % 7 === 6 && hour % 24 >= 18, next: (Math.floor(hour / 24 / 7) * 7 + 6) * 24 + 18 },
    names: Object.fromEntries(PLACES.map((p) => [p.id, p.name])),
    links: LINKS.map((id) => ({ id, cut: cut.has(id), when: `${id} is cut` })),
    watch: { on: 54, need: 54, cover: 100 }, trolley: { runs: !cut.has("trolley"), worn: 10 },
    boats: [{ id: "b1", name: "Gullwing", from: "High Skerry", lands: 34, leaves: 37, off: false }],
    doing: { now: day, days: [] },
    buildings: { "foot-12-m40": { is: "open", role: "bakery", people: 6, coin: 30, worn: 10, hands: 3, content: 70, stock: "12 loaves", job: "", today: "made 8", before: "" } },
    places: PLACES.map((p) => ({ ...p, what: `${p.name}.`, now: "Open.", past: [] })),
    people: [], visitors: [{ id: "you", name: "You", at: "market", coin: 12, carries: [] }],
    record: [], news: [{ id: 1, hour, who: [], place: "market", action: "work", told: "Bread came out of the ovens.", changes: [] }],
    talks: [], made: { houses: {}, light: null, sky: null, cut: [...cut], log: [] },
  });
  const answer = (ok: boolean, text: string): HoldAnswer => ({ ok, text, state: state() });
  return {
    calls,
    state: async () => (calls.push(["state"]), state()),
    act: async (place, action, item) => (calls.push(["act", place, action, item]), answer(true, `You did ${action}.`)),
    inside: async (id): Promise<HoldInside> => (calls.push(["inside", id]), {
      id, name: id, kind: "a bakery", role: "bakery", what: "loaves", now: "Open.", owner: "Selvara", tier: "Northfoot", floors: 3,
      people: [{ id: `${id}.0`, name: "Bera Kettle", folk: "human", tie: "owns", what: "works in the bakery", here: true }],
    }),
    wait: async (h) => (calls.push(["wait", h]), (hour += h), answer(true, "Time passed.")),
    jump: async () => (calls.push(["jump"]), (hour = state().kingsnight.next), answer(true, "Kingsnight.")),
    run: async (on) => (calls.push(["run", on]), (running = on), answer(true, on ? "Runs." : "Stands.")),
    change: async (order) => {
      calls.push(["change", order]);
      const link = String(order.link);
      if (order.do === "shut") cut.add(link);
      if (order.do === "open") cut.delete(link);
      changes++;
      return answer(true, `${order.do} ${link}`);
    },
    reset: async () => (calls.push(["reset"]), cut.clear(), answer(true, "Back.")),
    chat: async () => (calls.push(["chat"]), { on: !!o.chat, lines: [], busy: false, sees: false }),
    look: async (seen) => void calls.push(["look", seen]),
    say: async (text, seen, shot, on: (p: HoldPiece) => void) => {
      calls.push(["say", text, seen, shot]);
      on({ t: "kept" });
      if (/shut/.test(text)) {
        cut.add("mines");
        changes++;
        on({ t: "did" });
        on({ t: "text", text: "Shut: the mines are shut." });
      } else on({ t: "text", text: "It snows outside." });
      on({ t: "end" });
    },
  };
}

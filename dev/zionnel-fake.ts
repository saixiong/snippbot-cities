/** A made-up Zionnel for the page without its server (?fake) and for the tests: answers like the server, from memory. */
import type { ZionAnswer, ZionClient, ZionInside, ZionPiece, ZionState } from "../src/zion/page/types";
import { GREAT_AT, STOP_AT } from "../src/zion/page/standin";

const STOP_NAMES: Record<string, string> = {
  ledges: "The Wild Ledges", listening: "The Listening House", candling: "The Candling Tower",
  exchange: "The Shell Exchange", kitchens: "The Thousand-Crack Kitchens", pans: "The Slow Pans",
  table: "The Long Table", kettlery: "The Kettlery", steps: "The Apothecary Steps",
  spells: "The House of Unfinished Spells", shellworks: "The Shellworks",
};
const LEGS: [string, string][] = [
  ["ledges", "listening"], ["listening", "candling"], ["candling", "exchange"], ["exchange", "kitchens"],
  ["kitchens", "pans"], ["pans", "table"], ["table", "shellworks"], ["exchange", "kettlery"], ["kettlery", "steps"],
  ["steps", "spells"], ["spells", "shellworks"], ["shellworks", "ledges"],
];
const GREAT_NAMES: Record<string, string> = {
  vermeil: "Old Vermeil", bellyful: "Bellyful", cousin: "Third Cousin", asa: "The Widow Asa", hush: "The Hush",
  apron: "The Apron", thunder: "Little Thunder",
};

export function fakeState(hour = 36, opts: { chat?: boolean } = {}): ZionState {
  void opts;
  const skins = [
    ...GREAT_AT.map(([id]) => ({ id, name: GREAT_NAMES[id], use: "trade" })),
    ...Array.from({ length: 29 }, (_, i) => ({ id: `skin-${i}`, name: `Skin ${i + 8}`, use: "rest" })),
  ];
  return {
    changes: 1, name: "Zionnel", about: "Red towers over the fog.", hour, clock: `day ${Math.floor(hour / 24) + 1}, ${String(hour % 24).padStart(2, "0")}:00`,
    running: true, mood: "still", sky: "A still day: the skins hang quiet and the fog rolls slowly.", tide: 20, moulting: false,
    coming: [3, 6, 9, 12].map((n) => ({ in: n, is: "still" as const, tide: 20 })), burning: Math.floor(hour / 24) * 24 + 43, light: hour % 24,
    chain: {
      stops: Object.fromEntries(Object.keys(STOP_AT).map((id) => [id, { on: true, has: { eggs: 4 }, words: `${STOP_NAMES[id]} is at work.` }])),
      legs: Object.fromEntries(LEGS.map(([a, b]) => [`${a}-${b}`, { from: a, to: b, wear: 20, cut: false, carries: 1 }])),
      services: { riggers: { name: "The riggers", cut: false }, tuners: { name: "The Tuners", cut: false } },
    },
    feels: [], measures: { birds: 480, hungry: 0 }, birds: { phoenix: 200 }, lining: 70, laying: 270,
    skins: skins.map((s) => ({ ...s, tension: 78, cut: 0, note: "rings its proper note" })),
    places: [
      ...Object.keys(STOP_AT).map((id) => ({ id, name: STOP_NAMES[id], what: `What ${STOP_NAMES[id]} is.`, now: "At work.", past: [], actions: id === "table" ? [{ id: "sit", name: "Sit at the Long Table", what: "A stranger always has a seat.", words: false }] : [] })),
      { id: "skull", name: "The Skull", what: "The arena.", now: "The arena.", past: [], actions: [] },
      { id: "vermeil", name: "Old Vermeil", what: "The central market.", now: "The market.", past: [], actions: [{ id: "drum_talk", name: "Drum the news", what: "", words: true }] },
    ],
    people: [{ id: "orra", name: "Orra Vantillow", at: "ledges", does: "climbing", grudge: "ashwing" }],
    you: { at: "vermeil", carries: { coin: 12 } }, news: [{ id: 1, hour, who: [], place: "vermeil", action: "burning", told: "An old phoenix burned at dusk." }],
    record: [], days: [], made: { log: [] },
  };
}

export function fakeZion(opts: { hour?: number; chat?: boolean; mood?: ZionState["mood"] } = {}): ZionClient & { calls: unknown[][] } {
  let s = fakeState(opts.hour ?? 36);
  // ?mood=high_fog and the like: the weather the page is given (R34's check)
  if (opts.mood) s = { ...s, mood: opts.mood };
  const calls: unknown[][] = [];
  const answer = (ok: boolean, text: string): Promise<ZionAnswer> => Promise.resolve({ ok, text, state: structuredClone(s) });
  return {
    calls,
    state: async () => structuredClone(s),
    inside: async (id): Promise<ZionInside> => ({
      id, name: STOP_NAMES[id] ?? id, what: "A place.", now: "At work.",
      floors: [
        { name: "The first level", use: "Work", people: [{ name: "Suet Barrowmere", does: "cracking an egg", out: false }] },
        { name: "The second level", use: "Rest", people: [] },
        { name: "The roost", use: "Phoenixes", people: [] },
      ],
    }),
    act: async (place, action, words) => {
      calls.push(["act", place, action, words]);
      return answer(true, "You sat at the Long Table.");
    },
    change: async (order) => {
      calls.push(["change", order]);
      if (order.do === "cut" && s.chain.legs[order.where]) s.chain.legs[order.where].cut = true;
      s = { ...s, changes: s.changes + 1 };
      return answer(true, `Done: ${order.do}.`);
    },
    wait: async (hours) => {
      calls.push(["wait", hours]);
      s = { ...s, hour: s.hour + hours };
      return answer(true, `It is ${s.hour}.`);
    },
    jump: async () => {
      calls.push(["jump"]);
      s = { ...s, hour: s.burning - 1 };
      return answer(true, "Dusk is near.");
    },
    run: async (on) => {
      s = { ...s, running: on };
      return answer(true, on ? "Time goes." : "Time stands still.");
    },
    reset: async () => answer(true, "Back."),
    chat: async () => (opts.chat ? { on: true, lines: [], busy: false, sees: false } : { on: false }),
    look: async (seen) => void calls.push(["look", seen]),
    say: async (text, seen, _shot, on: (p: ZionPiece) => void) => {
      calls.push(["say", text, seen]);
      on({ t: "kept" });
      on({ t: "did", text: "The cable from The Candling Tower was cut." });
      on({ t: "text", text: "Cut, as you asked." });
      on({ t: "end" });
    },
  };
}

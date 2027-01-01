/// <reference types="vite/client" />
/**
 * Northhold's page: the city on a canvas, and round it the clock, the levels, the rides, the building one points at,
 * "See Inside" and "Exterior", the city's books and its chain, the news, sound, and the chat. Every call to the
 * drawing goes through `Screen` (`./world.ts`); every call to the rules through `HoldClient`.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { HoldClient, HoldInside, HoldPiece, HoldSaid, HoldSeen, HoldState } from "./types";
import { BUTTON } from "../../controls";
import { mountScreen, TIERS, type Ride, type Screen, type ScreenEvents, type View } from "./world";
import { Sound } from "./sound";
import { nameOf as roomsName } from "../rooms/names";
import { listed, onFloor, type Drawn } from "./listed";
import { BUILDINGS } from "../register";

export type Mount = (canvas: HTMLCanvasElement, on: ScreenEvents) => Promise<Screen>;
const POLL = 15_000;
/** how long a poll may take before it is given up and the next may go */
export const POLL_LIMIT = 10_000;
const RIDES: { id: Ride; name: string }[] = [
  { id: "trolley", name: "Water trolley" },
  { id: "boat", name: "Flying boat" },
  { id: "caravan", name: "Caravan" },
  { id: "walk", name: "Walk the streets" },
];
const ROLE: Record<string, string> = {
  home: "Home", tavern: "Tavern", inn: "Inn", bakery: "Bakery", stall: "Shop", smithy: "Smithy", weaver: "Weaver",
  forge: "Silver forge", cutter: "Gem cutter", merchant: "Merchant house", eatery: "Eating house",
  atelier: "Goldsmith", hall: "Hall",
};
// The names table of lane rooms: `nameOf(id) -> { name, kind, line, role }`.
const named: (id: string) => { name: string; kind?: string } | undefined = roomsName;

/** What a building is for, in a sentence or two from the names table: "Clock tower in Northfoot. Its second face ...". */
export function whatIs(id: string, placeWhat?: string, tier?: string): string {
  // The names table says it best, for places and castle towers too; the server's words when it has none.
  const n = roomsName(id);
  if (!n?.line) return placeWhat ?? "";
  const where = tier ? ` in ${tier}` : "";
  return `${n.kind.charAt(0).toUpperCase()}${n.kind.slice(1)}${where}. ${n.line}`;
}

export function nameOf(state: HoldState | null, id: string): string {
  if (!id) return "";
  // Somebody in the street: the world says who and what they are doing (`person:<words>`).
  if (id.startsWith("person:")) return id.slice(7);
  const own = named(id)?.name;
  if (own) return own;
  if (state?.names[id]) return state.names[id];
  const b = state?.buildings[id];
  const tier = /^(foot|leg|bod|head)-/.exec(id)?.[1];
  const where = tier ? ` in ${TIERS[["foot", "leg", "bod", "head"].indexOf(tier)]}` : "";
  return b ? `${ROLE[b.role] ?? "Building"}${where}` : id;
}

/** Every building and place by its name, for finding by keyboard: the names table of lane rooms, in its order. */
const LIST: [string, string][] = (() => {
  const seen = new Set<string>();
  const out: [string, string][] = [];
  for (const b of BUILDINGS) {
    const name = roomsName(b.id)?.name;
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push([name, b.id]);
  }
  return out.sort((a, b) => a[0].localeCompare(b[0]));
})();
const NAMES = new Map(LIST.map(([n, id]) => [n.toLowerCase(), id]));
/** What was typed: a whole name, else the first name or id that holds it. */
export const findId = (text: string): string | null => {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  return NAMES.get(t) ?? LIST.find(([n]) => n.toLowerCase().includes(t))?.[1] ?? BUILDINGS.find((b) => b.id === t)?.id ?? null;
};
const hhmm = (h: number) => `${String(Math.floor(h % 24)).padStart(2, "0")}:00`;

const drawCity: Mount = (c, on) => {
  const q = new URLSearchParams(location.search);
  return mountScreen(c, on, { stand: q.has("stand"), fast: q.has("fast") });
};

export function HoldView({ client, mount = drawCity, onScreen }: {
  client: HoldClient;
  mount?: Mount;
  onScreen?(s: Screen | null): void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLElement>(null);
  // The levels row stands under the top bar however many lines that bar wraps to (768 wide: two).
  useEffect(() => {
    const bar = top.current;
    if (!bar || !root.current) return;
    const set = () => root.current?.style.setProperty("--top", `${Math.ceil(bar.getBoundingClientRect().bottom - (root.current?.getBoundingClientRect().top ?? 0))}px`);
    set();
    const watch = new ResizeObserver(set);
    watch.observe(bar);
    return () => watch.disconnect();
  }, []);
  const screen = useRef<Screen | null>(null);
  const told_ = useRef(onScreen);
  told_.current = onScreen;
  const turn = useRef(0);
  const sound = useRef(new Sound());
  const [state, setState] = useState<HoldState | null>(null);
  const [fault, setFault] = useState("");
  const [told, setTold] = useState("");
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [picked, setPicked] = useState("");
  const [inside, setInside] = useState<HoldInside | null>(null);
  const [view, setView] = useState<View>({ what: "city", id: "", floor: "all", level: null, from: null });
  const [tab, setTab] = useState<"city" | "chain" | "news" | "chat" | null>(null);
  const [loud, setLoud] = useState(false);
  const [busy, setBusy] = useState(false);
  /** the newest state, for what runs later than the render that saw it (the drawing coming ready, the chat) */
  const latest = useRef<HoldState | null>(null);
  latest.current = state;
  const [find, setFind] = useState("");

  // ── the rules ──
  // Every ask gets a number. An action's answer is taken unless a newer action has gone out; a poll's only when no
  // action was open when it went out, none went out after it and none is on its way. A poll goes out only when the last
  // one has come back, or was given up after POLL_LIMIT; a refresh the chat asks for meanwhile follows right after it.
  const acting = useRef({ last: 0, open: 0 });
  const polling = useRef(false);
  const again = useRef(false);
  /** while the page is shown; leaving it ends the running poll, its time limit and any follow-up */
  const alive = useRef(true);
  const running = useRef<{ stop: AbortController; limit?: ReturnType<typeof setTimeout> } | null>(null);
  const refresh = useCallback(
    async function poll(asked = true): Promise<void> {
      if (!alive.current) return;
      if (polling.current) {
        if (asked) again.current = true;
        return;
      }
      polling.current = true;
      ++turn.current;
      const [clean, before] = [acting.current.open === 0, acting.current.last];
      const now: { stop: AbortController; limit?: ReturnType<typeof setTimeout> } = { stop: new AbortController() };
      running.current = now;
      try {
        const s = await Promise.race([
          client.state(now.stop.signal),
          new Promise<never>((_, no) => (now.limit = setTimeout(() => (now.stop.abort(), no(new Error("The city didn't answer in time; asking again."))), POLL_LIMIT))),
        ]);
        if (!alive.current) return;
        if (clean && acting.current.last === before && acting.current.open === 0) setState(s);
        setFault("");
      } catch (e) {
        if (alive.current) setFault((e as Error).message);
      } finally {
        clearTimeout(now.limit);
        if (running.current === now) running.current = null;
        polling.current = false;
        if (again.current && alive.current) {
          again.current = false;
          void poll(false);
        }
      }
    },
    [client],
  );
  useEffect(() => {
    alive.current = true;
    void refresh(false);
    const t = setInterval(() => void refresh(false), POLL);
    return () => {
      // Leaving the page: no poll goes on, none follows, no timer is left.
      alive.current = false;
      clearInterval(t);
      again.current = false;
      if (running.current) {
        clearTimeout(running.current.limit);
        running.current.stop.abort();
        running.current = null;
      }
    };
  }, [refresh]);
  const send = useCallback(
    async (call: () => Promise<{ ok: boolean; text: string; state: HoldState }>) => {
      const mine = ++turn.current;
      acting.current.last = mine;
      acting.current.open++;
      setBusy(true);
      let limit: ReturnType<typeof setTimeout> | undefined;
      try {
        // The same time limit as a poll's: an action that never answers doesn't hold the page still for ever.
        const a = await Promise.race([
          call(),
          new Promise<never>((_, no) => (limit = setTimeout(() => no(new Error("The city didn't answer in time; try again.")), POLL_LIMIT))),
        ]);
        if (mine === acting.current.last) setState(a.state);
        setTold(a.text);
        setFault("");
      } catch (e) {
        setFault((e as Error).message);
      } finally {
        clearTimeout(limit);
        acting.current.open--;
        setBusy(false);
      }
    },
    [],
  );

  /** somebody in the street who was pressed: their words stay a while */
  const [teller, setTeller] = useState<{ id: string; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!teller) return;
    const t = setTimeout(() => setTeller(null), 9000);
    return () => clearTimeout(t);
  }, [teller]);
  const [mark, setMark] = useState<{ x: number; y: number; n: number } | null>(null);
  const tag = useRef<HTMLDivElement>(null);
  // Escape goes back from anywhere on the page, as in High Skerry; also when the button that had the focus is gone.
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      const at = e.target as Node | null;
      if (e.key !== "Escape" || e.defaultPrevented || (at !== document.body && !root.current?.contains(at))) return;
      if (screen.current?.back()) e.preventDefault();
    };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, []);
  /** From the list or by name: flown to from outside; while a building is open, the next one opens in its place. */
  const goTo = (id: string) => {
    setPicked(id);
    if (view.what === "inside") screen.current?.show(id, "all");
    else screen.current?.focus(id);
  };

  // ── the drawing ──
  useEffect(() => {
    if (!canvas.current) return;
    let gone = false;
    void mount(canvas.current, {
      // (A finger leaves the picture as it is lifted: whoever was tapped goes on telling.)
      onHover: (id, x, y) => (id && setTeller(null), setHover(id ? { id, x, y } : null)),
      // A press on a building opens it, as in every city: its floors are cut open already, the panel only tells of it.
      onPick: (id) => id && setPicked(id),
      onTell: (words, x, y) => setTeller(words === null ? null : { id: `person:${words}`, x, y }),
      onMark: (x, y) => setMark((m) => ({ x, y, n: (m?.n ?? 0) + 1 })),
      tag: () => tag.current?.getBoundingClientRect() ?? null,
      onView: (v) => {
        setView(v);
        // Back in the city (Escape, a level, a ride): nothing is chosen any more.
        if (v.what === "city") setPicked("");
        setHover(null); // what was under the mouse before the camera moved isn't there now
      },
    }).then(
      (s) => {
        if (gone) return s.destroy();
        screen.current = s;
        told_.current?.(s);
        // The state may have come first: the drawing gets the hour and the weather it missed.
        const st = latest.current;
        if (st) {
          s.hour(st.hour % 24, st.made.light ?? st.hour % 24);
          s.weather(st.weather);
          s.trolley(st.trolley.runs);
        }
      },
      (e) => setFault(`The city can't be drawn: ${(e as Error).message}`),
    );
    return () => {
      gone = true;
      screen.current?.destroy();
      screen.current = null;
      told_.current?.(null);
    };
  }, [mount]);
  const light = state?.made.light ?? (state ? state.hour % 24 : 10);
  useEffect(() => {
    if (!state) return;
    screen.current?.hour(state.hour % 24, light);
    screen.current?.weather(state.weather);
    screen.current?.trolley(state.trolley.runs);
    sound.current.update({ weather: state.weather, hour: state.hour, inside: view.what === "inside", kingsnight: state.kingsnight.on });
  }, [state, light, view.what]);
  useEffect(() => {
    if (!picked) return setInside(null);
    let gone = false;
    client.inside(picked).then(
      (x) => !gone && setInside({ ...x, id: picked }),
      () => !gone && setInside(null),
    );
    return () => {
      gone = true;
    };
  }, [client, picked, state?.hour, state?.changes]);
  useEffect(() => () => sound.current.stop(), []);

  const place = state?.places.find((p) => p.id === picked);
  // The card shows only words about the building it names: never the last one's while the new answer is on its way.
  const card = inside && inside.id === picked ? inside : null;
  const open = view.what === "inside" && view.id === picked;
  // Once it is open, the drawing knows how many floors it has (a place's are read from its walls), one button each, and
  // who is on them: the panel lists exactly those, and the household who are out (`listed.ts`).
  const [drawn, setDrawn] = useState<{ floors: number; people: Drawn[] }>({ floors: 0, people: [] });
  useEffect(() => {
    setDrawn({ floors: 0, people: [] });
    if (!open) return;
    const read = () => {
      const f = screen.current?.seen().floors ?? [];
      const people = f.flatMap((x, i) => x.people.map((p) => ({ id: p.name, folk: p.folk ?? "", does: p.does, floor: i, staff: p.staff })));
      setDrawn((d) => (d.floors === f.length && JSON.stringify(d.people) === JSON.stringify(people) ? d : { floors: f.length, people }));
    };
    read();
    const t = setInterval(read, 300);
    return () => clearInterval(t);
  }, [open, picked]);
  const floors = (open && drawn.floors) || card?.floors || 1;
  const business = state?.buildings[picked];
  const kind = picked.startsWith("castle") ? "court" : place ? "place" : business && business.role !== "home" ? "trade" : "home";
  const people = open && drawn.floors && card ? onFloor(listed(drawn.people, card.people, kind), view.floor) : null;

  return (
    <div
      className="hold"
      ref={root}
      data-level={view.level ?? "all"}
    >
      <canvas ref={canvas} className="hold-canvas" aria-label="Northhold. Drag to the side to turn, up and down to move, hold the space bar and drag to move every way, hold shift and drag up and down to look from higher or lower, press a building to go inside it. Arrow keys move, with shift they turn and look from higher or lower, Q and E turn, + and - zoom, Page Up and Page Down change floors, Escape goes back to the city" tabIndex={0} />
      {(teller ?? hover) && (() => {
        const h = (teller ?? hover)!;
        // Over a building: its name and the way in, over its top. The press goes to the drawing below, which knows.
        return h.id.startsWith("person:") ? (
          <div className="hold-hover" style={{ left: h.x + 12, top: h.y + 12 }} role="tooltip">
            {nameOf(state, h.id)}
          </div>
        ) : (
          <div ref={tag} className="hold-hover hold-way" style={{ left: h.x, top: h.y - 6 }} role="tooltip">
            <span>{nameOf(state, h.id)}</span>
            <b>See Inside</b>
          </div>
        );
      })()}
      {mark && <i key={mark.n} className="hold-mark" style={{ left: mark.x, top: mark.y }} aria-hidden="true" />}
      <header className="hold-top" ref={top}>
        <strong className="hold-name">Northhold</strong>
        {state && (
          <span className="hold-clock" title={state.sky}>
            {state.clock} · {state.weather} outside · {state.warmth >= 60 ? "mild" : state.warmth >= 40 ? "cool" : "cold"} inside
          </span>
        )}
        <div className="hold-time" role="group" aria-label="Time">
          <button type="button" disabled={busy || !state} onClick={() => void send(() => client.run(!state!.running))}>
            {state?.running ? "Pause" : "Run"}
          </button>
          {[1, 6, 24].map((h) => (
            <button key={h} type="button" disabled={busy} onClick={() => void send(() => client.wait(h))}>
              +{h === 24 ? "1 day" : `${h} h`}
            </button>
          ))}
          <button
            type="button"
            className="hold-event"
            disabled={busy || state?.kingsnight.on}
            onClick={() => void send(() => client.jump())}
            title="Jump to the great event"
          >
            {state?.kingsnight.on ? "Kingsnight now" : "Kingsnight"}
          </button>
          <button
            type="button"
            aria-pressed={loud}
            onClick={() => {
              if (loud) sound.current.stop();
              else sound.current.start();
              setLoud(!loud);
            }}
          >
            {loud ? "Sound off" : "Sound on"}
          </button>
        </div>
      </header>
      <nav className="hold-levels" aria-label="Levels">
        <button type="button" aria-pressed={view.level === null && !view.from} onClick={() => screen.current?.level(null)}>
          Whole city
        </button>
        {TIERS.map((t, i) => (
          <button key={t} type="button" aria-pressed={view.level === i} onClick={() => screen.current?.level(i)}>
            {t}
          </button>
        ))}
        <form
          className="hold-find"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const id = findId(find);
            if (!id) return setTold(`Nothing called "${find}" here.`);
            goTo(id);
          }}
        >
          <input
            role="combobox"
            aria-expanded={false}
            aria-label="Find a building or place"
            list="hold-names"
            placeholder="Find…"
            value={find}
            onChange={(e) => {
              setFind(e.target.value);
              // Picked from the list: fly there at once.
              const id = NAMES.get(e.target.value.toLowerCase());
              const how = (e.nativeEvent as InputEvent).inputType;
              if (id && (how === undefined || how === "insertReplacementText")) {
                goTo(id);
              }
            }}
          />
          <datalist id="hold-names">
            {LIST.map(([name, id]) => (
              <option key={id} value={name} />
            ))}
          </datalist>
        </form>
        <select
          aria-label="Ride"
          value={view.from ?? ""}
          onChange={(e) => screen.current?.ride((e.target.value || null) as Ride | null)}
        >
          <option value="">Ride…</option>
          {RIDES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </nav>
      <div className="hold-turns" role="group" aria-label="View">
        {([["Zoom in", "+", () => screen.current?.zoomBy(1 / BUTTON.nearer)], ["Zoom out", "−", () => screen.current?.zoomBy(BUTTON.nearer)], ["Turn left", "⟲", () => screen.current?.turnBy(-BUTTON.turn)], ["Turn right", "⟳", () => screen.current?.turnBy(BUTTON.turn)], ["Look from higher", "↥", () => screen.current?.tiltBy(BUTTON.lean)], ["Look from lower", "↧", () => screen.current?.tiltBy(-BUTTON.lean)]] as const).map(([name, sign, go]) => (
          <button key={name} type="button" aria-label={name} title={name} onClick={go}>
            {sign}
          </button>
        ))}
      </div>
      {picked && (
        <aside className="hold-panel" aria-label={nameOf(state, picked)}>
          <button type="button" className="hold-close" aria-label="Close" onClick={() => { setPicked(""); screen.current?.back(); }}>
            ×
          </button>
          <h2>{nameOf(state, picked)}</h2>
          <p className="hold-what">{whatIs(picked, place?.what, card?.tier)}</p>
          {/* Who keeps it and what happens there now, in whole sentences from the server (northhold_folk.in_words). */}
          <p className="hold-now">{card?.now ?? place?.now}</p>
          <div className="hold-open" role="group" aria-label="Inside">
            {!open ? (
              <button type="button" onClick={() => screen.current?.show(picked, "all")}>
                See Inside
              </button>
            ) : (
              <>
                <button type="button" aria-pressed={view.floor === "all"} onClick={() => screen.current?.show(picked, "all")}>
                  All floors
                </button>
                {Array.from({ length: Math.max(1, floors) }, (_, f) => (
                  <button key={f} type="button" aria-pressed={view.floor === f} onClick={() => screen.current?.show(picked, f)}>
                    Floor {f + 1}
                  </button>
                ))}
                <button type="button" onClick={() => screen.current?.exterior()}>
                  Exterior
                </button>
              </>
            )}
            <button type="button" onClick={() => { setPicked(""); screen.current?.back(); }}>
              Back to the city
            </button>
          </div>
          {place && place.actions.length > 0 && (
            <div className="hold-acts" role="group" aria-label="Do here">
              {place.actions.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  title={a.what}
                  disabled={busy}
                  onClick={() => {
                    const words = a.words ? (prompt(a.what) ?? "") : "";
                    if (a.words && !words) return;
                    void send(() => client.act(place.id, a.id, words));
                  }}
                >
                  {a.name}
                </button>
              ))}
            </div>
          )}
          {people ? (
            <ul className="hold-people" data-shown={people.filter((p) => p.here).length}>
              {people.slice(0, 14).map((p, i) => (
                <li key={`${p.id ?? p.name}-${i}`} data-here={p.here ? 1 : 0}>
                  {p.name} <span>({p.folk === "elf" ? "snow elf" : p.folk}) {p.what}{p.out ? ", out" : ""}</span>
                </li>
              ))}
              {people.length > 14 && <li className="hold-more">and {people.length - 14} more</li>}
            </ul>
          ) : card && (
            <ul className="hold-people">
              {card.people.slice(0, 14).map((p) => (
                <li key={p.id}>
                  {p.name} <span>({p.folk === "elf" ? "snow elf" : p.folk}) {p.what}{p.here ? "" : ", out"}</span>
                </li>
              ))}
            </ul>
          )}
        </aside>
      )}
      <nav className="hold-tabs" aria-label="Panels">
        {(["city", "chain", "news", "chat"] as const).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(tab === t ? null : t)}>
            {{ city: "City", chain: "Chain", news: "News", chat: "Chat" }[t]}
          </button>
        ))}
      </nav>
      {tab && state && (
        <section className="hold-sheet" aria-label={tab}>
          {tab === "city" && <CityTab state={state} />}
          {tab === "chain" && <ChainTab state={state} change={(o) => void send(() => client.change(o))} busy={busy} />}
          {tab === "news" && <NewsTab state={state} />}
          {tab === "chat" && <Chat client={client} screen={screen} state={state} refresh={refresh} />}
        </section>
      )}
      {(told || fault) && (
        <p className={fault ? "hold-told hold-fault" : "hold-told"} role="status" onClick={() => setTold("")}>
          {fault || told}
        </p>
      )}
    </div>
  );
}

function CityTab({ state }: { state: HoldState }) {
  const n = state.doing.now;
  const coming = state.coming.map((c) => `${c.is} in ${c.in} h`).join(", ");
  return (
    <div className="hold-city">
      <p>{state.sky}</p>
      <p>Coming: {coming}.</p>
      <p>
        Kingsnight {state.kingsnight.on ? "is on now" : `begins at ${hhmm(state.kingsnight.next)} on day ${Math.floor(state.kingsnight.next / 24) + 1}`}.
      </p>
      <table>
        <tbody>
          <tr><th>People</th><td>{n.people}</td></tr>
          <tr><th>Content: labourers, artisans, nobles</th><td>{n.moods.join(", ")}</td></tr>
          <tr><th>Warmth inside</th><td>{n.warmth}</td></tr>
          <tr><th>Hot springs</th><td>{n.flow}</td></tr>
          <tr><th>Wall crystals</th><td>{n.crystals}</td></tr>
          <tr><th>Watch at the gates</th><td>{state.watch.on} of {state.watch.need}</td></tr>
          <tr><th>Trolley</th><td>{state.trolley.runs ? "runs" : "stands still"}</td></tr>
          <tr><th>Crown, Exchange, Deep Purse</th><td>{n.crown}, {n.exchange}, {n.purse}</td></tr>
          <tr><th>Hungry households</th><td>{n.hungry}</td></tr>
          <tr><th>Open trades</th><td>{n.open}</td></tr>
        </tbody>
      </table>
      <p className="hold-boats">
        Boats today: {state.boats.map((b) => `${b.name} from ${b.from} at ${hhmm(b.lands)}${b.off ? " (won't fly)" : ""}`).join("; ") || "none"}.
      </p>
    </div>
  );
}

function ChainTab({ state, change, busy }: { state: HoldState; change(o: { do: string; link: string }): void; busy: boolean }) {
  return (
    <ul className="hold-chain">
      {state.links.map((l) => (
        <li key={l.id}>
          <button type="button" disabled={busy} aria-pressed={l.cut} onClick={() => change({ do: l.cut ? "open" : "shut", link: l.id })}>
            {l.cut ? `Mend ${l.id}` : `Cut ${l.id}`}
          </button>
          <span>{l.cut ? l.when : ""}</span>
        </li>
      ))}
    </ul>
  );
}

function NewsTab({ state }: { state: HoldState }) {
  return (
    <ol className="hold-news">
      {[...state.record.slice(0, 10), ...state.news.slice(0, 40)]
        .sort((a, b) => b.hour - a.hour || b.id - a.id)
        .slice(0, 40)
        .map((e) => (
          <li key={`${e.id}-${e.hour}`}>
            <time>{hhmm(e.hour)}</time> {e.told}
          </li>
        ))}
    </ol>
  );
}

function Chat({ client, screen, state, refresh }: { client: HoldClient; screen: { current: Screen | null }; state: HoldState; refresh(): Promise<void> }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [lines, setLines] = useState<HoldSaid[]>([]);
  const [text, setText] = useState("");
  const [writing, setWriting] = useState(false);
  const [sees, setSees] = useState(false);
  useEffect(() => {
    client.chat().then(
      (c) => {
        setOn(c.on);
        setLines(c.lines ?? []);
        setSees(!!c.sees);
      },
      () => setOn(false),
    );
  }, [client]);
  // The newest state, not the one of the render that made this function: after a change it has the new count.
  const now = useRef(state);
  now.current = state;
  const seen = (): HoldSeen => ({
    what: "city", id: "", floor: "all", near: [], light: now.current.hour % 24, level: null, from: null,
    floors: [], ...screen.current?.seen(), changes: now.current.changes,
  });  // prettier-ignore
  const say = async () => {
    const t = text.trim();
    if (!t || writing) return;
    setText("");
    setWriting(true);
    setLines((l) => [...l, { who: "you", text: t }, { who: "agent", text: "" }]);
    const add = (f: (last: HoldSaid) => HoldSaid) => setLines((l) => [...l.slice(0, -1), f(l[l.length - 1])]);
    try {
      await client.say(t, seen(), sees ? (screen.current?.shot() ?? "") : "", async (p: HoldPiece) => {
        if (p.t === "text") add((x) => ({ ...x, text: x.text + p.text }));
        if (p.t === "error") add((x) => ({ ...x, error: p.text }));
        if (p.t === "did") {
          await refresh();
          setTimeout(() => void client.look(seen()), 900);
        }
      });
    } catch (e) {
      add((x) => ({ ...x, error: (e as Error).message }));
    } finally {
      setWriting(false);
      void refresh();
    }
  };
  if (on === null) return <p>…</p>;
  if (!on) return <p className="hold-chat-off">No chat is set up for this city. Start its server with --pretend or a local model.</p>;
  return (
    <div className="hold-chat">
      <ol>
        {lines.map((l, i) => (
          <li key={i} className={l.who === "you" ? "you" : "agent"}>
            {l.text}
            {l.error && <em> {l.error}</em>}
          </li>
        ))}
      </ol>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void say();
        }}
      >
        <input aria-label="Message" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="Ask, or say what to change" />
        <button type="submit" disabled={writing || !text.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}

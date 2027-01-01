/**
 * Labyrinth's page: the drawn city, a clock that moves smoothly through the day with a jump to the Kindling, places
 * one can hover, click, see inside level by level and leave, rides, lost mode, sound, the glim loop and the economy of
 * return as the rules have them, and a chat. It talks to its server only through a `LabyClient`, and to the drawing
 * only through `scene.ts`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BUTTON } from "../../controls";
import { LabyChat } from "./LabyChat";
import { type LabyScene, mountLaby, type SceneOpts } from "./scene";
import { Sound } from "./sound";
import {
  LINKS,
  MOODS,
  RIDES,
  type LabyAnswer,
  type LabyClient,
  type LabyInside,
  type LabyPiece,
  type LabyRide,
  type LabySeen,
  type LabyState,
} from "./types";

export type LabyTab = "here" | "glim" | "city" | "people" | "chat";
const TABS: { id: LabyTab; name: string }[] = [
  { id: "here", name: "Here" },
  { id: "glim", name: "Glim" },
  { id: "city", name: "City" },
  { id: "people", name: "People" },
  { id: "chat", name: "Chat" },
];
const POLL = 15_000;
/** how long a look at the city may go unanswered before it is given up and the next one begins (the client gives up
 * after 30 s; this is for a client that never does) */
const LOOK_LIMIT = 60_000;
/** milliseconds to an hour of the city until the page has seen one go by: the server's four minutes */
const FIRST_PACE = 240_000;
/** how many times the city's own pace the drawn hour may go while it catches up with the city's clock */
const CATCH_UP = 4;
/**
 * Milliseconds on the page's clock: the later of performance's and Date's since the page's code was loaded. In a
 * browser the two agree; a test that makes one of them pretend still sees time pass.
 */
const [P0, D0] = [typeof performance === "object" ? performance.now() : 0, Date.now()];
const nowMs = () => Math.max(typeof performance === "object" ? performance.now() - P0 : 0, Date.now() - D0);
const CALM = "(prefers-reduced-motion: reduce)";
/** where the panel is a sheet (labyrinth.css) */
const NARROW = "(max-width: 900px)";
const calmNow = () => typeof matchMedia === "function" && matchMedia(CALM).matches;
/** The places of the Here tab, by part of the city. */
const GROUPS: { name: string; sorts: string[]; open: boolean }[] = [
  { name: "The way of the glim", sorts: ["loop", "station"], open: true },
  { name: "The Great Caps", sorts: ["cap"], open: false },
  { name: "Places that make people stop", sorts: ["place"], open: false },
  { name: "Along the boughs", sorts: ["venue"], open: false },
];
const DISTRICT_NOTES = [293.66, 329.63, 392.0, 440.0, 493.88, 246.94, 220.0, 146.83, 587.33];
const COLOUR: Record<string, string> = { "white-gold": "#fff1b8", turquoise: "#5fe0d0", violet: "#a77be8", dark: "#3a3540" };

/** A picture's worth of time, also where the page has no pictures (a test, a hidden tab). */
const nextFrame = (f: (now: number) => void): number =>
  typeof requestAnimationFrame === "function" ? requestAnimationFrame(f) : (setTimeout(() => f(performance.now()), 16) as unknown as number);
const stopFrame = (n: number) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(n) : clearTimeout(n));

const hhmm = (h: number) => {
  const x = ((h % 24) + 24) % 24;
  return `${String(Math.floor(x)).padStart(2, "0")}:${String(Math.floor((x % 1) * 60)).padStart(2, "0")}`;
};

export function LabyView(props: {
  client: LabyClient;
  mount?: (canvas: HTMLCanvasElement, opts: SceneOpts) => LabyScene;
  initialTab?: LabyTab;
  onScene?: (s: LabyScene | null) => void;
}) {
  const { client } = props;
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<LabyScene | null>(null);
  const sound = useRef(new Sound());
  const [state, setState] = useState<LabyState | null>(null);
  const [fault, setFault] = useState("");
  const [drawFault, setDrawFault] = useState("");
  const [drawn, setDrawn] = useState(false);
  const [tab, setTab] = useState<LabyTab>(props.initialTab ?? "here");
  // On a phone the city comes first: the panel waits below until it is asked for.
  const [sheet, setSheet] = useState(() => typeof innerWidth !== "number" || innerWidth >= 600);
  // Narrow (labyrinth.css's 900 px) the panel is a sheet that slides out of view when closed; wide it is always in view,
  // so it is never inert there (after a ride on a wide screen it took no click and no key)
  const [narrow, setNarrow] = useState(() => typeof matchMedia === "function" && matchMedia(NARROW).matches);
  useEffect(() => {
    const m = typeof matchMedia === "function" ? matchMedia(NARROW) : null;
    if (!m?.addEventListener) return;
    const on = () => setNarrow(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  const [picked, setPicked] = useState<string | null>(null);
  const [mode, setMode] = useState<"city" | "outside" | "inside">("city");
  const [level, setLevel] = useState<number | "all">("all");
  const [inside, setInside] = useState<LabyInside | null>(null);
  const [hover, setHover] = useState<{ id: string; name: string; x: number; y: number; person?: boolean } | null>(null);
  /** somebody outdoors who was pressed: their words stay a while */
  const [teller, setTeller] = useState<{ name: string; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!teller) return;
    const t = setTimeout(() => setTeller(null), 9000);
    return () => clearTimeout(t);
  }, [teller]);
  /** the point that was pressed and became the middle: a ring shows which */
  const [mark, setMark] = useState<{ x: number; y: number; n: number } | null>(null);
  const tag = useRef<HTMLDivElement>(null);
  const [hour, setHour] = useState(11);
  const [follow, setFollow] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [riding, setRiding] = useState<LabyRide | null>(null);
  const [heard, setHeard] = useState(false);
  const [told, setTold] = useState("");
  const [word, setWord] = useState("");
  const [find, setFind] = useState("");
  const found = useMemo(() => {
    const w = find.trim().toLowerCase();
    if (w.length < 2) return [];
    const places = (state?.places ?? []).map((p) => ({ id: p.id, name: p.name, kind: p.sort === "loop" ? "the loop" : p.sort }));
    const known = new Set(places.map((p) => p.id));
    const all = [...places, ...(scene.current?.names() ?? []).filter((n) => !known.has(n.id))];
    return all.filter((n) => n.name.toLowerCase().includes(w)).slice(0, 30);
  }, [find, state?.places]);
  const turn = useRef(0);
  const stateRef = useRef<LabyState | null>(null);
  stateRef.current = state;

  // ── the city's state ──
  const fetchState = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const s = await client.state();
      if (mine === turn.current) {
        setState(s);
        setFault("");
      }
    } catch (e) {
      if (mine === turn.current) setFault(e instanceof Error ? e.message : String(e));
    }
  }, [client]);
  // The next look at the city starts POLL after the last one ended, never beside it (AUDIT-38): a slow answer is shown.
  // A look that has had no answer in LOOK_LIMIT is given up (its answer, if it comes, is not shown) and the next one
  // starts at once, so that one answer that never comes can't stop the page (AUDIT-43).
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    let limit: ReturnType<typeof setTimeout> | undefined;
    let live = true;
    const go = () => {
      let over = false;
      const next = () => {
        if (over || !live) return;
        over = true;
        clearTimeout(limit);
        t = setTimeout(go, POLL);
      };
      limit = setTimeout(() => {
        if (over || !live) return;
        over = true;
        turn.current++;
        setFault("Labyrinth is slow to answer; looking again.");
        go();
      }, LOOK_LIMIT);
      void fetchState().finally(next);
    };
    go();
    return () => {
      live = false;
      clearTimeout(t);
      clearTimeout(limit);
    };
  }, [fetchState]);
  const answered = useCallback((a: LabyAnswer) => {
    turn.current++;
    setState(a.state);
    setTold(a.text);
  }, []);

  // ── the drawing ──
  const pickedRef = useRef<string | null>(null);
  pickedRef.current = picked;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const select = useCallback((id: string | null, back = false) => {
    // the building already picked, picked again (a click on it, open or not): nothing changes (AUDIT-32, -39); chosen
    // again from the panel, the search or the chat, the eye goes back to it, wherever it has gone since
    if (id && id === pickedRef.current) {
      if (back) scene.current?.fly(id);
      return;
    }
    setPicked(id);
    setInside(null);
    setLevel("all");
    if (id) {
      setTab("here");
      setSheet(true);
      // while a building is open the next one opens in its place, as in every city; else it is flown to from outside
      if (modeRef.current === "inside" && scene.current?.inside(id)) return;
      setMode("outside");
      scene.current?.fly(id);
    }
  }, []);
  /** A building or place was pressed in the drawing: it is open there already, the page only tells of it. */
  const entered = useCallback((id: string, open: boolean) => {
    if (id !== pickedRef.current) setInside(null);
    setPicked(id);
    setLevel("all");
    setMode(open ? "inside" : "outside");
    setTab("here");
    // (a phone's sheet would lie over the rooms that were just opened)
    if (typeof matchMedia !== "function" || !matchMedia(NARROW).matches) setSheet(true);
  }, []);
  /** Back in the city: nothing is chosen any more. */
  const left = useCallback(() => {
    setMode("city");
    setPicked(null);
    setLevel("all");
  }, []);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const s = (props.mount ?? mountLaby)(c, {
      onPick: entered,
      // (a finger leaves the picture as it is lifted: whoever was tapped goes on telling)
      onHover: (h) => (h && setTeller(null), setHover(h)),
      onTell: (words, x, y) => setTeller(words === null ? null : { name: words, x, y }),
      onMark: (x, y) => setMark((m) => ({ x, y, n: (m?.n ?? 0) + 1 })),
      onLevel: setLevel,
      onBack: left,
      tag: () => tag.current?.getBoundingClientRect() ?? null,
      onReady: () => setDrawn(true),
      onRide: setRiding,
      onArrive: (id) => select(id),
      onWantHour: (h) => {
        setFollow(false);
        setHour(h);
      },
      onFail: setDrawFault,
      calm: calmNow(),
      hourNow: () => (stateRef.current ? (stateRef.current.light ?? stateRef.current.hour % 24) : null),
    });
    scene.current = s;
    props.onScene?.(s);
    return () => {
      s.dispose();
      scene.current = null;
      props.onScene?.(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reduced motion, asked for or let go while the page is open (AUDIT-35)
  useEffect(() => {
    const m = typeof matchMedia === "function" ? matchMedia(CALM) : null;
    if (!m?.addEventListener) return;
    const on = () => scene.current?.calm(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  // The forest's mood as the rules say, handed to the drawing (AUDIT-36)
  // the mood a person ordered, else the city's own (rain, mist, bloom, spores, moult, hush)
  const mood = state?.made.mood?.is ?? state?.mood ?? null;
  useEffect(() => {
    scene.current?.weather(mood);
  }, [mood]);

  // The hour of the picture: the city's own, an ordered light, or the one the person set.
  const cityHour = state ? (state.light ?? state.hour % 24) : 11;
  const shown = follow && !playing ? cityHour : hour;
  // The city's clock comes as a whole hour, once a minute: between two the picture goes on at the city's pace (learnt
  // from the hours seen, FIRST_PACE until then), never past the next whole hour, and when the next hour comes it
  // closes the gap in steps of a fifth of an hour at most, never in one jump (AUDIT-40). What the person sets, plays or
  // orders as light is shown at once.
  const clock = useRef<{ hour: number; at: number; pace: number } | null>(null);
  if (state && clock.current?.hour !== state.hour) {
    const now = nowMs();
    const was = clock.current;
    const gap = was && state.hour === was.hour + 1 ? now - was.at : 0;
    clock.current = { hour: state.hour, at: now, pace: gap > 20_000 && gap < 600_000 ? gap : (was?.pace ?? FIRST_PACE) };
  }
  const drawnHour = useRef<number | null>(null);
  const city = follow && !playing && state && state.light === null;
  useEffect(() => {
    const draw = (h: number) => {
      drawnHour.current = h;
      scene.current?.hour(h);
    };
    if (!city) {
      draw(shown);
      return;
    }
    // every picture (AUDIT-44): the people outdoors are placed from this hour, so it moves on each frame, by the
    // city's pace, and closes a gap at most CATCH_UP times that pace: an easy walk, never a hop or a jump
    // (a 16 ms timer, about a picture's time: it runs wherever timers do, also where frames are not drawn)
    let t: ReturnType<typeof setTimeout> | undefined;
    let last = nowMs();
    const frame = () => {
      const now = nowMs();
      const c = clock.current;
      const dt = Math.max(0, now - last);
      last = now;
      if (c) {
        const goal = (c.hour % 24) + Math.min(0.999, (now - c.at) / c.pace);
        const from = drawnHour.current;
        const d = from === null ? 0 : ((goal - from + 36) % 24) - 12;
        if (from === null || Math.abs(d) > 2) draw(goal % 24);
        else {
          const most = Math.max(1e-6, (dt / c.pace) * CATCH_UP);
          if (Math.abs(d) > 1e-6) draw((((from + Math.max(-most, Math.min(most, d))) % 24) + 24) % 24);
        }
      }
      t = setTimeout(frame, 16);
    };
    t = setTimeout(frame, 16);
    return () => clearTimeout(t);
  }, [city, shown]);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      // An hour in six seconds; the Kindling itself goes slower, so it can be seen.
      setHour((h) => {
        const k = state?.kindling;
        const slow = k && h >= k.from - 0.4 && h <= k.from + k.long ? 0.05 : 1 / 6;
        return (h + dt * slow) % 24;
      });
      raf = nextFrame(step);
    };
    raf = nextFrame(step);
    return () => stopFrame(raf);
  }, [playing, state?.kindling]);
  useEffect(() => {
    scene.current?.closed(state?.glim.closed ?? []);
  }, [state?.glim.closed]);

  // ── sound ──
  useEffect(() => {
    if (!heard) return;
    let raf = 0;
    const loop = () => {
      const s = scene.current;
      if (s) sound.current.hear(s.ear(), stateRef.current?.glim.hush ?? false);
      raf = nextFrame(loop);
    };
    raf = nextFrame(loop);
    return () => stopFrame(raf);
  }, [heard]);
  useEffect(() => () => sound.current.dispose(), []);

  // ── see inside ──
  useEffect(() => {
    if (!picked) return;
    let live = true;
    client.inside(picked).then(
      (x) => live && setInside(x),
      () => live && setInside(null),
    );
    return () => {
      live = false;
    };
  }, [client, picked, state?.hour]);
  const seeInside = () => {
    if (!picked) return;
    scene.current?.inside(picked);
    setMode("inside");
    setLevel("all");
  };
  const exterior = () => {
    scene.current?.exterior();
    setMode("outside");
    setLevel("all");
  };
  /** the first view of the whole city */
  const wholeCity = () => {
    scene.current?.overview();
    left();
  };
  /** out of the building, or off the ride: the city from near what was open (Escape does the same) */
  const back = () => {
    const riding_ = riding;
    scene.current?.back();
    if (!riding_) left();
  };
  // Escape goes back from anywhere on the page, as in every city; also when the button that had the focus is gone.
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      const at = e.target as Node | null;
      if (e.key !== "Escape" || e.defaultPrevented || (at !== document.body && !root.current?.contains(at))) return;
      if (scene.current?.back()) e.preventDefault();
    };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, []);
  const levels = useMemo(() => inside?.floors ?? [], [inside]);
  // After a pick from the panel its line is gone: the focus goes to the place's name, not to the page (AUDIT-33)
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (picked && typeof document !== "undefined" && (!document.activeElement || document.activeElement === document.body)) heading.current?.focus();
  }, [picked, inside]);
  const chooseLevel = (k: number | "all") => {
    setLevel(k);
    scene.current?.level(k);
  };
  const kindling = () => {
    const k = state?.kindling.from ?? 18.35;
    setFollow(false);
    setHour(k - 0.3);
    setPlaying(true);
    scene.current?.overview();
    setMode("city");
    // the whole view: the place's card closes with it, as Exterior's does
    setPicked(null);
  };
  const ride = (r: LabyRide | null) => {
    scene.current?.ride(r);
    // the ride goes through the city: what was open or chosen is left
    if (r) left();
    // the sheet makes room for the ride only where it is a sheet (a narrow screen); wide, the panel stays as it is
    if (r && narrow) setSheet(false);
  };

  const seen = useCallback((): LabySeen => {
    const floors =
      mode === "inside" && inside?.floors
        ? inside.floors.map((use, i) => ({
            name: `level ${i + 1}`,
            use,
            people: (inside.people ?? []).filter((p) => p.floor === i).map((p) => ({ name: p.name, does: p.does, out: p.out })),
          }))
        : [];
    return {
      what: mode === "inside" ? "inside" : picked ? "outside" : "city",
      id: picked ?? "",
      floor: level,
      floors,
      near: scene.current?.near() ?? [],
      light: shown,
      changes: stateRef.current?.changes ?? 0,
      from: riding,
    };
  }, [mode, inside, picked, level, shown, riding]);

  const piece = useCallback(
    (p: LabyPiece) => {
      if (p.t === "did") {
        void fetchState().then(() => setTimeout(() => void client.look(seen()).catch(() => {}), 900));
      }
      if (p.t === "show") {
        if (p.ride) ride(p.ride);
        else if (p.where === "kindling") kindling();
        else if (p.where === "city") wholeCity();
        else if (p.where) select(p.where, true);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fetchState, client, seen, select],
  );

  // Every order (a change, wait, run, reset) says what it did or why it failed, and only the newest one's answer is
  // shown: an older order's that comes after it is left out
  const asked = useRef(0);
  const tell = async (send: () => Promise<LabyAnswer>, then?: (a: LabyAnswer) => void) => {
    const mine = ++asked.current;
    try {
      const a = await send();
      if (mine !== asked.current) return;
      answered(a);
      then?.(a);
    } catch (e) {
      if (mine === asked.current) setTold(e instanceof Error ? e.message : String(e));
    }
  };
  const order = (o: Parameters<LabyClient["change"]>[0]) => tell(() => client.change(o));
  const act = (place: string, action: string, words?: string) => tell(() => client.act(place, action, words));

  const place = state?.places.find((p) => p.id === picked);
  /** A line of the record with its doer's name: a citizen's, or "You" for the person at the screen. */
  const named = (e: { told: string; who: string[] }) => {
    const who = e.who[0];
    const name = !who ? "Someone" : who === "you" ? "You" : (state?.people.find((p) => p.id === who)?.name ?? state?.visitors.find((v) => v.id === who)?.name ?? "Someone");
    return e.told.replace("{who}", name);
  };
  const name = place?.name ?? inside?.name ?? picked ?? "";
  const g = state?.glim;

  return (
    <div ref={root} className={`laby ${sheet ? "laby-sheet-open" : ""} laby-mood-${state?.mood ?? "clear"}`}>
      <div className="laby-stage">
        <canvas
          ref={canvas}
          className="laby-canvas"
          aria-label="Labyrinth, drawn. Drag to the side to turn, up and down to move, hold the space bar and drag to move every way, hold shift and drag up and down to look from higher or lower, press a building to go inside. Arrow keys move, Q and E turn, plus and minus go nearer and further, Page Up and Page Down change the floor, Escape goes back"
          tabIndex={0}
        />
        {!drawn && !drawFault && <div className="laby-growing">Growing the city…</div>}
        {drawFault && <div className="laby-growing">{drawFault}</div>}
        {(() => {
          const h = teller ? { ...teller, person: true } : hover;
          if (!h) return null;
          // Over a building: its name and the way in, over its top. The press goes to the drawing below, which knows.
          return h.person ? (
            <div className="laby-hover" style={{ left: h.x, top: h.y }} role="tooltip">
              {h.name}
            </div>
          ) : (
            <div ref={tag} className="laby-hover laby-way" style={{ left: h.x, top: h.y - 6 }} role="tooltip">
              <span>{h.name}</span>
              {"id" in h && !!scene.current?.floors(h.id).length && <b>See Inside</b>}
            </div>
          );
        })()}
        {mark && <i key={mark.n} className="laby-mark" style={{ left: mark.x, top: mark.y }} aria-hidden="true" />}
        {riding && (
          <button type="button" className="laby-stop" onClick={() => ride(null)}>
            Leave the ride: {RIDES.find((r) => r.id === riding)?.name ?? riding}
          </button>
        )}
      </div>

      <header className="laby-bar">
        <strong className="laby-title">{state?.name ?? "Labyrinth"}</strong>
        <span className="laby-clock" title={state?.words}>
          {state ? `${state.clock.replace(/, \d\d:\d\d$/, "")}, ${hhmm(shown)}` : "…"}
          {state?.glim.hush && <em className="laby-hush"> · the Hush</em>}
        </span>
        <label className="laby-time">
          <span className="laby-sr">Hour of the picture</span>
          <input
            type="range"
            min={0}
            max={24}
            step={0.05}
            value={shown}
            aria-label="Hour of the picture"
            onChange={(e) => {
              setFollow(false);
              setPlaying(false);
              setHour(Number(e.target.value));
            }}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            // Play goes on from the hour drawn, Pause stays where it is; Now goes back to the city
            if (!playing) {
              setHour(drawnHour.current ?? shown);
              setFollow(false);
            }
            setPlaying((p) => !p);
          }}
          aria-pressed={playing}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button type="button" onClick={kindling} className="laby-kindle">
          Kindling
        </button>
        {!follow && (
          <button type="button" onClick={() => (setFollow(true), setPlaying(false))}>
            Now
          </button>
        )}
        <button type="button" onClick={wholeCity}>
          Whole city
        </button>
        {mode !== "city" && (
          <button type="button" onClick={back}>
            Back to the city
          </button>
        )}
        <button type="button" onClick={exterior} disabled={mode !== "inside"}>
          Exterior
        </button>
        <button type="button" onClick={seeInside} disabled={!picked || mode === "inside"}>
          See Inside
        </button>
        <details className="laby-rides">
          <summary>Rides</summary>
          <ul>
            {RIDES.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => ride(r.id)} title={r.what}>
                  {r.name}
                </button>
              </li>
            ))}
          </ul>
        </details>
        <button
          type="button"
          aria-pressed={heard}
          onClick={() => {
            if (heard) sound.current.stop();
            else sound.current.start(DISTRICT_NOTES);
            setHeard(!heard);
          }}
        >
          {heard ? "Sound on" : "Sound off"}
        </button>
        <button type="button" className="laby-sheet-toggle" onClick={() => setSheet((x) => !x)} aria-expanded={sheet}>
          {sheet ? "Hide panel" : "Panel"}
        </button>
      </header>

      <div className="laby-turns" role="group" aria-label="View">
        {(
          [
            ["Zoom in", "+", () => scene.current?.zoom(1 / BUTTON.nearer)],
            ["Zoom out", "−", () => scene.current?.zoom(BUTTON.nearer)],
            ["Turn left", "⟲", () => scene.current?.turn(-BUTTON.turn, 0)],
            ["Turn right", "⟳", () => scene.current?.turn(BUTTON.turn, 0)],
            ["Look from higher", "↥", () => scene.current?.turn(0, BUTTON.lean)],
            ["Look from lower", "↧", () => scene.current?.turn(0, -BUTTON.lean)],
          ] as const
        ).map(([name, sign, go]) => (
          <button key={name} type="button" aria-label={name} title={name} onClick={go}>
            {sign}
          </button>
        ))}
      </div>

      {mode === "inside" && levels.length > 0 && (
        <nav className="laby-levels" aria-label="Levels">
          <button type="button" aria-pressed={level === "all"} onClick={() => chooseLevel("all")}>
            All floors
          </button>
          {levels.map((use, k) => (
            <button key={k} type="button" aria-pressed={level === k} onClick={() => chooseLevel(k)}>
              {k + 1}: {use}
            </button>
          ))}
        </nav>
      )}

      {/* a closed sheet (on a phone) takes no Tab and no reader (AUDIT-33) */}
      <aside className="laby-panel" aria-label="About the city" inert={narrow && !sheet}>
        <div className="laby-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
              {t.name}
            </button>
          ))}
        </div>
        {fault && <p className="laby-error">{fault}</p>}
        {told && (
          <p className="laby-told" role="status">
            {told}
          </p>
        )}
        <div className="laby-body">
          {tab === "here" && (
            <section>
              {!picked && (
                <>
                  <p>{state?.about}</p>
                  <p className="laby-quiet">{state?.words}</p>
                  <input
                    className="laby-search"
                    type="search"
                    aria-label="Find a place or home"
                    placeholder="Find a place or home…"
                    value={find}
                    onChange={(e) => setFind(e.target.value)}
                  />
                  {find.trim().length >= 2 ? (
                    <ul className="laby-list">
                      {found.map((n) => (
                        <li key={n.id}>
                          <button type="button" onClick={() => select(n.id, true)}>
                            {n.name}
                          </button>{" "}
                          <span className="laby-quiet">{n.kind}</span>
                        </li>
                      ))}
                      {!found.length && <li className="laby-quiet">Nothing of that name. You are not lost; you are being taken somewhere.</li>}
                    </ul>
                  ) : (
                    GROUPS.map((g) => {
                      const list = state?.places.filter((p) => g.sorts.includes(p.sort)) ?? [];
                      return list.length ? (
                        <details key={g.name} className="laby-group" open={g.open}>
                          <summary>
                            {g.name} <span className="laby-quiet">({list.length})</span>
                          </summary>
                          <ul className="laby-list">
                            {list.map((p) => (
                              <li key={p.id}>
                                <button type="button" onClick={() => select(p.id, true)}>
                                  {p.name}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : null;
                    })
                  )}
                </>
              )}
              {picked && (
                <>
                  <h2 ref={heading} tabIndex={-1}>{name}</h2>
                  {/* the card, who is here and what they do are the city's hour; say so when the picture shows another */}
                  {(!follow || playing) && Math.abs((((shown - cityHour + 36) % 24) - 12)) > 0.25 && (
                    <p className="laby-quiet">
                      Told as at the city's hour, {hhmm(cityHour)}; the picture shows {hhmm(shown)}.
                    </p>
                  )}
                  <p>{place?.what ?? inside?.what}</p>
                  {(place?.now ?? inside?.now) && <p className="laby-now">{place?.now ?? inside?.now}</p>}
                  {inside?.home && (
                    <p className="laby-quiet">
                      A {inside.kindred} home of {inside.home.people}, {inside.home.craft}s on the {inside.home.shift} shift.
                      Its cord: owes {inside.home.owes}, is owed {inside.home.owed}.
                    </p>
                  )}
                  {place?.actions.length ? (
                    <div className="laby-actions">
                      {place.actions.map((a) => (
                        <button key={a.id} type="button" title={a.what} onClick={() => void act(place.id, a.id, a.words ? word : undefined)}>
                          {a.name}
                        </button>
                      ))}
                      {place.actions.some((a) => a.words) && (
                        <input aria-label="Your words" value={word} maxLength={120} placeholder="Your words" onChange={(e) => setWord(e.target.value)} />
                      )}
                    </div>
                  ) : null}
                  {inside?.people && (
                    <>
                      <h3>Who is here</h3>
                      <ul className="laby-list">
                        {inside.people
                          .filter((p) => !p.out && (level === "all" || p.floor === level))
                          .map((p, i) => (
                            <li key={i}>
                              <b>{p.name}</b> ({p.age}), level {p.floor + 1}: {p.does}
                            </li>
                          ))}
                      </ul>
                    </>
                  )}
                  {inside?.crowd ? <p className="laby-quiet">About {inside.crowd} others are at work here.</p> : null}
                  {place?.past.length ? (
                    <>
                      <h3>Lately</h3>
                      <ul className="laby-list">
                        {[...new Map(place.past.map((e) => [named(e), e])).entries()].slice(0, 5).map(([line, e]) => (
                          <li key={e.id}>{line}</li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                </>
              )}
            </section>
          )}
          {tab === "glim" && g && (
            <section>
              <p className={g.loop ? "laby-ok" : "laby-error"}>
                {g.loop ? "The loop is whole." : "The loop is broken somewhere."} Last pour {g.pour}, meeting {g.met} of a
                hundred of the need. Roots {g.roots}, root mouths {g.mouths}, lifts {g.lift}.
              </p>
              <ul className="laby-links">
                {LINKS.map((l) => {
                  const closed = g.closed.includes(l.id);
                  const power = g.power[l.id];
                  return (
                    <li key={l.id} className={closed ? "laby-closed" : ""}>
                      <span className="laby-dot" style={{ background: COLOUR[g.colour[l.id] ?? "white-gold"] ?? "#fff1b8" }} />
                      <span className="laby-link-name">{l.name}</span>
                      {power !== undefined && (
                        <meter min={0} max={100} value={power} aria-label={`${l.name} glim`}>
                          {power}
                        </meter>
                      )}
                      <button type="button" onClick={() => void order({ do: closed ? "open" : "close", what: l.id })}>
                        {closed ? "Open" : "Close"}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="laby-orders">
                <label>
                  Mood
                  <select aria-label="Mood of the forest" value={state?.made.mood?.is ?? "own"} onChange={(e) => void order({ do: "mood", mood: e.target.value, hours: "12" })}>
                    {MOODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" onClick={() => void order({ do: "undo" })} disabled={!state?.made.log.length}>
                  Undo
                </button>
                {g.closed.length > 0 && (
                  <button type="button" onClick={() => void order({ do: "open", what: "all" })}>
                    Open all
                  </button>
                )}
              </div>
            </section>
          )}
          {tab === "city" && state && (
            <section>
              <p>{state.words}</p>
              <p className="laby-quiet">
                {state.trade.people} people in {state.trade.homes} homes. {state.trade.knots} knots tied between their cords. The
                Asking says yes {state.trade.asking} times in a hundred.
              </p>
              <table className="laby-stores">
                <tbody>
                  {Object.entries(state.trade.stores).map(([k, n]) => (
                    <tr key={k}>
                      <th>{k}</th>
                      <td>{n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <h3>Coming</h3>
              <ul className="laby-list">
                {state.coming.map((c) => (
                  <li key={c.in}>
                    In {c.in} hours: {c.sky}
                    {c.moods.length ? `, ${c.moods.join(", ")}` : ""}
                  </li>
                ))}
              </ul>
              <div className="laby-orders">
                {[1, 6, 24].map((h) => (
                  <button key={h} type="button" onClick={() => void tell(() => client.wait(h))}>
                    Wait {h === 24 ? "a day" : `${h} h`}
                  </button>
                ))}
                <button type="button" onClick={() => void tell(() => client.run(!state.running))}>
                  {state.running ? "Stop the clock" : "Start the clock"}
                </button>
                <button type="button" onClick={() => void tell(() => client.reset(), wholeCity)}>
                  Begin again
                </button>
              </div>
              <h3>News</h3>
              <ul className="laby-list">
                {state.news.slice(0, 12).map((n) => (
                  <li key={n.id}>
                    {hhmm(n.hour)} {named(n)}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {tab === "people" && state && (
            <section>
              <ul className="laby-list">
                {state.people.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => select(p.at, true)}>
                      {p.name}
                    </button>{" "}
                    <span className="laby-quiet">
                      {p.kindred} {p.craft}, {p.shift} shift: {p.doing}. Cord: owes {p.cord.owes}, owed {p.cord.owed}. Grudge:{" "}
                      {p.grudge}.
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {/* kept while other tabs are open, so an answer that is being written isn't lost */}
          <div hidden={tab !== "chat"}>
            <LabyChat client={client} seen={seen} onPiece={piece} />
          </div>
        </div>
      </aside>
    </div>
  );
}

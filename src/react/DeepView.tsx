/**
 * The underground city as a page: an iron panel on the left with all there is to know, the city beside it, and a
 * short row of switches under it. High Skerry's page can do the same; this one is built the other way round.
 */
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  DeepFloor,
  DeepHandle,
  DeepRide,
  DeepTarget,
  Said,
} from "../deep/mount";
import type { DeepClient, DeepInside, DeepState } from "../deep/types";
import type { FirstPerson } from "../deep/views";
import { ChatBar, ChatTab, useDeepChat } from "./DeepChat";
import {
  deepClock,
  sentence,
  DOING,
  Houses,
  MOODS,
  News,
  PART,
  People,
  Places,
  Visitors,
  type Deep,
  type DeepTab,
} from "./DeepTabs";
import { Boundary, messageOf } from "./town";
import { Button, cx, RootContext } from "./ui";

const TABS: [DeepTab, string][] = [
  ["places", "Places"],
  ["houses", "Houses"],
  ["people", "People"],
  ["visitors", "Visitors"],
  ["news", "News"],
  ["chat", "Chat"],
];
const KIND = {
  places: "place",
  houses: "building",
  people: "person",
  visitors: "agent",
} as const;
const TAB: Record<DeepTarget["kind"], DeepTab> = {
  place: "places",
  building: "houses",
  person: "people",
  agent: "visitors",
};
/** The light to see it in. The first is the city's own hour. */
const LIGHTS: [string, number | null][] = [
  ["City time", null],
  ["Noon", 12.5],
  ["Evening", 18.6],
  ["Night", 1],
];
/** To see the city with one's own eyes. */
const RIDES: [FirstPerson, string, string][] = [
  ["lava", "Follow the lava", "From the fall to the bed, past what it drives."],
  ["ship", "Airship", "Down the hole, round the fall and in to the dock."],
  ["cart", "Ore wagon", "Over a bridge to the mountain and back."],
  ["lift", "Lift", "Up past the houses, and a slow look round."],
];
const FROM: Record<FirstPerson, string> = {
  lava: "the way of the lava",
  ship: "the airship",
  cart: "the ore wagon",
  lift: "the lift",
};
const NARROW = 820;
type Sheet = "low" | "half" | "full";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface DeepViewProps {
  client: DeepClient;
  /** back to where one came from, and what that is called */
  onLeave?: () => void;
  leave?: string;
  initialTab?: DeepTab;
  /** for checks: the drawing */
  onDeep?: (deep: DeepHandle | null) => void;
}

export function DeepView(p: DeepViewProps) {
  return (
    <Boundary
      fallback={(retry) => (
        <div className="tv-root dp-root tv-lost">
          <div className="tv-empty dp-lost" role="alert">
            <h2 className="tv-h2">The underground city can't be shown.</h2>
            <p>Nothing in it is lost.</p>
            <div className="tv-row tv-wrap">
              <Button look="main" onClick={retry}>
                Try again
              </Button>
              {p.onLeave && (
                <Button onClick={p.onLeave}>{p.leave ?? "Leave"}</Button>
              )}
            </div>
          </div>
        </div>
      )}
    >
      <Page {...p} />
    </Boundary>
  );
}

function Page({ client, onLeave, leave, initialTab, onDeep }: DeepViewProps) {
  const [s, setS] = useState<DeepState | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<DeepTab>(initialTab ?? "places");
  const [id, setId] = useState<string | null>(null);
  const [box, setBox] = useState<[number, number]>([1280, 800]);
  const [stageBox, setStageBox] = useState<[number, number]>([900, 800]);
  const [sheet, setSheet] = useState<Sheet>("half");
  const [names, setNames] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [from, setFrom] = useState<FirstPerson | null>(null);
  const [ride, setRide] = useState<DeepRide | null>(null);
  const [menu, setMenu] = useState(false);
  const [wide, setWide] = useState(false); // the picture has all of the screen
  const [alone, setAlone] = useState<string | null>(null);
  const [within, setWithin] = useState(false);
  const [[floors, floor], setStoreys] = useState<[DeepFloor[], number | "all"]>(
    [[], "all"],
  );
  const [tied, setTied] = useState<DeepInside | null>(null);
  const [lost, setLost] = useState(false); // who is inside couldn't be asked
  const [lit, setLit] = useState(0);
  const [drawn, setDrawn] = useState<"" | "yes" | "no" | "failed" | "away">("");
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState(""); // what was looked for among the houses
  const [toast, setToast] = useState<{
    text: string;
    bad: boolean;
    n: number;
  } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const deep = useRef<DeepHandle | null>(null);
  const uid = useId();

  // ---------------------------------------------------------- what the city says
  const turn = useRef(0); // goes up when somebody does something
  const polls = useRef([0, 0]); // the last one asked, and the last one answered
  const refresh = useCallback(async () => {
    const was = turn.current;
    const n = ++polls.current[0];
    try {
      const now = await client.state();
      // Asked before something was done, it may be how the city was before that.
      if (was !== turn.current || n < polls.current[1]) return;
      polls.current[1] = n;
      setS(now);
      setError("");
    } catch (e) {
      if (was === turn.current) setError(messageOf(e));
    }
  }, [client]);
  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), 15_000);
    return () => clearInterval(t);
  }, [refresh]);

  // ---------------------------------------------------------- how it is laid out
  const [w] = box;
  const narrow = w < NARROW;
  // On a phone the city comes first: the panel stays low and the names off until asked for.
  useEffect(() => {
    setSheet(narrow ? "low" : "half");
    setNames(!narrow);
  }, [narrow]);
  useEffect(() => deep.current?.setNames(names), [names]);
  const stairs = within && floors.length > 1; // there is a floor to choose
  const steps = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const [list, on] = [
      steps.current,
      steps.current?.querySelector<HTMLElement>('[aria-pressed="true"]'),
    ];
    if (!list || !on) return;
    list.scrollTo?.({
      top: on.offsetTop - (list.clientHeight - on.offsetHeight) / 2,
      left: on.offsetLeft - (list.clientWidth - on.offsetWidth) / 2,
      behavior: calm() ? "auto" : "smooth",
    });
  }, [floor, stairs]);
  const panelW = Math.min(384, Math.round(w * 0.3) + 60);
  const high = stageBox[1];
  const SHEET: Record<Sheet, number> = {
    low: 98,
    half: Math.round(Math.max(190, high * 0.56)),
    full: Math.round(high * 0.95),
  };
  const down = narrow && !wide ? SHEET[sheet === "full" ? "half" : sheet] : 0;
  // All of the building is within the picture, and not behind the floors or the switches.
  const inset = useMemo(
    () => ({
      left: 0,
      right: stairs && !narrow ? 188 : 0,
      top: 8,
      bottom: narrow ? down : 66,
    }),
    [narrow, down, stairs],
  );
  const covered = useRef(inset);
  covered.current = inset;
  useEffect(() => deep.current?.setInset(inset), [inset]);
  useEffect(() => {
    const [a, b] = [root.current, stage.current];
    if (!a || !b) return;
    const size = () => {
      if (a.clientWidth) setBox([a.clientWidth, a.clientHeight]);
      if (b.clientWidth) setStageBox([b.clientWidth, b.clientHeight]);
    };
    const o = new ResizeObserver(size);
    o.observe(a);
    o.observe(b);
    size();
    return () => o.disconnect();
  }, []);
  /** The picture alone. Where the browser has a full screen of its own, that too. */
  const widen = (to: boolean) => {
    setWide(to);
    setMenu(false);
    if (to) void root.current?.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement)
      void document.exitFullscreen().catch(() => {});
    canvas.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    const back = () => !document.fullscreenElement && setWide(false);
    document.addEventListener("fullscreenchange", back);
    return () => document.removeEventListener("fullscreenchange", back);
  }, []);

  // ---------------------------------------------------------- going somewhere
  // What was pressed may be gone with the list it was in, so the new page gets the focus.
  const jump = useRef(false);
  useEffect(() => {
    if (!jump.current) return;
    jump.current = false;
    const to = body.current?.querySelector<HTMLElement>("h2.tv-h2");
    if (to) to.tabIndex = -1;
    (to ?? body.current)?.focus({ preventScroll: true });
  }, [tab, id]);
  const open = useCallback((to: DeepTab, who: string | null) => {
    jump.current = !!body.current?.contains(document.activeElement);
    setTab(to);
    setId(who);
    setMenu(false);
    setSheet((x) => (x === "low" ? "half" : x));
    body.current?.scrollTo?.(0, 0);
    if (!who || !(to in KIND) || who.startsWith(PART) || who === DOING) return;
    const target: DeepTarget = { kind: KIND[to as keyof typeof KIND], id: who };
    deep.current?.select(target);
    deep.current?.focus(target);
  }, []);

  // ---------------------------------------------------------- the drawing
  const ready = !!s;
  const talking = useRef(false);
  talking.current = tab === "chat";
  const shown = useRef(names);
  shown.current = names;
  const latest = useRef(s);
  latest.current = s;
  const tell = useRef(onDeep);
  tell.current = onDeep;
  useEffect(() => {
    if (!ready || !canvas.current || !over.current) return;
    let [gone, h]: [boolean, DeepHandle | null] = [false, null];
    const [on, top] = [canvas.current, over.current];
    // The drawing is big, so it is only fetched when somebody comes down here.
    let why: "failed" | "away" = "failed";
    const start = async () => {
      const { mountDeep } = await import("../deep/mount").catch((e) => {
        why = "away";
        throw e;
      });
      if (gone) return;
      const to = (t: DeepTarget) => {
        // Whoever is talking about a building goes on talking in the next.
        if (talking.current) return false;
        setTab(TAB[t.kind]);
        setId(t.id);
        body.current?.scrollTo?.(0, 0);
        return true;
      };
      h = mountDeep(on, latest.current!, {
        overlay: top,
        inset: covered.current,
        onView: (x) => {
          setFrom(x);
          setMenu(false);
          if (x !== "lava") setRide(null);
        },
        onRide: setRide,
        onAlone: (x) => {
          setAlone(x);
          setWithin(!!x); // one goes in at once; its outside is one press away
          // On a phone the building needs the room that the panel has.
          if (x) setSheet((y) => (y === "half" ? "low" : y));
        },
        onFloors: (list, now) => setStoreys([list, now]),
        onSelect: (t) => {
          if (to(t)) setSheet((x) => (x === "low" ? "half" : x));
        },
        onSee: (t) => void to(t),
        onPlayed: () => setPlaying(false),
      });
      h?.setNames(shown.current);
      setDrawn(h ? "yes" : "no");
      deep.current = h;
      tell.current?.(h);
    };
    start().catch((e) => {
      console.error(e);
      if (!gone) setDrawn(why);
      // Whatever was begun goes with its canvas.
      on.getContext("webgl2")
        ?.getExtension?.("WEBGL_lose_context")
        ?.loseContext();
    });
    return () => {
      gone = true;
      setAlone(null);
      setWithin(false);
      setStoreys([[], "all"]);
      setFrom(null);
      setRide(null);
      h?.destroy();
      deep.current = null;
      tell.current?.(null);
    };
  }, [ready, tries]);
  useEffect(() => {
    if (s) deep.current?.setState(s);
  }, [s]);

  // Who has a tie to the house or place that is open. It is asked again as the city lives on.
  const page =
    (tab === "places" && id !== DOING) ||
    (tab === "houses" && !id?.startsWith(PART))
      ? id
      : null;
  const subject = alone ?? page;
  const now = useRef({ subject, client });
  now.current = { subject, client };
  useEffect(() => setLost(false), [subject]);
  const asks = useRef([0, 0]); // as with `polls`
  useEffect(() => {
    if (!subject || !s) return;
    const n = ++asks.current[0];
    // A slow answer still counts when the city has moved on since, but not one from before the last.
    const late = () =>
      now.current.subject !== subject ||
      now.current.client !== client ||
      n < asks.current[1];
    client.inside(subject).then(
      (x) => {
        if (late()) return;
        asks.current[1] = n;
        setTied(x);
        setLost(false);
      },
      () => late() || setLost(true),
    );
  }, [client, subject, s]);
  const about = tied?.id === subject ? tied : null;
  useEffect(() => {
    if (!alone) return;
    const known = tied?.id === alone ? tied : null;
    // Its rooms are made while one still looks at the outside.
    if (known) deep.current?.prepare(known);
    if (!within || known) deep.current?.inside(within ? known : null);
  }, [alone, within, tied]);

  // ---------------------------------------------------------- doing something
  const say = (text: string, bad: boolean) =>
    setToast((t) => ({ text, bad, n: (t?.n ?? 0) + 1 }));
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.bad ? 8000 : 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const run = async (
    work: () => ReturnType<DeepClient["act"]>,
  ): Promise<boolean> => {
    setBusy(true);
    turn.current++;
    try {
      const r = await work();
      setS(r.state);
      setError("");
      say(r.text, !r.ok);
      return r.ok;
    } catch (e) {
      say(messageOf(e), true);
      return false;
    } finally {
      turn.current++;
      setBusy(false);
    }
  };
  const chat = useDeepChat({
    client,
    seen: () => deep.current?.seen() ?? null,
    shot: (much) => deep.current?.shot(much) ?? "",
    changed: async () => {
      turn.current++; // whatever was asked before knows nothing of it
      await refresh();
      // A moment for its rooms to be made again.
      await new Promise((r) => setTimeout(r, 900));
    },
  });
  // The light somebody asked for stays until they ask for another.
  const asked = s?.made?.light ?? null;
  useEffect(() => {
    setLit(0);
    deep.current?.setHour(asked);
  }, [asked, drawn]);
  const lightNow =
    !lit && asked !== null
      ? `As at ${[(Math.round(asked * 60) / 60) % 24, Math.round(asked * 60) % 60].map((x) => String(Math.floor(x)).padStart(2, "0")).join(":")}`
      : LIGHTS[lit][0];

  // The button that led somewhere else is gone there, and the keys go on in the picture.
  const led = useRef(false);
  useEffect(() => {
    if (led.current && document.activeElement === document.body)
      canvas.current?.focus({ preventScroll: true });
    led.current = !!(alone || from);
  }, [alone, from, stairs]);

  const placeOf = (x: string) =>
    s?.places.find((p) => p.id === x)?.name ?? s?.names[x] ?? x;
  const closed = s?.mood === "closed";
  const go = (to: FirstPerson | null) => {
    setMenu(false);
    if (to === "ship" && closed) return;
    // On a phone there is one thing to look at now.
    if (to) setSheet((x) => (narrow && x !== "low" ? "low" : x));
    deep.current?.view(to);
  };
  const view: Deep | null = s && {
    s,
    busy,
    tour: !!client.tour,
    drawn: drawn === "yes",
    names: (x) =>
      x === "you"
        ? "You"
        : (s.people.find((p) => p.id === x)?.name ??
          s.visitors.find((v) => v.id === x)?.name ??
          x),
    place: placeOf,
    open,
    go: (x) => open(s.places.some((p) => p.id === x) ? "places" : "houses", x),
    act: (place, action, item) => run(() => client.act(place, action, item)),
    ride: go,
    alone,
    within,
    tied: about,
    lost,
    floors: alone === subject ? floors : [],
    show: (x, inside) => {
      if (alone !== x && !deep.current?.alone(x)) return;
      setWithin(inside);
    },
    play: (t) => {
      const lines: Said[] = t.lines.map((l) => ({
        who: l.who,
        name: view!.names(l.who),
        text: l.text,
        note: l.stock
          ? "A set answer: the model's own couldn't be used"
          : undefined,
      }));
      if (!deep.current?.play(t.place, lines)) return;
      setPlaying(true);
      setSheet((x) => (x === "full" ? "half" : x));
    },
  };
  // A recording has nobody to talk to, and neither has a city without a Snippbot.
  const tabs = chat.state?.on ? TABS : TABS.filter((x) => x[0] !== "chat");
  const aloneName = alone ? (about?.name ?? placeOf(alone)) : "";
  const standing = alone
    ? `${aloneName}${
        !within
          ? ", from outside"
          : floors.length < 2
            ? ""
            : floor === "all"
              ? `, all ${floors.length} floors`
              : `, floor ${floor + 1}`
      }`
    : from
      ? `${FROM[from]}'s view`
      : "the whole city";
  const arrow = (e: React.KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const to =
      (tabs.findIndex((x) => x[0] === tab) + by + tabs.length) % tabs.length;
    open(tabs[to][0], null);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
  };

  // ---------------------------------------------------------- the parts of the page
  const mood = s && (MOODS[s.mood] ?? MOODS.calm);
  const plaque = (
    <header className="dp-plaque">
      <div className="dp-title">
        <h1 className="tv-h1">{s?.name ?? "Under the mountain"}</h1>
        <time>{s ? deepClock(s.hour) : "\u00a0"}</time>
      </div>
      {mood && (
        <p className={cx("dp-mood", s.mood !== "calm" && "dp-mood-bad")}>
          <i aria-hidden="true" />
          <b>{mood[0]}</b>
          {!narrow && <span>{mood[1]}</span>}
        </p>
      )}
      {s && (
        <div className="tv-row dp-time">
          <Button
            look="small"
            busy={busy}
            label="Let an hour pass"
            onClick={() => void run(() => client.wait(1))}
          >
            {narrow ? "+1 hour" : "Let an hour pass"}
          </Button>
          {client.run && (
            <Button
              look="small"
              pressed={s.running}
              busy={busy}
              label="Time runs by itself"
              onClick={() => void run(() => client.run!(!s.running))}
            >
              {narrow ? "Time runs" : "Time runs by itself"}
            </Button>
          )}
          {onLeave && (
            <Button look="small" onClick={onLeave}>
              {leave ?? "Leave"}
            </Button>
          )}
        </div>
      )}
    </header>
  );
  const dock = s && drawn === "yes" && (
    <nav className="dp-dock" aria-label="What to look at">
      {playing && (
        <Button look="main" onClick={() => deep.current?.stop()}>
          End talk
        </Button>
      )}
      {alone ? (
        <>
          <Button look="main" onClick={() => deep.current?.alone(null)}>
            Back to the city
          </Button>
          <Button onClick={() => setWithin(!within)}>
            {within ? "Exterior" : "See Inside"}
          </Button>
          <span className="dp-here" role="status">
            <b>{aloneName}</b>
            <span>
              {!within
                ? "Its outside."
                : about
                  ? `${(about.ties ?? about.people.length) === 1 ? "1 person has" : `${about.ties ?? about.people.length} people have`} a tie to it.${about.people.some((x) => !x.here) ? " Pale ones are out." : ""}`
                  : lost
                    ? "The city didn't say who is inside. Trying again."
                    : "Opening the door."}
            </span>
          </span>
        </>
      ) : (
        <>
          {from ? (
            <Button look="main" onClick={() => go(null)}>
              Back to the city
            </Button>
          ) : (
            <Button onClick={() => deep.current?.focus("city")}>
              Whole city
            </Button>
          )}
          <button
            type="button"
            className="tv-btn"
            aria-expanded={menu}
            aria-controls={`${uid}-rides`}
            onClick={() => setMenu(!menu)}
          >
            Rides
          </button>
          <Button
            label={`Light: ${lightNow}. Change it`}
            onClick={() => {
              const n = (lit + 1) % LIGHTS.length;
              setLit(n);
              deep.current?.setHour(LIGHTS[n][1] ?? asked);
            }}
          >
            {lightNow}
          </Button>
          {from !== "lava" && (
            <Button pressed={names} onClick={() => setNames(!names)}>
              Names
            </Button>
          )}
        </>
      )}
      <span className="dp-turns" role="group" aria-label="View">
        {(
          [
            ["Zoom in", "+", () => deep.current?.zoomBy(1.35)],
            ["Zoom out", "−", () => deep.current?.zoomBy(1 / 1.35)],
            ["Turn left", "⟲", () => deep.current?.turnBy(-0.22)],
            ["Turn right", "⟳", () => deep.current?.turnBy(0.22)],
            ["Look from higher", "↥", () => deep.current?.tiltBy(0.15)],
            ["Look from lower", "↧", () => deep.current?.tiltBy(-0.15)],
            [
              wide ? "Show the panel" : "Full screen",
              wide ? "⤡" : "⤢",
              () => widen(!wide),
            ],
          ] as const
        )
          .filter(([name]) => !narrow || !/^(Zoom|Turn) /.test(name))
          .map(([name, sign, act]) => (
            <button
              key={sign}
              type="button"
              aria-label={name}
              title={name}
              onClick={act}
            >
              {sign}
            </button>
          ))}
      </span>
    </nav>
  );
  const storeyList = stairs && (
    <div ref={steps} className="dp-floors" role="group" aria-label="Floors">
      <button
        type="button"
        aria-pressed={floor === "all"}
        onClick={() => deep.current?.floor("all")}
      >
        <b>All {floors.length} floors</b>
      </button>
      {floors
        .map((x, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={floor === i}
            onClick={() => deep.current?.floor(i)}
          >
            <b>{x.name}</b>
            <span>
              {x.use}
              {!!x.people.length &&
                `, ${x.people.length === 1 ? "1 person" : `${x.people.length} people`}`}
            </span>
          </button>
        ))
        // The highest is on top, as in the house. On a phone one goes up to the right.
        .sort((a, b) => (narrow ? 0 : Number(b.key) - Number(a.key)))}
    </div>
  );
  const at = ride?.stop;
  const contraption = at && at !== "bed" ? s?.machines[at] : undefined;
  const caption = from === "lava" && ride && s && (
    <section className="dp-ride" aria-label="The way of the lava">
      <div aria-live="polite">
        <h2 className="tv-h2">
          {at === "bed" ? "The bed" : placeOf(at!)}{" "}
          <small>
            {ride.here ? "" : "Next, "}
            {ride.nth + 1} of {ride.many}
          </small>
        </h2>
        {at === "bed" ? (
          <p>
            Here all of it ends, after doing a day's work for the city. The
            mountain sends it up again, and nobody has asked how.
          </p>
        ) : (
          <>
            <p>{s.places.find((p) => p.id === at)?.what}</p>
            {contraption && (
              <p className={contraption.runs ? "dp-powers" : "dp-bad"}>
                {contraption.runs ? "Its job: " : "It stands still. Undone: "}
                {sentence(contraption.job)}
              </p>
            )}
          </>
        )}
      </div>
      <div className="tv-row tv-wrap">
        <Button
          disabled={ride.nth === 0}
          onClick={() => deep.current?.ride("back")}
        >
          Back
        </Button>
        {!ride.done && !calm() && (
          <Button
            look="main"
            onClick={() => deep.current?.ride(ride.paused ? "go" : "pause")}
          >
            {ride.paused ? "Go on" : "Pause"}
          </Button>
        )}
        <Button
          disabled={ride.nth === ride.many - 1}
          onClick={() => deep.current?.ride("next")}
        >
          Skip
        </Button>
        {at && at !== "bed" && (
          <Button
            label={`Open ${placeOf(at)}`}
            onClick={() => {
              setTab("places");
              setId(at);
              deep.current?.alone(at);
            }}
          >
            Open
          </Button>
        )}
      </div>
    </section>
  );
  const rides = menu && !alone && (
    <div
      id={`${uid}-rides`}
      className="dp-menu"
      role="group"
      aria-label="Rides"
    >
      {RIDES.map(([x, label, what]) => {
        const off = x === "ship" && closed;
        return (
          <button
            key={x}
            type="button"
            aria-pressed={from === x}
            aria-disabled={off || undefined}
            onClick={() => go(from === x ? null : x)}
          >
            <b>{label}</b>
            <span>{off ? "The hole is closed, so nothing flies." : what}</span>
          </button>
        );
      })}
    </div>
  );
  const panel = (
    <aside className="dp-panel" aria-label="About the city" hidden={wide}>
      {narrow ? (
        <div className="dp-grab">
          <button
            type="button"
            aria-label="Make the panel bigger"
            disabled={sheet === "full"}
            onClick={() => setSheet(sheet === "low" ? "half" : "full")}
          >
            ▲
          </button>
          <button
            type="button"
            aria-label="Make the panel smaller"
            disabled={sheet === "low"}
            onClick={() => setSheet(sheet === "full" ? "half" : "low")}
          >
            ▼
          </button>
        </div>
      ) : (
        plaque
      )}
      <div
        className="dp-tabs"
        role="tablist"
        aria-label="The city"
        onKeyDown={arrow}
      >
        {tabs.map(([x, label]) => (
          <button
            key={x}
            type="button"
            role="tab"
            id={`${uid}-${x}`}
            aria-selected={tab === x}
            aria-controls={`${uid}-panel`}
            tabIndex={tab === x ? 0 : -1}
            disabled={!s}
            onClick={() => open(x, null)}
          >
            {label}
          </button>
        ))}
      </div>
      {s && error && (
        <p className="tv-banner" role="status">
          {error} This is how it was a moment ago. Trying again.
        </p>
      )}
      <div
        ref={body}
        className="tv-body dp-body"
        role="tabpanel"
        id={`${uid}-panel`}
        aria-labelledby={`${uid}-${tab}`}
        tabIndex={-1}
      >
        {view ? (
          <>
            {tab === "places" && <Places v={view} id={id} />}
            {tab === "houses" && (
              <Houses v={view} id={id} words={words} look={setWords} />
            )}
            {tab === "people" && <People v={view} id={id} />}
            {tab === "visitors" && <Visitors v={view} id={id} />}
            {tab === "chat" && (
              <ChatTab
                chat={chat}
                made={s!.made}
                busy={busy}
                undo={() => void run(() => client.change!({ do: "undo" }))}
                clock={deepClock}
              />
            )}
            {tab === "news" && (
              <News
                v={view}
                reset={() => void run(() => client.reset()).then(chat.load)}
              />
            )}
          </>
        ) : error ? (
          <div className="tv-empty" role="alert">
            <h2 className="tv-h2">The city didn't open</h2>
            <p>{error} This page tries again by itself.</p>
            <Button look="main" onClick={() => void refresh()}>
              Try again
            </Button>
          </div>
        ) : (
          <p className="tv-empty" role="status">
            Going down.
          </p>
        )}
      </div>
      {s && chat.state?.on && !(narrow && sheet === "low") && (
        <ChatBar
          chat={chat}
          where={standing}
          open={() => {
            setTab("chat");
            setSheet((x) => (x === "low" ? "half" : x));
          }}
        />
      )}
    </aside>
  );
  return (
    <RootContext.Provider value={root}>
      <div
        ref={root}
        className={cx(
          "tv-root dp-root",
          narrow && "tv-narrow dp-narrow",
          wide && "dp-wide",
        )}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || e.defaultPrevented) return;
          if (menu) setMenu(false);
          else if (alone) deep.current?.alone(null);
          else if (from) deep.current?.view(null);
          else if (wide) widen(false);
        }}
        style={
          {
            "--dp-panel": `${panelW}px`,
            "--dp-sheet": `${SHEET[sheet]}px`,
            "--dp-down": `${down}px`,
          } as React.CSSProperties
        }
      >
        {narrow && !wide && plaque}
        {narrow && dock}
        {narrow && storeyList}
        {!narrow && panel}
        <div className="dp-stage" ref={stage}>
          <canvas
            key={tries}
            ref={canvas}
            className="tv-canvas dp-canvas"
            tabIndex={drawn === "yes" ? 0 : -1}
            role={drawn === "yes" ? "application" : undefined}
            aria-hidden={drawn !== "yes"}
            aria-label={`A drawing of ${s?.name ?? "the city under the mountain"}. Drag sideways to turn, up or down to move, Shift-drag to tilt, hold the space bar and drag to pan, press something to go inside it. Arrow keys move, plus and minus zoom, Q and E turn, Enter goes inside what is in the middle, Escape goes back. Everything here is also in the panel.`}
          />
          <div ref={over} className="tv-over" />
          {s && drawn !== "yes" && (
            <div className="tv-wait" role="status">
              {drawn === "failed" || drawn === "away"
                ? "The drawing of the city didn't load. Everything in it is still in the panel."
                : drawn
                  ? "This browser can't draw the city in 3D. Everything in it is still in the panel."
                  : "Lighting the lamps…"}
              {/* A browser remembers a part that didn't arrive: only a fresh page asks for it again. */}
              {drawn === "away" && (
                <Button look="main" onClick={() => location.reload()}>
                  Load the page again
                </Button>
              )}
              {drawn === "failed" && (
                <Button
                  look="main"
                  onClick={() => {
                    setDrawn("");
                    setTries((n) => n + 1);
                  }}
                >
                  Try again
                </Button>
              )}
            </div>
          )}
          <div className="dp-low">
            {rides}
            {!menu && caption}
            {!narrow && dock}
          </div>
          {!narrow && storeyList}
          {narrow && panel}
          <div className="tv-toasts dp-toasts" role="status" aria-live="polite">
            {toast && (
              <p
                key={toast.n}
                className={cx("dp-toast", toast.bad && "dp-toast-bad")}
              >
                {toast.text}
              </p>
            )}
          </div>
        </div>
      </div>
    </RootContext.Provider>
  );
}

/** The floating city as a page: the city, a header, a panel with four tabs, and the way back down. */
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Building } from "../sky/register";
import type { Said, SkyFloor, SkyHandle, SkyTarget } from "../sky/mount";
import type { FirstPerson } from "../sky/views";
import { warmCrowd } from "../sky/folk/crowd-engine";
import type {
  SkyAction,
  SkyBusiness,
  SkyClient,
  SkyEvent,
  SkyInside,
  SkyMoment,
  SkyPerson,
  SkyState,
  SkyTalk,
  SkyTied,
  SkyVisitor,
  SkyWeather,
} from "../sky/types";
import { ChatBar, ChatTab, useSkyChat } from "./SkyChat";
import {
  countLine,
  FOLK_WORDS,
  type SkyFolk,
  type SkyFolkTied,
  tiesOf,
  whoLine,
} from "../sky/page/folk";
import { count, Doing } from "./SkyDoing";
import { Boundary, messageOf } from "./town";
import {
  Button,
  cx,
  Link,
  Note,
  Pill,
  RootContext,
  Section,
  SelectField,
  TextField,
} from "./ui";

export type SkyTab =
  | "places"
  | "buildings"
  | "people"
  | "agents"
  | "record"
  | "chat";
const TABS: [SkyTab, string][] = [
  ["chat", "Chat"],
  ["places", "Places"],
  ["buildings", "Buildings"],
  ["people", "Citizens"],
  ["agents", "Agents"],
  ["record", "Record"],
];
const KIND = {
  places: "place",
  buildings: "building",
  people: "person",
  agents: "agent",
} as const;
const TAB: Record<SkyTarget["kind"], SkyTab> = {
  place: "places",
  building: "buildings",
  person: "people",
  agent: "agents",
};
/** An open part of the city, rather than a building, in the list of buildings. */
const PART = "part:";
/** The page about the whole city, among the places. */
const DOING = "city:doing";
type Register = typeof import("../sky/register");
/** The light to see it in. The first is the city's own hour. */
const LIGHTS: [string, number | null][] = [
  ["City time", null],
  ["Day", 14.5],
  ["Dusk", 18.7],
  ["Night", 23],
];
/** To see the city with one's own eyes. */
const VIEWS: [FirstPerson, string][] = [
  ["train", "Ride the train"],
  ["balloon", "Balloon ride"],
  ["observatory", "Observatory"],
];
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
const NARROW = 760;
/** An upright tablet is laid out as a phone: beside the floors and the panel its picture would be a slit. */
const UPRIGHT = 900;
const SHEET = { low: 0.17, half: 0.56, full: 0.92 } as const;
type Sheet = keyof typeof SHEET;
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
/** "Day 2, 14:00" */
export const skyClock = (hour: number) =>
  `Day ${Math.floor(hour / 24) + 1}, ${String(hour % 24).padStart(2, "0")}:00`;

export interface SkyViewProps {
  client: SkyClient;
  /** back down to the town */
  onDown?: () => void;
  initialTab?: SkyTab;
  /** for checks: the drawing */
  onSky?: (sky: SkyHandle | null) => void;
}

export function SkyView(p: SkyViewProps) {
  return (
    <Boundary
      fallback={(retry) => (
        <div className="tv-root tv-lost">
          <div className="tv-empty" role="alert">
            <h2 className="tv-h2">The floating city can't be shown.</h2>
            <p>Nothing in it is lost.</p>
            <div className="tv-row tv-wrap">
              <Button look="main" onClick={retry}>
                Try again
              </Button>
              {p.onDown && (
                <Button onClick={p.onDown}>Down to Snippville</Button>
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

/** Two did it, and code saw both take part. Asking for it isn't doing it. */
const isJoint = (s: SkyState, r: SkyEvent) =>
  s.places.some((p) => p.together.some((t) => t.id === r.action));

/** What every tab needs. */
interface Sky {
  s: SkyState;
  busy: boolean;
  tour: boolean;
  drawn: boolean;
  names(id: string): string;
  place(id: string): string;
  open(tab: SkyTab, id: string | null): void;
  /** to a place, or to a building */
  go(id: string): void;
  act(place: string, action: string, item: string): Promise<boolean>;
  play(t: SkyTalk): void;
  /** the building or place shown by itself now, and whether that is its inside */
  alone: string | null;
  within: boolean;
  /** who has a tie to the building or place that is open */
  tied: SkyInside | null;
  /** that couldn't be asked */
  lost: boolean;
  /** the floors of what is shown by itself, from the ground up */
  floors: SkyFloor[];
  show(id: string, inside: boolean): void;
}

function Page({ client, onDown, initialTab, onSky }: SkyViewProps) {
  const [s, setS] = useState<SkyState | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<SkyTab>(initialTab ?? "places");
  const [id, setId] = useState<string | null>(null);
  const [box, setBox] = useState<[number, number]>([1280, 800]);
  const [sheet, setSheet] = useState<Sheet>("half");
  const [names, setNames] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [from, setFrom] = useState<FirstPerson | null>(null);
  const [alone, setAlone] = useState<string | null>(null);
  const [within, setWithin] = useState(false);
  const [storeys, setStoreys] = useState<[SkyFloor[], number | "all"]>([
    [],
    "all",
  ]);
  const [tied, setTied] = useState<SkyInside | null>(null);
  const [lost, setLost] = useState(false); // who is inside couldn't be asked
  const [lit, setLit] = useState(0);
  const [drawn, setDrawn] = useState<"" | "yes" | "no" | "failed" | "away">("");
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState(""); // what was looked for among the buildings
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
  const sky = useRef<SkyHandle | null>(null);
  const uid = useId();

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
  // The street's worker plans the hour's people while the city is fetched and built, so they are out when it is
  // shown (A24): begun as the page opens, before the drawing, whose start-up holds the page until it is ready.
  useEffect(() => warmCrowd(null, Math.min(window.innerWidth, window.innerHeight) < 560), []);
  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), 15_000);
    return () => clearInterval(t);
  }, [refresh]);

  const [w, h] = box;
  const narrow = w < NARROW || (w < UPRIGHT && h > w);
  const tight = !narrow && w < 1200; // no room for long words in the header
  const low = !narrow && h < 400; // a phone on its side
  // On a phone the city comes first: the panel stays low and the names off until asked for.
  useEffect(() => {
    setSheet(narrow ? "low" : "half");
    setNames(!narrow);
  }, [narrow]);
  useEffect(() => sky.current?.setNames(names), [names]);
  const [floors, floor] = storeys;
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
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [floor, stairs]);
  const panelW = Math.min(385, Math.round(w * 0.36) + 40);
  // All of it is within the picture, which begins under the bar.
  const inset = useMemo(
    () => ({
      left: stairs && !narrow ? 200 : 0,
      right: narrow ? 0 : panelW + 20,
      top: 10,
      bottom: narrow ? (sheet === "full" ? SHEET.half : SHEET[sheet]) * h : 10,
    }),
    [narrow, sheet, h, panelW, stairs],
  );
  const covered = useRef(inset);
  covered.current = inset;
  useEffect(() => sky.current?.setInset(inset), [inset]);
  useEffect(() => {
    const e = stage.current;
    if (!e) return;
    const size = () => e.clientWidth && setBox([e.clientWidth, e.clientHeight]);
    const o = new ResizeObserver(size);
    o.observe(e);
    size();
    return () => o.disconnect();
  }, []);

  // What was pressed may be gone with the list it was in, so the new page gets the focus.
  const jump = useRef(false);
  useEffect(() => {
    if (!jump.current) return;
    jump.current = false;
    const to = body.current?.querySelector<HTMLElement>("h2.tv-h2");
    if (to) to.tabIndex = -1;
    (to ?? body.current)?.focus({ preventScroll: true });
  }, [tab, id]);
  const open = useCallback((to: SkyTab, who: string | null) => {
    jump.current = !!body.current?.contains(document.activeElement);
    setTab(to);
    setId(who);
    setSheet((x) => (x === "low" ? "half" : x));
    body.current?.scrollTo?.(0, 0);
    if (
      !who ||
      to === "record" ||
      to === "chat" ||
      who.startsWith(PART) ||
      who === DOING
    )
      return;
    const target: SkyTarget = {
      kind: KIND[to],
      id: who,
    };
    sky.current?.select(target);
    sky.current?.focus(target);
  }, []);
  const ready = !!s;
  const talking = useRef(false);
  talking.current = tab === "chat";
  const shown = useRef(names);
  shown.current = names;
  const latest = useRef(s);
  latest.current = s;
  const tell = useRef(onSky);
  tell.current = onSky;
  useEffect(() => {
    if (!ready || !canvas.current || !over.current) return;
    let [gone, h]: [boolean, SkyHandle | null] = [false, null];
    const [on, top] = [canvas.current, over.current];
    // The drawing is big, so it is only fetched when somebody comes up here.
    let why: "failed" | "away" = "failed";
    const start = async () => {
      const { mountSky } = await import("../sky/mount").catch((e) => {
        why = "away";
        throw e;
      });
      if (gone) return;
      h = mountSky(on, latest.current!, {
        overlay: top,
        inset: covered.current,
        onView: setFrom,
        onAlone: (x) => {
          setAlone(x);
          setWithin(!!x); // one goes in at once; its outside is one press away
          // On a phone the building needs the room that the panel has.
          if (x) setSheet((y) => (y === "half" ? "low" : y));
        },
        onFloors: (list, now) => setStoreys([list, now]),
        onSelect: (t) => {
          // Whoever is talking about a building goes on talking in the next.
          if (talking.current) return;
          setTab(TAB[t.kind]);
          setId(t.id);
          setSheet((x) => (x === "low" ? "half" : x));
          body.current?.scrollTo?.(0, 0);
        },
        onSee: (t) => {
          if (talking.current) return;
          setTab(TAB[t.kind]);
          setId(t.id);
          body.current?.scrollTo?.(0, 0);
        },
        onPlayed: () => setPlaying(false),
      });
      h?.setNames(shown.current);
      setDrawn(h ? "yes" : "no");
      sky.current = h;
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
      h?.destroy();
      sky.current = null;
      tell.current?.(null);
    };
  }, [ready, tries]);
  useEffect(() => {
    if (s) sky.current?.setState(s);
  }, [s]);
  // Who has a tie to the building or place that is open. It is asked again as the city lives on.
  const open_ =
    (tab === "places" && id !== DOING) ||
    (tab === "buildings" && !id?.startsWith(PART))
      ? id
      : null;
  const subject = alone ?? open_;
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
    if (known) sky.current?.prepare(known);
    if (!within || known) sky.current?.inside(within ? known : null);
  }, [alone, within, tied]);

  const say = (text: string, bad: boolean) =>
    setToast((t) => ({ text, bad, n: (t?.n ?? 0) + 1 }));
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.bad ? 8000 : 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const run = async (
    work: () => ReturnType<SkyClient["act"]>,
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

  const chat = useSkyChat({
    client,
    seen: () => sky.current?.seen() ?? null,
    shot: (wide) => sky.current?.shot(wide) ?? "",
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
    sky.current?.setHour(asked);
  }, [asked, drawn]);
  const lightNow =
    !lit && asked !== null
      ? `As at ${[Math.floor(asked), Math.round((asked % 1) * 60)].map((x) => String(x).padStart(2, "0")).join(":")}`
      : LIGHTS[lit][0];

  const here = useRef(""); // what the picture shows, and what is open beside it
  here.current = `${alone} ${within} ${from} ${id}`;
  // The button that led somewhere else is gone there, and the keys go on in the picture.
  const led = useRef(false);
  useEffect(() => {
    if (led.current && document.activeElement === document.body)
      canvas.current?.focus({ preventScroll: true });
    led.current = !!(alone || from);
  }, [alone, from, stairs]);

  const view: Sky | null = s && {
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
    place: (x) => s.places.find((p) => p.id === x)?.name ?? s.names[x] ?? x,
    open,
    go: (x) =>
      open(s.places.some((p) => p.id === x) ? "places" : "buildings", x),
    act: async (place, action, item) => {
      const was = here.current;
      const ok = await run(() => client.act(place, action, item));
      // Whoever has gone elsewhere since isn't fetched back.
      if (was !== here.current) return ok;
      if (ok && action === "balloon_ride") sky.current?.view("balloon");
      if (ok && action === "observatory")
        sky.current?.view(
          "observatory",
          s.places.find((p) => p.id === item || p.name === item)?.id,
        );
      return ok;
    },
    alone,
    within,
    tied: about,
    lost,
    floors: alone === subject ? floors : [],
    show: (x, inside) => {
      if (alone !== x && !sky.current?.alone(x)) return;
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
      if (!sky.current?.play(t.place, lines)) return;
      setPlaying(true);
      setSheet((x) => (x === "full" ? "half" : x));
    },
  };
  // A recording has nobody to talk to.
  const tabs = client.chat ? TABS : TABS.filter((x) => x[0] !== "chat");
  const standing = alone
    ? `${about?.name ?? view?.place(alone) ?? ""}${
        !within
          ? ", from outside"
          : floors.length < 2
            ? ""
            : floor === "all"
              ? `, all ${floors.length} floors`
              : `, floor ${floor + 1}`
      }`
    : from
      ? {
          train: "the train",
          balloon: "the balloon",
          observatory: "the observatory",
        }[from] + "'s view"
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

  const storeyList = stairs && (
    <div
      ref={steps}
      className={cx("tv-floors", narrow ? "tv-strip" : "tv-glass")}
      role="group"
      aria-label="Floors"
    >
      <button
        type="button"
        aria-pressed={floor === "all"}
        onClick={() => sky.current?.floor("all")}
      >
        <b>All {floors.length} floors</b>
      </button>
      {floors
        .map((x, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={floor === i}
            onClick={() => sky.current?.floor(i)}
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
  return (
    <RootContext.Provider value={root}>
      <div
        ref={root}
        className={cx(
          "tv-root tv-sky",
          narrow && "tv-narrow",
          tight && "tv-tight",
          low && "tv-low",
        )}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || e.defaultPrevented) return;
          if (alone) sky.current?.alone(null);
          else if (from) sky.current?.view(null);
        }}
        style={
          {
            "--tv-panel": `${panelW}px`,
            "--tv-sheet": `${SHEET[sheet] * 100}%`,
          } as React.CSSProperties
        }
      >
        <div className="tv-top">
          <header className="tv-head">
            {onDown && (
              <Button label="Down to Snippville" onClick={onDown}>
                <span aria-hidden="true">↓</span>{" "}
                {narrow || tight ? "Town" : "Down to Snippville"}
              </Button>
            )}
            <div className="tv-grow tv-title">
              <h1 className="tv-h1">{s?.name ?? "High Skerry"}</h1>
              <p className="tv-sub">
                {s
                  ? narrow || tight
                    ? // There is no room for more on a phone; the people are counted in the panel.
                      skyClock(s.hour)
                    : `${count(s.doing.now.people)} people, ${s.visitors.filter((v) => v.id !== "you").length} agents visiting`
                  : "\u00a0"}
              </p>
            </div>
            {s && (
              <button
                type="button"
                className={cx(
                  "tv-skies",
                  (s.weather === "storm" || s.weather === "snow") &&
                    !s.field.on &&
                    "tv-skies-bad",
                )}
                title={s.sky}
                onClick={() => open("places", "windhouse")}
              >
                <b>{SKIES[s.weather]}</b>
                <span>
                  {narrow || tight ? "Field" : "Force field"}{" "}
                  {s.field.on ? "on" : "off"}, {s.field.charge}%
                </span>
              </button>
            )}
            {!narrow && !tight && (
              <time className="tv-clock">{s ? skyClock(s.hour) : ""}</time>
            )}
          </header>
          <nav className="tv-nav tv-strip" aria-label="What to look at">
            {s && drawn === "yes" && alone && (
              <>
                <Button look="main" onClick={() => sky.current?.alone(null)}>
                  Back to the city
                </Button>
                <Button onClick={() => setWithin(!within)}>
                  {within ? "Exterior" : "See Inside"}
                </Button>
                <span className="tv-here" role="status">
                  <b>{about?.name ?? view?.place(alone) ?? ""}</b>
                  <span>
                    {within
                      ? about
                        ? `${about.people.length === 1 ? "1 person has" : `${about.people.length} people have`} a tie to it.${about.people.some((x) => !x.here) ? " Pale ones are out now." : ""}`
                        : lost
                          ? "The city didn't say who is inside. Trying again."
                          : "Opening the door."
                      : "Its outside."}
                  </span>
                </span>
              </>
            )}
            {s && playing && (
              <Button look="main" onClick={() => sky.current?.stop()}>
                End talk
              </Button>
            )}
            {s && drawn === "yes" && !alone && (
              <>
                {from ? (
                  <Button look="main" onClick={() => sky.current?.view(null)}>
                    Back to the city
                  </Button>
                ) : (
                  <Button onClick={() => sky.current?.focus("city")}>
                    Whole city
                  </Button>
                )}
                {VIEWS.map(([x, label]) => (
                  <Button
                    key={x}
                    pressed={from === x}
                    onClick={() => sky.current?.view(from === x ? null : x)}
                  >
                    {label}
                  </Button>
                ))}
                <Button
                  label={`Light: ${lightNow}. Change it`}
                  onClick={() => {
                    const n = (lit + 1) % LIGHTS.length;
                    setLit(n);
                    sky.current?.setHour(LIGHTS[n][1] ?? asked);
                  }}
                >
                  {lightNow}
                </Button>
                {from !== "train" && (
                  <Button pressed={names} onClick={() => setNames(!names)}>
                    Names
                  </Button>
                )}
              </>
            )}
            {s && !(narrow && playing) && (
              <>
                <Button
                  busy={busy}
                  onClick={() => void run(() => client.wait(1))}
                >
                  Let an hour pass
                </Button>
                {client.run && (
                  <Button
                    pressed={s.running}
                    busy={busy}
                    onClick={() => void run(() => client.run!(!s.running))}
                  >
                    Time runs by itself
                  </Button>
                )}
              </>
            )}
            {s && drawn === "yes" && (
              <span className="tv-turns" role="group" aria-label="View">
                {(
                  [
                    ["Zoom in", "+", () => sky.current?.zoomBy(1.35)],
                    ["Zoom out", "−", () => sky.current?.zoomBy(1 / 1.35)],
                    ["Turn left", "⟲", () => sky.current?.turnBy(-0.22)],
                    ["Turn right", "⟳", () => sky.current?.turnBy(0.22)],
                    ["Look from higher", "↥", () => sky.current?.tiltBy(0.15)],
                    ["Look from lower", "↧", () => sky.current?.tiltBy(-0.15)],
                  ] as const
                )
                  // Fingers zoom and turn by themselves; only this they can't.
                  .filter(([name]) => !narrow || name.startsWith("Look"))
                  .map(([name, sign, go]) => (
                    <button
                      key={name}
                      type="button"
                      aria-label={name}
                      title={name}
                      onClick={go}
                    >
                      {sign}
                    </button>
                  ))}
              </span>
            )}
          </nav>
          {narrow && storeyList}
        </div>
        <div className="tv-stage" ref={stage}>
          <canvas
            key={tries}
            ref={canvas}
            className="tv-canvas tv-high"
            tabIndex={drawn === "yes" ? 0 : -1}
            role={drawn === "yes" ? "application" : undefined}
            aria-hidden={drawn !== "yes"}
            aria-label={`A drawing of ${s?.name ?? "the floating city"}. Drag to the side to turn, up and down to move, hold the space bar and drag to move every way, hold shift and drag up and down to look from higher or lower, press something to go inside it. Arrow keys move, with shift they turn and look from higher or lower, plus and minus zoom, Q and E turn, Enter goes inside what is in the middle, Escape goes back. Everything here is also in the panel.`}
          />
          <div ref={over} className="tv-over" />
          {s && drawn !== "yes" && (
            <div className="tv-wait" role="status">
              {drawn === "failed" || drawn === "away"
                ? "The drawing of the city didn't load. Everything in it is still in the panel."
                : drawn
                  ? "This browser can't draw the city in 3D. Everything in it is still in the panel."
                  : "Building the city…"}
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
          {!narrow && storeyList}
          <aside
            className="tv-glass tv-panel"
            aria-label="About the floating city"
          >
            {narrow && (
              <div className="tv-grab">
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
            )}
            <div
              className="tv-tabs"
              role="tablist"
              aria-label="Floating city"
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
              className="tv-body"
              role="tabpanel"
              id={`${uid}-panel`}
              aria-labelledby={`${uid}-${tab}`}
              tabIndex={-1}
            >
              {view ? (
                <>
                  {tab === "places" && <Places v={view} id={id} />}
                  {tab === "buildings" && (
                    <Buildings v={view} id={id} words={words} look={setWords} />
                  )}
                  {tab === "people" && <People v={view} id={id} />}
                  {tab === "agents" && <Agents v={view} id={id} />}
                  {tab === "chat" && (
                    <ChatTab
                      chat={chat}
                      made={s!.made}
                      busy={busy}
                      undo={() =>
                        void run(() => client.change!({ do: "undo" }))
                      }
                      clock={skyClock}
                    />
                  )}
                  {tab === "record" && (
                    <Record
                      v={view}
                      reset={() =>
                        void run(() => client.reset()).then(chat.load)
                      }
                    />
                  )}
                </>
              ) : error ? (
                <div className="tv-empty" role="alert">
                  <h2 className="tv-h2">The floating city didn't open</h2>
                  <p>{error} This page tries again by itself.</p>
                  <Button look="main" onClick={() => void refresh()}>
                    Try again
                  </Button>
                </div>
              ) : (
                <p className="tv-empty" role="status">
                  Opening the floating city.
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
          <div className="tv-toasts" role="status" aria-live="polite">
            {toast && (
              <p
                key={toast.n}
                className={cx("tv-glass tv-toast", toast.bad && "tv-toast-bad")}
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

// ------------------------------------------------------------ places
function Places({ v, id }: { v: Sky; id: string | null }) {
  const { s } = v;
  const p = s.places.find((x) => x.id === id);
  if (id === DOING)
    return (
      <>
        <Link onClick={() => v.open("places", null)}>All places</Link>
        <h2 className="tv-h2">How the city is doing</h2>
        <p>
          The city lives by itself: its people work, buy, eat and move about
          without an agent or a language model. Code counts all of it.
        </p>
        <Doing doing={s.doing} />
      </>
    );
  if (!p) {
    const c = s.city;
    const n = s.doing.now;
    return (
      <>
        <p>{s.about}</p>
        <div className="tv-rows tv-two">
          <button type="button" onClick={() => v.open("places", DOING)}>
            <span className="tv-grow">
              <b>How the city is doing</b>
              <span>
                {count(n.people)} people, {n.open} of {n.trading} businesses
                with a keeper, contentment {n.content}%
              </span>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        </div>
        <div className="tv-stats">
          <div>
            <b>{c.water}/60</b>
            <span>Water</span>
          </div>
          <div>
            <b>{c.engine}%</b>
            <span>Engine</span>
          </div>
          <div>
            <b>{c.storm}%</b>
            <span>Storm</span>
          </div>
          <div>
            <b>{c.larder}</b>
            <span>In the larder</span>
          </div>
          <div>
            <b>{c.tea}</b>
            <span>Cups of tea</span>
          </div>
          <div>
            <b>{c.pot}</b>
            <span>Bowls of soup</span>
          </div>
        </div>
        <Section title="The sky">
          <p>{s.sky}</p>
          <dl className="tv-facts tv-coming">
            {s.coming.map((x) => (
              <div key={x.in}>
                <dt>In {x.in} hours</dt>
                <dd>{SKIES[x.is]}</dd>
              </div>
            ))}
          </dl>
          <Link onClick={() => v.open("places", "windhouse")}>
            Use the Stormglass
          </Link>
        </Section>
        <Note>
          Everybody here has a name. Open a building or a place to see who owns,
          keeps or lives in it.
        </Note>
        <Section title="Places">
          <div className="tv-rows tv-two">
            {s.places.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => v.open("places", x.id)}
              >
                <span className="tv-grow">
                  <b>{x.name}</b>
                  <span>{x.now}</span>
                </span>
                <span aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        </Section>
      </>
    );
  }
  const here = [
    ...s.people
      .filter((x) => x.at === p.id)
      .map((x) => ({
        id: x.id,
        name: x.name,
        to: "people" as const,
        note: x.job,
      })),
    ...s.visitors
      .filter((x) => x.at === p.id && x.id !== "you")
      .map((x) => ({
        id: x.id,
        name: x.name,
        to: "agents" as const,
        note: "Visiting agent",
      })),
  ];
  // The lists hold the newest of the whole city. What the place itself keeps may be older.
  const past = [
    ...new Map(
      [...p.past, ...s.record, ...s.news].map((r) => [r.id, r] as const),
    ).values(),
  ]
    .filter((r) => r.place === p.id && r.told && r.action !== "go")
    .sort((a, b) => b.hour - a.hour || b.id - a.id)
    .slice(0, 8);
  const you = s.visitors.find((x) => x.id === "you");
  return (
    <>
      <Link onClick={() => v.open("places", null)}>All places</Link>
      <h2 className="tv-h2">{p.name}</h2>
      <p>{p.what}</p>
      <p className="tv-now">{p.now}</p>
      <Show v={v} id={p.id} />
      {p.actions.length > 0 && (
        <Section title="What you can do here">
          <Note>
            {v.tour ? (
              "This is a recorded tour, so places can only be looked at."
            ) : (
              <>
                You carry:{" "}
                {you?.carries.length ? you.carries.join(", ") : "nothing"}.
              </>
            )}
          </Note>
          <div className="tv-layers">
            {p.actions.map((a) => (
              <Do key={a.id} a={a} v={v} place={p.id} />
            ))}
          </div>
        </Section>
      )}
      {p.together.map((x) => (
        <Section key={x.id} title="Takes two agents">
          <div className="tv-layer tv-layer-o">
            <p>
              <strong>{x.name}.</strong> {x.what}
            </p>
          </div>
        </Section>
      ))}
      <Section title={p.id === "steps" ? "At home" : "Here now"}>
        {here.length ? (
          <div className="tv-rows">
            {here.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => v.open(x.to, x.id)}
              >
                <b>{x.name}</b>
                <span>{x.note}</span>
              </button>
            ))}
          </div>
        ) : (
          <Note>Nobody right now.</Note>
        )}
      </Section>
      <Tied v={v} id={p.id} />
      <Section title="What happened here">
        {past.length ? <Events list={past} v={v} /> : <Note>Nothing yet.</Note>}
      </Section>
    </>
  );
}
/** By itself and from the inside, for those who don't press it in the drawing. */
function Show({ v, id }: { v: Sky; id: string }) {
  if (!v.drawn) return null;
  const now = v.alone === id;
  return (
    <div className="tv-row tv-wrap" role="group" aria-label="How to see it">
      <Button pressed={now && v.within} onClick={() => v.show(id, true)}>
        See Inside
      </Button>
      <Button pressed={now && !v.within} onClick={() => v.show(id, false)}>
        Exterior
      </Button>
    </div>
  );
}
/** Who owns, keeps, works in or lives in it, by the city's own books. */
function Tied({ v, id }: { v: Sky; id: string }) {
  const x = v.tied;
  if (x?.id !== id)
    return v.lost ? (
      <Note>The city didn't say who belongs to it. Trying again.</Note>
    ) : null;
  return (
    <Section title="Who belongs to it">
      <div className="tv-rows tv-two">
        {(x.people as SkyFolkTied[]).map((p) => {
          const on =
            v.floors.length > 1 &&
            v.floors.find((f) => f.people.includes(p.id));
          const who = whoLine(p);
          const words = (
            <span className="tv-grow" title={p.why || undefined}>
              <b>{p.name}</b>
              {who && <span className="tv-who">{who}</span>}
              <span>
                {p.doing ? `${p.doing} ` : ""}
                {p.what}
                {!p.here && " Out now."}
                {on && ` ${on.name}.`}
              </span>
            </span>
          );
          const to = p.citizen
            ? () => v.open("people", p.id)
            : p.home && p.home !== id
              ? () => v.go(p.home!)
              : null;
          return to ? (
            <button key={p.id} type="button" onClick={to}>
              {words}
              <span>{TIES[p.tie]}</span>
            </button>
          ) : (
            <div key={p.id} className="tv-tied">
              {words}
              <span>{TIES[p.tie]}</span>
            </div>
          );
        })}
      </div>
      {tiesOf(x) > x.people.length && (
        <Note>
          And {tiesOf(x) - x.people.length} more.{" "}
          {countLine(x.people as SkyFolk[])} are listed.
        </Note>
      )}
      {!x.people.length && <Note>Nobody has a tie to it now.</Note>}
    </Section>
  );
}
function Do({ a, v, place }: { a: SkyAction; v: Sky; place: string }) {
  const [item, setItem] = useState(a.items[0] ?? "");
  if (v.tour)
    return (
      <div className="tv-layer">
        <b>{a.name}</b>
        <p>{a.what}</p>
      </div>
    );
  return (
    <div className="tv-layer">
      <p>{a.what}</p>
      {a.items.length > 1 && (
        <SelectField
          label="Which one"
          value={item}
          onChange={setItem}
          options={a.items.map((x) => ({
            id: x,
            name: x[0].toUpperCase() + x.slice(1),
          }))}
        />
      )}
      {a.words && (
        <TextField
          label="Your line"
          value={item}
          onChange={setItem}
          limit={160}
        />
      )}
      <Button
        busy={v.busy}
        disabled={a.words && !item.trim()}
        onClick={() =>
          void v
            .act(place, a.id, item)
            .then((ok) => ok && a.words && setItem(""))
        }
      >
        {a.name}
      </Button>
    </div>
  );
}

// ------------------------------------------------------------ buildings
/** Every house has a name. The list comes with the drawing's plan of the city, so it is fetched on its own. */
function Buildings({
  v,
  id,
  words,
  look,
}: {
  v: Sky;
  id: string | null;
  words: string;
  look: (x: string) => void;
}) {
  const [r, setR] = useState<Register | "away" | null>(null);
  useEffect(() => {
    let gone = false;
    import("../sky/register").then(
      (x) => gone || setR(x),
      () => gone || setR("away"),
    );
    return () => {
      gone = true;
    };
  }, []);
  if (r === "away")
    return (
      <div role="alert">
        <p>The register of buildings didn't load.</p>
        <Button onClick={() => location.reload()}>Load the page again</Button>
      </div>
    );
  if (!r) return <p role="status">Opening the register of buildings.</p>;
  const row = (b: Building) => (
    <button key={b.id} type="button" onClick={() => v.open("buildings", b.id)}>
      <b>{b.name}</b>
      <span>
        {b.kind}
        {v.s.buildings[b.id]?.is === "shut" && ", shut"}
      </span>
    </button>
  );
  const part = r.PARTS.find((x) => PART + x.id === id);
  if (part) {
    const list = r.BUILDINGS.filter((b) => b.part === part.id);
    return (
      <>
        <Link onClick={() => v.open("buildings", null)}>All buildings</Link>
        <h2 className="tv-h2">
          {part.name} <small>{list.length} buildings</small>
        </h2>
        <div className="tv-rows">{list.map(row)}</div>
      </>
    );
  }
  const b = id ? r.BUILDING[id] : undefined;
  if (b) {
    const of = r.PARTS.find((x) => x.id === b.part)!;
    return (
      <>
        <Link onClick={() => v.open("buildings", null)}>All buildings</Link>
        <h2 className="tv-h2">
          {b.name} <small>{b.kind}</small>
        </h2>
        <p>{b.about}</p>
        <p className="tv-now">
          {b.where}. {b.floors === 1 ? "One floor" : `${b.floors} floors`}.
        </p>
        <Show v={v} id={b.id} />
        <Tied v={v} id={b.id} />
        <Business b={b} v={v} work={(x) => r.BUILDING[x]?.name ?? x} />
        <Section title="Close by">
          <div className="tv-rows">{r.nextTo(b).map(row)}</div>
        </Section>
        <Link onClick={() => v.open("buildings", PART + of.id)}>
          More of: {of.name}
        </Link>
      </>
    );
  }
  const found = r.find(words);
  const want = r.plain(words);
  const places = want
    ? v.s.places.filter((p) =>
        want
          .split(" ")
          .every((x) => r.plain(`${p.name} ${p.what}`).includes(x)),
      )
    : [];
  const all = found.length + places.length;
  return (
    <>
      <p>
        {r.BUILDINGS.length} buildings stand round the {v.s.places.length}{" "}
        places, and each has a name and a use. Pick one in the city, or find it
        here.
      </p>
      <TextField
        label="Find a building"
        value={words}
        onChange={look}
        placeholder="A name, a trade or a street"
      />
      {want ? (
        <>
          <p className="tv-note" role="status">
            {all === 0
              ? "Nothing by that name. Try a trade, such as bakery."
              : `${all} found${found.length > MANY ? `, the first ${MANY} shown` : ""}.`}
          </p>
          <div className="tv-rows">
            {places.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => v.open("places", p.id)}
              >
                <b>{p.name}</b>
                <span>A place you can use</span>
              </button>
            ))}
            {found.slice(0, MANY).map(row)}
          </div>
        </>
      ) : (
        <Section title="By part of the city">
          <div className="tv-rows">
            {r.PARTS.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => v.open("buildings", PART + x.id)}
              >
                <b>{x.name}</b>
                <span>{r.BUILDINGS.filter((y) => y.part === x.id).length}</span>
              </button>
            ))}
          </div>
        </Section>
      )}
      <Note>
        Each does its trade by itself, and the citizens buy there. You and the
        agents can use only the {v.s.places.length} places.
      </Note>
    </>
  );
}
const MANY = 60;
const IS: Record<SkyBusiness["is"], string> = {
  home: "",
  open: "Open now.",
  closed: "Closed at this hour.",
  shut: "Shut. It waits for a new keeper.",
  broken: "Too worn to work in. It waits to be mended.",
};
/** What a building did, by the city's own books. */
function Business({
  b,
  v,
  work,
}: {
  b: Building;
  v: Sky;
  /** the name of where its people work */
  work: (id: string) => string;
}) {
  const x = v.s.buildings[b.id];
  if (!x) return null;
  const here = v.s.people.filter((p) => p.at === b.id);
  return (
    <Section title={x.is === "home" ? "Who lives here" : "Its business"}>
      {IS[x.is] && <p>{IS[x.is]}</p>}
      <dl className="tv-facts">
        <dt>{x.is === "home" ? "People" : "Runs it"}</dt>
        <dd>
          {x.people === 1 ? "1 person" : `${x.people} people`}
          {x.hands > 0 &&
            `, and ${x.hands === 1 ? "1 household works" : `${x.hands} households work`} here`}
        </dd>
        {x.job && (
          <>
            <dt>Work at</dt>
            <dd>
              {x.job === "terraces" ? (
                "The garden terraces"
              ) : (
                <Link onClick={() => v.go(x.job)}>{work(x.job)}</Link>
              )}
            </dd>
          </>
        )}
        {x.stock && (
          <>
            <dt>In stock</dt>
            <dd>{x.stock[0].toUpperCase() + x.stock.slice(1)}</dd>
          </>
        )}
        <dt>Snippbits</dt>
        <dd>{x.silver}</dd>
        <dt>Today</dt>
        <dd>{x.today}</dd>
        {x.before && (
          <>
            <dt>Yesterday</dt>
            <dd>{x.before}</dd>
          </>
        )}
        <dt>Wear</dt>
        <dd>{x.worn}%</dd>
      </dl>
      {here.length > 0 && (
        <div className="tv-rows">
          {here.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => v.open("people", p.id)}
            >
              <b>{p.name}</b>
              <span>Is here now</span>
            </button>
          ))}
        </div>
      )}
    </Section>
  );
}

// ------------------------------------------------------------ citizens
function People({ v, id }: { v: Sky; id: string | null }) {
  const p = v.s.people.find((x) => x.id === id);
  if (p) return <Person key={p.id} p={p} v={v} />;
  return (
    <>
      <p>
        They live here and aren't your agents. Each has a job, a history and a
        way of speaking of their own.
      </p>
      <div className="tv-rows">
        {v.s.people.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => v.open("people", x.id)}
          >
            <b>{x.name}</b>
            <span>
              {(x as SkyPerson & SkyFolk).folk &&
                `${FOLK_WORDS[(x as SkyPerson & SkyFolk).folk!][0]}, `}
              {x.job}, {x.at === "steps" ? "at home" : v.place(x.at)}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
function Person({ p, v }: { p: SkyPerson; v: Sky }) {
  const talks = v.s.talks.filter((t) => t.a === p.id || t.b === p.id);
  const did = v.s.news
    .filter(
      (r) =>
        r.told &&
        r.action !== "go" &&
        r.who.includes(p.id) &&
        Math.floor(r.hour / 24) === Math.floor(v.s.hour / 24),
    )
    .slice(0, 12);
  return (
    <>
      <Link onClick={() => v.open("people", null)}>All citizens</Link>
      <h2 className="tv-h2">
        {p.name} <small>{p.job}</small>
      </h2>
      {(p as SkyPerson & SkyFolk).folk && (
        <p className="tv-who">
          {FOLK_WORDS[(p as SkyPerson & SkyFolk).folk!][0]},{" "}
          {(p as SkyPerson & SkyFolk).age} years old
        </p>
      )}
      <p className="tv-now">
        {p.at === "steps" ? (
          "At home on the Steps."
        ) : (
          <>
            At <Link onClick={() => v.go(p.at)}>{v.place(p.at)}</Link>, carrying{" "}
            {p.carries.join(", ") || "nothing"}.
          </>
        )}
      </p>
      <dl className="tv-facts">
        <dt>Is</dt>
        <dd>{p.traits}</dd>
        <dt>Before</dt>
        <dd>{p.history}</dd>
        {p.hides && (
          <>
            <dt>Hides</dt>
            <dd>{p.hides}</dd>
          </>
        )}
        <dt>Wants</dt>
        <dd>{p.drive}</dd>
        <dt>Good at</dt>
        <dd>{p.skills}</dd>
        <dt>Works</dt>
        <dd>
          {v.place(p.work)}, {p.start}:00 to {p.end}:00
        </dd>
      </dl>
      <Section title="Today">
        {did.length ? (
          <Events list={did} v={v} />
        ) : (
          <Note>Nothing yet today.</Note>
        )}
      </Section>
      <Section title="Talks with agents">
        {talks.length ? (
          talks.map((t) => <Talk key={t.id} t={t} v={v} />)
        ) : (
          <Note>No agent has talked with {p.name.split(" ")[0]} yet.</Note>
        )}
      </Section>
    </>
  );
}
function Talk({ t, v }: { t: SkyTalk; v: Sky }) {
  const agent = (id: string) => v.s.visitors.some((x) => x.id === id);
  return (
    <div className="tv-card">
      <div className="tv-row">
        <span className="tv-grow tv-mute">
          {skyClock(t.hour)}, {v.place(t.place)}
        </span>
        {v.drawn && (
          <Button look="small" onClick={() => v.play(t)}>
            Play in the city
          </Button>
        )}
      </div>
      <div className="tv-talk tv-long">
        {t.lines.map((l, i) => (
          <p
            key={i}
            className={
              agent(l.who) && (l.who !== t.b || !agent(t.a))
                ? "tv-agent"
                : undefined
            }
          >
            <strong>{v.names(l.who).split(" ")[0]}:</strong> {l.text}
            {!!l.stock && <span className="tv-mute"> (a set answer)</span>}
          </p>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ the agents that visit
function Agents({ v, id }: { v: Sky; id: string | null }) {
  const all = v.s.visitors.filter((x) => x.id !== "you");
  const a = all.find((x) => x.id === id);
  if (a) return <Visitor key={a.id} a={a} v={v} />;
  const joint = v.s.record.filter((r) => isJoint(v.s, r));
  return (
    <>
      <p>
        Agents come up from Snippville. Each is shown the city and its own days
        there, not what it knows about you, and code checks each step.
      </p>
      {all.length ? (
        <div className="tv-rows">
          {all.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => v.open("agents", x.id)}
            >
              <b>{x.name}</b>
              <span>{v.place(x.at)}</span>
            </button>
          ))}
        </div>
      ) : (
        <Note>No agent has come up yet.</Note>
      )}
      <Section title="What they did together">
        {joint.length ? (
          <Events list={joint} v={v} />
        ) : (
          <Note>Nothing yet.</Note>
        )}
      </Section>
    </>
  );
}
function Visitor({ a, v }: { a: SkyVisitor; v: Sky }) {
  const lived = v.s.moments.filter((m) => m.who === a.id);
  const pair = v.s.talks.filter(
    (t) =>
      [t.a, t.b].every((x) => v.s.visitors.some((y) => y.id === x)) &&
      [t.a, t.b].includes(a.id),
  );
  return (
    <>
      <Link onClick={() => v.open("agents", null)}>All agents</Link>
      <h2 className="tv-h2">
        {a.name} <small>Visiting agent</small>
      </h2>
      <p className="tv-now">
        At <Link onClick={() => v.open("places", a.at)}>{v.place(a.at)}</Link>,
        carrying {a.carries.join(", ") || "nothing"}.
      </p>
      {pair.length > 0 && (
        <Section title="Talks with the other agent">
          {pair.map((t) => (
            <Talk key={t.id} t={t} v={v} />
          ))}
        </Section>
      )}
      <Section title="Moments, newest first">
        {lived.length ? (
          lived.map((m) => <Moment key={m.id} m={m} />)
        ) : (
          <Note>None yet.</Note>
        )}
      </Section>
    </>
  );
}
function Moment({ m }: { m: SkyMoment }) {
  const d = m.data;
  return (
    <details className="tv-log">
      <summary>
        <time>{skyClock(m.hour)}</time>
        <span>
          {d.failed
            ? "This moment broke off"
            : d.choice || d.topic || "A quiet moment"}
        </span>
      </summary>
      <div className="tv-layers">
        {d.inner && (
          <div className="tv-layer tv-layer-u">
            <b>Thinking</b>
            <p>{d.inner}</p>
          </div>
        )}
        {d.steps.map((x, i) => (
          <div
            key={i}
            className={cx("tv-layer", x.ok ? "tv-layer-o" : "tv-layer-a")}
          >
            <b>
              {STEP[x.tool] ?? x.tool.replace(/_/g, " ")}
              {!x.ok && ": refused"}
            </b>
            <p style={{ whiteSpace: "pre-line" }}>{x.text}</p>
          </div>
        ))}
        {d.journal && (
          <div className="tv-layer">
            <b>Journal</b>
            <p>{d.journal}</p>
          </div>
        )}
        {d.failed && <Note tone="bad">{d.failed}</Note>}
      </div>
    </details>
  );
}

// ------------------------------------------------------------ the record
function Record({ v, reset }: { v: Sky; reset: () => void }) {
  const [whose, setWhose] = useState<"visitors" | "city">("visitors");
  const [sure, setSure] = useState(false);
  const list = (whose === "city" ? v.s.news : v.s.record).filter(
    (r) => r.told && r.action !== "go",
  );
  return (
    <>
      <div className="tv-row" role="group" aria-label="Whose record">
        <Button
          pressed={whose === "visitors"}
          onClick={() => setWhose("visitors")}
        >
          Agents and you
        </Button>
        <Button pressed={whose === "city"} onClick={() => setWhose("city")}>
          The city by itself
        </Button>
      </div>
      <p>
        {whose === "city"
          ? "What citizens and the city did last without anybody asking them to, the newest first."
          : "What visitors did, written down by code as it happened, the newest first. Numbers show what it changed."}
      </p>
      {list.length ? (
        <Events list={list} v={v} />
      ) : (
        <Note>Nothing has happened yet.</Note>
      )}
      {!v.tour && (
        <Section title="This trial copy">
          <Note>
            Undo everything you did here. The city goes back to where the
            agents' recorded visit left it.
          </Note>
          {sure ? (
            <div className="tv-row" role="group" aria-label="Are you sure?">
              <Button
                look="danger"
                busy={v.busy}
                onClick={() => {
                  setSure(false);
                  reset();
                }}
              >
                Yes, erase what I did
              </Button>
              <Button onClick={() => setSure(false)}>Keep it</Button>
            </div>
          ) : (
            <Button onClick={() => setSure(true)} busy={v.busy}>
              Put the city back
            </Button>
          )}
        </Section>
      )}
    </>
  );
}
function Events({ list, v }: { list: SkyEvent[]; v: Sky }) {
  return (
    <div className="tv-layers">
      {list.map((r) => (
        <div
          key={r.id}
          className={cx("tv-layer", isJoint(v.s, r) && "tv-layer-o")}
        >
          <b>
            {skyClock(r.hour)}, {v.place(r.place)}
          </b>
          <p>{r.told}</p>
          {(r.changes.length > 0 || isJoint(v.s, r)) && (
            <div className="tv-pills">
              {isJoint(v.s, r) && <Pill tone="teal">Together</Pill>}
              {r.changes.map(([k, a, b]) => (
                <Pill key={k}>
                  {k}: {a} to {b}
                </Pill>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

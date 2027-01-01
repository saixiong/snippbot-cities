/**
 * The page of a city, the same for every one of them: a bar on top, the picture under it, floors or levels at its left, and
 * the panel at its right (on a phone a sheet at the bottom). What a press does is decided in desk.ts, what the panel says
 * comes from the city's `Content`, and how it looks from the variables of its theme. docs/SPEC_CITY_INTERFACE.md
 */
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { cityControls } from "../controls";
import { Boundary, messageOf } from "../react/town";
import { Button, cx, RootContext } from "../react/ui";
import { ChatBar, ChatTab, useCityChat } from "./chat";
import { Desk } from "./desk";
import { type Mark, Names } from "./names";
import { Pages, TABS, type Page as At } from "./pages";
import {
  NoThreeD,
  type Answer,
  type CityPlug,
  type CityScene,
  type Inset,
  type Point,
  type Ref,
  type Sound,
  type Tab,
  type TalkLine,
  type Use,
} from "./types";
import { guarded } from "./guard";
import { answered, asked, Late } from "./wait";
import { allFloors, clock, time } from "./words";

const NARROW = 760;
/** An upright tablet is laid out as a phone: beside the floors and the panel its picture would be a slit. */
const UPRIGHT = 900;
const ONE_ROW = 1840;
/** A page lower than this is a phone on its side. */
const LOW = 480;
const SHEET = { low: 0.17, half: 0.56, full: 0.92 } as const;
type Sheet = keyof typeof SHEET;
/** How often the city is asked how it stands, and how long it has for the answer. */
const ASK = 15_000;
const LONG = 12_000;
/** So long something that was done may take: a day of a city's life is a lot of work for a busy computer. */
const PATIENCE = 60_000;
/** Who and what is in a building may take a server longer to put together. */
const ROOMS = 30_000;
/** A drawing that isn't there after so long may never be. */
const SLOW = 45_000;
/** The list at the left of the picture takes so much of it. */
const LEFT = 200;
/** What is said over the picture stays so far from its edges. */
const EDGE = 8;

export interface CityHandle {
  scene: CityScene;
  desk: Desk;
}
export interface CityViewProps<S, I> {
  /** The first one with its `id` is kept: another object for the same city changes nothing, so it may be made anew with every
   * render. For another server give the view another `key`. */
  city: CityPlug<S, I>;
  /** the way out, to where one came from */
  onLeave?: { name: string; go(): void };
  /** for checks: the drawing and what is open in it */
  onScene?(h: CityHandle | null): void;
}
export function CityView<S, I>(p: CityViewProps<S, I>) {
  const kept = useRef(p.city);
  if (kept.current.id !== p.city.id) kept.current = p.city;
  // Another city in the same place is another page: nothing of the one before goes along.
  return (
    <Boundary
      key={p.city.id}
      fallback={(retry) => (
        <div className={cx("cv-root cv-lost", p.city.look)}>
          <div role="alert">
            <h2 className="tv-h2">{p.city.name} can't be shown.</h2>
            <p>Nothing in it is lost.</p>
            <Button look="main" onClick={retry}>
              Try again
            </Button>
          </div>
        </div>
      )}
    >
      <CityPage {...p} city={kept.current} />
    </Boundary>
  );
}

/** What is named besides the buildings: the floors of one that stands open with all of them, and people. */
const written = (scene: CityScene, desk: Desk, short: boolean): Mark[] => {
  const { what, floor } = desk.view;
  const all = what === "inside" && floor === "all" && desk.floors.length > 1;
  const floors = all ? desk.floors : [];
  return [
    ...floors.map(
      ({ name, use }, i): Mark => ({
        key: `floor ${i}`,
        name: short ? first(use) : `${name}: ${use}`,
        hit: { kind: "floor", floor: i },
        at: () => scene.edge(i),
        beside: true,
      }),
    ),
    ...scene.people().map(
      ({ key, name, words, id, over }): Mark => ({
        key: `person ${key}`,
        name: name.split(", ")[0], // what they are is told by a press
        hit: { kind: "person", words, id },
        at: over,
      }),
    ),
  ];
};

function CityPage<S, I>({ city, onLeave, onScene }: CityViewProps<S, I>) {
  const { client, content } = city;
  const [s, setS] = useState<S | null>(null);
  const [error, setError] = useState("");
  const [page, setPage] = useState<At>({ tab: "places", id: null });
  /** the picture's size, and how high the page is */
  const [box, setBox] = useState<[number, number, number]>([1280, 800, 900]);
  const [sheet, setSheet] = useState<Sheet>("low");
  const [full, setFull] = useState(false);
  /** what was chosen; until then the layout decides */
  const [named, setNames] = useState<boolean>();
  /** an hour that was chosen, or null for the city's own; undefined: nothing was chosen */
  const [light, setLight] = useState<number | null>();
  const [sound, setSound] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [menu, setMenu] = useState<{ id: "rides" | "light"; x: number; y: number } | null>(null); // prettier-ignore
  const [inside, setInside] = useState<{ id: string; is: I } | null>(null);
  const [lost, setLost] = useState(false); // who is inside couldn't be asked
  const [drawn, setDrawn] = useState<Drawn>("");
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState(""); // what is looked for
  const [toast, setToast] = useState<{ text: string; bad: boolean; n: number } | null>(null); // prettier-ignore
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const over2 = useRef<HTMLDivElement>(null);
  const tagBox = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  useMore(strip);
  const held = useRef<(CityHandle & { names: Names }) | null>(null);
  const noise = useRef<Sound | null>(null);
  const uid = useId();
  const desk = held.current?.desk ?? null;
  const scene = held.current?.scene ?? null;
  const view = desk?.view ?? null;
  const here = view?.id ?? "";
  const within = view?.what === "inside";

  // ------------------------------------------------------------ how the city stands
  const turn = useRef(0); // goes up when somebody does something
  // Whatever only reads ends with the page.
  const leaving = useRef<AbortController>(undefined);
  useEffect(() => {
    const leave = (leaving.current = new AbortController());
    return () => leave.abort();
  }, []);
  const asking = useRef<AbortController | null>(null);
  /** `anew`: also when an answer is on its way, which knows nothing of what was done since. */
  const refresh = useCallback(
    async (anew = false) => {
      if (asking.current && !anew) return;
      asking.current?.abort();
      const stop = (asking.current = new AbortController());
      const was = turn.current;
      const t = setTimeout(() => stop.abort(), LONG);
      // A client may know nothing of the signal, so it isn't waited for either.
      const ended = new Promise<never>((_, no) =>
        stop.signal.addEventListener("abort", () => no(stop.signal.reason)),
      );
      try {
        const now = await Promise.race([client.state(stop.signal), ended]);
        // Asked before something was done, it may be how the city was before that.
        if (was !== turn.current) return;
        setS(now);
        setError("");
      } catch (e) {
        if (asking.current === stop && was === turn.current)
          setError(messageOf(e));
      } finally {
        clearTimeout(t);
        if (asking.current === stop) asking.current = null;
      }
    },
    [client],
  );
  // (What a city gives back where nothing is promised must not reach React: it would be called at the end.)
  useEffect(() => void city.warm?.(), [city]);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), ASK);
    return () => {
      clearInterval(t);
      clearTimeout(pause.current);
      asking.current?.abort();
      asking.current = null;
    };
  }, [refresh]);
  const latest = useRef(s);
  latest.current = s;
  // What the page asks of the drawing by itself. One that breaks over it is gone, and the page goes on without.
  const broke = useRef<(why: unknown) => void>(() => {});
  const draw = useCallback((f: (x: CityHandle & { names: Names }) => void) => {
    if (!held.current) return;
    try {
      f(held.current);
    } catch (e) {
      broke.current(e);
    }
  }, []);
  useEffect(() => {
    if (s) draw((x) => city.update(x.scene, s));
  }, [city, s, draw]);

  // ------------------------------------------------------------ how it is laid out
  // By how high the page is, not the picture: the bar is as high as this makes it, and the picture has what it leaves.
  const [w, h, tall] = box;
  const narrow = w < NARROW || (w < UPRIGHT && tall > w);
  const tight = !narrow && w < 1200; // no room for long words in the bar
  const low = !narrow && tall < LOW; // a phone on its side
  // All in one row only where all of it always fits: a row that comes and goes moves the picture and the buttons.
  const one = !narrow && w >= ONE_ROW;
  // On a phone the city comes first: the sheet stays low and the names off until asked for. In an open building they say who is there.
  const names = named ?? (!narrow || within);
  useEffect(() => setMenu(null), [narrow]);
  useEffect(() => {
    const [e, all] = [stage.current, root.current];
    if (!e || !all) return;
    const size = () =>
      e.clientWidth &&
      setBox([e.clientWidth, e.clientHeight, all.clientHeight]);
    const o = new ResizeObserver(size);
    o.observe(e);
    o.observe(all);
    size();
    return () => o.disconnect();
  }, []);
  const floors = desk?.floors ?? [];
  const stairs = within && floors.length > 1; // there is a floor to choose
  const levels =
    view?.what === "city" && !view.ride && city.levels?.length
      ? city.levels
      : null;
  const listed = drawn === "yes" && (stairs || !!levels);
  const panelW = Math.min(385, Math.round(w * 0.36) + 40);
  const inset = useMemo<Inset>(
    () => ({
      left: listed && !narrow ? LEFT : 0,
      right: narrow || full ? 0 : panelW + 20,
      top: 10,
      bottom: narrow ? (sheet === "full" ? SHEET.half : SHEET[sheet]) * h : 10,
    }),
    [narrow, sheet, h, panelW, listed, full],
  );
  const covered = useRef(inset);
  covered.current = inset;
  useEffect(() => draw((x) => void x.scene.inset(inset)), [inset, draw]);

  // ------------------------------------------------------------ the panel
  // What was pressed may be gone with the list it was in, so the new page gets the focus.
  const jump = useRef(false);
  useEffect(() => {
    if (!jump.current) return;
    jump.current = false;
    const to = body.current?.querySelector<HTMLElement>("h2.tv-h2");
    if (to) to.tabIndex = -1;
    (to ?? body.current)?.focus({ preventScroll: true });
  }, [page]);
  const show = useCallback((to: At) => {
    jump.current = !!body.current?.contains(document.activeElement);
    setPage(to);
    body.current?.scrollTo?.(0, 0);
  }, []);
  const talking = useRef(false);
  talking.current = page.tab === "chat";
  const slim = useRef(narrow);
  slim.current = narrow;
  /** A name was pressed. A building's opens it, as a press on the building does. */
  const go = useCallback(
    (to: Ref) => {
      const d = held.current?.desk;
      if (to.to === "place" && d) {
        talking.current = false;
        return d.open(to.id);
      }
      if (slim.current) setSheet((x) => (x === "low" ? "half" : x));
      if (to.to === "tab") return show({ tab: to.id, id: null });
      if (to.to === "person") return show({ tab: "people", id: to.id });
      show({ tab: "places", id: to.id, part: to.to === "part" });
    },
    [show],
  );

  // ------------------------------------------------------------ the picture
  const shown = useRef({ names, light: null as number | null });
  shown.current.names = names;
  const nameOf = useRef((id: string) => id);
  nameOf.current = (id) => (s ? content.name(s, id) : id);
  const marks = useRef<() => string[]>(() => []);
  marks.current = () => (s ? content.landmarks(s) : []);
  const tell = useRef(onScene);
  tell.current = onScene;
  const ready = !!s;
  useEffect(() => {
    if (!ready || !canvas.current || !over.current || !over2.current) return;
    const [on, top, top2] = [canvas.current, over.current, over2.current];
    let [gone, broken, was] = [false, false, false];
    let off = () => {};
    /** the first picture is there, or none will come */
    let first = () => {};
    const drew = new Promise<void>((go) => (first = go));
    const fails = (why: unknown) => {
      console.error(why);
      if (gone || broken) return;
      broken = true;
      first();
      setDrawn(was ? "broke" : "failed");
      // Nothing more is asked of it. It may tell this from the middle of a picture, so it is ended after that.
      held.current = null;
      queueMicrotask(end);
    };
    broke.current = fails;
    const end = () => {
      off();
      off = () => {};
      setPlaying(false);
      setSound(false);
      setMenu(null);
      tell.current?.(null);
    };
    const start = async () => {
      let d: Desk | null = null;
      const made = await city.mount(on, latest.current!, {
        overlay: top,
        inset: covered.current,
        onPicture: () => {
          first();
          d?.picture();
          held.current?.names.picture();
        },
        onFloors: (list) => d?.setFloors(list),
        onRideOver: (to) => d?.arrived(to),
        onCaption: (c) => d?.setCaption(c),
        onFail: fails,
      });
      // A drawing may be there before its first picture is: until then there is nothing to press.
      await drew;
      if (gone || broken) return made.destroy();
      const scene = guarded(made, fails);
      d = new Desk(scene, {
        name: (id) => nameOf.current(id),
        canvas: () => on.getBoundingClientRect(),
        tag: () => tagBox.current?.getBoundingClientRect() ?? null,
        named: (x, y, slack) => held.current?.names.at(x, y, slack) ?? null,
        follow: (at) => {
          if (tagBox.current)
            tagBox.current.style.transform = put(at, on.clientWidth, covered.current); // prettier-ignore
        },
        cursor: (press) => (on.style.cursor = press ? "pointer" : "grab"),
        onOpen: (id) => {
          // On a phone the building needs the room that the sheet has.
          if (slim.current) setSheet((x) => (x === "full" ? "half" : "low"));
          // Whoever is talking about a building goes on talking in the next.
          if (!talking.current) show({ tab: "places", id });
        },
        onPerson: (id) => {
          if (!talking.current) show({ tab: "people", id });
        },
      });
      const label = new Names(top2, {
        ids: () => (d!.view.what === "inside" ? [] : [...new Set([...marks.current(), ...scene.near()])]), // prettier-ignore
        name: (id) => nameOf.current(id),
        marks: () => written(scene, d!, slim.current),
        // The one the pointer rests on has its name over it already, with "See Inside".
        top: (id, still) => (d!.tag?.id === id ? null : scene.top(id, still)),
        quiet: () => !!d!.view.ride,
        covered: () => covered.current,
        narrow: () => slim.current,
      });
      held.current = { scene, desk: d, names: label };
      const loose = [cityControls(on, d.hands), d.listen(redraw)];
      off = () => {
        for (const f of loose) f();
        d!.end();
        label.set(false);
        noise.current?.stop();
        noise.current = null;
        made.destroy();
        held.current = null;
      };
      draw(() => {
        scene.inset(covered.current);
        scene.hour(shown.current.light);
        label.set(shown.current.names);
        if (latest.current) city.update(scene, latest.current);
      });
      if (broken) return; // over one of these
      was = true;
      setDrawn("yes");
      tell.current?.({ scene: made, desk: d });
    };
    start().catch((e: unknown) => {
      if (gone) return;
      if (e instanceof NoThreeD) return setDrawn("no");
      console.error(e);
      // A part of the drawing that didn't arrive is asked for again only by a fresh page.
      const part = /import|module script|fetch/i.test(String(e));
      setDrawn(part ? "away" : "failed");
    });
    return () => {
      gone = true;
      first();
      end();
    };
  }, [city, ready, tries, show, draw]);
  useEffect(() => draw((x) => x.names.set(names)), [names, draw]);

  const glance = s ? content.glance(s) : null;
  // The light somebody asked the city for stays until they choose another.
  const wanted = glance?.light ?? null;
  useEffect(() => setLight(undefined), [wanted]);
  const lit = light === undefined ? wanted : light;
  shown.current.light = lit;
  useEffect(() => draw((x) => void x.scene.hour(lit)), [lit, drawn, draw]);

  // Who and what is in the place that is open. It is asked again as the city lives on.
  const subject = here || (page.tab === "places" && !page.part ? page.id : "");
  const now = useRef({ subject, client });
  now.current = { subject, client };
  useEffect(() => setLost(false), [subject]);
  const polls = useRef([0, 0]); // the last one asked, and the last one answered
  useEffect(() => {
    if (!subject || !s) return;
    const n = ++polls.current[0];
    const late = () =>
      now.current.subject !== subject ||
      now.current.client !== client ||
      n < polls.current[1];
    const read = (on: AbortSignal) => client.inside(subject, on);
    asked(read, ROOMS, "", leaving.current?.signal).then(
      (is) => {
        if (late()) return;
        polls.current[1] = n;
        setInside({ id: subject, is });
        setLost(false);
      },
      () => late() || setLost(true),
    );
  }, [client, subject, s]);
  const about = inside?.id === subject ? inside : null;
  useEffect(() => {
    if (about && scene && about.id === here)
      draw((x) => city.fill?.(x.scene, about.is));
  }, [city, scene, about, here, view?.what, draw]);

  // ------------------------------------------------------------ what one does
  const say = (text: string, bad: boolean) =>
    setToast((t) => ({ text, bad, n: (t?.n ?? 0) + 1 }));
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.bad ? 8000 : 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const look = useRef(""); // what is on the screen and in the panel
  look.current = `${here} ${view?.ride} ${page.tab} ${page.id}`;
  const send = async (work: () => Promise<Answer<unknown>>) => {
    const was = look.current;
    setBusy(true);
    const mine = ++turn.current;
    try {
      const r = await answered(
        work(),
        PATIENCE,
        "The city hasn't answered. It may still do it.",
        leaving.current?.signal,
      );
      const late = turn.current !== mine;
      turn.current++;
      // The guide changed something meanwhile: which of the two is how it stands now, only the city knows.
      if (late) void refresh(true);
      else setS(r.state as S);
      setError("");
      if (r.text) say(r.text, !r.ok);
      // Whoever has gone elsewhere since isn't fetched back.
      if (r.ok && r.ride && was === look.current) board(r.ride.id, r.ride.at);
      return r.ok;
    } catch (e) {
      turn.current++;
      say(messageOf(e), true);
      if (e instanceof Late) void refresh(true);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const board = (id: string, at?: string) => {
    if (held.current && !held.current.desk.ride(id, at))
      say("That ride doesn't go now.", true);
    else if (slim.current) setSheet("low"); // on a phone the picture needs the room
  };
  const ride = (id: string, at?: string) => {
    setMenu(null);
    board(id, at);
    canvas.current?.focus({ preventScroll: true });
  };
  const play = (place: string, lines: TalkLine[]) => {
    desk?.back(); // it is played in the city, not in the building that stands open
    setPlaying(true); // it may be over at once
    if (!scene?.play?.(place, lines, () => setPlaying(false))) {
      setPlaying(false);
      return say("That talk can't be played now.", true);
    }
    setSheet((x) => (x === "full" ? "half" : x));
  };
  const use: Use = {
    busy,
    drawn: drawn === "yes",
    send,
    go,
    ride,
    play: scene?.play ? play : undefined,
  };
  const chat = useCityChat({
    client: client as never,
    seen: () => held.current?.scene.seen() ?? null,
    shot: (wide) => held.current?.scene.shot(wide) ?? "",
    where: () => {
      const v = held.current?.desk.view;
      return `${v?.id} ${v?.ride}`;
    },
    show: (p) => {
      const d = held.current?.desk;
      if (p.ride) board(p.ride);
      else if (p.where === "city") d?.whole();
      else if (p.where === "show") watch();
      else if (p.where) d?.open(p.where);
    },
    changed: async () => {
      turn.current++; // whatever was asked before knows nothing of it
      await refresh(true);
      // A moment for its rooms to be made again.
      await new Promise<void>((r) => {
        if (root.current) pause.current = setTimeout(r, 900); // not when the page has closed meanwhile
      });
    },
  });
  const toggleSound = () => {
    if (!scene || !city.sound) return;
    noise.current ??= city.sound(scene);
    if (sound) noise.current.stop();
    else noise.current.start();
    setSound(!sound);
  };
  const event = s ? (city.show?.(s) ?? null) : null;
  const watch = () => {
    setMenu(null);
    if (event)
      event
        .run({
          ...use,
          client,
          light: setLight,
          whole: () => held.current?.desk.whole(),
        })
        .catch((e) => say(messageOf(e), true));
    canvas.current?.focus({ preventScroll: true });
  };

  // The button that led somewhere else is gone there, and the keys go on in the picture.
  const led = useRef(false);
  useEffect(() => {
    if (led.current && document.activeElement === document.body)
      canvas.current?.focus({ preventScroll: true });
    led.current = !!(here || view?.ride);
  }, [here, view?.ride, stairs]);
  useEffect(() => {
    if (!menu) return;
    const out = (e: PointerEvent) => {
      const on = e.target as Element | null;
      if (!on?.closest?.(".cv-menu, [aria-haspopup]")) setMenu(null);
    };
    document.addEventListener("pointerdown", out, true);
    return () => document.removeEventListener("pointerdown", out, true);
  }, [menu]);
  const escape = (e: Pick<KeyboardEvent, "key" | "defaultPrevented">) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    if (menu) {
      setMenu(null);
      const button = `[aria-controls="${uid}-${menu.id}"]`;
      root.current?.querySelector<HTMLElement>(button)?.focus();
    } else if (desk?.back()) return;
    else if (full) setFull(false);
  };
  // After a press on plain text nothing has the focus, and the page doesn't hear the key.
  const back = useRef(escape);
  back.current = escape;
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.target === document.body) back.current(e);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  /** The keys go on in the picture, or without one in the panel; in Full picture, where there is none, they wait there. */
  const home = () => {
    const e = drawn === "yes" ? canvas.current : body.current;
    (e ?? canvas.current)?.focus({ preventScroll: true });
  };
  // A button that took itself away takes the focus along.
  const last = useRef<Element | null>(null);
  useEffect(() => {
    if (!last.current || last.current.isConnected) return;
    last.current = null;
    if (document.activeElement === document.body) home();
  });

  // ------------------------------------------------------------ the page
  const rides = s ? (city.rides?.(s) ?? []) : [];
  const riding = rides.find((r) => r.id === view?.ride);
  // A city need not know itself among its places.
  const own = s ? content.name(s, city.id) : "";
  const name = own && own !== city.id ? own : city.name;
  const place = here ? nameOf.current(here) : "";
  const on = view?.floor;
  const standing = here
    ? `${place}${
        !within
          ? ", from outside"
          : floors.length < 2
            ? ""
            : typeof on === "number"
              ? `, ${floors[on]?.name.toLowerCase() ?? ""}`
              : `, ${allFloors(floors.length)}`
      }`
    : view?.ride
      ? (riding?.name ?? "a ride")
      : "the whole city";
  // A recording has nobody to talk to.
  const tabs = client.chat ? TABS : TABS.filter(([x]) => x !== "chat");
  const arrow = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const to =
      (tabs.findIndex(([x]) => x === page.tab) + by + tabs.length) %
      tabs.length;
    show({ tab: tabs[to][0], id: null });
    e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
  };
  const pick = (x: Tab) => {
    show({ tab: x, id: null });
    if (narrow) setSheet((y) => (y === "low" ? "half" : y));
    setFull(false); // or one wouldn't see it
  };
  const opener = (id: "rides" | "light", text: string, label?: string) => (
    <button
      type="button"
      className="tv-btn"
      aria-haspopup="true"
      aria-expanded={menu?.id === id}
      aria-controls={`${uid}-${id}`}
      aria-label={label}
      onClick={(e) => {
        const [a, b] = [e.currentTarget, root.current!].map((x) =>
          x.getBoundingClientRect(),
        );
        const at = { id, x: a.left - b.left, y: a.bottom - b.top + 6 };
        setMenu(menu?.id === id ? null : at);
      }}
    >
      {text} <span aria-hidden="true">▾</span>
    </button>
  );
  const d = desk!;
  const ups = view && listed && (
    <Steps
      narrow={narrow}
      label={stairs ? "Floors" : "Levels"}
      all={stairs ? first(allFloors(floors.length)) : "The whole city"}
      list={
        stairs
          ? floors
              .map((f, i) => ({
                id: String(i),
                name: f.name,
                line: [first(f.use), f.people && count(f.people)]
                  .filter(Boolean)
                  .join(", "),
              }))
              .reverse()
          : levels!.map((x) => ({ id: x.id, name: x.name, line: x.what }))
      }
      now={stairs ? (on === "all" ? null : String(on)) : view.level}
      go={(x) =>
        stairs ? d.floor(x === null ? "all" : Number(x)) : d.level(x)
      }
    />
  );
  const views: [string, string, () => void][] = [
    ["Zoom in", "+", () => d.zoom(1)],
    ["Zoom out", "−", () => d.zoom(-1)],
    ["Turn left", "⟲", () => d.turn(-1, 0)],
    ["Turn right", "⟳", () => d.turn(1, 0)],
    ["Look from higher", "↥", () => d.turn(0, 1)],
    ["Look from lower", "↧", () => d.turn(0, -1)],
  ];
  // Fingers do the others by themselves, so on a phone these two are the nearest.
  if (narrow) views.unshift(...views.splice(4));
  const lights: [string, number | null][] = [
    ["City time", null],
    ["Day", city.lights.day],
    ["Dusk", city.lights.dusk],
    ["Night", city.lights.night],
  ];
  const lightName =
    lit === null
      ? "City time"
      : (lights.find(([, x]) => x === lit)?.[0] ?? time(lit));
  /** Where one is: the building with its floor, or the ride. */
  const spot = (here || riding) && (
    <span className="cv-here" role="status">
      <b>{place || riding?.name}</b>
      <span>
        {!here
          ? "Drag to look round."
          : !within
            ? "Its outside."
            : about || !lost
              ? standing.slice(place.length + 2) || "Its inside."
              : "The city didn't say who is inside. Trying again."}
      </span>
    </span>
  );
  const opening = error ? (
    <div role="alert">
      <h2 className="tv-h2">{city.name} didn't open</h2>
      <p>{error} This page tries again by itself.</p>
      <Button look="main" onClick={() => void refresh()}>
        Try again
      </Button>
    </div>
  ) : (
    <p role="status">Opening {city.name}.</p>
  );
  /** the panel is away or too low to say that the city doesn't answer */
  const unseen = narrow ? sheet === "low" : full;
  const stale = s && error && (
    <p
      className={unseen ? "cv-toast cv-bad" : "cv-banner"}
      role={unseen ? undefined : "status"}
    >
      {error} This is how it was a moment ago. Trying again.
    </p>
  );
  /** The View group stays at the end of the bar while the other buttons are swiped; on a phone it goes with them. */
  const inRow = narrow || low;
  const turns = s && drawn === "yes" && (
    <span className="cv-turns" role="group" aria-label="View">
      {views.map(([x, sign, press]) => (
        <button key={x} type="button" aria-label={x} title={x} onClick={press}>
          {sign}
        </button>
      ))}
      {!narrow && (
        <button
          type="button"
          aria-label="Full picture"
          title={
            full ? "Show the panel again" : "Only the picture, without the panel" // prettier-ignore
          }
          aria-pressed={full}
          onClick={() => setFull(!full)}
        >
          ⛶
        </button>
      )}
    </span>
  );
  const tag = desk?.tag;
  const told = desk?.told;
  const ring = desk?.ring;
  const caption = desk?.caption;
  return (
    <RootContext.Provider value={root}>
      <div
        ref={root}
        className={cx(
          "cv-root",
          city.look,
          narrow && "cv-narrow",
          tight && "cv-tight",
          low && "cv-low",
          one && "cv-one",
          full && !narrow && "cv-full",
        )}
        onKeyDown={escape}
        onFocus={(e) => (last.current = e.target)}
        style={
          {
            "--cv-panel": `${panelW}px`,
            "--cv-sheet": `${SHEET[sheet] * 100}%`,
          } as CSSProperties
        }
      >
        <div className="cv-top">
          <header className="cv-head">
            {onLeave && (
              <Button label={onLeave.name} onClick={onLeave.go}>
                <span aria-hidden="true">↓</span>{" "}
                {narrow || tight ? "Leave" : onLeave.name}
              </Button>
            )}
            <div className="cv-title">
              <h1>{name}</h1>
              <p>
                {glance
                  ? narrow || tight
                    ? // There is no room for more on a phone.
                      clock(glance.hour)
                    : (glance.people ?? "\u00a0")
                  : "\u00a0"}
              </p>
            </div>
            {glance && (
              <button
                type="button"
                className={cx("cv-sky", glance.alarm && "cv-alarm")}
                title="The weather. Press for how the city is doing"
                onClick={() => pick("city")}
              >
                <b>{glance.weather}</b>
                {glance.weatherNote && <span>{glance.weatherNote}</span>}
              </button>
            )}
            {glance && !narrow && !tight && (
              <time className="cv-clock">{clock(glance.hour)}</time>
            )}
            {!narrow && !low && spot}
          </header>
          <nav className="cv-nav" aria-label="What to look at">
            <div
              ref={strip}
              className="cv-strip cv-buttons"
              onWheel={(e) => {
                // (a mouse has one wheel, and this row goes to the side)
                if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY;
              }}
            >
              {s && drawn === "yes" && view && (
                <>
                  {here || view.ride ? (
                    <Button look="main" onClick={() => d.back()}>
                      Back to the city
                    </Button>
                  ) : (
                    <Button onClick={() => d.whole()}>Whole city</Button>
                  )}
                  {here && !view.bare && (
                    <Button
                      onClick={() => (within ? d.exterior() : d.inside())}
                    >
                      {within ? "Exterior" : "See Inside"}
                    </Button>
                  )}
                  {(narrow || low) && spot}
                  {(rides.length > 0 || event) && opener("rides", "Rides")}
                  {opener(
                    "light",
                    lit === null ? "Light" : lightName,
                    `Light: ${lightName}`,
                  )}
                  <Button pressed={names} onClick={() => setNames(!names)}>
                    Names
                  </Button>
                  {city.sound && (
                    <Button pressed={sound} onClick={toggleSound}>
                      Sound
                    </Button>
                  )}
                  {playing && (
                    <Button
                      look="main"
                      onClick={() => {
                        scene?.hush?.();
                        setPlaying(false);
                      }}
                    >
                      End talk
                    </Button>
                  )}
                </>
              )}
              {s && !client.tour && !(narrow && playing) && (
                <>
                  <Button
                    busy={busy}
                    onClick={() => void send(() => client.wait(1))}
                  >
                    Let an hour pass
                  </Button>
                  {client.run && (
                    <Button
                      pressed={!!glance?.running}
                      busy={busy}
                      onClick={() =>
                        void send(() => client.run!(!glance?.running))
                      }
                    >
                      Time runs by itself
                    </Button>
                  )}
                </>
              )}
              {inRow && turns}
            </div>
            {!inRow && turns}
          </nav>
          {narrow && ups}
        </div>
        <div className="cv-stage" ref={stage}>
          <canvas
            key={`${city.id} ${tries}`}
            ref={canvas}
            className="cv-canvas"
            tabIndex={drawn === "yes" ? 0 : -1}
            role={drawn === "yes" ? "application" : undefined}
            aria-hidden={drawn !== "yes"}
            aria-label={`A drawing of ${name}. ${HOW}`}
          />
          <div ref={over} className="cv-over" />
          <div ref={over2} className="cv-over" aria-hidden="true" />
          <div className="cv-over">
            {ring && (
              <i
                key={ring.n}
                className="cv-ring"
                style={{ left: ring.at[0], top: ring.at[1] }}
              />
            )}
            {tag && (
              <div
                ref={tagBox}
                className={cx("cv-tag", !tag.id && "cv-who")}
                style={{ transform: put(tag.at, w, inset) }}
              >
                <b>{tag.words}</b>
                {tag.id && tag.inside && (
                  <span className="cv-see">See Inside</span>
                )}
              </div>
            )}
            {told && (
              <p
                key={`told${told.n}`}
                className="cv-tag cv-who cv-told"
                role="status"
                style={{ transform: put(told.at, w, inset) }}
              >
                {told.words}
              </p>
            )}
          </div>
          {s && drawn !== "yes" && (
            <Card
              drawn={drawn}
              waiting={city.waiting}
              again={() => {
                setDrawn("");
                setTries((n) => n + 1);
              }}
            />
          )}
          {!s && narrow && <div className="cv-glass cv-wait">{opening}</div>}
          {!narrow && ups}
          {caption && (
            <section className="cv-glass cv-caption" aria-label="This ride">
              <p className="cv-soft">{caption.count}</p>
              <h2 className="tv-h2">{caption.title}</h2>
              <p>{caption.text}</p>
              <div className="tv-row tv-wrap">
                <Button
                  disabled={caption.first}
                  onClick={() => scene?.steerRide?.("back")}
                >
                  Back
                </Button>
                {!caption.still && (
                  <Button
                    look="main"
                    onClick={() =>
                      scene?.steerRide?.(caption.paused ? "go" : "pause")
                    }
                  >
                    {caption.paused ? "Go on" : "Pause"}
                  </Button>
                )}
                <Button
                  disabled={caption.last}
                  onClick={() => scene?.steerRide?.("next")}
                >
                  Skip
                </Button>
                {caption.at && (
                  <Button onClick={() => d.open(caption.at!)}>
                    See Inside
                  </Button>
                )}
              </div>
            </section>
          )}
          {(!full || narrow) && (
            <aside className="cv-glass cv-panel" aria-label={`About ${name}`}>
              {narrow && (
                <div className="cv-grab">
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
                className="cv-tabs"
                role="tablist"
                aria-label={name}
                onKeyDown={arrow}
              >
                {tabs.map(([x, label]) => (
                  <button
                    key={x}
                    type="button"
                    role="tab"
                    id={`${uid}-${x}`}
                    aria-selected={page.tab === x}
                    aria-controls={`${uid}-panel`}
                    tabIndex={page.tab === x ? 0 : -1}
                    disabled={!s}
                    onClick={() => pick(x)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {!unseen && stale}
              <div
                ref={body}
                className="cv-body"
                role="tabpanel"
                id={`${uid}-panel`}
                aria-labelledby={`${uid}-${page.tab}`}
                tabIndex={-1}
              >
                {s ? (
                  page.tab === "chat" ? (
                    <ChatTab
                      chat={chat}
                      asks={city.asks}
                      made={city.made?.(s) ?? []}
                      busy={busy}
                      undo={
                        client.undo && (() => void send(() => client.undo!()))
                      }
                    />
                  ) : (
                    <Pages
                      content={content}
                      s={s}
                      inside={about?.is ?? null}
                      page={page}
                      use={use}
                      tour={!!client.tour}
                      open={within || view?.bare ? here : ""}
                      hasInside={(id) => desk?.hasInside(id) ?? true}
                      lost={lost && !about}
                      words={words}
                      look={setWords}
                      act={(x, act, item) =>
                        send(() => client.act(x, act, item))
                      }
                      wait={(n) => void send(() => client.wait(n))}
                      reset={
                        client.reset &&
                        (() => void send(() => client.reset!()).then(chat.load))
                      }
                    />
                  )
                ) : (
                  !narrow && opening
                )}
              </div>
              {s && chat.state?.on && !(narrow && sheet === "low") && (
                <ChatBar
                  chat={chat}
                  where={standing}
                  open={() => pick("chat")}
                  leave={home}
                />
              )}
            </aside>
          )}
          <div className="cv-toasts" role="status" aria-live="polite">
            {unseen && stale}
            {toast && (
              <p
                key={toast.n}
                className={cx("cv-toast", toast.bad && "cv-bad")}
              >
                {toast.text}
              </p>
            )}
          </div>
        </div>
        {menu && (
          <Menu
            id={`${uid}-${menu.id}`}
            label={menu.id === "rides" ? "Rides" : "Light"}
            x={Math.min(menu.x, w - 330)}
            y={menu.y}
          >
            {menu.id === "rides" ? (
              <>
                {rides.map((r) => (
                  <Item
                    key={r.id}
                    name={r.name}
                    what={r.shut ?? r.what}
                    off={!!r.shut}
                    on={r.id === view?.ride}
                    go={() => ride(r.id)}
                  />
                ))}
                {event && (
                  <>
                    <h3>Watch</h3>
                    <Item name={event.name} what={event.what} go={watch} />
                  </>
                )}
              </>
            ) : (
              <>
                <div className="tv-row tv-wrap">
                  {lights.map(([x, hour]) => (
                    <Button
                      key={x}
                      look="small"
                      pressed={lit === hour}
                      onClick={() => setLight(hour)}
                    >
                      {x}
                    </Button>
                  ))}
                </div>
                <label className="cv-hour">
                  <span>
                    Hour of the picture{" "}
                    <b>{time(lit ?? (glance?.hour ?? 0) % 24)}</b>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={23.75}
                    step={0.25}
                    value={lit ?? (glance?.hour ?? 0) % 24}
                    aria-valuetext={time(lit ?? (glance?.hour ?? 0) % 24)}
                    onChange={(e) => setLight(Number(e.target.value))}
                  />
                </label>
                <p className="cv-soft">
                  Only the light of the picture. The city's own time goes on.
                </p>
              </>
            )}
          </Menu>
        )}
      </div>
    </RootContext.Provider>
  );
}
const HOW =
  "Drag to the side to turn, up and down to move, hold the space bar and drag to move every way, hold shift and drag up and down to look from higher or lower, press something to go inside it. Arrow keys move, with shift they turn and look from higher or lower, plus and minus zoom, Q and E turn, Page Up and Page Down go through the floors, Enter goes inside what is in the middle, Escape goes back. Everything here is also in the panel.";
const count = (n: number) => (n === 1 ? "1 person" : `${n} people`);
const first = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);
/** Over a point, with its foot on it, and all of it on what is free of the picture (`w` wide). */
const put = ([x, y]: Point, w: number, free: Inset) => {
  const [from, to] = [free.left + EDGE, w - free.right - EDGE];
  return `translate(clamp(${from.toFixed(1)}px, ${x.toFixed(1)}px - 50%, ${to.toFixed(1)}px - 100%), max(20px, ${y.toFixed(1)}px - 100%))`;
};

/** "": it is being made; "no": this browser can't; "failed": it couldn't be made; "away": a part of it didn't arrive;
 * "broke": it was there, and stopped. */
type Drawn = "" | "yes" | "no" | "failed" | "away" | "broke";
const WHY: Record<Exclude<Drawn, "" | "yes">, string> = {
  no: "This browser can't draw the city in 3D.",
  failed: "The drawing of the city couldn't be made.",
  away: "A part of the city's drawing didn't arrive.",
  broke: "The drawing of the city stopped.",
};
/** While there is no drawing: why, and what helps. Everything in the panel works all the same. */
function Card({
  drawn,
  waiting,
  again,
}: {
  drawn: Exclude<Drawn, "yes">;
  waiting: string;
  again(): void;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (drawn) return;
    const t = setTimeout(() => setSlow(true), SLOW);
    return () => clearTimeout(t);
  }, [drawn]);
  // A browser remembers a part that didn't arrive, and what is being made can't be called off: that takes a fresh page.
  const fresh = drawn === "away" || slow;
  return (
    <div className="cv-glass cv-wait" role="status">
      <p>
        {drawn
          ? `${WHY[drawn]} Everything in it is still in the panel.`
          : slow
            ? "This takes longer than it should. Everything in the city is in the panel already."
            : waiting}
      </p>
      {!drawn && <i className="cv-bar" />}
      {(drawn || slow) && (
        <Button look="main" onClick={fresh ? () => location.reload() : again}>
          {fresh ? "Load the page again" : "Try again"}
        </Button>
      )}
    </div>
  );
}

/** A row to swipe says at its edges on which side it goes on (`data-more`, for the style). */
function useMore(row: RefObject<HTMLElement | null>) {
  const look = useRef(() => {
    const e = row.current;
    if (!e) return;
    const rest = e.scrollWidth - e.clientWidth - e.scrollLeft;
    const more = `${e.scrollLeft > 4 ? "before " : ""}${rest > 4 ? "after" : ""}`;
    if (e.dataset.more !== more) e.dataset.more = more;
  }).current;
  useEffect(look); // what is in it may be another
  useEffect(() => {
    const e = row.current;
    if (!e) return;
    const o = new ResizeObserver(look);
    o.observe(e);
    e.addEventListener("scroll", look, { passive: true });
    return () => {
      o.disconnect();
      e.removeEventListener("scroll", look);
    };
  }, [row, look]);
}

/** Which floor of the house, or which level of the city: at the left, the highest on top; on a phone a row to swipe. */
function Steps({
  narrow,
  label,
  all,
  list,
  now,
  go,
}: {
  narrow: boolean;
  label: string;
  all: string;
  list: { id: string; name: string; line?: string }[];
  now: string | null;
  go(id: string | null): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useMore(box);
  useEffect(() => {
    const e = box.current;
    const on = e?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!e || !on) return;
    e.scrollTo?.({
      top: on.offsetTop - (e.clientHeight - on.offsetHeight) / 2,
      left: on.offsetLeft - (e.clientWidth - on.offsetWidth) / 2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [now, label]);
  const one = (id: string | null, name: string, line?: string) => (
    <button
      key={id ?? "all"}
      type="button"
      aria-pressed={now === id}
      onClick={() => go(id)}
    >
      <b>{name}</b>
      {line && <span>{line}</span>}
    </button>
  );
  const steps = list.map((x) => one(x.id, x.name, x.line));
  return (
    <div
      ref={box}
      className={cx("cv-steps", narrow ? "cv-strip" : "cv-glass")}
      role="group"
      aria-label={label}
    >
      {one(null, all)}
      {/* On a phone one goes up to the right. */}
      {narrow ? steps.reverse() : steps}
    </div>
  );
}

function Menu({
  id,
  label,
  x,
  y,
  children,
}: {
  id: string;
  label: string;
  x: number;
  y: number;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current
      ?.querySelector<HTMLElement>('button:not([aria-disabled="true"])')
      ?.focus({ preventScroll: true });
  }, []);
  const step = (e: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!by || (e.target as Element).tagName === "INPUT") return;
    e.preventDefault();
    const all = [...box.current!.querySelectorAll<HTMLElement>("button")];
    const at = all.indexOf(document.activeElement as HTMLElement);
    all[(at + by + all.length) % all.length]?.focus();
  };
  return (
    <div
      ref={box}
      id={id}
      className="cv-glass cv-menu"
      role="group"
      aria-label={label}
      style={{ left: Math.max(10, x), top: y }}
      onKeyDown={step}
    >
      {children}
    </div>
  );
}
function Item({
  name,
  what,
  off,
  on,
  go,
}: {
  name: string;
  what: string;
  off?: boolean;
  on?: boolean;
  go(): void;
}) {
  return (
    <button
      type="button"
      className="cv-item"
      aria-disabled={off || undefined}
      aria-pressed={on}
      onClick={() => !off && go()}
    >
      <b>{name}</b>
      <span>{what}</span>
    </button>
  );
}

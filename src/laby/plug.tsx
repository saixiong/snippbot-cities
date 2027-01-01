/**
 * Labyrinth under the one interface of all cities (src/city): its server, its drawing and its content. The bar, the panel, the
 * pointer and the keys are the module's; nothing here has a control of its own.
 */
import { NoThreeD, type CityClient, type CityPlug, type CityScene, type Seen, type Sound } from "../city/types";
import { contentFor, ID } from "./content";
import { Clock } from "./page/clock";
import type { LabyScene } from "./page/scene";
import { Sound as Noise } from "./page/sound";
import { RIDES, type LabyClient, type LabyInside, type LabyRide, type LabySeen, type LabyState } from "./page/types";
import { floorName, PARTS, useOf } from "./register";
import type { Placed } from "./rooms/people";
import { doing, listed, livingIn, roleOf, type Listed } from "./page/listed";

/** The drawing with its own handle, for checks. */
export interface LabyCity extends CityScene {
  laby: LabyScene;
  fill(inside: LabyInside): void;
  update(s: LabyState): void;
  noise(): Sound;
}
const CALM = "(prefers-reduced-motion: reduce)";
/** Day, Dusk and Night: noon in the gorge, the glim halfway down the Tree, and the second city awake. */
const LIGHTS = { day: 12, dusk: 19.2, night: 23 };
/** The Kindling is shown from so much before it begins, and an hour of it takes so many seconds. */
const [BEFORE, SLOW] = [0.3, 20];
/** the light that the interface is told of while it plays: every quarter of an hour, as its slider goes */
const quarter = (h: number) => Math.floor(h * 4) / 4;

const plainly = (seen: Seen): LabySeen => ({ ...{ floors: [], near: [], light: 12, changes: 0, from: null }, ...seen });
const client = (c: LabyClient, passes: () => void, drawn: (id: string) => Placed[] | null): CityClient<LabyState, LabyInside> => ({
  state: (signal) => c.state(signal),
  // (asked whenever the panel is written: they go from floor to floor while it is open)
  inside: async (id, signal) => ({ ...(await c.inside(id, signal)), drawn: () => drawn(id) }),
  wait(hours) {
    passes();
    return c.wait(hours);
  },
  run: (on) => c.run(on),
  undo: () => c.change({ do: "undo" }),
  reset: () => c.reset(),
  chat: (signal) => c.chat(signal),
  look: (seen) => c.look(plainly(seen)),
  say: (text, seen, shot, on, signal) =>
    // the guide's word for the great event is this city's own
    c.say(text, plainly(seen), (p) => on(p.t === "show" && p.where === "kindling" ? { t: "show", where: "show" } : p), signal, shot),
  async act(place, action, item) {
    const r = await c.act(place, action, item);
    return action === "slide" && r.ok ? { ...r, ride: { id: "laugh" } } : r;
  },
});

/** Asked of a canvas of its own: the one of the city gets its picture only once. */
const draws = () => {
  const g = document.createElement("canvas").getContext("webgl2");
  g?.getExtension("WEBGL_lose_context")?.loseContext();
  return !!g;
};
const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Who somebody in an open house is, by the panel's list of it. In a place nobody knows them by name. */
export function whoIsIt(list: readonly Listed[] | null, p: Placed): string {
  const one = list?.find((x) => x.id === p.folk.id);
  return one ? `${one.name}, ${one.is}. ${first(one.does)}.` : `${first(roleOf(p))}. ${first(doing(p))}.`;
}

/** "The Mirror" and "a stall on Barter" are where one is; "dance on Song" is something one does. */
const isPlace = (s: string) => /^(a|an|the) |^[A-Z]/.test(s);
/** Who somebody outdoors is, and what they are out for. The drawing puts its reasons together from pieces that don't always go
 * with each other ("to work to dance on Song", "being lost, somewhere near fish over the Underglow"): here they do. */
export function whoIsOut(name: string, why: string): string {
  const after = (start: string) => (why.startsWith(start) ? why.slice(start.length) : "");
  const does = () => {
    const [lost, leaf] = [after("being lost, somewhere near "), after("to carry a sealed leaf to ")];
    if (lost) return isPlace(lost) ? `Lost, somewhere near ${lost}` : `Lost${/ on [A-Z]\w+$/.exec(lost)?.[0].replace(" on", ", somewhere on") ?? ""}`;
    if (leaf) return `Out to carry a sealed leaf${isPlace(leaf) ? ` to ${leaf}` : ""}`;
    const [work, going] = [after("to work to "), after("going to ")];
    if (work) return `Out to ${isPlace(work) ? "work at " : ""}${work}`;
    if (going) return isPlace(going) ? `On the way to ${going}` : `Out to ${going}`;
    return why.replace(/^to /, "Out to ").replace(" at run in ", " in ");
  };
  return why ? `${name}. ${does()}.` : `${name}.`;
}

export function labyrinth(c: LabyClient): CityPlug<LabyState, LabyInside> {
  const clock = new Clock();
  const calm = typeof matchMedia === "function" ? matchMedia(CALM) : null;
  /** plays the great event in the drawing that is there; tells the light it is at */
  let play: ((from: number, to: number, tell: (h: number) => void) => void) | null = null;
  /** who is drawn in the open building; `booked`: they are those the city says are there */
  let there: { id: string; people: Placed[]; booked: boolean } = { id: "", people: [], booked: false };
  const drawn = (id: string) => (there.id === id && there.booked ? there.people : null);
  return {
    id: ID,
    name: "Labyrinth",
    look: "city-labyrinth",
    waiting: "Growing the city…",
    client: client(c, () => clock.pass(calm?.matches), drawn),
    content: contentFor(c),
    lights: LIGHTS,
    asks: ["What do I see?", "Close the dusk arm.", "Make it rain.", "Show me the Kindling."],
    made: (s) => s.made.log.map((text) => ({ text })).reverse(),
    rides: () => RIDES,
    show: (s) => ({
      name: "The Kindling",
      what: "The light comes down the Tree at dusk. It takes about a minute.",
      async run(use) {
        use.whole();
        play?.(s.kindling.from - BEFORE, s.kindling.from + s.kindling.long, use.light);
      },
    }),
    sound: (scene) => (scene as LabyCity).noise(),
    async mount(canvas, s, o) {
      if (!draws()) throw new NoThreeD();
      const { mountLaby } = await import("./page/scene");
      let each = () => {};
      let floors: { id: string; uses: string[] } = { id: "", uses: [] };
      let within: LabyInside | null = null;
      there = { id: "", people: [], booked: false };
      /** the panel's list of the open home, for the names in the picture and for the guide */
      const list = () => {
        const living = within?.id === floors.id ? livingIn(within) : null;
        return living && listed(drawn(floors.id), living);
      };
      const tell = () => {
        // (as many as one sees there; before that, as the city says)
        const on = there.id === floors.id ? there.people.map((p) => p.room) : (list() ?? []).filter((p) => !p.out).map((p) => p.floor);
        o.onFloors(floors.uses.map((use, i) => ({ name: floorName(i), use: useOf(use), people: on.filter((f) => f === i).length })));
      };
      clock.told(s.hour, s.running, performance.now());
      const h = mountLaby(canvas, {
        calm: calm?.matches,
        hourNow: () => s.light ?? s.hour % 24,
        onFail: o.onFail,
        desk: {
          inset: o.inset,
          onPicture() {
            each();
            o.onPicture();
          },
          onFloors(id, uses) {
            floors = { id, uses };
            tell();
          },
          onThere(id, people, booked) {
            there = { id, people, booked };
            if (id === floors.id) tell();
          },
          onRideOver: (at) => {
            dark = dim = false;
            o.onRideOver(at);
          },
          out: whoIsOut,
          who: (p) => whoIsIt(list(), p),
          called: (p) => list()?.find((x) => x.id === p.folk.id)?.name,
        },
      });
      try {
        await h.ready;
      } catch (e) {
        h.dispose();
        throw e;
      }
      const d = h.desk!;
      /** the hour somebody chose for the picture; null: the city's own */
      let chosen: number | null = s.light;
      /** what the drawing was given last: the light, and the hour the city lives at */
      let [lit, lived] = [NaN, NaN];
      /** The night gondola takes the city to the night until it ends: `dim`, so is its light until somebody chooses another. */
      let [dark, dim] = [false, false];
      let show: { at: number; to: number; t: number; told: number; tell(h: number): void } | null = null;
      let changes = s.changes;
      const sound = new Noise();
      let [heard, still] = [0, false];
      const hear = () => {
        sound.hear(h.ear(), still);
        heard = requestAnimationFrame(hear);
      };
      each = () => {
        const t = performance.now();
        const own = clock.hour(t);
        let to = dim ? 22 : (chosen ?? own ?? 12);
        if (show) {
          show.at = Math.min(show.to, show.at + Math.min(0.25, (t - show.t) / 1000) / SLOW);
          show.t = t;
          to = show.at;
          if (quarter(to) !== show.told) show.tell((show.told = quarter(to)));
          if (show.at >= show.to) {
            chosen = show.at;
            show = null;
          }
        }
        // (a light that somebody chose is only that: who is where goes on by the city's own hour)
        const lives = show ? to : dark ? 22 : (own ?? to);
        if (to !== lit || lives !== lived) h.hour((lit = to), (lived = lives));
      };
      each();
      play = (from, to, say) => {
        dark = dim = false;
        show = { at: from, to, t: performance.now(), told: NaN, tell: say };
      };
      const quiet = () => h.calm(!!calm?.matches);
      calm?.addEventListener?.("change", quiet);
      const city: LabyCity = {
        ...d,
        laby: h,
        ride(id, at) {
          dark = dim = false;
          if (!d.ride(id, at)) return false;
          // (the light stays where the Kindling had come to)
          if (id && show) [chosen, show] = [show.at, null];
          dark = dim = id === "gondola";
          return true;
        },
        seen() {
          const x = h.seen();
          const all = x.id === floors.id ? list() : null;
          return {
            ...{ what: x.what, id: x.id, floor: x.floor, from: x.from as LabyRide | null, near: h.near(), light: lit, changes },
            floors:
              x.what === "inside" && x.id === floors.id
                ? floors.uses.map((use, i) => ({
                    ...{ name: floorName(i), use: useOf(use) },
                    people: (all ?? []).filter((p) => p.floor === i).map((p) => ({ name: p.name, does: p.does, out: p.out })),
                  }))
                : [],
          } satisfies LabySeen;
        },
        hour(x) {
          // (what the interface was told by the Kindling comes back from it)
          if (show && x === show.told) return;
          show = null;
          dim = false;
          chosen = x;
          each();
        },
        fill(x) {
          within = x;
          const living = livingIn(x);
          if (living) d.booked(x.id, living);
          if (x.id === floors.id) tell();
        },
        update(now) {
          changes = now.changes;
          clock.told(now.hour, now.running, performance.now());
          h.closed(now.glim.closed);
          h.weather(now.made.mood?.is ?? now.mood);
          still = now.glim.hush;
        },
        noise: () => ({
          start() {
            sound.start(PARTS.map((p) => p.note));
            cancelAnimationFrame(heard);
            hear();
          },
          stop() {
            cancelAnimationFrame(heard);
            sound.stop();
          },
        }),
        destroy() {
          calm?.removeEventListener?.("change", quiet);
          cancelAnimationFrame(heard);
          sound.dispose();
          play = null;
          h.dispose();
        },
      };
      city.update(s);
      return city;
    },
    update: (scene, s) => (scene as LabyCity).update(s),
    fill: (scene, inside) => (scene as LabyCity).fill(inside),
  };
}

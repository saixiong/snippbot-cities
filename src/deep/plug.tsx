/**
 * Lavahold under the one interface of all cities (src/city): its server, its drawing and its content. The bar, the panel,
 * the pointer and the keys are the module's; nothing here has a control of its own.
 */
import {
  NoThreeD,
  type CityClient,
  type CityPlug,
  type CityScene,
  type Floor,
  type Ride,
  type Seen,
} from "../city/types";
import { messageOf } from "../react/town";
import { along, content, ID, type Within } from "./content";
import type { DeepHandle, DeepRide } from "./mount";
import { BUILDING } from "./register";
import type { DeepClient, DeepInside, DeepSeen, DeepState } from "./types";
import type { FirstPerson } from "./views";

/** The drawing with its own handle, for checks. */
export interface DeepScene extends CityScene {
  deep: DeepHandle;
}
interface Scene extends DeepScene {
  state(s: DeepState): void;
  fill(x: DeepInside): void;
}
const RIDES: (Ride & { id: FirstPerson })[] = [
  {
    id: "lava",
    name: "Follow the lava",
    what: "From the fall to the bed, past what it drives.",
  },
  {
    id: "ship",
    name: "Airship",
    what: "Down the hole, round the fall and in to the dock.",
  },
  {
    id: "cart",
    name: "Ore wagon",
    what: "Over a bridge to the mountain and back.",
  },
  {
    id: "lift",
    name: "Lift",
    what: "Up past the houses, and a slow look round.",
  },
];
/** While the hole in the roof is closed. */
const SHUT = "The hole is closed, so nothing flies.";
const still = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** What is told of the screen when there is no drawing on it. */
const plainly = (seen: Seen): DeepSeen => ({
  ...{ floors: [], near: [], light: 12, from: null },
  ...seen,
});
const client = (c: DeepClient): CityClient<DeepState, DeepInside> => ({
  tour: c.tour,
  state: (signal) => c.state(signal),
  inside: (id, signal) => c.inside(id, signal),
  act: (place, action, item) => c.act(place, action, item),
  wait: (hours) => c.wait(hours),
  run: c.run && ((on) => c.run!(on)),
  undo: c.change && (() => c.change!({ do: "undo" })),
  reset: () => c.reset(),
  chat: c.chat && ((signal) => c.chat!(signal)),
  look: c.look && ((seen) => c.look!(plainly(seen))),
  say:
    c.say && ((text, seen, shot, on, signal) =>
      c.say!(text, plainly(seen), shot, on, signal)),
});

/** What the drawing and the interface have to tell each other while it goes. */
interface Told {
  s: DeepState;
  /** the end of the talk that plays */
  done?(): void;
  /** the floor to go to, once the floors of what was opened are there */
  floor: Floor;
  ride: DeepRide | null;
  /** the ride has something new to say. It says it already while it begins; the interface listens from the next picture on. */
  fresh: boolean;
}
/** What stands open is told by the interface; the drawing only follows. */
function scene(h: DeepHandle, told: Told): Scene {
  let [at, within]: [string, boolean] = ["", false];
  let known: DeepInside | null = null;
  return {
    ...h.desk,
    deep: h,
    open(id, floor) {
      if (at !== id) {
        if (!h.alone(id)) return false;
        h.select({ kind: BUILDING[id] ? "building" : "place", id });
        told.floor = floor;
      } else h.floor(floor); // also from outside: it keeps the floor one was on
      [at, within] = [id, true];
      if (known?.id === id) h.inside(known);
      return true;
    },
    exterior(id) {
      if (at !== id && !h.alone(id)) return;
      [at, within] = [id, false];
      h.inside(null);
    },
    leave() {
      [at, within] = ["", false];
      h.alone(null);
    },
    whole() {
      [at, within] = ["", false];
      h.select(null);
      h.focus("city");
    },
    ride(id) {
      if (id === "ship" && told.s.mood === "closed") return false;
      told.ride = null; // of the one before
      h.view(id as FirstPerson | null);
      told.fresh = true;
      return true;
    },
    steerRide: (what) => h.ride(what),
    seen: () => h.seen(),
    shot: (wide) => h.shot(wide),
    hour: (x) => h.setHour(x),
    inset: (i) => h.setInset(i),
    play(place, lines, done) {
      told.done = undefined; // of the talk before
      if (!h.play(place, lines)) return false;
      [at, within] = ["", false];
      told.done = done;
      return true;
    },
    hush() {
      told.done = undefined;
      h.stop();
    },
    destroy: () => h.destroy(),
    state(x) {
      told.s = x;
      told.fresh ||= !!told.ride; // its contraption may stand still by now
      h.setState(x);
    },
    fill(x) {
      known = x;
      if (at !== x.id) return;
      if (within) h.inside(x);
      else h.prepare(x);
    },
  };
}

export function lavahold(c: DeepClient): CityPlug<DeepState, DeepInside> {
  /** on which floor of what stands open each of them is, for the list of who is there */
  let on: { id: string; floor: Record<string, string> } = { id: "", floor: {} };
  return {
    id: ID,
    name: "Lavahold",
    look: "city-lavahold",
    waiting: "Lighting the lamps…",
    client: client(c),
    content: {
      ...content,
      place: (s, id, inside) => {
        const x: Within | null = inside && { ...inside };
        if (x && on.id === id) x.on = on.floor;
        return content.place(s, id, x);
      },
    },
    lights: { day: 12.5, dusk: 18.6, night: 1 },
    asks: [
      "What am I looking at?",
      "Add a workshop at the top.",
      "Paint the walls copper here.",
      "Shut the hammers.",
    ],
    made: (s) =>
      (s.made?.log ?? []).map((x) => ({
        text: `${x.where}: ${x.text}`,
        hour: x.hour,
      })),
    rides: (s) =>
      RIDES.map((r) =>
        r.id === "ship" && s.mood === "closed" ? { ...r, shut: SHUT } : r,
      ),
    async mount(canvas, s, o) {
      try {
        const { mountDeep } = await import("./mount");
        const told: Told = { s, floor: "all", ride: null, fresh: false };
        let open = "";
        const h = mountDeep(canvas, s, {
          desk: true,
          overlay: o.overlay,
          inset: o.inset,
          onPicture() {
            if (told.fresh) {
              told.fresh = false;
              o.onCaption?.(told.ride && along(told.s, told.ride, still()));
            }
            o.onPicture();
          },
          onFail: o.onFail,
          onSelect: () => {},
          onPlayed: () => told.done?.(),
          onRide(r) {
            [told.ride, told.fresh] = [r, true];
          },
          onAlone: (id) => (open = id ?? ""),
          onFloors(list) {
            // (of a house with one floor there is nothing to say)
            const all = list.length > 1 ? list : [];
            on = {
              id: open,
              floor: Object.fromEntries(
                all.flatMap((f) => f.people.map((who) => [who, f.name])),
              ),
            };
            o.onFloors(
              list.map((f) => ({
                name: f.name,
                use: f.use,
                people: f.here,
              })),
            );
            const to = told.floor;
            if (typeof to !== "number" || !list[to]) return;
            told.floor = "all";
            h?.floor(to);
          },
        });
        if (!h) throw new NoThreeD();
        return scene(h, told);
      } catch (e) {
        if (!(e instanceof NoThreeD)) o.onFail(messageOf(e));
        throw e;
      }
    },
    update: (x, s) => (x as Scene).state(s),
    fill: (x, inside) => (x as Scene).fill(inside),
  };
}

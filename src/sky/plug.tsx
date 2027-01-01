/**
 * High Skerry under the one interface of all cities (src/city): its server, its drawing and its content. The bar, the
 * panel, the pointer and the keys are the module's; nothing here has a control of its own.
 */
import {
  NoThreeD,
  type CityClient,
  type CityPlug,
  type CityScene,
  type Seen,
} from "../city/types";
import { messageOf } from "../react/town";
import { content, ID } from "./content";
import { warmCrowd } from "./folk/crowd-engine";
import type { SkyHandle } from "./mount";
import { BUILDING } from "./register";
import type { SkyClient, SkyInside, SkySeen, SkyState } from "./types";
import type { FirstPerson } from "./views";

/** The drawing with its own handle, for checks. */
export interface SkyScene extends CityScene {
  sky: SkyHandle;
}
const RIDES: { id: FirstPerson; name: string; what: string }[] = [
  { id: "train", name: "Ride the train", what: "Round the city on its own rails, in the front seat." },
  { id: "balloon", name: "Balloon ride", what: "Up from the Landing and round the towers." },
  { id: "observatory", name: "Observatory", what: "The city through the big telescope." },
];

/** What is told of the screen when there is no drawing on it. */
const plainly = (seen: Seen): SkySeen => ({
  ...{ floors: [], near: [], light: 12, from: null },
  ...seen,
});
const client = (c: SkyClient): CityClient<SkyState, SkyInside> => ({
  tour: c.tour,
  state: (signal) => c.state(signal),
  inside: (id, signal) => c.inside(id, signal),
  wait: (hours) => c.wait(hours),
  run: c.run && ((on) => c.run!(on)),
  undo: c.change && (() => c.change!({ do: "undo" })),
  reset: () => c.reset(),
  chat: c.chat && ((signal) => c.chat!(signal)),
  look: c.look && ((seen) => c.look!(plainly(seen))),
  say: c.say && ((text, seen, shot, on, signal) =>
    c.say!(text, plainly(seen), shot, on, signal)),
  async act(place, action, item) {
    const r = await c.act(place, action, item);
    if (action === "balloon_ride") return { ...r, ride: { id: "balloon" } };
    if (action !== "observatory") return r;
    const at = r.state.places.find((p) => p.id === item || p.name === item)?.id;
    return { ...r, ride: { id: "observatory", at } };
  },
});

/** What stands open is told by the interface; the drawing only follows. */
function scene(h: SkyHandle, over: { done?: () => void }): SkyScene {
  let [at, within]: [string, boolean] = ["", false];
  let known: SkyInside | null = null;
  const hush = () => {
    over.done = undefined;
    h.stop();
  };
  return {
    ...h.desk,
    sky: h,
    open(id, floor) {
      if (at !== id) {
        if (!h.alone(id)) return false;
        h.select({ kind: BUILDING[id] ? "building" : "place", id });
      } else h.floor(floor); // also when one comes in again: the drawing keeps the floor it had
      [at, within] = [id, true];
      if (known?.id === id) h.inside(known);
      return true;
    },
    exterior() {
      within = false;
      h.inside(null);
    },
    leave() {
      [at, within] = ["", false];
      h.alone(null);
    },
    whole() {
      [at, within] = ["", false];
      h.focus("city");
    },
    ride(id, to) {
      h.view(id as FirstPerson | null, to);
      return true;
    },
    seen: () => h.seen(),
    shot: (wide) => h.shot(wide),
    hour: (x) => h.setHour(x),
    inset: (i) => h.setInset(i),
    play(place, lines, done) {
      over.done = undefined; // of the talk before
      if (!h.play(place, lines)) return false;
      [at, within] = ["", false];
      over.done = done;
      return true;
    },
    hush,
    destroy: () => h.destroy(),
    fill(x: SkyInside) {
      known = x;
      if (at !== x.id) return;
      if (within) h.inside(x);
      else h.prepare(x);
    },
  } as SkyScene & { fill(x: SkyInside): void };
}

export function skerry(c: SkyClient): CityPlug<SkyState, SkyInside> {
  return {
    id: ID,
    name: "High Skerry",
    look: "city-skerry",
    waiting: "Building the city…",
    client: client(c),
    content,
    lights: { day: 14.5, dusk: 18.7, night: 23 },
    asks: [
      "What am I looking at?",
      "Add a library at the top.",
      "Paint the walls teal here.",
      "Let it snow.",
    ],
    made: (s) =>
      // What was changed in the whole city has no place.
      (s.made?.log ?? []).map((x) => ({
        text: x.where ? `${x.where}: ${x.text}` : x.text,
        hour: x.hour,
      })),
    rides: () => RIDES,
    // The street's worker plans the hour's people while the city is fetched and built, so they are out when it is shown.
    warm: () => warmCrowd(null, Math.min(window.innerWidth, window.innerHeight) < 560),
    async mount(canvas, s, o) {
      const { mountSky } = await import("./mount");
      const over: { done?: () => void } = {};
      try {
        const h = mountSky(canvas, s, {
          desk: true,
          overlay: o.overlay,
          inset: o.inset,
          onPicture: o.onPicture,
          onFail: o.onFail,
          onSelect: () => {},
          onPlayed: () => over.done?.(),
          onFloors: (list) =>
            o.onFloors(
              list.map((f) => ({ name: f.name, use: f.use, people: f.here })),
            ),
        });
        if (!h) throw new NoThreeD();
        return scene(h, over);
      } catch (e) {
        if (!(e instanceof NoThreeD)) o.onFail(messageOf(e));
        throw e;
      }
    },
    update: (x, s) => (x as SkyScene).sky.setState(s),
    fill: (x, inside) =>
      (x as SkyScene & { fill(x: SkyInside): void }).fill(inside),
  };
}

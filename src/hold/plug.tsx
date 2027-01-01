/**
 * Northhold under the one interface of all cities (src/city): its server, its drawing and its content. The bar, the panel,
 * the pointer and the keys are the module's; nothing here has a control of its own.
 */
import { NoThreeD, type CityClient, type CityPlug, type Ride, type Seen } from "../city/types";
import { messageOf } from "../react/town";
import { contentOf, ID, wareOf, type Inside } from "./content";
import type { HoldScene } from "./page/desk";
import { Sound } from "./page/sound";
import type { HoldClient, HoldSeen, HoldState } from "./page/types";

const RIDES: Ride[] = [
  { id: "trolley", name: "Water trolley", what: "Up from Northfoot to the castle, on spring water." },
  { id: "boat", name: "Flying boat", what: "Round the city in the air, and down to the Perch." },
  { id: "caravan", name: "Caravan", what: "In over the snow, to the market and Tusk Yard." },
  { id: "walk", name: "Walk the streets", what: "On foot from the market up to the Pit." },
];

export function northhold(c: HoldClient): CityPlug<HoldState, Inside> {
  // The drawing knows who can be seen in a house, and the panel names just those.
  let live: HoldScene | null = null;
  let now: HoldState | null = null;
  const kept = <A extends { state: HoldState }>(a: A) => {
    now = a.state;
    return a;
  };
  /** What is told of the screen when there is no drawing on it. */
  const plainly = (seen: Seen): HoldSeen => ({
    ...{ floors: [], near: [], light: (now?.hour ?? 12) % 24, level: null, from: null },
    ...seen,
    changes: now?.changes ?? 0,
  });
  const client: CityClient<HoldState, Inside> = {
    state: async (signal) => (now = await c.state(signal)),
    async inside(id, signal) {
      const [is, drawn] = await Promise.all([c.inside(id, signal), live?.folk(id) ?? null]);
      return { ...is, drawn };
    },
    async act(place, action, words) {
      const r = kept(await c.act(place, action, wareOf(words)));
      return action === "ride" ? { ...r, ride: { id: "trolley" } } : r;
    },
    wait: async (hours) => kept(await c.wait(hours)),
    run: async (on) => kept(await c.run(on)),
    undo: async () => kept(await c.change({ do: "undo" })),
    reset: async () => kept(await c.reset()),
    chat: (signal) => c.chat(signal),
    look: (seen) => c.look(plainly(seen)),
    say: (text, seen, shot, on, signal) => c.say(text, plainly(seen), shot, on, signal),
  };
  return {
    id: ID,
    name: "Northhold",
    look: "city-northhold",
    waiting: "Building Northhold…",
    client,
    content: contentOf(async (order) => kept(await c.change(order))),
    lights: { day: 11.5, dusk: 17, night: 23 },
    levels: [
      { id: "head", name: "Northhead", what: "Castle and court" },
      { id: "bod", name: "Northbod", what: "Nobles and baths" },
      { id: "leg", name: "Northleg", what: "Guilds and trade" },
      { id: "foot", name: "Northfoot", what: "Mines and market" },
    ],
    asks: ["What am I looking at?", "Let it snow for 6 hours.", "Light it as at sunset.", "Stop the mines."],
    made: (s) => s.made.log.map((x) => ({ text: x.text, hour: x.hour })),
    rides: (s) =>
      RIDES.map((r) => (r.id === "trolley" && !s.trolley.runs ? { ...r, shut: "The trolley stands still." } : r)),
    show: (s) => ({
      name: "Kingsnight",
      what: s.kingsnight.on
        ? "It is on now: drums, the ball and the great games."
        : "Lets time pass until the great night of the city: drums, the ball and the great games.",
      async run(use) {
        if (!s.kingsnight.on && !(await use.send(async () => kept(await c.jump())))) return;
        use.light(null);
        use.whole();
      },
    }),
    sound(x) {
      const sound = new Sound();
      let inside = false;
      const hear = () =>
        now &&
        sound.update({ weather: now.weather, hour: now.hour, inside, kingsnight: now.kingsnight.on });
      (x as HoldScene).onHear((is) => {
        inside = is;
        hear();
      });
      return sound;
    },
    warm: () => void import("./page/desk").catch(() => {}), // (it is asked for again, and says then what was wrong)
    async mount(canvas, s, o) {
      now = s;
      try {
        const { mountDesk } = await import("./page/desk");
        const scene = await mountDesk(canvas, o);
        scene.set(s);
        live = scene;
        return {
          ...scene,
          destroy() {
            if (live === scene) live = null;
            scene.destroy();
          },
        };
      } catch (e) {
        if (!(e instanceof NoThreeD)) o.onFail(messageOf(e));
        throw e;
      }
    },
    update(scene, s) {
      now = s;
      (scene as HoldScene).set(s);
    },
    fill: (scene, inside) => (scene as HoldScene).fill(inside),
  };
}

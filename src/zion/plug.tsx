/**
 * Zionnel under the one interface of all cities (src/city): its server, its drawing, its rides, its sound and the Burning.
 * The bar, the panel, the pointer and the keys are the module's; nothing here has a control of its own.
 */
import type { Answer, CityClient, CityPlug, Seen, Show } from "../city/types";
import { content, hours, ID, next, type ZionHouse } from "./content";
import type { ZionDesk } from "./desk";
import { RIDES } from "./page/rides";
import type { ZionClient, ZionSeen, ZionState } from "./page/types";
import { HOME, houseOf } from "./register";

/** What is told of the screen when there is no drawing on it. */
const plainly = (seen: Seen): ZionSeen => ({ ...{ floors: [], near: [], light: 12, changes: 0, from: null }, ...seen });

const client = (c: ZionClient): CityClient<ZionState, ZionHouse> => ({
  state: (signal) => c.state(signal),
  /** A place of the rules can be one floor of kin while its building has five: then the building is asked for, too. */
  async inside(id, signal) {
    const x = await c.inside(id, signal);
    const house = houseOf(id);
    if (house === id || !HOME[house] || HOME[house].floors === x.floors.length) return x;
    return { ...x, house: (await c.inside(house, signal).catch(() => null)) ?? undefined };
  },
  act: (place, action, words) => c.act(place, action, words),
  wait: (hours) => c.wait(hours),
  run: (on) => c.run(on),
  undo: () => c.change({ do: "undo" }),
  reset: () => c.reset(),
  chat: (signal) => c.chat(signal),
  look: (seen) => c.look(plainly(seen)),
  say: (text, seen, shot, on, signal) => c.say(text, plainly(seen), shot || null, on, signal),
});

/** To the hour before dusk, slowly through it with an old phoenix burning, and on to the hour after. */
const burning = (c: ZionClient, s: ZionState, at: () => ZionDesk | null): Show<ZionState> => ({
  name: "Next Burning",
  what: `An old phoenix goes up in flames at dusk, and is young again. In ${hours(next(s))}.`,
  async run(use) {
    use.light(null);
    await new Promise((r) => setTimeout(r, 60)); // (the page has told the drawing so)
    // nearer than an hour there is nothing to skip
    if (next(s) > 1 && !(await use.send(() => c.jump()))) return;
    const scene = at();
    if (!scene) return;
    use.whole();
    if (await scene.burn()) {
      await use.send(() => c.wait(1) as Promise<Answer<ZionState>>);
      use.go({ to: "tab", id: "news" });
    }
    scene.rest();
  },
});

export function zionnel(c: ZionClient): CityPlug<ZionState, ZionHouse> {
  const said = content((order) => c.change(order));
  let drawing: ZionDesk | null = null;
  return {
    id: ID,
    name: "Zionnel",
    look: "city-zionnel",
    waiting: "Cutting the canyon…",
    client: client(c),
    content: said,
    lights: { day: 12, dusk: 18.6, night: 22 },
    asks: ["What am I looking at?", "Cut the cable to the Kitchens.", "Let the Gale blow.", "When is the next Burning?"],
    made: (s) => [...s.made.log].reverse().map((text) => ({ text })),
    rides: () => RIDES,
    show: (s) => burning(c, s, () => drawing),
    async mount(canvas, s, o) {
      const { mountZion } = await import("./desk");
      let now = s;
      const scene = await mountZion(canvas, s, o, (id) => said.name(now, id), (x) => said.landmarks((now = x)));
      const { destroy } = scene;
      scene.destroy = () => {
        if (drawing === scene) drawing = null;
        destroy();
      };
      return (drawing = scene);
    },
    update: (scene, s) => (scene as ZionDesk).update(s),
    fill: (scene, x) => (scene as ZionDesk).fill(x),
    sound: (scene) => (scene as ZionDesk).noise(),
  };
}

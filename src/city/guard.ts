import type { CityScene } from "./types";

/** What is answered in place of a drawing that broke over the question: nothing is there, and nothing is seen. */
const NOTHING: Partial<Record<keyof CityScene, unknown>> = {
  at: null,
  over: null,
  top: null,
  people: [],
  near: [],
  edge: null,
  middle: [0, 0],
  eye: [0, 0, 0, 0, 0, 0],
};
/**
 * The same drawing, but one that breaks over a press, a key or a picture says so (`broke`) instead of leaving a page whose
 * buttons do nothing: what happens in an event reaches no error boundary.
 */
export function guarded<S extends CityScene>(
  scene: S,
  broke: (why: unknown) => void,
): S {
  return new Proxy(scene, {
    get(on, name) {
      const f: unknown = Reflect.get(on, name);
      if (typeof f !== "function") return f;
      return (...a: unknown[]) => {
        try {
          return f.apply(on, a);
        } catch (e) {
          broke(e);
          return NOTHING[name as keyof CityScene];
        }
      };
    },
  });
}

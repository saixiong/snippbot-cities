/**
 * A loop of pictures, the same in every city: when one of them breaks, that is told, instead of a city that stands still
 * without a word (what happens in a picture reaches no error boundary, and no button hears of it).
 */
export const alive =
  <A extends unknown[]>(
    picture: (...a: A) => void,
    broke?: (why: string) => void,
  ) =>
  (...a: A): void => {
    try {
      picture(...a);
    } catch (e) {
      if (!broke) throw e;
      console.error(e);
      broke(String(e));
    }
  };

/** The card takes a picture away and gives it back by itself, as a rule within a second. After so long it won't. */
const BACK = 5000;
/** For a drawing that goes on when it has its picture back: `away` while it hasn't; told when it doesn't come. */
export class Away {
  private wait: ReturnType<typeof setTimeout> | undefined;
  constructor(private never?: (why: string) => void) {}
  get now() {
    return this.wait !== undefined;
  }
  lost = (e: Event) => {
    e.preventDefault(); // or it is never given back
    this.back();
    this.wait = setTimeout(
      () => this.never?.("The graphics card took the picture away."),
      BACK,
    );
  };
  back = () => {
    clearTimeout(this.wait);
    this.wait = undefined;
  };
}

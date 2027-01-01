/** The page waits for the card's programs, but never for good (src/compiled.ts). */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compiled } from "../src/compiled";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
/** A card that is done after `ms`, and says so by itself (`says`) or only once it was asked something it has to answer. */
const card = (ms: number, says: boolean) => {
  let asked = 0;
  let heard = says;
  const t0 = Date.now();
  return {
    get asked() {
      return asked;
    },
    getContext: () => ({
      getError: () => {
        asked++;
        if (Date.now() - t0 >= ms) heard = true;
        return 0;
      },
    }),
    compileAsync: () =>
      new Promise<THREE.Object3D>((done) => {
        const look = () => (heard && Date.now() - t0 >= ms ? done(new THREE.Object3D()) : void setTimeout(look, 10));
        look();
      }),
  };
};
const after = async (r: Parameters<typeof compiled>[0], most?: number) => {
  let at = -1;
  const t0 = Date.now();
  void compiled(r, new THREE.Scene(), new THREE.PerspectiveCamera(), most).then(() => (at = Date.now() - t0));
  await vi.advanceTimersByTimeAsync(20000);
  return at;
};

describe("waiting for the card's programs", () => {
  it("ends as soon as the card says so, and asks nothing before", async () => {
    const r = card(30, true);
    expect(await after(r)).toBeLessThanOrEqual(40);
    expect(r.asked).toBe(0);
  });
  it("ends too when the card is done and nobody passes it on", async () => {
    expect(await after(card(30, false))).toBeLessThanOrEqual(120);
    expect(await after(card(950, false))).toBeLessThanOrEqual(1120);
  });
  it("doesn't wait for good for a card that never answers, nor for one that fails", async () => {
    expect(await after(card(Infinity, false), 3000)).toBe(3000);
    expect(await after({ getContext: () => ({ getError: () => 0 }), compileAsync: () => Promise.reject(new Error("lost")) })).toBe(0);
  });
  it("ends too when the card fails before it began", async () => {
    const r = { getContext: () => ({ getError: () => 0 }), compileAsync: () => { throw new Error("lost"); } }; // prettier-ignore
    expect(await after(r)).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("leaves nothing running behind it", async () => {
    const r = card(30, false);
    await after(r);
    const asked = r.asked;
    await vi.advanceTimersByTimeAsync(5000);
    expect(r.asked).toBe(asked);
    expect(vi.getTimerCount()).toBe(0);
  });
});

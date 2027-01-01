/**
 * somebody at a post doesn't appear or vanish on the spot when their hours begin or end. They come out of
 * their place's door and walk to the post, and walk back to the door and go in, as the walkers of errands do.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { Kit } from "../src/hold/kit";
import { places } from "../src/hold/places";
import { POSTS, type Post } from "../src/hold/posts";
import { doorOfPost, POST_WALK, postAlong, postOn, postWay } from "../src/hold/life";

let doorOf: (post: Post) => [number, number, number];
beforeAll(() => {
  const k = new Kit();
  places(k);
  doorOf = doorOfPost(k);
});
const short = POSTS.filter((p) => p.hours[1] - p.hours[0] < 24);
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("people at posts come and go by a door", () => {
  it("never jump while seen, and leave and come only at the door", () => {
    const wrong: string[] = [];
    for (const post of short) {
      const door = doorOf(post);
      // a frame of a fifth of a second, walking as Life walks them (by seconds)
      const df = (0.2 * POST_WALK) / Math.max(0.5, postWay(post, door));
      for (const coming of [true, false]) {
        let was = postAlong(post, door, 0, coming).p;
        if (dist(was, door) > 0.6) wrong.push(`${post.id} comes ${dist(was, door).toFixed(1)} from the door`);
        for (let f = df; f < 1 + df; f += df) {
          const now = postAlong(post, door, Math.min(1, f), coming).p;
          if (dist(now, was) > 0.35) wrong.push(`${post.id} jumps ${dist(now, was).toFixed(1)} at ${f.toFixed(2)}`);
          was = now;
        }
      }
    }
    expect(short.length).toBeGreaterThan(150);
    expect(wrong.slice(0, 8)).toEqual([]);
  });
  it("stands at the post in the middle of its hours, and is in by night", () => {
    const post = short.find((p) => p.hours[1] - p.hours[0] >= 6)!;
    const mid = (post.hours[0] + post.hours[1]) / 2;
    expect(postOn(post, mid % 24)).toBe(true);
    expect(postAlong(post, doorOf(post), 1, true).walking).toBe(false);
    expect(postOn(post, (post.hours[1] + 1) % 24)).toBe(false);
  });
  it("planted: the old way, shown or hidden by the hour alone, is caught", () => {
    const post = short[0];
    const door = doorOf(post);
    const old = (h: number) => (h >= post.hours[0] && h < post.hours[1] ? { p: post.p } : null);
    const before = old(post.hours[1] - 0.001);
    expect(before && dist(before.p, door) > 0.6).toBe(true);
  });
});

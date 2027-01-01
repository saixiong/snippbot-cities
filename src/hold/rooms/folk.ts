/**
 * Who is in a building at an hour, and what they do there: the household sleeps in its beds at night and cooks, works
 * and keeps shop by day; guests fill a taproom in the evening; a guard is always on watch. Every floor that is used at
 * that hour has somebody on it, and one that isn't says why. Pure: the same building at the same hour gives the same.
 */
import { dice } from "../base";
import type { Dress, Load, Look } from "../figure";
import { FOLKS, type Folk } from "../land";
import type { Stand } from "./plans";
import type { FloorKind, Role } from "./roles";

export interface Here {
  /** a name for the one there, stable for the building */
  id: string;
  look: Look;
  floor: number;
  /** where, in room units on that floor, which way they look, and what they do */
  spot: Stand;
  /** why they are there */
  does: string;
  /** of the house's own people or helpers (who work there), or come in (guests, customers, visitors) */
  staff?: boolean;
}
export interface FloorUse {
  used: boolean;
  /** when it isn't: what one sees that says so */
  why: string;
}
/** The hour as a part of the day. */
export const partOf = (h: number) => (h < 5.5 || h >= 22 ? "night" : h < 9 ? "morning" : h < 17 ? "day" : "evening");
type Part = ReturnType<typeof partOf>;

const SHOPS = new Set<Role>(["market", "baker", "cobbler", "chandler", "butcher", "junk", "herbs", "jeweller", "glass", "tailor", "books", "apothecary", "furrier", "perfume", "bank", "counsel", "gallery", "gems", "lenses", "clocks", "maps"]);
const DRINK = new Set<Role>(["tavern", "alehouse", "inn", "music", "salon", "chophouse", "restaurant", "cookshop", "grandinn"]);

/** Whether a floor is in use at that part of the day, and if not, what shows it. */
export function useOf(_kind: FloorKind, _role: Role, _part: Part): FloorUse {
  // Every floor is in use at every hour: by day it is worked, lived or sold in; at night who has a bed there sleeps in
  // it, and on a floor without beds two keep working (NPC guide, section 4).
  return { used: true, why: "" };
}

/** What somebody of a role wears, by terrace. */
const dressOf = (role: Role, tier: number, works: boolean, folk: Folk): Dress => {
  if (role === "guard") return "guard";
  if (role === "miners") return "mine";
  if (role === "bathhouse") return "bath";
  if (works && (role === "smithy" || role === "armourer" || role === "baker" || role === "butcher" || role === "cookshop" || role === "tanner" || role === "dyer" || role === "laundry")) return "apron";
  if (works && DRINK.has(role)) return "apron";
  if (tier >= 2) return folk === "elf" || role === "scholar" ? "robe" : "coat";
  if (tier === 1) return works ? "work" : "coat";
  return "work";
};
const loadOf = (role: Role, act: Stand["act"], works: boolean, n: number): Load => {
  if (act !== "stand" && act !== "work") return "none";
  if (role === "guard") return "halberd";
  if (role === "garden") return (["can", "basket", "rake", "none"] as const)[n % 4];
  if (works && DRINK.has(role)) return n % 2 ? "tray" : "cup";
  if (works && (role === "smithy" || role === "armourer")) return "hammer";
  if (role === "scholar" || role === "books") return "book";
  if (role === "bank" || role === "merchant" || role === "counsel") return "papers";
  if (works) return n % 3 ? "tools" : "none";
  return n % 4 === 0 ? "cup" : "none";
};

/** Who is where in a building at an hour. `floors` gives each floor's kind and its spots. */
export function peopleAt(
  id: string,
  role: Role,
  folk: Folk,
  tier: number,
  floors: readonly { kind: FloorKind; spots: readonly Stand[] }[],
  guests: readonly Folk[],
  hour: number,
): { here: Here[]; uses: FloorUse[] } {
  const part = partOf(hour);
  const seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 99991, 7);
  const q = (n: number) => dice(seed * 0.71 + n * 3.3 + Math.floor(hour) * 0.013);
  const here: Here[] = [];
  const uses = floors.map((f) => useOf(f.kind, role, part));
  let n = 0;
  // Who somebody is doesn't change with the hour: the house's own people and those who come in are each counted
  // by their people, in the order they are given a place, and one's look comes from that alone. So "the second dwarf of
  // the house" is the same body at every hour; only where they are and what they do changes.
  const counted = new Map<string, number>();
  const add = (floor: number, spot: Stand, works: boolean, does: string, who?: Folk, own = works) => {
    const f: Folk = spot.folk ?? who ?? (works || q(n) < 0.6 ? folk : guests[Math.floor(q(n + 50) * guests.length) % guests.length]);
    const pose = spot.act === "sit" ? "sit" : "stand";
    const group = `${own ? "own" : "guest"}-${f}`;
    const k = counted.get(group) ?? 0;
    counted.set(group, k + 1);
    const r = dice(seed * 0.37 + k * 5.1 + (own ? 0 : 91) + FOLKS.indexOf(f) * 17);
    here.push({
      id: `${id}:${group}-${k}`,
      look: { folk: f, dress: dressOf(role, tier, own, f), load: loadOf(role, spot.act, own, k), tone: Math.floor(r * 1000) + k, pose },
      floor,
      spot,
      does,
      staff: works,
    });
    n++;
  };
  floors.forEach((fl, i) => {
    const used = new Set<Stand>();
    const take = (st: Stand | undefined, works: boolean, does: string, who?: Folk, own = works) => {
      if (!st || used.has(st)) return false;
      used.add(st);
      add(i, st, works, does, who, own);
      return true;
    };
    const beds = fl.spots.filter((s) => s.act === "lie");
    const seats = fl.spots.filter((s) => s.act === "sit");
    const stands = fl.spots.filter((s) => s.act === "stand");
    const posts = fl.spots.filter((s) => s.act === "work" && !s.use);
    const uses = fl.spots.filter((s) => s.act === "work" && s.use);
    const count = () => here.filter((h) => h.floor === i).length;
    const night = part === "night";
    const drinking = DRINK.has(role) && (part === "evening" || (night && hour >= 22));
    if (night && !drinking && beds.length) {
      // Who lives on a floor with beds sleeps there; never two in one bed.
      const many = Math.max(2, Math.round(beds.length * (0.75 + q(i) * 0.25)));
      // (The house's own people asleep on their floors are the same who work there by day.)
      beds.slice(0, many).forEach((b) => take(b, false, "asleep", fl.kind === "guests" ? undefined : (b.folk ?? folk), fl.kind !== "guests"));
      // One more than there are beds nods off in a chair.
      if (count() < 2) take(seats[0], false, "nods off in the chair") || take(uses[0], true, uses[0]?.use ?? "keeps the fire in");
    } else if (night && !drinking) {
      // Without beds, two go on working through the night.
      for (const s of [...posts, ...uses]) {
        if (count() >= 2) break;
        take(s, true, s.use ?? `works through the night: ${workDoes(role, fl.kind)}`);
      }
    } else {
      // (A ballroom in the evening is full: the court's dance.)
      const busy = drinking || (role === "ballroom" && part === "evening") ? 0.9 : DRINK.has(role) && part === "day" ? 0.55 : SHOPS.has(role) && (part === "day" || part === "morning") ? 0.5 : 0.3;
      const keeps = fl.kind === "main" || fl.kind === "work" || fl.kind === "kitchen" || fl.kind === "store" || fl.kind === "watch" || fl.kind === "lift" || fl.kind === "shopfloor";
      if (keeps) posts.slice(0, Math.max(1, Math.ceil(posts.length * 0.85))).forEach((s) => take(s, true, workDoes(role, fl.kind)));
      const open = [...seats, ...stands];
      open
        .map((s, j) => ({ s, r: q(i * 17 + j) }))
        .sort((a, b) => a.r - b.r)
        .slice(0, Math.round(open.length * busy * (0.8 + q(i + 7) * 0.4)))
        .forEach(({ s }) => take(s, false, guestDoes(role, fl.kind, s.act)));
      // And some at the things of the floor, doing what one does with them.
      uses
        .map((s, j) => ({ s, r: q(i * 23 + j + 5) }))
        .sort((a, b) => a.r - b.r)
        .slice(0, Math.max(1, Math.round(uses.length * 0.4)))
        .forEach(({ s }) => take(s, true, s.use!));
    }
    // Never fewer than two on a floor: then the things of the floor, its posts, its seats, its beds by day.
    for (const s of [...uses, ...posts, ...stands, ...seats, ...(night ? [] : beds)]) {
      if (count() >= 2) break;
      take(s, s.act === "work", s.use ?? (s.act === "lie" ? "asleep after the night shift" : s.act === "sit" ? "sitting" : workDoes(role, fl.kind)));
    }
  });
  // Whoever only stands, not at a thing, turns to the nearest other on the floor and talks with them, never to a wall
  // (audit, lot of 40: people stood mid-floor facing a wall).
  for (const h of here) {
    if (h.spot.act !== "stand" || h.spot.use) continue;
    let near: Here | null = null;
    let best = 3.5;
    for (const o of here) {
      if (o === h || o.floor !== h.floor) continue;
      const d = Math.hypot(o.spot.x - h.spot.x, o.spot.z - h.spot.z);
      if (d > 0.3 && d < best) [near, best] = [o, d];
    }
    if (!near) continue;
    h.spot = { ...h.spot, face: Math.atan2(near.spot.x - h.spot.x, near.spot.z - h.spot.z) };
    if (/^(stands|waits|is here|looks)/.test(h.does) || h.does.length < 4) h.does = "talks with someone nearby";
  }
  return { here, uses };
}
const workDoes = (role: Role, kind: FloorKind) =>
  kind === "kitchen"
    ? "cooking"
    : kind === "store" || kind === "cellar"
      ? "counting stock"
      : kind === "study"
        ? "writing letters"
        : kind === "watch"
          ? "on watch"
          : kind === "work"
            ? "at the bench"
            : (
                {
                  tavern: "drawing ale", alehouse: "drawing ale", inn: "keeping the inn", smithy: "at the anvil", baker: "baking",
                  guard: "on guard", merchant: "keeping the books", restaurant: "working the lever", grandinn: "at the desk",
                  bank: "counting coin", bathhouse: "keeping the water hot", weaver: "at the loom", miners: "mending a lamp",
                } as Partial<Record<Role, string>>
              )[role] ?? "at work";
const guestDoes = (role: Role, kind: FloorKind, act: Stand["act"]) =>
  // The ballroom's own floor: the court dances there and those on the benches watch (lead, check21: the card said the
  // court dances, the list had only "sitting" and "talking").
  role === "ballroom" && kind === "main"
    ? act === "sit"
      ? "watches the dance"
      : "dances"
    : DRINK.has(role) && kind === "main" ? (act === "sit" ? "eating and drinking" : "waiting at the bar") : SHOPS.has(role) && kind === "main" ? "buying" : act === "sit" ? "sitting" : "talking";

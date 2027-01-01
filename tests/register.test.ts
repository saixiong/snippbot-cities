/** Every building in the floating city has a name and a use, and it is the one the city draws there. */
import { expect, test } from "vitest";
import skerry from "../server/cities/data/skerry.json";
import houses from "../server/cities/data/skerry_houses.json";
import spots from "../server/cities/data/skerry_spots.json";
import { HOUSES } from "../src/sky/names";
import {
  CASTLE_HOMES,
  CASTLE_TOWERS,
  districtAt,
  houseOn,
  ISLETS,
  LANDMARKS,
  LOTS,
  NOBLE_LOTS,
  reach,
  SPOTS,
  TURRETS,
  WALL,
  CASTLE,
} from "../src/sky/plan";
import {
  asData,
  BUILDING,
  BUILDINGS,
  ends,
  find,
  meets,
  nextTo,
  inSight,
  onBuilding,
  PARTS,
  pick,
  seenFrom,
  spotsAsData,
  viewOf,
  type P3,
} from "../src/sky/register";

const lines = (text: string) => text.trim().split("\n");

test("there is an entry for every house, tower, gate and cottage", () => {
  for (const l of [...LOTS, ...LANDMARKS, ...NOBLE_LOTS])
    expect(
      BUILDINGS.filter((b) => b.x === l.x && b.z === l.z),
      `${l.x} ${l.z}`,
    ).toHaveLength(1);
  // and the four gates, sixteen towers of the wall, two mills, a lighthouse, three cottages, an observatory
  expect(BUILDINGS.length).toBe(
    LOTS.length +
      LANDMARKS.length +
      NOBLE_LOTS.length +
      CASTLE_HOMES.length +
      CASTLE_TOWERS.length +
      TURRETS.length +
      4 +
      16 +
      ISLETS.length +
      3,
  );
});
test("the city's rules have the same buildings, in the same order (else: node dev/houses.mjs)", () => {
  expect(houses).toEqual(asData());
  expect(spots).toEqual(spotsAsData());
});
test("each has a name of its own, a use and a line, and none is a place's or a citizen's", () => {
  const taken = new Set(skerry.places.map((p) => p.name.toLowerCase()));
  const lineOf = new Set<string>();
  for (const b of BUILDINGS) {
    expect(b.name.length, b.id).toBeGreaterThan(2);
    expect(b.kind.length, b.id).toBeGreaterThan(2);
    expect(b.about, b.id).toMatch(/^.{12,100}[.?!]$/);
    expect(taken.has(b.name.toLowerCase()), b.name).toBe(false);
    taken.add(b.name.toLowerCase());
    expect(lineOf.has(b.about), b.about).toBe(false);
    lineOf.add(b.about);
    for (const p of skerry.people)
      for (const part of p.name.split(" ").filter((x) => x !== "Lady"))
        expect(`${b.name} ${b.about}`, b.id).not.toMatch(
          new RegExp(`\\b${part}\\b`),
        );
    expect(PARTS.some((x) => x.id === b.part)).toBe(true);
  }
  expect(Object.keys(BUILDING)).toHaveLength(BUILDINGS.length);
});
test("a name fits what stands there: shop fronts, spires and houses under the rails", () => {
  const form = new Map(
    Object.entries(HOUSES).flatMap(([part, forms]) =>
      Object.entries(forms).flatMap(([f, text]) =>
        lines(text).map((l) => [l.split("|")[0].trim(), [part, f]] as const),
      ),
    ),
  );
  for (const l of LOTS) {
    const b = BUILDINGS.find((x) => x.x === l.x && x.z === l.z)!;
    const [part, f] = form.get(b.name)!;
    const h = houseOn(l);
    expect(part, b.name).toBe(districtAt(l.turn).id);
    expect(f.startsWith("shop"), b.name).toBe(h.shop);
    expect(/low$/i.test(f), b.name).toBe(l.low);
    expect(/spire$/i.test(f), b.name).toBe(h.spire !== 0);
  }
  expect(form.size).toBe(LOTS.length); // none is left over either
});
test("a building is found by its name, its trade or its street, names first", () => {
  expect(find("PIGEON post")[0].name).toBe("The Pigeon Post");
  expect(find("weathercock cafe")[0].name).toBe("The Weathercock Café");
  const breads = find("bakery");
  expect(breads.length).toBeGreaterThan(5);
  expect(breads.every((b) => /bakery/i.test(b.kind + b.name + b.about))).toBe(
    true,
  );
  expect(
    find("bakery bathside").every((b) => b.where.includes("Bathside")),
  ).toBe(true);
  expect(find("  ")).toEqual([]);
  expect(find("zzz")).toEqual([]);
});
test("neighbours are near and never itself", () => {
  const b = BUILDINGS[0];
  const next = nextTo(b);
  expect(next).toHaveLength(3);
  for (const n of next) {
    expect(n).not.toBe(b);
    expect(Math.hypot(n.x - b.x, n.z - b.z)).toBeLessThan(15);
  }
});
test("a look meets the front of a building, and passes one it doesn't go through", () => {
  for (const b of BUILDINGS) {
    const eye = onBuilding(b, 0, b.tall / 2, b.d / 2 + 20);
    const to = onBuilding(b, 0, b.tall / 2, 0);
    const dir: P3 = [to[0] - eye[0], to[1] - eye[1], to[2] - eye[2]];
    expect(meets(b, eye, dir) * Math.hypot(...dir)).toBeCloseTo(20, 3);
    expect(meets(b, eye, [-dir[0], -dir[1], -dir[2]])).toBe(Infinity);
    expect(meets(b, eye, [dir[0], dir[1] + b.tall * 2, dir[2]])).toBe(Infinity);
  }
});
test("the rock and the inner wall end a look, a gate doesn't", () => {
  expect(ends([0, 100, 60], [0, -1, 0], 200)).toBeLessThan(100);
  const low = 16;
  // From the parade towards the castle: through the gate, and beside it.
  expect(ends([0, low, 32], [0, 0, -1], 12)).toBe(Infinity);
  expect(ends([14, low, 30], [0, 0, -1], 14)).toBeLessThan(14);
});
test("every building can be looked at from somewhere", () => {
  const hidden = BUILDINGS.filter((b) => {
    const v = viewOf(b);
    const yaw = b.face + v.side;
    const eye: P3 = [
      v.aim[0] + Math.sin(yaw) * Math.cos(v.down) * v.far,
      v.aim[1] + Math.sin(v.down) * v.far,
      v.aim[2] + Math.cos(yaw) * Math.cos(v.down) * v.far,
    ];
    return ![0.65, 0.95].some((u) =>
      seenFrom(
        b,
        eye,
        onBuilding(b, 0, b.tall * u, u < 0.9 ? b.d / 2 + 0.1 : 0),
      ),
    );
  });
  expect(hidden.map((b) => b.name)).toEqual([]);
});
test("no named building stands in one of the places", () => {
  for (const b of BUILDINGS)
    for (const s of SPOTS) {
      if (!s.room) continue;
      if (b.house) expect(reach(b, s.x, s.z)).toBeGreaterThan(s.room);
      if (b.part === "edge")
        expect(Math.hypot(b.x - s.x, b.z - s.z), b.name).toBeGreaterThan(
          s.room,
        );
    }
});
test("a name that speaks of its part of the city, its gate or its size stands there", () => {
  for (const [name, where] of [
    ["The Parade Bell", "Oddments Row"],
    ["The Vintners' Tower", "Lantern Rise"],
    ["The Nightlight", "Lantern Rise"],
    ["The Harbour Light", "Lantern Rise"],
    ["The Ironmaster's Tower", "The Works"],
    ["The Tower of Sundays", "The Steps"],
    ["The Green Lady", "Aldergreen"],
    ["The Steam Minaret", "Bathside"],
    ["The Swallow Tower", "Bathside"],
    ["The Needle of Whims", "Oddments Row"],
    ["Parade Gate", "Oddments Row"],
    ["Anvil Gate", "The Works"],
    ["Pillow Gate", "The Steps"],
    ["Alder Gate", "Aldergreen"],
  ])
    expect(find(name)[0].where, name).toContain(where);
  const tall = (name: string) => find(name)[0].tall;
  for (const cottage of ["Keeper's Cottage", "Relief Keeper", "The Oil Store"])
    expect(tall(cottage)).toBeLessThan(4);
  expect(tall("The Outer Light")).toBeGreaterThan(15);
  expect(find("The Hind Tower")[0].z).toBeLessThan(CASTLE[1] - 8); // looks away over the Steps
  const apart = (a: string, b: string) => {
    const [p, q] = [find(a)[0], find(b)[0]];
    return Math.hypot(p.x - q.x, p.z - q.z);
  };
  expect(apart("Twin Houses Left", "Twin Houses Right")).toBeLessThan(5);
  expect(apart("The Day Shift", "The Night Shift")).toBeLessThan(8);
});
test("a pointer finds the building that is seen, not one behind it", () => {
  for (const [i, b] of BUILDINGS.entries()) {
    if (i % 5) continue;
    const { aim, side, down, far } = viewOf(b);
    const yaw = b.face + side;
    const eye: P3 = [
      aim[0] + Math.sin(yaw) * Math.cos(down) * far,
      aim[1] + Math.sin(down) * far,
      aim[2] + Math.cos(yaw) * Math.cos(down) * far,
    ];
    const v = aim.map((x, n) => x - eye[n]);
    const l = Math.hypot(...v);
    const got = pick(eye, v.map((x) => x / l) as unknown as P3, Infinity, true);
    const front = BUILDINGS.map((o) => ({
      o,
      t: meets(o, eye, v as unknown as P3),
    })).sort((p, q) => p.t - q.t)[0].o;
    expect(got?.name, b.name).toBe(front.name);
  }
  // A noble house before the castle is itself, not the tower behind it.
  const c = BUILDINGS.find((b) => b.name === "The Hind Tower")!;
  const top = onBuilding(c, 0, 10, 0);
  const house = BUILDINGS.filter((b) => b.part === "noble").find((b) => {
    const mid = onBuilding(b, 0, 7, 0);
    const v = top.map((x, i) => x - mid[i]) as unknown as P3;
    const eye = mid.map((x, i) => x - v[i] * 0.4) as unknown as P3;
    return pick(eye, unit(v), Infinity, true) === b && meets(c, eye, v) < 9;
  });
  expect(house).toBeTruthy();
  // The inner wall hides what stands behind it.
  let hidden = 0;
  for (let x = 14; x < 30; x++)
    for (const b of BUILDINGS.filter((o) => o.part === "noble")) {
      const street: P3 = [
        x,
        15,
        CASTLE[1] + Math.sqrt((WALL + 3) ** 2 - x * x),
      ];
      const to = onBuilding(b, 0, 2.5, 0);
      const v = unit(to.map((q, i) => q - street[i]) as unknown as P3);
      const at = meets(b, street, v);
      // Only where the wall is all there is between them.
      if (at > 22 || BUILDINGS.some((o) => o !== b && meets(o, street, v) < at))
        continue;
      hidden++;
      expect(pick(street, v, Infinity, true), b.name).toBeNull();
    }
  expect(hidden).toBeGreaterThan(3);
});
const unit = (v: P3) => v.map((x) => x / Math.hypot(...v)) as unknown as P3;
test("no name is shown for a house that another hides, however far apart they are", () => {
  let shown = 0;
  for (let i = 0; i < LOTS.length; i += 11) {
    const b = BUILDINGS.find((x) => x.x === LOTS[i].x && x.z === LOTS[i].z)!;
    const eye = onBuilding(b, 0, 3, b.d / 2 + 1.2);
    for (const o of BUILDINGS) {
      if (!o.house || Math.hypot(o.x - eye[0], o.z - eye[2]) > 60) continue;
      const top = onBuilding(o, 0, o.house.high, 0);
      if (!seenFrom(o, eye, top)) continue;
      shown++;
      const v = top.map((x, n) => x - eye[n]) as unknown as P3;
      const by = BUILDINGS.filter(
        (x) => x !== o && meets(x, eye, v, 0.05) < 0.995,
      );
      expect(
        by.map((x) => x.name),
        o.name,
      ).toEqual([]);
    }
  }
  expect(shown).toBeGreaterThan(100);
  expect(inSight([0, 90, 200], [0, 90, 100])).toBe(true);
});
test("from its own near view a pointer finds a building, not a place in front of it (Sarkany, Rain Cistern)", () => {
  // The places as a pointer finds them in mount.ts: their round, or 19 round without room, from 4 below the floor.
  const placeAt = (eye: P3, dir: P3) => {
    let first = Infinity;
    for (const s of SPOTS) {
      const r = s.room ? s.room * 0.85 : 19;
      const [ox, oz] = [eye[0] - s.x, eye[2] - s.z];
      const [a, b, c] = [dir[0] ** 2 + dir[2] ** 2, 2 * (ox * dir[0] + oz * dir[2]), ox * ox + oz * oz - r * r];
      const det = b * b - 4 * a * c;
      if (det < 0) continue;
      for (const t of [(-b - Math.sqrt(det)) / (2 * a), (-b + Math.sqrt(det)) / (2 * a)]) {
        const y = eye[1] + dir[1] * t;
        if (t > 0 && y > s.y - 4 && y < s.y + s.tall) {
          first = Math.min(first, t);
          break;
        }
      }
    }
    return first;
  };
  const lost = BUILDINGS.filter((b) => {
    const { aim, side, down, far } = viewOf(b);
    const yaw = b.face + side;
    const eye: P3 = [
      aim[0] + Math.sin(yaw) * Math.cos(down) * far,
      aim[1] + Math.sin(down) * far,
      aim[2] + Math.cos(yaw) * Math.cos(down) * far,
    ];
    const low = Math.min(2.4, b.tall * 0.3);
    const points = [
      aim,
      onBuilding(b, 0, low, b.d / 2 + 0.1),
      onBuilding(b, -b.w * 0.35, low, b.d / 2 + 0.1),
      onBuilding(b, b.w * 0.35, low, b.d / 2 + 0.1),
      onBuilding(b, 0, b.tall * 0.65, b.d / 2 + 0.1),
      onBuilding(b, 0, b.tall * 0.95, 0),
    ];
    return !points.some((p) => {
      const v = p.map((x, n) => x - eye[n]);
      const l = Math.hypot(...v);
      const dir = v.map((x) => x / l) as unknown as P3;
      return pick(eye, dir, placeAt(eye, dir), true) === b;
    });
  }).map((b) => b.name);
  expect(lost, lost.join(", ")).toEqual([]);
});
test("from a place's own view no other place stands before its middle (Rain Cistern behind The Old Alder)", () => {
  const before = (s: (typeof SPOTS)[number], eye: P3, p: P3) =>
    SPOTS.filter((o) => {
      if (o === s) return false;
      const v = p.map((x, i) => x - eye[i]);
      const r = o.room ? o.room * 0.85 : 19;
      const [x, z] = [eye[0] - o.x, eye[2] - o.z];
      const a = v[0] ** 2 + v[2] ** 2;
      const half = (x * v[0] + z * v[2]) / a;
      const det = half * half - (x * x + z * z - r * r) / a;
      if (det <= 0) return false;
      const [k0, k1] = [Math.max(0, -half - Math.sqrt(det)), Math.min(1, -half + Math.sqrt(det))];
      if (k0 >= k1) return false;
      const [y0, y1] = [eye[1] + v[1] * k0, eye[1] + v[1] * k1];
      return Math.max(y0, y1) > o.y - 4 && Math.min(y0, y1) < o.y + o.tall;
    }).map((o) => o.id);
  const hidden: string[] = [];
  for (const s of SPOTS) {
    if (s.id === "castle") continue; // looked at from far over everything
    const [far, pitch, side = -0.3, up = 0] = s.view;
    const at: P3 = [s.x + Math.sin(s.face) * s.room * 0.25, s.y + s.tall * 0.4 + up, s.z + Math.cos(s.face) * s.room * 0.25];
    for (const k of [1, 1.4]) {
      const yaw = s.face + side;
      const eye: P3 = [
        at[0] + Math.sin(yaw) * Math.cos(pitch) * far * k,
        at[1] + Math.sin(pitch) * far * k,
        at[2] + Math.cos(yaw) * Math.cos(pitch) * far * k,
      ];
      const mid: P3 = [s.x, s.y + s.tall * 0.6, s.z];
      const by = before(s, eye, mid);
      if (by.length) hidden.push(`${s.id} (${by.join(", ")}) at ${k}`);
    }
  }
  expect(hidden).toEqual([]);
});

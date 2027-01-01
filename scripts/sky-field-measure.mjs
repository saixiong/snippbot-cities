/**
 * What the glass of High Skerry's force field does to a picture, in numbers. Plain functions over pixels: the browser's
 * check (`check-sky-field.mjs`) puts them into the page, and `tests/sky-field-check.test.ts` shows each one a fault that
 * it has to find.
 *
 * All of them compare the same moment with the glass and without it, so what differs is the glass and nothing else.
 * Brightness is counted from 0 to 255, places in the picture's own pixels.
 */
/** Of `v` at these places on the mean. */
const mean = (v, ...at) => at.reduce((n, i) => n + v[i], 0) / at.length;

/** How much light it takes for so bright a pixel: the page's own tone mapping (ACES) and the screen's curve, undone. */
export const lightOf = (() => {
  const shown = (c) => {
    const x = c / 0.6;
    const y = Math.min(1, Math.max(0, (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081)));
    return 255 * (y <= 0.0031308 ? 12.92 * y : 1.055 * y ** (1 / 2.4) - 0.055);
  };
  return Array.from({ length: 256 }, (_, v) => {
    let [a, z] = [0, 40];
    for (let i = 0; i < 50; i++) shown((a + z) / 2) < v ? (a = (a + z) / 2) : (z = (a + z) / 2);
    return (a + z) / 2;
  });
})(); // prettier-ignore

/**
 * `up` and `down` are the picture with the glass and without it, `again` a second one without it and `twice` one with it: what
 * differs between two of the same moved by itself and is left out. RGBA, `w` by `h`. A row has light on it with more than `thin`
 * lit pixels.
 */
export const measure = (up, down, again, w, h, thin = 12, twice = up) => {
  const size = w * h;
  const more = new Float32Array(size); // how much brighter with the glass
  const light = new Float32Array(size); // how much light that is
  const bare = new Float32Array(size); // the same, also where it is too bright to say so of one pixel
  const still = new Uint8Array(size);
  const rows = [];
  let [moved, lit, sum, left, city, rough, plain] = [0, 0, 0, 0, 0, 0, 0];
  const grey = (d, i) => (d[i] + d[i + 1] + d[i + 2]) / 3;
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const [k, i] = [y * w + x, (y * w + x) * 4];
      let most = 0;
      let same = 1;
      for (let c = 0; c < 3; c++) {
        const by = up[i + c] - down[i + c];
        most = Math.max(most, by);
        more[k] += by / 3;
        light[k] += (lightOf[up[i + c]] - lightOf[down[i + c]]) / 3;
        if (Math.abs(again[i + c] - down[i + c]) > 1 || Math.abs(twice[i + c] - up[i + c]) > 1) same = 0;
      }
      bare[k] = light[k];
      // (so bright that a step of one says nothing about the light)
      if (Math.max(up[i], up[i + 1], up[i + 2]) > 235) light[k] = NaN;
      still[k] = same;
      moved += 1 - same;
      const middle = Math.abs(x - w / 2) < w * 0.3 && y > h * 0.35 && y < h * 0.8;
      if (middle && most > 6) city += most;
      // what there is to tell apart, a wall from a window: where one pixel differs from the next
      const by = middle && x ? Math.abs(grey(down, i) - grey(down, i - 4)) : 0;
      if (by >= 6) (rough += Math.abs(grey(up, i) - grey(up, i - 4))), (plain += by);
      if (most <= 6 || !same) continue;
      row++;
      sum += more[k];
      if (x < w / 2) left += more[k];
    }
    lit += row;
    rows.push(row > thin);
  }
  const crest = crestOf(more, bare, w, h);
  return {
    size,
    moved: moved / size,
    share: (lit / size) * 100,
    /** the share of the light on the left half */
    left: sum ? left / sum : 0.5,
    /** all of it: how strong the glint is */
    sum: sum / size,
    rows,
    /** how near the picture's side the glint's middle comes, as a share of its width */
    side: Math.min(...crest.filter((x) => x >= 0).map((x) => (Math.min(x, w - 1 - x) + 0.5) / w), 1),
    city: city / (w * 0.6 * h * 0.45),
    /** how much is left of what tells streets and houses apart */
    detail: plain ? rough / plain : 1,
    ...edges(more, down, still, crest, w, h),
    ...stripes(light, w, h),
  };
};

/**
 * Where the glint is brightest in each row, over nine rows and nine pixels; -1 where there is none. By the light it takes, for
 * the same light shows more on something dark than on the sky: a dark peak beside the glint isn't its middle. On a bright sky
 * one pixel says little, eighty of them together do.
 */
const crestOf = (more, light, w, h) => {
  const out = [];
  const [col, own] = [0, 1].map(() => new Float32Array(w));
  for (let y = 0; y < h; y++) {
    if (y % 4 === 0) {
      col.fill(0);
      own.fill(0);
      for (let b = Math.max(0, y - 4); b < Math.min(h, y + 5); b++)
        for (let x = 0; x < w; x++) {
          const i = b * w + x;
          col[x] += more[i] / 9;
          own[x] += light[i];
        }
      let [best, at] = [0, -1];
      for (let x = 0; x < w; x++) {
        let [n, s, l] = [0, 0, 0];
        for (let a = Math.max(0, x - 4); a < Math.min(w, x + 5); a++) (s += col[a]), n++, (l += own[a]);
        if (s / n > 3 && l / n > best) [best, at] = [l / n, x];
      }
      out.push(at);
    } else out.push(out[out.length - 1]);
  }
  return out;
};

/**
 * Lines and edges in the light the glass adds, looked for where what is behind it is smooth. Three measures:
 * `line` a thin part brighter than both its sides (at the glint's own crest it is `hair`, for the glint itself is one);
 * `step` two levels with nothing between them; `edge` the same along 24 pixels together, so that also a faint one is found
 * which no single pixel shows. `asked` says at how many places there was anything to see, `askedLit` how many had light on them.
 */
const edges = (more, down, still, crest, w, h) => {
  const size = w * h;
  const seen = { line: 0, hair: 0, step: 0, edge: 0, asked: 0, askedLit: 0, at: {} };
  const best = (what, v, i) => v > seen[what] && ((seen[what] = v), (seen.at[what] = [i % w, Math.floor(i / w)]));
  const R = 5;
  for (const [d, long] of [[1, w], [w, h]]) {
    // how much the light changes there, and just before and behind it
    const [before, there, behind] = [0, 1, 2].map(() => new Float32Array(size).fill(NaN));
    for (let y = d === 1 ? 0 : R; y < (d === 1 ? h : h - R); y++)
      for (let x = d === 1 ? R : 0; x < (d === 1 ? w - R : w); x++) {
        const i = y * w + x;
        let smooth = still[i];
        for (let k = -R; k <= R && smooth; k++) {
          const j = i + k * d;
          if (!still[j]) smooth = 0;
          for (let c = 0; c < 3 && smooth; c++) if (Math.abs(down[j * 4 + c] - down[i * 4 + c]) > 2) smooth = 0;
        }
        if (!smooth) continue;
        seen.asked++;
        const g = (...k) => mean(more, ...k.map((n) => i + n * d));
        if (g(-1, 0, 1) > 1) seen.askedLit++;
        const line = Math.max(g(-1, 0, 1) - Math.max(g(-5, -4, -3), g(3, 4, 5)), more[i] - Math.max(g(-3, -2), g(2, 3)));
        best(crest[y] >= 0 && Math.abs(x - crest[y]) <= 8 ? "hair" : "line", line, i);
        const [a, b, c] = [g(-2, -1) - g(-5, -4), g(1, 2) - g(-2, -1), g(4, 5) - g(1, 2)];
        best("step", Math.abs(b) - Math.max(Math.abs(a), Math.abs(c)), i);
        [before[i], there[i], behind[i]] = [a, b, c];
      }
    // together along 24 pixels, straight across or leaning by up to one in one
    const [wide, LONG] = [size / long, 24];
    const at = (u, v) => (d === 1 ? v * w + u : u * w + v); // u across the edge, v along it
    for (const lean of [-1, -0.5, 0, 0.5, 1])
      for (let from = -Math.ceil(wide * Math.abs(lean)); from < long + wide * Math.abs(lean); from++) {
        let [a, b, c, n] = [0, 0, 0, 0];
        const add = (v, by) => {
          const u = Math.round(from + lean * v);
          const i = v < 0 || u < 0 || u >= long ? -1 : at(u, v);
          if (i < 0 || there[i] !== there[i]) return;
          (a += by * before[i]), (b += by * there[i]), (c += by * behind[i]), (n += by);
        };
        for (let v = 0; v < wide; v++) {
          add(v, 1), add(v - LONG, -1);
          if (n >= LONG * 0.75) best("edge", (0.85 * Math.abs(b) - Math.max(Math.abs(a), Math.abs(c))) / n, at(Math.max(0, Math.min(long - 1, Math.round(from + lean * (v - LONG / 2)))), Math.max(0, v - LONG / 2)));
        }
      }
  }
  return seen;
};

/**
 * The separate ridges of light across the picture, in bands of eight rows: `stripes` is how far down the picture a second one
 * goes beside the glint, as a share of the height the glint has (a stripe goes all the way, a single brighter shard doesn't).
 */
const stripes = (light, w, h) => {
  const BAND = 8;
  const soft = Math.max(2, Math.round(w / 130));
  let [bands, longest] = [0, 0];
  let tracks = [];
  for (let y = 0; y + BAND <= h; y += BAND) {
    const row = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      let [s, n] = [0, 0];
      for (let b = y; b < y + BAND; b++) for (let a = Math.max(0, x - soft); a <= Math.min(w - 1, x + soft); a++) if (light[b * w + a] === light[b * w + a]) (s += light[b * w + a]), n++;
      row[x] = n ? s / n : 0;
    }
    const top = Math.max(...row);
    if (top < 0.004) {
      tracks = [];
      continue;
    }
    bands++;
    // up to a ridge and down again by at least a twelfth of the brightest
    const need = Math.max(0.003, top / 12);
    const found = [];
    let [high, low, at, up] = [-1, Infinity, 0, true];
    for (let x = 0; x <= w; x++) {
      const v = x < w ? row[x] : -1;
      if (up) {
        if (v > high) [high, at] = [v, x];
        else if (high - v > need) found.push([at, high]), (up = false), (low = v);
      } else if (v < low) low = v;
      else if (v - low > need) (up = true), (high = v), (at = x);
    }
    const main = found.reduce((m, x) => (x[1] > m[1] ? x : m), [-1, 0]);
    tracks = found.filter((x) => x !== main).map(([x]) => ({ x, n: 1 + Math.max(0, ...tracks.filter((t) => Math.abs(t.x - x) < w * 0.04).map((t) => t.n)) }));
    longest = Math.max(longest, ...tracks.map((t) => t.n));
  }
  return { stripes: bands ? longest / bands : 0, bands };
};

/** Rows of the picture with light on them. */
export const tall = (x) => x.rows.filter(Boolean).length / x.rows.length;
/** The longest dark gap in the glint, as a share of the picture's height, from its first lit row to its last. */
export const gap = (x) => {
  let [most, run] = [0, 0];
  for (const lit of x.rows.slice(x.rows.indexOf(true), x.rows.lastIndexOf(true))) most = Math.max(most, (run = lit ? 0 : run + 1));
  return most / x.rows.length;
};
/** How much of the light is on one side. */
export const oneSide = (x) => Math.max(x.left, 1 - x.left);

/** Only how much light there is and on which side: quick, for a sweep of many directions. */
export const sides = (up, down, w, h) => {
  let [sum, left] = [0, 0];
  for (let i = 0; i < w * h; i++) {
    const by = (up[i * 4] + up[i * 4 + 1] + up[i * 4 + 2] - down[i * 4] - down[i * 4 + 1] - down[i * 4 + 2]) / 3;
    if (by <= 2) continue;
    sum += by;
    if (i % w < w / 2) left += by;
  }
  return { sum: sum / (w * h), left: sum ? left / sum : 0.5 };
};

/**
 * What a glass that is nearly invisible has to keep to, asked of every view by itself: `seen` are views with `turn` (which of
 * eight directions), `down` (how steeply), `far` and what `measure` said. Each answer names the view that came nearest to the
 * limit, and the worst of each direction, so that a fault seen from one whole direction can't hide behind the others.
 */
export const judge = (when, seen, { phone = false, night = false, brighter = 8 } = {}) => {
  const out = [];
  const say = (name, ok, more) => out.push({ name: `${when} ${name}`, ok, more });
  const beside = seen.filter((x) => x.down < 0.5);
  const above = seen.filter((x) => x.down >= 0.5);
  const from = (x) => `turn ${x.turn} of 8, ${x.far} away, ${x.down} down`;
  /** every one of `of` has less than `limit` of it */
  const below = (name, what, limit, unit, of = seen, digits = 1) => {
    if (!of.length) return say(name, false, "no view to judge");
    const f = typeof what === "string" ? (x) => x[what] : what;
    const worst = of.reduce((m, x) => (f(x) > f(m) ? x : m), of[0]);
    const turns = [...new Set(of.map((x) => x.turn))].map((t) => Math.max(...of.filter((x) => x.turn === t).map(f)).toFixed(digits));
    const spot = typeof what === "string" && worst.at?.[what];
    say(name, of.every((x) => f(x) < limit), `${of.length} views, most ${f(worst).toFixed(digits)}${unit}, limit ${limit}: ${from(worst)}${spot ? `, at pixel ${spot}` : ""}; by direction ${turns.join(" ")}`);
  };
  below("nothing moved while the pictures were taken", (x) => x.moved * 100, 0.1, " % of the picture", seen, 2);
  const least = seen.reduce((m, x) => (x.asked / x.size < m.asked / m.size ? x : m), seen[0]);
  const dark = seen.reduce((m, x) => (x.askedLit < m.askedLit ? x : m), seen[0]);
  say("there was smooth ground enough to see a line on, in every view", seen.every((x) => x.asked > x.size * 0.04 && x.askedLit > 300), `least ${((50 * least.asked) / least.size).toFixed(0)} % of the picture (${from(least)}), least ${dark.askedLit} places with light on them (${from(dark)})`);
  below("no line on it", "line", phone ? 9 : 6, " of 255");
  below("the glint itself is soft, no hair of light", "hair", 9, " of 255");
  below("no step on it, in no single pixel", "step", night ? 4 : 5, " of 255");
  // (the screen itself shows a soft light over dark ground in steps of one)
  below("no edge on it, not even a faint one 24 pixels long", "edge", 1.5, " of 255", seen, 2);
  below("one glint and no second stripe beside it", (x) => x.stripes * 100, 30, " % of the height", seen, 0);
  below("the city is read through it: hardly brighter", "city", brighter, " of 255 on the mean");
  below("the city is read through it: nearly as much to tell apart", (x) => 100 - x.detail * 100, 15, " % less");
  below("the light is on one side only", (x) => 100 - oneSide(x) * 100, 5, " % on the other", seen.filter((x) => x.sum > 0.3));
  below("it runs down that whole side", (x) => 100 - tall(x) * 100, phone ? 25 : 10, " % of the height dark", beside, 0);
  below("in one piece", (x) => gap(x) * 100, 5, " % of the height missing", beside, 0);
  below("and all of it is in the picture, not cut off at its side", (x) => 50 - x.side * 100, 48, " % of the width from the middle", beside);
  const weak = beside.reduce((m, x) => (x.sum < m.sum ? x : m), beside[0]);
  say("and it is there, from every direction", beside.every((x) => x.sum > 0.8), `${beside.length} views, weakest ${weak.sum.toFixed(1)} of 255 on the mean: ${from(weak)}`);
  below("most of the dome is clear", "share", phone ? 50 : 33, " % of the picture", beside.filter((x) => x.far > 400), 0);
  const near = beside.filter((x) => x.far <= 400);
  if (near.length) below("most of the dome is clear, from close by too", "share", 45, " % of the picture", near, 0);
  if (above.length) below("from above it is clearer still", "share", 15, " % of the picture", above, 0);
  const lefts = beside.filter((x) => x.left > 0.5).length;
  say("going round, it changes sides with the light", lefts >= beside.length / 4 && lefts <= (beside.length * 3) / 4, `on the left from ${lefts} of ${beside.length}`);
  return out;
}; // prettier-ignore

/** All the way round in small steps, with everything standing still: `all` has `at` (radians round), `left` and `sum`. */
export const judgeRound = (when, all) => {
  const out = [];
  const share = (x) => Math.min(x.left, 1 - x.left) * 100;
  const worst = all.reduce((m, x) => (share(x) > share(m) ? x : m), all[0]);
  const deg = (r) => ((r * 180) / Math.PI).toFixed(1);
  out.push({ name: `${when} from none of ${all.length} directions both sides are lit, also with the light right ahead or behind`, ok: all.every((x) => share(x) < 5 && x.sum > 0.5), more: `most ${share(worst).toFixed(1)} % on the other side, at ${deg(worst.at)} degrees; weakest ${Math.min(...all.map((x) => x.sum)).toFixed(1)} of 255` });
  const turns = changes(all);
  const apart = turns.length === 2 ? Math.abs(turns[1] - turns[0]) : 0;
  out.push({ name: `${when} once round, it changes sides twice, half a round apart`, ok: turns.length === 2 && Math.abs(apart - Math.PI) < 0.35, more: `at ${turns.map(deg).join(" and ") || "none"} degrees` });
  return out;
}; // prettier-ignore
/** Where the light goes over to the other side. */
export const changes = (all) => all.flatMap((x, i) => (i && x.left > 0.5 !== all[i - 1].left > 0.5 ? [(x.at + all[i - 1].at) / 2] : []));

/**
 * The change of sides as one sees it, with ordinary motion: `all` has `t` in seconds since the light was on the other side,
 * `left` and `sum`. Both sides are lit for about a second and no longer, and then it rests on the other one.
 */
export const judgeChange = (when, all) => {
  const both = (x) => Math.min(x.left, 1 - x.left) > 0.1;
  let long = 0;
  for (let i = 1; i < all.length; i++) if (both(all[i])) long += all[i].t - all[i - 1].t;
  const slow = Math.max(...all.slice(1).map((x, i) => x.t - all[i].t));
  const [first, last] = [all[0], all[all.length - 1]];
  const over = first.left > 0.5 !== last.left > 0.5;
  const rests = Math.min(last.left, 1 - last.left) < 0.03;
  const ok = over && rests && slow < 0.25 && long > 0.3 && long < 1.3;
  return [{ name: `${when} it goes over to the other side in about a second and rests there whole`, ok, more: `${all.length} pictures, the slowest after ${slow.toFixed(2)} s; both sides lit for ${long.toFixed(2)} s; left share ${all.map((x) => Math.round(x.left * 100)).join(" ")}${over ? "" : "; IT DID NOT CHANGE"}` }];
}; // prettier-ignore

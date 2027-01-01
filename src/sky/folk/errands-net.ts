/**
 * A net over the free ground (or the free air of one height): a point in the middle of each patch of two by two
 * units where there is room, joined to the others it can see. A way between two doors is then a short search
 * over a few thousand points instead of a million squares, and is found in a fraction of a millisecond.
 */
import type { XZ } from "../plan";
import { CELL, cellOf, midOf, WIDE } from "./errands-floor";

/** How wide a patch is, in squares, and how far apart two points may be that are joined. */
const TILE = 8;
const REACH = 4.8;
const TILES = Math.ceil(WIDE / TILE);

export class Net {
  /** the points: x and z */
  at: Float32Array = new Float32Array(0);
  /** for each point: the others it is joined to, and how long that is */
  links: { to: number; cost: number; via?: XZ[] }[][] = [];
  private byTile: Int32Array;
  /** which point stands on a square, if any */
  private byCell = new Map<number, number>();
  private cost = new Float32Array(0);
  private mark = new Int32Array(0);
  private back = new Int32Array(0);
  private turn = 0;

  constructor(
    readonly room: Float32Array,
    readonly need: number,
    private ok: (n: number) => boolean = () => true,
  ) {
    this.byTile = new Int32Array(TILES * TILES).fill(-1);
  }
  /** A net made before (`errands-baked.ts`): its points by square, and their links. */
  static from(room: Float32Array, need: number, cells: Int32Array, links: { to: number; via?: XZ[] }[][]) {
    const n = new Net(room, need);
    n.at = new Float32Array(cells.length * 2);
    cells.forEach((c, i) => {
      const [x, z] = midOf(c);
      n.at[i * 2] = x;
      n.at[i * 2 + 1] = z;
      n.byCell.set(c, i);
      const [ti, tj] = [Math.floor((c % WIDE) / TILE), Math.floor(Math.floor(c / WIDE) / TILE)];
      n.byTile[tj * TILES + ti] = i;
    });
    // How long each link is, as it was worked out when the net was made.
    n.links = links.map((list, i) =>
      list.map((l) => {
        if (l.via) return { to: l.to, cost: l.via.length * CELL * 1.2, via: l.via };
        const [a, b]: XZ[] = [[n.at[i * 2], n.at[i * 2 + 1]], [n.at[l.to * 2], n.at[l.to * 2 + 1]]];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        return { to: l.to, cost: d * (n.least(a, b) < 0.6 ? 1.5 : 1) };
      }),
    );
    n.cost = new Float32Array(cells.length + 2);
    n.mark = new Int32Array(cells.length + 2);
    n.back = new Int32Array(cells.length + 2);
    n.label();
    return n;
  }
  /** A whole net at once, for checks. */
  static whole(room: Float32Array, need: number, ok?: (n: number) => boolean) {
    const n = new Net(room, need, ok);
    for (const _ of n.build());
    return n;
  }
  /** Makes the net, a few rows of patches or a few hundred points at a time. */
  *build(): Generator<void> {
    const { room, need, ok } = this;
    const at: number[] = [];
    for (let tj = 0; tj < TILES; tj++) {
      for (let ti = 0; ti < TILES; ti++) {
        let [best, most] = [-1, need + 0.12];
        for (let j = tj * TILE; j < Math.min(WIDE, tj * TILE + TILE); j++)
          for (let i = ti * TILE; i < Math.min(WIDE, ti * TILE + TILE); i++) {
            const n = j * WIDE + i;
            if (room[n] > most && ok(n)) [best, most] = [n, room[n]];
          }
        if (best < 0) continue;
        this.byTile[tj * TILES + ti] = at.length / 2;
        this.byCell.set(best, at.length / 2);
        at.push(...midOf(best));
      }
      if (tj % 6 === 5) yield;
    }
    this.at = Float32Array.from(at);
    const many = at.length / 2;
    this.links = Array.from({ length: many }, () => []);
    const r = Math.ceil(REACH / (TILE * CELL));
    for (let p = 0; p < many; p++) {
      if (p % 150 === 149) yield;
      const [x, z] = [this.at[p * 2], this.at[p * 2 + 1]];
      const [ti, tj] = this.tileOf(x, z);
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          const q = this.node(ti + di, tj + dj);
          if (q <= p) continue;
          const [u, v] = [this.at[q * 2], this.at[q * 2 + 1]];
          const d = Math.hypot(u - x, v - z);
          if (d > REACH) continue;
          const least = this.least([x, z], [u, v]);
          if (least >= need) {
            // Narrow is slower: everybody keeps to the middle of the street if they can.
            const cost = d * (least < 0.6 ? 1.5 : 1);
            this.links[p].push({ to: q, cost });
            this.links[q].push({ to: p, cost });
            continue;
          }
          // Round a corner, between points of patches side by side: square by square.
          if (Math.max(Math.abs(di), Math.abs(dj)) > 1) continue;
          const via = this.around(cellOf(x, z), cellOf(u, v));
          if (!via) continue;
          const cost = via.length * CELL * 1.2;
          this.links[p].push({ to: q, cost, via });
          this.links[q].push({ to: p, cost, via: [...via].reverse() });
        }
    }
    this.cost = new Float32Array(many + 2);
    this.mark = new Int32Array(many + 2);
    this.back = new Int32Array(many + 2);
    this.label();
  }
  /** Which points hang together, and which part is the biggest: a way begins and ends on that, if it can. */
  part = new Int32Array(0);
  main = 0;
  private label() {
    const many = this.at.length / 2;
    this.part = new Int32Array(many).fill(-1);
    const sizes: number[] = [];
    for (let s = 0; s < many; s++) {
      if (this.part[s] >= 0) continue;
      const list = [s];
      this.part[s] = sizes.length;
      for (let i = 0; i < list.length; i++)
        for (const { to } of this.links[list[i]])
          if (to >= 0 && this.part[to] < 0) {
            this.part[to] = sizes.length;
            list.push(to);
          }
      sizes.push(list.length);
    }
    this.main = sizes.indexOf(Math.max(...sizes));
  }
  /** A short way square by square between two squares near each other, or null; without its ends. */
  private around(a: number, b: number): XZ[] | null {
    const back = new Map<number, number>([[a, -1]]);
    const list = [a];
    const [bi, bj] = [b % WIDE, Math.floor(b / WIDE)];
    for (let i = 0; i < list.length && i < 900; i++) {
      const c = list[i];
      if (c === b) {
        const out: XZ[] = [];
        for (let m = back.get(b)!; m !== a && m >= 0; m = back.get(m)!) out.push(midOf(m));
        return out.reverse();
      }
      for (const m of [c - 1, c + 1, c - WIDE, c + WIDE]) {
        if (back.has(m) || !(this.room[m] >= this.need)) continue;
        // Not far from the two.
        if (Math.abs((m % WIDE) - bi) > TILE * 2 || Math.abs(Math.floor(m / WIDE) - bj) > TILE * 2) continue;
        back.set(m, c);
        list.push(m);
      }
    }
    return null;
  }
  private tileOf(x: number, z: number): [number, number] {
    const n = cellOf(x, z);
    return [Math.floor((n % WIDE) / TILE), Math.floor(Math.floor(n / WIDE) / TILE)];
  }
  private node(ti: number, tj: number) {
    return ti < 0 || tj < 0 || ti >= TILES || tj >= TILES ? -1 : this.byTile[tj * TILES + ti];
  }
  /** The least room along a straight line. */
  least(a: XZ, b: XZ) {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL * 0.5)));
    let least = Infinity;
    for (let i = 0; i <= n; i++) {
      const r = this.room[cellOf(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)];
      if (!(r < least)) continue;
      least = r;
      if (least < this.need) return least;
    }
    return least;
  }
  /** The points one can go to straight from somewhere, nearest first. */
  private near(p: XZ, most = 10): { n: number; d: number }[] {
    const [ti, tj] = this.tileOf(...p);
    const out: { n: number; d: number }[] = [];
    for (let r = 0; r <= 4 && out.length < most; r++)
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const q = this.node(ti + di, tj + dj);
          if (q < 0) continue;
          const d = Math.hypot(this.at[q * 2] - p[0], this.at[q * 2 + 1] - p[1]);
          if (d <= REACH * 1.4 && this.least(p, [this.at[q * 2], this.at[q * 2 + 1]]) >= this.need) out.push({ n: q, d });
        }
    // Points of the big part first: a little yard of its own leads nowhere.
    out.sort((a, b) => Number(this.part[b.n] === this.main) - Number(this.part[a.n] === this.main) || a.d - b.d);
    return out.slice(0, most);
  }
  /**
   * The way from one point to another over the net, with the two points at its ends; null if they don't hang
   * together. `own` makes some links a little dearer for somebody, so that not all take the same way.
   */
  way(a: XZ, b: XZ, own = 0): XZ[] | null {
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < REACH * 1.5 && this.least(a, b) >= this.need) return [a, b];
    // From a door in a nook no point may be in sight: then square by square to the nearest one.
    let [head, tail]: [XZ[], XZ[]] = [[], []];
    let from_ = this.near(a);
    if (!from_.length) {
      const r = this.toNet(a);
      if (!r) return null;
      [head, from_] = [r.cells, [{ n: r.n, d: r.cells.length * CELL }]];
    }
    let to = this.near(b);
    if (!to.length) {
      const r = this.toNet(b);
      if (!r) return null;
      [tail, to] = [[...r.cells].reverse(), [{ n: r.n, d: r.cells.length * CELL }]];
    }
    const found = this.search(a, b, from_, to, own);
    if (!found) return null;
    return [...head, ...found.slice(head.length ? 1 : 0, tail.length ? -1 : undefined), ...tail];
  }
  /** Square by square from a point to the nearest point of the net, not far. */
  private toNet(p: XZ): { n: number; cells: XZ[] } | null {
    const start = cellOf(...p);
    const back = new Map<number, number>([[start, -1]]);
    const list = [start];
    for (let i = 0; i < list.length && i < 6000; i++) {
      const c = list[i];
      const n = this.byCell.get(c);
      if (n !== undefined) {
        const cells: XZ[] = [];
        for (let m = c; m >= 0; m = back.get(m)!) cells.push(midOf(m));
        cells.reverse();
        cells[0] = p;
        return { n, cells };
      }
      for (const m of [c - 1, c + 1, c - WIDE, c + WIDE])
        if (!back.has(m) && this.room[m] >= this.need) {
          back.set(m, c);
          list.push(m);
        }
    }
    return null;
  }
  private hf = new Float64Array(1024);
  private hn = new Int32Array(1024);
  private search(a: XZ, b: XZ, from_: { n: number; d: number }[], to: { n: number; d: number }[], own: number): XZ[] | null {
    const many = this.at.length / 2;
    const [START, GOAL] = [many, many + 1];
    const { cost, mark, back } = this;
    const turn = ++this.turn;
    const ends = new Map(to.map((t) => [t.n, t.d]));
    // The same heap as pairs in an array, in two typed arrays: no pair made for each step (A24).
    let hf = this.hf;
    let hn = this.hn;
    let size = 0;
    const push = (n: number, f: number) => {
      if (size === hf.length) {
        const [f2, n2] = [new Float64Array(size * 2), new Int32Array(size * 2)];
        f2.set(hf);
        n2.set(hn);
        [hf, hn] = [f2, n2];
        [this.hf, this.hn] = [hf, hn];
      }
      let i = size++;
      hf[i] = f;
      hn[i] = n;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (hf[p] <= hf[i]) break;
        [hf[p], hf[i]] = [hf[i], hf[p]];
        [hn[p], hn[i]] = [hn[i], hn[p]];
        i = p;
      }
    };
    let topF = 0;
    const pop = () => {
      topF = hf[0];
      const top = hn[0];
      size--;
      if (size) {
        hf[0] = hf[size];
        hn[0] = hn[size];
        let i = 0;
        for (;;) {
          const [l, r] = [i * 2 + 1, i * 2 + 2];
          let m = i;
          if (l < size && hf[l] < hf[m]) m = l;
          if (r < size && hf[r] < hf[m]) m = r;
          if (m === i) break;
          [hf[m], hf[i]] = [hf[i], hf[m]];
          [hn[m], hn[i]] = [hn[i], hn[m]];
          i = m;
        }
      }
      return top;
    };
    const at = this.at;
    const guess = (n: number) => {
      if (n === GOAL) return 0;
      const [dx, dz] = [at[n * 2] - b[0], at[n * 2 + 1] - b[1]];
      return Math.sqrt(dx * dx + dz * dz);
    };
    const reach = (n: number, c: number, from: number) => {
      if (mark[n] === turn && cost[n] <= c) return;
      mark[n] = turn;
      cost[n] = c;
      back[n] = from;
      push(n, c + guess(n));
    };
    mark[START] = turn;
    cost[START] = 0;
    for (const f of from_) reach(f.n, f.d, START);
    while (size) {
      const n = pop();
      const f = topF;
      if (f > cost[n] + guess(n) + 1e-4) continue;
      if (n === GOAL) {
        const nodes: number[] = [];
        for (let m = back[GOAL]; m !== START; m = back[m]) nodes.push(m);
        nodes.reverse();
        const out: XZ[] = [a];
        nodes.forEach((m, i) => {
          if (i) {
            const link = this.links[nodes[i - 1]].find((l) => l.to === m);
            if (link?.via) out.push(...link.via);
          }
          out.push([this.at[m * 2], this.at[m * 2 + 1]]);
        });
        out.push(b);
        return out;
      }
      const last = ends.get(n);
      if (last !== undefined) reach(GOAL, cost[n] + last, n);
      for (const { to: m, cost: l } of this.links[n]) {
        const mine = own ? 1 + 0.35 * (((m * 73 + own * 37) % 17) / 17) : 1;
        reach(m, cost[n] + l * mine, n);
      }
    }
    return null;
  }
}

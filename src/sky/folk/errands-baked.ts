/**
 * The map of the outdoors worked out ahead (A24): what one can stand on, what stands in the way, the room
 * round each square, the nets of the streets and of the air. Working it out on the page takes some seconds of a
 * computer's time, which at three milliseconds a picture kept the streets empty for half a minute; so
 * `dev/sky-life-ways.mjs` works it out once and writes it, gzipped, into `errands-baked-data.ts`.
 *
 * `bake` makes the bytes from a finished `Ways` and `Air`; `unbake` puts them back. Each map carries a sum of
 * the drawing it was made from (`drawnSum`): a city drawn differently is worked out on the page instead, and
 * `tests/sky-life-baked.test.ts` fails until the file is made again.
 */
import { CELL, WIDE } from "./errands-floor";
import { Net } from "./errands-net";

/** A sum over the drawing, quick enough for the page: the lengths and every 97th number. */
export function drawnSum(soups: readonly ArrayLike<number>[]): number {
  let h = 2166136261;
  const mix = (v: number) => {
    h ^= Math.round(v * 64) & 0xffffffff;
    h = Math.imul(h, 16777619) >>> 0;
  };
  for (const pos of soups) {
    mix(pos.length);
    for (let i = 0; i < pos.length; i += 97) mix(pos[i]);
  }
  return h >>> 0;
}
/** Room up to 4, in 20ths (never more than there is), as a byte; nothing as 255. */
const q8 = (a: Float32Array) => Uint8Array.from(a, (v) => (v !== v ? 255 : Math.min(254, Math.floor(v * 20 + 1e-4))));
const unq8 = (a: Uint8Array) => Float32Array.from(a, (v) => (v === 255 ? NaN : v / 20));
/** The parts of a net that can't be worked out again quickly, in few bytes: changes from the one before. */
function netBytes(n: Net): Uint8Array[] {
  const many = n.at.length / 2;
  const half = (WIDE * CELL) / 2;
  const cellOf = (x: number, z: number) => Math.floor((z + half) / CELL) * WIDE + Math.floor((x + half) / CELL);
  const cells = Int32Array.from({ length: many }, (_, i) => cellOf(n.at[i * 2], n.at[i * 2 + 1]));
  const count = new Uint8Array(many);
  const to: number[] = [];
  const vias: number[] = [];
  const via: number[] = [];
  const tile = (c: number) => [Math.floor((c % WIDE) / 8), Math.floor(Math.floor(c / WIDE) / 8)];
  n.links.forEach((list, i) => {
    count[i] = list.length;
    for (const l of list) {
      // Which patch the other is in, from this one's: seven by seven round it.
      const [[a, b], [p, q]] = [tile(cells[i]), tile(cells[l.to])];
      to.push((p - a + 3) * 7 + (q - b + 3));
      vias.push(l.via?.length ?? 0);
      let was = cellOf(n.at[i * 2], n.at[i * 2 + 1]);
      for (const [x, z] of l.via ?? []) {
        const c = cellOf(x, z);
        via.push(c - was);
        was = c;
      }
    }
  });
  const steps = Int32Array.from(cells, (c, i) => c - (i ? cells[i - 1] : 0));
  return [steps, count, Uint8Array.from(to), Uint8Array.from(vias), Int16Array.from(via)].map(
    (a) => new Uint8Array(a.buffer),
  );
}
/** A net as it is kept: the square of each point, and each point's links (their lengths are worked out again). */
export interface NetParts {
  cells: Int32Array;
  links: { to: number; via?: [number, number][] }[][];
}
export interface Baked {
  sum: number;
  bits: Uint32Array;
  stand: Uint8Array;
  floor: Float32Array;
  room: Float32Array;
  street: Uint8Array;
  air: Float32Array[];
  nets: NetParts[];
}
/** The bytes of a finished map: a list of lengths, then each part. */
export function bake(sum: number, b: Omit<Baked, "sum" | "nets"> & { nets: Net[] }): Uint8Array {
  // The floor as whole 256ths, each the change from the square before it, which is small; where there is none, a mark.
  const floor = new Int16Array(b.floor.length);
  const none = Uint8Array.from(b.floor, (v) => (v !== v ? 1 : 0));
  let was = 0;
  for (let n = 0; n < floor.length; n++) {
    const v = b.floor[n] !== b.floor[n] ? was : Math.round(b.floor[n] * 256);
    floor[n] = v - was;
    was = v;
  }
  const parts: Uint8Array[] = [
    new Uint8Array(b.bits.buffer.slice(0)),
    b.stand,
    new Uint8Array(floor.buffer),
    none,
    q8(b.room),
    b.street,
    ...b.air.map(q8),
    ...b.nets.flatMap(netBytes),
  ];
  const head = Uint32Array.from([sum, b.air.length, b.nets.length, parts.length, ...parts.map((p) => p.length)]);
  const out = new Uint8Array(head.byteLength + parts.reduce((s, p) => s + p.length, 0));
  out.set(new Uint8Array(head.buffer), 0);
  let at = head.byteLength;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
/** A map back from its bytes; the nets are given the room they were made on. */
export function unbake(bytes: Uint8Array): Baked {
  const word = (i: number) => new DataView(bytes.buffer, bytes.byteOffset).getUint32(i * 4, true);
  const [sum, airs, nets, many] = [word(0), word(1), word(2), word(3)];
  const lengths = Array.from({ length: many }, (_, i) => word(4 + i));
  let at = (4 + many) * 4;
  const next = () => {
    const p = bytes.slice(at, at + lengths.shift()!);
    at += p.length;
    return p;
  };
  const bits = new Uint32Array(next().buffer);
  const stand = next();
  const deltas = new Int16Array(next().buffer);
  const none = next();
  const floor = new Float32Array(deltas.length);
  let v = 0;
  for (let n = 0; n < deltas.length; n++) {
    v += deltas[n];
    floor[n] = none[n] ? NaN : v / 256;
  }
  const room = unq8(next());
  const street = next();
  const air = Array.from({ length: airs }, () => unq8(next()));
  const netList: NetParts[] = [];
  for (let k = 0; k < nets; k++) {
    const [steps, count, to, vias, via] = [
      new Int32Array(next().buffer),
      next(),
      next(),
      next(),
      new Int16Array(next().buffer),
    ];
    const cells = new Int32Array(steps.length);
    steps.forEach((d, i) => (cells[i] = d + (i ? cells[i - 1] : 0)));
    const T = Math.ceil(WIDE / 8);
    const byTile = new Map<number, number>();
    cells.forEach((c, i) => byTile.set(Math.floor(Math.floor(c / WIDE) / 8) * T + Math.floor((c % WIDE) / 8), i));
    const mid = (c: number): [number, number] => [((c % WIDE) + 0.5) * CELL - (WIDE * CELL) / 2, (Math.floor(c / WIDE) + 0.5) * CELL - (WIDE * CELL) / 2];
    let [l, w] = [0, 0];
    const links = Array.from({ length: cells.length }, (_, i) => {
      const [a, b] = [Math.floor((cells[i] % WIDE) / 8), Math.floor(Math.floor(cells[i] / WIDE) / 8)];
      return Array.from({ length: count[i] }, () => {
        const [p, q] = [a + Math.floor(to[l] / 7) - 3, b + (to[l] % 7) - 3];
        const many = vias[l];
        const out: NetParts["links"][number][number] = { to: byTile.get(q * T + p) ?? -1 };
        if (many) {
          let c = cells[i];
          out.via = Array.from({ length: many }, () => mid((c += via[w++])));
        }
        l++;
        return out;
      });
    });
    netList.push({ cells, links });
  }
  return { sum, bits, stand, floor, room, street, air, nets: netList };
}
/** Bytes from gzipped base64, in the page and in Node alike. */
export async function gunzip(b64: string): Promise<Uint8Array> {
  const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

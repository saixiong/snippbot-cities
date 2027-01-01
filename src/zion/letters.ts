/**
 * Writing on signs (review 15: "no blank board anywhere"): a small painted alphabet, five by seven, drawn as flat runs of
 * paint on a board's face. `signBoard` draws a board with its words and notes it in `SIGNS`, so a check can see that
 * every board drawn says something.
 */
import { Kit, type V3 } from "./kit";

// Each glyph: seven rows of five, top first; "#" is paint.
const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"], B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"], D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"], F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#..##", "#...#", "#...#", ".####"], H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."], J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"], L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"], N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."], P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"], R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."], T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."], V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"], X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."], Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."], "-": [".....", ".....", ".....", ".###.", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."], " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
};
const rows = (ch: string): string[] => FONT[ch] ?? FONT[" "];

/** Every sign drawn: what it says and how many runs of paint it took (a blank board has none). */
export const SIGNS: { text: string; runs: number }[] = [];

/**
 * Words on a plane: `at(u, v)` gives the point `u` across (0 to 1, left to right) and `v` up (0 to 1, bottom to top) of
 * the area to write in. Long words go on two lines. Returns how many runs of paint it drew.
 */
export function write(k: Kit, text: string, at: (u: number, v: number) => V3, aspect: number, col: string) {
  const words = text.toUpperCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  // A square cell is du across and du / aspect up (aspect = the board's height over its width). One line, or two
  // split nearest the middle, whichever lets the letters be bigger.
  const size = (ls: string[]) => {
    const cols = Math.max(...ls.map((l) => l.length)) * 6 - 1;
    const rowsN = ls.length * 8 - 1;
    return { cols, rowsN, cell: Math.min(0.88 / cols, (0.78 * aspect) / rowsN) };
  };
  let lines = [words.join(" ")];
  if (words.length > 1) {
    const half = lines[0].length / 2;
    let best = 1;
    for (let i = 2; i < words.length; i++) if (Math.abs(words.slice(0, i).join(" ").length - half) < Math.abs(words.slice(0, best).join(" ").length - half)) best = i;
    const two = [words.slice(0, best).join(" "), words.slice(best).join(" ")];
    if (size(two).cell > size(lines).cell) lines = two;
  }
  const { cols, rowsN, cell } = size(lines);
  const up = cell / aspect;
  const [w, h] = [cell * cols, up * rowsN];
  const [u0, v0] = [(1 - w) / 2, (1 + h) / 2];
  let runs = 0;
  lines.forEach((line, li) => {
    const off = ((Math.max(...lines.map((l) => l.length)) - line.length) * 6 * cell) / 2;
    [...line].forEach((ch, ci) => {
      rows(ch).forEach((row, r) => {
        for (let c = 0; c < 5; c++) {
          if (row[c] !== "#") continue;
          let e = c;
          while (e + 1 < 5 && row[e + 1] === "#") e++;
          const ua = u0 + off + (ci * 6 + c) * cell;
          const ub = u0 + off + (ci * 6 + e + 1) * cell;
          const vb = v0 - (li * 8 + r) * up;
          const va = vb - up;
          k.quad("plain", [at(ua, va), at(ub, va), at(ub, vb), at(ua, vb)], col);
          runs++;
          c = e;
        }
      });
    });
  });
  return runs;
}

/**
 * A board with its words, in the frame being drawn: its middle at (x, y, z), facing +z (or +x with `alongX`), w across and
 * h high. Noted in SIGNS.
 */
export function signBoard(k: Kit, text: string, x: number, y: number, z: number, w: number, h: number, board: string, paint = "#2a1a10", alongX = false, both = false) {
  const d = 0.08;
  if (alongX) k.box("plain", x, y - h / 2, z, d, h, w, board);
  else k.box("plain", x, y - h / 2, z, w, h, d, board);
  const at = (u: number, v: number): V3 => (alongX ? [x + d / 2 + 0.01, y - h / 2 + v * h, z + (u - 0.5) * w] : [x + (u - 0.5) * w, y - h / 2 + v * h, z + d / 2 + 0.01]);
  let runs = write(k, text, at, h / w, paint);
  // a board hung out from a wall or standing free is read from behind too
  if (both) runs += write(k, text, (u, v) => { const p = at(1 - u, v); return alongX ? [x - d / 2 - 0.01, p[1], p[2]] : [p[0], p[1], z - d / 2 - 0.01]; }, h / w, paint);
  SIGNS.push({ text, runs });
  return runs;
}

/** A board given as four corners with its words on it: `at(u, v)` maps the writing area (a hair in front of the board). */
export function signPlane(k: Kit, text: string, at: (u: number, v: number) => V3, aspect: number, board: [V3, V3, V3, V3], col: string, paint = "#2a1a10") {
  k.quad("plain", board, col);
  const runs = write(k, text, at, aspect, paint);
  SIGNS.push({ text, runs });
  return runs;
}

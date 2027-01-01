/**
 * Runs a shader's own text without a graphics card: the small part of GLSL that the scenes use, turned into JavaScript,
 * with every number kept as a card keeps it (single precision). So a test asks the shader itself, not a copy of it.
 * What it doesn't know it refuses, rather than guess.
 */
type Num = number | number[] | number[][];
const F = Math.fround;
const each = (f: (a: number, b: number, c: number) => number) => (a: Num, b?: Num, c?: Num): Num => {
  if (typeof a === "number" && typeof (b ?? 0) === "number" && typeof (c ?? 0) === "number") return F(f(a, b as number, c as number));
  const v = [a, b, c].find((x) => typeof x === "object") as number[];
  const at = (x: Num | undefined, i: number) => (typeof x === "object" ? (x[i] as number) : (x as number));
  return v.map((_, i) => F(f(at(a, i), at(b, i), at(c, i))));
};
/** For the four signs, which are nearly all of a shader's work: without the detour. */
const sign = (f: (a: number, b: number) => number) => (a: Num, b: Num): Num => {
  if (typeof a === "number") return typeof b === "number" ? F(f(a, b)) : (b as number[]).map((x) => F(f(a, x)));
  if (typeof b === "number") return (a as number[]).map((x) => F(f(x, b)));
  return (a as number[]).map((x, i) => F(f(x, (b as number[])[i])));
};
const dot = (a: Num, b: Num) => (typeof a === "number" ? F(a * (b as number)) : (a as number[]).reduce((n, x, i) => F(n + F(x * (b as number[])[i])), 0));
const times = sign((a, b) => a * b);
const minus = sign((a, b) => a - b);
const isMatrix = (x: Num): x is number[][] => typeof x !== "number" && typeof x[0] !== "number";
const mul = (a: Num, b: Num): Num => {
  if (!isMatrix(a)) return times(a, b);
  const on = (v: number[]) => [0, 1, 2, 3].map((r) => v.reduce((n, x, c) => F(n + F(a[c][r] * x)), 0));
  return isMatrix(b) ? b.map(on) : on(b as number[]);
};
const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b);
const long = (v: Num) => F(Math.sqrt(dot(v, v)));
const vec = (n: number) => (...v: Num[]) => {
  const all = v.flat(2) as number[];
  if (all.length === 1) return Array(n).fill(F(all[0]));
  if (all.length < n) throw new Error(`vec${n} of ${all.length}`);
  return all.slice(0, n).map(F);
};
const LIB: Record<string, unknown> = {
  F,
  ...{ add: sign((a, b) => a + b), sub: minus, mul, div: sign((a, b) => a / b), neg: each((a) => -a) },
  ...{ vec2: vec(2), vec3: vec(3), vec4: vec(4), float: (x: number) => F(Number(x)), int: (x: number) => Math.trunc(x) },
  ...{ sin: each(Math.sin), cos: each(Math.cos), acos: each(Math.acos), asin: each(Math.asin), exp: each(Math.exp), sqrt: each(Math.sqrt), pow: each(Math.pow) },
  ...{ abs: each(Math.abs), floor: each(Math.floor), fract: each((x) => x - Math.floor(x)), min: each((a, b) => Math.min(a, b)), max: each((a, b) => Math.max(a, b)), clamp: each(clamp) },
  atan: each((y, x?: number) => (x === undefined ? Math.atan(y) : Math.atan2(y, x))),
  mix: each((a, b, f) => F(a * F(1 - f)) + F(b * f)),
  smoothstep: each((a, b, x) => {
    const t = F(clamp(F(F(x - a) / F(b - a)), 0, 1));
    return F(t * t) * F(3 - F(2 * t));
  }),
  ...{ dot, length: long, distance: (a: Num, b: Num) => long(minus(a, b)), normalize: (v: Num) => times(v, F(1 / long(v))) },
};
const TYPES = new Set(["void", "bool", "int", "float", "vec2", "vec3", "vec4", "mat4"]);
const LEVEL: Record<string, number> = { "||": 1, "&&": 2, "==": 3, "!=": 3, "<": 4, ">": 4, "<=": 4, ">=": 4, "+": 5, "-": 5, "*": 6, "/": 6 };
const NAMED: Record<string, string> = { "+": "add", "-": "sub", "*": "mul", "/": "div" };
/** What the card fills in and what is read back. */
const GIVEN = ["position", "cameraPosition", "viewMatrix", "projectionMatrix", "gl_Position", "gl_FragColor"];

export interface Shader {
  /** sets uniforms, varyings and what the card gives, by name */
  set(values: Record<string, Num>): void;
  /** runs `main`; false where it threw the pixel away */
  run(): boolean;
  get(name: string): Num;
  /** one of the shader's own functions */
  call(name: string, ...v: Num[]): Num;
}
export const shader = (text: string, defines: Record<string, unknown> = {}): Shader => {
  // #ifdef and #define, then words
  const keep: boolean[] = [];
  const lines = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "").split("\n").filter((line) => {
    const [, what, name] = line.match(/^\s*#(\w+)\s*(\w*)/) ?? [];
    if (!what) return keep.every(Boolean);
    if (what === "ifdef") keep.push(name in defines);
    else if (what === "else") keep.push(!keep.pop());
    else if (what === "endif") keep.pop();
    else throw new Error(`#${what}`);
    return false;
  });
  const words = (s: string) => s.match(/(?:\d+\.\d*|\.\d+|\d+)(?:e[-+]?\d+)?|\w+|[-+*/<>=!]=|&&|\|\||\+\+|[^\s\w]/g) ?? [];
  const w = words(lines.join("\n")).flatMap((x) => (x in defines ? words(String(defines[x])) : [x]));
  let i = 0;
  const take = (want?: string) => {
    if (want && w[i] !== want) throw new Error(`${want} expected at: ${w.slice(Math.max(0, i - 8), i + 8).join(" ")}`);
    return w[i++];
  };
  const list = <T,>(end: string, one: () => T): T[] => {
    const all: T[] = [];
    while (w[i] !== end) all.push(one()), w[i] === "," && i++;
    return take(end), all;
  };
  const unit = (): string => {
    const x = take();
    let s: string;
    if (x === "-") return `neg(${unit()})`;
    if (x === "!") return `!${unit()}`;
    if (x === "(") (s = `(${expr()})`), take(")");
    else if (/^[\d.]/.test(x)) s = /^\d+$/.test(x) ? x : `F(${x})`;
    else if (w[i] === "(") {
      take("(");
      if (!own.has(x) && !(x in LIB)) throw new Error(`no function ${x}`);
      s = `${own.has(x) ? "$" : ""}${x}(${list(")", expr).join(",")})`;
    } else s = `$${x}`;
    for (;;) {
      if (w[i] === ".") {
        const parts = (i++, take()).split("").map((c) => "xyzwrgba".indexOf(c) % 4);
        s = parts.length === 1 ? `${s}[${parts[0]}]` : `pick(${s},[${parts}])`;
      } else if (w[i] === "[") (i++, (s += `[${expr()}]`)), take("]");
      else return s;
    }
  };
  const expr = (least = 0): string => {
    let a = unit();
    while (LEVEL[w[i]] > least) {
      const by = take();
      const b = expr(LEVEL[by]);
      a = by in NAMED ? `${NAMED[by]}(${a},${b})` : `(${a}${by.replace(/^([=!]=)$/, "$1=")}${b})`;
    }
    if (least === 0 && w[i] === "?") {
      take();
      const yes = expr();
      take(":");
      return `(${a}?${yes}:${expr()})`;
    }
    return a;
  };
  /** one or more with a type before them, or a change of one */
  const simple = (): string => {
    if (TYPES.has(w[i]) && w[i + 1] !== "(") {
      take();
      const all = [];
      do {
        const name = take();
        all.push(`$${name}${w[i] === "=" ? `=${(take(), expr())}` : ""}`);
      } while (w[i] === "," && take());
      return `let ${all.join(",")}`;
    }
    const name = take();
    const by = take();
    if (by === "++") return `$${name}++`;
    if (by === "=") return `$${name}=${expr()}`;
    if (!/^[-+*/]=$/.test(by)) throw new Error(`can't do ${name} ${by}`);
    return `$${name}=${NAMED[by[0]]}($${name},${expr()})`;
  };
  const step = (): string => {
    if (w[i] === "{") return take(), `{${list("}", step).join("")}}`;
    if (w[i] === ";") return take();
    if (w[i] === "if") {
      take(), take("(");
      const when = expr();
      take(")");
      const then = step();
      return `if(${when})${then}${w[i] === "else" ? (take(), `else ${step()}`) : ""}`;
    }
    if (w[i] === "for") {
      take(), take("(");
      const parts = [simple()];
      take(";"), parts.push(expr()), take(";"), parts.push(simple()), take(")");
      return `for(${parts.join(";")})${step()}`;
    }
    if (w[i] === "discard") return take(), take(";"), "return false;";
    if (w[i] === "return") return take(), `return ${w[i] === ";" ? "" : expr()}${take(";")}`;
    // several with a comma between them
    const all = [simple()];
    while (w[i] === ",") take(), all.push(simple());
    return take(";"), `${all.join(";")};`;
  };
  const own = new Set<string>();
  const names = new Set(GIVEN);
  let body = "";
  while (i < w.length) {
    const kind = take();
    if (kind === "centroid") continue; // (where in the pixel a varying is taken: here there is one place)
    if (["uniform", "varying", "attribute"].includes(kind)) {
      take();
      for (const name of list(";", take)) if (/^\w*[a-zA-Z_]\w*$/.test(name)) names.add(name);
    } else if (kind === "const") (body += `${simple()};\n`), take(";");
    else if (kind === "precision") while (take() !== ";");
    else if (TYPES.has(kind)) {
      const name = take();
      own.add(name), take("(");
      const given = list(")", () => (take(), `$${take()}`));
      body += `function $${name}(${given.join(",")})${step()}\n`;
    } else throw new Error(`can't read ${kind}`);
  }
  const all = [...names];
  const pick = (v: number[], parts: number[]) => parts.map((k) => v[k]);
  const made = new Function(
    ...["LIB", "pick"],
    `"use strict";const {${Object.keys(LIB)}}=LIB;let ${all.map((x) => `$${x}`)};\n${body}
    return {set(o){${all.map((x) => `if("${x}" in o)$${x}=o.${x};`).join("")}},run(){return $main()!==false},
    get(n){return {${all.map((x) => `$${x}`)}}["$"+n]},call(n,...v){return {${[...own].map((x) => `$${x}`)}}["$"+n](...v)}};`,
  )(LIB, pick) as Shader;
  return made;
};

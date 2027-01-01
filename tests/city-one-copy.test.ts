/**
 * "Every city loads its controls, building clicks and on-screen interface from the same module, with no city keeping its own
 * copy. Only content and visual theme differ." This reads the folders, so a city that comes later is held to it by itself.
 *
 * What a city hands over (`src/<city>/plug.tsx`, `content.tsx`) hears no pointer, wheel or key and has no control of its own:
 * buttons and fields come from react/ui.tsx, as the module's do. The drawing behind it may still carry the old page's
 * listeners, as long as they are only bound where it isn't mounted with `desk`. `theme.css` sets the variables of city.css under
 * the city's one class, and otherwise only what the drawing itself writes on the picture.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(ROOT, "src");
const short = (file: string) => relative(ROOT, file);

// ------------------------------------------------------------ what a file does
/** What a hand or a keyboard tells. Others are free: a lost picture, less motion, a hidden page. */
const HAND = /^(pointer|mouse|touch|wheel|key|click|dblclick|auxclick|contextmenu|drag|drop|gesture|DOMMouseScroll)/i;
const ON = /^on(pointer|mouse|touch|wheel|key|click|dblclick|doubleclick|auxclick|contextmenu|drag|drop|gesture|input|change|submit)/i;
/** On a button of react/ui.tsx these say what it does. */
const SAYS = /^on(Click|Change)$/;
const CONTROLS = ["button", "a", "input", "select", "textarea", "form", "dialog", "details", "summary"];

interface Source {
  file: string;
  tree: ts.SourceFile;
  text(n: ts.Node): string;
}
const parse = (file: string, text: string): Source => {
  const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  return { file, tree, text: (n) => n.getText(tree) };
};
const all = (s: Source): ts.Node[] => {
  const list: ts.Node[] = [];
  const go = (n: ts.Node): void => {
    list.push(n);
    ts.forEachChild(n, go);
  };
  go(s.tree);
  return list;
};
const where = (s: Source, n: ts.Node) =>
  `${s.file}:${s.tree.getLineAndCharacterOfPosition(n.getStart(s.tree)).line + 1}`;

const [YES, NO] = [/(^|[^!\w.])(\w+\??\.)*desk\b/, /!\s*(\w+\??\.)*desk\b/];
/** Whether it is reached only where the drawing isn't mounted for the one interface (`desk`). */
function oldOnly(s: Source, n: ts.Node): boolean {
  for (let at = n; at.parent; at = at.parent) {
    const p = at.parent;
    if (ts.isIfStatement(p) || ts.isConditionalExpression(p)) {
      const [ask, yes, no] = ts.isIfStatement(p)
        ? [p.expression, p.thenStatement, p.elseStatement]
        : [p.condition, p.whenTrue, p.whenFalse];
      const said = s.text(ask);
      if (at === yes && NO.test(said)) return true;
      if (at === no && YES.test(said) && !NO.test(said)) return true;
    }
    if (ts.isBinaryExpression(p) && at === p.right) {
      const [said, op] = [s.text(p.left), p.operatorToken.kind];
      if (op === ts.SyntaxKind.AmpersandAmpersandToken && NO.test(said)) return true;
      if (op === ts.SyntaxKind.BarBarToken && YES.test(said) && !NO.test(said)) return true;
    }
    if (ts.isBlock(p) || ts.isSourceFile(p))
      for (const before of p.statements) {
        if (before === at) break;
        // if (desk) return;
        if (!ts.isIfStatement(before) || before.elseStatement) continue;
        const [said, then] = [s.text(before.expression), s.text(before.thenStatement)];
        if (YES.test(said) && !NO.test(said) && /^(\{\s*)?return\b/.test(then)) return true;
      }
  }
  return false;
}
const calls = (list: ts.Node[]) => list.filter(ts.isCallExpression);
const called = (c: ts.CallExpression) =>
  ts.isPropertyAccessExpression(c.expression)
    ? c.expression.name.text
    : ts.isIdentifier(c.expression)
      ? c.expression.text
      : "";
/** An element of the old page that is never put on the page of the new one: nobody can press it. */
function offPage(s: Source, list: ts.Node[], name: string, deep = 0): boolean {
  if (deep > 4) return false;
  const puts = calls(list).filter(
    (c) =>
      /^(append|appendChild|prepend|insertBefore|replaceChildren|before|after)$/.test(called(c)) &&
      (c.arguments.some((a) => s.text(a) === name) ||
        (ts.isVariableDeclaration(c.parent) && s.text(c.parent.name) === name)),
  );
  return (
    !!puts.length &&
    puts.every(
      (c) =>
        oldOnly(s, c) ||
        offPage(s, list, s.text((c.expression as ts.PropertyAccessExpression).expression), deep + 1),
    )
  );
}
/** It is in a function that nobody asks for: `asked` are the names others bring in from this file. */
function leftOut(list: ts.Node[], n: ts.Node, asked: Asked): boolean {
  if (!asked) return false;
  let top = n;
  while (top.parent && !ts.isSourceFile(top.parent)) top = top.parent;
  if (!ts.isFunctionDeclaration(top) || !top.name) return false;
  const { name } = top;
  return !asked.has(name.text) && !list.some((x) => ts.isIdentifier(x) && x !== name && x.text === name.text);
}
/** Where a file hears a hand or a key by itself, though it is mounted for the one interface. */
function hears(s: Source, asked: Asked = null): string[] {
  const list = all(s);
  const found: string[] = [];
  const note = (n: ts.Node, what: string) =>
    leftOut(list, n, asked) || found.push(`${where(s, n)} ${what}`);
  // A library's own (three/addons/controls/OrbitControls) bind as soon as they are made.
  for (const from of brings(s)) if (/controls/i.test(from) && !from.startsWith(".")) found.push(`${s.file} brings ${from}`);
  for (const c of calls(list)) {
    const name = called(c);
    if (name === "cityControls" && !oldOnly(s, c)) note(c, "binds the controls itself");
    if (name !== "addEventListener") continue;
    const [e] = c.arguments;
    const literal = e && ts.isStringLiteralLike(e) ? e.text : null;
    if (literal !== null && !HAND.test(literal)) continue;
    const on = ts.isPropertyAccessExpression(c.expression) ? s.text(c.expression.expression) : "window";
    if (!oldOnly(s, c) && !offPage(s, list, on)) note(c, `hears ${literal ?? "what can't be read here"} on ${on}`);
  }
  for (const n of list) {
    if (
      ts.isBinaryExpression(n) &&
      n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(n.left) &&
      ON.test(n.left.name.text) &&
      n.left.name.text === n.left.name.text.toLowerCase() &&
      !oldOnly(s, n)
    )
      note(n, `sets ${n.left.name.text}`);
    if (ts.isJsxAttribute(n)) {
      const name = s.text(n.name);
      const tag = s.text(n.parent.parent.tagName);
      if (ON.test(name) && !(SAYS.test(name) && /^[A-Z]/.test(tag))) note(n, `<${tag} ${name}>`);
    }
  }
  return found;
}
/** Controls that aren't those of react/ui.tsx. */
const makes = (s: Source): string[] =>
  all(s).flatMap((n) =>
    (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && CONTROLS.includes(s.text(n.tagName))
      ? [`${where(s, n)} <${s.text(n.tagName)}>`]
      : ts.isCallExpression(n) &&
          called(n) === "createElement" &&
          n.arguments.some((a) => ts.isStringLiteralLike(a) && CONTROLS.includes(a.text))
        ? [`${where(s, n)} ${s.text(n)}`]
        : [],
  );

/** The names that are asked of a file; null: all of them. */
type Asked = Set<string> | null;
/** What a file brings in, and which names of it, without what is only a type. */
const names = (s: Source): [from: string, names: Asked][] =>
  all(s).flatMap((n): [string, Asked][] => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const c = n.importClause;
      const list = c?.namedBindings && ts.isNamedImports(c.namedBindings) ? c.namedBindings.elements : null;
      const real = (list ?? []).filter((x) => !x.isTypeOnly).map((x) => (x.propertyName ?? x.name).text);
      if (c?.isTypeOnly || (list?.length && !c?.name && !real.length)) return [];
      const whole = !!c?.namedBindings && !list;
      return [[n.moduleSpecifier.text, whole ? null : new Set(c?.name ? [...real, "default"] : real)]];
    }
    if (ts.isExportDeclaration(n) && !n.isTypeOnly && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier))
      return [[n.moduleSpecifier.text, null]];
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword)
      return n.arguments.filter(ts.isStringLiteralLike).map((x) => [x.text, null]);
    return [];
  });
const brings = (s: Source) => names(s).map(([from]) => from);

// ------------------------------------------------------------ the theme
interface Rule {
  selector: string;
  sets: [string, string][];
}
/** The rules of a style sheet; those within @media and the like too. */
function rules(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const list: Rule[] = [];
  let at = 0;
  const block = (own: boolean, selector: string): void => {
    const sets: [string, string][] = [];
    for (let from = at; at < text.length; at++) {
      const c = text[at];
      if (c === '"' || c === "'") at = text.indexOf(c, at + 1);
      else if (c === "(") at = text.indexOf(")", at);
      else if (c === "{") {
        const name = text.slice(from, at++).trim();
        block(!/^@(media|supports|layer|container)/.test(name), name);
        from = at + 1;
      } else if (c === ";" || c === "}") {
        const [key, ...value] = text.slice(from, at).split(":");
        if (key.trim()) sets.push([key.trim(), value.join(":").trim()]);
        from = at + 1;
        if (c === "}") break;
      }
    }
    if (own) list.push({ selector, sets });
  };
  block(false, "");
  return list;
}
const classes = (css: string) => new Set([...css.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)].map((m) => m[1]));
const CITY_CSS = readFileSync(join(SRC, "city/city.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const KNOWN = new Set(rules(CITY_CSS).flatMap((r) => r.sets.map(([k]) => k).filter((k) => k.startsWith("--city-"))));
const FRAME = new Set(rules(CITY_CSS).flatMap((r) => [...classes(r.selector)]));

/** What a theme does that it mustn't. `draws`: whether the city's drawing writes something with that class. */
function strays(css: string, look: string, draws: (name: string) => boolean): string[] {
  const found: string[] = [];
  if (/@import/.test(css)) found.push("@import");
  for (const { selector, sets } of rules(css)) {
    if (/^@(font-face|keyframes)/.test(selector) || /^(from|to|\d+%)/.test(selector)) continue;
    for (const one of selector.split(",").map((x) => x.trim())) {
      if (one === `.${look}`) {
        for (const [k] of sets) if (!KNOWN.has(k)) found.push(`${one} sets ${k}`);
        continue;
      }
      const own = [...classes(one)].filter((x) => x !== look);
      if (!one.startsWith(`.${look} `)) found.push(`${one} isn't under .${look}`);
      else if (!own.length) found.push(`${one} is for parts of the interface`);
      for (const x of own) {
        if (FRAME.has(x)) found.push(`${one} changes .${x} of the interface`);
        else if (!draws(x)) found.push(`${one}: the drawing has no .${x}`);
      }
      // What is written on the picture takes no press, and a variable of the module is set for the whole page or not at all.
      for (const [k, v] of sets) {
        if (KNOWN.has(k)) found.push(`${one} sets ${k}`);
        if (k === "cursor" || (k === "pointer-events" && v !== "none")) found.push(`${one} sets ${k}: ${v}`);
      }
    }
  }
  return found;
}

// ------------------------------------------------------------ the cities
const known = new Map<string, Source>();
const read = (file: string) => {
  let s = known.get(file);
  if (!s) known.set(file, (s = parse(short(file), readFileSync(file, "utf8"))));
  return s;
};
const at = (from: string, to: string): string | null => {
  const base = join(dirname(from), to);
  return (
    [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find(
      (f) => /\.tsx?$/.test(f) && existsSync(f),
    ) ?? null
  );
};
const inside = (file: string, folder: string) => !relative(join(SRC, folder), file).startsWith("..");
const own = (file: string) =>
  names(read(file)).flatMap(([from, asked]): [string, Asked][] => {
    const to = from.startsWith(".") && at(file, from);
    return to ? [[to, asked]] : [];
  });
/** The small parts that the module itself is made of. A city may use the same. */
const SHARED = new Set(
  readdirSync(join(SRC, "city"))
    .filter((f) => /\.tsx?$/.test(f))
    .flatMap((f) => own(join(SRC, "city", f)).map(([to]) => to))
    .filter((f) => !inside(f, "city")),
);
/** Everything a city's plug brings along, but for the module and its parts: by whom, and which names of it. */
function reached(plug: string) {
  const files = new Map<string, { by: string; asked: Asked }>([[plug, { by: "", asked: null }]]);
  for (const f of files.keys())
    for (const [to, asked] of own(f)) {
      if (inside(to, "city") || SHARED.has(to)) continue;
      const was = files.get(to);
      if (!was) files.set(to, { by: f, asked: asked && new Set(asked) });
      else if (!asked) was.asked = null;
      else for (const x of asked) was.asked?.add(x);
    }
  return files;
}
const cities = readdirSync(SRC, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(SRC, d.name, "plug.tsx")))
  .map((d) => {
    const folder = join(SRC, d.name);
    const plug = join(folder, "plug.tsx");
    const look = /\blook:\s*"([\w-]+)"/.exec(readFileSync(plug, "utf8"))?.[1] ?? "";
    // the plug, and what it says: these are the city's side of the contract
    const given = [plug, ...["content.tsx", "content.ts"].map((f) => join(folder, f)).filter((f) => existsSync(f))];
    return { name: d.name, folder, plug, look, given, theme: join(folder, "theme.css") };
  });
const OLD = (file: string) =>
  (inside(file, "react") && !SHARED.has(file)) || (/View\.tsx$/.test(file) && !inside(file, "city"));

describe("no city keeps its own copy of the interface", () => {
  it("there are cities to look at, High Skerry among them, each with a look of its own", () => {
    expect(cities.map((c) => c.name)).toContain("sky");
    for (const c of cities) expect(c.look, `the look of ${c.name}`).toMatch(/^city-/);
    expect(new Set(cities.map((c) => c.look)).size).toBe(cities.length);
    expect(SHARED).toContain(join(SRC, "react/ui.tsx"));
  });
  for (const c of cities)
    describe(c.name, () => {
      it("the plug and the content hear no pointer, wheel or key, and have no control of their own", () => {
        const found = c.given.flatMap((f) => [...hears(read(f)), ...makes(read(f))]);
        expect(found).toEqual([]);
      });
      it("nor does the drawing behind them, when it is mounted for the one interface", () => {
        const found = [...reached(c.plug)]
          .filter(([f]) => !c.given.includes(f))
          .flatMap(([f, { asked }]) => hears(read(f), asked));
        expect(found).toEqual([]);
      });
      it("nothing of an old page comes along", () => {
        const files = reached(c.plug);
        const old = [...files].filter(([f]) => OLD(f)).map(([f, { by }]) => `${short(by)} brings ${short(f)}`);
        expect(old).toEqual([]);
      });
      it("the theme sets the module's variables under its one class, and what the drawing writes", () => {
        expect(existsSync(c.theme), short(c.theme)).toBe(true);
        const drawn = [...reached(c.plug).keys()]
          .filter((f) => inside(f, c.name) && !c.given.includes(f))
          .map((f) => readFileSync(f, "utf8"))
          .join("\n");
        // It may write "xx-bub" and add "-o" to it for some.
        const draws = (name: string): boolean =>
          new RegExp(`["'\`\\s.]${name}["'\`\\s]`).test(drawn) ||
          (name.split("-").length > 2 && draws(name.slice(0, name.lastIndexOf("-"))));
        const css = readFileSync(c.theme, "utf8");
        expect(strays(css, c.look, draws)).toEqual([]);
        expect(rules(css).some((r) => r.selector === `.${c.look}`)).toBe(true);
      });
    });
  it("a city's page is the module and its plug, and nothing else", () => {
    const folder = join(ROOT, "dev/city");
    const found = readdirSync(folder)
      .filter((f) => f.endsWith(".tsx") && f !== "show.tsx")
      .flatMap((f) => {
        const s = read(join(folder, f));
        const from = brings(s);
        return [
          ...hears(s),
          ...makes(s),
          ...(from.includes("./show") ? [] : [`${f} doesn't show it with show.tsx`]),
          ...own(join(folder, f)).flatMap(([to]) => (OLD(to) ? [`${f} brings ${short(to)}`] : [])),
          ...from.filter((x) => /\.css$/.test(x) && !/\/theme\.css$/.test(x)).map((x) => `${f} brings ${x}`),
        ];
      });
    expect(found).toEqual([]);
    expect(own(join(folder, "show.tsx")).map(([f]) => short(f))).toEqual([join("src", "city", "index.ts")]);
  });
});

describe("the reading itself", () => {
  const file = (text: string) => parse("x.tsx", text);
  const many = (text: string) => hears(file(text)).length;
  it("finds whatever hears a hand or a key", () => {
    for (const text of [
      `canvas.addEventListener("pointerdown", f)`,
      `window.addEventListener('keydown', f)`,
      `addEventListener("wheel", f, { passive: false })`,
      `el?.addEventListener?.("click", f)`,
      `for (const [n, f] of list) canvas.addEventListener(n, f)`,
      `canvas.onpointerdown = f`,
      `document.onkeydown = f`,
      `cityControls(canvas, hands)`,
      `const x = <div onPointerDown={f} />`,
      `const x = <div onClick={f}>Go</div>`,
      `const x = <Card onKeyDown={f} />`,
      `const x = <span onWheel={f} />`,
      `import { OrbitControls } from "three/addons/controls/OrbitControls.js"`,
      `if (opts.desk) canvas.addEventListener("wheel", f)`,
      `if (opts.desk || calm) canvas.addEventListener("wheel", f)`,
      `if (!opts.desk) a(); else canvas.addEventListener("wheel", f)`,
      `if (!opts.desk) a(); canvas.addEventListener("wheel", f)`,
      `const off = desk ? cityControls(canvas, h) : null`,
      `const b = see.appendChild(make()); overlay.append(see); b.addEventListener("click", f)`,
    ])
      expect(many(text), text).toBe(1);
  });
  it("lets everything else be", () => {
    for (const text of [
      `canvas.addEventListener("webglcontextlost", f)`,
      `calm.addEventListener("change", f)`,
      `document.addEventListener("visibilitychange", f)`,
      `const x = <Button onClick={f}>Go</Button>`,
      `const x = <SelectField onChange={f} />`,
      `const o = { onPicture: f, onFloors: g, onClick: "no" }`,
      `if (!opts.desk) canvas.addEventListener("wheel", f)`,
      `if (!opts.desk) { a(); win.addEventListener("keydown", f); }`,
      `if (desk) a(); else canvas.addEventListener("wheel", f)`,
      `const off = desk ? () => {} : cityControls(canvas, h)`,
      `opts.desk || canvas.addEventListener("wheel", f)`,
      `!opts.desk && canvas.addEventListener("wheel", f)`,
      `function bind() { if (opts.desk) return; canvas.addEventListener("wheel", f); }`,
      `if (!o.desk || n.startsWith("webgl")) canvas.addEventListener(n, f)`,
      `const b = see.appendChild(make()); if (!o.desk) overlay.append(see); b.addEventListener("click", f)`,
      `// canvas.addEventListener("wheel", f)`,
    ])
      expect(many(text), text).toBe(0);
  });
  it("leaves out only a function that nobody asks for", () => {
    const text = `export function mount() { canvas.addEventListener("wheel", f); }
      export function help() {}`;
    const asks = (extra: string, ...x: string[]) => hears(file(text + extra), new Set(x)).length;
    expect(asks("", "help")).toBe(0);
    expect(asks("", "help", "mount")).toBe(1);
    expect(asks("\nexport function other() { mount(); }", "help")).toBe(1);
    expect(hears(file(text), null)).toHaveLength(1);
    expect(hears(file(`canvas.addEventListener("wheel", f)`), new Set())).toHaveLength(1);
  });
  it("finds a control that isn't the module's", () => {
    for (const text of [`<button>Go</button>`, `<input />`, `<a href="#">x</a>`, `<select></select>`])
      expect(makes(file(`const x = ${text}`)), text).toHaveLength(1);
    expect(makes(file(`doc.createElement("button")`))).toHaveLength(1);
    expect(makes(file(`const x = <p><Button>Go</Button><b>a</b></p>`))).toEqual([]);
  });
  it("tells a type from what is really brought in", () => {
    const text = `import type { A } from "./a"; import { type B } from "./b"; import { c, type D } from "./c"; import "./e";
      import F from "./f"; export * from "./g"; export type * from "./h"; const m = await import("./m");`;
    expect(names(file(text)).map(([from, x]) => `${from} ${x ? [...x].join() : "*"}`)).toEqual([
      ...["./c c", "./e ", "./f default", "./g *", "./m *"],
    ]);
  });
  it("knows what a theme may set", () => {
    const bad = (css: string) => strays(css, "city-x", (n) => n.startsWith("xx-"));
    for (const css of [
      `.city-x { --city-ink: #fff; --city-font: "A; b", serif; }`,
      `.city-x { --city-ink: url("a{b}.png"); } .city-x .xx-bub { color: red; pointer-events: none; }`,
      `.city-x .xx-bub > * { display: block } .city-x .xx-bub::after { content: ";" }`,
      `@font-face { font-family: X; src: url(x.woff2); } @keyframes xx { from { top: 0 } 50% { top: 1px } to { top: 0 } }`,
      `@media (max-width: 700px) { .city-x .xx-bub { max-width: 80% } }`,
      `/* .cv-bar { display: none } */ .city-x { }`,
    ])
      expect(bad(css), css).toEqual([]);
    for (const css of [
      `.city-x { color: red }`,
      `.city-x { --city-inkk: red }`,
      `.city-y { --city-ink: red }`,
      `:root { --city-ink: red }`,
      `.cv-bar { display: none }`,
      `.city-x .cv-bar { display: none }`,
      `.city-x button { border-radius: 0 }`,
      `.city-x .xx-bub .cv-bar { top: 0 }`,
      `.city-x .yy-panel { top: 0 }`,
      `.city-x .xx-bub { cursor: pointer }`,
      `.city-x .xx-bub { pointer-events: auto }`,
      `.city-x .xx-bub { --city-ink: red }`,
      `@media (max-width: 700px) { .city-x .cv-bar { top: 0 } }`,
      `.city-x, .cv-root { --city-ink: red }`,
      `@import "../old.css"; .city-x { --city-ink: red }`,
    ])
      expect(bad(css).length, css).toBeGreaterThan(0);
    expect([...KNOWN]).toEqual(expect.arrayContaining(["--city-ink", "--city-font", "--city-round"]));
    expect(FRAME).toContain("cv-root");
  });
});

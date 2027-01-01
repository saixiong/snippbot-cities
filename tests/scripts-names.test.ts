/**
 * The scripts are plain JavaScript, which the type check doesn't read: a name that is no longer there would only show when a
 * check gets as far as that line, perhaps after twenty minutes in a browser. So every name in them is looked up here.
 * Parts of them run in the page, so a browser's names are known too. Many of those are plain words (`name`, `close`, `top`), and
 * would hide that a variable of that name is gone: only the ones in PAGE may be used.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { expect, test } from "vitest";

/** "Cannot find name", and the same with a guess at what was meant, or in `{ name }`. */
const UNKNOWN = new Set([2304, 2552, 18004]);
/** What the scripts ask a browser for, in the parts that run there. */
const PAGE = new Set([
  ...["window", "document", "innerWidth", "innerHeight", "requestAnimationFrame", "getComputedStyle", "addEventListener"],
  ...["WheelEvent", "MutationObserver", "createImageBitmap", "OffscreenCanvas"],
]);
const unknown = (files: string[], own?: Record<string, string>) => {
  const o: ts.CompilerOptions = {
    ...{ allowJs: true, checkJs: true, noEmit: true, skipLibCheck: true, types: ["node"] },
    ...{ target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext },
    lib: ["lib.esnext.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
  };
  const host = ts.createCompilerHost(o);
  const read = host.getSourceFile.bind(host);
  host.getSourceFile = (name, how, ...more) => own?.[name] !== undefined ? ts.createSourceFile(name, own[name], how) : read(name, how, ...more);
  const has = host.fileExists.bind(host);
  host.fileExists = (name) => own?.[name] !== undefined || has(name);
  const all = ts.createProgram(files, o, host);
  const types = all.getTypeChecker();
  return files.flatMap((f) => {
    const file = all.getSourceFile(f)!;
    const says = (at: number, what: string) => `${f.slice(f.lastIndexOf("/") + 1)}:${file.getLineAndCharacterOfPosition(at).line + 1} ${what}`;
    const out = all.getSemanticDiagnostics(file).filter((d) => UNKNOWN.has(d.code)).map((d) => says(d.start!, ts.flattenDiagnosticMessageText(d.messageText, " ")));
    const look = (n: ts.Node) => {
      // a name that stands by itself (not `x.name`, nor the key in `{ name: 1 }`), and that only the browser has
      if (ts.isIdentifier(n) && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) && !PAGE.has(n.text)) {
        const s = ts.isShorthandPropertyAssignment(n.parent) ? types.getShorthandAssignmentValueSymbol(n.parent) : types.getSymbolAtLocation(n);
        const from = s?.declarations ?? [];
        const own = (d: ts.Declaration) => /lib\.dom[^/]*$/.test(d.getSourceFile().fileName) && (ts.isVariableDeclaration(d) || ts.isFunctionDeclaration(d));
        if (from.some(own) && from.every((d) => /lib\.dom[^/]*$/.test(d.getSourceFile().fileName))) out.push(says(n.getStart(file), `'${n.text}' is only the browser's.`));
      }
      ts.forEachChild(n, look);
    };
    look(file);
    return out;
  });
};
const here = join(import.meta.dirname, "..", "scripts").split("\\").join("/");

test("every name in the scripts is there", () => {
  const files = readdirSync(here).filter((f) => f.endsWith(".mjs")).map((f) => `${here}/${f}`);
  expect(files.length).toBeGreaterThan(5);
  expect(unknown(files)).toEqual([]);
}, 60_000);
test("and one that isn't is found, also where a browser has something of that name", () => {
  const f = `${here}/planted.mjs`;
  expect(unknown([f], { [f]: "const two = 2;\nif (one) console.log(two, process.argv);\n" })).toEqual(["planted.mjs:2 Cannot find name 'one'."]);
  const plain = "const two = { top: 1 };\nif (close) console.log(two.top, { name });\nconst stop = 1;\nconsole.log(stop, { close: 2 });\n";
  expect(unknown([f], { [f]: plain })).toEqual(["planted.mjs:2 'close' is only the browser's.", "planted.mjs:2 'name' is only the browser's."]);
}, 60_000);

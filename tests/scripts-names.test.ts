/**
 * The scripts are plain JavaScript, which the type check doesn't read: a name that is no longer there would only show when a
 * check gets as far as that line, perhaps after twenty minutes in a browser. So every name in them is looked up here.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { expect, test } from "vitest";

/** "Cannot find name", and the same with a guess at what was meant, or in `{ name }`. */
const UNKNOWN = new Set([2304, 2552, 18004]);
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
  return files.flatMap((f) => all.getSemanticDiagnostics(all.getSourceFile(f)).filter((d) => UNKNOWN.has(d.code)).map((d) => {
    const { line } = d.file!.getLineAndCharacterOfPosition(d.start!);
    return `${f.slice(f.lastIndexOf("/") + 1)}:${line + 1} ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`;
  }));
};
const here = join(import.meta.dirname, "..", "scripts").split("\\").join("/");

test("every name in the scripts is there", () => {
  const files = readdirSync(here).filter((f) => f.endsWith(".mjs")).map((f) => `${here}/${f}`);
  expect(files.length).toBeGreaterThan(5);
  expect(unknown(files)).toEqual([]);
}, 60_000);
test("and one that isn't is found", () => {
  const f = `${here}/planted.mjs`;
  expect(unknown([f], { [f]: "const two = 2;\nif (one) console.log(two, process.argv, document.title);\n" })).toEqual(["planted.mjs:2 Cannot find name 'one'."]);
}, 60_000);

/**
 * Audit (lane audit): the people's shader compiles. The unit tests never compile a shader, so a call to a function of
 * three's that stands above that function's definition passes every test and draws nobody (finding A24). Here the
 * vertex shader of the people's material is put together as three does it (`onBeforeCompile`, then every `#include`
 * filled in), and every function three defines in a chunk must be defined before the first line that calls it.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { limbs } from "../src/hold/figure";

const fill = (src: string, depth = 0): string =>
  depth > 8 ? src : src.replace(/^[ \t]*#include +<([\w]+)>/gm, (_, name: string) => fill((THREE.ShaderChunk as Record<string, string>)[name] ?? "", depth + 1));
/** Every function a shader chunk of three defines, by name. */
const THREE_FUNCTIONS = [
  ...new Set(
    Object.values(THREE.ShaderChunk as Record<string, string>).flatMap((c) =>
      [...c.matchAll(/^\s*(?:highp\s+|mediump\s+)?(?:int|uint|float|vec[234]|ivec[234]|mat[34]|bool|void)\s+(\w+)\s*\(/gm)].map((m) => m[1]),
    ),
  ),
].filter((n) => n !== "main");
/** Functions called before they are defined, in a whole vertex shader. */
export const usedBeforeMade = (text: string): string[] => {
  // comments say what they like; only code calls
  const src = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")).replace(/\/\/[^\n]*/g, "");
  const out: string[] = [];
  for (const name of THREE_FUNCTIONS) {
    const def = new RegExp(`(?:int|uint|float|vec[234]|ivec[234]|mat[34]|bool|void)\\s+${name}\\s*\\(`).exec(src);
    const call = new RegExp(`(?<![\\w.])${name}\\s*\\(`, "g");
    let m: RegExpExecArray | null;
    while ((m = call.exec(src))) {
      if (def && m.index >= def.index) break;
      // a line that is the definition itself isn't a call
      const line = src.slice(src.lastIndexOf("\n", m.index) + 1, src.indexOf("\n", m.index));
      if (new RegExp(`(?:int|uint|float|vec[234]|ivec[234]|mat[34]|bool|void)\\s+${name}\\s*\\(`).test(line)) continue;
      out.push(`${name} called at line ${src.slice(0, m.index).split("\n").length}${def ? `, made at line ${src.slice(0, def.index).split("\n").length}` : ", never made"}`);
      break;
    }
  }
  return out;
};
/** The people's vertex shader, as three would compile it. */
const peopleVertex = (): string => {
  const m = limbs(new THREE.MeshStandardMaterial({ vertexColors: true }));
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} as Record<string, THREE.IUniform> };
  m.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
  return fill(shader.vertexShader);
};

describe("audit: the people's shader", () => {
  it("knows three's functions", () => expect(THREE_FUNCTIONS).toContain("getIndirectIndex"));
  it("calls no function of three's before three has made it", () => {
    const src = peopleVertex();
    expect(src).toContain("limbTurn");
    expect(usedBeforeMade(src)).toEqual([]);
  });
  it("planted: a helper that calls getIndirectIndex right after <common> is seen", () => {
    const m = limbs(new THREE.MeshStandardMaterial({ vertexColors: true }));
    const was = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      was.call(m, s, r);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nint early(){ return int(getIndirectIndex(gl_DrawID)); }");
    };
    const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: "", uniforms: {} as Record<string, THREE.IUniform> };
    m.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(usedBeforeMade(fill(shader.vertexShader)).join()).toContain("getIndirectIndex");
  });
});

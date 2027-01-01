/**
 * The stalls the sellers stand behind: on the skins, under the Ribs and at the bridge heads, one in front of everybody
 * whose errand is selling (`stall`, `seller`). A trestle table with something on it, two poles and an awning of the
 * seller's own colour. Placed once, where the seller's errand says they stand: they don't move.
 */
import * as THREE from "three";
import { dice, type P3 } from "../base";
import { ERRANDS } from "./errands";
import { UNIT } from "./folk";
import { ball, box, lathe, one, painted, rod } from "./shapes";

const AWNINGS = ["#e0a020", "#b8323a", "#2f8f78", "#3a5fb0", "#efe7d6", "#7a2f6f", "#d86a3a"];
export interface Stall {
  at: P3;
  face: number;
  colour: string;
  /** what is on the table: one of `WARES` */
  wares: number;
}
/**
 * Eight kinds of goods, told apart from ten units off by shape and colour (review 11): eggs in straw, spice cones, folded
 * hides, copper pots, lamps, birds in cages, bread, bolts of cloth. On the table, in metres from its middle front.
 */
export const WARES = ["eggs", "spice", "hides", "pots", "lamps", "birds", "bread", "cloth"] as const;
const waresOf = (reason: string, i: number) => {
  const r = reason.toLowerCase();
  const by: [RegExp, number][] = [[/egg/, 0], [/pepper|spice|honey/, 1], [/scale|hide/, 2], [/pot|clay/, 3], [/lantern/, 4], [/feather|bird/, 5], [/dough|pancake|fritter|roll|crisp|ring/, 6], [/cord|braid|button|cloth/, 7]];
  for (const [re, k] of by) if (re.test(r)) return k;
  return Math.floor(dice(i + 0.71) * WARES.length);
};
/** One stall for each seller, half a metre ahead of where they stand. */
/** One stall for each seller (made when asked: in the browser the errands come a moment after the page). */
export const stallsNow = (): Stall[] => ERRANDS.filter((e) => e.kind === "stall" || e.kind === "seller" || e.kind === "ribstall").flatMap((e, i) => {
  const s = e.steps.find((st) => st.kind === "do" && st.act === "sell");
  if (!s || s.kind !== "do") return [];
  const ahead = 0.5;
  const at: P3 = [s.at[0] + Math.sin(s.face) * ahead, s.at[1], s.at[2] + Math.cos(s.face) * ahead];
  return [{ at, face: s.face, colour: AWNINGS[Math.floor(dice(i + 0.37) * AWNINGS.length)], wares: waresOf(e.reason, i) }];
});
export class Stalls {
  readonly group = new THREE.Group();
  private readonly list = stallsNow();
  constructor(plain: THREE.Material, glow?: THREE.Material) {
    // In metres, scaled to the canyon's units: a table 1.6 wide, 0.9 high; poles 2.1; the awning sloping forward.
    const frame = one(
      box(1.6, 0.06, 0.7, 0, 0.88, 0.35, "#8a5d38"),
      ...[[-0.75, 0.05], [0.75, 0.05], [-0.75, 0.65], [0.75, 0.65]].map(([x, z]) => box(0.06, 0.88, 0.06, x, 0.44, z, "#6b4a2e")),
      rod([-0.8, 0, -0.05], [-0.8, 2.1, -0.05], 0.03, "#6b4a2e", 4),
      rod([0.8, 0, -0.05], [0.8, 2.1, -0.05], 0.03, "#6b4a2e", 4),
    );
    const T = 0.91; // the table's top
    const xs = [-0.55, -0.2, 0.15, 0.5];
    const goods: THREE.BufferGeometry[] = [
      // eggs in a straw nest: pale, big, in heaps
      one(...xs.flatMap((x) => [box(0.3, 0.05, 0.3, x, T + 0.02, 0.35, "#d8c070"), ...[-0.06, 0.06].map((d) => ball(x + d, T + 0.1, 0.35 + d, 0.06, 0.08, 0.06, 6, "#f6ecd8"))])),
      // spice cones, bright: saffron, red, green, brown
      one(...xs.map((x, k) => painted(new THREE.ConeGeometry(0.12, 0.3, 7).translate(x, T + 0.15, 0.35), ["#f0b020", "#c03020", "#6a9a30", "#8a5a30"][k]))),
      // hides folded in stacks, and one hung over the front
      one(...xs.slice(0, 3).map((x, k) => box(0.32, 0.12 + k * 0.04, 0.4, x, T + 0.08, 0.35, ["#9a6a4a", "#c8a070", "#6a4a3a"][k])), box(0.9, 0.5, 0.02, 0, T - 0.25, 0.71, "#b88a60")),
      // copper pots of every size
      one(...xs.map((x, k) => lathe([[0.001, 0], [0.09 + k * 0.02, 0], [0.12 + k * 0.02, 0.12], [0.09, 0.18 + k * 0.03]], 7, "#c07a3a").translate(x, T, 0.35))),
      // lamps: brass frames with a warm pane
      one(...xs.map((x) => one(box(0.14, 0.2, 0.14, x, T + 0.12, 0.35, "#ffd38a"), box(0.17, 0.03, 0.17, x, T + 0.24, 0.35, "#8a6a30")))),
      // birds in round cages
      one(...xs.slice(0, 3).map((x) => one(painted(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 8, 1, true).translate(x, T + 0.15, 0.35), "#b89a60"), ball(x, T + 0.12, 0.35, 0.05, 0.05, 0.08, 5, "#e05030"), ball(x, T + 0.31, 0.35, 0.13, 0.03, 0.13, 6, "#8a6a30")))),
      // loaves of bread, round and long
      one(...xs.map((x, k) => ball(x, T + 0.06, 0.35, k % 2 ? 0.16 : 0.1, 0.07, 0.1, 6, "#b07a40"))),
      // bolts of cloth, lying side by side, bright
      one(...xs.map((x, k) => painted(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 8).rotateX(Math.PI / 2).translate(x, T + 0.08, 0.35), ["#3a5fb0", "#c84a2f", "#2f8f78", "#e0a020"][k]))),
    ];
    const awning = painted(new THREE.PlaneGeometry(1.8, 1.0).rotateX(-Math.PI / 2 + 0.5).translate(0, 2.0, 0.35));
    const put = (g: THREE.BufferGeometry, colour: (s: Stall) => string) => {
      const m = new THREE.InstancedMesh(g, plain, Math.max(1, this.list.length));
      const M = new THREE.Matrix4();
      const c = new THREE.Color();
      this.list.forEach((s, i) => {
        M.compose(new THREE.Vector3(...s.at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.face), new THREE.Vector3(UNIT, UNIT, UNIT));
        m.setMatrixAt(i, M);
        m.setColorAt(i, c.set(colour(s)));
      });
      m.count = this.list.length;
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    };
    put(frame, () => "#ffffff");
    put(awning, (s) => s.colour);
    // What each sells, on its table.
    goods.forEach((g, k) => {
      const list = this.list.filter((st) => st.wares === k);
      if (!list.length) return;
      const m = new THREE.InstancedMesh(g, plain, list.length);
      const M = new THREE.Matrix4();
      list.forEach((st, i) => {
        M.compose(new THREE.Vector3(...st.at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), st.face), new THREE.Vector3(UNIT, UNIT, UNIT));
        m.setMatrixAt(i, M);
      });
      this.group.add(m);
    });
    // A lantern under the front of each awning: lit, it glows by night (the glow stuff brightens with the dark), so the
    // market and the food skins are lit streets after dusk.
    if (glow) {
      const lantern = one(rod([0, 2.0, 0.8], [0, 1.72, 0.8], 0.012, "#3a3430", 3), box(0.16, 0.22, 0.16, 0, 1.6, 0.8, "#ffc060"));
      const m = new THREE.InstancedMesh(lantern, glow, Math.max(1, this.list.length));
      const M = new THREE.Matrix4();
      this.list.forEach((s, i) => {
        M.compose(new THREE.Vector3(...s.at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.face), new THREE.Vector3(UNIT, UNIT, UNIT));
        m.setMatrixAt(i, M);
        m.setColorAt(i, new THREE.Color("#ffffff"));
      });
      m.count = this.list.length;
      this.group.add(m);
    }
    (this.group.children[1] as THREE.Mesh).material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  }
}

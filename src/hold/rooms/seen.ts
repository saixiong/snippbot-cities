/**
 * What a visitor sees of an open floor, measured in a picture itself: the scene is drawn once more into a small picture
 * with the page's own camera, the floor's contents (its slab, rooms, furniture and people) in one flat colour that
 * nothing else has, everything else as it is. Where that colour shows, the floor is seen; where the floor's outline
 * lies on the screen and it doesn't, something else stands before it (a wall that didn't make way, a roof, another
 * house, rock). The walls that fold away in the shader are drawn as they are, so nothing is judged from numbers the eye
 * doesn't get, and light and shadow don't matter.
 */
import * as THREE from "three";

export interface Sight {
  /** of the floor's outline on the screen, the share where the floor is seen */
  share: number;
  /** how wide what is seen of the floor is, as a share of the picture's width */
  wide: number;
  /** how tall all that is marked stands in the picture, as a share of its height */
  tall?: number;
  /** the share of the floor's outline that lies off the screen */
  cut: number;
  /** pixels of the outline on the small picture */
  px: number;
  /** the marked picture itself, as a PNG data address, when asked for (to see what the tour saw) */
  picture?: string;
  /** each outline's own sums and where its corners fell, when asked for */
  each?: { share: number; cut: number; px: number; pts: number[][] }[];
}
const W = 320;
/** The floor's colour in the picture: pure magenta. */
export const MARK = [255, 0, 255] as const;
/**
 * Whether a pixel is the floor's colour: by its hue, not its brightness, for at night a veil of the sky over the city
 * dims even an unlit colour (seen: 190, 3, 195). Red and blue alike and strong, next to no green: nothing else is.
 */
const marked = (a: Uint8Array, o: number) => {
  const [r, g, b] = [a[o], a[o + 1], a[o + 2]];
  const lo = Math.min(r, b);
  return lo > 70 && g < lo * 0.2 && Math.abs(r - b) < Math.max(r, b) * 0.2;
};

/**
 * The see-through things of a scene that show now: points (snow, sparks) and whatever is drawn blended without writing its
 * depth (steam, clouds, glass), none of what is marked. Each object once; its children go with it.
 */
export function veilsOf(scene: THREE.Object3D, mark: readonly THREE.Object3D[] = []): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const marked = new Set<THREE.Object3D>();
  for (const o of mark) o.traverse((m) => marked.add(m));
  const see = (o: THREE.Object3D) => {
    if ((o as THREE.Points).isPoints) return true;
    const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
    return mats.length > 0 && mats.every((m) => m.transparent && !m.depthWrite);
  };
  const walk = (o: THREE.Object3D) => {
    if (!o.visible || marked.has(o)) return;
    if (o !== scene && see(o)) return void out.push(o);
    o.children.forEach(walk);
  };
  walk(scene);
  return out;
}

/**
 * `polys`: the floor's outline in the world at its height (all floors open: each floor's; the best seen counts).
 * `mark`: what belongs to the floor.
 */
export function sightOf(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, mark: readonly THREE.Object3D[], polys: readonly (readonly THREE.Vector3[])[], keep = false): Sight {
  const H = Math.max(8, Math.round(W / Math.max(0.2, camera.aspect)));
  const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true });
  const px = new Uint8Array(W * H * 4);
  const flat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0, 1), fog: false, side: THREE.DoubleSide, toneMapped: false });
  const kept: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  for (const o of mark)
    o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      kept.push([mesh, mesh.material]);
      mesh.material = flat;
    });
  // What one sees through stays out of the marked picture: snow, steam, a cloud's puff, glass (audit A42: the High Keep's
  // hall under a cloud and the Rinsing Steps under steam came out pale magenta and counted 0% seen, though in view).
  const veils = veilsOf(scene, mark);
  veils.forEach((o) => (o.visible = false));
  const was = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
  } finally {
    for (const [m, mat] of kept) m.material = mat;
    veils.forEach((o) => (o.visible = true));
    renderer.setRenderTarget(was);
    rt.dispose();
    flat.dispose();
  }
  // The outline on the small picture; the rows of a read picture go from the bottom up, as y does on the screen.
  const all = polys.map((poly) =>
    measure(px, W, H, poly.map((p) => {
      const v = p.clone().project(camera);
      return { x: ((v.x + 1) / 2) * W, y: ((v.y + 1) / 2) * H, behind: v.z > 1 };
    })),
  );
  // The floor best seen: of what of it is on the picture, the most in view (a floor mostly off the picture doesn't count).
  const worth = (m: Sight) => m.share * (1 - m.cut);
  const best: Sight = all.reduce((a, b) => (worth(b) > worth(a) ? b : a), { share: 0, wide: 0, tall: 0, cut: 1, px: 0 });
  if (keep && typeof document !== "undefined") {
    const c = document.createElement("canvas");
    [c.width, c.height] = [W, H];
    const img = new ImageData(W, H);
    for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    c.getContext("2d")?.putImageData(img, 0, 0);
    best.picture = c.toDataURL("image/png");
    best.each = all.map((m, i) => ({ share: m.share, cut: m.cut, px: m.px, pts: polys[i].map((p) => { const v = p.clone().project(camera); return [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(3)]; }) }));
  }
  return best;
}
/** The sums of `sightOf` from the marked picture and the outline in its pixels: kept apart so the tests can try them. */
export function measure(a: Uint8Array, W: number, H: number, pts: readonly { x: number; y: number; behind?: boolean }[]): Sight {
  if (pts.length < 3 || pts.some((p) => p.behind)) return { share: 0, wide: 0, cut: 1, px: 0 };
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [p, q] = [pts[i], pts[(i + 1) % pts.length]];
    area += p.x * q.y - q.x * p.y;
  }
  area = Math.abs(area) / 2;
  const inside = (x: number, y: number) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [p, q] = [pts[i], pts[j]];
      if (p.y > y !== q.y > y && x < ((q.x - p.x) * (y - p.y)) / (q.y - p.y) + p.x) c = !c;
    }
    return c;
  };
  const x0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.x))));
  const x1 = Math.min(W - 1, Math.ceil(Math.max(...pts.map((p) => p.x))));
  const y0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.y))));
  const y1 = Math.min(H - 1, Math.ceil(Math.max(...pts.map((p) => p.y))));
  let px = 0;
  let seen = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (!inside(x + 0.5, y + 0.5)) continue;
      px++;
      if (marked(a, (y * W + x) * 4)) seen++;
    }
  // How wide: all of the floor that shows, its furniture and people standing up over its outline too.
  const xs: number[] = [];
  for (let x = 0; x < W; x++) {
    let n = 0;
    for (let y = 0; y < H; y++) if (marked(a, (y * W + x) * 4)) n++;
    if (n >= 2) xs.push(x);
  }
  const wide = xs.length > 3 ? (xs[Math.floor((xs.length - 1) * 0.98)] - xs[Math.floor((xs.length - 1) * 0.02)] + 1) / W : 0;
  const ys: number[] = [];
  for (let y = 0; y < H; y++) {
    let n = 0;
    for (let x = 0; x < W; x++) if (marked(a, (y * W + x) * 4)) n++;
    if (n >= 2) ys.push(y);
  }
  const tall = ys.length > 3 ? (ys[Math.floor((ys.length - 1) * 0.98)] - ys[Math.floor((ys.length - 1) * 0.02)] + 1) / H : 0;
  return { share: px ? seen / px : 0, wide, tall, cut: area > 0 ? Math.max(0, 1 - px / area) : 1, px };
}

/**
 * Whether something flickers: two surfaces in one place (or a cut exactly on a surface) make fine dashes that change
 * when the eye moves a hair. The scene is drawn twice with the eye half a thousandth of a unit apart; a still
 * picture changes only at a few edges, a flickering one over whole surfaces. The share of the picture that changed.
 */
export function flickerOf(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, w = 640, show?: (a: Uint8Array, b: Uint8Array, w: number, h: number) => void): number {
  const h = Math.max(8, Math.round(w / Math.max(0.2, camera.aspect)));
  const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true });
  const [a, b] = [new Uint8Array(w * h * 4), new Uint8Array(w * h * 4)];
  const was = renderer.getRenderTarget();
  const at = camera.position.clone();
  const q = camera.quaternion.clone();
  // Both pictures with the shadows of the last frame: a shadow map fitted to the eye anew would shimmer at its edges,
  // which is no flicker of a surface.
  const auto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = false;
  // A hair: half a thousandth of a unit, a tenth of a pixel even close up, so the edges of things stay where they are
  // (at three thousandths they moved by half a pixel in a close room and counted as 2 % flicker).
  const nudge = new THREE.Vector3(1, 0.7, 0.3).normalize().multiplyScalar(0.0005);
  try {
    for (const [into, off] of [[a, 0], [b, 1]] as const) {
      camera.position.copy(at).addScaledVector(nudge, off);
      camera.quaternion.copy(q);
      camera.updateMatrixWorld(true);
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(rt, 0, 0, w, h, into);
    }
  } finally {
    renderer.shadowMap.autoUpdate = auto;
    camera.position.copy(at);
    camera.quaternion.copy(q);
    camera.updateMatrixWorld(true);
    renderer.setRenderTarget(was);
    rt.dispose();
  }
  show?.(a, b, w, h);
  return changed(a, b);
}
/** The share of pixels that differ much between two pictures, not counting lone ones at an edge. */
export function changed(a: Uint8Array, b: Uint8Array): number {
  let n = 0;
  for (let o = 0; o < a.length; o += 4) if (Math.max(Math.abs(a[o] - b[o]), Math.abs(a[o + 1] - b[o + 1]), Math.abs(a[o + 2] - b[o + 2])) > 40) n++;
  return n / (a.length / 4);
}

/**
 * How light a floor's furniture is against the floor beside it, as one sees it: the picture drawn as it is, and once
 * more with the floor's slab in one flat colour and its furniture in another to know which pixel is which. The floor's
 * middle brightness and the darkest tenth of the furniture's (as the screen shows them, not linear), 0 to 1.
 */
export function lightOf(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, slab: readonly THREE.Object3D[], things: readonly THREE.Object3D[]): { floor: number; things: number } {
  const H = Math.max(8, Math.round(W / Math.max(0.2, camera.aspect)));
  const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true });
  const [a, b] = [new Uint8Array(W * H * 4), new Uint8Array(W * H * 4)];
  const was = renderer.getRenderTarget();
  const flats = [new THREE.Color(1, 0, 1), new THREE.Color(0, 1, 1)].map((c) => new THREE.MeshBasicMaterial({ color: c, fog: false, side: THREE.DoubleSide, toneMapped: false }));
  const kept: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  try {
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(rt, 0, 0, W, H, a);
    [slab, things].forEach((list, i) =>
      list.forEach((o) =>
        o.traverse((m) => {
          const mesh = m as THREE.Mesh;
          if (!mesh.isMesh) return;
          kept.push([mesh, mesh.material]);
          mesh.material = flats[i];
        }),
      ),
    );
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(rt, 0, 0, W, H, b);
  } finally {
    for (const [m, mat] of kept) m.material = mat;
    renderer.setRenderTarget(was);
    rt.dispose();
    flats.forEach((f) => f.dispose());
  }
  return lightIn(a, b);
}
/** The middle screen brightness of the floor's pixels (magenta in `b`) and of the furniture's (cyan in `b`) in `a`. */
export function lightIn(a: Uint8Array, b: Uint8Array): { floor: number; things: number } {
  const floor: number[] = [];
  const things: number[] = [];
  const srgb = (v: number) => Math.pow(v / 255, 1 / 2.2);
  for (let o = 0; o < a.length; o += 4) {
    const [r, g, bl] = [b[o], b[o + 1], b[o + 2]];
    const lum = 0.2126 * srgb(a[o]) + 0.7152 * srgb(a[o + 1]) + 0.0722 * srgb(a[o + 2]);
    if (r > 70 && bl > 70 && g < Math.min(r, bl) * 0.2) floor.push(lum);
    else if (g > 70 && bl > 70 && r < Math.min(g, bl) * 0.2) things.push(lum);
  }
  // The floor's middle against the darkest tenth of the furniture: the darkest pieces are the ones one can't make out.
  const at = (v: number[], q: number) => (v.length ? v.sort((p, r) => p - r)[Math.floor((v.length - 1) * q)] : 0);
  return { floor: at(floor, 0.5), things: at(things, 0.1) };
}

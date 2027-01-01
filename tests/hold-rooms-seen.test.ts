/**
 * Lane rooms, the visitor's tour: what is seen of an open floor is measured in a picture where the floor is drawn in
 * a colour of its own. A floor in full view passes; a wall before half of it, a floor drawn small, and one half off the picture are
 * each caught (planted faults).
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { lightIn, MARK, measure, veilsOf } from "../src/hold/rooms/seen";

const W = 100;
const H = 60;
/** The marked picture: magenta where the floor shows (`floor(x, y)`) and nothing stands before it (`wall(x, y)` false). */
const pictures = (floor: (x: number, y: number) => boolean, wall: (x: number, y: number) => boolean = () => false) => {
  const a = new Uint8Array(W * H * 4).fill(90);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      if (wall(x, y)) a.fill(40, o, o + 3);
      else if (floor(x, y)) a.set(MARK, o);
    }
  return a;
};
const box = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const inBox = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number) => x >= x0 && x < x1 && y >= y0 && y < y1;

describe("what is seen of an open floor", () => {
  it("a floor in full view across most of the picture: all of it seen, wide, nothing cut", () => {
    const a = pictures(inBox(10, 10, 90, 50));
    const s = measure(a, W, H, box(10, 10, 90, 50));
    expect(s.share).toBeGreaterThan(0.95);
    expect(s.wide).toBeGreaterThan(0.75);
    expect(s.cut).toBeLessThan(0.01);
  });
  it("planted fault: a wall before half of it is seen as less than six tenths in view", () => {
    const a = pictures(inBox(10, 10, 90, 50), inBox(0, 0, 55, 60));
    const s = measure(a, W, H, box(10, 10, 90, 50));
    expect(s.share).toBeLessThan(0.6);
  });
  it("planted fault: a floor drawn small is narrower than half the picture", () => {
    const a = pictures(inBox(40, 20, 60, 40));
    expect(measure(a, W, H, box(40, 20, 60, 40)).wide).toBeLessThan(0.5);
  });
  it("planted fault: a floor half off the picture is cut", () => {
    const a = pictures(inBox(50, 10, 100, 50));
    expect(measure(a, W, H, box(50, 10, 150, 50)).cut).toBeGreaterThan(0.4);
  });
  it("the floor's colour dimmed by the night still counts; a purple banner or a red roof does not", () => {
    const a = pictures(inBox(10, 10, 90, 50));
    for (let o = 0; o < a.length; o += 4) if (a[o] === 255) a.set([190, 3, 195], o);
    expect(measure(a, W, H, box(10, 10, 90, 50)).share).toBeGreaterThan(0.95);
    const b = pictures(() => false);
    for (let o = 0; o < b.length; o += 4) b.set(o % 8 ? [74, 58, 144] : [168, 40, 40], o);
    expect(measure(b, W, H, box(10, 10, 90, 50)).share).toBe(0);
  });
  it("a floor behind the eye counts as not seen", () => {
    const a = pictures(inBox(10, 10, 90, 50));
    expect(measure(a, W, H, box(10, 10, 90, 50).map((p, i) => ({ ...p, behind: i === 0 }))).share).toBe(0);
  });
});

describe("the light of a room's furniture", () => {
  const two = (floor: number, things: number) => {
    const [a, b] = [new Uint8Array(100 * 4), new Uint8Array(100 * 4)];
    for (let i = 0; i < 100; i++) {
      const o = i * 4;
      const v = i < 50 ? floor : things;
      a.set([v, v, v, 255], o);
      b.set(i < 50 ? [255, 0, 255, 255] : [0, 255, 255, 255], o);
    }
    return lightIn(a, b);
  };
  it("reads the floor's and the furniture's brightness apart, as the screen shows them", () => {
    const l = two(120, 90);
    expect(l.things / l.floor).toBeGreaterThan(0.2);
  });
  it("planted fault: black furniture on a lit floor is under a fifth of it", () => {
    const l = two(160, 1);
    expect(l.things).toBeLessThan(l.floor / 5);
  });
});

describe("what is seen through stays out of the marked picture (audit A42)", () => {
  const scene = new THREE.Scene();
  const box = new THREE.BoxGeometry();
  const snow = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
  const steam = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false }));
  const wall = new THREE.Mesh(box, new THREE.MeshStandardMaterial());
  const halfWall = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.9 }));
  const floor = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  const city = new THREE.Group().add(wall, steam);
  scene.add(snow, city, halfWall, floor);
  const veils = veilsOf(scene, [floor]);
  it("snow and steam are put away", () => {
    expect(veils).toContain(snow);
    expect(veils).toContain(steam);
  });
  it("planted fault: a wall, even one drawn a little see-through but writing its depth, still stands before the floor", () => {
    expect(veils).not.toContain(wall);
    expect(veils).not.toContain(halfWall);
    expect(veils).not.toContain(city);
  });
  it("the floor itself is never put away", () => expect(veils).not.toContain(floor));
});

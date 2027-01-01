import { MeshBasicMaterial } from "three";
import { expect, it } from "vitest";
import { HOMES } from "../src/zion/homes";
import { rooms } from "../src/zion/rooms/index";
import { shapeOf } from "../src/zion/rooms/shape";

it("limits the wider cut to open rookeries, restoring the city for windows and other homes", () => {
  const mat = new MeshBasicMaterial();
  const drawn = rooms({ homes: HOMES, stuff: { rock: mat, bone: mat, plain: mat, glow: mat, egg: mat } } as unknown as Parameters<
    typeof rooms
  >[0]);
  const home = drawn.homes.find((h) => h.id === "home:nod-106 stair 2/145")!;
  const width = () => drawn.cut.uCutWidth.value;
  expect(width()).toBe(1);
  drawn.open(home.id);
  drawn.tick(0, 8, null);
  drawn.tick(0.1, 8, null);
  expect(width()).toBeGreaterThan(1);
  const radius = drawn.cut.uCutR.value;
  const ledge = drawn.cut.uCutLo.value.y;
  const shape = shapeOf(home);
  expect(ledge).toBeLessThan(shape.frame.at[1] + Math.min(...shape.floors.map((floor) => floor.y)));
  drawn.window(true, shapeOf(home).windows[0]);
  drawn.tick(0.2, 8, null);
  expect(width()).toBe(1);
  drawn.window(false);
  drawn.open(home.id, 0);
  drawn.tick(0.3, 8, null);
  expect(width()).toBeGreaterThan(1);
  expect(drawn.cut.uCutR.value).toBe(radius);
  expect(drawn.cut.uCutLo.value.y).toBe(ledge);
  drawn.open("home:bridge-294/cabin");
  drawn.tick(0.4, 8, null);
  expect(drawn.opened()?.spec.id).toBe("home:bridge-294/cabin");
  expect(width()).toBe(1);
  drawn.open(null);
  drawn.tick(0.5, 8, null);
  mat.dispose();
});

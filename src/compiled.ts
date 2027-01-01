/**
 * Compiles the programs of what is in a scene beside the page, for the target that is set now, and always ends.
 *
 * three asks the card again and again whether it is done. While the page draws nothing, though, the browser may never
 * pass the answer on: Labyrinth stood still for good that way in about one start of three (30 December 2026), with every
 * program long finished, and `flush` didn't help. A question that the card has to answer before the page goes on does: it
 * holds the page for about a tenth of a second, and is asked only where the answer hasn't come by itself by then. A card
 * that still says nothing is waited for no longer than `most` thousandths of a second: the next picture compiles what is left.
 */
import type * as THREE from "three";

const EVERY = 100;
export const compiled = (
  renderer: { compileAsync: THREE.WebGLRenderer["compileAsync"]; getContext(): Pick<WebGL2RenderingContext, "getError"> },
  scene: THREE.Object3D,
  camera: THREE.Camera,
  most = 8000,
): Promise<void> =>
  new Promise((done) => {
    const over = () => {
      clearInterval(ask);
      clearTimeout(end);
      done();
    };
    const ask = setInterval(() => void renderer.getContext().getError(), EVERY);
    const end = setTimeout(over, most);
    // It begins at once, for the target that is set now, and may fail at once, too.
    try {
      renderer.compileAsync(scene, camera).then(over, over);
    } catch {
      over();
    }
  });

/**
 * The poses of the indoor acts the outdoor list (life/acts.ts) hasn't got: cooking, carving, tending, reading, writing,
 * weighing, ringing, healing, fishing in a cistern, fighting on the arena's skin. People are drawn with life's `Folk`,
 * so a person looks the same indoors and out; sleepers lie under their quilt (index.ts).
 */
import { blend, pose as plainPose, type Pose } from "../../figure/person";
import { sin } from "../base";
import type { Act } from "./layout";

const P = (o: Partial<Pose>, base: Pose = plainPose("stand", 0)): Pose => ({ ...base, ...o });
/** A pose for every indoor act. */
export function poseOf(a: Act, t: number, seed = 0): Pose {
  const k = sin(t * 1.9 + seed);
  switch (a) {
    case "sit":
    case "drink":
      return a === "drink" ? P({ hands: [[0.32, -0.15, 0.62], [0.3 + Math.max(0, k) * 0.05, 0.15, 0.78 + Math.max(0, k) * 0.32]] }, plainPose("sofa", t)) : plainPose("sofa", t);
    case "lie":
      // On the back, along +forward, the head at forward 1.55: turned onto the bed by `lying`.
      return { hip: [0.9, 0, 0.16], chest: [1.3, 0, 0.18], head: [1.62, 0, 0.2], hands: [[1.0, -0.22, 0.2], [1.12, 0.22, 0.24]], feet: [[0.05, -0.1, 0.08], [0.06, 0.1, 0.08]], tip: [1.4, 1.4] };
    case "cook":
      return P({ chest: [0.08, 0, 1.36], head: [0.14, 0, 1.6], hands: [[0.36 + k * 0.06, -0.1, 0.95 + Math.abs(k) * 0.05], [0.3, 0.18, 0.92]] });
    case "carve":
      return P({ chest: [0.12, 0, 1.3], head: [0.24, 0, 1.52], hands: [[0.42, -0.08, 0.86], [0.4, 0.14, 0.95 + Math.max(0, k) * 0.28]] });
    case "sew":
      return P({ hip: [0, 0, 0.36], chest: [0.12, 0, 0.82], head: [0.24, 0, 1.06], hands: [[0.42, -0.1, 0.42], [0.44 + k * 0.05, 0.1, 0.46 + Math.max(0, k) * 0.18]], feet: [[-0.3, -0.14, 0], [0.32, 0.14, 0]], tip: [0.9, 0] });
    case "tend":
      return P({ hip: [-0.06, 0, 0.82], chest: [0.2, 0, 1.22], head: [0.34, 0, 1.42], hands: [[0.48, -0.12, 0.78 + k * 0.04], [0.46, 0.14, 0.8 - k * 0.04]] });
    case "read":
    case "write":
      return P({ chest: [0.06, 0, 1.36], head: [0.12, 0, 1.58], hands: [[0.3, -0.12, 1.02], [0.32, 0.12, 1.02 + (a === "write" ? Math.max(0, k) * 0.04 : 0)]] });
    case "sell":
    case "talk":
      return blend(plainPose("talk", t), P({ hands: [[0.35, -0.18, 1.02 + Math.max(0, k) * 0.12], [0.3, 0.2, 1.0]] }), a === "sell" ? 0.6 : 0);
    case "roll": {
      const c = (t * 0.5) % 1;
      return P({ hip: [-0.06, 0, 0.84], chest: [0.32, 0, 1.15], head: [0.46, 0, 1.36], hands: [[0.62, -0.16, 0.6], [0.62, 0.16, 0.6]], feet: [[0.2 * sin(c * 6.28), -0.12, 0], [-0.2 * sin(c * 6.28), 0.12, 0]] });
    }
    case "weigh":
      return P({ chest: [0.02, 0, 1.38], head: [0.04, 0, 1.68], hands: [[0.32, -0.04, 1.5], [0.12, 0.25, 0.92]] });
    case "sweep":
      return P({ chest: [0.18, 0, 1.28], head: [0.26, 0, 1.5], hands: [[0.3 + k * 0.15, -0.1, 0.75], [0.28 + k * 0.15, 0.08, 1.05]] });
    case "tune":
      return P({ chest: [0.1, 0, 1.34], head: [0.12, 0, 1.6], hands: [[0.38, -0.15, 0.82 + Math.max(0, k) * 0.2], [0.38, 0.15, 0.82 + Math.max(0, -k) * 0.2]] });
    case "fish":
      return P({ hip: [-0.12, 0, 0.5], chest: [0.12, 0, 0.92], head: [0.3, 0, 1.12], hands: [[0.4, -0.12, 0.5 + k * 0.05], [0.42, 0.12, 0.52]], feet: [[0.12, -0.16, 0], [0.08, 0.16, 0]] });
    case "ring":
      return P({ chest: [0.04, 0, 1.4], head: [0.04, 0, 1.66], hands: [[0.2, -0.08, 1.4 + Math.max(0, k) * 0.3], [0.1, 0.25, 0.92]] });
    case "cheer": {
      const c = Math.abs(sin(t * 4 + seed)) * 0.12;
      return P({ head: [0.05, 0, 1.68 + c * 0.2], hands: [[0.12, -0.32, 1.85 + c], [0.12, 0.32, 1.85 + c]] });
    }
    case "fight":
      return P({ hip: [0, 0, 0.84], chest: [0.12, 0, 1.28], head: [0.18, 0, 1.52], hands: [[0.45 + k * 0.1, -0.2, 1.2], [0.3, 0.25, 1.1 - k * 0.1]], feet: [[0.3, -0.2, 0], [-0.3, 0.18, 0]] });
    case "heal":
      return P({ hip: [-0.06, 0, 0.7], chest: [0.24, 0, 1.08], head: [0.36, 0, 1.28], hands: [[0.52, -0.1, 0.62], [0.5, 0.14, 0.66 + k * 0.03]] });
    case "play":
      return plainPose("play", t);
    default:
      return plainPose("stand", t + seed);
  }
}


/**
 * What the Zionni do with their hands and bodies, `t` seconds into it: the acts of section 14 ("tuning a skin, carrying
 * an egg in both hands, greasing a pulley, arguing by drum, beating a tent clean, bribing a dragon, rolling ballast,
 * sewing, selling fried things, falling on purpose") and a few more. A pose is in metres, forward, right, up.
 */
import { blend, pose as plainPose, walk, type Pose } from "../../figure/person";
import { sin } from "../base";

export type Act =
  | "stand" | "talk" | "wave" | "point" | "give" | "wait"
  | "strike" // a Tuner strikes the hide with a mallet and listens
  | "listen" // head bent, an ear to something
  | "drum" // both hands beat a skin in turn
  | "beat" // a paddle swung overhead at a tent
  | "roll" // bent forward, pushing a barrel of ballast
  | "sew" // kneeling, stitching a hide
  | "grease" // reaching up to a pulley
  | "offer" // holding a gift out to a creature, a little afraid
  | "sell" // behind a stall, turning things, calling out
  | "cheer" // arms up
  | "sit" // on a tier or a ledge
  | "haul" // both hands on a rope, leaning back
  | "crouch" // low, looking down over an edge
  | "fall" // stepping off, arms wide: the drop-and-catch
  | "juggle"; // hands up and down in turn, eyes on what is in the air

type L = [number, number, number];
const STAND: Pose = plainPose("stand", 0);
const s1 = sin;
const P = (o: Partial<Pose>, base: Pose = STAND): Pose => ({ ...base, ...o });

export function act(a: Act, t: number): Pose {
  switch (a) {
    case "stand":
    case "talk":
    case "wave":
    case "point":
    case "give":
    case "wait":
      return plainPose(a, t);
    case "strike": {
      // Up, a quick blow, then still with the head turned to listen.
      const c = (t * 0.6) % 1;
      const up = c < 0.25 ? c / 0.25 : c < 0.32 ? 1 - (c - 0.25) / 0.07 : 0;
      return P({
        chest: [0.06, 0, 1.36],
        head: [0.08, c > 0.32 ? 0.06 : 0, 1.62],
        hands: [[0.12, -0.24, 0.9], [0.3 + up * 0.05, 0.22, 0.95 + up * 0.75]],
      });
    }
    case "listen":
      return P({ hip: [-0.04, 0, 0.9], chest: [0.12, 0, 1.3], head: [0.24, 0.06, 1.48], hands: [[0.3, -0.12, 1.15], [0.2, 0.2, 0.95]] });
    case "drum": {
      const l = Math.max(0, s1(t * 7)) * 0.22;
      const r = Math.max(0, s1(t * 7 + Math.PI)) * 0.22;
      return P({ chest: [0.1, 0, 1.34], head: [0.12, 0, 1.6], hands: [[0.38, -0.15, 0.82 + l], [0.38, 0.15, 0.82 + r]] });
    }
    case "beat": {
      const sw = s1(t * 3.2);
      return P({ chest: [0.04 + sw * 0.04, 0, 1.37], head: [0.08, 0, 1.64], hands: [[0.32 + sw * 0.1, -0.05, 1.5 + sw * 0.25], [0.34 + sw * 0.1, 0.05, 1.55 + sw * 0.25]] });
    }
    case "roll": {
      const w = walk(t * 0.55, { stride: 0.8 });
      return P({ ...w, hip: [w.hip[0] - 0.05, 0, w.hip[2] - 0.06], chest: [0.32, 0, 1.15], head: [0.46, 0, 1.36], hands: [[0.62, -0.16, 0.62], [0.62, 0.16, 0.62]] }, w);
    }
    case "sew": {
      const n = s1(t * 2.4);
      return P({
        hip: [0, 0, 0.36],
        chest: [0.12, 0, 0.82],
        head: [0.24, 0, 1.06],
        hands: [[0.42, -0.1, 0.42], [0.44 + n * 0.05, 0.1, 0.46 + Math.max(0, n) * 0.18]],
        feet: [[-0.3, -0.14, 0], [0.32, 0.14, 0]],
        tip: [0.9, 0],
      });
    }
    case "grease": {
      const r = s1(t * 1.7) * 0.05;
      return P({ chest: [0.04, 0, 1.4], head: [0.04, 0, 1.68], hands: [[0.22, -0.1, 1.9 + r], [0.24, 0.12, 1.95 - r]] });
    }
    case "offer": {
      const shy = Math.max(0, s1(t * 0.7)) * 0.12;
      return P({ hip: [-0.04, 0, 0.92], chest: [0.02 - shy * 0.3, 0, 1.35], head: [0.04 - shy * 0.3, 0, 1.62], hands: [[0.05, -0.25, 0.81], [0.5 + shy, 0.06, 1.18]] });
    }
    case "sell": {
      const k = s1(t * 1.3);
      return P({ chest: [0.06, 0, 1.37], head: [0.08, k * 0.04, 1.65], hands: [[0.4, -0.16, 1.0 + Math.max(0, k) * 0.05], [0.42, 0.18, 1.02 + Math.max(0, -k) * 0.08]] });
    }
    case "cheer": {
      const k = Math.abs(s1(t * 4)) * 0.12;
      return P({ head: [0.05, 0, 1.68 + k * 0.2], hands: [[0.12, -0.32, 1.85 + k], [0.12, 0.32, 1.85 + k]] });
    }
    case "sit":
      return plainPose("sofa", t);
    case "haul": {
      const k = s1(t * 1.6) * 0.06;
      return P({ hip: [-0.12, 0, 0.88], chest: [-0.16 + k, 0, 1.3], head: [-0.12 + k, 0, 1.58], hands: [[0.32 + k, -0.05, 1.05], [0.52 + k, 0.03, 1.15]], feet: [[0.22, -0.12, 0], [-0.12, 0.12, 0]] });
    }
    case "crouch":
      return P({ hip: [-0.12, 0, 0.5], chest: [0.12, 0, 0.92], head: [0.3, 0, 1.12], hands: [[0.36, -0.2, 0.42], [0.36, 0.2, 0.42]], feet: [[0.12, -0.16, 0], [0.08, 0.16, 0]] });
    case "juggle": {
      const l = Math.max(0, s1(t * 6)) * 0.2;
      const r = Math.max(0, s1(t * 6 + Math.PI)) * 0.2;
      return P({ head: [0.02, 0, 1.66], hands: [[0.32, -0.18, 1.12 + l], [0.32, 0.18, 1.12 + r]] });
    }
    case "fall": {
      const k = s1(t * 5) * 0.06;
      return P({ hip: [0, 0, 0.94], chest: [0, 0, 1.38], head: [0.02, 0, 1.68], hands: [[0.04, -0.62, 1.3 + k], [0.04, 0.62, 1.3 - k]], feet: [[0.1, -0.16, 0.12], [-0.12, 0.14, 0.02]] });
    }
  }
}
/** Walking, with or without a load in front, uphill or down: the gait. `slope` is rise per metre. */
export const going = (cycle: number, stride: number, hold: "both" | "one" | null, slope = 0) => walk(cycle, { stride, hold, slope });
/** One act gives way to the next over half a second. */
export const into = (a: Pose, b: Pose, t: number) => blend(a, b, Math.max(0, Math.min(1, t)));
export type { L, Pose };

/** The hour: where the sun stands, how high the fog has climbed, and every colour that hangs on it. */
import * as THREE from "three";
import { clamp, cos, mix, sin, TAU } from "./base";
import { MIDNIGHT, NOON } from "./stone";

export const tideAt = (hour: number, more = 0) =>
  (MIDNIGHT + NOON) / 2 + ((MIDNIGHT - NOON) / 2) * cos((hour / 24) * TAU) + more;

interface Hour {
  h: number;
  top: string;
  mid: string;
  low: string;
  sun: string;
  power: number;
  /** what the sky throws into the shade, and how much red rock throws at red rock */
  fill: number;
  bounce: number;
  fogLit: string;
  fogDim: string;
  /** what lies between the eye and what is far off */
  haze: string;
  night: number;
}
const HOURS: Hour[] = [
  { h: 0, top: "#070a1f", mid: "#141a42", low: "#2a2350", sun: "#90a4ff", power: 0.9, fill: 0.34, bounce: 0.03, fogLit: "#46508c", fogDim: "#1b1c44", haze: "#231f4c", night: 1 },
  { h: 4.6, top: "#0b1130", mid: "#232a5e", low: "#5a3f72", sun: "#a7b2ff", power: 0.8, fill: 0.36, bounce: 0.03, fogLit: "#565a98", fogDim: "#26264f", haze: "#38305f", night: 1 },
  { h: 6.2, top: "#2c4a88", mid: "#b9849c", low: "#ffb48a", sun: "#ff9d5c", power: 3.0, fill: 0.55, bounce: 0.35, fogLit: "#ffd2ae", fogDim: "#a184a8", haze: "#c492a4", night: 0.45 },
  { h: 8.6, top: "#1d62ae", mid: "#6fb0d6", low: "#f0cfa6", sun: "#ffd085", power: 5.0, fill: 0.7, bounce: 0.8, fogLit: "#fff0d6", fogDim: "#8f7fae", haze: "#b399c4", night: 0 },
  { h: 12.5, top: "#1a5dab", mid: "#64aed8", low: "#efd3ab", sun: "#ffdd98", power: 5.6, fill: 0.72, bounce: 0.95, fogLit: "#fff6e2", fogDim: "#9486b2", haze: "#b09bc8", night: 0 },
  { h: 16.2, top: "#23579f", mid: "#7fa9cc", low: "#f7c890", sun: "#ffc470", power: 5.2, fill: 0.68, bounce: 0.9, fogLit: "#ffe7bd", fogDim: "#8f76a6", haze: "#b993ba", night: 0 },
  { h: 18.3, top: "#2b3c80", mid: "#b56a83", low: "#ff9a5e", sun: "#ff8340", power: 3.6, fill: 0.55, bounce: 0.5, fogLit: "#ffb583", fogDim: "#85608f", haze: "#b2718a", night: 0.4 },
  { h: 19.5, top: "#141b50", mid: "#573a76", low: "#c2587a", sun: "#ff7a56", power: 1.2, fill: 0.44, bounce: 0.14, fogLit: "#a5688f", fogDim: "#443567", haze: "#6a4377", night: 0.86 },
  { h: 21, top: "#090c28", mid: "#1c1e4e", low: "#432c5e", sun: "#90a4ff", power: 0.85, fill: 0.36, bounce: 0.03, fogLit: "#4d5492", fogDim: "#201f49", haze: "#2c2553", night: 1 },
  { h: 24, top: "#070a1f", mid: "#141a42", low: "#2a2350", sun: "#90a4ff", power: 0.9, fill: 0.34, bounce: 0.03, fogLit: "#46508c", fogDim: "#1b1c44", haze: "#231f4c", night: 1 },
];
export interface Light {
  sunAt: THREE.Vector3;
  top: THREE.Color;
  mid: THREE.Color;
  low: THREE.Color;
  sun: THREE.Color;
  fogLit: THREE.Color;
  fogDim: THREE.Color;
  haze: THREE.Color;
  power: number;
  fill: number;
  bounce: number;
  night: number;
}
export function lightAt(hour: number): Light {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < HOURS.length - 2 && HOURS[i + 1].h <= h) i++;
  const [a, b] = [HOURS[i], HOURS[i + 1]];
  const t = clamp((h - a.h) / (b.h - a.h));
  const s = t * t * (3 - 2 * t);
  const c = (k: "top" | "mid" | "low" | "sun" | "fogLit" | "fogDim" | "haze") => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), s);
  const n = (k: "power" | "fill" | "bounce" | "night") => mix(a[k], b[k], s);
  // It comes up on the right, stands behind the viewer's left shoulder at noon and goes down on the left. The moon takes the same way.
  const day = h > 5.2 && h < 19.6;
  const f = day ? (h - 5.2) / 14.4 : ((h + 24 - 19.6) % 24) / 9.6;
  const q = Math.PI * (0.05 + 0.9 * f);
  const sunAt = new THREE.Vector3(1.05 * cos(q), 0.14 + 0.78 * sin(q), 0.66 - 0.16 * sin(q)).normalize();
  return {
    ...{ sunAt, top: c("top"), mid: c("mid"), low: c("low"), sun: c("sun") },
    ...{ fogLit: c("fogLit"), fogDim: c("fogDim"), haze: c("haze") },
    ...{ power: n("power"), fill: n("fill"), bounce: n("bounce"), night: n("night") },
  };
}

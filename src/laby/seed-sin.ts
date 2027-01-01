/**
 * The layout seed needs identical results across engines. One last-bit difference
 * in Math.sin can move a later fork and make stored runner ids point to another
 * road. Keep this calculation local to the seed, never to the render loop's angles.
 *
 * Polynomial coefficients and argument reduction adapted from fdlibm.
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 * Developed at SunPro, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this software is freely
 * granted, provided that this notice is preserved.
 */
const halfPiHigh = 1.5707963267341256;
const halfPiMiddle = 6.077100506303966e-11;
const bits = new DataView(new ArrayBuffer(8));

/** Sine for the city's seed angles. Split large multiples before subtracting
 * so both products with the leading part of pi/2 are exact. */
export function seedSin(angle: number): number {
  const x = Math.abs(angle);
  const n = Math.floor(x * 0.6366197723675814 + 0.5);
  const high = n >= 524288 ? Math.round(n / 65536) * 65536 : 0;
  let r = x - high * halfPiHigh - (n - high) * halfPiHigh;
  let tail = n * 6.077100506506192e-11;
  if (n && Math.abs(r) < x / 65536) {
    const previous = r;
    const middle = n * halfPiMiddle;
    r = previous - middle;
    tail = n * 2.0222662487959506e-21 - (previous - r - middle);
  }
  const a = r - tail;
  const b = r - a - tail;
  const z = a * a;
  let value: number;
  if (n % 2 === 0) {
    const v = z * a;
    const s1 = -1.66666666666666324348e-1;
    // Keep the grouping of the polynomial and the low-part correction.
    const poly =
      8.33333333332248946124e-3 +
      z *
        (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)));
    value = n === 0 ? a + v * (s1 + z * poly) : a - (z * (0.5 * b - v * poly) - b - v * s1);
  } else {
    const poly =
      z *
      (4.16666666666666019037e-2 +
        z *
          (-1.38888888888741095749e-3 +
            z *
              (2.48015872894767294178e-5 +
                z * (-2.75573143513906633035e-7 + z * (2.0875723212981748279e-9 - z * 1.13596475577881948265e-11)))));
    // Split the subtraction from one, dropping the low word explicitly in big-endian order.
    let split = 0;
    if (Math.abs(a) > 0.78125) split = 0.28125;
    else if (Math.abs(a) >= 0.3) {
      bits.setFloat64(0, Math.abs(a) / 4);
      bits.setUint32(4, 0);
      split = bits.getFloat64(0);
    }
    value = 1 - split - (0.5 * z - split - (z * poly - a * b));
  }
  return angle < 0 !== n % 4 >= 2 ? -value : value;
}

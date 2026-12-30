import { smooth, ridge } from "./surface";

// Keep the painted cloth at its native resolution in the three unused
// corners of the 896 x 1200 texture. The shoulder pieces fit sideways.
export const shoulderUV = (side: number, u: number, v: number) =>
  side < 0 ? ([v - 180, u + 625] as const) : ([v + 510, u + 374] as const);
export const knotUV = (u: number, v: number) => [u + 315, v - 300] as const;

const texel = (x: number, y: number) => 896 * Math.round(y) + Math.round(x);

// The artwork only shows Gary dressed. Continue the surrounding muscle
// and its brush grain under the fabric, so moving the towel can expose
// skin without dragging a second copy of the fringe or its baked shadow.
export function separateTowel(paint: Uint8ClampedArray) {
  const pixels = new Uint32Array(paint.buffer, paint.byteOffset, paint.byteLength / 4);
  for (let y = 186; y <= 368; y++) {
    for (let x = 196; x <= 470; x++)
      pixels[texel(...shoulderUV(-1, x, y))] = pixels[texel(x, y)]!;
    for (let x = 454; x <= 678; x++)
      pixels[texel(...shoulderUV(1, x, y))] = pixels[texel(x, y)]!;
  }
  for (let y = 310; y <= 518; y++)
    pixels.copyWithin(texel(...knotUV(385, y)), texel(385, y), texel(568, y));

  // Read from a small, immutable section of the painting while writing
  // the shoulder and sternum materials in place.
  const source = paint.slice(4 * 896 * 250, 4 * 896 * 570);
  const skin = (x: number, y: number) => 4 * texel(x, y - 250);
  function cover(
    x: number,
    y: number,
    sample: number,
    shade: number,
    weight: number,
    second = sample,
    blend = 0,
  ) {
    const dst = 4 * texel(x, y);
    for (let k = 0; k < 3; k++) {
      const original = paint[dst + k]!;
      const color = source[sample + k]! * (1 - blend) + source[second + k]! * blend;
      paint[dst + k] = original + (color * shade - original) * weight;
    }
  }
  // Tops of the deltoids and the two clavicles, clear of the chin.
  for (let x = 197; x <= 687; x++) {
    const d = Math.abs(x - 457);
    const top = x < 389 || x > 520 ? 193 : 314 - Math.max(0, d - 24) * 1.39;
    const bottom = Math.max(303, 392 - 0.45 * d + 11 * ridge(d - 126, 43));
    for (let y = Math.floor(top); y < bottom; y++) {
      const u =
        x < 457 ? Math.max(239, Math.min(388, x)) : Math.min(670, Math.max(554, x));
      const v = Math.max(325, 390 - 0.38 * Math.abs(u - 457)) + (bottom - y) * 0.37;
      const grain = skin(
        347 + Math.sin(0.057 * x) * 18 + 8 * Math.cos(0.07 * y),
        383 + 17 * Math.cos(0.065 * y),
      );
      cover(
        x,
        y,
        skin(u + 0.12 * (bottom - y), v),
        0.85 - 0.27 * ridge(d, 93),
        smooth((bottom - y) / 22) * smooth((y - top) / 4),
        grain,
        0.14,
      );
    }
  }
  for (let y = 308; y <= 545; y++) {
    const left = 413 - 27 * smooth((y - 342) / 119);
    const right = 520 + 46 * smooth((y - 336) / 102);
    for (let x = left | 0; x <= right; x++) {
      const across = x - 470;
      const width = Math.abs(across);
      const bottom = 540 - 40 * smooth((x - 458) / 54);
      const mask =
        smooth((y - 308) / 35) *
        smooth((bottom - y) / 21) *
        smooth((x - left) / 16) *
        smooth((right - x) / 17);
      // Turn the folds below each pec up into the central furrow.
      const t = smooth(1 - width / 92);
      const v = y < 379 ? 379 + (379 - y) * 0.52 : y + 20 * t * ridge(y - 435, 60);
      const shade = 1 - (0.29 * t + 0.33 * ridge(width, 16)) * ridge(y - 386, 85);
      cover(
        x,
        y,
        skin(387 - (x - left) * 0.29, v),
        shade,
        mask,
        skin(565 + (right - x) * 0.25, v),
        smooth((across + 54) / 104),
      );
      // A narrow strip of the sternum is visible between the painted
      // ends. Preserve its vertical contours where the two sides meet.
      const seam = mask * ridge(across + 4, 61) * smooth((y - 350) / 29);
      if (seam > 0) cover(x, y, skin(477 + across * 0.15, y), 1, 0.91 * seam);
    }
  }
}

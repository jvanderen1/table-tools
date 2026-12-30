export type V = [number, number, number];
export const rad = Math.PI / 180;
export const section = (sides: number) =>
  Array.from(
    { length: sides },
    (_, i) =>
      [Math.sin((i * 2 * Math.PI) / sides), Math.cos((i * 2 * Math.PI) / sides)] as const,
  );
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (v: number) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};
export const ridge = (offset: number, radius: number) =>
  smooth(1 - Math.abs(offset) / radius);
export const add = ([x, y, z]: V, [a, b, c]: V): V => [x + a, y + b, z + c];
export function rotate(yaw: number, pitch: number, roll: number) {
  const a = Math.cos(yaw * rad),
    b = Math.sin(yaw * rad);
  const c = Math.cos(pitch * rad),
    d = Math.sin(pitch * rad);
  const e = Math.cos(roll * rad),
    f = Math.sin(roll * rad);
  return (x: number, y: number, z: number): V => {
    const across = a * x - b * z,
      depth = b * x + a * z,
      down = c * y + d * depth;
    return [e * across - f * down, f * across + e * down, c * depth - d * y];
  };
}

export const stride = 6;
export class Surface {
  // Screen position, camera depth, painted texture coordinates and light.
  vertices = new Float32Array(12288 * stride);
  indices = new Uint16Array(73728);
  count = 0;
  used = 0;
  protected focusX = 0;
  protected focusY = 0;
  protected width = 896;
  protected height = 1200;

  point([x, y, z]: V, u: number, v: number, light: number, depth = 0) {
    const i = this.used++ * stride,
      data = this.vertices;
    const factor = 1750 / (1750 - depth);
    data[i] = ((x - 451) * factor + 451 - this.focusX) / this.width;
    data[i + 1] = ((y - 420) * factor + 420 - this.focusY) / this.height;
    data[i + 2] = z;
    data[i + 3] = u;
    data[i + 4] = v;
    data[i + 5] = light;
  }

  // Connect a row to its predecessor, either in a ring around a limb
  // or with an open seam along each edge of a piece of fabric.
  join(columns: number, closed = false) {
    const start = this.used - columns;
    const end = closed ? this.used : this.used - 1;
    const idx = this.indices;
    for (let a = start; a < end; a++) {
      const b = a + 1 === this.used ? start : a + 1;
      idx[this.count++] = a - columns;
      idx[this.count++] = a;
      idx[this.count++] = b;
      idx[this.count++] = b;
      idx[this.count++] = b - columns;
      idx[this.count++] = a - columns;
    }
  }
  ring<T>(first: boolean, samples: readonly T[], build: (sample: T) => void) {
    for (let i = 0; i < samples.length; i++) build(samples[i]!);
    if (!first) this.join(samples.length, true);
  }
}

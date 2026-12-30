import { stride, type Mesh } from "./mesh";

// Small canvases and devices without WebGPU share the exact same geometry.
// The texture and depth buffer are allocated once, outside the frame loop.
export function rasterize(
  mesh: Mesh,
  texture: Uint8ClampedArray,
  width: number,
  height: number,
  pixels: Uint8ClampedArray,
  depth: Float32Array,
) {
  depth.fill(-Infinity);
  pixels.fill(0);
  const v = mesh.vertices;
  for (let index = 0; index < mesh.count; index += 3) {
    const a = mesh.indices[index]! * stride,
      b = mesh.indices[index + 1]! * stride,
      c = mesh.indices[index + 2]! * stride;
    const x = v[a]! * width - 0.5,
      y = v[a + 1]! * height - 0.5;
    const xb = v[b]! * width - 0.5,
      yb = v[b + 1]! * height - 0.5;
    const xc = v[c]! * width - 0.5,
      yc = v[c + 1]! * height - 0.5;
    const lo = Math.max(0, Math.ceil(Math.min(x, xb, xc))),
      hi = Math.min(width - 1, Math.floor(Math.max(x, xb, xc)));
    const top = Math.max(0, Math.ceil(Math.min(y, yb, yc))),
      bottom = Math.min(height - 1, Math.floor(Math.max(y, yb, yc)));
    if (lo > hi || top > bottom) continue;
    const dx = xb - x,
      dy = yb - y,
      ex = xc - x,
      ey = yc - y;
    const det = dx * ey - dy * ex;
    if (det >= -1e-6) continue;
    const db = ey / det,
      dc = -dy / det;
    for (let j = top; j <= bottom; j++) {
      let beta = (lo - x) * db - ((j - y) * ex) / det,
        gamma = (lo - x) * dc + ((j - y) * dx) / det;
      for (let i = lo; i <= hi; i++, beta += db, gamma += dc) {
        const alpha = 1 - beta - gamma;
        if (alpha < -0.00001 || beta < -0.00001 || gamma < -0.00001) continue;
        const k = j * width + i;
        const z = alpha * v[a + 2]! + beta * v[b + 2]! + gamma * v[c + 2]!;
        if (z <= depth[k]!) continue;
        depth[k] = z;
        const u = alpha * v[a + 3]! + beta * v[b + 3]! + gamma * v[c + 3]!;
        const t = alpha * v[a + 4]! + beta * v[b + 4]! + gamma * v[c + 4]!;
        const light = alpha * v[a + 5]! + beta * v[b + 5]! + gamma * v[c + 5]!;
        const offset = 4 * ((t | 0) * 896 + (u | 0));
        const fx = u - (u | 0),
          fy = t - (t | 0);
        for (let channel = 0; channel < 3; channel++) {
          const n = offset + channel;
          const upper = (1 - fx) * texture[n]! + fx * texture[n + 4]!;
          const lower = (1 - fx) * texture[n + 3584]! + fx * texture[n + 3588]!;
          pixels[4 * k + channel] = (upper + (lower - upper) * fy) * light;
        }
        pixels[4 * k + 3] = 255;
      }
    }
  }
}

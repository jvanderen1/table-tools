import type { Pose } from "../rules/poses";
import { skeleton } from "./mesh";
import { knotPosition } from "./towel";
import { smooth } from "./surface";

// Displacement from the moving knot, and velocity in the room. The short
// end has a higher natural frequency and loses its swing sooner.
const rest = { x: 0, y: 0, vx: 0, vy: 0 };
type Weight = typeof rest;
export type Swing = { long: Weight; short: Weight };

function advance(w: Weight, dx: number, dy: number, dt: number, frequency: number) {
  const step = (x: number, v: number) => v - dt * frequency * (frequency * x + 1.04 * v);
  const vx = step(w.x, w.vx);
  const vy = step(w.y, w.vy);
  return { x: w.x + vx * dt - dx, y: w.y + vy * dt - dy, vx, vy };
}

function sample(a: Weight, b: Weight, t: number, settle: number) {
  const mix = (u: number, v: number) => (u + (v - u) * t) * settle;
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), vx: mix(a.vx, b.vx), vy: mix(a.vy, b.vy) };
}

// Advance a gesture in 90 Hz steps up to the requested frame. A still,
// a dropped frame and a slow phone all sample the same arc. A new punch
// can start immediately without running the whole simulation up front.
export function swingTrack(pose: (t: number) => Pose, ms: number, from?: Swing) {
  const count = Math.ceil((ms * 90) / 1000);
  const dt = ms / (1000 * count);
  let weights = from ?? { long: rest, short: rest };
  const track = [weights];
  let prev = knotPosition(skeleton(pose(0)));
  return (progress: number): Swing => {
    const time = progress * count;
    const i = Math.min(count - 1, Math.floor(time));
    while (track.length <= i + 1) {
      const next = knotPosition(skeleton(pose(track.length / count)));
      const dx = next[0] - prev[0];
      const dy = next[1] - prev[1] - 0.36 * (next[2] - prev[2]);
      weights = {
        long: advance(weights.long, dx, dy, dt, 13),
        short: advance(weights.short, dx, dy, dt, 18),
      };
      track.push(weights);
      prev = next;
    }
    const a = track[i]!,
      b = track[i + 1]!;
    // Blend to the resting drape before the last frame, even when idle is off.
    const settle = smooth((1 - progress) / 0.21);
    return {
      long: sample(a.long, b.long, time - i, settle),
      short: sample(a.short, b.short, time - i, settle),
    };
  };
}

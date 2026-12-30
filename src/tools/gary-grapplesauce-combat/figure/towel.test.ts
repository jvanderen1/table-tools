import { describe, expect, it } from "vitest";
import { poseAt, timing, type Pose } from "../rules/poses";
import { knotUV, separateTowel, shoulderUV } from "./materials";
import { Mesh, skeleton, stride } from "./mesh";
import { swingTrack, type Swing } from "./swing";

const punch = (t: number) => poseAt("ready", "punch", t);
const swing = swingTrack(punch, timing.punch.ms);

// Compare the same painted landmarks on the two meshes. The small mesh
// has fewer folds and its vertex indices are different.
function position(mesh: Mesh, [u, v]: readonly [number, number]) {
  const a = mesh.vertices;
  for (let i = 0; i < mesh.used * stride; i += stride) {
    if (a[i + 3] === u && a[i + 4] === v)
      return [a[i]! * 896, a[i + 1]! * 1200, a[i + 2]!] as const;
  }
  throw new Error(`No vertex painted at ${u},${v}`);
}

function landmarks(mesh: Mesh, p: Pose, flight?: Swing) {
  mesh.update(p, false, false, flight);
  return {
    chest: position(mesh, [453.5, 389]),
    knot: position(mesh, knotUV(468, 343)),
    long: position(mesh, knotUV(427.5, 472)),
    short: position(mesh, knotUV(520.5, 452)),
    pin: position(mesh, [432, 650]),
  };
}

describe("Gary’s towel", () => {
  it.each([true, false])(
    "swings independently of his chest and stays tied at the neck (thumbnail %s)",
    (small) => {
      const mesh = new Mesh(small);
      const frame = (t: number) => landmarks(mesh, punch(t), swing(t));
      const held = landmarks(mesh, punch(0.4));
      const trailing = frame(0.4);
      expect(trailing.chest).toEqual(held.chest);
      expect(trailing.knot).toEqual(held.knot);
      expect(trailing.long[0]).toBeLessThan(held.long[0] - 35);
      expect(trailing.short[0]).toBeLessThan(held.short[0] - 20);
      // During follow-through the short hem has already overtaken its
      // resting arc while the heavier end is still catching up.
      const stop = landmarks(mesh, punch(0.52));
      const returning = frame(0.52);
      expect(returning.long[0]).toBeLessThan(stop.long[0]);
      expect(returning.short[0]).toBeGreaterThan(stop.short[0]);
      const follow = frame(0.62);
      expect(follow.long[0]).toBeGreaterThan(follow.knot[0]);
      expect(frame(1)).toEqual(frame(0));
    },
  );

  it("keeps both palms in front of the knot through the clinch", () => {
    const mesh = new Mesh();
    const grapple = (t: number) => poseAt("ready", "grapple", t);
    const pull = swingTrack(grapple, timing.grapple.ms);
    for (let step = 37; step <= 77; step += 2) {
      const t = step / 100;
      const p = grapple(t);
      const { left, right } = skeleton(p);
      const { knot } = landmarks(mesh, p, pull(t));
      // Fist origins are inside the hands. Leave a palm's half-depth
      // between each origin and the front surface of the knot.
      expect(Math.min(left.fist[2], right.fist[2]) - knot[2]).toBeGreaterThan(40);
    }
  });

  it("moves the shadow across stationary skin when the cloth swings", () => {
    const mesh = new Mesh();
    const p = punch(0.4);
    mesh.update(p);
    const held = mesh.vertices.slice(0, mesh.used * stride);
    mesh.update(p, false, false, swing(0.4));
    let lit = 0,
      shaded = 0,
      movement = 0;
    for (let i = 0; i < held.length; i += stride) {
      const u = held[i + 3]!,
        v = held[i + 4]!;
      if (u < 350 || u > 560 || v < 371 || v > 540) continue;
      const light = mesh.vertices[i + 5]! - held[i + 5]!;
      lit = Math.max(lit, light);
      shaded = Math.min(shaded, light);
      for (let j = i; j < i + 3; j++)
        movement = Math.max(movement, Math.abs(mesh.vertices[j]! - held[j]!));
    }
    expect(movement).toBe(0);
    expect(lit).toBeGreaterThan(0.15);
    expect(shaded).toBeLessThan(-0.15);
  });

  it("keeps the buckle with his hips while the towel lifts off his ribs", () => {
    const mesh = new Mesh();
    const p = punch(0);
    const resting = landmarks(mesh, p);
    const turn = landmarks(mesh, { ...p, turn: 29, breath: 1 });
    expect(turn.pin).toEqual(resting.pin);
    expect(turn.knot[0]).toBeLessThan(resting.knot[0] - 60);
    expect(landmarks(mesh, { ...p, hips: 15 }).pin).not.toEqual(resting.pin);
  });

  it("samples the same arc after a skipped frame, with either hand leading", () => {
    const time = timing.punch.peak;
    let steps = 0;
    const skipped = swingTrack((t) => {
      steps++;
      return punch(t);
    }, timing.punch.ms);
    skipped(0.02);
    expect(steps).toBeLessThan(6);
    const contact = skipped(time);
    for (const t of [0.67, 0.91, 1, 0, 0.08]) swing(t);
    expect(swing(time)).toEqual(contact);
    const other = swingTrack(
      (t) => poseAt("ready", "punch", t, undefined, true),
      timing.punch.ms,
    );
    expect(contact.long.x).toBeLessThan(contact.short.x);
    expect(other(time).long.x).toBeGreaterThan(other(time).short.x);
    expect(other(time).short.x).toBeGreaterThan(0);
  });

  it("carries position and momentum into an interruption and comes to rest at death", () => {
    const mesh = new Mesh();
    const p = punch(0.4),
      moving = swing(0.4);
    const fall = (t: number) => poseAt("dead", "fall", t, p);
    const release = swingTrack(fall, timing.fall.ms, moving);
    expect(release(0)).toEqual(moving);
    expect(landmarks(mesh, fall(0), release(0))).toEqual(landmarks(mesh, p, moving));
    const dead = poseAt("dead", null, 1);
    expect(landmarks(mesh, fall(1), release(1))).toEqual(landmarks(mesh, dead));
  });

  it("preserves the painted cloth while filling the exposed chest and leaving the face and limbs intact", () => {
    const rgba = new Uint8ClampedArray(896 * 1200 * 4);
    const pixels = new Uint32Array(rgba.buffer);
    const at = ([u, v]: readonly [number, number]) => 896 * v + u;
    const cloth = [
      [[340, 277], shoulderUV(-1, 340, 277)],
      [[561, 264], shoulderUV(1, 561, 264)],
      [[466, 343], knotUV(466, 343)],
      [[421, 438], knotUV(421, 438)],
      [[518, 442], knotUV(518, 442)],
    ] as const;
    const keep = [
      [482, 137],
      [77, 162],
      [118, 680],
      [621, 770],
      [260, 1110],
    ] as const;
    for (const [uv] of cloth) pixels[at(uv)] = at(uv);
    for (const uv of keep) pixels[at(uv)] = at(uv);
    separateTowel(rgba);
    for (const [source, dest] of cloth) {
      expect(pixels[at(dest)]).toBe(at(source));
      expect(pixels[at(source)]).toBe(0);
    }
    for (const uv of keep) expect(pixels[at(uv)]).toBe(at(uv));
  });
});

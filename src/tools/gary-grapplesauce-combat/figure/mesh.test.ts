import { describe, expect, it } from "vitest";
import { idlePose, poseAt, timing } from "../rules/poses";
import { CONDITION_DEFS } from "../rules/conditions";
import { DEFAULT_SHEET } from "../rules/sheet";
import { conditionFor } from "../rules/reactions";
import type { Reaction } from "../rules/reactions";
import { Mesh, skeleton, stride } from "./mesh";
import { swingTrack } from "./swing";
import { rasterize } from "./raster";

function distance(a: number[], b: number[]) {
  return Math.hypot(...a.map((x, i) => x - b[i]!));
}
// Sample the front surface by painted landmark, independent of ring count.
function surfaceDepth(mesh: Mesh, x: number, y: number) {
  const v = mesh.vertices;
  let front = -Infinity;
  for (let i = 0; i < mesh.used * stride; i += stride) {
    if (Math.abs(v[i + 3]! - x) < 15 && Math.abs(v[i + 4]! - y) < 15)
      front = Math.max(front, v[i + 2]!);
  }
  expect(Number.isFinite(front)).toBe(true);
  return front;
}
const actions = Object.keys(timing) as Reaction[];
describe("Gary's 3D motion", () => {
  const ready = conditionFor(DEFAULT_SHEET, 51);
  it("keeps Gary's left fist up and inside his elbow until he rolls with a hit", () => {
    for (const seconds of [0, 1.6, 3.2, 5.6]) {
      // Rig sides are screen directions, so Gary's left is on the right.
      const { left, right } = skeleton(idlePose(ready, seconds));
      expect(right.fist[0]).toBeLessThan(right.elbow[0]);
      expect(right.fist[1]).toBeLessThan(left.fist[1]);
      expect(right.fist[2] - right.elbow[2]).toBeGreaterThan(120);
      expect(right.orient(1, 0, 0)[1]).toBeLessThan(-0.5);
    }
    const hit = skeleton(poseAt("ready", "hurt", timing.hurt.peak));
    expect(hit.right.fist[1]).toBeLessThan(hit.right.elbow[1]);
    const recoil = skeleton(poseAt("ready", "hurt", 0.37));
    expect(recoil.right.fist[1]).toBeGreaterThan(hit.right.fist[1]);
  });

  it("raises each side of the chest with its own arm, independent of torso rotation", () => {
    const mesh = new Mesh();
    const square = { ...idlePose(ready, 0), turn: 0, bank: 0, hips: 0 };
    const depth = (x: number) => surfaceDepth(mesh, x, 390);
    mesh.update(square);
    const left = depth(380),
      right = depth(540);
    expect(Math.min(left, right)).toBeGreaterThan(depth(460) + 8);
    mesh.update({ ...square, lift: 97 });
    expect(depth(380)).toBeGreaterThan(left + 5);
    expect(depth(540)).toBeCloseTo(right);
    mesh.update({ ...square, farLift: 97 });
    expect(depth(540)).toBeGreaterThan(right + 5);
    expect(depth(380)).toBeCloseTo(left);
  });

  it.each([true, false])(
    "loads the knees, biceps and abdomen without moving the belt or boots (thumbnail %s)",
    (thumbnail) => {
      const mesh = new Mesh(thumbnail);
      const rest = {
        ...idlePose(ready, 0),
        turn: 0,
        hips: 0,
        bank: 0,
        drop: 0,
        shift: 0,
        left: 0,
        lift: 0,
        curl: 0,
      };
      mesh.update(rest);
      const biceps = () => surfaceDepth(mesh, 222, 443);
      const abdomen = () => surfaceDepth(mesh, 420, 555);
      const knee = () => surfaceDepth(mesh, 342, 862);
      const belt = () => surfaceDepth(mesh, 462, 648);
      const boot = () => surfaceDepth(mesh, 351, 1112);
      const relaxed = {
        arm: biceps(),
        belly: abdomen(),
        knee: knee(),
        belt: belt(),
        boot: boot(),
      };
      mesh.update({ ...rest, curl: 145, tension: 1 });
      expect(biceps()).toBeGreaterThan(relaxed.arm + 10);
      expect(abdomen()).toBeGreaterThan(relaxed.belly + 5);
      expect(belt()).toBe(relaxed.belt);
      mesh.update({ ...rest, breath: 1 });
      expect(abdomen()).toBeGreaterThan(relaxed.belly);
      expect(belt()).toBe(relaxed.belt);
      mesh.update({ ...rest, drop: 50 });
      expect(knee()).toBeGreaterThan(relaxed.knee + 30);
      expect(boot()).toBe(relaxed.boot);
    },
  );

  it("doesn't whip a lowered arm back into guard when Gary takes a hit", () => {
    const tired = poseAt("exhausted", null, 1);
    const wounded = poseAt("bloodied", null, 1);
    for (const t of [0.095, timing.hurt.peak, 0.37, 0.57, 0.81]) {
      const recoil = poseAt("exhausted", "hurt", t, tired);
      expect(recoil.farCurl).toBeLessThanOrEqual(tired.farCurl + 30);
      expect(poseAt("bloodied", "hurt", t, wounded).curl).toBeLessThanOrEqual(
        wounded.curl + 30,
      );
    }
  });

  it("expands the ribs under the shoulders, with independent blinks and planted feet", () => {
    const rest = idlePose(ready, 0);
    const before = skeleton(rest);
    const after = skeleton(idlePose(ready, 1.6));
    expect(after.left.shoulder[1]).toBeLessThan(before.left.shoulder[1] - 8);
    expect(distance(after.left.shoulder, after.right.shoulder)).toBeGreaterThan(
      distance(before.left.shoulder, before.right.shoulder),
    );
    expect(after.hips[1]).toBe(before.hips[1]);
    for (const side of [-1, 1])
      expect(after.leg(side).ankle).toEqual(before.leg(side).ankle);
    expect(idlePose(ready, 2.47).eyes).toBe(1);
    expect(idlePose(ready, 2.81).eyes).toBe(0);
    const live = idlePose(ready, 1.4);
    expect(poseAt("ready", "grapple", 0, live)).toEqual(live);
    expect(poseAt("ready", "grapple", 1, live)).toEqual(rest);
  });

  it("slows to shallow breaths at zero HP and stops at death, paralysis or petrification", () => {
    const down = conditionFor({ ...DEFAULT_SHEET, hp: 0 }, 51);
    const faint = idlePose(down, 1.5);
    expect(faint.breath).toBeGreaterThan(0);
    expect(faint.breath).toBeLessThan(idlePose(ready, 1.5).breath);
    expect(faint.eyes).toBe(1);
    for (const stance of ["stone", "paralyzed", "dead"] as const) {
      const condition = { ...down, stance };
      expect(idlePose(condition, 2.47)).toEqual(idlePose(condition, 0));
    }
    const dead = idlePose({ ...down, stance: "dead" }, 0);
    expect(dead.drop).toBeGreaterThan(faint.drop);
    expect(dead.kneel).toBe(1);
  });

  it("keeps the hands and bent legs inside the frame even with stacked fatigue", () => {
    const mesh = new Mesh();
    const conditions = CONDITION_DEFS.map(({ id }) =>
      conditionFor(
        {
          ...DEFAULT_SHEET,
          hp: 24,
          exhaustion: 5,
          conditions: { ...DEFAULT_SHEET.conditions, [id]: true },
        },
        51,
      ),
    );
    conditions.push(conditionFor({ ...DEFAULT_SHEET, exhaustion: 6 }, 51));
    for (const condition of conditions) {
      for (const seconds of [0, 1.45, 2.47, 5.5]) {
        mesh.update(idlePose(condition, seconds));
        for (let i = 0; i < mesh.used * stride; i += stride) {
          const x = mesh.vertices[i]!,
            y = mesh.vertices[i + 1]!;
          if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1))
            throw new Error(`${condition.stance} outside canvas at ${seconds}s`);
        }
      }
    }
  });
  it("reaches toward the camera, with the other fist guarding his chin", () => {
    const hit = timing.punch.peak;
    const first = skeleton(poseAt("ready", "punch", hit));
    const second = skeleton(poseAt("ready", "punch", hit, undefined, true));
    expect(first.left.fist[2] - first.right.fist[2]).toBeGreaterThan(300);
    expect(second.right.fist[2] - second.left.fist[2]).toBeGreaterThan(300);
    expect(first.right.fist[1]).toBeLessThan(350);
    expect(second.left.fist[1]).toBeLessThan(350);
    expect(first.hips[0]).toBeGreaterThan(second.hips[0]);
  });

  it("drives the punch with the hips before the wrist turns over", () => {
    const load = poseAt("ready", "punch", 0.285);
    const drive = poseAt("ready", "punch", 0.365);
    const contact = poseAt("ready", "punch", timing.punch.peak);
    expect(load.shift).toBeLessThan(-40);
    expect(load.drop).toBeGreaterThan(contact.drop);
    expect(drive.hips).toBeLessThan(0);
    expect(drive.lift).toBeLessThan(50);
    expect(contact.lift).toBeGreaterThan(90);
    expect(contact.towel).toBeLessThan(0);
    expect(poseAt("ready", "punch", 0.64).towel).toBeGreaterThan(0);
  });

  it("opens the fingers to reach and closes them before pulling back", () => {
    const reach = poseAt("ready", "grapple", timing.grapple.peak);
    const pull = poseAt("ready", "grapple", 0.61);
    expect(reach.open).toBe(1);
    expect(pull.open).toBe(0);
    expect(skeleton(reach).left.fist[2]).toBeGreaterThan(skeleton(pull).left.fist[2]);
    // The baked shapes must affect actual vertices without changing the
    // index buffer that was uploaded when the WebGPU viewer opened.
    const mesh = new Mesh().update(reach);
    const vertices = mesh.vertices.slice(0, mesh.used * stride);
    const indices = mesh.indices.slice(0, mesh.count);
    mesh.update({ ...reach, open: 0 });
    expect(mesh.vertices.subarray(0, mesh.used * stride)).not.toEqual(vertices);
    expect(mesh.indices.subarray(0, mesh.count)).toEqual(indices);
  });

  it("starts a second move from the current pose and settles into the new stance", () => {
    const previous = poseAt("ready", "punch", 0.36);
    expect(poseAt("bloodied", "hurt", 0, previous)).toEqual(previous);
    expect(poseAt("bloodied", "hurt", 1, previous)).toEqual(poseAt("bloodied", null, 1));
  });

  it.each(actions)(
    "%s keeps the bones connected and the boots planted throughout",
    (action) => {
      const mesh = new Mesh().update(poseAt("ready", null, 1));
      const boots: number[] = [];
      for (let i = 0; i < mesh.used * stride; i += stride) {
        if (mesh.vertices[i + 4]! > 1100) boots.push(i);
      }
      expect(boots.length).toBeGreaterThan(0);
      const feet = () =>
        boots.map((i) => [mesh.vertices[i], mesh.vertices[i + 1], mesh.vertices[i + 2]]);
      const start = feet();
      const track = swingTrack((t) => poseAt("ready", action, t), timing[action].ms);
      const indices = mesh.indices.slice(0, mesh.count);
      for (let step = 0; step <= 20; step++) {
        const pose = poseAt("ready", action, step / 20);
        const rig = skeleton(pose);
        for (const { shoulder, elbow, fist } of [rig.left, rig.right]) {
          expect(distance(shoulder, elbow)).toBeCloseTo(185);
          expect(distance(elbow, fist)).toBeCloseTo(219);
        }
        for (const side of [-1, 1]) {
          const { hip, knee, ankle } = rig.leg(side);
          expect(distance(hip, knee)).toBeCloseTo(184);
          expect(distance(knee, ankle)).toBeCloseTo(184);
        }
        mesh.update(pose, false, false, track(step / 20));
        expect(mesh.count).toBeLessThanOrEqual(mesh.indices.length);
        expect(mesh.used * stride).toBeLessThanOrEqual(mesh.vertices.length);
        expect(mesh.vertices.subarray(0, mesh.used * stride).every(Number.isFinite)).toBe(
          true,
        );
        for (let i = 0; i < mesh.used * stride; i += stride) {
          const x = mesh.vertices[i]!,
            y = mesh.vertices[i + 1]!;
          if (x < 0 || y < 0 || x > 1 || y > 1)
            throw new Error(`${action} leaves the frame at step ${step}`);
        }
        expect(mesh.count).toBe(indices.length);
        expect(feet()).toEqual(start);
      }
      expect(mesh.indices.subarray(0, mesh.count)).toEqual(indices);
    },
  );

  it("reduces the embedded mesh while keeping all its triangles valid across poses", () => {
    const full = new Mesh();
    const small = new Mesh(true);
    for (const portrait of [true, false]) {
      for (const action of actions) {
        const pose = poseAt("ready", action, timing[action].peak);
        full.update(pose, portrait);
        small.update(pose, portrait);
        expect(small.count).toBeLessThan(full.count);
        expect(small.indices.subarray(0, small.count).every((i) => i < small.used)).toBe(
          true,
        );
        expect(
          small.vertices.subarray(0, small.used * stride).every(Number.isFinite),
        ).toBe(true);
      }
    }
  });

  it("preserves each hand’s silhouette when simplifying the full-body thumbnail", () => {
    // Paint the hands different colours to measure the visible area of each
    // through the depth buffer, even when they cross in front of the towel.
    const paint = new Uint8ClampedArray(896 * 1200 * 4);
    for (let y = 702; y < 795; y++) {
      for (let x = 90; x < 209; x++) {
        paint[4 * (896 * y + x)] = 255;
        paint[4 * (896 * y + 910 - x) + 1] = 255;
      }
    }
    const width = 112,
      height = 150;
    const depth = new Float32Array(width * height);
    const render = (mesh: Mesh) => {
      const pixels = new Uint8ClampedArray(4 * depth.length);
      rasterize(mesh, paint, width, height, pixels, depth);
      return pixels;
    };
    const full = new Mesh(),
      small = new Mesh(true);
    for (const pose of [
      poseAt("ready", "grapple", timing.grapple.peak),
      poseAt("ready", "grapple", 0.61),
      poseAt("ready", "punch", timing.punch.peak),
      poseAt("sick", null, 1),
    ]) {
      const a = render(full.update(pose));
      const b = render(small.update(pose));
      for (const channel of [0, 1]) {
        let both = 0,
          either = 0;
        for (let i = channel; i < a.length; i += 4) {
          if (a[i] || b[i]) either++;
          if (a[i] && b[i]) both++;
        }
        expect(both).toBeGreaterThan(150);
        expect(both / either).toBeGreaterThan(0.9);
      }
    }
  });

  it("uses depth to hide rear surfaces, and clears the previous frame", () => {
    const mesh = new Mesh();
    // Two overlapping triangles sample red at u=0 and green at u=1.
    for (const [u, z] of [
      [0, 12],
      [1, 4],
    ] as const) {
      for (const [x, y] of [
        [0, 0],
        [0, 1],
        [1, 0],
      ] as const) {
        mesh.indices[mesh.count++] = mesh.used;
        mesh.vertices.set([x, y, z, u, 0, 1], mesh.used++ * stride);
      }
    }
    const paint = new Uint8ClampedArray(896 * 2 * 4);
    paint.set([255, 0, 0, 255, 0, 255, 0, 255]);
    const pixels = new Uint8ClampedArray(16);
    const draw = () => rasterize(mesh, paint, 2, 2, pixels, new Float32Array(4));
    draw();
    expect([...pixels.slice(0, 4)]).toEqual([255, 0, 0, 255]);
    mesh.count = 0;
    draw();
    expect(pixels.every((n) => n === 0)).toBe(true);
  });
});

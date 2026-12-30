import type { Pose } from "../rules/poses";
import type { Swing } from "./swing";
import type { skeleton } from "./mesh";
import { knotUV, shoulderUV } from "./materials";
import {
  add,
  rad,
  ridge,
  rotate,
  section,
  smooth,
  type Surface,
  type V,
} from "./surface";

type Rig = ReturnType<typeof skeleton>;

// A few soft footprints along the hems, projected along the key light.
// A fold lifting off the skin moves its shadow away and softens it.
// Shading the receiving vertices works on both the CPU and WebGPU.
class ClothShadow {
  private readonly samples: number[] = [];
  cast([x, y, z]: V, radius: number) {
    this.samples.push(x - 0.26 * z + 3, y - 0.46 * z + 5, z, radius);
  }
  shade([x, y, z]: V) {
    const a = this.samples;
    let shade = 0;
    x -= 0.26 * z;
    y -= 0.46 * z;
    for (let i = 0; i < a.length; i += 4) {
      const dx = x - a[i]!,
        dy = y - a[i + 1]!;
      if (Math.abs(dx) > 70 || Math.abs(dy) > 70) continue;
      const gap = a[i + 2]! - z;
      if (gap < -12 || gap > 190) continue;
      const r = a[i + 3]! + 0.095 * Math.max(0, gap);
      const d = (dx * dx + dy * dy) / (r * r);
      if (d < 1)
        shade = Math.max(
          shade,
          smooth((1 - d) * 1.35) * smooth((gap + 12) / 25) * (1 - 0.0036 * gap),
        );
    }
    return 1 - 0.61 * shade;
  }
}

// Cross sections through the two shoulder folds, from the nape over the
// deltoids to the knot. U, inner and outer V, then the two depths in profile.
// prettier-ignore
const left = [
  [213,289,292,0,12], [233,281,285,8,44], [261,266,279,16,62],
  [276,252,289,22,77], [294,246,291,20,92], [310,241,298,22,108],
  [328,228,311,18,129], [347,223,323,18,144], [362,215,331,18,156],
  [374,201,335,20,164], [384,198,337,41,170], [386,242,339,104,171],
  [397,276,343,130,173], [411,295,347,146,175], [427,314,352,156,177],
  [444,329,355,168,181], [456,336,352,178,188],
] as const;
// prettier-ignore
const right = [
  [477,337,352,178,188], [490,322,349,163,181], [504,299,345,152,178],
  [516,282,341,136,175], [525,258,338,124,173], [531,239,335,105,170],
  [531,207,335,40,167], [543,215,328,25,159], [555,222,322,22,150],
  [571,226,314,16,138], [585,241,307,19,126], [600,242,296,22,114],
  [618,256,288,20,92], [631,260,275,19,82], [647,268,274,12,61],
  [661,267,269,0,38]
] as const;
// The twisted knot has its own rounded cross section, above both bands.
const knot = [
  [318, 469, 469, 0],
  [319, 460, 477, 9],
  [322, 451, 482, 15],
  [325, 445, 488, 23],
  [334, 442, 490, 28],
  [343, 446, 490, 31],
  [352, 452, 487, 28],
  [361, 460, 482, 22],
  [364, 465, 477, 13],
  [365, 467, 472, 6],
  [366, 470, 470, 0],
] as const;
const knotRing = section(16);
const smallRing = section(10);

// A tapered strand rooted between two points on the loose edge. It
// shares the fabric's depth so a fist can pass in front of a frayed tip.
function thread(
  mesh: Surface,
  a: V,
  b: V,
  t: number,
  pull: V,
  depth: number,
  uv: readonly [number, number],
) {
  const root: V = [0, 0, 0];
  for (let n = 0; n < 3; n++) root[n] = a[n]! + (b[n]! - a[n]!) * t;
  const scale = 0.95 / Math.hypot(pull[0], pull[1]);
  for (const side of [-1, 0, 1]) {
    const point =
      side === 0
        ? add(root, pull)
        : add(root, [side * pull[1] * scale, -side * pull[0] * scale, 0]);
    mesh.point(point, uv[0], uv[1], side ? 0.9 : 0.59, root[2] - depth);
  }
  for (let j = 3; j > 0; j--) mesh.indices[mesh.count++] = mesh.used - j;
}

function collar(
  mesh: Surface,
  rig: Rig,
  p: Pose,
  small: boolean,
  side: number,
  shadow: ClothShadow,
) {
  const arm = side < 0 ? rig.left : rig.right;
  const path = side < 0 ? left : right;
  const rows = small ? 5 : 11;
  const edge: V[] = [];
  // Roll the high edge back behind the shoulder so neither end opens
  // a gap when the shoulder turns toward the viewer.
  for (let row = -2; row <= rows; row++) {
    const t = Math.max(row / rows, 0);
    const arch = Math.sin((t * Math.PI) / 2);
    for (const [u, top, bottom, back, front] of path) {
      const v = top + (row < 0 ? -0.12 * row : t) * (bottom - top);
      const outer = smooth((Math.abs(u - 461) - 40) / 140);
      const near = smooth(1 - Math.abs(u - 466) / 60);
      const fold = Math.sin(17 * t + 0.013 * u) * Math.sin(t * Math.PI);
      const shoulder = smooth((Math.abs(u - 455) - 62) / 54);
      const behind = Math.max(0, -row) * 0.5 * shoulder;
      const z =
        back + (front - back) * arch + 4 * fold + 11 * shoulder * (1 - t) - behind * 104;
      const y = top + t * (bottom - top) - 6 + 11 * t + 50 * behind * behind;
      const nape = ridge(Math.abs(u - 456) - 73, 34) * (1 - t) ** 3;
      const point = rig.chest(u - side * 14 * nape, y + 9 * nape, z + 5 * nape);
      point[0] -= side * outer * arm.shrug * 20;
      point[1] -= arm.shrug * (outer * 19 + 5);
      point[2] += arm.shrug * (outer * 42 + 4);
      // The outside of the cloth comes to rest on the round head of
      // the moving humerus. Roll around its crown as the guard rises.
      const cap = smooth((Math.abs(u - 451) - 158) / 42);
      const tip = smooth((Math.abs(u - 450) - (side < 0 ? 194 : 173)) / 41);
      if (cap) {
        const x =
          (u - 451 - side * 190) * 1.08 +
          side * (8 * cap - tip * (18 * behind + 8 * t + 2 * Math.sin(t * 9)));
        const r = Math.sqrt(85 ** 2 - Math.max(0, x * side) ** 2);
        const angle = rad * (5 - 82 * behind + (40 + side * x * 0.09) * t);
        const offset = rig.ribs(x, -r * Math.cos(angle), r * Math.sin(angle));
        for (let i = 0; i < 3; i++)
          point[i]! += cap * (arm.shoulder[i]! + offset[i]! - point[i]!);
      }
      point[1] += tip * (4 * t * t + 10 * behind + 5);
      point[2] += tip * 9;
      // He pins the cloth at the crown of his shoulder and at the
      // knot. The intervening fold can billow away from his collarbone.
      const free = t * t * ridge(Math.abs(u - 466) - 128, 101);
      const wind = p.towel / 40;
      const billow = free * (0.25 * p.breath + Math.abs(wind));
      point[0] += free * wind * 9;
      point[1] -= billow * (5 + 3 * Math.sin(0.06 * u - 2 * wind));
      point[2] += billow * (11 + 5 * Math.cos(0.095 * u - 2 * wind));
      if (row === rows) {
        if (!small) edge.push(point);
        shadow.cast(point, near > 0 ? 31 : 35);
      }
      const shade =
        1 +
        0.05 * fold -
        0.12 * near -
        0.08 * t ** 6 +
        0.002 * side * p.turn -
        0.08 * tip -
        0.35 * behind;
      // The painted silhouette at the outside edge is barely a few
      // texels wide. Continue the broad folds over the back of the arm.
      const roll = tip * (1 - 0.85 * t) * 0.65;
      mesh.point(
        point,
        ...shoulderUV(side, u - side * roll * 79, v - roll * (side < 0 ? 37 : 24)),
        shade * (1 - 0.29 * rig.shadow(point)),
        point[2] - z,
      );
    }
    if (row > -2) mesh.join(path.length);
  }
  if (small) return;
  // A rolled hem. Short threads hang away from the shoulder in little
  // uneven groups along the worn edge of the original painting.
  for (let j = 0; j < path.length; j++) {
    const [u, , v, , z] = path[j]!;
    const extent = smooth((Math.abs(u - 464) - 29) / 28);
    const drop = extent * (3 + 2 * Math.sin(j * 2.54));
    const drift = arm.shrug + Math.sin(0.35 * u) * p.towel * 0.025;
    const end = add(edge[j]!, [side * (drop + drift), drop + 2, -3]);
    mesh.point(end, ...shoulderUV(side, u, v - 3), 0.68, end[2] - z);
  }
  mesh.join(path.length);
  for (let j = 1; j < path.length; j++) {
    const [u, , v, , z] = path[j]!;
    if (Math.abs(u - 464) < 80) continue;
    const outer = u < 313 || u > 610;
    const tilt = side * (outer ? -0.53 : 0.3) + 0.009 * p.towel;
    const count = 1 + (j % 3);
    for (let i = 0; i < count; i++) {
      const length = (7 + ((i * 5 + j * 7) % 11)) * (outer ? 0.85 : 1);
      const pull: V = [(tilt - 0.33 * i) * length, length, 3];
      thread(
        mesh,
        edge[j - 1]!,
        edge[j]!,
        0.35 + 0.18 * i,
        pull,
        z,
        shoulderUV(side, u, v - 5),
      );
    }
  }
}

// Painted cross sections of each loose end. The lengths and stripes stay
// asymmetric through a change of lead hand.
const longEnd = [
  [344, 444, 453],
  [353, 436, 456],
  [365, 426, 458],
  [380, 421, 458],
  [397, 416, 459],
  [414, 410, 459],
  [432, 406, 457],
  [449, 403, 457],
  [461, 400, 457],
  [472, 398, 457],
] as const;
const shortEnd = [
  [345, 495, 501],
  [353, 494, 510],
  [365, 488, 518],
  [380, 488, 525],
  [395, 490, 531],
  [410, 491, 536],
  [425, 493, 541],
  [439, 493, 545],
  [452, 493, 548],
] as const;
const fringe = [6, 0, 13, 4, 8, 0, 17, 5, 4, 8, 6, 5, 2, 13, 4, 1, 11];

export function knotPosition(rig: Rig) {
  const shrug = rig.left.shrug + rig.right.shrug;
  const anchor = rig.chest(466, 343, 189);
  anchor[1] -= 4 * shrug;
  anchor[2] += 3 * shrug;
  return anchor;
}

export function towel(
  mesh: Surface,
  rig: Rig,
  p: Pose,
  small: boolean,
  portrait: boolean,
  flight?: Swing,
) {
  const shadow = new ClothShadow();
  collar(mesh, rig, p, small, -1, shadow);
  collar(mesh, rig, p, small, 1, shadow);
  const anchor = knotPosition(rig);
  shadow.cast(anchor, 48);
  const turn = rotate(p.turn, p.lean, p.bank - 0.13 * p.towel);
  for (const row of knot) {
    const [v, a, b, r] = row;
    mesh.ring(row === knot[0], small ? smallRing : knotRing, ([s, c]) => {
      const u = (a + b + s * (b - a)) / 2;
      const point = add(anchor, turn((u - 466) * 1.25, (v - 343) * 1.1, r * c));
      mesh.point(
        point,
        ...knotUV(u, v),
        (1.03 - 0.16 * (1 - c) - 0.09 * s) * (1 - 0.34 * rig.shadow(point)),
        point[2] - 182,
      );
    });
  }
  if (portrait) return shadow;
  for (const side of [-1, 1]) {
    const long = side < 0;
    const rows = long ? longEnd : shortEnd;
    const columns = small ? 8 : 16;
    const hem: V[] = [];
    const center = add(anchor, turn(side * 13, 5, 10));
    const w = long ? flight?.long : flight?.short;
    const lag = Math.tanh((w?.x ?? 0) / 205);
    const trail = Math.tanh((w?.vx ?? 0) / 1900);
    const bounce = Math.tanh(-(w?.y ?? 0) / 62);
    const swing = p.towel * 0.012 * (long ? 1 : 0.8) + lag * 0.76;
    for (let j = 0; j <= rows.length; j++) {
      const edge = j === rows.length;
      const k = edge ? j - 1 : j;
      const [v, l, r] = rows[k]!;
      const t = k / (rows.length - 1);
      // The fall follows gravity, even when he leans or rolls a shoulder.
      // Advance along the tangent by a fixed length, never stretching a tip.
      const angle =
        side *
          ((long ? 0.64 : 0.8) * (1 - t) ** 2 + (long ? 0.15 : 0.18 - 0.15 * t ** 3)) +
        swing * (0.56 + 0.79 * t) +
        trail * (0.14 - 0.42 * t);
      const lift =
        0.57 * (1 - t) ** 4 -
        0.45 * t ** 1.85 +
        0.26 * Math.abs(swing) +
        0.39 * Math.max(-0.16, bounce) * t;
      const yaw = rotate(p.turn * (1 - 0.54 * t), 0, 0);
      const along = yaw(
        Math.sin(angle) * Math.cos(lift),
        Math.cos(angle) * Math.cos(lift),
        Math.sin(lift),
      );
      const span = yaw(Math.cos(angle), -Math.sin(angle), 0);
      const normal = yaw(
        -Math.sin(angle) * Math.sin(lift),
        -Math.cos(angle) * Math.sin(lift),
        Math.cos(lift),
      );
      if (k && !edge) {
        const step = (v - rows[k - 1]![0]) * 1.09;
        for (let n = 0; n < 3; n++) center[n]! += step * along[n]!;
      }
      if (!edge && (j % 2 === 1 || k === rows.length - 1)) shadow.cast(center, 35);
      for (let i = 0; i <= columns; i++) {
        const a = i / columns,
          s = 2 * a - 1;
        const twist = (swing * 0.26 - trail * 0.15 + side * 0.12) * t;
        const width = (r - l) * 0.535 * s;
        const across = width * Math.cos(twist);
        const drape = ((long ? 7 : -7) * s + 4 * s * s * side) * t * t;
        const end = edge
          ? fringe[((long ? i : columns - i) * 16) / columns]! * 0.72 + 1
          : 0;
        const fold =
          Math.cos(5 * s + side * t + trail * 1.6 * t) * 3.5 - 5 * s * s - 3 * s ** 8;
        const point: V = [0, 0, 0];
        for (let n = 0; n < 3; n++)
          point[n] =
            center[n]! +
            across * span[n]! +
            (end + drape) * along[n]! +
            (fold + width * Math.sin(twist)) * normal[n]!;
        if (edge && !small) hem.push(point);
        const light =
          1.05 -
          0.18 * s ** 6 -
          0.25 * (1 - t) ** 4 -
          0.09 * s +
          0.014 * fold +
          0.15 * twist -
          0.07 * t;
        mesh.point(
          point,
          ...knotUV(l + (r - l) * a, v + drape * 0.42 + (edge ? 1 : 0)),
          light * (1 - 0.32 * rig.shadow(point)),
          point[2] - 182,
        );
      }
      if (j) mesh.join(columns + 1);
    }
    if (!small) {
      for (const i of [1, 3, 6, 7, 12, 14]) {
        const angle = swing * 1.04 - trail * 0.32 + Math.sin(i * 1.7) * 0.36;
        const length = 7 + ((5 * i) % 12);
        const pull: V = [length * Math.sin(angle), length * Math.cos(angle), bounce * 4];
        const [v, l, r] = rows[rows.length - 1]!;
        thread(
          mesh,
          hem[i]!,
          hem[i + 1]!,
          0.35,
          pull,
          182,
          knotUV(l + ((r - l) * i) / columns, v - 3),
        );
      }
    }
  }
  return shadow;
}

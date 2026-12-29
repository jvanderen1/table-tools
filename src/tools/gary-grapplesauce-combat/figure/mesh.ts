import hand from "../art/Gary-hand.json";
import type { Pose } from "../rules/poses";

type V = [number, number, number];
type Section = [y: number, left: number, right: number, depth: number];
const rad = Math.PI / 180;
const section = (sides: number) =>
  Array.from(
    { length: sides },
    (_, i) =>
      [Math.sin((i * 2 * Math.PI) / sides), Math.cos((i * 2 * Math.PI) / sides)] as const,
  );
const circle = section(32);
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (v: number) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};
const add = ([x, y, z]: V, [a, b, c]: V): V => [x + a, y + b, z + c];
function rotate(yaw: number, pitch: number, roll: number) {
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

// Cross sections from the supplied front and profile views. Positive Z is
// toward the viewer. The painted front projection is the shared UV map.
// prettier-ignore
const torso:Section[]=[
  [184,402,505,42],[201,380,527,63],[218,355,547,85],[235,322,576,98],
  [252,293,616,111],[268,258,648,124],[281,240,661,133],
  [308,284,619,142],[322,288,612,144],[336,292,607,146],[354,289,613,149],
  [371,287,619,151],[389,285,622,153],[407,284,623,153],[425,284,624,150],
  [440,286,625,146],[452,282,628,140],[466,278,630,135],[480,283,626,131],
  [497,291,620,128],[526,280,629,140],
  [555,278,632,151],[579,283,628,151],[590,274,633,147],[627,273,635,151],
  [648,274,635,149],[674,327,594,137],[694,392,540,125],[702,440,486,102]
];
// Broad clavicular attachment, rounded outer edge and a tighter fold
// above the ribs. The two muscles meet under the knot of Gary's towel.
function pectoral(x: number, y: number) {
  const width = Math.abs(x - 460);
  const across = (17 + 40 * smooth(width / 93)) * smooth((172 - width) / 75);
  const height = y + 0.13 * (width - 90);
  return across * smooth((height - 288) / 110) * smooth((470 - height) / 74);
}
// Spend the extra samples on the front of the ribcage. Bake the relief
// and its slopes once in painting coordinates for both renderers.
const ribCircle = section(64).filter(([, c], i) => c > 0 || i % 2 === 0);
const body = torso.map(([y, a, b, depth]) =>
  ribCircle.map(([s, c]) => {
    const x = (a + b + s * (b - a)) / 2;
    const relief = (u: number, v: number) => (c > 0.01 ? pectoral(u, v) : 0);
    const dx = (relief(x + 8, y) - relief(x - 8, y)) / 16;
    const dy = (relief(x, y + 8) - relief(x, y - 8)) / 16;
    const right = smooth((x - 399) / 122);
    // The loose cloth bridges the gap instead of following the valley
    // between the pecs when Gary turns sharply into a punch.
    const scarf =
      smooth((102 - Math.abs(x - 460)) / 90) *
      smooth((y - 278) / 65) *
      smooth((516 - y) / 64) *
      Math.max(0, c);
    // The towel is pinned at the knot. Its longer tip trails further.
    const drape =
      smooth((y - 347) / 144) *
      smooth((531 - y) / (x > 476 ? 78 : 32)) *
      smooth((116 - Math.abs(x - 467)) / 73) *
      Math.max(0, c);
    return {
      x,
      y,
      s,
      c,
      z: c * depth,
      relief: relief(x, y),
      dx,
      dy,
      right,
      drape,
      scarf,
    };
  }),
);
// prettier-ignore
const skull:Section[]=[
  [52,452,453,0],[54,437,470,26],[58,426,481,37],[63,418,489,48],[73,403,505,62],[88,394,513,72],
  [105,389,517,79],[115,387,518,83],[124,386,519,86],[131,386,519,89],
  [135,386,519,90],[139,386,519,93],[143,386,519,95],[148,385,519,96],
  [155,385,519,96],[162,386,519,97],[170,388,519,94],[179,388,519,92],
  [187,389,519,91],[192,390,518,91],[194,390,518,91],[195,390,518,91],[197,390,518,91],[202,391,517,90],[213,396,514,84],
  [225,404,505,78],[236,415,495,68],[245,432,483,54],[251,445,468,26]
];
// Each trouser leg bends into a fixed boot. The waistband stays under the belt.
// prettier-ignore
const leg:Section[]=[
  [614,285,470,87],[648,279,472,106],[700,265,470,111],[742,255,472,113],
  [810,252,460,106],[862,253,428,96],[897,249,409,91],[938,256,405,82],
  [967,247,405,89],[990,259,391,78],[1006,272,382,62],[1025,272,365,54],
  [1060,279,368,58],[1089,266,369,70],[1112,234,370,85],[1139,226,354,91],
  [1157,225,324,86],[1169,268,298,53]
];
// Axial distance and radius in the humerus and radius/ulna frames.
// prettier-ignore
const upper=[[-72,11],[-66,32],[-52,48],[-34,61],[-11,66],[12,66],[36,59],[61,56],[97,60],[121,59],[145,53],[170,49],[187,47],[205,42],[223,25],[230,7]] as const;
// prettier-ignore
const lower=[[-45,8],[-33,36],[-18,49],[4,55],[33,57],[62,54],[83,49],[97,52],[118,50],[140,47],[163,45],[180,43],[196,38],[207,22]] as const;
const forearmLength = 219;
// The second basis vector follows the bone. The other two span its cross
// section. This keeps the same bone length through a foreshortened punch.
function limb(origin: V, spread: number, lift: number) {
  const a = Math.sin(spread * rad),
    b = Math.cos(spread * rad),
    c = Math.cos(lift * rad),
    d = Math.sin(lift * rad);
  return (u: number, t: number, v: number): V => [
    origin[0] + u * b + t * a,
    origin[1] + (t * b - u * a) * c - v * d,
    origin[2] + (t * b - u * a) * d + v * c,
  ];
}
function arm(p: Pose, side: number, shoulder: V) {
  const near = side < 0;
  const angle = near ? p.lift : p.farLift;
  const bend = near ? p.curl : p.farCurl;
  const spread = near ? p.left : p.right;
  const cross = side * (near ? p.cross : p.farCross);
  // The clavicle slides around the ribcage as the arm reaches. Shrug into
  // a raised guard so the chin stays behind the leading shoulder.
  const reach = smooth((angle - 5) / 90);
  const shrug = smooth((spread - 26) / 46) + reach;
  shoulder = add(shoulder, [-side * 26 * reach, -31 * shrug, 42 * reach]);
  const upperAt = limb(shoulder, side * spread, angle);
  const elbow = upperAt(0, 185, 0);
  const forearmAt = limb(elbow, cross, bend);
  const fist = forearmAt(0, forearmLength, 0);
  // Turn the lowered thumb toward the thigh. Release that roll as the
  // fingers open or the knuckles rise into guard.
  const tuck = (1 - smooth((bend - 28) / 62)) * (1 - p.open);
  // A bent elbow alone shouldn't turn the fist all the way over. Hold
  // the thumb up in guard and pronate as the arm extends.
  const guard = smooth((bend - 70) / 45) * (1 - reach) * (1 - p.open);
  const twist =
    side * rad * (149 * smooth(bend / 160) - 96 * reach - 30 * tuck - 34 * guard);
  const co = Math.cos(twist),
    si = Math.sin(twist);
  const wrist = limb([0, 0, 0], cross, bend);
  const roll = (x: number, y: number, z: number): V => [
    -side * x * co + z * si,
    y,
    z * co + side * x * si,
  ];
  const orient = (x: number, y: number, z: number) => wrist(...roll(x, y, z));
  return { upperAt, forearmAt, orient, roll, shoulder, elbow, fist, bend, angle, shrug };
}

// Two-bone leg IK. Intersect the thigh and shin spheres, then choose the
// knee on the outward-facing side of the circle. Both boot soles stay put.
function legRig(side: number, hip: V, kneel = 0) {
  const ankle: V = [451 + side * 132, 1012 + 70 * kneel, -188 * kneel];
  const dx = ankle[0] - hip[0],
    dy = ankle[1] - hip[1],
    dz = ankle[2] - hip[2];
  const length = Math.hypot(dx, dy, dz);
  const radius = Math.sqrt(Math.max(0, 184 ** 2 - (length / 2) ** 2));
  const poleX = side * 0.59;
  const dot = (dx * poleX + dz) / (length * length);
  const x = poleX - dot * dx,
    y = -dot * dy,
    z = 1 - dot * dz;
  const k = radius / Math.hypot(x, y, z);
  const knee: V = [
    hip[0] + dx / 2 + k * x,
    hip[1] + dy / 2 + k * y,
    hip[2] + dz / 2 + k * z,
  ];
  return { hip, knee, ankle };
}

const bindLeg = (side: number): V => [451 + side * 100, 655, 0];
const bindKnees = [-1, 1].map((side) => legRig(side, bindLeg(side)).knee);

export function skeleton(p: Pose) {
  const hips: V = [451 + p.shift, 637 + p.drop, 0];
  const waist = rotate(p.hips, 0, 0);
  const ribs = rotate(p.turn, p.lean, p.bank);
  const chest = (x: number, y: number, z: number): V => {
    // A breath opens the ribs and lifts the clavicles. Keep the belt and
    // pelvis anchored and let the neck follow by a smaller amount.
    const ribsUp = p.breath * smooth((592 - y) / 215);
    const expand = ribsUp * smooth((y - 185) / 108);
    const delta: V = [
      (x - 451) * (1 + 0.031 * expand),
      y - 637 - 7.8 * ribsUp - 4 * expand,
      z + 11 * expand,
    ];
    const weight = smooth((635 - y) / 265);
    const a = waist(...delta),
      b = ribs(...delta);
    return add(hips, [
      a[0] + (b[0] - a[0]) * weight,
      a[1] + (b[1] - a[1]) * weight,
      a[2] + (b[2] - a[2]) * weight,
    ]);
  };
  const pivot = chest(453, 213, 49);
  const face = rotate(p.gaze, p.nod, p.head);
  const head = (x: number, y: number, z: number) => add(pivot, face(x - 453, y - 213, z));
  return {
    chest,
    head,
    hips,
    waist,
    leg: (side: number) => legRig(side, add(hips, waist(side * 100, 18, 0)), p.kneel),
    pivot,
    left: arm(p, -1, chest(261, 354, 0)),
    right: arm(p, 1, chest(641, 354, 0)),
  };
}

export const stride = 6;
export class Mesh {
  // Screen position, camera depth, painted texture coordinates and light.
  vertices = new Float32Array(10240 * stride);
  indices = new Uint16Array(61440);
  count = 0;
  used = 0;
  private focusX = 0;
  private focusY = 0;
  private width = 896;
  private height = 1200;

  private ring<T>(first: boolean, samples: readonly T[], build: (sample: T) => void) {
    const base = this.used;
    const sides = samples.length;
    for (let i = 0; i < sides; i++) {
      build(samples[i]!);
      if (!first) {
        const a = base + i,
          b = base + ((i + 1) % sides);
        const idx = this.indices;
        idx[this.count++] = a - sides;
        idx[this.count++] = a;
        idx[this.count++] = b;
        idx[this.count++] = b;
        idx[this.count++] = b - sides;
        idx[this.count++] = a - sides;
      }
    }
  }

  private point([x, y, z]: V, u: number, v: number, light: number, depth = 0) {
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

  update(p: Pose, portrait = false, bloodied = false) {
    this.used = this.count = 0;
    const rig = skeleton(p);
    const chin = rig.pivot;
    this.width = portrait ? 328 : 896;
    this.height = portrait ? 328 : 1200;
    const follow = 1750 / (1799 - chin[2]);
    this.focusX = portrait ? 288 + (chin[0] - 453) * (0.66 + 0.34 * p.kneel) * follow : 0;
    this.focusY = portrait
      ? -7 + ((chin[1] - 420) * follow + 207) * (0.69 + 0.31 * p.kneel)
      : 0;
    if (!portrait) {
      for (const side of [-1, 1]) {
        const { knee, ankle } = rig.leg(side);
        const neutral = bindKnees[side < 0 ? 0 : 1]!;
        for (const [y, a, b, depth] of leg) {
          this.ring(y === leg[0]![0], circle, ([s, c]) => {
            const u =
              side < 0 ? (a + b + s * (b - a)) / 2 : 902 - (a + b - s * (b - a)) / 2;
            const weight = smooth((857 - y) / 200);
            const flex = smooth((y - 655) / 181) * smooth((1012 - y) / 176);
            const hip = rig.waist(u - 451, 0, c * depth);
            // As the knees take his weight the shins fold away from the
            // viewer and the boots trail behind. Blend each joint once.
            const turn = smooth((y - 772) / 150);
            const bend = flex + (1 - weight - flex) * p.kneel;
            const thigh = knee[1] + (y - 836) * 0.85;
            const calf = knee[1] + c * depth - 0.14 * (y - 836);
            const raised = y + p.drop * weight + (knee[1] - neutral[1]) * flex;
            const fold = p.kneel * smooth((y - 676) / 132);
            const back = ((ankle[2] - knee[2]) * (y - 836)) / 176;
            this.point(
              [
                u + weight * (rig.hips[0] + hip[0] - u) + (knee[0] - neutral[0]) * bend,
                raised + (thigh + (calf - thigh) * turn - raised) * fold,
                c * depth +
                  weight * (hip[2] - c * depth) +
                  (knee[2] - neutral[2]) * bend +
                  fold * turn * (back - c * depth + neutral[2]),
              ],
              u,
              y,
              1 - (0.07 * flex * p.drop) / 60,
              flex * (knee[2] - neutral[2]) * (1 - p.kneel),
            );
          });
        }
      }
    }
    // Rotate the overhead key into chest space as the shoulders turn.
    const lightX = 0.31 * Math.cos(p.turn * rad) - 0.62 * Math.sin(p.turn * rad);
    for (const row of body) {
      this.ring(
        row === body[0],
        row,
        ({ x, y, z, s, c, relief, dx, dy, right, drape, scarf }) => {
          const lift = rig.left.shrug + (rig.right.shrug - rig.left.shrug) * right;
          const flex = 1 + 0.1 * p.breath + 0.16 * lift;
          const pt = rig.chest(
            x,
            y - relief * lift * 0.22,
            z + relief * flex + scarf * (4 + Math.abs(p.turn)),
          );
          pt[0] += drape * p.towel;
          pt[1] -= drape * Math.abs(p.towel) * 0.27;
          pt[2] += drape * (9 + 0.4 * Math.abs(p.towel));
          // Shade the tunic and skin where a gloved hand or elbow passes
          // between the key light and the body.
          const shade = ([ax, ay, az]: V) => {
            const d2 = (pt[0] - ax - 23) ** 2 + (pt[1] - ay - 40) ** 2;
            return smooth((az - pt[2] + 55) / 95) * smooth(1 - d2 / 24000);
          };
          const shadow = Math.max(
            shade(rig.left.fist),
            shade(rig.right.fist),
            shade(rig.left.elbow),
            shade(rig.right.elbow),
          );
          // The artwork already contains the base light. Only add the
          // change in light across the raised surface and under its edge.
          const sculpt = (lightX * dx + 0.64 * dy) * flex;
          this.point(
            pt,
            x,
            y,
            1 +
              0.002 * p.turn * s -
              0.055 * (1 - c) -
              shadow * 0.38 +
              sculpt * (sculpt > 0 ? 0.18 : 0.29),
            pt[2] - z,
          );
        },
      );
    }
    for (const [y, a, b, depth] of skull) {
      this.ring(y === skull[0]![0], circle, ([s, c]) => {
        const x = (a + b + s * (b - a)) / 2;
        const eye =
          smooth((22 - Math.min(Math.abs(x - 426), Math.abs(x - 484))) / 11) *
          Math.max(0, c);
        const nose =
          smooth((23 - Math.abs(x - 455)) / 21) * smooth((38 - Math.abs(y - 157)) / 26);
        // The jaw drops below the lip line. Compress the painted iris
        // between the lids instead of sliding it over the cheek.
        const mouth = smooth((29 - Math.abs(x - 455)) / 17) * Math.max(0, c);
        const jaw =
          p.jaw * smooth((y - 192) / 5) * (mouth * 9 + smooth((y - 196) / 17) * 5);
        const side = x < 455 ? -1 : 1;
        const squint = Math.max(0, -side * p.squint);
        const blink = p.eyes + (1 - p.eyes) * squint;
        const close = eye * blink * smooth((17 - Math.abs(y - 138)) / 10);
        const brow =
          eye *
          (p.tension * 4 - side * p.brow * 6) *
          smooth((14 - Math.abs(y - 123)) / 9);
        const iris = eye * smooth((10 - Math.abs(y - 137)) / 7) * (1 - blink);
        const corner =
          smooth((17 - Math.abs(Math.abs(x - 455) - 24)) / 13) *
          smooth((26 - Math.abs(y - 196)) / 16) *
          Math.max(0, c);
        const lip = smooth((4 - Math.abs(y - 194.5)) / 2);
        const face = rig.head(
          x + 3.8 * p.look * iris + side * p.smile * corner * 2,
          y +
            brow +
            (138 - y) * close * 0.96 +
            jaw +
            mouth * lip * p.tension * 2 -
            corner * (8 * p.smile + 2 * p.brow * side),
          c * depth + nose * 13 - lip * mouth * p.jaw * 5,
        );
        this.point(
          face,
          bloodied ? x - 344 : x,
          y,
          1 -
            0.015 * (1 - c) +
            0.002 * p.gaze * s -
            (y === 139 ? 0.33 * close : 0) -
            0.78 * mouth * lip * p.jaw,
          chin[2] - 49,
        );
      });
    }
    for (const side of [-1, 1]) {
      for (const [y, r] of [
        [138, 3],
        [143, 8],
        [155, 10],
        [173, 6],
        [183, 3],
      ] as const) {
        this.ring(y === 138, circle, ([s, c]) => {
          const u = 453 + side * 71 + s * r;
          this.point(rig.head(u, y, 18 * c), u, y, 1, chin[2] - 49);
        });
      }
      const { upperAt, forearmAt, orient, roll, fist, bend, angle } =
        side < 0 ? rig.left : rig.right;
      if (portrait && fist[1] > 495) continue;
      const shoulder: V = [451 + side * 190, 354, 0];
      const bind = limb(shoulder, side * 24, 0);
      const bindLower = limb(bind(0, 185, 0), side * 13, 0);
      const ringLight = (s: number, c: number) => 1 - 0.11 * (1 - Math.abs(c)) - 0.05 * s;
      for (const [t, r] of upper) {
        this.ring(t === upper[0][0], circle, ([s, c]) => {
          const bulge =
            1 +
            0.18 *
              smooth((bend - angle - 40) / 90) *
              smooth((68 - Math.abs(98 - t)) / 46);
          const pt = upperAt(s * r * bulge, t, c * r * bulge);
          const [u, v] = bind(
            s * r * (0.93 - 0.24 * smooth((t - 126) / 60)),
            Math.min(t, 192),
            0,
          );
          this.point(pt, u, v, ringLight(s, c), pt[2] - c * r);
        });
      }
      for (const [t, r] of lower) {
        this.ring(t === lower[0][0], circle, ([s, c]) => {
          const pt = forearmAt(s * r, t, c * r);
          const [u, v] = bindLower(s * r * 0.74, Math.max(t, -20), 0);
          this.point(
            pt,
            u + side * 10 * smooth((t - 10) / 105),
            v,
            ringLight(s, c) *
              (0.79 + 0.21 * smooth((t + 10) / 65) - 0.14 * smooth((t - 130) / 40)),
            pt[2] - c * r,
          );
        });
      }
      // The two Blender shape keys use identical indices. Reflect the local
      // X axis and winding together for the opposite hand.
      const base = this.used;
      for (const row of hand.vertices) {
        const mix = (i: number) => row[i]! + (row[i + 6]! - row[i]!) * p.open;
        const [x, y, z] = roll(mix(0), mix(1), mix(2));
        const pt = forearmAt(x, forearmLength + y, z);
        const [nx, ny, nz] = orient(mix(3), mix(4), mix(5));
        // Light the curved knuckles from above and keep a soft bounce
        // on the underside of the thumb when the wrist turns over.
        const lambert = -0.004 * nx - 0.0065 * ny + 0.0064 * nz;
        const light =
          0.64 +
          0.63 * smooth((lambert + 0.47) / 1.44) +
          0.12 * Math.max(0, lambert) ** 9;
        const u = side < 0 ? row[12]! : 910 - row[12]!,
          v = row[13]!;
        // Blend the cuff into the forearm's cloth, light and perspective
        // so the raised hand doesn't end in a hard seam at the wrist.
        if (y < -10) {
          const wrap = smooth((-y - 10) / 25);
          const [a, b] = bindLower(x * 0.74, y + forearmLength, 0);
          const shade = ringLight(x / 44, z / 44) * 0.86;
          this.point(
            pt,
            u + (a + side * 10 - u) * wrap,
            v + (b - v) * wrap,
            light + (shade - light) * wrap,
            fist[2] + (pt[2] - z - fist[2]) * wrap,
          );
        } else {
          this.point(pt, u, v, light, fist[2]);
        }
      }
      for (const face of hand.triangles) {
        this.indices[this.count++] = base + face[0]!;
        this.indices[this.count++] = base + face[side < 0 ? 2 : 1]!;
        this.indices[this.count++] = base + face[side < 0 ? 1 : 2]!;
      }
    }
    return this;
  }
}

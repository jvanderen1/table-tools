import type { Pose } from "../rules/poses";

type V = [number, number, number];
type Section = [y: number, left: number, right: number, depth: number];
const rad = Math.PI / 180;
const sides = 32;
const circle = Array.from(
  { length: sides },
  (_, i) =>
    [Math.sin((i * 2 * Math.PI) / sides), Math.cos((i * 2 * Math.PI) / sides)] as const,
);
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
  [308,284,619,142],[336,292,607,146],[371,287,619,151],[407,284,623,153],
  [440,286,625,146],[466,278,630,135],[497,291,620,128],[526,280,629,140],
  [555,278,632,151],[579,283,628,151],[590,274,633,147],[627,273,635,151],
  [648,274,635,149],[674,327,594,137],[694,392,540,125],[702,440,486,102]
];
// prettier-ignore
const skull:Section[]=[
  [52,452,453,0],[54,437,470,26],[58,426,481,37],[63,418,489,48],[73,403,505,62],[88,394,513,72],
  [105,389,517,79],[115,387,518,83],[124,386,519,86],[131,386,519,89],
  [135,386,519,90],[139,386,519,93],[143,386,519,95],[148,385,519,96],
  [155,385,519,96],[162,386,519,97],[170,388,519,94],[179,388,519,92],
  [187,389,519,91],[194,390,518,91],[202,391,517,90],[213,396,514,84],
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
const lower=[[-45,8],[-33,36],[-18,49],[4,55],[33,57],[62,54],[83,49],[97,52],[118,50],[140,47],[163,44],[183,44],[201,38],[222,19]] as const;
// prettier-ignore
const hand=[[-60,15],[-50,38],[-34,47],[-11,54],[20,56],[35,52],[47,42],[54,21],[55,0]] as const;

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
  const upperAt = limb(shoulder, side * (near ? p.left : p.right), angle);
  const elbow = upperAt(0, 185, 0);
  const forearmAt = limb(elbow, side * (near ? p.cross : p.farCross), bend);
  const fist = forearmAt(0, 219, 0);
  const handAt = limb(fist, side * (near ? p.cross : p.farCross) * 0.73, bend);
  return { upperAt, forearmAt, handAt, shoulder, elbow, fist, bend };
}

export function skeleton(p: Pose) {
  const hips: V = [451 + p.shift, 637 + p.drop, 0];
  const waist = rotate(p.hips, 0, 0);
  const ribs = rotate(p.turn, p.lean, p.bank);
  const chest = (x: number, y: number, z: number): V => {
    const delta: V = [x - 451, y - 637, z];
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
    pivot,
    left: arm(p, -1, chest(261, 354, 0)),
    right: arm(p, 1, chest(641, 354, 0)),
  };
}

export const stride = 6;
export class Mesh {
  // Screen position, camera depth, painted texture coordinates and light.
  vertices = new Float32Array(8192 * stride);
  indices = new Uint16Array(49152);
  count = 0;
  used = 0;
  private focusX = 0;
  private focusY = 0;
  private width = 896;
  private height = 1200;

  private ring(first: boolean, build: (sin: number, cos: number) => void) {
    const base = this.used;
    for (let i = 0; i < sides; i++) {
      const [x, z] = circle[i]!;
      build(x, z);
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

  update(p: Pose, portrait = false) {
    this.used = this.count = 0;
    const rig = skeleton(p);
    const chin = rig.pivot;
    this.width = portrait ? 328 : 896;
    this.height = portrait ? 328 : 1200;
    this.focusX = portrait ? 288 + (chin[0] - 453) * 0.66 : 0;
    this.focusY = portrait ? -7 + (chin[1] - 213) * 0.69 : 0;
    if (!portrait) {
      for (const side of [-1, 1]) {
        for (const [y, a, b, depth] of leg) {
          this.ring(y === leg[0]![0], (s, c) => {
            const u =
              side < 0 ? (a + b + s * (b - a)) / 2 : 902 - (a + b - s * (b - a)) / 2;
            const weight = smooth((1010 - y) / 327);
            const knee = Math.sin(Math.PI * clamp((1010 - y) / 338));
            const hip = rig.waist(u - 451, 0, c * depth);
            const bend = knee * Math.sqrt(p.drop * 96);
            this.point(
              [
                u + weight * (rig.hips[0] + hip[0] - u) + side * bend * 0.25,
                y + p.drop * weight,
                c * depth + weight * (hip[2] - c * depth) + bend,
              ],
              u,
              y,
              1 - (0.07 * knee * p.drop) / 60,
            );
          });
        }
      }
    }
    for (const [y, a, b, depth] of torso) {
      this.ring(y === torso[0]![0], (s, c) => {
        const x = (a + b + s * (b - a)) / 2;
        const z = c * depth;
        const scarf =
          smooth((y - 327) / 122) *
          smooth((523 - y) / 46) *
          smooth((66 - Math.abs(x - 464)) / 25);
        const pt = rig.chest(x, y, z);
        pt[0] += scarf * (p.turn * 0.4 - p.bank * 0.6);
        pt[2] += scarf * 9;
        this.point(pt, x, y, 1 + 0.002 * p.turn * s - 0.055 * (1 - c), pt[2] - z);
      });
    }
    for (const [y, a, b, depth] of skull) {
      this.ring(y === skull[0]![0], (s, c) => {
        const x = (a + b + s * (b - a)) / 2;
        const eye =
          smooth((22 - Math.min(Math.abs(x - 426), Math.abs(x - 484))) / 11) *
          Math.max(0, c);
        const nose =
          smooth((23 - Math.abs(x - 455)) / 21) * smooth((38 - Math.abs(y - 157)) / 26);
        const mouth =
          smooth((42 - Math.abs(x - 455)) / 19) * smooth((18 - Math.abs(y - 196)) / 11);
        const face = rig.head(
          x,
          y +
            mouth * p.tension * 4 +
            eye * p.tension * 3 * smooth((19 - Math.abs(y - 124)) / 12),
          c * depth + nose * 13,
        );
        const close = eye * p.eyes * smooth((13 - Math.abs(y - 139)) / 7);
        const v = y + close * (y <= 139 ? -8 : 7);
        this.point(
          face,
          x,
          v,
          1 - 0.015 * (1 - c) + 0.002 * p.gaze * s - (y === 139 ? 0.28 * close : 0),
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
        this.ring(y === 138, (s, c) => {
          const u = 453 + side * 71 + s * r;
          this.point(rig.head(u, y, 18 * c), u, y, 1, chin[2] - 49);
        });
      }
      if (portrait) continue;
      const { upperAt, forearmAt, handAt, bend } = side < 0 ? rig.left : rig.right;
      const shoulder: V = [451 + side * 190, 354, 0];
      const bind = limb(shoulder, side * 24, 0);
      const bindLower = limb(bind(0, 185, 0), side * 13, 0);
      const ringLight = (s: number, c: number) => 1 - 0.11 * (1 - Math.abs(c)) - 0.05 * s;
      for (const [t, r] of upper) {
        this.ring(t === upper[0][0], (s, c) => {
          const pt = upperAt(s * r, t, c * r);
          const [u, v] = bind(s * r * 0.93, Math.min(t, 192), 0);
          this.point(pt, u, v, ringLight(s, c), pt[2] - c * r);
        });
      }
      for (const [t, r] of lower) {
        this.ring(t === lower[0][0], (s, c) => {
          const pt = forearmAt(s * r, t, c * r);
          const [u, v] = bindLower(s * r * 0.84, Math.max(t, -20), 0);
          this.point(
            pt,
            u + side * 16 * smooth((t - 10) / 105),
            v,
            ringLight(s, c) * (0.92 + 0.08 * smooth((t + 10) / 65)),
            pt[2] - c * r,
          );
        });
      }
      // As the wrist pronates, project the wrapped knuckles across the end
      // of the fist instead of stretching the last row of paint over the cap.
      const tilt = bend * rad;
      const roll = side * smooth((bend - 35) / 115) * 2.53;
      const co = Math.cos(roll),
        si = Math.sin(roll);
      const lift = Math.sin(tilt),
        down = Math.cos(tilt);
      for (const [t, r] of hand) {
        this.ring(t === hand[0][0], (s, c) => {
          const across = s * r,
            along = t * down - c * r * lift;
          const y =
            736 + 8 * Math.min(1, Math.abs(roll)) + (-across * si + along * co) * 0.84;
          const x = across * co + along * si;
          const u = 455 + side * 305 + x * (0.89 - 0.32 * smooth((y - 754) / 37));
          const top = smooth((t - 7) / 45);
          const knuckle = Math.cos(0.258 * s * r);
          const pt = handAt(across, t + knuckle * 2.9 * top, c * r);
          const light = ringLight(s, c) + top * (0.07 + 0.12 * knuckle) + 0.04 * lift;
          this.point(pt, u, y, light, pt[2] - c * r);
        });
      }
    }
    return this;
  }
}

import type { Swing } from "./swing";
import { belt } from "./belt";
import { towel } from "./towel";
import hand from "../art/Gary-hand.json";
import type { Pose } from "../rules/poses";

import {
  Surface,
  stride,
  add,
  rad,
  section,
  smooth,
  rotate,
  ridge,
  type V,
} from "./surface";
export { stride } from "./surface";
type Section = [y: number, left: number, right: number, depth: number];
const circle = section(32);
const smallCircle = section(16);

// Cross sections from the supplied front and profile views. Positive Z is
// toward the viewer. The painted front projection is the shared UV map.
// prettier-ignore
const torso:Section[]=[
  [184,402,505,42],[201,391,517,54],[218,383,528,64],[235,361,550,76],
  [252,332,578,90],[268,299,614,103],[281,278,633,114],
  [308,270,642,135],[322,288,612,144],[336,292,607,146],[354,289,613,149],
  [371,287,619,151],[389,285,622,153],[407,284,623,153],[425,284,624,150],
  [440,286,625,146],[452,282,628,140],[466,278,630,135],[480,283,626,131],
  [497,291,620,128],[512,285,625,134],[526,280,629,140],[541,278,631,146],
  [555,278,632,151],[568,280,631,152],[579,283,628,151],[590,274,633,147],
  [601,273,634,146],[613,272,635,148],[627,273,635,151],
  [648,285,624,134],[675,324,584,123],[700,395,532,110]
];
// Broad clavicular attachment, rounded outer edge and a tighter fold
// above the ribs. The two muscles meet under the knot of Gary's towel.
function pectoral(x: number, y: number) {
  const width = Math.abs(x - 460);
  const across = (17 + 40 * smooth(width / 93)) * smooth((172 - width) / 75);
  const height = y + 0.13 * (width - 90);
  return across * smooth((height - 288) / 110) * smooth((470 - height) / 74);
}
// Gary has a thick waist. Keep the belly continuous between the diagonal
// obliques, indented at the painted navel and resting just above the belt.
const waistOffset = (x: number, y: number) => Math.abs(x - 464 - 0.06 * (y - 450));
function abdomen(x: number, y: number) {
  if (y <= 450 || y >= 613) return 0;
  const width = waistOffset(x, y);
  const belly = 24 * ridge(width, 184) * ridge(y - 559, 115);
  const flank = ridge(width - 116 + (y - 526) * 0.38, 50) * ridge(y - 529, 81);
  const core =
    ridge(width - 42, 54) *
    (ridge(y - 499 + 0.16 * width, 44) + 0.91 * ridge(y - 557 + 0.12 * width, 48));
  const navel = ridge(x - 474, 20) * ridge(y - 590, 17);
  return (belly + 23 * flank + 24 * core - 6 * navel) * smooth((613 - y) / 34);
}
// Spend the extra samples on the front of the ribcage. Bake the relief
// and its slopes once in painting coordinates for both renderers.
const ribCircle = section(64).filter(([, c], i) => c > 0 || i % 2 === 0);
const body = torso.map(([y, a, b, depth]) =>
  ribCircle.map(([s, c]) => {
    const x = (a + b + s * (b - a)) / 2;
    // Avoid pulling the dark gap behind the painted arm across his side.
    const u = x - s ** 5 * 15 * ridge(y - 522, 103);
    const relief = (u: number, v: number) =>
      c > 0.01 ? pectoral(u, v) + abdomen(u, v) : 0;
    const dx = (relief(x + 8, y) - relief(x - 8, y)) / 16;
    const dy = (relief(x, y + 8) - relief(x, y - 8)) / 16;
    const right = smooth((x - 399) / 122);
    // Soft contact shadows along the obliques and the top of the belt.
    const across = waistOffset(x, y);
    const waistShadow =
      Math.max(0, c) *
      (0.17 * ridge(y - 601, 27) +
        ridge(y - 537, 74) *
          (0.17 * ridge(across - 85 + (y - 526) * 0.26, 29) + 0.09 * ridge(across, 19)));
    // The waist tucks inside the leather. The band covers the original
    // painted belt all the way around the flanks during a hip turn.
    const tuck = smooth((y - 570 - 38 * Math.max(0, c)) / 25);
    return {
      x: x - 17 * s * tuck,
      // The top of the neck disappears under the head in the front
      // painting. Use the exposed neck for the side revealed by a turn.
      u: u + (453 - u) * 0.48 * smooth((264 - y) / 38),
      v: Math.max(y, 244 + (y - 184) * 0.19),
      y,
      s,
      c,
      z: c * (depth - 12 * tuck),
      relief: relief(x, y),
      dx,
      dy,
      right,
      waistShadow,
    };
  }),
);
const smallBody = body.map((row) => row.filter((_, i) => i % 2 === 0));
// prettier-ignore
const skull:Section[]=[
  [52,452,453,0],[54,437,470,26],[58,426,481,37],[63,418,489,48],[73,403,505,62],[88,394,513,72],
  [105,389,517,79],[115,387,518,83],[124,386,519,86],[131,386,519,89],
  [135,386,519,90],[139,386,519,93],[143,386,519,95],[148,385,519,96],
  [155,385,519,96],[162,386,519,97],[170,388,519,94],[179,388,519,92],
  [187,389,519,91],[192,390,518,91],[194,390,518,91],[195,390,518,91],[197,390,518,91],[202,391,517,90],[213,396,514,84],
  [225,404,505,78],[236,415,495,68],[245,432,483,54],[251,445,468,26]
];
// The skin weights live in the painting's coordinates. Compute them once
// so blinking and breathing leave room for the cloth on smaller devices.
const faceRows = skull.map(([y, a, b, depth]) =>
  circle.map(([s, c]) => {
    const x = (a + b + s * (b - a)) / 2;
    const eye =
      smooth((22 - Math.min(Math.abs(x - 426), Math.abs(x - 484))) / 11) * Math.max(0, c);
    const nose =
      smooth((23 - Math.abs(x - 455)) / 21) * smooth((38 - Math.abs(y - 157)) / 26);
    const mouth = smooth((29 - Math.abs(x - 455)) / 17) * Math.max(0, c);
    return {
      x,
      y,
      s,
      c,
      z: c * depth + nose * 13,
      side: x < 455 ? -1 : 1,
      jaw: smooth((y - 192) / 5) * (mouth * 9 + smooth((y - 196) / 17) * 5),
      lid: eye * smooth((17 - Math.abs(y - 138)) / 10),
      brow: eye * smooth((14 - Math.abs(y - 123)) / 9),
      iris: eye * smooth((10 - Math.abs(y - 137)) / 7),
      corner:
        smooth((17 - Math.abs(Math.abs(x - 455) - 24)) / 13) *
        smooth((26 - Math.abs(y - 196)) / 16) *
        Math.max(0, c),
      lip: mouth * smooth((4 - Math.abs(y - 194.5)) / 2),
    };
  }),
);
// Each trouser leg bends into a fixed boot. The waistband stays under the belt.
// prettier-ignore
const leg:Section[]=[
  [614,285,470,87],[648,279,472,106],[700,265,470,111],[742,255,472,113],
  [778,252,468,111],[810,252,460,106],[838,252,445,103],[862,253,428,96],
  [881,251,417,95],[897,249,409,91],[918,252,405,85],[938,256,405,82],
  [953,250,405,86],[967,247,405,89],[979,251,400,85],[990,259,391,78],
  [1006,272,382,62],[1025,272,365,54],[1060,279,368,58],[1089,266,369,70],
  [1112,234,370,85],[1126,228,365,92],[1139,226,354,91],[1148,223,342,89],
  [1157,225,324,86],[1169,268,298,53]
];
// Axial distance and radius in the humerus and radius/ulna frames.
// prettier-ignore
const upper=[[-72,11],[-66,32],[-52,48],[-34,61],[-11,66],[12,66],[36,59],[48,56],[61,56],[79,58],[97,60],[121,59],[145,53]] as const;
// prettier-ignore
const lower=[[33,56],[47,56],[62,54],[77,50],[90,48],[105,43]] as const;
// A separate winding over each wrist. Low rings tuck under the next
// layer, leaving a lip that catches light as the hand turns over.
// prettier-ignore
const wraps=[
  [82,42,.55],[82,51,.76],[85,54,1.09],[92,54,1],[103,52,.83],
  [107,54,1.06],[114,53,1],[127,49,.87],[130,51,1.09],[136,50,1],
  [149,46,.83],[152,48,1.08],[158,47,1],[170,44,.85],
  [173,46,1.04],[184,44,.92],[194,40,.87],[200,33,.73],
] as const;
const smallWraps = wraps.filter((_, i) => i < 3 || i % 2 === 1);
// At sheet size each finger is only a few pixels wide. Connect the
// original eight-point rings of the Blender cage, keeping both poses and
// the painted knuckles. The portrait and viewer retain every subdivision.
function handCage() {
  const vertices: number[][] = [],
    triangles: number[][] = [];
  for (const [first, rings] of hand.cages) {
    const start = vertices.length;
    vertices.push(...hand.vertices.slice(first!, first! + 8 * rings!));
    const end = vertices.length - 8;
    for (let i = start; i < end; i += 8) {
      for (let j = 0; j < 8; j++) {
        const a = i + j,
          b = i + ((j + 1) % 8);
        triangles.push([a, b, b + 8], [b + 8, a + 8, a]);
      }
    }
    // The palm and each finger have a cap at either end.
    for (let j = 1; j < 7; j++) {
      triangles.push([start, start + j + 1, start + j], [end, end + j, end + j + 1]);
    }
  }
  return { vertices, triangles };
}
const smallHand = handCage();
const upperLength = 185;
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
  const elbow = upperAt(0, upperLength, 0);
  const forearmAt = limb(elbow, cross, bend);
  const fist = forearmAt(0, forearmLength, 0);
  // Interpolate the bone directions so a wide elbow follows the plane
  // of the bend even when the forearm crosses the chest.
  const elbowAt = (w: number) => {
    const a = (1 - w) / upperLength,
      b = w / forearmLength;
    const x = (elbow[0] - shoulder[0]) * a + (fist[0] - elbow[0]) * b;
    const y = (elbow[1] - shoulder[1]) * a + (fist[1] - elbow[1]) * b;
    const z = (elbow[2] - shoulder[2]) * a + (fist[2] - elbow[2]) * b;
    return limb(elbow, Math.atan2(x, Math.hypot(y, z)) / rad, Math.atan2(z, y) / rad);
  };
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
  return {
    upperAt,
    elbowAt,
    forearmAt,
    orient,
    roll,
    twist,
    shoulder,
    elbow,
    fist,
    bend,
    angle,
    shrug,
  };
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
  const left = arm(p, -1, chest(261, 354, 0));
  const right = arm(p, 1, chest(641, 354, 0));
  function occlusion(pt: V, [x, y, z]: V) {
    const d2 = (pt[0] - x - 23) ** 2 + (pt[1] - y - 40) ** 2;
    return smooth((z - pt[2] + 55) / 95) * smooth(1 - d2 / 24000);
  }
  return {
    chest,
    ribs,
    head,
    hips,
    waist,
    leg: (side: number) => legRig(side, add(hips, waist(side * 100, 18, 0)), p.kneel),
    pivot,
    left,
    right,
    // Both cloth and skin fall into shade under a raised fist or elbow.
    shadow: (pt: V) =>
      Math.max(
        occlusion(pt, left.fist),
        occlusion(pt, right.fist),
        occlusion(pt, left.elbow),
        occlusion(pt, right.elbow),
      ),
  };
}

export class Mesh extends Surface {
  private readonly thumbnail: boolean;
  private readonly limbCircle: typeof circle;
  private readonly torso: typeof body;

  // At sheet size adjacent rings still describe every joint and fold.
  // Use fewer samples around each limb and keep full detail on the face.
  constructor(thumbnail = false) {
    super();
    this.thumbnail = thumbnail;
    this.limbCircle = thumbnail ? smallCircle : circle;
    this.torso = thumbnail ? smallBody : body;
  }

  // A soft key above camera left follows the surface as each joint bends.
  // Cross the two mesh tangents in place, leaving both end caps alone.
  private lightLimb(start: number, strength: number) {
    const data = this.vertices;
    const row = this.limbCircle.length * stride;
    for (let base = start * stride + row; base < this.used * stride - row; base += row) {
      for (let i = base; i < base + row; i += stride) {
        const a = i === base ? i + row - stride : i - stride;
        const b = i + stride === base + row ? base : i + stride;
        const ux = (data[b]! - data[a]!) * this.width;
        const uy = (data[b + 1]! - data[a + 1]!) * this.height;
        const uz = data[b + 2]! - data[a + 2]!;
        const vx = (data[i + row]! - data[i - row]!) * this.width;
        const vy = (data[i + row + 1]! - data[i - row + 1]!) * this.height;
        const vz = data[i + row + 2]! - data[i - row + 2]!;
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        const key = (-0.45 * nx - 0.68 * ny + 0.58 * nz) / length;
        const rim = 0.47 * smooth(1 - Math.abs(nz) / (length * 0.35));
        data[i + 5] = data[i + 5]! * (1 + strength * (Math.max(-0.18, key) - 0.42 + rim));
      }
    }
  }

  update(p: Pose, portrait = false, bloodied = false, flight?: Swing) {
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
        const start = this.used;
        const { knee, ankle } = rig.leg(side);
        const neutral = bindKnees[side < 0 ? 0 : 1]!;
        const load = smooth((knee[2] - neutral[2] + 5) / 98);
        for (const [y, a, b, depth] of leg) {
          const thighMass = ridge(y - 778, 123) * (10 + 8 * load);
          const kneeCap = ridge(y - 874, 57) * (12 + 9 * load);
          const boot = ridge(y - 1129, 41) * 12;
          const weight = smooth((857 - y) / 200);
          const flex = smooth((y - 655) / 181) * smooth((1012 - y) / 176);
          // As the knees take his weight the shins fold away from the
          // viewer and the boots trail behind. Blend each joint once.
          const turn = smooth((y - 772) / 150);
          const bend = flex + (1 - weight - flex) * p.kneel;
          const thigh = knee[1] + (y - 836) * 0.85;
          const raised = y + p.drop * weight + (knee[1] - neutral[1]) * flex;
          const fold = p.kneel * smooth((y - 676) / 132);
          const back = ((ankle[2] - knee[2]) * (y - 836)) / 176;
          this.ring(y === leg[0]![0], this.limbCircle, ([s, c]) => {
            const u =
              side < 0 ? (a + b + s * (b - a)) / 2 : 902 - (a + b - s * (b - a)) / 2;
            const hip = rig.waist(u - 451, 0, c * depth);
            const calf = knee[1] + c * depth - 0.14 * (y - 836);
            const outer = s * side;
            const relief =
              Math.max(0, c) *
              (thighMass * ridge(outer - 0.26, 1.1) +
                kneeCap * ridge(outer - 0.12, 0.81) +
                boot * ridge(outer - 0.36, 0.9));
            this.point(
              [
                u +
                  weight * (rig.hips[0] + hip[0] - u) +
                  (knee[0] - neutral[0]) * bend +
                  side * Math.max(0, outer) * (thighMass + kneeCap) * 0.5,
                raised + (thigh + (calf - thigh) * turn - raised) * fold,
                c * depth +
                  relief +
                  weight * (hip[2] - c * depth) +
                  (knee[2] - neutral[2]) * bend +
                  fold * turn * (back - c * depth + neutral[2]),
              ],
              u,
              y === 700 && Math.abs(u - 461) < 42 ? 711 : y,
              1 -
                (0.07 * flex * p.drop) / 60 -
                0.21 * smooth(-outer) * weight -
                0.15 * ridge(y - 1006, 42),
              flex * (knee[2] - neutral[2]) * (1 - p.kneel),
            );
          });
        }
        this.lightLimb(start, 0.44);
      }
      belt(this, rig, this.thumbnail, p.hips);
    }
    const cloth = towel(this, rig, p, this.thumbnail, portrait, flight);
    // Rotate the overhead key into chest space as the shoulders turn.
    const lightX = 0.31 * Math.cos(p.turn * rad) - 0.62 * Math.sin(p.turn * rad);
    for (const row of this.torso) {
      this.ring(
        row === this.torso[0],
        row,
        ({ x, u, v, y, z, s, c, relief, dx, dy, right, waistShadow }) => {
          const lift =
            y < 466 ? rig.left.shrug + (rig.right.shrug - rig.left.shrug) * right : 0;
          const brace = y >= 466 ? 0.24 * p.tension + 0.008 * p.turn * s : 0;
          const flex = 1 + 0.1 * p.breath + 0.16 * lift + brace;
          const pt = rig.chest(x, y - relief * lift * 0.22, z + relief * flex);
          const shoulder =
            smooth((Math.abs(x - 452) - 65) / 93) * smooth((389 - y) / 100);
          pt[0] -= Math.sign(x - 451) * 19 * shoulder * lift;
          pt[1] -= 24 * lift * shoulder;
          pt[2] += 22 * lift * shoulder;
          const shadow = Math.max(
            y < 310 ? 0.6 * smooth((310 - y) / 63) * ridge(x - 453, 94) : 0,
            rig.shadow(pt),
          );
          // The artwork already contains the base light. Only add the
          // change in light across the raised surface and under its edge.
          const sculpt = (lightX * dx + 0.64 * dy) * flex * (y >= 466 ? 1.55 : 1);
          this.point(
            pt,
            u,
            y >= 675 ? 712 : v,
            (1 +
              0.002 * p.turn * s -
              0.055 * (1 - c) -
              shadow * 0.38 +
              sculpt * (sculpt > 0 ? 0.18 : 0.29) -
              waistShadow * (1 + brace)) *
              (y < 595 && c > 0 ? cloth.shade(pt) : 1),
            pt[2] - z,
          );
        },
      );
    }
    for (const row of faceRows) {
      this.ring(row === faceRows[0], row, (skin) => {
        const { x, y, s, c, z, side, corner, lip } = skin;
        // The jaw drops below the lip line. Compress the painted iris
        // between the lids instead of sliding it over the cheek.
        const squint = Math.max(0, -side * p.squint);
        const blink = p.eyes + (1 - p.eyes) * squint;
        const close = skin.lid * blink;
        const iris = skin.iris * (1 - blink);
        const brow = skin.brow * (p.tension * 4 - side * p.brow * 6);
        const face = rig.head(
          x + 3.8 * p.look * iris + side * p.smile * corner * 2,
          y +
            brow +
            (138 - y) * close * 0.96 +
            skin.jaw * p.jaw +
            lip * p.tension * 2 -
            corner * (8 * p.smile + 2 * p.brow * side),
          z - lip * p.jaw * 5,
        );
        this.point(
          face,
          bloodied ? x - 344 : x,
          y,
          1 -
            0.015 * (1 - c) +
            0.002 * p.gaze * s -
            (y === 139 ? 0.33 * close : 0) -
            0.78 * lip * p.jaw,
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
      const {
        upperAt,
        elbowAt,
        forearmAt,
        orient,
        roll,
        twist,
        fist,
        bend,
        angle,
        elbow,
      } = side < 0 ? rig.left : rig.right;
      if (portrait && fist[1] > 495) continue;
      const shoulder: V = [451 + side * 190, 354, 0];
      const bind = limb(shoulder, side * 24, 0);
      const bindLower = limb(bind(0, upperLength, 0), side * 13, 0);
      const ringLight = (s: number, c: number) => 1 - 0.11 * (1 - Math.abs(c)) - 0.05 * s;
      const flex = smooth((bend - angle - 30) / 100);
      const armStart = this.used;
      for (const [t, r] of upper) {
        const deltoid = ridge(t - 3, 75) * (9 + 3 * flex);
        const biceps = ridge(t - 94, 73) * (10 + 17 * flex);
        const triceps = ridge(t - 88, 93) * (10 - 3 * flex);
        this.ring(t === upper[0][0], this.limbCircle, ([s, c]) => {
          const cap = deltoid * smooth(0.8 + side * s);
          const muscle = biceps * smooth(c + 0.1) + triceps * smooth(1 - c);
          const pt = upperAt(s * (r + 0.62 * (cap + muscle)), t, c * (r + cap + muscle));
          const [u, v] = bind(s * r * (0.93 - 0.24 * smooth((t - 126) / 60)), t, 0);
          const crease = ridge(t - 165, 61) * Math.max(0, c) * flex;
          const underarm = ridge(t - 44, 95) * smooth(-side * s);
          this.point(
            pt,
            u,
            v,
            (ringLight(s, c) - 0.29 * crease - 0.33 * underarm) *
              (t < 16 ? cloth.shade(pt) : 1),
            pt[2] - c * r * smooth((155 - t) / 90),
          );
        });
      }
      // Roll the outside of the elbow around the joint, keeping the skin
      // and the lighting continuous between upper arm and forearm.
      for (let i = 0; i <= 10; i++) {
        const w = i / 10,
          at = elbowAt(w);
        const r = 50 + 6 * w;
        const blend = smooth((0.57 - Math.abs(w - 0.5)) / 0.23) * flex;
        const offset = (w - 0.5) * 45;
        this.ring(false, this.limbCircle, ([s, c]) => {
          const pt = at(s * r, offset * (1 - 3.8 * flex * w * (1 - w)), c * r);
          const [u, v] = bindLower(
            s * r * 0.73 * (1 - blend) + ((pt[0] - elbow[0]) * 0.48 + side * 8) * blend,
            offset * (1 - blend) + ((pt[1] - elbow[1]) * 0.54 + 14) * blend,
            0,
          );
          const underside = smooth((pt[1] - elbow[1]) / r);
          const light = 0.91 - 0.19 * Math.max(0, c) * flex - 0.26 * underside * flex;
          this.point(pt, u, v, ringLight(s, c) * light, pt[2]);
        });
      }
      for (const [t, r] of lower) {
        const ridgeHeight = ridge(t - 48, 43) * (7 - 3 * p.open);
        this.ring(false, this.limbCircle, ([s, c]) => {
          const radius = r + ridgeHeight * smooth(0.58 + side * s);
          const pt = forearmAt(s * radius, t, c * radius);
          const [u, v] = bindLower(s * r * 0.74, t * 0.81 + 2, 0);
          this.point(
            pt,
            u + side * 10 * smooth((t - 10) / 105),
            v,
            ringLight(s, c) *
              (0.79 + 0.21 * smooth((t + 10) / 65) - 0.37 * smooth((t - 67) / 20)),
            pt[2] - c * r * smooth((t - 30) / 92),
          );
        });
      }
      this.lightLimb(armStart, 0.32);
      const cuff = this.used;
      const windings = this.thumbnail ? smallWraps : wraps;
      for (const layer of windings) {
        const [t, r, shade] = layer;
        const phase = smooth((t - 78) / 110);
        const turn = twist * (0.18 + 0.48 * phase);
        const co = Math.cos(turn),
          si = Math.sin(turn);
        this.ring(layer === windings[0], this.limbCircle, ([s, c]) => {
          const x = (s * co + c * si) * r;
          const z = (c * co - s * si) * r;
          const overlap = side * s * 9 * Math.cos((t - 87) * 0.043) + 3 * c;
          const pt = forearmAt(x, t + overlap, z);
          const [u, v] = bindLower(s * r * 0.74, t, 0);
          const tex = u + side * 10;
          const edge =
            side < 0 ? 600 + 0.008 * (tex - 141) ** 2 : 594 + 0.007 * (tex - 772) ** 2;
          this.point(
            pt,
            tex,
            Math.max(v, edge),
            ringLight(x / r, z / r) * shade * (1.07 + 0.09 * phase),
            pt[2] - z * smooth((t - 30) / 92),
          );
        });
      }
      this.lightLimb(cuff, 0.29);
      // The two Blender shape keys use identical indices. Reflect the local
      // X axis and winding together for the opposite hand.
      const base = this.used;
      // Move the light into wrist space once. Every finger uses the same
      // orientation and the closed-fist normals stay fixed between poses.
      const lightAt = ([x, y, z]: V) => -0.004 * x - 0.0065 * y + 0.0064 * z;
      const keyX = lightAt(orient(1, 0, 0)),
        keyY = lightAt(orient(0, 1, 0)),
        keyZ = lightAt(orient(0, 0, 1));
      const co = Math.cos(twist * 0.66),
        si = Math.sin(twist * 0.66);
      const handMesh = this.thumbnail && !portrait ? smallHand : hand;
      for (const row of handMesh.vertices) {
        const mix = (i: number) =>
          p.open ? row[i]! + (row[i + 6]! - row[i]!) * p.open : row[i]!;
        const [x, y, z] = roll(mix(0), mix(1), mix(2));
        const pt = forearmAt(x, forearmLength + y, z);
        // Light the curved knuckles from above and keep a soft bounce
        // on the underside of the thumb when the wrist turns over.
        const lambert = keyX * mix(3) + keyY * mix(4) + keyZ * mix(5);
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
          const under = x * co - z * si;
          const [a, b] = bindLower(under * 0.74, y + forearmLength, 0);
          const shade = ringLight(x / 44, z / 44) * 1.03;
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
      for (const face of handMesh.triangles) {
        this.indices[this.count++] = base + face[0]!;
        this.indices[this.count++] = base + face[side < 0 ? 2 : 1]!;
        this.indices[this.count++] = base + face[side < 0 ? 1 : 2]!;
      }
    }
    return this;
  }
}

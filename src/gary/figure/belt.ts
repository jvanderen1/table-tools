import type { skeleton } from "./mesh";
import { add, ridge, section, smooth, type Surface } from "./surface";

// The waist is an oval seen from above. Its top and bottom edges dip
// toward the viewer, following the curve in the painting.
const profile = (x: number) => Math.sqrt(Math.max(0, 1 - ((x - 454) / 182) ** 2));

const leather = [
  [0, -13, 0.58],
  [0, 0, 0.98],
  [0.04, 3, 1.12],
  [0.14, 2, 1],
  [0.84, 1, 1],
  [0.96, 2, 0.94],
  [1, 0, 0.84],
  [1, -18, 0.52],
] as const;

const buckle = [425, 428, 432, 436, 441, 446, 452, 461, 475, 485, 490, 494, 498];
const rows = [
  614, 617, 621, 625, 629, 638, 646, 650, 654, 666, 671, 675, 679, 689, 694, 698, 702,
  706,
];

// The belt has no bending joints. Build these rings once at each level of
// detail, then carry them with the pelvis while the torso and legs turn.
function makeBelt(small: boolean) {
  const around = section(small ? 32 : 64);
  const band = leather.map(([t, r, light]) =>
    around.map(([s, c]) => {
      const facing = Math.max(0, c);
      const fit = (7 - 4 * t) * (1 - facing);
      const x = 454 + (181 + r - fit) * s;
      const y = 586 + 38 * facing + t * (66 + 7 * facing);
      // The tongue rides over the band underneath the keeper.
      const u = 454 + 181 * s - 9 * s ** 9;
      const v = 589 + 35 * facing + t * (65 + 7 * facing);
      const tongue = 11 * ridge(x - 499, 62) * smooth((0.5 - Math.abs(t - 0.5)) / 0.18);
      const shadow = ridge(x - 439, 34) + ridge(x - 543, 23);
      return {
        x,
        y,
        z: (157 + r) * c + tongue,
        u,
        v,
        light: light * (1 - 0.06 * s - 0.17 * (1 - facing) - 0.33 * shadow),
        metal: 0,
      };
    }),
  );
  // A rounded iron frame, two pins and the strap between them share
  // one rigid transform, even as the two trouser legs bend separately.
  const columns = small ? buckle.filter((_, i) => i % 2 === 0) : buckle;
  const frame = rows.map((y) => {
    const corner = Math.max(0, Math.abs(y - 660) - 34);
    const inset = 12 - Math.sqrt(144 - corner * corner);
    return columns.map((col) => {
      const x = col + (inset * (461.5 - col)) / 36.5;
      const rounded = Math.max(0, Math.abs(x - 461.5) - 24.5);
      const border = 12 - Math.hypot(rounded, corner);
      const metal =
        ridge(border - 6, 7) *
        Math.max(smooth((444 - x) / 6), smooth((Math.abs(y - 660) - 27) / 8));
      const pin = ridge(x - 444, 15) * (ridge(y - 650, 6) + ridge(y - 675, 6));
      const z = 157 + 10 * smooth(border / 5) + 6 * metal + 10 * pin;
      const light =
        0.84 +
        0.16 * smooth(border / 4) +
        metal * (0.03 + 0.34 * ridge(y - 619, 5)) +
        0.13 * pin;
      return { x, y, z, u: x, v: y, light, metal };
    });
  });

  // The thick leather keeper loops over the loose end beside the buckle.
  const width = small ? 6 : 10;
  const loop = [0, 0.05, 0.15, 0.44, 0.81, 0.96, 1].map((t) =>
    Array.from({ length: width + 1 }, (_, j) => {
      const f = j / width;
      const x = 518 + 33 * f + 8 * Math.sin(t * 2.13);
      const y = 615 - 4 * f + 85 * t;
      const top = smooth((0.5 - Math.abs(t - 0.5)) / 0.15);
      const bend = smooth((0.5 - Math.abs(f - 0.5)) / 0.25);
      const height = 19 * bend * top;
      return {
        x,
        y,
        z: 155 * profile(x) + height,
        u: x,
        v: y,
        metal: 0,
        light: 0.76 + 0.32 * bend + 0.14 * ridge(f - 0.27, 0.21) - 0.15 * t,
      };
    }),
  );
  return [band, frame, loop];
}
const full = makeBelt(false);
const thumbnail = makeBelt(true);

export function belt(
  mesh: Surface,
  rig: ReturnType<typeof skeleton>,
  small: boolean,
  turn: number,
) {
  const parts = small ? thumbnail : full;
  for (const strip of parts) {
    for (const row of strip) {
      for (const { x, y, z, u, v, light, metal } of row) {
        const point = add(rig.hips, rig.waist(x - 451, y - 637, z));
        const glint = metal ? 0.34 * metal * ridge(x - 436 - turn * 0.31, 6) : 0;
        mesh.point(point, u, v, light + glint, point[2] - z);
      }
      if (row !== strip[0]) mesh.join(row.length, strip === parts[0]);
    }
  }
}

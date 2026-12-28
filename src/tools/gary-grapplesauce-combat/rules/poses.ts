import type { Reaction, Stance } from "./reactions";

// Joint angles are in the plane of the supplied front view, left to right on screen.
// Positive shoulder angles swing the arms out. The elbows bend toward the chest.
const neutral = {
  torso: 0,
  head: 0,
  nod: 0,
  eyes: 0,
  left: 0,
  right: 0,
  elbow: 0,
  otherElbow: 0,
  reach: 1,
};
export type Pose = typeof neutral;
const guard = { left: 6, right: 4, elbow: 131, otherElbow: 138 };
const stances: Record<Stance, Partial<Pose>> = {
  ready: {},
  guard: { ...guard, head: -4 },
  bloodied: { head: 7, nod: 10, torso: 2, eyes: 0.38, elbow: 12 },
  down: { head: 15, nod: 19, eyes: 1, torso: 3, left: -5, right: 3 },
  stone: { eyes: 0.25 },
  sick: { head: -9, nod: 11, torso: -3, eyes: 0.56, otherElbow: 94 },
  dazed: { head: 11, nod: 8, eyes: 0.8, left: 5, right: 4 },
  wary: { ...guard, torso: 2, head: 7, nod: 5 },
  bound: { left: -4, right: -4, elbow: 35, otherElbow: 36, head: -6 },
  charmed: { head: -7, nod: -3 },
  hidden: {},
  blind: { ...guard, eyes: 1 },
  listening: { head: 12, torso: -2, elbow: 8 },
};

type Beat = [number, Partial<Pose>];
// Anticipation, contact, then a softer return to the current condition.
const beats: Record<Reaction, Beat[]> = {
  punch: [
    [0.26, { ...guard, torso: -4, head: 4, nod: 4 }],
    [
      0.46,
      {
        left: 18,
        elbow: 149,
        right: 7,
        otherElbow: 151,
        reach: 1.38,
        torso: 4,
        head: -10,
        nod: 5,
        eyes: 0.42,
      },
    ],
    [0.7, { ...guard, torso: 2, head: -3 }],
  ],
  brace: [
    [0.33, { ...guard, nod: 13, eyes: 0.6 }],
    [0.66, { ...guard, nod: 7 }],
  ],
  grapple: [
    [0.28, { left: 17, right: 17, elbow: 80, otherElbow: 85, head: 4 }],
    [
      0.58,
      { left: -7, right: -8, elbow: 58, otherElbow: 97, nod: 11, eyes: 0.45, head: -7 },
    ],
  ],
  hurt: [
    [0.17, { torso: 6, head: 14, nod: -6, eyes: 1, left: 13, right: 1, elbow: 8 }],
    [0.46, { torso: -2, head: -6, nod: 12, eyes: 0.75, elbow: 87, otherElbow: 43 }],
    [0.71, { head: 4, nod: 5, eyes: 0.25, elbow: 61 }],
  ],
  recover: [
    [0.22, { nod: 11, eyes: 1, head: 4 }],
    [0.62, { nod: -12, eyes: 0.13, left: 12, right: 12, elbow: 9, otherElbow: 9 }],
  ],
  rally: [
    [0.25, { head: 5, nod: 8, eyes: 0.45, elbow: 67, otherElbow: 65 }],
    [0.57, { left: 16, right: 16, elbow: 166, otherElbow: 166, nod: -7 }],
  ],
  stagger: [
    [0.2, { head: -13, torso: -4, nod: 9, eyes: 1 }],
    [0.46, { head: 14, torso: 4, nod: -3, eyes: 0.5 }],
    [0.72, { head: -7, torso: -2, nod: 6, eyes: 0.6 }],
  ],
  fall: [
    [0.25, { head: -7, torso: -3, nod: -3, eyes: 0.6 }],
    [0.63, { head: 17, torso: 4, nod: 22, eyes: 1 }],
  ],
  miss: [
    [0.3, { ...guard, torso: 5, head: 8 }],
    [0.58, { ...guard, torso: -5, head: -10, nod: 5 }],
  ],
};

export function poseAt(stance: Stance, action: Reaction | null, t: number): Pose {
  const rest = { ...neutral, ...stances[stance] };
  if (!action || t >= 1 || t <= 0) return rest;
  let from = rest;
  let start = 0;
  const frames: Beat[] = [...beats[action], [1, rest]];
  for (const [end, target] of frames) {
    const to = { ...neutral, ...target };
    if (t <= end) {
      const u = (t - start) / (end - start);
      const mix = u * u * (3 - 2 * u);
      const result = { ...from };
      for (const name of Object.keys(from) as (keyof Pose)[])
        result[name] += (to[name] - from[name]) * mix;
      return result;
    }
    start = end;
    from = to;
  }
  return rest;
}

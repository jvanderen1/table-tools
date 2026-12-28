import type { Reaction, Stance } from "./reactions";

// Film the boxer facing the viewer. Angles use degrees, displacements use
// pixels on the 896 × 1200 reference. Left and right are screen directions.
const neutral = {
  shift: 0,
  drop: 0,
  hips: 0,
  turn: 0,
  lean: 0,
  bank: 0,
  head: 0,
  gaze: 0,
  nod: 0,
  eyes: 0,
  tension: 0,
  left: 24,
  lift: 0,
  cross: 13,
  curl: 0,
  right: 24,
  farLift: 0,
  farCross: 13,
  farCurl: 0,
};
export type Pose = typeof neutral;
const guard = {
  left: 12,
  lift: 19,
  cross: -26,
  curl: 148,
  right: 10,
  farLift: 15,
  farCross: -22,
  farCurl: 156,
  drop: 17,
  lean: 7,
  nod: 5,
  turn: 6,
  tension: 0.5,
};
const stances: Record<Stance, Partial<Pose>> = {
  ready: {},
  guard,
  bloodied: {
    head: 6,
    bank: 3,
    lean: 6,
    nod: 9,
    eyes: 0.34,
    drop: 17,
    shift: 22,
    lift: -7,
    curl: 16,
    tension: 0.5,
  },
  down: {
    head: 16,
    nod: 23,
    eyes: 1,
    bank: 7,
    drop: 62,
    shift: -21,
    lean: 9,
    left: 15,
    right: 13,
    cross: 5,
    farCross: 5,
  },
  stone: { eyes: 0.17 },
  sick: {
    head: -10,
    turn: -8,
    nod: 12,
    lean: 7,
    eyes: 0.56,
    right: 13,
    farLift: 12,
    farCross: -49,
    farCurl: 112,
  },
  dazed: {
    head: 13,
    bank: 3,
    turn: 7,
    gaze: -6,
    nod: 7,
    eyes: 0.79,
    drop: 21,
    shift: -14,
    left: 29,
    right: 13,
    farCurl: 19,
  },
  wary: { ...guard, turn: 16, head: 5, gaze: -15, bank: 3, shift: -16 },
  bound: {
    left: 7,
    right: 7,
    lift: 8,
    farLift: 10,
    cross: -31,
    farCross: -29,
    curl: 61,
    farCurl: 59,
    head: -8,
    tension: 0.8,
  },
  charmed: { head: -8, nod: -3, gaze: 8, tension: -0.6 },
  hidden: {},
  blind: { ...guard, eyes: 1, nod: -3, farCurl: 137 },
  listening: { head: 14, gaze: 14, bank: -3, curl: 12 },
};

export const timing: Record<Reaction, { ms: number; peak: number }> = {
  punch: { ms: 1080, peak: 0.445 },
  grapple: { ms: 1260, peak: 0.61 },
  rally: { ms: 1410, peak: 0.55 },
  hurt: { ms: 940, peak: 0.175 },
  recover: { ms: 1460, peak: 0.57 },
  stagger: { ms: 1150, peak: 0.42 },
  brace: { ms: 890, peak: 0.39 },
  fall: { ms: 1200, peak: 0.63 },
  miss: { ms: 1100, peak: 0.49 },
};

type Beat = [number, Partial<Pose>];
const load = {
  ...guard,
  hips: 12,
  shift: -43,
  drop: 42,
  turn: 25,
  bank: -6,
  lean: 11,
  gaze: -6,
  head: 6,
  lift: 0,
  left: 21,
  curl: 139,
  farLift: 33,
  farCurl: 140,
  eyes: 0.15,
};
const extend = {
  ...guard,
  hips: -16,
  shift: 34,
  turn: -35,
  lean: 12,
  bank: 2,
  drop: 26,
  head: 4,
  gaze: 12,
  nod: 8,
  tension: 1,
  left: 9,
  lift: 94,
  cross: -11,
  curl: 108,
  right: 18,
  farLift: 30,
  farCross: -11,
  farCurl: 162,
};
// prettier-ignore
const beats:Record<Reaction,Beat[]>={
  punch:[
    [.17,{...guard,turn:14,shift:-21,drop:22,curl:108,farCurl:128,nod:9}],
    [.30,load],
    [.395,{...extend,shift:19,turn:-21,bank:-4,left:24,lift:59,cross:-16,curl:124,eyes:.13}],
    [.445,extend],
    [.54,{...extend,shift:41,hips:-10,turn:-26,drop:36,head:-4,nod:12,lift:51,cross:-19,curl:132,left:24,eyes:.3}],
    [.70,{...guard,shift:9,drop:27,bank:2,head:-4,turn:-4,eyes:.05}],
    [.91,{shift:-4,nod:-2,head:2,curl:14,farCurl:28,farLift:-6,lift:-5}]
  ],
  miss:[
    [.29,load],
    [.43,{...extend,cross:-8,curl:105,shift:45}],
    [.54,{...extend,shift:60,turn:-39,bank:7,left:4,lift:55,cross:-26,curl:80,lean:16,nod:17,drop:44,head:-9}],
    [.74,{...guard,turn:-7,head:6,shift:21,drop:29,lean:6,eyes:.51}]
  ],
  brace:[
    [.23,{...guard,turn:12,drop:24,nod:14,head:6}],
    [.4,{...guard,lift:41,farLift:34,cross:-32,farCross:-34,turn:13,drop:43,nod:18,eyes:.85,head:-4,tension:1}],
    [.66,{...guard,shift:13,turn:9,lean:4,nod:7,bank:-3}]
  ],
  grapple:[
    [.2,{left:35,right:32,lift:32,farLift:26,cross:-8,farCross:-12,curl:85,farCurl:94,lean:6,shift:-18,hips:9,drop:34,turn:13,nod:7}],
    [.37,{left:39,right:34,lift:58,farLift:53,cross:-23,farCross:-16,curl:98,farCurl:116,shift:9,drop:54,lean:14,turn:-7,nod:5,head:-6,tension:.6}],
    [.61,{left:8,right:9,lift:12,farLift:16,cross:-60,farCross:-53,curl:88,farCurl:129,turn:-17,hips:-10,shift:28,nod:12,head:-8,lean:6,eyes:.45,drop:22,tension:1}],
    [.77,{...guard,turn:-6,shift:16,drop:11,cross:-41,curl:112,farCross:-45,farCurl:131,gaze:9,nod:2}]
  ],
  hurt:[
    [.095,{bank:4,turn:9,head:6,gaze:11,nod:-8,eyes:.95,shift:6,drop:5,farCross:5,tension:.91}],
    [.175,{bank:7,turn:23,head:14,gaze:27,nod:-14,lean:-5,eyes:1,shift:21,drop:24,left:32,lift:14,curl:38,farCurl:20,farLift:-11,farCross:1,tension:1}],
    [.37,{bank:2,turn:11,head:7,nod:9,eyes:.7,shift:43,drop:51,lean:4,left:24,lift:6,cross:-29,curl:105,right:21,farCurl:50,farCross:-9,tension:.8}],
    [.57,{bank:-3,turn:-6,head:-5,gaze:-7,nod:16,lean:8,shift:22,drop:32,eyes:.31,cross:-42,lift:18,curl:134,farCurl:80,farCross:-13}],
    [.81,{shift:-6,head:2,nod:-2,drop:5,curl:45,farCurl:27,lift:-6}]
  ],
  recover:[
    [.23,{drop:23,lean:8,bank:-2,nod:14,gaze:-7,head:5,eyes:1,shift:-6,curl:27,farCurl:18}],
    [.45,{drop:7,lean:-1,nod:-4,eyes:.64,lift:3,farLift:4,left:28,right:28,curl:9,farCurl:17}],
    [.60,{nod:-12,head:-3,eyes:.05,shift:4,lean:-4,left:31,right:30,cross:15,farCross:19,curl:-5,tension:-.42}],
    [.82,{head:2,gaze:5,lean:1,nod:2,lift:2,farLift:-2}]
  ],
  rally:[
    [.22,{...guard,turn:9,drop:36,lean:11,nod:12,curl:105,farCurl:97,head:4}],
    [.43,{left:58,right:54,lift:8,farLift:8,cross:-22,farCross:-15,curl:147,farCurl:139,nod:-3,turn:4,eyes:.21,drop:6}],
    [.56,{left:63,right:63,lift:6,farLift:9,cross:-13,farCross:-12,curl:163,farCurl:158,nod:-10,head:-4,gaze:7,lean:-3,tension:1}],
    [.68,{left:59,right:61,lift:9,farLift:8,cross:-16,farCross:-18,curl:161,farCurl:161,nod:-5,head:-1,tension:.8}],
    [.87,{left:28,right:26,lift:2,farLift:5,cross:-11,farCross:-6,curl:60,farCurl:70,drop:8,nod:5}]
  ],
  stagger:[
    [.14,{turn:-14,shift:-15,bank:-4,head:-13,nod:7,eyes:1,gaze:-16,lift:5,farLift:9}],
    [.43,{turn:16,bank:7,shift:27,drop:31,head:14,gaze:14,nod:-6,eyes:.48,left:29,right:17,curl:25,farCurl:32,farCross:3}],
    [.74,{turn:-8,bank:-3,shift:-18,head:-9,gaze:-4,nod:11,eyes:.74,left:16,right:26,farCurl:18}]
  ],
  fall:[
    [.18,{turn:-9,bank:-4,shift:-15,head:-8,nod:-7,eyes:.67,drop:13}],
    [.5,{turn:7,shift:9,bank:3,head:9,nod:11,eyes:1,drop:51,left:30,right:29,curl:28,farCurl:21,farCross:0}],
    [.66,{turn:12,bank:9,head:19,nod:26,shift:21,drop:81,lean:13,eyes:1,left:19,right:11,lift:-12,farLift:-8}],
    [.83,{...stances.down,drop:55,head:12,nod:17}]
  ]
};

// Alternate lead hands by reversing joint angles. The artwork and the
// incoming and outgoing stances keep their original orientation.
function swapLead(track: Beat[]): Beat[] {
  return track.map(([time, pose]) => {
    const f = { ...neutral, ...pose };
    return [
      time,
      {
        ...f,
        shift: -f.shift,
        hips: -f.hips,
        turn: -f.turn,
        bank: -f.bank,
        head: -f.head,
        gaze: -f.gaze,
        left: f.right,
        lift: f.farLift,
        curl: f.farCurl,
        cross: f.farCross,
        right: f.left,
        farLift: f.lift,
        farCurl: f.curl,
        farCross: f.cross,
      },
    ];
  });
}
const alternate = { punch: swapLead(beats.punch), miss: swapLead(beats.miss) };

// Cubic Hermite interpolation with slope limiting. Carry velocity through
// intermediate keys but brake at a change of direction, especially at contact.
function velocity(a: number, b: number) {
  return a * b > 0 ? (2 * a * b) / (a + b) : 0;
}
const joints = Object.keys(neutral) as (keyof Pose)[];
export function poseAt(
  stance: Stance,
  action: Reaction | null,
  t: number,
  from?: Pose,
  otherHand = false,
): Pose {
  const rest = { ...neutral, ...stances[stance] };
  if (!action || t >= 1) return rest;
  const startPose = from ?? rest;
  if (t <= 0) return startPose;
  const keys =
    otherHand && (action === "punch" || action === "miss")
      ? alternate[action]
      : beats[action];
  const track: Beat[] = [[0, startPose], ...keys, [1, rest]];
  const result = { ...neutral };
  for (const joint of joints) {
    // Lead with the pelvis. The shoulder, fist and chin follow separately.
    const offset =
      joint === "hips" || joint === "shift"
        ? -0.035
        : joint === "turn"
          ? -0.018
          : joint === "head" || joint === "gaze" || joint === "nod"
            ? 0.021
            : joint === "farCurl"
              ? 0.012
              : 0;
    const time = t - offset * 4 * t * (1 - t);
    let i = 1;
    while (i < track.length - 1 && track[i]![0] < time) i++;
    const [start, p] = track[i - 1]!;
    const [end, q] = track[i]!;
    const first = p[joint] ?? neutral[joint],
      last = q[joint] ?? neutral[joint];
    const dt = end - start;
    const u = (time - start) / dt,
      slope = (last - first) / dt;
    const prev = track[i - 2],
      next = track[i + 1];
    const m = prev
      ? velocity((first - (prev[1][joint] ?? neutral[joint])) / (start - prev[0]), slope)
      : 0;
    const n = next
      ? velocity(((next[1][joint] ?? neutral[joint]) - last) / (next[0] - end), slope)
      : 0;
    result[joint] =
      first +
      (last - first) * u * u * (3 - 2 * u) +
      dt * u * (1 - u) * ((1 - u) * m - u * n);
  }
  return result;
}

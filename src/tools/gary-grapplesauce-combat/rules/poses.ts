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
  open: 0,
  towel: 0,
  jaw: 0,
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
  left: 7,
  lift: 35,
  cross: -23,
  curl: 152,
  right: 5,
  farLift: 39,
  farCross: -21,
  farCurl: 158,
  drop: 17,
  lean: 7,
  nod: 5,
  turn: 6,
  tension: 0.5,
};
const stances: Record<Stance, Partial<Pose>> = {
  // Hold a little weight over the rear foot between gestures. No idle loop.
  ready: {
    turn: -7,
    hips: -3,
    bank: 1,
    shift: 11,
    drop: 7,
    head: -2,
    gaze: 3,
    left: 19,
    lift: 8,
    cross: 4,
    curl: 19,
    right: 21,
    farLift: -2,
    farCross: 10,
    farCurl: 7,
  },
  guard,
  bloodied: {
    head: 6,
    bank: 3,
    lean: 6,
    nod: 9,
    eyes: 0.34,
    jaw: 0.21,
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
    open: 0.56,
    jaw: 0.48,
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
    jaw: 0.43,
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
  punch: { ms: 1150, peak: 0.458 },
  grapple: { ms: 1260, peak: 0.37 },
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
  towel: 12,
  hips: 16,
  shift: -54,
  drop: 56,
  turn: 28,
  bank: -7,
  lean: 13,
  gaze: -11,
  head: 7,
  nod: 9,
  lift: 21,
  left: 14,
  cross: -21,
  curl: 143,
  right: 5,
  farLift: 47,
  farCross: -13,
  farCurl: 156,
  eyes: 0.18,
};
const extend = {
  ...guard,
  towel: -33,
  jaw: 0.53,
  hips: -21,
  shift: 38,
  turn: -38,
  lean: 14,
  bank: 6,
  drop: 22,
  head: -4,
  gaze: 9,
  nod: 9,
  tension: 1,
  left: 3,
  lift: 97,
  cross: -8,
  curl: 107,
  right: 4,
  farLift: 51,
  farCross: -17,
  farCurl: 158,
};
// prettier-ignore
const beats:Record<Reaction,Beat[]>={
  punch:[
    [.155,{...guard,turn:11,shift:-13,drop:21,lift:20,curl:89,farCurl:111,nod:8}],
    [.285,load],
    [.365,{...load,towel:5,hips:-13,turn:2,bank:-2,shift:-8,drop:44,lift:45,curl:139,left:17,farLift:48,farCross:-18,nod:10}],
    [.416,{...extend,towel:-18,shift:29,turn:-29,bank:3,left:12,lift:72,cross:-15,curl:121,eyes:.18}],
    [.458,extend],
    [.494,{...extend,towel:-38,shift:47,turn:-37,lift:94,curl:109,lean:16,drop:28,head:-6,eyes:.17}],
    [.60,{...guard,towel:12,shift:33,turn:-17,hips:-10,drop:44,lean:12,bank:4,lift:47,curl:143,farLift:48,nod:12,gaze:6,head:-3,eyes:.36}],
    [.707,{...guard,towel:19,shift:3,drop:26,bank:1,head:2,turn:3,eyes:.04}],
    [.86,{shift:-5,towel:-8,turn:4,nod:-2,head:2,curl:40,farCurl:65,farLift:3,lift:2}]
  ],
  miss:[
    [.29,load],
    [.43,{...extend,cross:-14,curl:103,shift:44}],
    [.54,{...extend,towel:-42,shift:64,turn:-46,bank:10,left:3,lift:69,cross:-32,curl:91,lean:19,nod:17,drop:60,head:-9}],
    [.74,{...guard,turn:-7,head:6,shift:21,drop:29,lean:6,eyes:.51}]
  ],
  brace:[
    [.23,{...guard,turn:12,drop:24,nod:14,head:6}],
    [.4,{...guard,lift:41,farLift:34,cross:-32,farCross:-34,turn:13,drop:43,nod:18,eyes:.85,head:-4,tension:1}],
    [.66,{...guard,shift:13,turn:9,lean:4,nod:7,bank:-3}]
  ],
  grapple:[
    [.2,{open:.73,left:35,right:32,lift:32,farLift:26,cross:-8,farCross:-12,curl:85,farCurl:94,lean:6,shift:-18,hips:9,drop:34,turn:13,nod:7}],
    [.37,{open:1,towel:-13,left:17,right:19,lift:74,farLift:68,cross:-22,farCross:-17,curl:111,farCurl:122,shift:9,drop:67,lean:14,turn:-7,nod:5,head:-6,tension:.6}],
    [.48,{open:.52,towel:-19,jaw:.48,left:12,right:13,lift:63,farLift:48,cross:-38,farCross:-47,curl:98,farCurl:132,shift:32,drop:59,lean:12,turn:-13,nod:9,tension:1}],
    [.61,{towel:11,jaw:.31,left:5,right:5,lift:22,farLift:29,cross:-66,farCross:-58,curl:105,farCurl:141,turn:-17,hips:-10,shift:28,nod:12,head:-8,lean:6,eyes:.45,drop:22,tension:1}],
    [.77,{...guard,towel:-6,turn:-6,shift:16,drop:11,cross:-41,curl:112,farCross:-45,farCurl:131,gaze:9,nod:2}]
  ],
  hurt:[
    [.095,{jaw:.42,bank:4,turn:9,head:6,gaze:11,nod:-8,eyes:.95,shift:6,drop:5,farCross:5,tension:.91}],
    [.175,{jaw:1,towel:24,bank:7,turn:23,head:14,gaze:27,nod:-14,lean:-5,eyes:1,shift:21,drop:24,left:32,lift:14,curl:38,farCurl:20,farLift:-11,farCross:1,tension:1}],
    [.37,{jaw:.76,towel:-17,bank:2,turn:11,head:7,nod:9,eyes:.7,shift:43,drop:51,lean:4,left:24,lift:6,cross:-29,curl:105,right:21,farCurl:50,farCross:-9,tension:.8}],
    [.57,{jaw:.3,towel:12,bank:-3,turn:-6,head:-5,gaze:-7,nod:16,lean:8,shift:22,drop:32,eyes:.31,cross:-42,lift:18,curl:134,farCurl:80,farCross:-13}],
    [.81,{shift:-6,head:2,nod:-2,drop:5,curl:45,farCurl:27,lift:-6}]
  ],
  recover:[
    [.23,{jaw:.31,drop:23,lean:8,bank:-2,nod:14,gaze:-7,head:5,eyes:1,shift:-6,curl:27,farCurl:18}],
    [.45,{jaw:.56,drop:7,lean:-1,nod:-4,eyes:.64,lift:3,farLift:4,left:28,right:28,curl:9,farCurl:17}],
    [.60,{jaw:.28,nod:-12,head:-3,eyes:.05,shift:4,lean:-4,left:31,right:30,cross:15,farCross:19,curl:-5,tension:-.42}],
    [.82,{head:2,gaze:5,lean:1,nod:2,lift:2,farLift:-2}]
  ],
  rally:[
    [.22,{...guard,turn:9,drop:36,lean:11,nod:12,curl:105,farCurl:97,head:4}],
    [.43,{left:58,right:54,lift:8,farLift:8,cross:-22,farCross:-15,curl:147,farCurl:139,nod:-3,turn:4,eyes:.21,drop:6}],
    [.56,{jaw:.84,left:66,right:64,lift:9,farLift:14,cross:-13,farCross:-12,curl:163,farCurl:158,nod:-10,head:-4,gaze:7,lean:-3,tension:1}],
    [.68,{jaw:.64,left:62,right:63,lift:10,farLift:12,cross:-16,farCross:-18,curl:161,farCurl:161,nod:-5,head:-1,tension:.8}],
    [.87,{left:28,right:26,lift:2,farLift:5,cross:-11,farCross:-6,curl:60,farCurl:70,drop:8,nod:5}]
  ],
  stagger:[
    [.14,{jaw:.4,towel:-9,turn:-14,shift:-15,bank:-4,head:-13,nod:7,eyes:1,gaze:-16,lift:5,farLift:9}],
    [.43,{jaw:.68,towel:14,turn:16,bank:7,shift:27,drop:31,head:14,gaze:14,nod:-6,eyes:.48,left:29,right:17,curl:25,farCurl:32,farCross:3}],
    [.74,{jaw:.54,towel:-8,turn:-8,bank:-3,shift:-18,head:-9,gaze:-4,nod:11,eyes:.74,left:16,right:26,farCurl:18}]
  ],
  fall:[
    [.18,{turn:-9,bank:-4,shift:-15,head:-8,nod:-7,eyes:.67,drop:13}],
    [.5,{turn:7,shift:9,bank:3,head:9,nod:11,eyes:1,drop:51,left:30,right:29,curl:28,farCurl:21,farCross:0}],
    [.66,{open:.68,jaw:.73,towel:-12,turn:12,bank:9,head:19,nod:26,shift:21,drop:81,lean:13,eyes:1,left:19,right:11,lift:-12,farLift:-8}],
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
        towel: -f.towel,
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
            : joint === "towel"
              ? 0.048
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

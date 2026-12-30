import type { GaryCondition, Reaction, Stance } from "./reactions";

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
  // Rib expansion, lateral eye travel and independent facial muscles.
  breath: 0,
  look: 0,
  brow: 0,
  squint: 0,
  smile: 0,
  kneel: 0,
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
  // Stagger the guard. Gary's left (screen right) stays higher, with the
  // elbow tucked and the fist near his shoulder.
  ready: {
    turn: -9,
    hips: -5,
    bank: 2,
    shift: 12,
    drop: 13,
    nod: 4,
    head: -2,
    gaze: 3,
    left: 10,
    lift: 15,
    cross: -14,
    curl: 109,
    right: 12,
    farLift: 23,
    farCross: -10,
    farCurl: 136,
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
    squint: 0.51,
    brow: -0.46,
    farLift: 15,
    farCross: -38,
    farCurl: 98,
  },
  exhausted: {
    head: -9,
    shift: -12,
    left: 14,
    right: 15,
    nod: 6,
    bank: -5,
    curl: 8,
    farCurl: 14,
  },
  prone: {
    drop: 178,
    kneel: 1,
    lean: 29,
    nod: 19,
    head: -9,
    turn: -12,
    bank: -5,
    shift: 9,
    left: 10,
    lift: -7,
    cross: 0,
    curl: -8,
    right: 14,
    farLift: -4,
    farCross: 0,
    farCurl: -6,
    open: 0.87,
    tension: 0.65,
  },
  incapacitated: {
    drop: 57,
    nod: 16,
    head: -12,
    eyes: 0.66,
    jaw: 0.36,
    lean: 14,
    bank: -7,
    left: 16,
    right: 12,
    cross: 3,
    open: 0.66,
  },
  paralyzed: {
    drop: 9,
    head: -6,
    nod: -2,
    tension: -0.63,
    jaw: 0.21,
    left: 16,
    curl: 63,
    farCurl: 14,
    open: 0.41,
  },
  grappled: {
    ...guard,
    shift: -42,
    bank: 7,
    lean: -4,
    turn: -16,
    gaze: -18,
    head: 4,
    lift: 34,
    curl: 96,
    cross: -53,
    farLift: 52,
    farCross: -37,
    farCurl: 109,
    jaw: 0.32,
    tension: 0.82,
  },
  down: {
    head: 16,
    nod: 23,
    eyes: 1,
    open: 0.56,
    jaw: 0.48,
    bank: 7,
    drop: 184,
    kneel: 1,
    shift: -21,
    lean: 23,
    left: 15,
    right: 13,
    cross: 3,
    farCross: 0,
    curl: 22,
    farCurl: 9,
  },
  dead: {
    drop: 262,
    kneel: 1,
    lean: 31,
    bank: -10,
    shift: 22,
    turn: -6,
    nod: 43,
    head: -22,
    gaze: 9,
    eyes: 1,
    jaw: 0.62,
    open: 0.84,
    left: 11,
    right: 10,
    lift: -1,
    farLift: -3,
    curl: -38,
    farCurl: -9,
    cross: -2,
    farCross: 2,
    tension: -0.38,
  },
  stone: { eyes: 0.17 },
  sick: {
    head: -10,
    turn: -8,
    nod: 12,
    lean: 7,
    eyes: 0.56,
    right: 13,
    farLift: 32,
    farCross: -50,
    farCurl: 81,
    open: 0.67,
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
    left: 26,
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
  charmed: {
    head: -8,
    nod: -3,
    gaze: 8,
    tension: -0.6,
    smile: 0.93,
    brow: 0.8,
    right: 20,
  },
  hidden: { right: 19, left: 21, gaze: -7, nod: 4, turn: -8 },
  blind: { ...guard, eyes: 1, nod: -3, farCurl: 137 },
  listening: { head: 14, gaze: 14, bank: -3, curl: 12, brow: 0.91, look: -0.7, left: 19 },
};

export const timing: Record<Reaction, { ms: number; peak: number }> = {
  settle: { ms: 560, peak: 0.54 },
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
  brow: -0.65,
  squint: 0.29,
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
  lift: 35,
  left: 18,
  cross: -21,
  curl: 134,
  right: 5,
  farLift: 47,
  farCross: -13,
  farCurl: 156,
  eyes: 0.18,
};
const extend = {
  ...guard,
  brow: -0.85,
  squint: 0.56,
  smile: -0.38,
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
  right: 16,
  farLift: 61,
  farCross: -15,
  farCurl: 139,
};
// prettier-ignore
const beats:Record<Reaction,Beat[]>={
  settle:[],
  punch:[
    [.155,{...guard,turn:11,shift:-13,drop:21,lift:31,left:11,curl:119,farCurl:121,nod:8}],
    [.285,load],
    [.365,{...load,towel:5,hips:-13,turn:2,bank:-2,shift:-8,drop:44,lift:45,curl:139,left:17,farLift:48,farCross:-18,nod:10}],
    [.416,{...extend,towel:-18,shift:29,turn:-29,bank:3,left:12,lift:72,cross:-15,curl:121,eyes:.18}],
    [.458,extend],
    [.494,{...extend,towel:-38,shift:47,turn:-37,lift:94,curl:109,lean:16,drop:28,head:-6,eyes:.17}],
    [.60,{...guard,towel:12,shift:33,turn:-17,hips:-10,drop:44,lean:12,bank:4,lift:47,curl:143,farLift:51,right:9,farCurl:147,nod:12,gaze:6,head:-3,eyes:.36}],
    [.707,{...guard,towel:19,shift:3,drop:26,bank:1,head:2,turn:3,eyes:.04}]
  ],
  miss:[
    [.29,load],
    [.43,{...extend,cross:-14,curl:103,shift:44}],
    [.54,{...extend,look:1,brow:1,smile:-.72,jaw:.76,towel:-42,shift:64,turn:-46,bank:10,left:3,farLift:66,farCross:-11,farCurl:135,lift:69,cross:-32,curl:91,lean:19,nod:17,drop:60,head:-9}],
    [.74,{...guard,farLift:46,farCurl:148,right:8,turn:-7,head:6,shift:21,drop:29,lean:6,eyes:.51}]
  ],
  brace:[
    [.23,{...guard,turn:12,drop:24,nod:14,head:6}],
    [.4,{...guard,smile:-.87,squint:-.68,lift:41,farLift:34,cross:-32,farCross:-34,turn:13,drop:43,nod:18,eyes:.85,head:-4,tension:1}],
    [.66,{...guard,shift:13,turn:9,lean:4,nod:7,bank:-3}]
  ],
  grapple:[
    [.2,{open:.73,left:35,right:32,lift:32,farLift:26,cross:-8,farCross:-12,curl:85,farCurl:94,lean:6,shift:-18,hips:9,drop:34,turn:13,nod:7}],
    [.37,{open:1,brow:.93,smile:.58,look:.47,towel:-13,left:17,right:19,lift:74,farLift:68,cross:-22,farCross:-17,curl:111,farCurl:122,shift:9,drop:67,lean:14,turn:-7,nod:5,head:-6,tension:.6}],
    [.48,{open:.52,brow:.78,squint:-.47,smile:.32,towel:-19,jaw:.48,left:12,right:13,lift:63,farLift:58,cross:-38,farCross:-44,curl:98,farCurl:124,shift:32,drop:59,lean:12,turn:-13,nod:9,tension:1}],
    [.61,{towel:11,brow:-.77,smile:-.74,jaw:.31,left:3,right:2,lift:41,farLift:55,cross:-56,farCross:-37,curl:96,farCurl:109,turn:-17,hips:-10,shift:28,nod:12,head:-8,lean:6,eyes:.45,drop:22,tension:1}],
    [.77,{...guard,towel:-6,turn:-6,shift:16,drop:11,cross:-41,curl:112,farLift:47,farCross:-39,farCurl:124,gaze:9,nod:2}]
  ],
  hurt:[
    [.095,{jaw:.42,bank:4,turn:9,head:6,gaze:11,nod:-8,eyes:.95,shift:6,drop:5,left:16,cross:-17,curl:106,lift:13,right:13,farLift:20,farCurl:127,farCross:-13,tension:.91}],
    [.175,{jaw:1,brow:-.96,smile:-.96,towel:24,bank:7,turn:23,head:14,gaze:27,nod:-14,lean:-5,eyes:1,shift:21,drop:24,left:27,lift:14,cross:-11,curl:81,right:20,farCurl:108,farLift:8,farCross:-9,tension:1}],
    [.37,{jaw:.76,squint:.91,brow:-.72,smile:-.81,towel:-17,bank:2,turn:11,head:7,nod:9,eyes:.7,shift:43,drop:51,lean:4,left:24,lift:6,cross:-29,curl:105,right:18,farLift:10,farCurl:87,farCross:-21,tension:.8}],
    [.57,{jaw:.3,squint:.73,smile:-.42,towel:12,bank:-3,turn:-6,head:-5,gaze:-7,nod:16,lean:8,shift:22,drop:32,eyes:.31,cross:-42,lift:18,curl:134,right:8,farLift:21,farCurl:118,farCross:-28}],
    [.81,{shift:-6,head:2,nod:-2,drop:5,cross:-26,curl:103,right:10,farLift:18,farCurl:125,farCross:-17,lift:9}]
  ],
  recover:[
    [.23,{jaw:.31,drop:23,lean:8,bank:-2,nod:14,gaze:-7,head:5,eyes:1,shift:-6,curl:27,farCurl:18}],
    [.45,{jaw:.56,breath:.77,drop:7,lean:-1,nod:-4,eyes:.64,lift:3,farLift:4,left:28,right:28,curl:9,farCurl:17}],
    [.60,{jaw:.28,breath:1.13,smile:.72,nod:-12,head:-3,eyes:.05,shift:4,lean:-4,left:31,right:30,cross:15,farCross:19,curl:-5,tension:-.42}],
    [.82,{breath:.26,brow:.55,smile:.93,head:2,gaze:5,lean:1,nod:2,lift:7,curl:56,cross:-5,right:16,farCurl:71,farCross:-7,farLift:9}]
  ],
  rally:[
    [.22,{...guard,turn:9,drop:36,lean:11,nod:12,curl:105,farCurl:97,head:4}],
    [.43,{breath:.9,brow:.92,smile:1,left:58,right:54,lift:8,farLift:8,cross:-22,farCross:-15,curl:147,farCurl:139,nod:-3,turn:4,eyes:.21,drop:6}],
    [.56,{jaw:.84,smile:1,brow:.88,breath:1,left:66,right:64,lift:9,farLift:14,cross:-13,farCross:-12,curl:163,farCurl:158,nod:-10,head:-4,gaze:7,lean:-3,tension:1}],
    [.68,{jaw:.64,smile:.8,brow:-.3,breath:.54,left:62,right:63,lift:10,farLift:12,cross:-16,farCross:-18,curl:161,farCurl:161,nod:-5,head:-1,tension:.8}],
    [.87,{left:28,right:26,lift:13,farLift:5,cross:-11,farCross:-9,curl:113,farCurl:117,drop:8,nod:5}]
  ],
  stagger:[
    [.14,{jaw:.4,towel:-9,turn:-14,shift:-15,bank:-4,head:-13,nod:7,eyes:1,gaze:-16,left:13,lift:9,curl:89,cross:-14,right:19,farLift:15,farCurl:108,farCross:-9}],
    [.43,{jaw:.68,brow:1,look:-1,squint:-.81,towel:14,turn:16,bank:7,shift:27,drop:31,head:14,gaze:14,nod:-6,eyes:.48,left:29,right:17,curl:25,farCurl:32,farCross:3}],
    [.74,{jaw:.54,brow:-.68,look:1,towel:-8,turn:-8,bank:-3,shift:-18,head:-9,gaze:-4,nod:11,eyes:.74,left:16,right:26,farCurl:46}]
  ],
  fall:[
    [.18,{turn:-9,bank:-4,shift:-15,head:-8,nod:-7,eyes:.67,drop:13,left:14,curl:81,cross:-7,right:18,farLift:11,farCurl:94,farCross:-5}],
    [.5,{turn:7,shift:9,bank:3,head:9,nod:11,eyes:1,drop:51,left:30,right:29,curl:28,farCurl:21,farCross:0}],
    [.61,{open:.68,jaw:.73,towel:-12,turn:12,bank:9,head:19,nod:26,shift:21,drop:81,lean:13,eyes:1,left:19,right:11,lift:-12,farLift:-8}]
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
        look: -f.look,
        brow: -f.brow,
        squint: -f.squint,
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

// A condition takes hold in the part of the body it affects. Reserve the
// big head snap and spinning stars for the actual Stunned reaction.
function takeStance(stance: Stance, rest: Pose): Beat[] {
  switch (stance) {
    case "stone":
    case "paralyzed":
      return [
        [0.17, { ...rest, jaw: 0.38, nod: -5, brow: 0.6 }],
        [0.44, rest],
      ];
    case "sick":
    case "exhausted":
      return [
        [0.29, { ...rest, breath: 0.82, nod: -3, eyes: 0.82, jaw: 0.65 }],
        [
          0.66,
          {
            ...rest,
            lean: rest.lean + 8,
            nod: rest.nod + 8,
            drop: rest.drop + 13,
            eyes: 1,
            towel: 10,
          },
        ],
      ];
    case "wary":
    case "bound":
    case "grappled":
      return [
        [0.22, { ...guard, head: -9, turn: -11, look: 1, open: 0.49 }],
        [
          0.52,
          {
            ...rest,
            shift: rest.shift - 16,
            bank: rest.bank + 3,
            drop: rest.drop + 24,
            towel: -16,
            tension: 1,
          },
        ],
      ];
    case "blind":
    case "listening":
      return [
        [0.23, { ...rest, gaze: -18, head: -8, eyes: 1, brow: 1 }],
        [0.67, { ...rest, gaze: 21, look: -1 }],
      ];
    case "charmed":
    case "hidden":
      return [[0.52, { ...rest, turn: -13, head: -11, nod: 5, smile: 0.8, eyes: 0.63 }]];
    default:
      return [
        [0.21, { nod: 9, eyes: 0.91, drop: 24 }],
        [0.73, { ...rest, drop: rest.drop + 10, towel: 10 }],
      ];
  }
}

export function canBreathe(stance: Stance) {
  return stance !== "dead" && stance !== "stone" && stance !== "paralyzed";
}

/** Sample elapsed time, never frame count. Breathing starts at the bottom
 * of an exhale so it can pick up seamlessly from the last recovery key. */
export function idlePose(health: GaryCondition, seconds: number): Pose {
  const { stance, bloodied, exhaustion } = health;
  const p = restPose(stance, health);
  if (!canBreathe(stance) || seconds <= 0) return p;
  const asleep = stance === "down";
  const strain = (bloodied ? 0.27 : 0) + exhaustion / 6;
  const cycle = asleep ? 5.3 : 4.15 / (1 + 0.54 * strain);
  const phase = seconds * ((2 * Math.PI) / cycle);
  // A quicker inhale and longer release. The second rhythm keeps the
  // towel, shoulders, hands and head from travelling in lockstep.
  const easeIn = Math.min(1, seconds * 1.5);
  const sway = Math.sin(seconds * 0.83) * easeIn;
  const rise = 0.5 - 0.5 * Math.cos(phase + 0.36 * (1 - Math.cos(phase)));
  p.breath = rise * (asleep ? 0.48 : 1 + 0.5 * strain);
  p.jaw += (0.04 + 0.18 * strain) * p.breath;
  p.nod -= p.breath * (asleep ? 0.9 : 2.2);
  if (asleep) return p;
  p.towel += 3.5 * Math.sin(phase - 0.56) * easeIn;
  p.bank += 0.55 * sway;
  p.shift += sway * (5 + 3 * strain);
  p.turn += 1.74 * sway;
  p.curl += 2.8 * p.breath;
  p.farCurl -= 1.4 * sway;
  p.head += 0.9 * Math.sin(seconds * 1.45) * easeIn;
  if (stance === "dazed") {
    p.bank += 2.8 * sway;
    p.head += 5 * Math.sin(phase);
  }
  if (stance === "blind" || stance === "incapacitated") return p;
  // Eyes find the next opponent just ahead of the chin. Unequal blink
  // intervals and a single double blink break up the breathing cadence.
  const t = seconds % 14.8;
  const glance = (start: number, length: number) =>
    Math.max(0, Math.min(1, (t - start) * 6, (start + length - t) * 3));
  const dart = glance(1.18, 1.65) - glance(7.11, 1.32);
  p.look += 0.91 * dart;
  p.brow += 0.46 * dart;
  p.gaze -= 4.3 * (glance(1.39, 1.81) - glance(7.32, 1.53));
  for (const when of [2.47, 6.96, 7.33, 12.05]) {
    const blink = Math.max(0, 1 - Math.abs(t - when) / (t < when ? 0.12 : 0.21));
    p.eyes += (1 - p.eyes) * Math.min(1, blink * 1.44);
  }
  return p;
}

// Cubic Hermite interpolation with slope limiting. Carry velocity through
// intermediate keys but brake at a change of direction, especially at contact.
function velocity(a: number, b: number) {
  return a * b > 0 ? (2 * a * b) / (a + b) : 0;
}
const joints = Object.keys(neutral) as (keyof Pose)[];
function restPose(stance: Stance, health?: GaryCondition): Pose {
  const rest = { ...neutral, ...stances[stance] };
  if (!health || ["dead", "down", "stone", "paralyzed"].includes(stance)) return rest;
  // Keep fatigue and the injured side visible under another condition.
  const fatigue = health.exhaustion / 5;
  rest.eyes += (1 - rest.eyes) * 0.53 * fatigue;
  rest.jaw += (1 - rest.jaw) * 0.57 * fatigue;
  rest.nod += 14 * fatigue;
  if (!rest.kneel) {
    rest.lean += 10 * fatigue;
    rest.drop += 35 * fatigue;
  }
  rest.open += (1 - rest.open) * 0.6 * fatigue;
  if (health.bloodied && stance !== "bloodied") {
    rest.squint = 0.62;
    rest.head += 4;
    if (!rest.kneel) rest.bank += 2;
  }
  return rest;
}
export function poseAt(
  stance: Stance,
  action: Reaction | null,
  t: number,
  from?: Pose,
  otherHand = false,
  health?: GaryCondition,
  preview = false,
): Pose {
  const rest = restPose(stance, health);
  if (!action || t >= 1) return rest;
  const startPose = from ?? rest;
  if (t <= 0) return startPose;
  let keys =
    action === "stagger" && stance !== "dazed" && health && !preview
      ? takeStance(stance, rest)
      : otherHand && (action === "punch" || action === "miss")
        ? alternate[action]
        : beats[action];
  if (action === "hurt" || action === "fall" || keys === beats.stagger) {
    // A hit can knock an arm down, but shouldn't snap a tired or injured
    // arm up into a fresh guard. Allow a small flinch between stances.
    keys = keys.map(([time, key]) => {
      const flinch = 30 * Math.sin(Math.PI * time);
      const bend = (joint: "curl" | "farCurl") =>
        Math.min(
          key[joint] ?? neutral[joint],
          startPose[joint] * (1 - time) + rest[joint] * time + flinch,
        );
      return [time, { ...key, curl: bend("curl"), farCurl: bend("farCurl") }];
    });
  }
  if (action === "fall" && rest.kneel) {
    // Only release the boots on the way to the floor. The knees land
    // before the head and shoulders finish settling.
    keys = [
      ...keys,
      [
        0.8,
        {
          ...rest,
          kneel: 0.95,
          drop: rest.drop - 12,
          nod: rest.nod - 12,
          lean: rest.lean - 7,
          head: rest.head * 0.5,
          towel: 13,
        },
      ],
    ];
  }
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

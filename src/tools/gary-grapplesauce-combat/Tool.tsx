import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  ArrowLeft,
  Ban,
  BatteryLow,
  BicepsFlexed,
  Backpack,
  BookOpen,
  Brain,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
  Circle,
  CircleCheck,
  CircleDot,
  Coffee,
  Compass,
  Dices,
  Droplet,
  Eraser,
  ExternalLink,
  Eye,
  Flame,
  Footprints,
  Grab,
  Hand,
  Hash,
  Heart,
  HeartCrack,
  HeartPulse,
  Hourglass,
  Info,
  Lightbulb,
  ListOrdered,
  LoaderCircle,
  Lock,
  Minus,
  Moon,
  Pickaxe,
  Plus,
  RotateCcw,
  Undo2,
  ScrollText,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldHalf,
  ShieldOff,
  ShieldPlus,
  Skull,
  Sparkles,
  Star,
  Sword,
  Swords,
  Target,
  Tent,
  Trash2,
  TriangleAlert,
  UserRound,
  WandSparkles,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { storeGet, storeRemove } from "../../lib/kv";
import { usePersistentState } from "../../lib/usePersistentState";
import { clockTime, timeAgo, useNow } from "../../lib/time";
import { useUndoableState, type Change } from "../../lib/useUndoableState";
import { DiceShow } from "../../ui/DiceShow";
import { playDiceSound } from "../../ui/diceSound";
import { useDicePrefs } from "../../lib/dicePrefs";
import { UndoBar } from "../../ui/History";
import {
  Accordion,
  Button,
  Callout,
  Card,
  CardBody,
  CardHeader,
  Divider,
  Drawer,
  Row,
  Stack,
  Eyebrow,
  Segmented,
  Stat,
  Text,
  fieldClass,
} from "../../ui";
import { cx } from "../../lib/cx";
import {
  ABILITIES,
  CONDITION_DEFS,
  EXHAUSTION_DEATH,
  PUGILIST_POST_URL,
  RULES_GLOSSARY_URL,
  computeConditionEffects,
  conditionHref,
  type Ability,
  type ConditionEffects,
  type ConditionFlags,
  type ConditionId,
  type Reason,
  type RollEffect,
} from "./conditions";
import { GLOSSARY } from "./glossary";
import { Explain, GlossaryList, RuleChips, Tip } from "./Tip";
import { ActionBrowser, ActionCatalog } from "./Catalog";
import {
  acBonus,
  buffName,
  buffRules,
  describeBuffs,
  makeBuff,
  normalizeBuffs,
  takeBuffs,
  removeBuff,
  setBuffArmed,
  upsertBuff,
  type ActiveBuff,
  type BuffKind,
  type RollKind,
} from "./buffs";
import { resolveD20, rollDie, withEdge } from "./d20";
import { HitFollowup } from "./Outcome";
import {
  FRESH_TURN,
  TurnContext,
  economyKey,
  normalizeSwings,
  normalizeTurn,
  swingMax,
  swingSpends,
  type Swing,
  useTurn,
  type Economy,
  type TurnApi,
  type TurnTrack,
} from "./turn";
import {
  ACTIONS,
  PART_LABEL,
  actionAvailable,
  actionCue,
  cueHeading,
  cueHint,
  ruleBits,
  type CustomAction,
  type GameAction,
} from "./actions";
import { CostChips } from "./CostChips";
import { actionChips, costLabels, summaryCosts } from "./cost";
import { applySpend, blockReason, toSpendTarget } from "./spend";
import { PLAYBOOKS, type CustomPlaybook } from "./playbooks";
import { InventoryPanel } from "./Inventory";
import {
  DEFAULT_INVENTORY,
  describeInventory,
  normalizeInventory,
  type Inventory,
} from "./inventoryData";
import { PersonaPanel } from "./Persona";
import {
  DEFAULT_GARY,
  GaryContext,
  computeGary,
  diceText,
  useGary,
  type GaryStats,
} from "./stats";
import {
  ROLL_LOG_MAX,
  RollLogContext,
  dieFaces,
  rollId,
  useRollLog,
  type NewRoll,
  type RollEdge,
  type RollLogApi,
  type RollLogEntry,
} from "./rollLog";

function FieldLabel({ icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return <Eyebrow icon={icon}>{children}</Eyebrow>;
}

function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cx(fieldClass, "pr-9", className)} {...props} />
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-faint"
        aria-hidden
      />
    </div>
  );
}

const RESOURCE_ROW =
  "flex min-h-12 cursor-pointer items-center gap-2.5 rounded-lg border border-line bg-well/60 px-3 py-2 transition-colors has-[:checked]:border-gold/50 has-[:checked]:bg-gold/[0.06]";
const CHECKBOX = "size-4 shrink-0 accent-gold";
const RESOURCE_ICON = "size-4 shrink-0 text-gold/80";
const RESOURCE_NOTE = "block text-xs text-faint";

type Phase = "timing" | "reaction" | "goal" | "result";
type Timing = "turn" | "reaction" | "check-fail";
type ReactionKind = "bloodied" | "mage-cast" | "opportunity" | "other";
type Goal = "damage" | "control" | "survive" | "reposition" | "mage" | "unsure";

type PlanApply =
  | "moxie"
  | "bloodied-unbowed"
  | "dig-deep"
  | "dig-deep-exhaustion"
  | "swagger"
  | "guarded-mind"
  | "down-but-not-out"
  | "none";

type PlanPart = "Action" | "Bonus Action" | "Reaction" | "No action";

/** A button on a plan. Tapping it spends the cost and shows the payoff. */
type PlanChoice = {
  id: string;
  label: string;
  detail: string;
  /** Which part of the turn this spend belongs to. */
  part: PlanPart;
  /** Moxie spent. 0 for Dig Deep, Swagger, and Bloodied But Unbowed. */
  cost: number;
  apply: Exclude<PlanApply, "none">;
  /** Only one choice in a group can be used from this playbook. */
  group?: "bonus" | "reaction";
  dice?: ("attack" | "damage" | "brace" | "swagger")[];
  /** Rolled and applied in the same tap, instead of a separate dice button. */
  auto?: "brace" | "swagger";
  /** open: nothing has hit. on-hit: wait for a hit. prompted: the table started it. */
  cue?: "open" | "on-hit" | "prompted";
};

type Plan = {
  title: string;
  action: string;
  bonus: string;
  reaction?: string;
  cost: number;
  costLabel: string;
  why: string;
  gym: string;
  /** What “Apply” does to the tracker */
  apply?: PlanApply;
  choices?: PlanChoice[];
};

type Sheet = {
  moxie: number;
  hp: number;
  tempHp: number;
  /** Remaining uses — true = still available */
  digDeep: boolean;
  digDeepActive: boolean;
  bloodiedUnbowed: boolean;
  swagger: boolean;
  /** Mage Slayer: turn a failed Int/Wis/Cha save into a success. True = still available. */
  guardedMind: boolean;
  /** Once per long rest, after Bloodied But Unbowed while bloodied. */
  downButNotOut: boolean;
  /** Gary has a creature grappled. Meat Shield half cover is free while this is on. */
  holdingGrapple: boolean;
  conditions: ConditionFlags;
  /** 0 = none, 1–6 = Exhaustion level */
  exhaustion: number;
  /** Unspent Pugilist hit dice (d10), max 9 */
  hitDice: number;
  /** Death saving throws while at 0 HP. Three failures is death. */
  deathSuccesses: number;
  deathFailures: number;
  /** Three successes: unconscious, but no longer dying. */
  stable: boolean;
  /** Spells and buffs other creatures have put on Gary. */
  buffs: ActiveBuff[];
  /** To-hit rolls this turn. The first one spends Action, Bonus, or Reaction. */
  swings: Swing[];
};

const MOXIE_MAX = 5;
/** Pugilist d10, one per level. A 2024 Long Rest refills all of them. */
const HIT_DICE_MAX = 9;
/** Swagger Streak adds 1d10 to a failed Str/Dex/Con/Cha check. */
const SWAGGER_ABILITIES = new Set<Ability>(["str", "dex", "con", "cha"]);

function emptyConditions(): ConditionFlags {
  return Object.fromEntries(CONDITION_DEFS.map((c) => [c.id, false])) as ConditionFlags;
}

const DEFAULT_SHEET: Sheet = {
  moxie: MOXIE_MAX,
  hp: DEFAULT_GARY.hpMax,
  tempHp: 0,
  digDeep: true,
  digDeepActive: false,
  bloodiedUnbowed: true,
  swagger: true,
  guardedMind: true,
  downButNotOut: true,
  holdingGrapple: false,
  conditions: emptyConditions(),
  exhaustion: 0,
  hitDice: HIT_DICE_MAX,
  deathSuccesses: 0,
  deathFailures: 0,
  stable: false,
  buffs: [],
  swings: [],
};

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function normalizeSheet(raw: Sheet): Sheet {
  return {
    ...DEFAULT_SHEET,
    ...raw,
    conditions: { ...emptyConditions(), ...(raw.conditions ?? {}) },
    exhaustion: clamp(raw.exhaustion ?? 0, 0, 6),
    guardedMind: raw.guardedMind ?? true,
    downButNotOut: raw.downButNotOut ?? true,
    holdingGrapple: raw.holdingGrapple ?? false,
    hitDice: clamp(raw.hitDice ?? HIT_DICE_MAX, 0, HIT_DICE_MAX),
    deathSuccesses: clamp(raw.deathSuccesses ?? 0, 0, 3),
    deathFailures: clamp(raw.deathFailures ?? 0, 0, 3),
    stable: raw.stable ?? false,
    buffs: normalizeBuffs(raw.buffs),
    swings: normalizeSwings(raw.swings),
  };
}

function activeConditions(sheet: Sheet) {
  return CONDITION_DEFS.filter((c) => sheet.conditions?.[c.id]);
}

const SHEET_NUMBERS: [keyof Sheet, string][] = [
  ["hp", "HP"],
  ["tempHp", "Temp HP"],
  ["moxie", "Moxie"],
  ["exhaustion", "Exhaustion"],
  ["hitDice", "Hit dice"],
  ["deathSuccesses", "Death successes"],
  ["deathFailures", "Death failures"],
];
const SHEET_FLAGS: [keyof Sheet, string, on: string, off: string][] = [
  ["digDeep", "Dig Deep", "restored", "used"],
  ["digDeepActive", "Dig Deep", "on", "off"],
  ["bloodiedUnbowed", "Unbowed", "ready", "used"],
  ["swagger", "Swagger", "ready", "used"],
  ["guardedMind", "Guarded Mind", "ready", "used"],
  ["downButNotOut", "Down But Not Out", "ready", "used"],
  ["holdingGrapple", "Grappling", "holding", "let go"],
  ["stable", "Death saves", "stable", "dying"],
];

/** Plain-language summary of one sheet change, for the undo timeline. */
function describeSheetChange(prev: Sheet, next: Sheet): Change {
  const parts: string[] = [];
  const keys: string[] = [];
  for (const [k, label] of SHEET_NUMBERS) {
    if (prev[k] !== next[k]) {
      parts.push(`${label} ${prev[k]} → ${next[k]}`);
      keys.push(k);
    }
  }
  for (const [k, label, on, off] of SHEET_FLAGS) {
    if (prev[k] !== next[k]) {
      parts.push(`${label} ${next[k] ? on : off}`);
      keys.push(k);
    }
  }
  for (const c of CONDITION_DEFS) {
    if (!!prev.conditions[c.id] !== !!next.conditions[c.id]) {
      parts.push(`${c.label} ${next.conditions[c.id] ? "on" : "off"}`);
      keys.push(c.id);
    }
  }
  const buffChange = describeBuffs(prev.buffs ?? [], next.buffs ?? []);
  if (buffChange) {
    parts.push(buffChange);
    keys.push("buffs");
  }
  const prevSwings = prev.swings ?? [];
  const nextSwings = next.swings ?? [];
  if (prevSwings.length !== nextSwings.length) {
    if (nextSwings.length === 0) parts.push("New turn");
    else if (nextSwings.length > prevSwings.length) {
      const added = nextSwings[nextSwings.length - 1];
      parts.push(added?.spends ? "First attack" : "Extra attack");
    } else parts.push("Attack roll removed");
    keys.push(`swings:${nextSwings.length}:${nextSwings.at(-1)?.id ?? "clear"}`);
  }
  if (parts.length === 0) return null;
  const label =
    parts.length > 3
      ? `${parts.slice(0, 3).join(", ")} +${parts.length - 3} more`
      : parts.join(", ");
  return { label, key: keys.join("|") };
}

type PlaySnap = { id: string; before: Sheet; after: Sheet };

/** A result line that includes a die face, held until that throw stops. */
type HeldRoll = { id: string; hold: string } | null;

/** Put back only the fields that one play tap changed, and leave later edits alone. */
function revertSnap(current: Sheet, snap: PlaySnap): Sheet {
  const next: Sheet = { ...current, conditions: { ...current.conditions } };
  for (const [key] of SHEET_NUMBERS) {
    const before = snap.before[key];
    const after = snap.after[key];
    if (typeof before === "number" && typeof after === "number" && before !== after) {
      const now = current[key];
      if (typeof now === "number") {
        (next[key] as number) = now - (after - before);
      }
    }
  }
  for (const [key] of SHEET_FLAGS) {
    if (snap.before[key] !== snap.after[key] && current[key] === snap.after[key]) {
      (next[key] as boolean) = snap.before[key] as boolean;
    }
  }
  for (const c of CONDITION_DEFS) {
    const id = c.id;
    if (
      snap.before.conditions[id] !== snap.after.conditions[id] &&
      current.conditions[id] === snap.after.conditions[id]
    ) {
      next.conditions[id] = snap.before.conditions[id];
    }
  }
  return next;
}

function unarmedDice(gary: GaryStats) {
  return diceText(gary.fisticuffsDie, gary.fisticuffsBonus);
}

function braceDice(gary: GaryStats) {
  return diceText(gary.fisticuffsDie, gary.braceBonus);
}

/** Re-using Dig Deep costs 1 Exhaustion; reaching level 6 kills Gary. */
function canDigDeepAgain(exhaustion: number) {
  return exhaustion + 1 < EXHAUSTION_DEATH;
}

function digDeepAgainNote(exhaustion: number) {
  return canDigDeepAgain(exhaustion)
    ? `again costs 1 Exhaustion (→ ${exhaustion + 1}).`
    : `again would be Exhaustion ${EXHAUSTION_DEATH}: Gary dies. Don’t.`;
}

/** Dig Deep ignores Exhaustion below 6. Level 6 is still death. */
function exhaustionForEffects(sheet: Sheet) {
  const level = sheet.exhaustion ?? 0;
  if (sheet.digDeepActive && level < EXHAUSTION_DEATH) return 0;
  return level;
}

function diedOf(sheet: Sheet): "exhaustion" | "saves" | null {
  if ((sheet.exhaustion ?? 0) >= EXHAUSTION_DEATH) return "exhaustion";
  if ((sheet.deathFailures ?? 0) >= 3) return "saves";
  return null;
}

/** At 0 HP Gary is Unconscious even if that condition box is off. */
function effectsFor(sheet: Sheet, gary: GaryStats): ConditionEffects {
  const conditions =
    sheet.hp <= 0
      ? { ...sheet.conditions, unconscious: true as const }
      : sheet.conditions;
  const effects = computeConditionEffects(
    conditions,
    exhaustionForEffects(sheet),
    gary.speed,
  );
  if (diedOf(sheet)) return { ...effects, dead: true };
  return effects;
}

/** Healing that raises HP off 0 ends the death saves and the unconsciousness. */
function wake(sheet: Sheet, hp: number): Sheet {
  if (sheet.hp > 0 || hp <= 0) return { ...sheet, hp };
  return {
    ...sheet,
    hp,
    deathSuccesses: 0,
    deathFailures: 0,
    stable: false,
    conditions: { ...sheet.conditions, unconscious: false },
  };
}

function signed(n: number) {
  return n >= 0 ? `+${n}` : `−${Math.abs(n)}`;
}

const ROLL_SHORT = {
  advantage: "Adv",
  disadvantage: "Dis",
  normal: "",
} as const;

function reasonText(reasons: Reason[]) {
  return reasons.map((x) => (x.note ? `${x.label} (${x.note})` : x.label)).join(", ");
}

type GoalOption = {
  id: Goal;
  label: string;
  cost: number;
  variant: "primary" | "secondary" | "ghost";
};

const GOAL_OPTIONS: GoalOption[] = [
  { id: "damage", label: "Deal damage", cost: 0, variant: "primary" },
  { id: "control", label: "Grapple / control", cost: 0, variant: "secondary" },
  { id: "survive", label: "Survive", cost: 0, variant: "secondary" },
  {
    id: "reposition",
    label: "Move / close gap (Stick and Move)",
    cost: 1,
    variant: "secondary",
  },
  { id: "mage", label: "Stop a caster", cost: 0, variant: "secondary" },
  { id: "unsure", label: "Not sure", cost: 0, variant: "ghost" },
];

function isBloodied(hp: number, gary: GaryStats) {
  return hp > 0 && hp <= gary.bloodiedAt;
}

function planFor(goal: Goal, sheet: Sheet, gary: GaryStats): Plan {
  const canSpend = sheet.moxie >= 1;

  switch (goal) {
    case "damage":
      return canSpend
        ? {
            title: "Damage focus",
            action:
              "Attack → Unarmed Strike. On hit, Heavy Hitter: deal damage and Grapple or Shove.",
            bonus: "The button below spends 1 Moxie for two extra strikes.",
            cost: 1,
            costLabel: "1 Moxie",
            why: "Action punch + Heavy Hitter, then burst with One-Two while you have Moxie.",
            gym: 'The One-Two. "Cardio."',
            apply: "moxie",
            choices: [
              {
                id: "one-two",
                label: "One-Two Punch",
                part: "Bonus Action",
                detail: "Two extra Unarmed Strikes. Roll each one below.",
                cost: 1,
                apply: "moxie",
                dice: ["attack", "damage"],
              },
            ],
          }
        : {
            title: "Damage focus (no Moxie)",
            action:
              "Attack → Unarmed Strike. On hit, Heavy Hitter: deal damage and Grapple or Shove.",
            bonus: "Fisticuffs free Unarmed Strike (no Moxie).",
            cost: 0,
            costLabel: "0",
            why: "Same Action loop; free BA punch only until you regain Moxie.",
            gym: 'The One-Two. "Cardio."',
            apply: "none",
          };
    case "control":
      return {
        title: "Lock them down",
        action:
          "Attack → Unarmed. On hit, Stop and Drop: Grapple and Shove (no mastery).",
        bonus: canSpend
          ? "Fisticuffs Unarmed or shove prone. Tap Inescapable when they try to get out."
          : "Fisticuffs Unarmed, or shove prone if already grappled. Inescapable needs 1 Moxie.",
        cost: 0,
        costLabel: canSpend ? "0 now · 1 later" : "0",
        why: `Compression Lock deals ${unarmedDice(gary)} at the start of your turns while you hold them.`,
        gym: "Sit Down. Still Hugging.",
        apply: canSpend ? "moxie" : "none",
        choices: canSpend
          ? [
              {
                id: "inescapable",
                label: "Inescapable",
                part: "Bonus Action",
                detail:
                  "Their next check or save to escape the grapple has Disadvantage.",
                cost: 1,
                apply: "moxie",
              },
            ]
          : undefined,
      };
    case "survive":
      if (canSpend) {
        return {
          title: "Stay standing",
          action: "Attack only if safe. Prefer holding position or Disengaging later.",
          bonus: `The button below spends 1 Moxie, rolls ${braceDice(gary)} temp HP, and applies it.`,
          reaction: sheet.bloodiedUnbowed
            ? "If bloodied and you take damage: Bloodied But Unbowed still available."
            : "Bloodied But Unbowed already used this short rest.",
          cost: 1,
          costLabel: "1 Moxie",
          why: "Temp HP now. Dig Deep is free but once per long rest.",
          gym: "Flex. Leg Day.",
          apply: "moxie",
          choices: [
            {
              id: "brace",
              label: "Brace Up",
              part: "Bonus Action",
              detail: `Rolls ${braceDice(gary)} and sets temp HP to the result (keeps a higher pool).`,
              cost: 1,
              apply: "moxie",
              auto: "brace",
            },
          ],
        };
      }
      if (sheet.digDeep) {
        return {
          title: "Stay standing — Dig Deep",
          action: "Attack only if safe. Hold position behind allies if possible.",
          bonus: "No Moxie for Brace Up. Dig Deep is the free resistance.",
          cost: 0,
          costLabel: "Dig Deep",
          why: "No Brace Up without Moxie. Burn Dig Deep if the fight is brutal.",
          gym: "Leg Day.",
          apply: "dig-deep",
          choices: [
            {
              id: "dig-deep",
              label: "Dig Deep",
              part: "Bonus Action",
              detail:
                "For 10 minutes, resist bludgeoning, piercing, and slashing, and ignore Exhaustion below 6.",
              cost: 0,
              apply: "dig-deep",
            },
          ],
        };
      }
      if (!sheet.digDeepActive && canDigDeepAgain(sheet.exhaustion)) {
        const next = sheet.exhaustion + 1;
        return {
          title: "Stay standing — Dig Deep again",
          action: "Attack only if safe. Hold position behind allies if possible.",
          bonus: `No free Dig Deep left. Another use costs 1 Exhaustion (${sheet.exhaustion} → ${next}).`,
          cost: 0,
          costLabel: "+1 Exhaustion",
          why:
            next === EXHAUSTION_DEATH - 1
              ? `Exhaustion ${next} is one level from death (−${2 * next} to d20 tests, −${5 * next} ft). Only if the alternative is going down.`
              : `Exhaustion ${next}: −${2 * next} to every d20 test and −${5 * next} ft speed until long rests clear it.`,
          gym: "One More Rep.",
          apply: "dig-deep-exhaustion",
          choices: [
            {
              id: "dig-deep-again",
              label: "Dig Deep again",
              part: "No action",
              detail: `Restores the use. Exhaustion ${sheet.exhaustion} → ${next}. Turning it on is still a Bonus Action.`,
              cost: 0,
              apply: "dig-deep-exhaustion",
            },
          ],
        };
      }
      return {
        title: "Stay standing (no tools left)",
        action: "Attack only if safe. Hold position behind allies if possible.",
        bonus: `Brace Up locked (no Moxie). Dig Deep already used — ${digDeepAgainNote(sheet.exhaustion)} ${
          sheet.bloodiedUnbowed
            ? "Hope for Bloodied But Unbowed or cover."
            : "Find cover."
        }`,
        cost: 0,
        costLabel: "0",
        why: "You’re on fumes — play scared and wait for a rest or refill reaction.",
        gym: "Breathe.",
        apply: "none",
      };
    case "reposition":
      return {
        title: "Close or bounce",
        action:
          "Attack if in reach after Stick and Move; otherwise arrive ready for next turn.",
        bonus: "Tap Stick and Move to spend 1 Moxie.",
        cost: 1,
        costLabel: "1 Moxie",
        why: "One resource buys offense and movement without burning your Action on Dash alone.",
        gym: "Bounce, don't plant.",
        apply: "moxie",
        choices: [
          {
            id: "stick",
            label: "Stick and Move",
            part: "Bonus Action",
            detail: "One Unarmed Strike, plus Dash or Disengage.",
            cost: 1,
            apply: "moxie",
            dice: ["attack", "damage"],
          },
        ],
      };
    case "mage":
      return canSpend
        ? {
            title: "Shut down the caster",
            action:
              "Get adjacent. Attack with advantage from Mage Slayer when they cast. Grapple if you can keep them stuck.",
            bonus: "Pick one bonus action. It spends 1 Moxie and sets up the roll.",
            reaction:
              "When a creature within 5 ft casts a spell with a spell slot: Mage Slayer reaction Unarmed Strike.",
            cost: 1,
            costLabel: "1 Moxie",
            why: "Close on them, or burst once you're already there. The reaction strike is free.",
            gym: "HEY. Soften the wizard.",
            apply: "moxie",
            choices: [
              {
                id: "stick",
                label: "Stick and Move",
                part: "Bonus Action",
                detail: "Close in: one Unarmed Strike, then Dash or Disengage.",
                cost: 1,
                apply: "moxie",
                dice: ["attack", "damage"],
              },
              {
                id: "one-two",
                label: "One-Two",
                part: "Bonus Action",
                detail: "Already adjacent: two Unarmed Strikes. Roll each one.",
                cost: 1,
                apply: "moxie",
                dice: ["attack", "damage"],
              },
            ],
          }
        : {
            title: "Shut down the caster (no Moxie)",
            action:
              "Dash or move adjacent with your Action/movement. Attack if you arrive. Grapple if you can.",
            bonus: "Fisticuffs Unarmed once you're on them.",
            reaction:
              "When a creature within 5 ft casts a spell with a spell slot: Mage Slayer reaction Unarmed Strike.",
            cost: 0,
            costLabel: "0",
            why: "Stick and Move / One-Two locked. Still interrupt with Mage Slayer.",
            gym: "HEY. Soften the wizard.",
            apply: "none",
          };
    default:
      return {
        title: "Default loop",
        action: "Attack → Unarmed. Heavy Hitter on hit (damage + Grapple or Shove).",
        bonus: "Fisticuffs free Unarmed Strike. Save Moxie for a bad turn.",
        cost: 0,
        costLabel: "0",
        why: "Punch, hug, repeat. Spend Moxie only when the board state demands it.",
        gym: "If unsure: punch, then offer a spot.",
        apply: "none",
      };
  }
}

function reactionPlan(kind: ReactionKind, gary: GaryStats): Plan {
  switch (kind) {
    case "bloodied":
      return {
        title: "Bloodied But Unbowed",
        action: "No Action — this is a Reaction.",
        bonus: "—",
        reaction: "This spends the Reaction and the short-rest use.",
        cost: 0,
        costLabel: "refill + 36 temp",
        why: "Reaction when you take damage. Temp HP only if you are bloodied.",
        gym: "Not done. Spot me.",
        apply: "bloodied-unbowed",
        choices: [
          {
            id: "unbowed",
            label: "Bloodied But Unbowed",
            part: "Reaction",
            detail:
              "Regain all expended Moxie. If you are bloodied, also gain 36 temporary hit points until a short rest.",
            cost: 0,
            apply: "bloodied-unbowed",
          },
        ],
      };
    case "mage-cast":
      return {
        title: "Mage Slayer interrupt",
        action: "No Action — this is a Reaction.",
        bonus: "—",
        reaction: `Creature within 5 ft casts with a spell slot → Reaction Unarmed Strike (${signed(gary.attack)} / ${unarmedDice(gary)}). Next turn, stay adjacent.`,
        cost: 0,
        costLabel: "0",
        why: "Interrupt first. Follow up by grappling them so they can't walk off.",
        gym: "HEY.",
        apply: "none",
      };
    case "opportunity":
      return {
        title: "Opportunity Attack",
        action: "No Action — this is a Reaction.",
        bonus: "—",
        reaction: "Unarmed Strike. Save Grapple / Stop and Drop for your turn.",
        cost: 0,
        costLabel: "0",
        why: "Punish leaving your reach.",
        gym: "Where you going?",
        apply: "none",
      };
    default:
      return {
        title: "Hold the Reaction",
        action: "No forced Reaction.",
        bonus: "—",
        reaction:
          "Keep Reaction free for Bloodied But Unbowed or Mage Slayer unless an OA is clearly better.",
        cost: 0,
        costLabel: "0",
        why: "Your two signature Reactions are high value. Don't spend casually.",
        gym: "Save the flex.",
        apply: "none",
      };
  }
}

function choiceLabels(choice: PlanChoice) {
  return costLabels({ part: choice.part, moxie: choice.cost, apply: choice.apply });
}

function headerChips(plan: Plan) {
  if (plan.choices?.length) return summaryCosts(plan.choices.flatMap(choiceLabels));
  if (plan.apply === "dig-deep") return ["1 Bonus"];
  if (plan.apply === "dig-deep-exhaustion") return ["1 Exhaustion"];
  if (plan.apply === "bloodied-unbowed") return ["1 Reaction"];
  if (plan.title === "Mage Slayer interrupt" || plan.title === "Opportunity Attack") {
    return ["1 Reaction"];
  }
  if (plan.cost > 0) return [`${plan.cost} Moxie`];
  return ["No action"];
}

type LineDie = "attack" | "damage" | "brace" | "swagger";

/** Dice buttons that belong on one Action / Bonus / Reaction line. */
function lineDice(text: string): LineDie[] {
  const dice: LineDie[] = [];
  const noAction = /^(no action|no forced|—)/i.test(text.trim());
  if (!noAction && /unarmed|attack|punch/i.test(text)) {
    dice.push("attack", "damage");
  }
  if (/brace up/i.test(text) && !/locked/i.test(text)) dice.push("brace");
  if (/add 1d10/i.test(text)) dice.push("swagger");
  return dice;
}

const DAMAGE_TYPES = [
  "bludgeoning",
  "piercing",
  "slashing",
  "acid",
  "cold",
  "fire",
  "force",
  "lightning",
  "necrotic",
  "poison",
  "psychic",
  "radiant",
  "thunder",
] as const;

type DamageType = (typeof DAMAGE_TYPES)[number];
type Effectiveness = "auto" | "normal" | "resistant" | "immune" | "vulnerable";

type HpIntent = "hit" | "heal";

type DamageUi = {
  amount: string;
  type: DamageType;
  effectiveness: Effectiveness;
  magical?: boolean;
  /** Damage and healing used to share one form. */
  intent?: HpIntent;
};

const DEFAULT_DAMAGE_UI: DamageUi = {
  amount: "0",
  type: "bludgeoning",
  effectiveness: "auto",
};

const HIT_MODES: { id: Effectiveness; label: string; hint: string }[] = [
  {
    id: "auto",
    label: "Auto",
    hint: "Dig Deep halves bludgeoning, piercing, and slashing. Other hits land in full.",
  },
  { id: "normal", label: "Full", hint: "Take the typed amount." },
  { id: "resistant", label: "Half", hint: "Halve it, round down." },
  { id: "immune", label: "None", hint: "This hit does nothing." },
  { id: "vulnerable", label: "Double", hint: "Double the typed amount." },
];

type DamageOutcome = {
  tone: "info" | "warning";
  title: string;
  detail: string;
  /** Set when the note prints a die face. Hidden while that throw is still moving. */
  rollId?: string;
  hold?: string;
};

function isWeaponPhysical(type: DamageType) {
  return type === "bludgeoning" || type === "piercing" || type === "slashing";
}

/** Dig Deep covers all bludgeoning, piercing, and slashing. Petrified covers everything. */
function autoResistReason(
  sheet: Sheet,
  type: DamageType,
  _magical: boolean,
): string | null {
  if (sheet.conditions.petrified) return "Petrified";
  if (sheet.digDeepActive && isWeaponPhysical(type)) return "Dig Deep";
  return null;
}

function resolveEffectiveness(
  type: DamageType,
  sheet: Sheet,
  mode: Effectiveness,
  magical: boolean,
): Exclude<Effectiveness, "auto"> {
  if (mode !== "auto") return mode;
  return autoResistReason(sheet, type, magical) ? "resistant" : "normal";
}

function modifyDamage(raw: number, eff: Exclude<Effectiveness, "auto">): number {
  if (eff === "immune") return 0;
  if (eff === "resistant") return Math.floor(raw / 2);
  if (eff === "vulnerable") return raw * 2;
  return raw;
}

function applyIncomingDamage(
  hp: number,
  tempHp: number,
  finalDamage: number,
): { hp: number; tempHp: number; absorbedByTemp: number; toHp: number } {
  let remaining = finalDamage;
  let nextTemp = tempHp;
  let absorbedByTemp = 0;
  if (nextTemp > 0 && remaining > 0) {
    absorbedByTemp = Math.min(nextTemp, remaining);
    nextTemp -= absorbedByTemp;
    remaining -= absorbedByTemp;
  }
  return {
    hp: Math.max(0, hp - remaining),
    tempHp: nextTemp,
    absorbedByTemp,
    toHp: remaining,
  };
}

const OUTCOME_SLOT = "min-h-[6.5rem]";

function DeathPips({ filled, tone }: { filled: number; tone: "good" | "bad" }) {
  return (
    <div className="grid grid-cols-3 gap-1">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cx(
            "h-9 rounded-full border",
            i < filled
              ? tone === "good"
                ? "border-verdant/70 bg-verdant/30"
                : "border-crimson/70 bg-crimson/40"
              : "border-line bg-well/60",
          )}
        />
      ))}
    </div>
  );
}

function DeathSaves({
  sheet,
  setSheet,
  amount,
  hpMax,
  onNote,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  amount: number;
  hpMax: number;
  onNote: (outcome: DamageOutcome) => void;
}) {
  const { record, edgeFor, setEdge } = useRollLog();
  const dead = sheet.deathFailures >= 3;
  const canRoll = sheet.hp <= 0 && !dead && !sheet.stable;

  function roll() {
    if (!canRoll) return;
    const edge = edgeFor("death");
    const first = rollDie(20);
    const second = edge === "normal" ? null : rollDie(20);
    const face =
      second == null
        ? first
        : edge === "advantage"
          ? Math.max(first, second)
          : Math.min(first, second);
    if (edge !== "normal") setEdge("death", "normal");
    const rolled = second == null ? [first] : [first, second];
    // A natural 1 or 20 decides the save on its own, so Bless and the one-shots stay put.
    const special = face === 1 || face === 20;
    const taken = special
      ? { dice: [], next: sheet.buffs ?? [] }
      : takeBuffs(sheet.buffs ?? [], "save", undefined, rollDie);
    const extra = taken.dice.reduce((sum, die) => sum + die.face, 0);
    const total = face + extra;
    const bonusNote = taken.dice.map((die) => `${die.label} ${die.face}`).join(", ");
    const faces = [
      ...dieFaces(20, rolled, rolled.length > 1 ? face : undefined),
      ...taken.dice.map((die) => ({ sides: die.sides, value: die.face })),
    ];
    const expression = [
      rolled.length > 1 ? "2d20" : "1d20",
      ...taken.dice.map((die) => `1d${die.sides}`),
    ].join(" + ");
    if (face === 20) {
      setSheet((s) => wake({ ...s, buffs: taken.next }, Math.max(s.hp, 1)));
      const rollId = record({
        label: "Death save",
        expression,
        breakdown: rolled.length > 1 ? `d20 (${rolled.join(" & ")} → 20)` : "d20 (20)",
        total: 20,
        result: "Wake",
        flag: "crit",
        faces,
      });
      onNote({
        tone: "info",
        title: "Natural 20",
        detail: "Gary is back at 1 HP. Death saves cleared.",
        rollId,
        hold: expression,
      });
      return;
    }
    const passed = total >= 10;
    const addSuccess = passed ? 1 : 0;
    const addFailure = face === 1 ? 2 : passed ? 0 : 1;
    const successes = Math.min(3, sheet.deathSuccesses + addSuccess);
    const failures = Math.min(3, sheet.deathFailures + addFailure);
    const stable = successes >= 3 && failures < 3;
    setSheet((s) => ({
      ...s,
      buffs: taken.next,
      deathSuccesses: successes,
      deathFailures: failures,
      stable,
      conditions: { ...s.conditions, unconscious: true },
    }));
    const rollId = record({
      label: "Death save",
      expression,
      breakdown: [
        rolled.length > 1 ? `d20 (${rolled.join(" & ")} → ${face})` : `d20 (${face})`,
        ...taken.dice.map((die) => `${die.label} d${die.sides} (${die.face})`),
      ].join(" + "),
      total,
      result: face === 1 ? "Fail ×2" : passed ? "Success" : "Fail",
      flag: passed ? undefined : "fail",
      faces,
    });
    const withBonus = bonusNote ? `${total} (${face} + ${bonusNote})` : `${face}`;
    onNote({
      tone: failures >= 3 ? "warning" : "info",
      title: failures >= 3 ? "Dead" : stable ? "Stable" : passed ? "Success" : "Failure",
      detail:
        failures >= 3
          ? `Rolled ${withBonus}. Three failures. Gary is dead.`
          : stable
            ? `Rolled ${withBonus}. Three successes. He is unconscious, but stable.`
            : face === 1
              ? `Rolled 1. Two failures (${failures}/3).`
              : `Rolled ${withBonus}. ${passed ? "Success" : "Failure"} ${passed ? successes : failures}/3.`,
      rollId,
      hold: expression,
    });
  }

  function bringBack() {
    const hp = clamp(Math.max(1, amount), 1, hpMax);
    setSheet((s) => wake({ ...s, hp: 0 }, hp));
    onNote({
      tone: "info",
      title: "Brought back",
      detail: `HP 0 → ${hp}. Death saves cleared.`,
    });
  }

  const hint = dead
    ? "Ordinary healing does nothing. Brought back is for a spell that restores life."
    : sheet.stable
      ? "Unconscious, but not dying. Healing wakes him. Any damage starts the saves again."
      : "Roll at the start of his turn. 10 or higher is a success. A 1 is two failures. A 20 wakes him at 1 HP.";

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-crimson/40 bg-crimson/10 p-3">
      <div className="text-sm font-semibold text-crimson-soft">
        {dead ? "Dead" : sheet.stable ? "Stable" : "Dying"}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted">Successes</span>
          <DeathPips filled={sheet.deathSuccesses} tone="good" />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted">Failures</span>
          <DeathPips filled={sheet.deathFailures} tone="bad" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div
          className={cx(
            "flex min-w-0 items-center gap-1 rounded-lg border-2 pr-1",
            edgeFrame(edgeFor("death")),
          )}
        >
          <Button
            variant="danger"
            icon={Skull}
            className="min-w-0 flex-1"
            disabled={!canRoll}
            onClick={roll}
          >
            Roll save
          </Button>
          <EdgeSwitch id="death" label="Death save" />
        </div>
        <Button variant="secondary" disabled={!dead} onClick={bringBack}>
          Brought back
        </Button>
      </div>
      <p className="min-h-10 text-xs leading-5 text-faint">{hint}</p>
    </div>
  );
}

function DamageAdjuster({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const gary = useGary();
  const { pendingId } = useRollLog();
  const [ui, setUi] = usePersistentState<DamageUi>(
    "gary-grapplesauce-combat:damage-ui",
    DEFAULT_DAMAGE_UI,
  );
  const [outcome, setOutcome] = useState<DamageOutcome | null>(null);
  const [zeroCrit, setZeroCrit] = useState(false);
  if (sheet.hp > 0 && zeroCrit) setZeroCrit(false);

  const raw = Math.max(0, Number.parseInt(ui.amount || "0", 10) || 0);
  const physical = isWeaponPhysical(ui.type);
  const magical = physical && ui.magical === true;
  const typeLabel = magical ? `magical ${ui.type}` : ui.type;
  const resolved = resolveEffectiveness(ui.type, sheet, ui.effectiveness, magical);
  const autoReason = autoResistReason(sheet, ui.type, magical);
  const preview = modifyDamage(raw, resolved);
  const intent: HpIntent = ui.intent === "heal" ? "heal" : "hit";

  function setAmount(next: string) {
    const cleaned = next.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
    setUi((u) => ({ ...u, amount: cleaned === "" ? "0" : cleaned }));
  }

  function bump(delta: number) {
    setAmount(String(Math.max(0, raw + delta)));
  }

  function onAmountKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" || e.key === "Delete") return;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      bump(1);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      bump(-1);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (intent === "heal") heal();
      else takeDamage();
      return;
    }
    if (e.key.length === 1 && !/\d/.test(e.key) && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
    }
  }

  function takeDamage() {
    const finalDamage = preview;
    const before = { hp: sheet.hp, tempHp: sheet.tempHp };
    const after = applyIncomingDamage(sheet.hp, sheet.tempHp, finalDamage);
    const massive = after.toHp >= gary.hpMax && after.toHp > 0;
    const alreadyDown = before.hp <= 0;
    const failuresAdded =
      after.hp === 0 && !massive && alreadyDown && sheet.deathFailures < 3
        ? zeroCrit
          ? 2
          : 1
        : 0;
    setSheet((s) => {
      const next = { ...s, hp: after.hp, tempHp: after.tempHp };
      if (after.hp > 0) return wake(next, after.hp);
      next.conditions = { ...s.conditions, unconscious: true };
      if (massive) {
        return { ...next, deathFailures: 3, stable: false };
      }
      if (failuresAdded > 0) {
        const base = s.stable ? 0 : s.deathFailures;
        return {
          ...next,
          stable: false,
          deathSuccesses: s.stable ? 0 : s.deathSuccesses,
          deathFailures: Math.min(3, base + failuresAdded),
        };
      }
      return next;
    });

    let title = "Damage applied";
    let tone: "info" | "warning" = "info";
    if (resolved === "immune") {
      title = "Immune — no damage";
      tone = "warning";
    } else if (resolved === "resistant") {
      title = "Resistant — half damage";
      tone = "info";
    } else if (resolved === "vulnerable") {
      title = "Vulnerable — double damage";
      tone = "warning";
    }

    const bits = [
      `${raw} ${typeLabel}`,
      resolved !== "normal" ? `${resolved} → ${finalDamage}` : `${finalDamage} taken`,
    ];
    if (after.absorbedByTemp > 0) {
      bits.push(`${after.absorbedByTemp} absorbed by temp HP`);
    }
    if (after.toHp > 0) {
      bits.push(`${after.toHp} to HP (${before.hp} → ${after.hp})`);
    } else if (finalDamage > 0 && after.absorbedByTemp > 0) {
      bits.push(`HP unchanged at ${after.hp}`);
    }
    if (isBloodied(after.hp, gary) && !isBloodied(before.hp, gary)) {
      bits.push(`now bloodied (≤${gary.bloodiedAt})`);
    }
    if (autoReason && ui.effectiveness === "auto") {
      bits.push(`${autoReason} resistance applied`);
    }
    if (massive && after.hp === 0) {
      bits.push("massive damage — dead");
      tone = "warning";
      title = "Dead";
    } else if (after.hp === 0 && before.hp > 0) {
      bits.push("at 0 HP — death saves are here");
      tone = "warning";
    } else if (failuresAdded > 0) {
      bits.push(
        failuresAdded === 2
          ? "critical hit at 0 HP — two death save failures"
          : "hit at 0 HP — one death save failure",
      );
      tone = "warning";
    }

    if (after.hp === 0) setUi((u) => ({ ...u, intent: "heal" }));
    setOutcome({ tone, title, detail: bits.join(" · ") });
  }

  function heal() {
    if (diedOf(sheet)) {
      setOutcome({
        tone: "warning",
        title: "Healing doesn’t restore the dead",
        detail:
          diedOf(sheet) === "exhaustion"
            ? "Exhaustion 6 is death. Lower it on Conds if the DM revives him."
            : "Three death saves failed. Brought back is for a spell that restores life.",
      });
      return;
    }
    if (raw <= 0) {
      setOutcome({
        tone: "warning",
        title: "Nothing to heal",
        detail: "Enter an amount greater than 0.",
      });
      return;
    }
    const next = clamp(sheet.hp + raw, 0, gary.hpMax);
    const wasDown = sheet.hp <= 0;
    setSheet((s) => wake(s, next));
    setOutcome({
      tone: "info",
      title: "Healed",
      detail: `+${raw} HP (${sheet.hp} → ${next})${wasDown ? ". Death saves cleared." : "."}`,
    });
  }

  const effHint =
    ui.effectiveness === "auto"
      ? autoReason
        ? `${autoReason} → resistant`
        : "Normal"
      : ui.effectiveness;
  const healedHp = clamp(sheet.hp + raw, 0, gary.hpMax);

  function setIntent(next: HpIntent) {
    setUi((u) => ({ ...u, intent: next }));
    setOutcome(null);
  }

  return (
    <Stack gap={14}>
      <Segmented
        label="Hit points"
        columns={2}
        value={intent}
        onChange={setIntent}
        options={[
          { id: "hit", label: "Damage", icon: HeartCrack },
          { id: "heal", label: "Heal", icon: HeartPulse },
        ]}
      />

      <Text tone="secondary">
        {intent === "hit"
          ? "Type the total, pick the type, then Take damage. Enter applies."
          : "Type the hit points coming back, then Heal. Enter applies. Temporary hit points are separate."}
      </Text>

      <div className={cx("grid grid-cols-1 gap-3", intent === "hit" && "sm:grid-cols-2")}>
        <label className="flex flex-col gap-1.5">
          <FieldLabel icon={Hash}>Amount</FieldLabel>
          <input
            className={cx(fieldClass, "py-2.5 text-2xl font-semibold tabular-nums")}
            inputMode="numeric"
            pattern="[0-9]*"
            value={ui.amount}
            onChange={(e) => setAmount(e.target.value)}
            onKeyDown={onAmountKeyDown}
            aria-label={intent === "hit" ? "Damage amount" : "Healing amount"}
            autoFocus
          />
        </label>
        {intent === "hit" ? (
          <label className="flex flex-col gap-1.5">
            <FieldLabel icon={Flame}>Type</FieldLabel>
            <Select
              className="min-h-[3.25rem] capitalize"
              value={ui.type}
              onChange={(e) =>
                setUi((u) => ({ ...u, type: e.target.value as DamageType }))
              }
            >
              {DAMAGE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </label>
        ) : null}
      </div>

      {intent === "hit" ? (
        <>
          <button
            type="button"
            aria-pressed={magical}
            disabled={!physical}
            onClick={() => setUi((u) => ({ ...u, magical: !u.magical }))}
            className={cx(
              "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              magical
                ? "border-gold/70 bg-gold/10 text-gold-soft"
                : "border-line bg-well/60 text-ink hover:border-gold/50",
            )}
          >
            {magical ? (
              <CircleCheck className="size-4 shrink-0" aria-hidden />
            ) : (
              <Circle className="size-4 shrink-0 text-faint" aria-hidden />
            )}
            <WandSparkles
              className={cx("size-4 shrink-0", magical ? "text-gold" : "text-gold/70")}
              aria-hidden
            />
            <span className="flex-1 text-sm font-medium">Magical</span>
            <span className="text-xs text-faint">
              {physical ? "noted on the hit" : "B/P/S only"}
            </span>
          </button>

          <div className="flex flex-col gap-1.5">
            <FieldLabel icon={ShieldHalf}>How this hit lands</FieldLabel>
            <div
              className="grid grid-cols-5 gap-1"
              role="group"
              aria-label="How this hit lands"
            >
              {HIT_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={ui.effectiveness === mode.id}
                  className={cx(
                    "min-h-10 cursor-pointer rounded-lg border text-xs font-semibold",
                    ui.effectiveness === mode.id
                      ? "border-gold/70 bg-gold/15 text-gold-soft"
                      : "border-line bg-well/70 text-muted hover:border-gold/40 hover:text-ink",
                  )}
                  onClick={() => setUi((u) => ({ ...u, effectiveness: mode.id }))}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <p className="min-h-10 text-xs leading-5 text-faint">
              {HIT_MODES.find((mode) => mode.id === ui.effectiveness)?.hint}
            </p>
          </div>
          {sheet.hp <= 0 && sheet.deathFailures < 3 ? (
            <button
              type="button"
              aria-pressed={zeroCrit}
              className={cx(
                "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-left",
                zeroCrit
                  ? "border-crimson/60 bg-crimson/15 text-crimson-soft"
                  : "border-line bg-well/60 text-ink",
              )}
              onClick={() => setZeroCrit((v) => !v)}
            >
              <Skull className="size-4 shrink-0" aria-hidden />
              <span className="flex-1 text-sm font-medium">Critical hit</span>
              <span className="text-xs text-faint">
                {zeroCrit ? "two death save failures" : "one failure at 0 HP"}
              </span>
            </button>
          ) : null}
        </>
      ) : (
        <>
          {sheet.hp <= 0 || sheet.deathFailures >= 3 ? (
            <DeathSaves
              sheet={sheet}
              setSheet={setSheet}
              amount={raw}
              hpMax={gary.hpMax}
              onNote={setOutcome}
            />
          ) : null}
          <div className="flex flex-col gap-2 rounded-lg border border-line bg-well/40 p-3">
            <div className="flex h-7 items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm text-muted">
                <Shield className="size-4 text-gold/80" aria-hidden />
                Temp HP
              </span>
              <span className="text-lg leading-none font-semibold tabular-nums text-ink">
                {sheet.tempHp}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                size="sm"
                variant="secondary"
                icon={ShieldPlus}
                disabled={raw <= 0}
                onClick={() => {
                  const next = sheet.tempHp + raw;
                  setSheet((s) => ({ ...s, tempHp: s.tempHp + raw }));
                  setOutcome({
                    tone: "info",
                    title: "Temporary hit points",
                    detail: `Temp ${sheet.tempHp} → ${next}.`,
                  });
                }}
              >
                Add amount
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={ShieldOff}
                disabled={sheet.tempHp <= 0}
                onClick={() => {
                  const before = sheet.tempHp;
                  setSheet((s) => ({ ...s, tempHp: 0 }));
                  setOutcome({
                    tone: "info",
                    title: "Temporary hit points cleared",
                    detail: `Temp ${before} → 0.`,
                  });
                }}
              >
                Clear
              </Button>
            </div>
          </div>
        </>
      )}

      <div className="flex min-h-14 items-center gap-2 rounded-lg border border-line bg-well/60 px-3 py-2 text-sm text-muted tabular-nums">
        <Calculator className="size-4 shrink-0 text-gold/80" aria-hidden />
        <span>
          {intent === "hit" ? (
            <>
              {raw} → <strong className="text-ink">{preview}</strong> {typeLabel} (
              {effHint}){sheet.tempHp > 0 ? ` · temp ${sheet.tempHp} first` : ""}
            </>
          ) : (
            <>
              HP {sheet.hp} → <strong className="text-ink">{healedHp}</strong>
              {healedHp === sheet.hp && raw > 0 ? " · already full" : ""}
            </>
          )}
        </span>
      </div>

      {intent === "hit" ? (
        <Button variant="danger" icon={HeartCrack} onClick={takeDamage}>
          Take damage
        </Button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            icon={HeartPulse}
            disabled={diedOf(sheet) != null}
            onClick={heal}
          >
            Heal
          </Button>
          <Button
            variant="secondary"
            icon={Heart}
            onClick={() => {
              if (diedOf(sheet)) {
                setOutcome({
                  tone: "warning",
                  title: "Healing doesn’t restore the dead",
                  detail: "Brought back is for a spell that restores life.",
                });
                return;
              }
              const wasDown = sheet.hp <= 0;
              setSheet((s) => wake(s, gary.hpMax));
              setOutcome({
                tone: "info",
                title: "Full HP",
                detail: `HP set to ${gary.hpMax}. Temporary hit points stay.${wasDown ? " Death saves cleared." : ""}`,
              });
            }}
          >
            Full HP
          </Button>
        </div>
      )}

      {outcome ? (
        <Callout
          key={outcome.rollId ?? `${outcome.title}${outcome.detail}`}
          tone={outcome.tone}
          title={outcome.rollId === pendingId ? "Death save" : outcome.title}
          icon={outcome.tone === "warning" ? TriangleAlert : CircleCheck}
          className={cx(OUTCOME_SLOT, "animate-pop-in")}
        >
          <RollHold rollId={outcome.rollId} hold={outcome.hold ?? "1d20"}>
            {outcome.detail}
          </RollHold>
        </Callout>
      ) : (
        <div
          className={cx(
            OUTCOME_SLOT,
            "flex items-center gap-3 rounded-xl border border-dashed border-line px-3.5 text-sm text-faint",
          )}
        >
          <CircleCheck className="size-5 shrink-0" aria-hidden />
          What happened to Gary’s HP shows here.
        </div>
      )}
    </Stack>
  );
}

function PlanTips({ plan }: { plan: Plan }) {
  const ids: (keyof typeof GLOSSARY)[] = [];
  const blob = `${plan.title} ${plan.action} ${plan.bonus} ${plan.reaction ?? ""}`;
  if (/Dig Deep/i.test(blob)) ids.push("dig-deep");
  if (/Brace Up/i.test(blob)) ids.push("brace-up");
  if (/Bloodied But Unbowed|Bloodied/i.test(blob)) ids.push("bloodied-but-unbowed");
  if (/One-Two/i.test(blob)) ids.push("one-two");
  if (/Stick and Move/i.test(blob)) ids.push("stick-and-move");
  if (/Heavy Hitter/i.test(blob)) ids.push("heavy-hitter");
  if (/Fisticuffs/i.test(blob)) ids.push("fisticuffs");
  if (/Stop and Drop/i.test(blob)) ids.push("stop-and-drop");
  if (/Inescapable/i.test(blob)) ids.push("inescapable");
  if (/Compression Lock/i.test(blob)) ids.push("compression-lock");
  if (/Swagger/i.test(blob)) ids.push("swagger-streak");
  if (/Moxie/i.test(blob)) ids.push("moxie");

  const unique = [...new Set(ids)];
  if (unique.length === 0) return null;

  return (
    <Row gap={8} wrap>
      <span className="inline-flex items-center gap-1 text-[0.85rem] text-faint">
        <Lightbulb className="size-3.5 text-gold/80" aria-hidden />
        Tips:
      </span>
      {unique.map((id) => {
        const entry = GLOSSARY[id];
        if (!entry) return null;
        return (
          <Tip key={id} id={id}>
            {entry.label}
          </Tip>
        );
      })}
    </Row>
  );
}

const TONE_CHIP = {
  bad: "border-crimson/40 bg-crimson/15 text-crimson-soft",
  good: "border-verdant/30 bg-verdant/10 text-verdant",
  neutral: "border-line bg-well/70 text-muted",
} as const;

const CHIP =
  "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.75rem] leading-snug";

type EffectChip = { text: string; tone: "bad" | "good" };

function effectChips(
  e: ConditionEffects,
  gary: GaryStats,
  deadLabel = "Exhaustion 6 — Gary is dead",
): EffectChip[] {
  if (e.dead) return [{ text: deadLabel, tone: "bad" }];
  const chips: EffectChip[] = [];
  if (e.d20Penalty === 2 * (EXHAUSTION_DEATH - 1)) {
    chips.push({ text: "1 Exhaustion from death", tone: "bad" });
  }
  if (e.cantAct.length > 0) {
    chips.push({ text: "Can’t act or react", tone: "bad" });
  }
  const atk = gary.attack - e.d20Penalty;
  if (e.cantAct.length === 0 && (e.d20Penalty > 0 || e.attack.roll !== "normal")) {
    const mode = ROLL_SHORT[e.attack.roll];
    chips.push({
      text: `Attack ${signed(atk)}${mode ? ` ${mode}` : ""}`,
      tone: e.attack.roll === "advantage" && e.d20Penalty === 0 ? "good" : "bad",
    });
  }
  if (e.speed.value !== e.speed.base) {
    chips.push({ text: `Speed ${e.speed.value} ft`, tone: "bad" });
  }
  if (e.saves.str.autoFail.length > 0) {
    chips.push({ text: "Str/Dex saves fail", tone: "bad" });
  } else if (e.d20Penalty > 0) {
    chips.push({ text: `Saves −${e.d20Penalty}`, tone: "bad" });
  }
  if (e.checks.roll === "disadvantage") {
    chips.push({ text: "Checks Dis", tone: "bad" });
  }
  if (e.autoCritNear.length > 0) {
    chips.push({ text: "Melee hits crit you", tone: "bad" });
  } else if (e.againstNear.roll === "advantage") {
    chips.push({
      text: e.againstFar.roll === "advantage" ? "Foes have Adv" : "Foes in 5 ft have Adv",
      tone: "bad",
    });
  } else if (
    e.againstNear.roll === "disadvantage" &&
    e.againstFar.roll === "disadvantage"
  ) {
    chips.push({ text: "Foes have Dis", tone: "good" });
  }
  if (e.resistAll.length > 0) {
    chips.push({ text: "Resist all damage", tone: "good" });
  }
  return chips;
}

type ReadyState = "ready" | "used" | "on";

const READY_TILE: Record<ReadyState, string> = {
  ready: "border-verdant/35 bg-verdant/[0.08] text-ink",
  on: "border-gold/70 bg-gold/15 text-gold-soft",
  used: "border-line bg-well/50 text-faint",
};

const READY_WORD: Record<ReadyState, string> = {
  ready: "ready",
  on: "on now",
  used: "used",
};

function ReadyTile({
  state,
  tip,
  children,
}: {
  state: ReadyState;
  tip: keyof typeof GLOSSARY;
  children: ReactNode;
}) {
  const Icon = state === "used" ? Circle : state === "on" ? ShieldCheck : CircleCheck;
  return (
    <div
      className={cx(
        "flex h-8 min-w-0 items-center gap-1.5 rounded-lg border px-2 text-[0.78rem] font-medium transition-colors",
        READY_TILE[state],
      )}
    >
      <Icon
        className={cx(
          "size-3.5 shrink-0",
          state === "ready" && "text-verdant",
          state === "on" && "text-gold",
        )}
        aria-hidden
      />
      <span
        className={cx(
          "min-w-0 flex-1",
          state === "used" && "line-through decoration-faint/60",
        )}
      >
        <Tip id={tip} fill icon={false}>
          {children}
          <span className="sr-only"> ({READY_WORD[state]})</span>
        </Tip>
      </span>
    </div>
  );
}

/** Equal-width chip slot; fixed height so a grid of them never reflows. */
const SLOT_CHIP =
  "flex h-6 min-w-0 animate-pop-in items-center rounded-full border px-2 text-[0.75rem] leading-none";

const NOW_CHIP = {
  bad: cx(SLOT_CHIP, TONE_CHIP.bad),
  active: cx(SLOT_CHIP, "border-gold/55 bg-gold/10 text-gold-soft"),
};

function StatusSection({
  icon: Icon,
  label,
  trailing,
  children,
}: {
  icon: LucideIcon;
  label: string;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1" aria-label={label}>
      <div className="flex h-5 items-center justify-between gap-2">
        <Eyebrow icon={Icon} tone="faint">
          {label}
        </Eyebrow>
        {trailing}
      </div>
      {children}
    </section>
  );
}

/**
 * Two fixed rows of equal slots. New chips fill empty slots instead of
 * pushing content down; past the last slot, a "+N more" chip opens details.
 */
function SlotGrid({
  items,
  columns,
  empty,
  onMore,
}: {
  items: ReactNode[];
  columns: 2 | 3;
  empty: string;
  onMore: () => void;
}) {
  const slots = columns * 2;
  const overflow = items.length > slots;
  const shown = overflow ? items.slice(0, slots - 1) : items;
  return (
    <div
      className={cx(
        "grid h-[3.25rem] content-start gap-1",
        columns === 3 ? "grid-cols-3" : "grid-cols-2",
      )}
    >
      {items.length === 0 ? (
        <span className="col-span-full flex h-6 items-center text-xs text-faint">
          {empty}
        </span>
      ) : null}
      {shown}
      {overflow ? (
        <button
          type="button"
          className={cx(
            SLOT_CHIP,
            "cursor-pointer justify-center border-gold/40 bg-gold/10 font-semibold text-gold-soft hover:bg-gold/20",
          )}
          onClick={onMore}
        >
          +{items.length - shown.length} more
        </button>
      ) : null}
    </div>
  );
}

function StatusPanels({ sheet, onDetails }: { sheet: Sheet; onDetails: () => void }) {
  const gary = useGary();
  const now: ReactNode[] = [];
  if (isBloodied(sheet.hp, gary)) {
    now.push(
      <span key="bloodied" className={NOW_CHIP.bad}>
        <Tip id="bloodied" fill>
          Bloodied
        </Tip>
      </span>,
    );
  }
  if (sheet.hp <= 0 && diedOf(sheet) == null) {
    now.push(
      <span key="dying" className={NOW_CHIP.bad}>
        {sheet.stable ? "Stable" : "Dying"}
      </span>,
    );
  }
  if ((sheet.exhaustion ?? 0) > 0) {
    now.push(
      <span key="exhaustion" className={NOW_CHIP.bad}>
        <Tip id="exhaustion" fill>
          Exhaustion {sheet.exhaustion}
        </Tip>
      </span>,
    );
  }
  for (const c of activeConditions(sheet)) {
    now.push(
      <span key={c.id} className={NOW_CHIP.active}>
        <Tip id={`cond-${c.id}`} fill>
          {c.label}
        </Tip>
      </span>,
    );
  }

  const effects = [
    ...(sheet.holdingGrapple ? [{ text: "Half cover +2", tone: "good" as const }] : []),
    ...(sheet.digDeepActive &&
    (sheet.exhaustion ?? 0) > 0 &&
    (sheet.exhaustion ?? 0) < EXHAUSTION_DEATH
      ? [{ text: "Exhaustion ignored", tone: "good" as const }]
      : []),
    ...effectChips(
      effectsFor(sheet, gary),
      gary,
      diedOf(sheet) === "saves"
        ? "Death saves — Gary is dead"
        : "Exhaustion 6 — Gary is dead",
    ),
  ].map((c) => (
    <span key={c.text} className={cx(SLOT_CHIP, TONE_CHIP[c.tone])} title={c.text}>
      <span className="min-w-0 truncate">{c.text}</span>
    </span>
  ));

  const digDeep: ReadyState = sheet.digDeepActive
    ? "on"
    : sheet.digDeep
      ? "ready"
      : "used";

  return (
    <>
      <StatusSection icon={Sparkles} label="Ready">
        <div className="grid grid-cols-3 gap-1">
          <ReadyTile
            state={sheet.bloodiedUnbowed ? "ready" : "used"}
            tip="bloodied-but-unbowed"
          >
            Unbowed
          </ReadyTile>
          <ReadyTile state={sheet.swagger ? "ready" : "used"} tip="swagger-streak">
            Swagger
          </ReadyTile>
          <ReadyTile state={digDeep} tip="dig-deep">
            Dig Deep
          </ReadyTile>
        </div>
      </StatusSection>
      <StatusSection icon={CircleDot} label="Now">
        <SlotGrid items={now} columns={3} empty="Nothing active" onMore={onDetails} />
      </StatusSection>
      <StatusSection
        icon={Activity}
        label="Effects"
        trailing={
          <button
            type="button"
            className="inline-flex h-5 cursor-pointer items-center gap-0.5 rounded text-[0.75rem] font-medium text-gold-soft hover:text-gold"
            onClick={onDetails}
          >
            Details
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        }
      >
        <SlotGrid items={effects} columns={2} empty="Normal numbers" onMore={onDetails} />
      </StatusSection>
    </>
  );
}

/** `againstGary`: the roll belongs to an enemy, so Advantage is bad news */
function rollBadge(effect: RollEffect, againstGary = false) {
  if (effect.roll === "normal") {
    if (effect.advantage.length > 0 && effect.disadvantage.length > 0) {
      return <span className={cx(CHIP, TONE_CHIP.neutral)}>Adv + Dis cancel</span>;
    }
    return null;
  }
  const good = (effect.roll === "advantage") !== againstGary;
  const Icon = effect.roll === "advantage" ? ChevronsUp : ChevronsDown;
  return (
    <span className={cx(CHIP, TONE_CHIP[good ? "good" : "bad"])}>
      <Icon className="size-3" aria-hidden />
      {effect.roll === "advantage" ? "Advantage" : "Disadvantage"}
    </span>
  );
}

function rollReasons(effect: RollEffect) {
  const parts: string[] = [];
  if (effect.advantage.length > 0) parts.push(`Adv: ${reasonText(effect.advantage)}`);
  if (effect.disadvantage.length > 0) {
    parts.push(`Dis: ${reasonText(effect.disadvantage)}`);
  }
  return parts.join(" · ");
}

const EFFECT_ROW =
  "grid grid-cols-1 gap-1 border-t border-line/70 py-2.5 first:border-t-0 first:pt-0 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3";
const EFFECT_LABEL =
  "flex items-center gap-1.5 text-[0.85rem] text-muted [&>svg]:size-3.5 [&>svg]:text-gold/75";
const EFFECT_DETAIL = "basis-full text-[0.8rem] leading-snug text-faint";

function EffectRow({
  label,
  icon: Icon,
  value,
  badge,
  detail,
}: {
  label: ReactNode;
  icon: LucideIcon;
  value: ReactNode;
  badge?: ReactNode;
  detail?: string;
}) {
  return (
    <div className={EFFECT_ROW}>
      <div className={EFFECT_LABEL}>
        <Icon aria-hidden />
        {label}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold tabular-nums">{value}</span>
        {badge}
        {detail ? <div className={EFFECT_DETAIL}>{detail}</div> : null}
      </div>
    </div>
  );
}

function ConditionEffectsCard({ sheet }: { sheet: Sheet }) {
  const gary = useGary();
  const e = effectsFor(sheet, gary);
  if (!e.any && !sheet.holdingGrapple) {
    return (
      <Text tone="tertiary">
        No conditions — Gary is at his normal numbers: attack {signed(gary.attack)},
        Athletics {signed(gary.athletics)}, speed {gary.speed} ft, AC {gary.ac}.
      </Text>
    );
  }

  if (e.dead) {
    return (
      <Text tone="secondary">
        Gary is dead at Exhaustion 6, so none of his numbers apply.
      </Text>
    );
  }

  const pen = e.d20Penalty;
  const penaltyNote = pen > 0 ? `Exhaustion −${pen}` : undefined;
  const joinDetail = (...parts: (string | undefined)[]) =>
    parts.filter(Boolean).join(" · ") || undefined;

  return (
    <div className="flex flex-col">
      <EffectRow
        label="Actions"
        icon={Hourglass}
        value={e.cantAct.length > 0 ? "None" : "Normal"}
        badge={
          e.cantAct.length > 0 ? (
            <span className={cx(CHIP, TONE_CHIP.bad)}>No Action / BA / Reaction</span>
          ) : null
        }
        detail={
          e.cantAct.length > 0
            ? `${reasonText(e.cantAct)} — Moxie options and Bloodied But Unbowed are off`
            : undefined
        }
      />
      <EffectRow
        label="Your attacks"
        icon={Swords}
        value={`${signed(gary.attack - pen)} to hit`}
        badge={rollBadge(e.attack)}
        detail={joinDetail(rollReasons(e.attack), penaltyNote)}
      />
      <EffectRow
        label="Athletics"
        icon={BicepsFlexed}
        value={signed(gary.athletics - pen)}
        badge={rollBadge(e.checks)}
        detail={joinDetail(
          rollReasons(e.checks),
          penaltyNote,
          e.checkAutoFail.length > 0
            ? `Auto-fail: ${reasonText(e.checkAutoFail)}`
            : undefined,
          e.checks.roll !== "normal" || pen > 0
            ? "applies to all ability checks"
            : undefined,
        )}
      />
      <div className={EFFECT_ROW}>
        <div className={EFFECT_LABEL}>
          <Shield aria-hidden />
          Saves
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <div className="grid w-full grid-cols-3 gap-1.5 min-[420px]:grid-cols-6">
            {ABILITIES.map(({ id, label }) => {
              const s = e.saves[id];
              const fail = s.autoFail.length > 0;
              const changed = fail || pen > 0 || s.effect.roll !== "normal";
              return (
                <div
                  key={id}
                  className={cx(
                    "flex flex-col items-center rounded-md border px-0.5 py-1",
                    fail
                      ? "border-crimson/50 bg-crimson/20 text-crimson-soft"
                      : changed
                        ? "border-crimson/50 bg-well/70"
                        : "border-line bg-well/70",
                  )}
                >
                  <span
                    className={cx(
                      "text-[0.65rem] font-semibold uppercase tracking-wider",
                      fail ? "text-[inherit]" : "text-faint",
                    )}
                  >
                    {label}
                  </span>
                  <span className="text-[0.9rem] font-semibold tabular-nums">
                    {fail
                      ? "Fail"
                      : signed(
                          gary.saves[id] -
                            pen +
                            (id === "dex" && sheet.holdingGrapple ? 2 : 0),
                        )}
                    {!fail && s.effect.roll === "disadvantage" ? " Dis" : ""}
                  </span>
                </div>
              );
            })}
          </div>
          <div className={EFFECT_DETAIL}>
            {joinDetail(
              e.saves.str.autoFail.length > 0
                ? `Str/Dex auto-fail: ${reasonText(e.saves.str.autoFail)}`
                : undefined,
              e.saves.dex.effect.disadvantage.length > 0
                ? `Dex Dis: ${reasonText(e.saves.dex.effect.disadvantage)}`
                : undefined,
              penaltyNote,
              sheet.holdingGrapple
                ? "Dex +2 from Meat Shield half cover (not vs the creature you are grappling)"
                : undefined,
            ) ?? "Unchanged"}
          </div>
        </div>
      </div>
      <EffectRow
        label="Attacks vs. Gary"
        icon={ShieldHalf}
        value={`AC ${gary.ac + acBonus(sheet.buffs ?? [])}`}
        badge={rollBadge(e.againstNear, true)}
        detail={joinDetail(
          e.againstNear.roll !== e.againstFar.roll
            ? `Within 5 ft: ${e.againstNear.roll} · Farther: ${e.againstFar.roll}`
            : undefined,
          rollReasons(e.againstNear),
          e.autoCritNear.length > 0
            ? `Any hit from within 5 ft is a Critical Hit (${reasonText(e.autoCritNear)})`
            : undefined,
        )}
      />
      <EffectRow
        label="Speed"
        icon={Footprints}
        value={`${e.speed.value} ft`}
        detail={joinDetail(
          e.speed.zeroBy.length > 0 ? `0 from ${reasonText(e.speed.zeroBy)}` : undefined,
          pen > 0 ? `Exhaustion −${5 * (sheet.exhaustion ?? 0)} ft` : undefined,
          ...e.speed.notes,
        )}
      />
      <EffectRow
        label="Initiative"
        icon={Zap}
        value={signed(gary.initiative - pen)}
        badge={rollBadge(e.initiative)}
        detail={joinDetail(rollReasons(e.initiative), penaltyNote)}
      />
      {e.resistAll.length > 0 ? (
        <EffectRow
          label="Damage"
          icon={ShieldCheck}
          value="Resist all"
          detail={`${reasonText(e.resistAll)} — the Hit tab halves damage automatically`}
        />
      ) : null}
      {sheet.holdingGrapple ? (
        <EffectRow
          label="AC"
          icon={ShieldHalf}
          value={gary.ac + 2 + acBonus(sheet.buffs ?? [])}
          detail="Meat Shield half cover is free while you hold a grapple. +2 AC and +2 Dex saves against anyone you are not grappling. Attacks against the creature you are holding have Advantage (Grappler)."
        />
      ) : null}
      {e.notes.length > 0 ? (
        <EffectRow label="Also" icon={Info} value="" detail={e.notes.join(" · ")} />
      ) : null}
    </div>
  );
}

function StatusBar({
  sheet,
  setSheet,
  onEffectsDetails,
}: {
  onEffectsDetails: () => void;
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const gary = useGary();
  const bloodied = isBloodied(sheet.hp, gary);
  return (
    <Card>
      <div className="flex flex-col gap-4 p-4">
        <div className="min-w-0">
          <div className="flex flex-nowrap items-end gap-2 whitespace-nowrap">
            <Heart
              className={cx(
                "mb-1 size-6 shrink-0",
                bloodied ? "fill-crimson/40 text-crimson-soft" : "fill-gold/15 text-gold",
              )}
              aria-hidden
            />
            <span className="text-[2.5rem] leading-none font-semibold tracking-tight tabular-nums">
              {sheet.hp}
            </span>
            {sheet.tempHp > 0 ? (
              <span className="mb-1 inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-sm font-semibold text-gold-soft tabular-nums">
                <Shield className="size-3.5" aria-hidden />+{sheet.tempHp}
              </span>
            ) : null}
            <span className="mb-1 text-sm whitespace-nowrap text-faint tabular-nums">
              /{" "}
              <span key={gary.hpMax} className="inline-block animate-pop-in">
                {gary.hpMax}
              </span>{" "}
              HP
            </span>
          </div>
          <div
            className="mt-3 h-2.5 overflow-hidden rounded-full border border-line bg-well"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={gary.hpMax}
            aria-valuenow={sheet.hp}
            aria-label="Hit points"
          >
            <div
              className={cx(
                "h-full rounded-full bg-gradient-to-r transition-[width] duration-150",
                bloodied ? "from-crimson to-crimson-soft" : "from-gold-deep to-gold-soft",
              )}
              style={{ width: `${Math.round((sheet.hp / gary.hpMax) * 100)}%` }}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex flex-col gap-0.5">
            <div className="inline-flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-muted">
              <Flame className="size-3.5 text-gold" aria-hidden />
              <Tip id="moxie">Moxie</Tip>
            </div>
            <Text tone="tertiary" className="tabular-nums">
              {sheet.moxie}/{MOXIE_MAX}
              {sheet.moxie === 0 ? " · spends locked" : ""}
            </Text>
          </div>
          <Row gap={6} wrap>
            {Array.from({ length: MOXIE_MAX }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Set Moxie to ${i + 1}`}
                className={cx(
                  "size-7 cursor-pointer rounded-full border p-0 transition-colors",
                  i < sheet.moxie
                    ? "border-gold bg-gradient-to-b from-gold-soft to-gold shadow-[0_0_10px_-2px_rgba(197,160,89,0.8)]"
                    : "border-line bg-well hover:border-gold/50",
                )}
                onClick={() => setSheet((s) => ({ ...s, moxie: i + 1 }))}
              />
            ))}
          </Row>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={sheet.holdingGrapple}
          className={cx(
            "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-left text-sm",
            sheet.holdingGrapple
              ? "border-gold/60 bg-gold/10 text-gold-soft"
              : "border-line bg-well/60 text-muted hover:border-gold/40",
          )}
          onClick={() => setSheet((s) => ({ ...s, holdingGrapple: !s.holdingGrapple }))}
        >
          <span
            className={cx(
              "relative h-6 w-10 shrink-0 rounded-full border",
              sheet.holdingGrapple ? "border-gold bg-gold/80" : "border-line bg-well",
            )}
          >
            <span
              className={cx(
                "absolute top-0.5 left-0.5 size-[1.125rem] rounded-full",
                sheet.holdingGrapple ? "translate-x-4 bg-void" : "translate-x-0 bg-faint",
              )}
            />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Holding a grapple</span>
            <span className="block text-xs text-faint">
              {sheet.holdingGrapple
                ? "Half cover +2 vs everyone else. Free."
                : "Turn on while you have someone grappled."}
            </span>
          </span>
        </button>
        <BuffControl sheet={sheet} setSheet={setSheet} />
      </div>
      <div className="flex flex-col gap-2.5 border-t border-line/80 bg-well/30 px-4 pt-2.5 pb-3">
        <StatusPanels sheet={sheet} onDetails={onEffectsDetails} />
      </div>
    </Card>
  );
}

function ConditionsPanel({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const conditions = sheet.conditions ?? emptyConditions();
  const exhaustion = sheet.exhaustion ?? 0;

  function toggle(id: ConditionId) {
    setSheet((s) => {
      const next = normalizeSheet(s);
      return {
        ...next,
        conditions: {
          ...next.conditions,
          [id]: !next.conditions[id],
        },
      };
    });
  }

  function clearConditions() {
    setSheet((s) => ({
      ...normalizeSheet(s),
      conditions: emptyConditions(),
      exhaustion: 0,
    }));
  }

  const active = activeConditions(sheet);

  return (
    <Stack gap={14}>
      <Text tone="secondary">
        Tap what currently applies. The numbers above update automatically.
      </Text>

      <div className="flex flex-col gap-1.5">
        <FieldLabel icon={BatteryLow}>
          <Tip id="exhaustion">Exhaustion</Tip>
        </FieldLabel>
        <div className="grid grid-cols-4 gap-1 rounded-xl border border-line bg-well/70 p-1 sm:grid-cols-7">
          {Array.from({ length: 7 }, (_, level) => {
            const on = exhaustion === level;
            const dead = level === EXHAUSTION_DEATH;
            return (
              <button
                key={level}
                type="button"
                aria-pressed={on}
                aria-label={
                  dead
                    ? "Exhaustion 6, death"
                    : level === 0
                      ? "No exhaustion"
                      : `Exhaustion ${level}`
                }
                className={cx(
                  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-1 rounded-lg text-sm font-medium tabular-nums transition-colors",
                  on
                    ? dead
                      ? "bg-crimson text-ink"
                      : "bg-gradient-to-b from-gold-soft to-gold text-void"
                    : "text-muted hover:bg-raised hover:text-ink",
                )}
                onClick={() =>
                  setSheet((s) => ({ ...normalizeSheet(s), exhaustion: level }))
                }
              >
                {dead ? (
                  <Skull className="size-4" aria-hidden />
                ) : level === 0 ? (
                  "None"
                ) : (
                  level
                )}
              </button>
            );
          })}
        </div>
        <Text tone="tertiary" className="min-h-10">
          {exhaustion === 0
            ? "No Exhaustion."
            : exhaustion >= EXHAUSTION_DEATH
              ? "Level 6: Gary dies."
              : `Level ${exhaustion}: −${2 * exhaustion} to every d20 test, −${5 * exhaustion} ft speed.${
                  exhaustion === EXHAUSTION_DEATH - 1
                    ? " One more level kills Gary — no more Dig Deep."
                    : ""
                }`}
        </Text>
      </div>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {CONDITION_DEFS.map((c) => {
          const on = Boolean(conditions[c.id]);
          return (
            <div
              key={c.id}
              className={cx(
                "flex min-h-11 items-center gap-1 rounded-lg border pr-1.5 pl-2",
                on
                  ? "border-gold/70 bg-gold/12 text-gold-soft"
                  : "border-line bg-well/60 text-muted",
              )}
            >
              <button
                type="button"
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-2 text-left text-sm"
                aria-pressed={on}
                onClick={() => toggle(c.id)}
              >
                {on ? (
                  <CircleCheck className="size-4 shrink-0 text-gold" aria-hidden />
                ) : (
                  <Circle className="size-4 shrink-0 text-faint" aria-hidden />
                )}
                <span className="min-w-0 truncate">{c.label}</span>
              </button>
              <Tip id={`cond-${c.id}` as keyof typeof GLOSSARY}>{null}</Tip>
            </div>
          );
        })}
      </div>

      {active.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          {active.map((c) => (
            <div
              key={c.id}
              className="animate-pop-in rounded-lg border border-line border-l-[3px] border-l-gold bg-well/60 px-3 py-2"
            >
              <div className="mb-0.5 flex items-baseline justify-between gap-2">
                <strong className="text-sm text-gold-soft">{c.label}</strong>
                <a
                  className="inline-flex items-center gap-1 text-xs"
                  href={conditionHref(c.label)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Rules
                  <ExternalLink className="size-3" aria-hidden />
                </a>
              </div>
              <Text tone="secondary" className="text-[0.88rem] leading-snug">
                {c.summary}
              </Text>
            </div>
          ))}
        </div>
      ) : null}

      <Button
        variant="ghost"
        icon={Eraser}
        disabled={active.length === 0 && exhaustion === 0}
        onClick={clearConditions}
      >
        Clear all conditions
      </Button>
    </Stack>
  );
}

function RestPanel({
  sheet,
  setSheet,
  onResetSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  onResetSheet: () => void;
}) {
  const gary = useGary();
  const { record } = useRollLog();
  const [hitDie, setHitDie] = useState<{
    id: string;
    hold: string;
    line: string;
  } | null>(null);
  const [armReset, setArmReset] = useState(false);
  useEffect(() => {
    if (!armReset) return;
    const id = window.setTimeout(() => setArmReset(false), 4000);
    return () => window.clearTimeout(id);
  }, [armReset]);
  const down = sheet.hp <= 0 || diedOf(sheet) != null;
  const con = gary.conMod;

  function patch(partial: Partial<Sheet>) {
    setSheet((s) => ({ ...s, ...partial }));
  }

  function spendHitDie() {
    if (sheet.hitDice <= 0 || down) return;
    const face = rollDie(10);
    const gained = Math.max(0, face + con);
    const nextHp = clamp(sheet.hp + gained, 0, gary.hpMax);
    setSheet((s) => wake({ ...s, hitDice: s.hitDice - 1 }, nextHp));
    const rollId = record({
      label: "Hit die",
      expression: withModifier("1d10", con),
      breakdown: withModifier(`d10 (${face})`, con),
      total: gained,
      faces: dieFaces(10, [face]),
    });
    const left = sheet.hitDice - 1;
    setHitDie({
      id: rollId,
      hold: `${withModifier("1d10", con)} · ${left} dice left`,
      line: `d10 ${face} ${signed(con)} = ${gained} HP (${sheet.hp} → ${nextHp}). ${left} dice left.`,
    });
  }

  return (
    <Stack gap={14}>
      <Text tone="secondary">
        Toggle what’s still available, or take a rest to reset.
      </Text>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        <label className={RESOURCE_ROW}>
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={sheet.bloodiedUnbowed}
            onChange={(e) => patch({ bloodiedUnbowed: e.target.checked })}
          />
          <Droplet className={RESOURCE_ICON} aria-hidden />
          <span className="min-w-0">
            <Tip id="bloodied-but-unbowed">Bloodied But Unbowed</Tip>
            <span className={RESOURCE_NOTE}>1 / short rest</span>
          </span>
        </label>
        <label className={RESOURCE_ROW}>
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={sheet.swagger}
            onChange={(e) => patch({ swagger: e.target.checked })}
          />
          <Sparkles className={RESOURCE_ICON} aria-hidden />
          <span className="min-w-0">
            <Tip id="swagger-streak">Swagger Streak</Tip>
            <span className={RESOURCE_NOTE}>1 / short rest</span>
          </span>
        </label>
        <label className={RESOURCE_ROW}>
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={sheet.digDeep}
            onChange={(e) =>
              patch({
                digDeep: e.target.checked,
                digDeepActive: e.target.checked ? sheet.digDeepActive : false,
              })
            }
          />
          <Pickaxe className={RESOURCE_ICON} aria-hidden />
          <span className="min-w-0">
            <Tip id="dig-deep">Dig Deep</Tip>
            <span className={RESOURCE_NOTE}>1 / long rest</span>
          </span>
        </label>
        <label
          className={cx(
            RESOURCE_ROW,
            !sheet.digDeep && !sheet.digDeepActive && "opacity-50",
          )}
        >
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={sheet.digDeepActive}
            disabled={!sheet.digDeep && !sheet.digDeepActive}
            onChange={(e) => patch({ digDeepActive: e.target.checked })}
          />
          <ShieldCheck className={RESOURCE_ICON} aria-hidden />
          <span className="min-w-0">
            <Tip id="dig-deep">Dig Deep active</Tip>
            <span className={RESOURCE_NOTE}>resist B/P/S, ignore Exhaustion</span>
          </span>
        </label>
        <label className={RESOURCE_ROW}>
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={sheet.guardedMind}
            onChange={(e) => patch({ guardedMind: e.target.checked })}
          />
          <Shield className={RESOURCE_ICON} aria-hidden />
          <span className="min-w-0">
            <Tip id="guarded-mind">Guarded Mind</Tip>
            <span className={RESOURCE_NOTE}>1 / short rest</span>
          </span>
        </label>
        <label className={RESOURCE_ROW}>
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={sheet.downButNotOut}
            onChange={(e) => patch({ downButNotOut: e.target.checked })}
          />
          <HeartPulse className={RESOURCE_ICON} aria-hidden />
          <span className="min-w-0">
            <Tip id="down-but-not-out">Down But Not Out</Tip>
            <span className={RESOURCE_NOTE}>1 / long rest</span>
          </span>
        </label>
      </div>
      <Stack gap={6}>
        <Row gap={8} wrap>
          <Button
            variant="secondary"
            icon={Pickaxe}
            disabled={
              sheet.digDeep || sheet.digDeepActive || !canDigDeepAgain(sheet.exhaustion)
            }
            onClick={() =>
              setSheet((s) =>
                !s.digDeep && !s.digDeepActive && canDigDeepAgain(s.exhaustion)
                  ? { ...s, digDeep: true, exhaustion: s.exhaustion + 1 }
                  : s,
              )
            }
          >
            Dig Deep again (+1 Exhaustion)
          </Button>
        </Row>
        <Text tone="tertiary" className="min-h-10">
          {sheet.digDeepActive
            ? "Dig Deep is active."
            : sheet.digDeep
              ? "The use is ready. Turning it on is a Bonus Action."
              : `Dig Deep ${digDeepAgainNote(sheet.exhaustion)}`}
        </Text>
      </Stack>
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-well/40 p-3">
        <div className="flex h-7 items-center justify-between gap-2">
          <span className="text-sm text-muted">Hit dice</span>
          <span className="text-lg leading-none font-semibold tabular-nums text-ink">
            {sheet.hitDice}/{HIT_DICE_MAX}
          </span>
        </div>
        <Button
          variant="secondary"
          icon={HeartPulse}
          disabled={sheet.hitDice <= 0 || down || sheet.hp >= gary.hpMax}
          onClick={spendHitDie}
        >
          Spend 1d10{signed(con)}
        </Button>
        <p className="min-h-10 text-xs leading-5 text-faint">
          {hitDie ? (
            <RollHold rollId={hitDie.id} hold={hitDie.hold}>
              {hitDie.line}
            </RollHold>
          ) : down ? (
            "He can’t rest or spend a die at 0 HP."
          ) : sheet.hp >= gary.hpMax ? (
            "Already at full HP. A long rest refills any dice he has spent."
          ) : (
            "A short rest can spend dice. Each one is 1d10 plus Constitution, minimum 0. A long rest refills them."
          )}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          icon={Coffee}
          disabled={down}
          onClick={() =>
            setSheet((s) => ({
              ...normalizeSheet(s),
              moxie: MOXIE_MAX,
              bloodiedUnbowed: true,
              swagger: true,
              guardedMind: true,
              digDeepActive: false,
              tempHp: 0,
              buffs: [],
            }))
          }
        >
          Short rest
        </Button>
        <Button
          variant="secondary"
          icon={Moon}
          disabled={diedOf(sheet) != null}
          onClick={() =>
            setSheet((s) => ({
              ...DEFAULT_SHEET,
              exhaustion: Math.max(0, (normalizeSheet(s).exhaustion || 0) - 1),
            }))
          }
        >
          Long rest
        </Button>
      </div>
      <Button
        variant="danger"
        icon={RotateCcw}
        className="w-full"
        onClick={() => {
          if (!armReset) {
            setArmReset(true);
            return;
          }
          setArmReset(false);
          setHitDie(null);
          onResetSheet();
        }}
      >
        Reset sheet
      </Button>
      <Text tone="tertiary" className="min-h-16">
        {armReset
          ? "Tap Reset sheet again. Full HP, Moxie, uses, no conditions, no exhaustion, and death saves cleared. Gear and biography stay. Undo can take it back."
          : diedOf(sheet) === "saves"
            ? "Gary is dead from three failed death saves. Brought back is on Heal. Reset sheet restores the fresh sheet."
            : sheet.exhaustion >= EXHAUSTION_DEATH
              ? "Gary is dead at Exhaustion 6 — no long rest. Reset sheet restores the fresh sheet, including Exhaustion 0."
              : "Spend hit dice during a short rest, then tap Short rest. Short restores Moxie, Bloodied, Swagger, and Guarded Mind. Long restores HP, hit dice, and uses, clears conditions, and reduces Exhaustion by 1. Reset sheet puts everything back to the start."}
      </Text>
    </Stack>
  );
}

type D20Spec = {
  id: string;
  label: string;
  /** Modifier after Exhaustion */
  bonus: number;
  effect: RollEffect;
  autoFail: Reason[];
  /** This check can take Swagger Streak */
  swagger: boolean;
  attack?: boolean;
  kind: RollKind;
  ability?: Ability;
};

type ShownRoll =
  | {
      kind: "d20";
      rollId: string;
      /** Shown instead of the total while the dice are still moving. */
      hold: string;
      label: string;
      dice: number[];
      kept: number;
      bonus: number;
      total: number;
      mode: RollEffect["roll"];
      autoFail: string | null;
      notes: string;
      attack: boolean;
      swagger: boolean;
      swaggerDie?: number;
      swaggerCall?: "pending" | "failed" | "succeeded";
      bonusNote?: string;
    }
  | {
      kind: "damage";
      rollId: string;
      hold: string;
      dice: number[];
      bonus: number;
      total: number;
      crit: boolean;
    }
  | {
      kind: "brace";
      rollId: string;
      hold: string;
      die: number;
      bonus: number;
      total: number;
      tempBefore: number;
      tempAfter: number;
    };

/** Tavern Brawler: an Unarmed Strike damage die that shows 1 is rerolled once. */
function rollUnarmedDice(count: number, sides: number) {
  const dice: number[] = [];
  const rerolls: string[] = [];
  for (let i = 0; i < count; i++) {
    const first = rollDie(sides);
    if (first !== 1) {
      dice.push(first);
      continue;
    }
    const second = rollDie(sides);
    dice.push(second);
    rerolls.push(`1 → ${second}`);
  }
  return { dice, rerolls };
}

function damageLogEntry(
  dice: number[],
  crit: boolean,
  gary: GaryStats,
  rerolls: string[] = [],
): NewRoll {
  const bonus = gary.fisticuffsBonus;
  const notation = `${dice.length}d${gary.fisticuffsDie}`;
  const detail = `${notation} (${dice.join(", ")})${
    rerolls.length > 0 ? `; reroll ${rerolls.join(", ")}` : ""
  }`;
  return {
    label: crit ? "Unarmed damage · crit" : "Unarmed damage",
    expression: withModifier(notation, bonus),
    breakdown: withModifier(detail, bonus),
    total: dice.reduce((sum, n) => sum + n, 0) + bonus,
    faces: dieFaces(gary.fisticuffsDie, dice),
    flag: crit ? "crit" : undefined,
  };
}

function CritToggle({ tile = false }: { tile?: boolean }) {
  const { crit, setCrit } = useRollLog();
  const on = "border-gold/80 bg-gold/15 text-gold-soft";
  return (
    <button
      type="button"
      aria-pressed={crit}
      aria-label="Critical hit: next damage rolls double dice"
      className={cx(tile ? ROLL_TILE : LINE_ROLL_BTN, crit && on)}
      onClick={() => setCrit(!crit)}
    >
      {tile ? (
        <>
          <span className="inline-flex items-center gap-1.5 text-[0.85rem]">
            <Star
              className={cx("size-3.5", crit ? "fill-current text-gold" : "text-gold/80")}
              aria-hidden
            />
            Crit
          </span>
          <span
            className={cx(
              "text-base font-semibold",
              crit ? "text-gold-soft" : "text-faint",
            )}
          >
            {crit ? "On" : "Off"}
          </span>
        </>
      ) : (
        <>
          <Star className={cx(crit && "fill-current")} aria-hidden />
          {crit ? "Crit on" : "Crit off"}
        </>
      )}
    </button>
  );
}

const EDGE_OPTIONS = [
  { id: "disadvantage", label: "Disadvantage", icon: ChevronsDown },
  { id: "normal", label: "Straight", icon: Minus },
  { id: "advantage", label: "Advantage", icon: ChevronsUp },
] as const;

function edgeFrame(edge: RollEdge) {
  if (edge === "advantage") {
    return "border-verdant bg-verdant/15 text-verdant shadow-[0_0_18px_-6px_var(--color-verdant)]";
  }
  if (edge === "disadvantage") {
    return "border-crimson bg-crimson/20 text-crimson-soft shadow-[0_0_18px_-6px_var(--color-crimson)]";
  }
  return "border-line text-ink";
}

/** Three-way switch for one d20. Each control keeps its own setting. */
function EdgeSwitch({ id, label }: { id: string; label: string }) {
  const { edgeFor, setEdge } = useRollLog();
  const edge = edgeFor(id);
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex h-7 shrink-0 rounded-md bg-void/45"
    >
      {EDGE_OPTIONS.map((option, index) => {
        const selected = edge === option.id;
        const Icon = option.icon;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            aria-label={option.label}
            title={option.label}
            className={cx(
              "group relative grid w-7 place-items-center",
              index === 0 && "rounded-l-md",
              index === EDGE_OPTIONS.length - 1 && "rounded-r-md",
              selected && option.id === "advantage" && "bg-verdant/30 text-verdant",
              selected &&
                option.id === "disadvantage" &&
                "bg-crimson/40 text-crimson-soft",
              selected && option.id === "normal" && "bg-surface text-ink",
              !selected && "text-faint hover:text-ink",
            )}
            onClick={() => setEdge(id, option.id)}
          >
            <Icon className="size-3.5" aria-hidden />
            <span className="pointer-events-none absolute bottom-[calc(100%+4px)] left-1/2 z-20 hidden -translate-x-1/2 rounded bg-surface px-1.5 py-0.5 text-[0.65rem] font-medium whitespace-nowrap text-ink shadow group-hover:block group-focus-visible:block">
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function d20Notes(effect: RollEffect, penalty: number) {
  const parts: string[] = [];
  if (effect.advantage.length > 0 && effect.disadvantage.length > 0) {
    parts.push(
      `Adv (${reasonText(effect.advantage)}) and Dis (${reasonText(effect.disadvantage)}) cancel`,
    );
  } else if (effect.roll === "advantage") {
    parts.push(`Advantage: ${reasonText(effect.advantage)}`);
  } else if (effect.roll === "disadvantage") {
    parts.push(`Disadvantage: ${reasonText(effect.disadvantage)}`);
  }
  if (penalty > 0) parts.push(`Exhaustion −${penalty}`);
  return parts.join(" · ");
}

function rollCaption(spec: D20Spec) {
  if (spec.autoFail.length > 0) return "Auto-fail";
  const mode =
    spec.effect.roll === "advantage"
      ? " Adv"
      : spec.effect.roll === "disadvantage"
        ? " Dis"
        : "";
  return `${signed(spec.bonus)}${mode}`;
}

function RollButtons({
  specs,
  disabled,
  onRoll,
}: {
  specs: D20Spec[];
  disabled?: boolean;
  onRoll: (spec: D20Spec) => void;
}) {
  const { edgeFor } = useRollLog();
  const buttons = specs.map((spec) => {
    const caption = rollCaption(spec);
    const tone =
      spec.autoFail.length > 0 || spec.effect.roll === "disadvantage"
        ? "bad"
        : spec.effect.roll === "advantage"
          ? "good"
          : "";
    const Icon = specIcon(spec);
    return (
      <div
        key={spec.id}
        className={cx(
          "flex flex-col items-center justify-center gap-1 rounded-lg border-2 bg-well/70 px-1 py-1.5",
          edgeFrame(edgeFor(spec.id)),
        )}
      >
        <button
          type="button"
          className="flex w-full flex-col items-center gap-0.5 leading-tight text-inherit disabled:cursor-not-allowed disabled:opacity-40"
          disabled={disabled}
          onClick={() => onRoll(spec)}
        >
          <span className="inline-flex items-center gap-1.5 text-[0.85rem]">
            <Icon className="size-3.5" aria-hidden />
            {spec.label}
          </span>
          <span
            className={cx(
              "text-base font-semibold tabular-nums",
              tone === "bad" && "text-crimson-soft",
              tone === "good" && "text-verdant",
              !tone && "text-ink",
            )}
          >
            {caption}
          </span>
        </button>
        <EdgeSwitch id={spec.id} label={spec.label} />
      </div>
    );
  });
  return <div className={ROLL_GRID}>{buttons}</div>;
}

const ROLL_GRID = "grid grid-cols-2 gap-1.5 min-[480px]:grid-cols-3";
const ROLL_TILE =
  "flex min-h-14 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-line bg-well/70 px-1.5 py-2 leading-tight text-muted transition-colors hover:border-gold/50 hover:bg-raised/60 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";
const LINE_ROLL_BTN =
  "inline-flex min-h-10 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-well/70 px-2 text-[0.82rem] tabular-nums text-ink transition-colors hover:border-gold/50 hover:bg-raised/60 disabled:cursor-not-allowed disabled:opacity-40 [&>svg]:size-4 [&>svg]:text-gold/80";

function specIcon(spec: D20Spec): LucideIcon {
  if (spec.attack) return Swords;
  if (spec.id.startsWith("save-")) return Shield;
  switch (spec.id) {
    case "athletics":
      return BicepsFlexed;
    case "perception":
      return Eye;
    case "insight":
      return Brain;
    case "initiative":
      return Zap;
    default:
      return Dices;
  }
}

function WiredHitFollowup({
  rolled,
  rollId,
  call,
  onCall,
  setSheet,
  grappling,
  finished = false,
}: {
  rolled: boolean;
  rollId: string | null;
  call: "hit" | "miss" | null;
  onCall: (call: "hit" | "miss") => void;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  grappling: boolean;
  finished?: boolean;
}) {
  const { turn, setTurn } = useTurn();
  const { record } = useRollLog();
  const [shoveFor, setShoveFor] = useState<string | null>(null);

  function spendKnocks(kind: TurnTrack["hardKnocks"]) {
    if (call !== "hit" || turn.hardKnocks || !kind) return;
    if (kind === "damage") {
      const face = rollDie(12);
      record({
        label: "School of Hard Knocks",
        expression: "1d12",
        breakdown: `d12 (${face})`,
        total: face,
        faces: dieFaces(12, [face]),
      });
    }
    setTurn((current) => ({ ...current, hardKnocks: kind }));
  }

  return (
    <HitFollowup
      rolled={rolled}
      call={call}
      hardKnocks={turn.hardKnocks}
      pushUsed={turn.push}
      grappling={grappling}
      shoved={shoveFor != null && shoveFor === rollId}
      finished={finished}
      onCall={onCall}
      onHardKnocks={() => spendKnocks("damage")}
      onEndanger={() => spendKnocks("endanger")}
      onProvoke={() => spendKnocks("provoke")}
      onPush={() => {
        if (call !== "hit" || turn.push) return;
        setTurn((current) => ({ ...current, push: true }));
      }}
      onGrapple={() => setSheet((current) => ({ ...current, holdingGrapple: true }))}
      onShove={() => {
        if (rollId) setShoveFor(rollId);
      }}
    />
  );
}

function RollPanel({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const gary = useGary();
  const [result, setResult] = useState<ShownRoll | null>(null);
  const { record, crit, setCrit, edgeFor, setEdge } = useRollLog();
  const effects = effectsFor(sheet, gary);
  const penalty = effects.d20Penalty;
  const cantAct = effects.cantAct.length > 0;

  const saves: D20Spec[] = ABILITIES.map(({ id, label }) => ({
    id: `save-${id}`,
    label: `${label} save`,
    bonus: gary.saves[id] - penalty + (id === "dex" && sheet.holdingGrapple ? 2 : 0),
    effect: effects.saves[id].effect,
    autoFail: effects.saves[id].autoFail,
    swagger: false,
    kind: "save",
    ability: id,
  }));

  const checks: D20Spec[] = [
    ...ABILITIES.map(({ id, label }) => ({
      id: `check-${id}`,
      label: `${label} check`,
      bonus: gary.checks[id] - penalty,
      effect: effects.checks,
      autoFail: [],
      swagger: sheet.swagger && SWAGGER_ABILITIES.has(id),
      kind: "check" as const,
      ability: id,
    })),
    ...gary.skills.map((skill) => ({
      id: skill.id,
      label: skill.label,
      bonus: skill.bonus - penalty,
      effect: effects.checks,
      autoFail: [],
      swagger: sheet.swagger && SWAGGER_ABILITIES.has(skill.ability),
      kind: "check" as const,
      ability: skill.ability,
    })),
    {
      id: "initiative",
      label: "Initiative",
      bonus: gary.initiative - penalty,
      effect: effects.initiative,
      autoFail: [],
      swagger: false,
      kind: "initiative",
      ability: "dex",
    },
  ];

  const attack: D20Spec = {
    id: "attack",
    label: "Unarmed",
    bonus: gary.attack - penalty,
    effect: effects.attack,
    autoFail: [],
    swagger: false,
    attack: true,
    kind: "attack",
  };

  const [attackCall, setAttackCall] = useState<"hit" | "miss" | null>(null);

  function rollD20(spec: D20Spec) {
    const built = resolveD20({
      label: spec.attack ? "Unarmed to hit" : spec.label,
      bonus: spec.bonus,
      effect: withEdge(spec.effect, edgeFor(spec.id)),
      autoFail: spec.autoFail,
      attack: spec.attack,
      kind: spec.kind,
      ability: spec.ability,
      buffs: sheet.buffs,
      roll: rollDie,
    });
    const rollId = record(built.entry);
    if (edgeFor(spec.id) !== "normal") setEdge(spec.id, "normal");
    if (built.nextBuffs !== sheet.buffs) {
      setSheet((current) => ({ ...current, buffs: built.nextBuffs }));
    }
    if (spec.attack) {
      setCrit(built.kept === 20);
      setAttackCall(built.kept === 20 ? "hit" : built.kept === 1 ? "miss" : null);
    } else {
      setAttackCall(null);
    }
    setResult({
      kind: "d20",
      rollId,
      hold: built.entry.expression,
      label: spec.label,
      dice: built.dice,
      kept: built.kept,
      bonus: spec.bonus,
      total: built.total,
      mode: built.mode,
      autoFail: spec.autoFail.length > 0 ? reasonText(spec.autoFail) : null,
      notes: d20Notes(spec.effect, penalty),
      attack: Boolean(spec.attack),
      swagger: spec.swagger,
      bonusNote: built.bonusNote,
    });
  }

  function addSwagger() {
    if (
      !result ||
      result.kind !== "d20" ||
      !result.swagger ||
      result.swaggerCall ||
      !sheet.swagger ||
      sheet.moxie < 1
    ) {
      return;
    }
    const die = rollDie(10);
    setSheet((s) => ({ ...s, moxie: clamp(s.moxie - 1, 0, MOXIE_MAX) }));
    const rollId = record({
      label: `${result.label} + Swagger`,
      expression: "1d10",
      breakdown: `d10 (${die}): ${result.total} → ${result.total + die}`,
      total: result.total + die,
      faces: dieFaces(10, [die]),
    });
    setResult({
      ...result,
      rollId,
      hold: "1d10",
      total: result.total + die,
      swagger: false,
      swaggerDie: die,
      swaggerCall: "pending",
    });
  }

  function settleSwagger(kind: "failed" | "succeeded") {
    if (!result || result.kind !== "d20" || result.swaggerCall !== "pending") return;
    if (kind === "failed") {
      setSheet((s) => ({
        ...s,
        moxie: clamp(s.moxie + 1, 0, MOXIE_MAX),
        swagger: false,
      }));
    }
    setResult({ ...result, swaggerCall: kind });
  }

  function rollDamage() {
    const rolled = rollUnarmedDice(crit ? 2 : 1, gary.fisticuffsDie);
    const bonus = gary.fisticuffsBonus;
    const entry = damageLogEntry(rolled.dice, crit, gary, rolled.rerolls);
    const rollId = record(entry);
    setCrit(false);
    setResult({
      kind: "damage",
      rollId,
      hold: entry.expression,
      dice: rolled.dice,
      bonus,
      total: rolled.dice.reduce((sum, n) => sum + n, 0) + bonus,
      crit,
    });
  }

  if (effects.dead) {
    return (
      <Text tone="secondary">
        {diedOf(sheet) === "saves"
          ? "Gary is dead from three failed death saves, so there’s nothing to roll."
          : "Gary is dead at Exhaustion 6, so there’s nothing to roll."}
      </Text>
    );
  }

  const attackNote = cantAct ? `Can’t attack: ${reasonText(effects.cantAct)}.` : null;

  return (
    <Stack gap={16}>
      {result ? (
        <RollReadout
          result={result}
          onSwagger={addSwagger}
          onSwaggerSettle={settleSwagger}
          swaggerReady={sheet.swagger && sheet.moxie >= 1}
        />
      ) : (
        <div className={cx(ROLL_SLOT, ROLL_EMPTY)}>
          <Dices className="size-6 text-faint" aria-hidden />
          Tap a save, check, or attack. The result lands here.
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <FieldLabel icon={Shield}>Saving throws</FieldLabel>
        <RollButtons specs={saves} onRoll={rollD20} />
      </div>

      <div className="flex flex-col gap-1.5">
        <FieldLabel icon={Dices}>Checks</FieldLabel>
        <RollButtons specs={checks} onRoll={rollD20} />
        {effects.checkAutoFail.length > 0 ? (
          <Text tone="tertiary">
            {reasonText(effects.checkAutoFail)} — those checks fail on their own, so don’t
            trust a roll that needed sight or hearing.
          </Text>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <FieldLabel icon={Swords}>Attack</FieldLabel>
        <div className="grid grid-cols-3 gap-1.5">
          <div
            className={cx(
              "flex flex-col items-center justify-center gap-1 rounded-lg border-2 bg-well/70 px-1 py-1.5",
              edgeFrame(edgeFor(attack.id)),
            )}
          >
            <button
              type="button"
              className="flex w-full flex-col items-center gap-0.5 leading-tight text-inherit disabled:cursor-not-allowed disabled:opacity-40"
              disabled={cantAct}
              onClick={() => rollD20(attack)}
            >
              <span className="inline-flex items-center gap-1.5 text-[0.85rem]">
                <Swords className="size-3.5" aria-hidden />
                Unarmed
              </span>
              <span className="text-base font-semibold tabular-nums">
                {rollCaption(attack)}
              </span>
            </button>
            <EdgeSwitch id={attack.id} label="Unarmed" />
          </div>
          <button
            type="button"
            className={ROLL_TILE}
            disabled={cantAct}
            onClick={rollDamage}
          >
            <span className="inline-flex items-center gap-1.5 text-[0.85rem]">
              <Sword className="size-3.5 text-gold/80" aria-hidden />
              Damage
            </span>
            <span
              className={cx(
                "text-base font-semibold tabular-nums",
                crit ? "text-gold-soft" : "text-ink",
              )}
            >
              {crit ? 2 : 1}d{gary.fisticuffsDie}+{gary.fisticuffsBonus}
            </span>
          </button>
          <CritToggle tile />
        </div>
        {attackNote ? <Text tone="tertiary">{attackNote}</Text> : null}
        <WiredHitFollowup
          rolled={result?.kind === "d20" && result.attack}
          rollId={result?.kind === "d20" && result.attack ? result.rollId : null}
          call={result?.kind === "d20" && result.attack ? attackCall : null}
          onCall={setAttackCall}
          setSheet={setSheet}
          grappling={sheet.holdingGrapple}
        />
        <Text tone="tertiary">
          A natural 20 turns Crit on; the next damage roll doubles its dice and turns it
          off. Tap Crit to set it yourself. Every roll lands in the Dice log.
        </Text>
      </div>
    </Stack>
  );
}

/** Hide a rolled number until that throw's dice have stopped, or the player dismisses them. */
function RollHold({
  rollId,
  hold,
  children,
}: {
  rollId?: string | null;
  hold: ReactNode;
  children: ReactNode;
}) {
  const { pendingId } = useRollLog();
  if (rollId == null || rollId !== pendingId) return children;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5" aria-busy="true">
      <LoaderCircle
        className="size-3.5 shrink-0 animate-spin text-gold-soft"
        aria-label="Dice still rolling"
      />
      <span className="min-w-0">{hold}</span>
    </span>
  );
}

function RollReadout({
  result,
  onSwagger,
  onSwaggerSettle,
  swaggerReady,
}: {
  result: ShownRoll;
  onSwagger: () => void;
  onSwaggerSettle: (kind: "failed" | "succeeded") => void;
  swaggerReady: boolean;
}) {
  const gary = useGary();
  const { pendingId } = useRollLog();
  const rolling = result.rollId === pendingId;
  const spinner = (
    <LoaderCircle
      className="size-12 animate-spin text-gold-soft"
      aria-label="Dice still rolling"
    />
  );
  if (result.kind === "damage") {
    return (
      <div className={ROLL_RESULT} aria-busy={rolling}>
        <div className={ROLL_RESULT_LABEL}>
          <Sword className="size-3.5 text-gold" aria-hidden />
          {result.crit ? "Damage · critical hit" : "Damage"}
        </div>
        <div className={ROLL_TOTAL}>{rolling ? spinner : result.total}</div>
        <div className={ROLL_MATH}>
          {rolling
            ? result.hold
            : `${result.dice.length}d${gary.fisticuffsDie} ${result.dice.join("+")} + ${result.bonus} = ${result.total} bludgeoning`}
        </div>
      </div>
    );
  }

  if (result.kind === "brace") {
    return (
      <div className={ROLL_RESULT} aria-busy={rolling}>
        <div className={ROLL_RESULT_LABEL}>
          <ShieldPlus className="size-3.5 text-gold" aria-hidden />
          Brace Up
        </div>
        <div className={ROLL_TOTAL}>{rolling ? spinner : `+${result.total}`}</div>
        <div className={ROLL_MATH}>
          {rolling
            ? result.hold
            : `d${gary.fisticuffsDie} ${result.die} + ${result.bonus} = ${result.total} temp`}
        </div>
        <div className={ROLL_NOTES}>
          {rolling
            ? "Temporary hit points update when the die stops."
            : `Temp HP ${result.tempBefore} → ${result.tempAfter}`}
        </div>
      </div>
    );
  }

  const crit = result.attack && !result.autoFail && result.kept === 20;
  const miss = result.attack && !result.autoFail && result.kept === 1;
  const dice =
    result.dice.length === 1
      ? `d20 ${result.dice[0]}`
      : `${result.dice[0]} & ${result.dice[1]} → keep ${result.kept}`;
  const math = result.autoFail
    ? `${dice} would be ${result.total}`
    : `${dice} ${signed(result.bonus)}${
        result.bonusNote ? ` + ${result.bonusNote}` : ""
      } = ${result.total}${result.swaggerDie ? ` · Swagger +${result.swaggerDie}` : ""}`;

  return (
    <div className={ROLL_RESULT} aria-busy={rolling}>
      <div className={ROLL_RESULT_LABEL}>
        <Dices className="size-3.5 text-gold" aria-hidden />
        {result.label}
      </div>
      <div
        className={cx(
          ROLL_TOTAL,
          !rolling && (result.autoFail || miss) && "text-crimson-soft",
          !rolling && crit && "text-gold-soft",
        )}
      >
        {rolling ? spinner : result.autoFail ? "Fail" : miss ? "Miss" : result.total}
      </div>
      <div className={ROLL_MATH}>{rolling ? result.hold : math}</div>
      {!rolling && crit ? (
        <div className={cx(ROLL_FLAG, "text-verdant")}>
          <Star className="size-4 fill-current" aria-hidden />
          Critical hit
        </div>
      ) : null}
      {!rolling && miss ? (
        <div className={cx(ROLL_FLAG, "text-crimson-soft")}>
          <Skull className="size-4" aria-hidden />
          Natural 1 — automatic miss
        </div>
      ) : null}
      {!rolling && result.autoFail ? (
        <div className={cx(ROLL_FLAG, "text-crimson-soft")}>
          <Ban className="size-4" aria-hidden />
          Automatic failure · {result.autoFail}
        </div>
      ) : null}
      {result.notes ? <div className={ROLL_NOTES}>{result.notes}</div> : null}
      {result.swagger || result.swaggerCall ? (
        <div className="grid w-full grid-cols-1 gap-2">
          <Button
            variant="secondary"
            icon={Sparkles}
            disabled={!result.swagger || !swaggerReady}
            onClick={onSwagger}
          >
            {result.swaggerDie && !rolling
              ? `Swagger +${result.swaggerDie}`
              : "Add Swagger +1d10"}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              disabled={result.swaggerCall !== "pending"}
              onClick={() => onSwaggerSettle("failed")}
            >
              Still failed
            </Button>
            <Button
              variant="secondary"
              disabled={result.swaggerCall !== "pending"}
              onClick={() => onSwaggerSettle("succeeded")}
            >
              Succeeded
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const ROLL_SLOT =
  "flex min-h-[15.5rem] flex-col items-center justify-center gap-1.5 rounded-xl border px-4 py-4 text-center";
const ROLL_EMPTY = "border-dashed border-line text-sm text-faint";
const ROLL_RESULT = cx(
  ROLL_SLOT,
  "animate-pop-in border-gold/30 bg-gradient-to-b from-raised/60 to-well/80 shadow-[0_10px_30px_-18px_rgba(197,160,89,0.6)]",
);
const ROLL_RESULT_LABEL =
  "inline-flex items-center gap-1.5 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-muted";
const ROLL_TOTAL =
  "font-display text-5xl leading-none font-semibold tabular-nums text-ink";
const ROLL_MATH = "text-sm tabular-nums text-muted";
const ROLL_NOTES = "line-clamp-3 text-[0.8rem] leading-snug text-faint";
const ROLL_FLAG = "inline-flex items-center gap-1.5 text-sm font-semibold";

function ActionRolls({
  dice,
  sheet,
  setSheet,
  economy,
  spent = false,
  locked = false,
  choiceId = "",
  onSpend,
}: {
  dice: LineDie[];
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
  economy?: Economy | null;
  /** The move's cost is already paid, so another swing must not pay it again. */
  spent?: boolean;
  /** The move cannot be spent (no Moxie, or that part of the turn is gone). */
  locked?: boolean;
  choiceId?: string;
  /** Pay the move's cost on the first to-hit, and record that swing. */
  onSpend?: (swing: Swing, buffs: ActiveBuff[]) => void;
}) {
  const gary = useGary();
  const paid = useRef(false);

  function pay(swing: Swing, buffs: ActiveBuff[]) {
    if (spent || paid.current || locked) return;
    paid.current = true;
    onSpend?.(swing, buffs);
  }
  const [flash, setFlash] = useState<{
    id: string;
    hold: string;
    line: string;
  } | null>(null);
  const [swaggerDie, setSwaggerDie] = useState<number | null>(null);
  const [swaggerCall, setSwaggerCall] = useState<
    "pending" | "failed" | "succeeded" | null
  >(null);
  const [attackCall, setAttackCall] = useState<"hit" | "miss" | null>(null);
  const [attackRollId, setAttackRollId] = useState<string | null>(null);
  const { record, crit, setCrit, pendingId, edgeFor, setEdge } = useRollLog();
  const { mark } = useTurn();
  const made = (sheet.swings ?? []).filter((swing) => swing.choiceId === choiceId).length;
  const swingCap = choiceId ? swingMax(choiceId) : 1;
  const capped = choiceId !== "" && made >= swingCap;
  const swingsSeen = useRef(made);
  useEffect(() => {
    if (!spent) paid.current = false;
    if (made < swingsSeen.current) {
      setAttackCall(null);
      setAttackRollId(null);
    }
    swingsSeen.current = made;
  }, [spent, made]);
  const effects = effectsFor(sheet, gary);
  const cantAct = effects.cantAct.length > 0;
  const attackBonus = gary.attack - effects.d20Penalty;
  const attackMode = ROLL_SHORT[effects.attack.roll];
  const rolling = flash != null && flash.id === pendingId;

  function rollAttack() {
    if (capped) return;
    const built = resolveD20({
      label: "Unarmed to hit",
      bonus: attackBonus,
      effect: withEdge(effects.attack, edgeFor(choiceId || "attack")),
      attack: true,
      kind: "attack",
      buffs: sheet.buffs,
      roll: rollDie,
    });
    const attackEdge = choiceId || "attack";
    if (edgeFor(attackEdge) !== "normal") setEdge(attackEdge, "normal");
    const isCrit = built.kept === 20;
    const isMiss = built.kept === 1;
    setCrit(isCrit);
    const swing: Swing = {
      id: rollId(),
      part: economy ?? null,
      choiceId,
      spends: made === 0 && Boolean(economy),
    };
    if (made === 0) pay(swing, built.nextBuffs);
    setSheet((current) => ({
      ...current,
      buffs: built.nextBuffs,
      swings: made === 0 && onSpend ? current.swings : [...(current.swings ?? []), swing],
    }));
    const shown =
      built.dice.length === 1
        ? `d20 ${built.kept}`
        : `${built.dice[0]} & ${built.dice[1]} → ${built.kept}`;
    setAttackCall(isCrit ? "hit" : isMiss ? "miss" : null);
    const id = record(built.entry);
    setAttackRollId(id);
    setFlash({
      id,
      hold: `To hit ${built.entry.expression}`,
      line: isMiss
        ? `To hit ${shown} · natural 1, miss`
        : `To hit ${shown} ${signed(attackBonus)} = ${built.total}${
            built.bonusNote ? ` · ${built.bonusNote}` : ""
          }${isCrit ? " · critical hit" : ""}`,
    });
  }

  function rollDamage() {
    if (!dice.includes("attack")) {
      pay(
        { id: rollId(), part: economy ?? null, choiceId, spends: Boolean(economy) },
        sheet.buffs,
      );
    }
    const faces = crit ? 2 : 1;
    const rolled = rollUnarmedDice(faces, gary.fisticuffsDie);
    const total = rolled.dice.reduce((sum, n) => sum + n, 0) + gary.fisticuffsBonus;
    const entry = damageLogEntry(rolled.dice, crit, gary, rolled.rerolls);
    setCrit(false);
    if (economy && !dice.includes("attack")) mark(economy);
    setFlash({
      id: record(entry),
      hold: entry.expression,
      line: `${crit ? "Crit " : ""}${faces}d${gary.fisticuffsDie} ${rolled.dice.join("+")} + ${gary.fisticuffsBonus} = ${total} bludgeoning${
        rolled.rerolls.length > 0 ? ` · reroll ${rolled.rerolls.join(", ")}` : ""
      }`,
    });
  }

  function rollBrace() {
    if (made === 0 && economy) {
      pay({ id: rollId(), part: economy, choiceId, spends: true }, sheet.buffs);
    }
    const die = rollDie(gary.fisticuffsDie);
    const total = die + gary.braceBonus;
    const next = Math.max(sheet.tempHp, total);
    setSheet((s) => ({ ...s, tempHp: Math.max(s.tempHp, total) }));
    const expression = withModifier(`1d${gary.fisticuffsDie}`, gary.braceBonus);
    setFlash({
      id: record({
        label: "Brace Up (temp HP)",
        expression,
        breakdown: withModifier(`d${gary.fisticuffsDie} (${die})`, gary.braceBonus),
        total,
        faces: dieFaces(gary.fisticuffsDie, [die]),
      }),
      hold: expression,
      line: `Brace Up d${gary.fisticuffsDie} ${die} + ${gary.braceBonus} = ${total} temp${
        next === sheet.tempHp
          ? ` · kept ${sheet.tempHp}`
          : ` · temp ${sheet.tempHp} → ${next}`
      }`,
    });
  }

  function rollSwagger() {
    if (!sheet.swagger || sheet.moxie < 1 || swaggerCall) return;
    const die = rollDie(10);
    setSheet((s) => ({ ...s, moxie: clamp(s.moxie - 1, 0, MOXIE_MAX) }));
    setSwaggerDie(die);
    setSwaggerCall("pending");
    setFlash({
      id: record({
        label: "Swagger Streak",
        expression: "1d10",
        breakdown: `d10 (${die})`,
        total: die,
        faces: dieFaces(10, [die]),
      }),
      hold: "1d10",
      line: `Swagger +${die}. Say whether the check still failed.`,
    });
  }

  function settleSwagger(kind: "failed" | "succeeded") {
    if (swaggerCall !== "pending") return;
    if (kind === "failed") {
      setSheet((s) => ({
        ...s,
        moxie: clamp(s.moxie + 1, 0, MOXIE_MAX),
        swagger: false,
      }));
      setFlash((current) =>
        current
          ? {
              ...current,
              line: `Swagger +${swaggerDie ?? 0}. Still failed: Moxie is back, and Swagger is used.`,
            }
          : current,
      );
    } else {
      setFlash((current) =>
        current
          ? {
              ...current,
              line: `Swagger +${swaggerDie ?? 0}. Succeeded: the Moxie stays spent, and Swagger is still ready.`,
            }
          : current,
      );
    }
    setSwaggerCall(kind);
  }

  return (
    <Stack gap={6}>
      <div className="grid grid-cols-2 gap-1.5">
        {dice.includes("attack") ? (
          <div
            className={cx(
              "col-span-2 flex min-h-10 items-center gap-1 rounded-lg border-2 bg-well/70 pr-1",
              edgeFrame(edgeFor(choiceId || "attack")),
            )}
          >
            <button
              type="button"
              className="inline-flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1.5 px-2 text-[0.82rem] font-medium tabular-nums text-inherit disabled:cursor-not-allowed disabled:opacity-40 [&>svg]:size-4"
              disabled={cantAct || locked || capped}
              onClick={rollAttack}
            >
              <Target aria-hidden />
              To hit {signed(attackBonus)}
              {attackMode ? ` ${attackMode}` : ""}
              {choiceId ? ` ${Math.min(made, swingCap)}/${swingCap}` : ""}
            </button>
            <EdgeSwitch id={choiceId || "attack"} label="To hit" />
          </div>
        ) : null}
        {dice.includes("damage") ? (
          <button
            type="button"
            className={cx(LINE_ROLL_BTN, crit && "border-gold/70 text-gold-soft")}
            disabled={cantAct || locked}
            onClick={rollDamage}
          >
            <Sword aria-hidden />
            {crit
              ? `Crit 2d${gary.fisticuffsDie}+${gary.fisticuffsBonus}`
              : `Damage 1d${gary.fisticuffsDie}+${gary.fisticuffsBonus}`}
          </button>
        ) : null}
        {dice.includes("damage") ? <CritToggle /> : null}
        {dice.includes("brace") ? (
          <button
            type="button"
            className={LINE_ROLL_BTN}
            disabled={locked}
            onClick={rollBrace}
          >
            <ShieldPlus aria-hidden />
            Brace Up 1d{gary.fisticuffsDie}+{gary.braceBonus}
          </button>
        ) : null}
        {dice.includes("swagger") ? (
          <button
            type="button"
            className={LINE_ROLL_BTN}
            disabled={!sheet.swagger || sheet.moxie < 1 || swaggerCall !== null}
            onClick={rollSwagger}
          >
            <Sparkles aria-hidden />
            {swaggerDie != null && !rolling
              ? `Swagger +${swaggerDie}`
              : sheet.swagger
                ? "Swagger +1d10"
                : "Swagger used"}
          </button>
        ) : null}
      </div>
      {dice.includes("swagger") ? (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            className={LINE_ROLL_BTN}
            disabled={swaggerCall !== "pending"}
            onClick={() => settleSwagger("failed")}
          >
            Still failed
          </button>
          <button
            type="button"
            className={LINE_ROLL_BTN}
            disabled={swaggerCall !== "pending"}
            onClick={() => settleSwagger("succeeded")}
          >
            Succeeded
          </button>
        </div>
      ) : null}
      {dice.includes("attack") ? (
        <WiredHitFollowup
          rolled={attackRollId != null}
          rollId={attackRollId}
          call={attackCall}
          onCall={setAttackCall}
          setSheet={setSheet}
          grappling={sheet.holdingGrapple}
          finished={capped && attackCall !== null}
        />
      ) : null}
      <div
        className={cx(
          "flex h-11 items-center gap-1.5 rounded-md border px-2.5 text-[0.8rem] leading-4 tabular-nums",
          flash
            ? "border-gold/25 bg-gold/[0.06] text-gold-soft"
            : "border-dashed border-line text-faint",
        )}
        aria-live="polite"
        aria-busy={rolling}
      >
        <Dices className="size-3.5 shrink-0" aria-hidden />
        <span key={flash?.id ?? ""} className="line-clamp-2 animate-pop-in">
          {flash ? (
            <RollHold rollId={flash.id} hold={flash.hold}>
              {flash.line}
            </RollHold>
          ) : (
            "Roll results show here."
          )}
        </span>
      </div>
    </Stack>
  );
}

function planSections(plan: Plan) {
  const free = (plan.choices ?? []).filter((choice) => choice.part === "No action");
  const sections: {
    heading: PlanPart;
    text: string;
    dice: LineDie[];
    cue?: "open" | "on-hit" | "prompted";
  }[] = [];
  const hasCue = (cue: "open" | "on-hit" | "prompted") =>
    free.some((choice) => (choice.cue ?? "open") === cue);
  if (hasCue("open")) {
    sections.push({ heading: "No action", text: "", dice: [], cue: "open" });
  }
  sections.push(
    { heading: "Action", text: plan.action, dice: lineDice(plan.action) },
    { heading: "Bonus Action", text: plan.bonus, dice: lineDice(plan.bonus) },
  );
  if (plan.reaction || plan.choices?.some((choice) => choice.part === "Reaction")) {
    sections.push({
      heading: "Reaction",
      text: plan.reaction ?? "",
      dice: lineDice(plan.reaction ?? ""),
    });
  }
  if (hasCue("on-hit")) {
    sections.push({ heading: "No action", text: "", dice: [], cue: "on-hit" });
  }
  if (hasCue("prompted")) {
    sections.push({ heading: "No action", text: "", dice: [], cue: "prompted" });
  }
  return sections;
}

const DICE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;
const MAX_PER_DIE = 20;
const MAX_MODIFIER = 30;

type DieSides = (typeof DICE_SIDES)[number];
type DicePool = Partial<Record<DieSides, number>>;

function poolGroups(pool: DicePool) {
  return DICE_SIDES.filter((sides) => (pool[sides] ?? 0) > 0)
    .reverse()
    .map((sides) => ({ sides, count: pool[sides] ?? 0 }));
}

function withModifier(text: string, modifier: number) {
  if (modifier === 0) return text;
  return `${text} ${modifier > 0 ? "+" : "−"} ${Math.abs(modifier)}`;
}

function diceExpression(groups: { sides: number; count: number }[], modifier: number) {
  return withModifier(groups.map((g) => `${g.count}d${g.sides}`).join(" + "), modifier);
}

const FLAG_TONE: Record<NonNullable<RollLogEntry["flag"]>, string> = {
  crit: "text-gold-soft",
  miss: "text-crimson-soft",
  fail: "text-crimson-soft",
};

function DiceRoller() {
  const [open, setOpen] = useState(false);
  const [pool, setPool] = useState<DicePool>({ 20: 1 });
  const [modifier, setModifier] = useState(0);
  const { log, record, clear, pendingId } = useRollLog();
  const latest = log[0];
  const now = useNow(open);
  const groups = poolGroups(pool);
  const expression = diceExpression(groups, modifier);

  useEffect(() => {
    if (!open) return;
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function adjust(sides: DieSides, delta: number) {
    setPool((p) => ({
      ...p,
      [sides]: clamp((p[sides] ?? 0) + delta, 0, MAX_PER_DIE),
    }));
  }

  function clearPool() {
    setPool({});
    setModifier(0);
  }

  function roll() {
    if (groups.length === 0) return;
    const rolled = groups.map((g) => ({
      sides: g.sides,
      faces: Array.from({ length: g.count }, () => rollDie(g.sides)),
    }));
    const total =
      rolled.reduce((sum, g) => sum + g.faces.reduce((s, face) => s + face, 0), 0) +
      modifier;
    record({
      label: "Dice tray",
      expression,
      breakdown: withModifier(
        rolled
          .map((g) => `${g.faces.length}d${g.sides} (${g.faces.join(", ")})`)
          .join(" + "),
        modifier,
      ),
      total,
      faces: rolled.flatMap((g) => dieFaces(g.sides, g.faces)),
    });
  }

  const STEP =
    "grid size-7 shrink-0 cursor-pointer place-items-center rounded-md border border-line bg-well/70 text-ink hover:border-gold/50 disabled:cursor-not-allowed disabled:opacity-40";
  const HEADER_BTN =
    "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";
  const SECTION_LABEL =
    "text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-faint";

  return createPortal(
    <div className="fixed right-3 bottom-3 z-40 flex flex-col items-end gap-2">
      {open ? (
        <div
          className="flex h-[min(80vh,600px)] w-[min(300px,calc(100vw-24px))] animate-pop-in flex-col gap-2.5 overflow-hidden rounded-2xl border border-gold/30 bg-surface p-3 shadow-[0_24px_48px_-16px_rgba(0,0,0,0.9)]"
          role="dialog"
          aria-label="Dice"
        >
          <div className="flex h-7 shrink-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-[0.16em] text-gold-soft">
              <Dices className="size-4 shrink-0 text-gold" aria-hidden />
              <span className="truncate">Dice tray</span>
            </div>
            <div className="flex shrink-0 items-center">
              <button
                type="button"
                className={HEADER_BTN}
                disabled={groups.length === 0 && modifier === 0}
                onClick={clearPool}
              >
                <Eraser className="size-3.5" aria-hidden />
                Reset
              </button>
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-1.5">
            {DICE_SIDES.map((n) => {
              const count = pool[n] ?? 0;
              const active = count > 0;
              return (
                <div
                  key={n}
                  className={cx(
                    "grid h-12 grid-cols-3 overflow-hidden rounded-lg border",
                    active
                      ? "border-gold/80 bg-gold/15 text-gold-soft"
                      : "border-line bg-well/70 text-ink",
                  )}
                >
                  <button
                    type="button"
                    className="grid cursor-pointer place-items-center disabled:cursor-not-allowed disabled:opacity-30"
                    aria-label={`Remove a d${n}`}
                    disabled={count === 0}
                    onClick={() => adjust(n, -1)}
                  >
                    <Minus className="size-3.5" aria-hidden />
                  </button>
                  <span className="flex flex-col items-center justify-center px-0.5">
                    <span className="text-[0.68rem] leading-none font-medium tabular-nums">
                      d{n}
                    </span>
                    <span
                      className={cx(
                        "mt-0.5 text-xs leading-none font-semibold tabular-nums",
                        active ? "" : "text-faint",
                      )}
                    >
                      {count}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="grid cursor-pointer place-items-center disabled:cursor-not-allowed disabled:opacity-30"
                    aria-label={`Add a d${n}`}
                    disabled={count >= MAX_PER_DIE}
                    onClick={() => adjust(n, 1)}
                  >
                    <Plus className="size-3.5" aria-hidden />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex h-9 shrink-0 items-center justify-between gap-2 rounded-lg bg-well/60 pr-1 pl-2.5">
            <span className="text-sm text-muted">Modifier</span>
            <span className="flex items-center gap-1">
              <button
                type="button"
                className={STEP}
                aria-label="Lower modifier"
                disabled={modifier <= -MAX_MODIFIER}
                onClick={() => setModifier((m) => Math.max(-MAX_MODIFIER, m - 1))}
              >
                <Minus className="size-3.5" aria-hidden />
              </button>
              <span className="w-[3ch] text-center text-sm font-semibold tabular-nums">
                {signed(modifier)}
              </span>
              <button
                type="button"
                className={STEP}
                aria-label="Raise modifier"
                disabled={modifier >= MAX_MODIFIER}
                onClick={() => setModifier((m) => Math.min(MAX_MODIFIER, m + 1))}
              >
                <Plus className="size-3.5" aria-hidden />
              </button>
            </span>
          </div>

          <Button
            variant="primary"
            icon={Dices}
            className="w-full shrink-0"
            disabled={groups.length === 0}
            onClick={roll}
          >
            <span className="min-w-0 truncate">
              {groups.length === 0 ? "Add a die" : `Roll ${expression}`}
            </span>
          </Button>

          <div
            className={cx(
              "flex h-[6.5rem] shrink-0 flex-col rounded-xl border px-2.5 pt-1.5 pb-2 text-center",
              latest ? "border-gold/45 bg-gold/[0.07]" : "border-line bg-well/50",
            )}
          >
            <div className="flex h-4 shrink-0 items-center justify-between gap-2">
              <span className={SECTION_LABEL}>Latest roll</span>
              {latest ? (
                <time
                  className="text-[0.68rem] tabular-nums text-muted"
                  dateTime={new Date(latest.at).toISOString()}
                  title={clockTime(latest.at)}
                >
                  {timeAgo(latest.at, now)}
                </time>
              ) : null}
            </div>
            {latest ? (
              <div
                className="flex min-h-0 flex-1 flex-col items-center justify-center"
                aria-busy={latest.id === pendingId}
              >
                {latest.id === pendingId ? (
                  <LoaderCircle
                    className="size-8 animate-spin text-gold-soft"
                    aria-label="Dice still rolling"
                  />
                ) : (
                  <div
                    key={latest.id}
                    className={cx(
                      "animate-pop-in font-display text-[2.4rem] leading-none font-semibold tabular-nums",
                      latest.flag ? FLAG_TONE[latest.flag] : "text-gold-soft",
                    )}
                  >
                    {latest.result ?? latest.total}
                  </div>
                )}
                <div className="mt-1 line-clamp-2 h-8 w-full text-[0.72rem] leading-4 tabular-nums text-faint">
                  <span className="text-muted">{latest.label}</span>
                  {" · "}
                  {latest.id === pendingId ? latest.expression : latest.breakdown}
                </div>
              </div>
            ) : (
              <span className="grid flex-1 place-items-center text-[0.8rem] text-faint">
                Nothing rolled yet.
              </span>
            )}
          </div>

          <div className="flex h-6 shrink-0 items-center justify-between gap-2">
            <span className={SECTION_LABEL}>
              Roll log{log.length > 0 ? ` · ${log.length}` : ""}
            </span>
            <button
              type="button"
              className={HEADER_BTN}
              disabled={log.length === 0}
              onClick={clear}
            >
              <Trash2 className="size-3.5" aria-hidden />
              Clear log
            </button>
          </div>

          <ol className="m-0 flex min-h-0 flex-1 list-none flex-col gap-1 overflow-y-auto border-t border-line p-0 pt-2">
            {log.length > 0 ? (
              log.map((entry, i) => (
                <li
                  key={entry.id}
                  title={`${entry.label} · ${clockTime(entry.at)}`}
                  className={cx(
                    "flex h-11 shrink-0 items-center gap-2 rounded-lg border px-2 tabular-nums",
                    i === 0 ? "border-gold/45 bg-gold/[0.07]" : "border-transparent",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[0.8rem] text-ink/90">
                        {entry.label}
                      </span>
                      {i === 0 ? (
                        <span className="shrink-0 rounded bg-gold/20 px-1 text-[0.58rem] font-semibold tracking-[0.1em] text-gold-soft uppercase">
                          Latest
                        </span>
                      ) : null}
                    </div>
                    <div className="truncate text-[0.7rem] text-faint">
                      {entry.expression} ·{" "}
                      <time dateTime={new Date(entry.at).toISOString()}>
                        {timeAgo(entry.at, now)}
                      </time>
                    </div>
                  </div>
                  {entry.id === pendingId ? (
                    <LoaderCircle
                      className="size-4 shrink-0 animate-spin text-gold-soft"
                      aria-label="Dice still rolling"
                    />
                  ) : (
                    <span
                      className={cx(
                        "shrink-0 text-base font-semibold",
                        entry.flag
                          ? FLAG_TONE[entry.flag]
                          : i === 0
                            ? "text-gold-soft"
                            : "text-ink",
                      )}
                    >
                      {entry.result ?? entry.total}
                    </span>
                  )}
                </li>
              ))
            ) : (
              <li className="text-[0.8rem] text-faint">No rolls yet.</li>
            )}
          </ol>
        </div>
      ) : null}
      <button
        type="button"
        className={cx(
          "grid h-14 w-40 grid-cols-[3.25rem_1fr] overflow-hidden rounded-full border font-display text-sm font-semibold tracking-[0.12em] uppercase shadow-[0_12px_28px_-8px_rgba(0,0,0,0.85)] transition-colors",
          open
            ? "border-gold/60 bg-surface text-gold-soft"
            : "border-gold bg-gradient-to-b from-gold-soft to-gold text-void",
        )}
        aria-expanded={open}
        aria-label={
          latest
            ? `Dice, latest ${latest.id === pendingId ? "rolling" : (latest.result ?? latest.total)}`
            : "Dice"
        }
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className="grid place-items-center border-r border-void/15 font-display text-lg tabular-nums"
          aria-hidden
        >
          {!latest ? (
            "—"
          ) : latest.id === pendingId ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : (
            (latest.result ?? latest.total)
          )}
        </span>
        <span className="inline-flex items-center justify-center gap-1.5">
          {open ? (
            <X className="size-5" aria-hidden />
          ) : (
            <Dices className="size-5" aria-hidden />
          )}
          Dice
        </span>
      </button>
    </div>,
    document.body,
  );
}

type MainTab = "play" | "hit" | "roll" | "conds" | "rest" | "gear" | "bio";

/** Plain-language state for the AI voice prompt. */
function personaStatus(sheet: Sheet, gary: GaryStats) {
  const effects = effectsFor(sheet, gary);
  if (diedOf(sheet) === "saves") return "Gary is dead (three failed death saves).";
  if (effects.dead) return "Gary is dead (Exhaustion 6).";
  const parts = [
    `HP ${sheet.hp} of ${gary.hpMax}${isBloodied(sheet.hp, gary) ? " (bloodied, hurting)" : ""}`,
    `Moxie ${sheet.moxie} of ${MOXIE_MAX}`,
  ];
  if (sheet.tempHp > 0) parts.push(`${sheet.tempHp} temp HP`);
  if (sheet.digDeepActive) parts.push("Dig Deep active (gritting through it)");
  if (sheet.exhaustion > 0) parts.push(`Exhaustion ${sheet.exhaustion}`);
  if (sheet.buffs.length > 0) {
    parts.push(`buffs: ${sheet.buffs.map((buff) => buffName(buff)).join(", ")}`);
  }
  const conditions = activeConditions(sheet).map((c) => c.label);
  parts.push(
    conditions.length > 0 ? `conditions: ${conditions.join(", ")}` : "no conditions",
  );
  return `${parts.join("; ")}.`;
}

function planChoiceFrom(action: GameAction | CustomAction): PlanChoice {
  return {
    id: action.id,
    label: action.name,
    detail: action.summary,
    part: PART_LABEL[action.part],
    cost: action.moxie,
    apply: "apply" in action ? action.apply : "moxie",
    group: "group" in action ? action.group : undefined,
    dice: "dice" in action && action.dice ? [...action.dice] : undefined,
    auto: "auto" in action ? action.auto : undefined,
    cue: actionCue(action.id),
  };
}

function replaceLastSnap(list: PlaySnap[], id: string, after: Sheet): PlaySnap[] {
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i]?.id === id) {
      return list.map((snap, index) => (index === i ? { ...snap, after } : snap));
    }
  }
  return list;
}

function armorClass(gary: GaryStats, sheet: Sheet) {
  return gary.ac + (sheet.holdingGrapple ? 2 : 0) + acBonus(sheet.buffs ?? []);
}

function moveLine(ids: string[], custom: { id: string; name: string }[]) {
  return ids
    .map(
      (id) =>
        ACTIONS.find((action) => action.id === id)?.name ??
        custom.find((action) => action.id === id)?.name ??
        id,
    )
    .join(" · ");
}

function PlayPick({
  title,
  detail,
  moves,
  variant = "secondary",
  icon: Icon,
  disabled,
  onClick,
}: {
  title: string;
  detail: string;
  moves?: string;
  variant?: "primary" | "secondary" | "ghost";
  icon: LucideIcon;
  disabled?: boolean;
  onClick: () => void;
}) {
  const text = [detail, moves].filter(Boolean).join(" ");
  return (
    <div className="flex items-center gap-1">
      <Button
        variant={variant}
        icon={Icon}
        disabled={disabled}
        onClick={onClick}
        className="min-h-11 min-w-0 flex-1"
      >
        {title}
      </Button>
      {text ? <Explain label={title} text={text} size="md" iconOnly /> : null}
    </div>
  );
}

function TurnStrip({ swings, onNewTurn }: { swings: Swing[]; onNewTurn: () => void }) {
  const { turn, toggle } = useTurn();
  const parts: { id: Economy; label: string }[] = [
    { id: "action", label: "Action" },
    { id: "bonus", label: "Bonus" },
    { id: "reaction", label: "Reaction" },
  ];
  return (
    <div className="grid grid-cols-4 gap-1" aria-label="This turn">
      {parts.map((part) => {
        const fromRoll = swingSpends(swings, part.id);
        const used = turn[part.id] || fromRoll;
        return (
          <button
            key={part.id}
            type="button"
            aria-pressed={used}
            className={cx(
              "flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-lg border px-1 text-sm font-semibold",
              used
                ? "border-line bg-well/40 text-faint"
                : "border-gold/40 bg-gold/10 text-gold-soft",
            )}
            onClick={() => {
              if (!fromRoll) toggle(part.id);
            }}
          >
            {part.label}
            <span className="text-[0.62rem] font-medium tracking-wide uppercase">
              {used ? "Used" : "Ready"}
            </span>
          </button>
        );
      })}
      <button
        type="button"
        className="min-h-11 cursor-pointer rounded-lg border border-line bg-well/70 text-sm font-semibold text-ink hover:border-gold/50"
        onClick={onNewTurn}
      >
        New turn
      </button>
    </div>
  );
}

const BARDIC_DICE = [6, 8, 10, 12] as const;

function BuffControl({
  sheet,
  setSheet,
}: {
  sheet: Sheet;
  setSheet: (next: Sheet | ((prev: Sheet) => Sheet)) => void;
}) {
  const [open, setOpen] = useState(false);
  const buffs = sheet.buffs ?? [];
  const summary =
    buffs.length === 0 ? "None" : buffs.map((buff) => buffName(buff)).join(" · ");

  function add(kind: BuffKind, extra?: { die?: number; ability?: Ability }) {
    setSheet((current) => ({
      ...current,
      buffs: upsertBuff(current.buffs ?? [], makeBuff(kind, extra)),
    }));
  }

  return (
    <>
      <button
        type="button"
        className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg border border-line bg-well/60 px-3 text-left hover:border-gold/40"
        onClick={() => setOpen(true)}
      >
        <Sparkles className="size-4 shrink-0 text-gold" aria-hidden />
        <span className="shrink-0 text-[0.7rem] font-semibold tracking-[0.12em] text-muted uppercase">
          Buffs
        </span>
        <span className="min-w-0 flex-1 truncate text-sm text-ink">{summary}</span>
      </button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Buffs on Gary"
        icon={Sparkles}
      >
        <Stack gap={12}>
          <Text tone="secondary">
            Tap a spell someone cast on him. One-shot dice (Guidance, Resistance, Bardic
            Inspiration) ride the next roll they fit and then drop off. Pause one if that
            roll should not spend it. Bless and Shield of Faith stay until you remove
            them.
          </Text>
          <Stack gap={6}>
            {buffs.length === 0 ? (
              <Text tone="tertiary">Nothing on him right now.</Text>
            ) : (
              buffs.map((buff) => (
                <div
                  key={buff.id}
                  className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-2"
                >
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {buffName(buff)}
                    {buff.armed ? "" : " · paused"}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setSheet((current) => ({
                        ...current,
                        buffs: setBuffArmed(current.buffs ?? [], buff.id, !buff.armed),
                      }))
                    }
                  >
                    {buff.armed ? "Pause" : "Arm"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setSheet((current) => ({
                        ...current,
                        buffs: removeBuff(current.buffs ?? [], buff.id),
                      }))
                    }
                  >
                    Remove
                  </Button>
                </div>
              ))
            )}
          </Stack>
          <Stack gap={6}>
            {(
              [
                ["guidance", "Guidance"],
                ["resistance", "Resistance"],
                ["bless", "Bless"],
                ["shield", "Shield of Faith +2 AC"],
              ] as const
            ).map(([kind, label]) => (
              <div key={kind} className="flex flex-col gap-1">
                <Button variant="secondary" onClick={() => add(kind)}>
                  {label}
                </Button>
                <Text tone="tertiary">{buffRules(kind)}</Text>
              </div>
            ))}
            <Text tone="tertiary">Bardic Inspiration die</Text>
            <div className="grid grid-cols-4 gap-1">
              {BARDIC_DICE.map((die) => (
                <Button
                  key={die}
                  variant="secondary"
                  onClick={() => add("bardic", { die })}
                >
                  d{die}
                </Button>
              ))}
            </div>
            <Text tone="tertiary">{buffRules("bardic")}</Text>
            <Text tone="tertiary">Advantage on checks</Text>
            <div className="grid grid-cols-3 gap-1">
              {ABILITIES.map((ability) => (
                <Button
                  key={ability.id}
                  variant="secondary"
                  onClick={() => add("advantage", { ability: ability.id })}
                >
                  {ability.label}
                </Button>
              ))}
            </div>
            <Text tone="tertiary">{buffRules("advantage")}</Text>
          </Stack>
        </Stack>
      </Drawer>
    </>
  );
}

export function GaryCombatTool() {
  const [phase, setPhase] = useState<Phase>("timing");
  const [timing, setTiming] = useState<Timing | null>(null);
  const [selectedGoal, setSelectedGoal] = useState<Goal | null>(null);
  const [staticPlan, setStaticPlan] = useState<Plan | null>(null);
  const sheetHistory = useUndoableState<Sheet>(
    "gary-grapplesauce-combat:sheet",
    DEFAULT_SHEET,
    { normalize: normalizeSheet, describe: describeSheetChange },
  );
  const inventory = useUndoableState<Inventory>(
    "gary-grapplesauce-combat:inventory",
    DEFAULT_INVENTORY,
    {
      normalize: normalizeInventory,
      describe: describeInventory,
      coalesceMs: 4000,
    },
  );
  const gary = useMemo(() => computeGary(inventory.value.items), [inventory.value.items]);
  const hpMax = gary.hpMax;
  const sheetRaw = sheetHistory.value;
  const setSheetRaw = sheetHistory.set;
  // Taking off a Con item can drop max HP below current HP.
  const sheet = useMemo(
    () => (sheetRaw.hp > hpMax ? { ...sheetRaw, hp: hpMax } : sheetRaw),
    [sheetRaw, hpMax],
  );
  const setSheet = useCallback(
    (next: Sheet | ((prev: Sheet) => Sheet)) =>
      setSheetRaw((prev) => {
        const current = prev.hp > hpMax ? { ...prev, hp: hpMax } : prev;
        const value = typeof next === "function" ? next(current) : next;
        return value.hp > hpMax ? { ...value, hp: hpMax } : value;
      }),
    [setSheetRaw, hpMax],
  );
  const [tab, setTab] = usePersistentState<MainTab>(
    "gary-grapplesauce-combat:tab",
    "play",
  );
  const [usedIds, setUsedIds] = useState<string[]>([]);
  const [snaps, setSnaps] = useState<PlaySnap[]>([]);
  const [listSnaps, setListSnaps] = useState<PlaySnap[]>([]);
  const [listNote, setListNote] = useState<string | null>(null);
  const [listRoll, setListRoll] = useState<HeldRoll>(null);
  const [listHaymaker, setListHaymaker] = useState<"pending" | "hit" | "miss" | null>(
    null,
  );
  const [listSwagger, setListSwagger] = useState<
    "pending" | "failed" | "succeeded" | null
  >(null);
  const [playbookId, setPlaybookId] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [customActions, setCustomActions] = usePersistentState<CustomAction[]>(
    "gary-grapplesauce-combat:custom-actions",
    [],
  );
  const [customPlaybooks, setCustomPlaybooks] = usePersistentState<CustomPlaybook[]>(
    "gary-grapplesauce-combat:custom-playbooks",
    [],
  );
  const [receipt, setReceipt] = useState<string | null>(null);
  const [receiptRoll, setReceiptRoll] = useState<HeldRoll>(null);
  const [haymakerCall, setHaymakerCall] = useState<"pending" | "hit" | "miss" | null>(
    null,
  );
  const [swaggerCall, setSwaggerCall] = useState<
    "pending" | "failed" | "succeeded" | null
  >(null);
  const [rollLog, setRollLog] = usePersistentState<RollLogEntry[]>(
    "gary-grapplesauce-combat:roll-log",
    [],
  );
  const [crit, setCrit] = usePersistentState("gary-grapplesauce-combat:crit", false);
  const [edges, setEdges] = useState<Record<string, RollEdge>>({});
  const edgeFor = useCallback((id: string) => edges[id] ?? "normal", [edges]);
  const setEdge = useCallback((id: string, next: RollEdge) => {
    setEdges((current) => {
      if ((current[id] ?? "normal") === next) return current;
      if (next === "normal") {
        if (!(id in current)) return current;
        const rest = { ...current };
        delete rest[id];
        return rest;
      }
      return { ...current, [id]: next };
    });
  }, []);
  const [dicePrefs] = useDicePrefs();
  const [premiere, setPremiere] = useState<RollLogEntry | null>(null);
  const [settledRollId, setSettledRollId] = useState<string | null>(null);
  const noteSettled = useCallback((id: string) => setSettledRollId(id), []);
  const pendingId = premiere && settledRollId !== premiere.id ? premiere.id : null;
  const [motionSeen, setMotionSeen] = useState(dicePrefs.motion);
  if (dicePrefs.motion !== motionSeen) {
    setMotionSeen(dicePrefs.motion);
    if (!dicePrefs.motion) setPremiere(null);
  }
  const dismissDice = useCallback(() => setPremiere(null), []);
  const rollApi = useMemo<RollLogApi>(
    () => ({
      log: rollLog,
      pendingId,
      record: (roll) => {
        const entry: RollLogEntry = { ...roll, id: rollId(), at: Date.now() };
        setRollLog((prev) => [entry, ...prev].slice(0, ROLL_LOG_MAX));
        if (dicePrefs.motion && entry.faces && entry.faces.length > 0) {
          setPremiere(entry);
          if (dicePrefs.sound) {
            const shown = entry.faces.reduce(
              (count, face) => count + (face.sides === 100 ? 2 : 1),
              0,
            );
            playDiceSound(shown, entry.flag);
          }
        }
        return entry.id;
      },
      clear: () => setRollLog([]),
      crit,
      setCrit,
      edgeFor,
      setEdge,
    }),
    [
      rollLog,
      setRollLog,
      crit,
      setCrit,
      edgeFor,
      setEdge,
      dicePrefs.motion,
      dicePrefs.sound,
      pendingId,
    ],
  );
  const [turnRaw, setTurnRaw] = usePersistentState<TurnTrack>(
    "gary-grapplesauce-combat:turn",
    FRESH_TURN,
  );
  const turnTrack = normalizeTurn(turnRaw);
  const setTurn = useCallback(
    (next: TurnTrack | ((prev: TurnTrack) => TurnTrack)) => {
      setTurnRaw((prev) => {
        const current = normalizeTurn(prev);
        return typeof next === "function" ? next(current) : next;
      });
    },
    [setTurnRaw],
  );
  const turnApi = useMemo<TurnApi>(
    () => ({
      turn: turnTrack,
      setTurn,
      mark: (part) => setTurn((current) => ({ ...current, [part]: true })),
      toggle: (part) => setTurn((current) => ({ ...current, [part]: !current[part] })),
      reset: () => setTurn({ ...FRESH_TURN }),
    }),
    [turnTrack, setTurn],
  );
  const swingKey = (sheet.swings ?? [])
    .filter((swing) => swing.spends)
    .map((swing) => swing.choiceId)
    .join("|");
  const swingSpentIds = useRef(swingKey);
  useEffect(() => {
    const now = new Set(swingKey.split("|").filter(Boolean));
    const before = new Set(swingSpentIds.current.split("|").filter(Boolean));
    swingSpentIds.current = swingKey;
    const dropped = [...before].filter((id) => !now.has(id));
    if (dropped.length === 0) return;
    setUsedIds((ids) => ids.filter((id) => !dropped.includes(id)));
  }, [swingKey]);

  // Migrate the old moxie-only key once. The sheet in the store wins.
  useEffect(() => {
    const hidden = "table-tools:gary-grapplesauce-combat:dice-hidden";
    const moxieKey = "table-tools:gary-grapplesauce-combat:moxie";
    const sheetKey = "table-tools:gary-grapplesauce-combat:sheet";
    try {
      localStorage.removeItem(hidden);
      storeRemove(hidden);
      const legacy = storeGet(moxieKey);
      if (legacy != null && storeGet(sheetKey) == null) {
        const moxie = clamp(JSON.parse(legacy) as number, 0, MOXIE_MAX);
        setSheet((s) => ({ ...s, moxie }));
        storeRemove(moxieKey);
        localStorage.removeItem(moxieKey);
      }
    } catch {
      // ignore
    }
  }, [setSheet]);

  const liveGoalPlan = useMemo(() => {
    if (!selectedGoal) return null;
    const option = GOAL_OPTIONS.find((g) => g.id === selectedGoal);
    if (!option || (usedIds.length === 0 && option.cost > sheet.moxie)) return null;
    // Keep the "you had Moxie" plan on screen after the tap spends the last point.
    const forPlan =
      usedIds.length > 0 ? { ...sheet, moxie: Math.max(sheet.moxie, 1) } : sheet;
    return planFor(selectedGoal, forPlan, gary);
  }, [selectedGoal, sheet, gary, usedIds.length]);

  const activePlaybook = [...customPlaybooks, ...PLAYBOOKS].find(
    (book) => book.id === playbookId,
  );
  const playbookPlan = useMemo(() => {
    if (!activePlaybook) return null;
    const choices: PlanChoice[] = [];
    for (const id of activePlaybook.actionIds) {
      const builtin = ACTIONS.find((action) => action.id === id);
      const custom = customActions.find((action) => action.id === id);
      if (builtin) {
        if (!usedIds.includes(builtin.id) && !actionAvailable(builtin, sheet)) continue;
        choices.push({
          id: builtin.id,
          label: builtin.name,
          detail: builtin.summary,
          part: PART_LABEL[builtin.part],
          cost: builtin.moxie,
          apply: builtin.apply,
          dice: builtin.dice ? [...builtin.dice] : undefined,
          auto: builtin.auto,
          group: builtin.group,
          cue: actionCue(builtin.id),
        });
      } else if (custom) {
        choices.push({
          id: custom.id,
          label: custom.name,
          detail: custom.summary || "Custom action.",
          part: PART_LABEL[custom.part],
          cost: custom.moxie,
          apply: "moxie",
          group:
            custom.part === "bonus"
              ? "bonus"
              : custom.part === "reaction"
                ? "reaction"
                : undefined,
        });
      }
    }
    const builtinBook = PLAYBOOKS.find((book) => book.id === activePlaybook.id);
    return {
      title: activePlaybook.title,
      action: "",
      bonus: "",
      reaction: "",
      cost: 0,
      costLabel: builtinBook?.tag ?? "Yours",
      why: activePlaybook.blurb,
      gym: builtinBook?.gym ?? activePlaybook.blurb,
      apply: "none" as const,
      choices,
    };
  }, [activePlaybook, customActions, sheet, usedIds]);

  const plan = playbookPlan ?? (selectedGoal ? liveGoalPlan : staticPlan);

  const selectedOption = GOAL_OPTIONS.find((g) => g.id === selectedGoal);
  const goalUnaffordable =
    phase === "result" &&
    selectedGoal != null &&
    usedIds.length === 0 &&
    (selectedOption == null || selectedOption.cost > sheet.moxie);
  if (goalUnaffordable) {
    setSelectedGoal(null);
    setUsedIds([]);
    clearPlayReceipt();
    setHaymakerCall(null);
    setSwaggerCall(null);
    setSnaps([]);
    setPhase("goal");
  }

  const planTitle = plan?.title ?? "";
  const [trackedTitle, setTrackedTitle] = useState(planTitle);
  if (planTitle !== trackedTitle) {
    setTrackedTitle(planTitle);
    setUsedIds([]);
    clearPlayReceipt();
    setHaymakerCall(null);
    setSwaggerCall(null);
    setSnaps([]);
  }

  function resetDecision() {
    setPhase("timing");
    setTiming(null);
    setSelectedGoal(null);
    setStaticPlan(null);
    setPlaybookId(null);
    setUsedIds([]);
    clearPlayReceipt();
    setHaymakerCall(null);
    setSwaggerCall(null);
    setSnaps([]);
  }

  function goBack() {
    if (phase === "result" && timing === "turn") {
      setPhase("goal");
      setPlaybookId(null);
      setStaticPlan(null);
      setUsedIds([]);
      clearPlayReceipt();
      setHaymakerCall(null);
      setSwaggerCall(null);
      setSnaps([]);
      return;
    }
    if (phase === "result" && timing === "reaction") {
      setPhase("reaction");
      setPlaybookId(null);
      setStaticPlan(null);
      setUsedIds([]);
      clearPlayReceipt();
      setHaymakerCall(null);
      setSwaggerCall(null);
      setSnaps([]);
      return;
    }
    resetDecision();
  }

  function rollAuto(choice: PlanChoice, tempBefore: number) {
    let rolled = "";
    let nextTemp = tempBefore;
    let held: HeldRoll = null;
    if (choice.auto === "brace") {
      const die = rollDie(gary.fisticuffsDie);
      const total = die + gary.braceBonus;
      nextTemp = Math.max(tempBefore, total);
      const expression = withModifier(`1d${gary.fisticuffsDie}`, gary.braceBonus);
      rolled = `Rolled d${gary.fisticuffsDie} ${die} + ${gary.braceBonus} = ${total} temp HP${
        nextTemp === tempBefore
          ? ` (kept ${tempBefore})`
          : ` (${tempBefore} → ${nextTemp})`
      }.`;
      held = {
        id: rollApi.record({
          label: "Brace Up (temp HP)",
          expression,
          breakdown: withModifier(`d${gary.fisticuffsDie} (${die})`, gary.braceBonus),
          total,
          faces: dieFaces(gary.fisticuffsDie, [die]),
        }),
        hold: expression,
      };
    } else if (choice.auto === "swagger") {
      const die = rollDie(10);
      rolled = `Rolled +${die}. Add it to the failed check.`;
      held = {
        id: rollApi.record({
          label: "Swagger Streak",
          expression: "1d10",
          breakdown: `d10 (${die})`,
          total: die,
          faces: dieFaces(10, [die]),
        }),
        hold: "1d10",
      };
    }
    return { rolled, nextTemp, held };
  }

  function clearPlayReceipt() {
    setReceipt(null);
    setReceiptRoll(null);
  }

  function releaseEconomy(id: string) {
    const part =
      ACTIONS.find((action) => action.id === id)?.part ??
      customActions.find((action) => action.id === id)?.part;
    const key = economyKey(part);
    if (key) setTurn((current) => ({ ...current, [key]: false }));
  }

  function undoLastMove() {
    const snap = snaps[snaps.length - 1];
    if (!snap) return;
    releaseEconomy(snap.id);
    setSheet((current) => ({
      ...revertSnap(current, snap),
      swings: (current.swings ?? []).filter((swing) => swing.choiceId !== snap.id),
    }));
    setSnaps((list) => list.slice(0, -1));
    setUsedIds((ids) => ids.filter((id) => id !== snap.id));
    if (snap.id === "haymaker") setHaymakerCall(null);
    if (snap.id === "swagger") setSwaggerCall(null);
    clearPlayReceipt();
  }

  function pickTiming(next: Timing) {
    setTiming(next);
    setSelectedGoal(null);
    setStaticPlan(null);
    setPlaybookId(next === "check-fail" ? "failed-roll" : null);
    setUsedIds([]);
    clearPlayReceipt();
    setHaymakerCall(null);
    setSwaggerCall(null);
    setSnaps([]);
    if (next === "check-fail") {
      setPhase("result");
      return;
    }
    if (next === "reaction") {
      setPhase("reaction");
      return;
    }
    setPhase("goal");
  }

  function pickPlaybook(id: string) {
    setPlaybookId(id);
    setSelectedGoal(null);
    setStaticPlan(null);
    setUsedIds([]);
    clearPlayReceipt();
    setHaymakerCall(null);
    setSwaggerCall(null);
    setSnaps([]);
    setPhase("result");
  }

  function pickReaction(kind: ReactionKind) {
    setPlaybookId(null);
    setSelectedGoal(null);
    setStaticPlan(reactionPlan(kind, gary));
    setUsedIds([]);
    clearPlayReceipt();
    setHaymakerCall(null);
    setSwaggerCall(null);
    setSnaps([]);
    setPhase("result");
  }

  function commitChoice(choice: PlanChoice, swing?: Swing, buffs?: ActiveBuff[]) {
    if (usedIds.includes(choice.id)) return;
    if (
      choice.group &&
      usedIds.some(
        (id) => plan?.choices?.find((c) => c.id === id)?.group === choice.group,
      )
    ) {
      return;
    }
    const spent = economyKey(choice.part);
    if (spent && turnTrack[spent]) return;
    if (choice.apply === "moxie" && sheet.moxie < choice.cost) return;
    if (choice.apply === "dig-deep" && !sheet.digDeep) return;
    if (choice.apply === "dig-deep-exhaustion" && !canDigDeepAgain(sheet.exhaustion))
      return;
    if (choice.apply === "swagger" && (!sheet.swagger || sheet.moxie < 1)) return;
    if (choice.apply === "bloodied-unbowed" && !sheet.bloodiedUnbowed) return;
    if (choice.apply === "guarded-mind" && !sheet.guardedMind) return;
    if (
      choice.apply === "down-but-not-out" &&
      (!sheet.downButNotOut || !isBloodied(sheet.hp, gary))
    ) {
      return;
    }

    const moxieBefore = sheet.moxie;
    const tempBefore = sheet.tempHp;
    const auto = rollAuto(choice, tempBefore);

    const nextSheet = applySpend(sheet, choice, {
      bloodied: isBloodied(sheet.hp, gary),
      braceTemp: choice.auto === "brace" ? auto.nextTemp : undefined,
    });
    if (swing) nextSheet.swings = [...(sheet.swings ?? []), swing];
    if (buffs) nextSheet.buffs = buffs;
    setSheet(nextSheet);
    setSnaps((list) => [
      ...list.filter((snap) => snap.id !== choice.id),
      { id: choice.id, before: sheet, after: nextSheet },
    ]);

    const moxieAfter = clamp(
      moxieBefore - Math.max(choice.cost, choice.apply === "swagger" ? 1 : 0),
      0,
      MOXIE_MAX,
    );
    const bloodiedNow = isBloodied(sheet.hp, gary);
    const paid =
      choice.id === "haymaker"
        ? `Moxie ${moxieBefore} → ${moxieAfter}. On a hit, tap Hit and the point comes back. On a miss, tap Miss.`
        : choice.apply === "moxie"
          ? choice.cost > 0
            ? `Moxie ${moxieBefore} → ${moxieAfter}.`
            : ""
          : choice.apply === "bloodied-unbowed"
            ? bloodiedNow
              ? `Moxie ${moxieBefore} → ${MOXIE_MAX}. Temp HP ${tempBefore} → ${Math.max(tempBefore, 36)}.`
              : `Moxie ${moxieBefore} → ${MOXIE_MAX}. Not bloodied, so no temporary hit points.`
            : choice.apply === "dig-deep"
              ? "Dig Deep is on for 10 minutes: resist bludgeoning, piercing, and slashing, and ignore Exhaustion below 6."
              : choice.apply === "dig-deep-exhaustion"
                ? `Exhaustion ${sheet.exhaustion} → ${sheet.exhaustion + 1}. The use is restored. Turning it on is a Bonus Action.`
                : choice.apply === "guarded-mind"
                  ? "Guarded Mind: the save succeeds. Spent until a short rest."
                  : choice.apply === "down-but-not-out"
                    ? `Down But Not Out: unarmed damage +${3 + sheet.exhaustion} for 1 minute.`
                    : `Moxie ${moxieBefore} → ${moxieAfter}. If the check still fails, tap Still failed. If it succeeds, tap Succeeded.`;
    setReceipt([choice.label, auto.rolled, paid].filter(Boolean).join(" "));
    setReceiptRoll(auto.held);
    setUsedIds((ids) => (ids.includes(choice.id) ? ids : [...ids, choice.id]));
    if (spent && !swing) turnApi.mark(spent);
    if (choice.id === "haymaker") setHaymakerCall("pending");
    if (choice.id === "swagger") setSwaggerCall("pending");
  }

  function settleHaymaker(hit: boolean) {
    if (haymakerCall !== "pending") return;
    if (hit) {
      const next = { ...sheet, moxie: clamp(sheet.moxie + 1, 0, MOXIE_MAX) };
      setSheet(next);
      setSnaps((list) =>
        list.map((snap) => (snap.id === "haymaker" ? { ...snap, after: next } : snap)),
      );
      setReceipt(
        "Haymaker hit. The Moxie point is back, and that attack deals maximum damage.",
      );
    } else {
      setReceipt("Haymaker missed. The Moxie point stays spent.");
    }
    setHaymakerCall(hit ? "hit" : "miss");
  }

  function settleSwagger(kind: "failed" | "succeeded") {
    if (swaggerCall !== "pending") return;
    if (kind === "failed") {
      const next = {
        ...sheet,
        moxie: clamp(sheet.moxie + 1, 0, MOXIE_MAX),
        swagger: false,
      };
      setSheet(next);
      setSnaps((list) =>
        list.map((snap) => (snap.id === "swagger" ? { ...snap, after: next } : snap)),
      );
      setReceipt(
        "The check still failed. The Moxie point is back, and Swagger is used until a rest.",
      );
    } else {
      setReceipt(
        "The check succeeded. The Moxie point stays spent, and Swagger is still ready.",
      );
    }
    setSwaggerCall(kind);
  }

  function spendFromList(
    action: GameAction | CustomAction,
    swing?: Swing,
    buffs?: ActiveBuff[],
  ) {
    const choice = planChoiceFrom(action);
    if (listHaymaker === "pending" && choice.id === "haymaker") return;
    if (listSwagger === "pending" && choice.id === "swagger") return;
    const spent = economyKey(choice.part);
    if (spent && turnTrack[spent]) return;
    if (
      blockReason(toSpendTarget(action), sheet, {
        cantAct: effectsFor(sheet, gary).cantAct.length > 0,
        bloodied: isBloodied(sheet.hp, gary),
      })
    ) {
      return;
    }

    const moxieBefore = sheet.moxie;
    const tempBefore = sheet.tempHp;
    const auto = rollAuto(choice, tempBefore);

    const nextSheet = applySpend(sheet, choice, {
      bloodied: isBloodied(sheet.hp, gary),
      braceTemp: choice.auto === "brace" ? auto.nextTemp : undefined,
    });
    if (swing) nextSheet.swings = [...(sheet.swings ?? []), swing];
    if (buffs) nextSheet.buffs = buffs;
    setSheet(nextSheet);
    setListSnaps((list) => [...list, { id: choice.id, before: sheet, after: nextSheet }]);

    const moxieAfter = clamp(
      moxieBefore - Math.max(choice.cost, choice.apply === "swagger" ? 1 : 0),
      0,
      MOXIE_MAX,
    );
    const bloodiedNow = isBloodied(sheet.hp, gary);
    const paid =
      choice.id === "haymaker"
        ? `Moxie ${moxieBefore} → ${moxieAfter}. On a hit, tap Hit and the point comes back. On a miss, tap Miss.`
        : choice.apply === "moxie"
          ? choice.cost > 0
            ? `Moxie ${moxieBefore} → ${moxieAfter}.`
            : ""
          : choice.apply === "bloodied-unbowed"
            ? bloodiedNow
              ? `Moxie ${moxieBefore} → ${MOXIE_MAX}. Temp HP ${tempBefore} → ${Math.max(tempBefore, 36)}.`
              : `Moxie ${moxieBefore} → ${MOXIE_MAX}. Not bloodied, so no temporary hit points.`
            : choice.apply === "dig-deep"
              ? "Dig Deep is on for 10 minutes: resist bludgeoning, piercing, and slashing, and ignore Exhaustion below 6."
              : choice.apply === "dig-deep-exhaustion"
                ? `Exhaustion ${sheet.exhaustion} → ${sheet.exhaustion + 1}. The use is restored. Turning it on is a Bonus Action.`
                : choice.apply === "guarded-mind"
                  ? "Guarded Mind: the save succeeds. Spent until a short rest."
                  : choice.apply === "down-but-not-out"
                    ? `Down But Not Out: unarmed damage +${3 + sheet.exhaustion} for 1 minute.`
                    : `Moxie ${moxieBefore} → ${moxieAfter}. If the check still fails, tap Still failed. If it succeeds, tap Succeeded.`;
    setListNote([choice.label, auto.rolled, paid].filter(Boolean).join(" "));
    setListRoll(auto.held);
    if (spent && !swing) turnApi.mark(spent);
    if (choice.id === "haymaker") setListHaymaker("pending");
    if (choice.id === "swagger") setListSwagger("pending");
  }

  function undoListUse() {
    const snap = listSnaps[listSnaps.length - 1];
    if (!snap) return;
    releaseEconomy(snap.id);
    setSheet((current) => revertSnap(current, snap));
    setListSnaps((list) => list.slice(0, -1));
    if (snap.id === "haymaker") setListHaymaker(null);
    if (snap.id === "swagger") setListSwagger(null);
    const name =
      ACTIONS.find((item) => item.id === snap.id)?.name ??
      customActions.find((item) => item.id === snap.id)?.name ??
      "that move";
    setListNote(`Undid ${name}.`);
    setListRoll(null);
  }

  function settleListHaymaker(hit: boolean) {
    if (listHaymaker !== "pending") return;
    if (hit) {
      const next = { ...sheet, moxie: clamp(sheet.moxie + 1, 0, MOXIE_MAX) };
      setSheet(next);
      setListSnaps((list) => replaceLastSnap(list, "haymaker", next));
      setListNote(
        "Haymaker hit. The Moxie point is back, and that attack deals maximum damage.",
      );
    } else {
      setListNote("Haymaker missed. The Moxie point stays spent.");
    }
    setListHaymaker(hit ? "hit" : "miss");
  }

  function settleListSwagger(kind: "failed" | "succeeded") {
    if (listSwagger !== "pending") return;
    if (kind === "failed") {
      const next = {
        ...sheet,
        moxie: clamp(sheet.moxie + 1, 0, MOXIE_MAX),
        swagger: false,
      };
      setSheet(next);
      setListSnaps((list) => replaceLastSnap(list, "swagger", next));
      setListNote(
        "The check still failed. The Moxie point is back, and Swagger is used until a rest.",
      );
    } else {
      setListNote(
        "The check succeeded. The Moxie point stays spent, and Swagger is still ready.",
      );
    }
    setListSwagger(kind);
  }

  const effects = effectsFor(sheet, gary);
  const cantAct = effects.cantAct.length > 0;
  const bloodiedBlockedReason = cantAct
    ? `Can’t take Reactions (${reasonText(effects.cantAct)})`
    : !sheet.bloodiedUnbowed
      ? "Already used this short rest"
      : null;
  const penalty = effects.d20Penalty;
  const attackMode = ROLL_SHORT[effects.attack.roll];

  const [reference, setReference] = useState<"cheat" | "glossary" | null>(null);
  const attackTone =
    cantAct || penalty > 0 || effects.attack.roll === "disadvantage"
      ? "bad"
      : effects.attack.roll === "advantage"
        ? "good"
        : "normal";

  return (
    <GaryContext.Provider value={gary}>
      <RollLogContext.Provider value={rollApi}>
        <TurnContext.Provider value={turnApi}>
          <DiceShow
            holdMs={
              dicePrefs.hold.stay || !Number.isFinite(dicePrefs.hold.seconds)
                ? null
                : dicePrefs.hold.seconds * 1000
            }
            onDismiss={dismissDice}
            onSettled={noteSettled}
            roll={
              premiere?.faces?.length
                ? {
                    id: premiere.id,
                    label: premiere.label,
                    total: premiere.total,
                    result: premiere.result,
                    flag: premiere.flag,
                    faces: premiere.faces,
                  }
                : null
            }
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-6">
            <Stack gap={14} className="lg:sticky lg:top-4">
              <header className="flex flex-col gap-3">
                <div>
                  <div className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-faint">
                    Pugilist 9 · Squared Circle
                  </div>
                  <h1 className="text-[1.9rem] leading-tight font-semibold text-gold-soft sm:text-4xl">
                    Gary Grapplesauce
                  </h1>
                </div>
                <div className="relative">
                  {effects.dead ? (
                    <div className="absolute inset-0 z-10 flex animate-pop-in items-center justify-center gap-2 rounded-lg border border-crimson/60 bg-void/85 text-sm font-semibold text-crimson-soft backdrop-blur-[2px]">
                      <Skull className="size-4" aria-hidden />
                      {diedOf(sheet) === "saves"
                        ? "Dead · three failed saves"
                        : "Dead · Exhaustion 6"}
                    </div>
                  ) : null}
                  <div
                    className={cx("flex flex-col gap-1.5", effects.dead && "opacity-30")}
                    aria-hidden={effects.dead || undefined}
                  >
                    <div className="grid grid-cols-3 gap-1.5">
                      <Stat
                        icon={ShieldHalf}
                        label="AC"
                        value={
                          <span
                            key={armorClass(gary, sheet)}
                            className="inline-block animate-pop-in"
                          >
                            {armorClass(gary, sheet)}
                          </span>
                        }
                      />
                      <div
                        className={cx(
                          "flex min-w-0 flex-col justify-between rounded-lg border-2 bg-well/70",
                          edgeFrame(edgeFor("initiative")),
                        )}
                      >
                        <Stat
                          plain
                          icon={Zap}
                          label="Init"
                          tone={penalty > 0 ? "bad" : "normal"}
                          ariaLabel={`Roll initiative ${signed(gary.initiative - penalty)}`}
                          onClick={() => {
                            const built = resolveD20({
                              label: "Initiative",
                              bonus: gary.initiative - penalty,
                              effect: withEdge(effects.initiative, edgeFor("initiative")),
                              kind: "initiative",
                              ability: "dex",
                              buffs: sheet.buffs,
                              roll: rollDie,
                            });
                            rollApi.record(built.entry);
                            if (edgeFor("initiative") !== "normal") {
                              setEdge("initiative", "normal");
                            }
                            if (built.nextBuffs !== sheet.buffs) {
                              setSheet((current) => ({
                                ...current,
                                buffs: built.nextBuffs,
                              }));
                            }
                          }}
                          value={
                            <span
                              key={`${gary.initiative}-${penalty}`}
                              className="inline-block animate-pop-in"
                            >
                              {signed(gary.initiative - penalty)}
                            </span>
                          }
                        />
                        <div className="flex justify-center pb-1.5">
                          <EdgeSwitch id="initiative" label="Initiative" />
                        </div>
                      </div>
                      <Stat
                        icon={Footprints}
                        label="Speed"
                        tone={effects.speed.value !== gary.speed ? "bad" : "normal"}
                        value={
                          <span
                            key={effects.speed.value}
                            className="inline-block animate-pop-in"
                          >
                            {effects.speed.value} ft
                          </span>
                        }
                      />
                    </div>
                    <Accordion title="Attack" icon={Swords}>
                      <div className="grid grid-cols-3 gap-1.5">
                        <Stat
                          icon={Swords}
                          label="Attack"
                          tone={attackTone}
                          value={
                            <span
                              key={
                                cantAct
                                  ? "cant"
                                  : `${gary.attack}-${penalty}-${attackMode}`
                              }
                              className="inline-block animate-pop-in"
                            >
                              {cantAct
                                ? "Can’t act"
                                : `${signed(gary.attack - penalty)}${attackMode ? ` ${attackMode}` : ""}`}
                            </span>
                          }
                        />
                        <Stat
                          icon={Sword}
                          label="Damage"
                          value={
                            <span
                              key={gary.damage}
                              className="inline-block animate-pop-in"
                            >
                              {gary.damage.split(" ")[0]}
                            </span>
                          }
                        />
                        <Stat
                          icon={BicepsFlexed}
                          label="Athletics"
                          tone={penalty > 0 ? "bad" : "normal"}
                          value={
                            <span
                              key={`${gary.athletics}-${penalty}`}
                              className="inline-block animate-pop-in"
                            >
                              {signed(gary.athletics - penalty)}
                            </span>
                          }
                        />
                      </div>
                    </Accordion>
                  </div>
                </div>
              </header>

              <StatusBar
                sheet={sheet}
                setSheet={setSheet}
                onEffectsDetails={() => {
                  setTab("conds");
                  requestAnimationFrame(() =>
                    document
                      .getElementById(EFFECTS_CARD_ID)
                      ?.scrollIntoView({ behavior: "smooth", block: "start" }),
                  );
                }}
              />
            </Stack>

            <Stack gap={14} className="min-w-0">
              <Segmented
                label="Main mode"
                columns={7}
                icons
                value={tab}
                onChange={(id) => {
                  if (id === "play" && tab === "play") resetDecision();
                  else setTab(id);
                }}
                options={MAIN_TABS}
              />

              {(effects.dead && tab !== "conds" && tab !== "gear" && tab !== "bio") ||
              (tab === "play" && cantAct) ? (
                <Callout
                  title={
                    diedOf(sheet) === "saves"
                      ? "Gary is dead — three failed death saves"
                      : effects.dead
                        ? "Gary is dead — Exhaustion 6"
                        : "Gary can’t act"
                  }
                  tone="warning"
                  icon={effects.dead ? Skull : Ban}
                >
                  {diedOf(sheet) === "saves"
                    ? "Three failures. The decision tree is off. If a spell restores him to life, use Brought back on Heal."
                    : effects.dead
                      ? "Exhaustion 6 is instant death (no death saves). The decision tree is off. If the DM revives him, lower Exhaustion on the Conds tab."
                      : `${reasonText(effects.cantAct)}: no Action, Bonus Action, or Reaction — Moxie options are off until this ends.`}
                </Callout>
              ) : null}

              {tab === "play" ? (
                <Stack gap={12}>
                  {!effects.dead ? (
                    <TurnStrip
                      swings={sheet.swings ?? []}
                      onNewTurn={() => {
                        setTurn({ ...FRESH_TURN });
                        setSheet((current) =>
                          (current.swings ?? []).length === 0
                            ? current
                            : { ...current, swings: [] },
                        );
                      }}
                    />
                  ) : null}
                  {!effects.dead && phase !== "timing" ? (
                    <div
                      className={cx(
                        "sticky top-0 z-20 grid gap-2 rounded-xl border border-line bg-void/95 p-1.5 backdrop-blur",
                        phase === "result" ? "grid-cols-3" : "grid-cols-2",
                      )}
                    >
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={ArrowLeft}
                        className="w-full px-2"
                        onClick={goBack}
                      >
                        Back
                      </Button>
                      {phase === "result" ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={Undo2}
                          className="w-full px-2"
                          disabled={snaps.length === 0}
                          onClick={undoLastMove}
                        >
                          Undo
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={RotateCcw}
                        className="w-full px-2"
                        onClick={resetDecision}
                      >
                        Start over
                      </Button>
                    </div>
                  ) : null}
                  {!effects.dead && phase === "timing" && (
                    <Card>
                      <CardHeader icon={Compass}>What just happened?</CardHeader>
                      <CardBody>
                        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
                          <Button
                            variant="primary"
                            icon={Swords}
                            onClick={() => pickTiming("turn")}
                          >
                            My turn
                          </Button>
                          <Button
                            variant="secondary"
                            icon={Zap}
                            onClick={() => pickTiming("reaction")}
                          >
                            Reaction
                          </Button>
                          <Button
                            variant="secondary"
                            icon={RotateCcw}
                            onClick={() => pickTiming("check-fail")}
                          >
                            Failed check
                          </Button>
                        </div>
                      </CardBody>
                    </Card>
                  )}

                  {!effects.dead && sheet.holdingGrapple && phase === "timing" ? (
                    <Card>
                      <CardHeader icon={Grab}>You're holding someone</CardHeader>
                      <CardBody>
                        <Stack gap={8}>
                          <Text>
                            Compression Lock can deal 1d10+5 at the start of this turn.
                            Inescapable makes the escape harder.
                          </Text>
                          <Button
                            variant="primary"
                            icon={Grab}
                            onClick={() => {
                              pickTiming("turn");
                              pickPlaybook("while-grappling");
                            }}
                          >
                            While you have them
                          </Button>
                        </Stack>
                      </CardBody>
                    </Card>
                  ) : null}

                  {!effects.dead && phase === "timing" ? (
                    <ActionBrowser
                      customActions={customActions}
                      sheet={sheet}
                      cantAct={cantAct}
                      bloodied={isBloodied(sheet.hp, gary)}
                      note={listNote}
                      rollHold={listRoll}
                      canUndo={listSnaps.length > 0}
                      follow={
                        listHaymaker === "pending"
                          ? "haymaker"
                          : listSwagger === "pending"
                            ? "swagger"
                            : null
                      }
                      onUse={spendFromList}
                      onUndo={undoListUse}
                      onHit={() => settleListHaymaker(true)}
                      onMiss={() => settleListHaymaker(false)}
                      onSwaggerFailed={() => settleListSwagger("failed")}
                      onSwaggerKept={() => settleListSwagger("succeeded")}
                      rolls={(action) => {
                        const dice =
                          "dice" in action
                            ? action.dice?.filter(
                                (die): die is "attack" | "damage" =>
                                  die === "attack" || die === "damage",
                              )
                            : undefined;
                        if (!dice || dice.length === 0) return null;
                        const spentRoll = listSnaps.some((snap) => snap.id === action.id);
                        const reason = blockReason(toSpendTarget(action), sheet, {
                          cantAct,
                          bloodied: isBloodied(sheet.hp, gary),
                        });
                        const part = economyKey(action.part);
                        const costsSheet = reason !== "Nothing on the sheet changes.";
                        const locked =
                          !spentRoll &&
                          ((reason != null && costsSheet) ||
                            (costsSheet &&
                              part != null &&
                              (turnTrack[part] ||
                                swingSpends(sheet.swings ?? [], part))));
                        return (
                          <ActionRolls
                            dice={dice}
                            sheet={sheet}
                            setSheet={setSheet}
                            economy={economyKey(action.part)}
                            spent={spentRoll}
                            locked={locked}
                            choiceId={action.id}
                            onSpend={(swing, buffs) =>
                              spendFromList(action, swing, buffs)
                            }
                          />
                        );
                      }}
                    />
                  ) : null}

                  {!effects.dead && phase === "reaction" && (
                    <Card>
                      <CardHeader icon={Zap}>Reaction</CardHeader>
                      <CardBody>
                        <Stack gap={12}>
                          <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                            {(
                              [
                                {
                                  id: "react-bloodied",
                                  title: "Bloodied + damage",
                                  icon: Droplet,
                                  variant: "primary" as const,
                                  disabled: cantAct || !sheet.bloodiedUnbowed,
                                },
                                {
                                  id: "react-meat-shield",
                                  title: "Meat Shield",
                                  icon: Grab,
                                  variant: "secondary" as const,
                                  disabled: cantAct,
                                },
                                {
                                  id: "react-mage",
                                  title: "Spell within 5 ft",
                                  icon: WandSparkles,
                                  variant: "secondary" as const,
                                  disabled: false,
                                },
                                {
                                  id: "react-opportunity",
                                  title: "Left my reach",
                                  icon: Footprints,
                                  variant: "secondary" as const,
                                  disabled: cantAct,
                                },
                              ] as const
                            ).map((item) => {
                              const book = PLAYBOOKS.find(
                                (entry) => entry.id === item.id,
                              );
                              return (
                                <PlayPick
                                  key={item.id}
                                  title={item.title}
                                  detail={book?.blurb ?? ""}
                                  moves={
                                    book
                                      ? moveLine(book.actionIds, customActions)
                                      : undefined
                                  }
                                  variant={item.variant}
                                  icon={item.icon}
                                  disabled={item.disabled}
                                  onClick={() => pickPlaybook(item.id)}
                                />
                              );
                            })}
                            <PlayPick
                              title="Hold reaction"
                              detail="Keep the reaction for Bloodied But Unbowed or Mage Slayer unless an opportunity attack is clearly better."
                              variant="ghost"
                              icon={Hand}
                              onClick={() => pickReaction("other")}
                            />
                          </div>
                          {bloodiedBlockedReason ? (
                            <Text
                              tone="tertiary"
                              className="inline-flex items-center gap-1.5"
                            >
                              <Lock className="size-3.5 shrink-0" aria-hidden />
                              Bloodied locked: {bloodiedBlockedReason}
                            </Text>
                          ) : null}
                        </Stack>
                      </CardBody>
                    </Card>
                  )}

                  {!effects.dead && phase === "goal" && (
                    <Card>
                      <CardHeader icon={Target}>What are you trying to do?</CardHeader>
                      <CardBody>
                        <Stack gap={14}>
                          {sheet.holdingGrapple ? (
                            <div className="flex flex-col gap-2 rounded-lg border border-gold/50 bg-gold/10 p-3">
                              <Text>
                                You're holding someone. Compression Lock and Inescapable
                                live here, not in a side menu.
                              </Text>
                              <PlayPick
                                title="While you have them"
                                detail="Compression Lock at the start of the turn. Inescapable when they try to get out."
                                moves={moveLine(
                                  ["compression-lock", "inescapable", "stop-and-drop"],
                                  customActions,
                                )}
                                variant="primary"
                                icon={Grab}
                                onClick={() => pickPlaybook("while-grappling")}
                              />
                            </div>
                          ) : null}
                          <PlayPick
                            title="Before you swing"
                            detail="Nothing has to hit first. Haymaker as you attack, and Dig Deep whenever you want it."
                            moves={moveLine(
                              ["haymaker", "dig-deep", "dig-deep-again"],
                              customActions,
                            )}
                            variant="primary"
                            icon={Sparkles}
                            onClick={() => pickPlaybook("before-swing")}
                          />
                          {(
                            [
                              {
                                title: "Hurt them",
                                prompt: "The swing, plus a bonus punch if you have one.",
                                ids: ["deal-damage", "shut-down-caster"],
                              },
                              {
                                title: "Hold them",
                                prompt: "Get the grapple, then keep it.",
                                ids: ["lock-down", "meat-shield"],
                              },
                              {
                                title: "Move or stay up",
                                prompt: "Close in, or spend the turn not going down.",
                                ids: [
                                  "close-gap",
                                  "stay-standing",
                                  "comeback",
                                  "default-loop",
                                ],
                              },
                            ] as const
                          ).map((group) => (
                            <Stack key={group.title} gap={6}>
                              <div>
                                <h3 className="text-[0.78rem] font-semibold uppercase tracking-[0.14em] text-gold-soft">
                                  {group.title}
                                </h3>
                                <Text tone="tertiary">{group.prompt}</Text>
                              </div>
                              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                                {group.ids.map((id) => {
                                  const book = PLAYBOOKS.find((entry) => entry.id === id);
                                  if (!book) return null;
                                  return (
                                    <PlayPick
                                      key={book.id}
                                      title={book.title}
                                      detail={book.blurb}
                                      moves={moveLine(book.actionIds, customActions)}
                                      variant={
                                        book.id === "deal-damage"
                                          ? "primary"
                                          : "secondary"
                                      }
                                      icon={Target}
                                      onClick={() => pickPlaybook(book.id)}
                                    />
                                  );
                                })}
                              </div>
                            </Stack>
                          ))}
                          {customPlaybooks.some((book) => book.when === "turn") ? (
                            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                              {customPlaybooks
                                .filter((book) => book.when === "turn")
                                .map((book) => (
                                  <PlayPick
                                    key={book.id}
                                    title={book.title}
                                    detail={book.blurb}
                                    moves={moveLine(book.actionIds, customActions)}
                                    icon={Target}
                                    onClick={() => pickPlaybook(book.id)}
                                  />
                                ))}
                            </div>
                          ) : null}
                          <Button
                            variant="ghost"
                            icon={BookOpen}
                            className="w-fit"
                            onClick={() => setCatalogOpen(true)}
                          >
                            All actions
                          </Button>
                        </Stack>
                      </CardBody>
                    </Card>
                  )}

                  {!effects.dead && phase === "result" && plan && (
                    <Card>
                      <CardHeader
                        icon={ScrollText}
                        trailing={<CostChips labels={headerChips(plan)} />}
                      >
                        {plan.title}
                      </CardHeader>
                      <CardBody>
                        <Stack gap={14}>
                          {planSections(plan).map((section, index) => {
                            const Icon = SECTION_ICONS[section.heading] ?? Swords;
                            const choices = (plan.choices ?? []).filter((choice) => {
                              if (choice.part !== section.heading) return false;
                              if (section.heading !== "No action") return true;
                              return (choice.cue ?? "open") === section.cue;
                            });
                            const sectionUsed = choices.some((choice) =>
                              usedIds.includes(choice.id),
                            );
                            if (
                              !section.text &&
                              section.dice.length === 0 &&
                              choices.length === 0
                            ) {
                              return null;
                            }
                            return (
                              <Stack
                                key={`${section.heading}-${section.cue ?? ""}`}
                                gap={6}
                              >
                                {index > 0 ? <Divider /> : null}
                                <h3 className="inline-flex items-center gap-1.5 text-[0.78rem] font-semibold uppercase tracking-[0.14em] text-gold-soft">
                                  <Icon className="size-3.5 text-gold" aria-hidden />
                                  {section.heading === "No action" && section.cue
                                    ? cueHeading(section.cue)
                                    : section.heading}
                                </h3>
                                {section.heading === "No action" && section.cue ? (
                                  <Text tone="tertiary">{cueHint(section.cue)}</Text>
                                ) : null}
                                {section.text ? <Text>{section.text}</Text> : null}
                                {section.dice.length > 0 ? (
                                  <ActionRolls
                                    dice={section.dice}
                                    sheet={sheet}
                                    setSheet={setSheet}
                                    economy={economyKey(section.heading)}
                                    choiceId={`section-${section.heading}`}
                                  />
                                ) : null}
                                {choices.map((choice) => {
                                  const used = usedIds.includes(choice.id);
                                  const groupTaken =
                                    !!choice.group &&
                                    choices.some(
                                      (other) =>
                                        other.group === choice.group &&
                                        other.id !== choice.id &&
                                        usedIds.includes(other.id),
                                    );
                                  const cantAfford =
                                    choice.apply === "moxie" && sheet.moxie < choice.cost;
                                  const partKey = economyKey(choice.part);
                                  const partSpent =
                                    partKey != null &&
                                    (turnTrack[partKey] ||
                                      swingSpends(sheet.swings ?? [], partKey));
                                  return (
                                    <div
                                      key={choice.id}
                                      className={cx(
                                        "flex flex-col gap-1 rounded-lg border px-3 py-2.5",
                                        used
                                          ? "border-gold/50 bg-gold/[0.07]"
                                          : "border-line bg-well/40",
                                      )}
                                    >
                                      <Button
                                        variant={used ? "primary" : "secondary"}
                                        icon={
                                          used
                                            ? CircleCheck
                                            : choice.cost > 0
                                              ? Flame
                                              : Check
                                        }
                                        className="w-full"
                                        disabled={
                                          used ||
                                          groupTaken ||
                                          (partSpent && !used) ||
                                          cantAfford ||
                                          (choice.apply === "dig-deep" &&
                                            !sheet.digDeep) ||
                                          (choice.apply === "dig-deep-exhaustion" &&
                                            !canDigDeepAgain(sheet.exhaustion)) ||
                                          (choice.apply === "swagger" &&
                                            (!sheet.swagger || sheet.moxie < 1)) ||
                                          (choice.apply === "bloodied-unbowed" &&
                                            !sheet.bloodiedUnbowed) ||
                                          (choice.apply === "guarded-mind" &&
                                            !sheet.guardedMind) ||
                                          (choice.apply === "down-but-not-out" &&
                                            (!sheet.downButNotOut ||
                                              !isBloodied(sheet.hp, gary)))
                                        }
                                        onClick={() => commitChoice(choice)}
                                      >
                                        <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                                          <span className="truncate">{choice.label}</span>
                                          <CostChips
                                            labels={actionChips(
                                              {
                                                id: choice.id,
                                                part: choice.part,
                                                moxie: choice.cost,
                                                apply: choice.apply,
                                              },
                                              sheet,
                                            )}
                                          />
                                        </span>
                                      </Button>
                                      <RuleChips
                                        bits={ruleBits({
                                          id: choice.id,
                                          name: choice.label,
                                          summary: choice.detail,
                                        })}
                                      />
                                      {choice.id === "haymaker" ? (
                                        <div className="grid grid-cols-2 gap-2">
                                          <Button
                                            variant="secondary"
                                            disabled={!used || haymakerCall !== "pending"}
                                            onClick={() => settleHaymaker(true)}
                                          >
                                            Hit
                                          </Button>
                                          <Button
                                            variant="secondary"
                                            disabled={!used || haymakerCall !== "pending"}
                                            onClick={() => settleHaymaker(false)}
                                          >
                                            Miss
                                          </Button>
                                        </div>
                                      ) : null}
                                      {choice.id === "swagger" ? (
                                        <div className="grid grid-cols-2 gap-2">
                                          <Button
                                            variant="secondary"
                                            disabled={!used || swaggerCall !== "pending"}
                                            onClick={() => settleSwagger("failed")}
                                          >
                                            Still failed
                                          </Button>
                                          <Button
                                            variant="secondary"
                                            disabled={!used || swaggerCall !== "pending"}
                                            onClick={() => settleSwagger("succeeded")}
                                          >
                                            Succeeded
                                          </Button>
                                        </div>
                                      ) : null}
                                      {choice.dice ? (
                                        <ActionRolls
                                          dice={choice.dice}
                                          sheet={sheet}
                                          setSheet={setSheet}
                                          economy={economyKey(choice.part)}
                                          spent={used}
                                          locked={
                                            !used &&
                                            (groupTaken ||
                                              partSpent ||
                                              cantAfford ||
                                              (choice.apply === "dig-deep" &&
                                                !sheet.digDeep) ||
                                              (choice.apply === "dig-deep-exhaustion" &&
                                                !canDigDeepAgain(sheet.exhaustion)) ||
                                              (choice.apply === "swagger" &&
                                                (!sheet.swagger || sheet.moxie < 1)) ||
                                              (choice.apply === "bloodied-unbowed" &&
                                                !sheet.bloodiedUnbowed) ||
                                              (choice.apply === "guarded-mind" &&
                                                !sheet.guardedMind) ||
                                              (choice.apply === "down-but-not-out" &&
                                                (!sheet.downButNotOut ||
                                                  !isBloodied(sheet.hp, gary))))
                                          }
                                          choiceId={choice.id}
                                          onSpend={(swing, nextBuffs) =>
                                            commitChoice(choice, swing, nextBuffs)
                                          }
                                        />
                                      ) : null}
                                    </div>
                                  );
                                })}
                                {section.heading === "Bonus Action" &&
                                selectedGoal === "survive" &&
                                plan.apply === "moxie" ? (
                                  <Button
                                    variant="secondary"
                                    icon={sheet.digDeep ? Pickaxe : CircleCheck}
                                    disabled={!sheet.digDeep}
                                    onClick={() => {
                                      setSheet((s) => ({
                                        ...s,
                                        digDeep: false,
                                        digDeepActive: true,
                                      }));
                                      setReceipt((current) =>
                                        current
                                          ? `${current} Dig Deep is also on.`
                                          : "Dig Deep is on: bludgeoning, piercing, and slashing are resisted.",
                                      );
                                    }}
                                  >
                                    {sheet.digDeep ? "Also Dig Deep" : "Dig Deep used"}
                                  </Button>
                                ) : null}
                                {choices.length > 0 ? (
                                  <div
                                    className={cx(
                                      "flex min-h-11 items-center rounded-lg border px-3 py-2 text-sm",
                                      sectionUsed && receipt
                                        ? "border-gold/30 bg-gold/[0.06] text-gold-soft"
                                        : "border-dashed border-line text-faint",
                                    )}
                                    aria-live="polite"
                                  >
                                    {sectionUsed && receipt ? (
                                      <RollHold
                                        rollId={receiptRoll?.id}
                                        hold={receiptRoll?.hold ?? receipt}
                                      >
                                        {receipt}
                                      </RollHold>
                                    ) : (
                                      "Tap a move. The cost comes off immediately and the result shows here."
                                    )}
                                  </div>
                                ) : null}
                              </Stack>
                            );
                          })}
                          <div className="rounded-lg border-l-2 border-gold/60 bg-well/50 px-3 py-2 text-sm text-muted italic">
                            {plan.gym}
                          </div>
                          <PlanTips plan={plan} />
                        </Stack>
                      </CardBody>
                    </Card>
                  )}

                  {!effects.dead &&
                  !cantAct &&
                  sheet.exhaustion === EXHAUSTION_DEATH - 1 ? (
                    <Callout
                      title="Exhaustion 5 — one level from death"
                      tone="warning"
                      icon={TriangleAlert}
                      className="animate-pop-in"
                    >
                      Don’t Dig Deep again or take anything else that adds Exhaustion. A
                      long rest drops it to 4.
                    </Callout>
                  ) : null}

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="secondary"
                      icon={ListOrdered}
                      onClick={() => setReference("cheat")}
                    >
                      Priority cheat sheet
                    </Button>
                    <Button
                      variant="secondary"
                      icon={BookOpen}
                      onClick={() => setReference("glossary")}
                    >
                      Rules glossary
                    </Button>
                  </div>
                </Stack>
              ) : null}

              {tab === "hit" ? (
                <Card>
                  <CardHeader icon={HeartCrack}>Hit points</CardHeader>
                  <CardBody>
                    <DamageAdjuster sheet={sheet} setSheet={setSheet} />
                  </CardBody>
                </Card>
              ) : null}

              {tab === "roll" ? (
                <Card>
                  <CardHeader icon={Dices}>Roll</CardHeader>
                  <CardBody>
                    <RollPanel sheet={sheet} setSheet={setSheet} />
                  </CardBody>
                </Card>
              ) : null}

              {tab === "conds" ? (
                <Stack gap={12}>
                  <Card>
                    <CardHeader icon={ShieldAlert}>Conditions</CardHeader>
                    <CardBody>
                      <ConditionsPanel sheet={sheet} setSheet={setSheet} />
                    </CardBody>
                  </Card>
                  <div id={EFFECTS_CARD_ID} className="scroll-mt-4">
                    <Card>
                      <CardHeader icon={Activity}>Effects on Gary right now</CardHeader>
                      <CardBody>
                        <ConditionEffectsCard sheet={sheet} />
                      </CardBody>
                    </Card>
                  </div>
                </Stack>
              ) : null}

              {tab === "rest" ? (
                <Card>
                  <CardHeader icon={Tent}>Rests & limited uses</CardHeader>
                  <CardBody>
                    <RestPanel
                      sheet={sheet}
                      setSheet={setSheet}
                      onResetSheet={() => {
                        setSheet({
                          ...DEFAULT_SHEET,
                          hp: gary.hpMax,
                          conditions: emptyConditions(),
                        });
                        resetDecision();
                      }}
                    />
                  </CardBody>
                </Card>
              ) : null}

              {tab === "gear" ? (
                <InventoryPanel
                  inventory={inventory.value}
                  setInventory={inventory.set}
                />
              ) : null}

              {tab === "bio" ? (
                <PersonaPanel status={personaStatus(sheet, gary)} />
              ) : null}

              <footer className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[0.8rem] text-faint">
                <span className="inline-flex items-center gap-1.5">
                  <ScrollText className="size-3.5 text-gold/70" aria-hidden />
                  Rules:
                </span>
                <a
                  className="inline-flex items-center gap-1"
                  href={PUGILIST_POST_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  Pugilist class on D&D Beyond
                  <ExternalLink className="size-3" aria-hidden />
                </a>
                <a
                  className="inline-flex items-center gap-1"
                  href={RULES_GLOSSARY_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  Conditions (2024 Rules Glossary)
                  <ExternalLink className="size-3" aria-hidden />
                </a>
              </footer>
            </Stack>

            <Drawer
              open={reference === "cheat"}
              onClose={() => setReference(null)}
              title="Priority cheat sheet"
              icon={ListOrdered}
            >
              <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
                {[
                  "1. Bloodied But Unbowed if eligible.",
                  "2. Mage Slayer if they cast within 5 ft.",
                  "3. Live? Brace Up or Dig Deep.",
                  "4. Move? Stick and Move.",
                  "5. Else: Attack → Heavy Hitter → free punch.",
                  "6. Lockdown: Stop and Drop → Compression Lock.",
                  "7. Burst with One-Two when Moxie allows.",
                ].map((line) => {
                  const [num, ...rest] = line.split(". ");
                  return (
                    <li
                      key={line}
                      className="flex items-start gap-3 rounded-lg border border-line bg-well/60 px-3 py-2.5"
                    >
                      <span className="grid size-6 shrink-0 place-items-center rounded-full border border-gold/50 font-display text-xs font-semibold text-gold-soft">
                        {num}
                      </span>
                      <span className="text-[0.92rem]">{rest.join(". ")}</span>
                    </li>
                  );
                })}
              </ol>
            </Drawer>

            <Drawer
              open={reference === "glossary"}
              onClose={() => setReference(null)}
              title="Rules glossary (Pugilist)"
              icon={BookOpen}
            >
              <Stack gap={10}>
                <Text tone="tertiary">
                  Summaries from the Sterling Vermin Pugilist 2024 write-up, with Gary’s
                  level-9 numbers where useful. Tap any ⓘ in the UI for the same blurbs.{" "}
                  <a
                    className="inline-flex items-center gap-1"
                    href={PUGILIST_POST_URL}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Pugilist on D&D Beyond
                    <ExternalLink className="size-3" aria-hidden />
                  </a>
                </Text>
                <GlossaryList />
              </Stack>
            </Drawer>

            <ActionCatalog
              open={catalogOpen}
              onClose={() => setCatalogOpen(false)}
              customActions={customActions}
              setCustomActions={setCustomActions}
              customPlaybooks={customPlaybooks}
              setCustomPlaybooks={setCustomPlaybooks}
              sheet={sheet}
            />
            <DiceRoller />
            <UndoBar
              tracks={[
                { name: "Sheet", timeline: sheetHistory },
                { name: "Gear", timeline: inventory },
              ]}
              onTravel={() => {
                clearPlayReceipt();
                setHaymakerCall(null);
                setSwaggerCall(null);
              }}
            />
          </div>
        </TurnContext.Provider>
      </RollLogContext.Provider>
    </GaryContext.Provider>
  );
}

const EFFECTS_CARD_ID = "gary-effects-now";

const MAIN_TABS: { id: MainTab; label: string; icon: LucideIcon }[] = [
  { id: "play", label: "Play", icon: Swords },
  { id: "hit", label: "Hit", icon: HeartCrack },
  { id: "roll", label: "Roll", icon: Dices },
  { id: "conds", label: "Conds", icon: ShieldAlert },
  { id: "rest", label: "Rest", icon: Tent },
  { id: "gear", label: "Gear", icon: Backpack },
  { id: "bio", label: "Bio", icon: UserRound },
];

const SECTION_ICONS: Record<string, LucideIcon> = {
  Action: Swords,
  "Bonus Action": Zap,
  Reaction: Hand,
  "No action": Sparkles,
};

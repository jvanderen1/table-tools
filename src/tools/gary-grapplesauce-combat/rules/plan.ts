/**
 * What a situation offers. The sentences use Gary's live numbers.
 * Which moves exist is the catalog; this only chooses among them.
 */

import { EXHAUSTION_DEATH } from "./conditions";
import { costLabels, summaryCosts } from "./cost";
import { canDigDeepAgain, digDeepAgainNote, type Sheet } from "./sheet";
import { diceText, type GaryStats } from "./stats";

export type ReactionKind = "bloodied" | "mage-cast" | "opportunity" | "other";
export type Goal = "damage" | "control" | "survive" | "reposition" | "mage" | "unsure";

export type PlanApply =
  | "moxie"
  | "bloodied-unbowed"
  | "dig-deep"
  | "dig-deep-exhaustion"
  | "swagger"
  | "guarded-mind"
  | "down-but-not-out"
  | "none";

export type PlanPart = "Action" | "Bonus Action" | "Reaction" | "No action";

/** A button on a plan. Tapping it spends the cost and shows the payoff. */
export type PlanChoice = {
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

export type Plan = {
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

function signed(n: number) {
  return n >= 0 ? `+${n}` : `−${Math.abs(n)}`;
}

function unarmedDice(gary: GaryStats) {
  return diceText(gary.fisticuffsDie, gary.fisticuffsBonus);
}

function braceDice(gary: GaryStats) {
  return diceText(gary.fisticuffsDie, gary.braceBonus);
}

export type GoalOption = {
  id: Goal;
  label: string;
  cost: number;
  variant: "primary" | "secondary" | "ghost";
};

export const GOAL_OPTIONS: GoalOption[] = [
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

export function planFor(goal: Goal, sheet: Sheet, gary: GaryStats): Plan {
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
        why: `At the start of your turn, Compression Lock can deal ${diceText(gary.fisticuffsDie, gary.mods.str)} to each enemy you hold.`,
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

export function reactionPlan(kind: ReactionKind, gary: GaryStats): Plan {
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

export function headerChips(plan: Plan) {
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

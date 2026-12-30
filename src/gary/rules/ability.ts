/**
 * One record per move Gary can press.
 * The trigger decides which plan section it belongs in.
 * Effects say what the button does. Bits are the chips on screen.
 * The glossary copies summary (or feature, when the class feature is wider
 * than this button). Playbooks only name ids.
 * Summaries are table shorthand, not the book text.
 */

export const ACTION_PARTS = ["action", "bonus", "reaction", "free"] as const;
export type ActionPart = (typeof ACTION_PARTS)[number];

export const PART_LABEL: Record<
  ActionPart,
  "Action" | "Bonus Action" | "Reaction" | "No action"
> = {
  action: "Action",
  bonus: "Bonus Action",
  reaction: "Reaction",
  free: "No action",
};

export type ActionApply =
  | "moxie"
  | "bloodied-unbowed"
  | "dig-deep"
  | "dig-deep-exhaustion"
  | "swagger"
  | "guarded-mind"
  | "down-but-not-out";

export type ActionDice = "attack" | "damage" | "brace" | "swagger";

/** Which sheet flag has to be ready before the button is offered. */
export type ReadyWhen =
  | "dig-ready"
  | "dig-spent"
  | "unbowed-ready"
  | "swagger-ready"
  | "guarded-ready"
  | "down-ready";

export type Uses = { rest: "short" | "long"; max: 1 };

/**
 * What has to be true before Gary can choose the move.
 * choose and as-you-attack need nothing to have hit.
 * on-hit waits for a hit. Everything else is prompted by the table.
 */
export type Trigger =
  | { kind: "choose" }
  | { kind: "as-you-attack" }
  | { kind: "on-hit"; oncePerTurn: boolean }
  | { kind: "start-of-turn"; while: "grappling" }
  | { kind: "on-escape-attempt" }
  | { kind: "on-failed-check" }
  | { kind: "on-failed-save" }
  | { kind: "when-damaged" }
  | { kind: "after-unbowed"; while: "bloodied" }
  | { kind: "reaction"; event: "spell" | "leaves-reach" | "they-miss-you" };

/** What the button does. The sheet still cannot see the target's AC. */
export type Effect =
  | { kind: "strike"; count: 1 | 2 }
  | { kind: "reroll-one" }
  | { kind: "grapple-or-shove" }
  | { kind: "grapple-once-per-turn" }
  | { kind: "extra-die"; die: "d12" }
  | { kind: "endanger" }
  | { kind: "provoke" }
  | { kind: "max-damage"; refundMoxie: true }
  | { kind: "push"; feet: 5 }
  | { kind: "grapple-and-shove" }
  | { kind: "dash-or-disengage" }
  | { kind: "temp-hp"; amount: "fisticuffs-die-plus-12" | "36-if-bloodied" }
  | { kind: "resistance"; duration: "10-minutes" }
  | { kind: "ignore-exhaustion-below"; level: 6 }
  | { kind: "restore-use"; of: "dig-deep"; cost: "exhaustion" }
  | { kind: "refill-moxie" }
  | { kind: "redirect-miss" }
  | { kind: "concentration-disadvantage" }
  | { kind: "add-die"; die: "d10"; refundOnFail: true }
  | { kind: "succeed-instead" }
  | { kind: "escape-disadvantage" }
  | { kind: "damage-grappled"; formula: "fisticuffs-plus-str" }
  | { kind: "damage-bonus"; formula: "con-plus-exhaustion"; duration: "1-minute" }
  | { kind: "dodge" }
  | { kind: "help" };

export type RuleBit = { label: string; text: string };

/** open: nothing has hit yet. on-hit: wait for a hit. prompted: the table started it. */
export type ActionCue = "open" | "on-hit" | "prompted";

export type Ability = {
  id: string;
  name: string;
  part: ActionPart;
  summary: string;
  moxie: number;
  apply: ActionApply;
  trigger: Trigger;
  effects: readonly Effect[];
  bits: readonly RuleBit[];
  dice?: readonly ActionDice[];
  /** Attack and One-Two are two swings. Everything else is one. */
  swings?: 1 | 2;
  auto?: "brace" | "swagger";
  /** Only one action in a group can be spent from a playbook. */
  group?: "bonus" | "reaction";
  ready?: ReadyWhen;
  uses?: Uses;
  /** Glossary key when it is not the action id. */
  glossaryId?: string;
  /** Class-feature blurb, when this button is only part of the feature. */
  feature?: string;
  source: string;
};

function ability<const Id extends string>(
  entry: Omit<Ability, "id"> & { id: Id },
): Ability & { id: Id } {
  return entry;
}

const PUGILIST = "Pugilist 2024 · DDB post";

export const ABILITIES = [
  ability({
    id: "attack",
    name: "Attack",
    part: "action",
    summary:
      "Two Unarmed Strikes. On a hit you can also Grapple or Shove (Heavy Hitter). Grappler: once a turn, damage and Grapple, Advantage against someone you are grappling, and no extra movement to drag a creature your size or smaller. A damage die that shows 1 is rerolled once. The damage can be bludgeoning or Force.",
    moxie: 0,
    apply: "moxie",
    trigger: { kind: "choose" },
    effects: [
      { kind: "strike", count: 2 },
      { kind: "reroll-one" },
      { kind: "grapple-or-shove" },
      { kind: "grapple-once-per-turn" },
    ],
    bits: [
      {
        label: "Two strikes",
        text: "Your Attack is two Unarmed Strikes. A damage die that shows 1 is rerolled once. The damage can be bludgeoning or Force.",
      },
      {
        label: "Heavy Hitter",
        text: "On a hit you deal damage and can also Grapple or Shove.",
      },
      {
        label: "Grappler",
        text: "Once a turn, deal damage and Grapple. You have Advantage against someone you are grappling, and dragging a creature your size or smaller costs no extra movement.",
      },
    ],
    dice: ["attack", "damage"],
    swings: 2,
    source: PUGILIST,
  }),
  ability({
    id: "haymaker",
    name: "Haymaker",
    part: "free",
    summary:
      "When you attack with an Unarmed Strike or Pugilist weapon, expend 1 Moxie. On a hit, the damage is maximum and you regain that Moxie. On a miss, the Moxie stays spent.",
    moxie: 1,
    apply: "moxie",
    trigger: { kind: "as-you-attack" },
    effects: [{ kind: "max-damage", refundMoxie: true }],
    bits: [
      {
        label: "Spend 1",
        text: "When you attack with an Unarmed Strike or Pugilist weapon, expend 1 Moxie.",
      },
      {
        label: "On a hit",
        text: "The damage is maximum and you regain that Moxie.",
      },
      {
        label: "On a miss",
        text: "The Moxie stays spent.",
      },
    ],
    source: PUGILIST,
  }),
  ability({
    id: "hard-knocks",
    name: "School of Hard Knocks",
    part: "free",
    summary:
      "Once a turn, when you hit with an Unarmed Strike or Pugilist weapon, add 1d12 of the same damage type. You can skip that damage to Endanger (the next attack that hits them deals maximum damage dice) or Provoke (Disadvantage on attacks against anyone but you until the end of your next turn).",
    moxie: 0,
    apply: "moxie",
    trigger: { kind: "on-hit", oncePerTurn: true },
    effects: [
      { kind: "extra-die", die: "d12" },
      { kind: "endanger" },
      { kind: "provoke" },
    ],
    bits: [
      {
        label: "+1d12",
        text: "Once a turn, when you hit with an Unarmed Strike or Pugilist weapon, add 1d12 of the same damage type.",
      },
      {
        label: "Endanger",
        text: "Skip that extra damage. The next attack that hits them deals maximum damage dice.",
      },
      {
        label: "Provoke",
        text: "Skip that extra damage. They have Disadvantage on attacks against anyone but you until the end of your next turn.",
      },
    ],
    source: PUGILIST,
  }),
  ability({
    id: "push",
    name: "Tavern push",
    part: "free",
    summary:
      "Once a turn, when you hit with an Unarmed Strike, you can deal damage and also push the target 5 feet.",
    moxie: 0,
    apply: "moxie",
    trigger: { kind: "on-hit", oncePerTurn: true },
    effects: [{ kind: "push", feet: 5 }],
    bits: [
      {
        label: "Push 5 ft",
        text: "Once a turn, when you hit with an Unarmed Strike, you can deal damage and also push the target 5 feet. This is Tavern Brawler.",
      },
    ],
    source: "Tavern Brawler · sheet",
  }),
  ability({
    id: "fisticuffs",
    name: "Fisticuffs",
    part: "bonus",
    summary:
      "While unarmed or wielding only Pugilist weapons, in light or no armor and no shield, you can make one Unarmed Strike as a Bonus Action.",
    feature:
      "While unarmed or wielding only Pugilist weapons, in light or no armor and no shield: Unarmed Strikes and Pugilist weapons deal 1d10 + Strength, you can make one Unarmed Strike as a Bonus Action, and a damage die that shows 1 is rerolled once.",
    moxie: 0,
    apply: "moxie",
    trigger: { kind: "choose" },
    effects: [{ kind: "strike", count: 1 }, { kind: "reroll-one" }],
    bits: [
      {
        label: "Bonus strike",
        text: "While unarmed or using only Pugilist weapons, in light or no armor and no shield, one Unarmed Strike as a Bonus Action. No Moxie.",
      },
    ],
    dice: ["attack", "damage"],
    group: "bonus",
    source: PUGILIST,
  }),
  ability({
    id: "one-two",
    name: "One-Two Punch",
    part: "bonus",
    summary:
      "Bonus Action. Expend 1 Moxie and make two Unarmed Strikes. The damage can be bludgeoning or Force.",
    moxie: 1,
    apply: "moxie",
    trigger: { kind: "choose" },
    effects: [{ kind: "strike", count: 2 }],
    bits: [
      {
        label: "Two strikes",
        text: "Bonus Action. Spend 1 Moxie and make two Unarmed Strikes. Damage can be bludgeoning or Force.",
      },
    ],
    dice: ["attack", "damage"],
    swings: 2,
    group: "bonus",
    source: "Pugilist 2024 · Moxie / DDB post",
  }),
  ability({
    id: "stick-and-move",
    name: "Stick and Move",
    part: "bonus",
    summary:
      "Bonus Action. Expend 1 Moxie, make one Unarmed Strike, and take the Dash or Disengage action.",
    moxie: 1,
    apply: "moxie",
    trigger: { kind: "choose" },
    effects: [{ kind: "strike", count: 1 }, { kind: "dash-or-disengage" }],
    bits: [
      {
        label: "Strike",
        text: "Bonus Action. Expend 1 Moxie and make one Unarmed Strike.",
      },
      {
        label: "Move",
        text: "The same Bonus Action also takes the Dash or Disengage action.",
      },
    ],
    dice: ["attack", "damage"],
    group: "bonus",
    source: PUGILIST,
  }),
  ability({
    id: "brace-up",
    name: "Brace Up",
    part: "bonus",
    summary:
      "Bonus Action. Expend 1 Moxie, roll your Fisticuffs die, and gain temporary hit points equal to the roll + 12. They vanish after 10 minutes.",
    moxie: 1,
    apply: "moxie",
    trigger: { kind: "choose" },
    effects: [{ kind: "temp-hp", amount: "fisticuffs-die-plus-12" }],
    bits: [
      {
        label: "Temp HP",
        text: "Bonus Action. Spend 1 Moxie, roll the Fisticuffs die, and gain temporary hit points equal to the roll + 12. They vanish after 10 minutes.",
      },
    ],
    auto: "brace",
    group: "bonus",
    source: "Pugilist · Brace Up (Moxie)",
  }),
  ability({
    id: "dig-deep",
    name: "Dig Deep",
    part: "bonus",
    summary:
      "Bonus Action, once per long rest. For 10 minutes you have Resistance to bludgeoning, piercing, and slashing, and you ignore Exhaustion below 6.",
    moxie: 0,
    apply: "dig-deep",
    trigger: { kind: "choose" },
    effects: [
      { kind: "resistance", duration: "10-minutes" },
      { kind: "ignore-exhaustion-below", level: 6 },
    ],
    bits: [
      {
        label: "Resist",
        text: "Bonus Action, once per long rest. For 10 minutes, resistance to bludgeoning, piercing, and slashing, and Exhaustion below 6 is ignored.",
      },
    ],
    group: "bonus",
    ready: "dig-ready",
    uses: { rest: "long", max: 1 },
    source: PUGILIST,
  }),
  ability({
    id: "dig-deep-again",
    name: "Dig Deep again",
    part: "free",
    summary:
      "No action. Gain 1 Exhaustion to restore your use of Dig Deep. You cannot do this if it would reach Exhaustion 6.",
    moxie: 0,
    apply: "dig-deep-exhaustion",
    trigger: { kind: "choose" },
    effects: [{ kind: "restore-use", of: "dig-deep", cost: "exhaustion" }],
    bits: [
      {
        label: "1 Exhaustion",
        text: "No action. Gain 1 Exhaustion to restore Dig Deep. You cannot do this if it would reach Exhaustion 6.",
      },
    ],
    ready: "dig-spent",
    source: PUGILIST,
  }),
  ability({
    id: "bloodied",
    name: "Bloodied But Unbowed",
    part: "reaction",
    summary:
      "Reaction when you take damage: regain all expended Moxie. If you are bloodied, also gain 36 temporary hit points, which vanish at the end of a short rest. Once per short or long rest.",
    moxie: 0,
    apply: "bloodied-unbowed",
    trigger: { kind: "when-damaged" },
    effects: [{ kind: "refill-moxie" }, { kind: "temp-hp", amount: "36-if-bloodied" }],
    bits: [
      {
        label: "Refill",
        text: "Reaction when you take damage: regain all expended Moxie. Once per short or long rest.",
      },
      {
        label: "Temp HP",
        text: "If you are bloodied, also gain 36 temporary hit points. They vanish at the end of a short rest.",
      },
    ],
    group: "reaction",
    ready: "unbowed-ready",
    uses: { rest: "short", max: 1 },
    glossaryId: "bloodied-but-unbowed",
    source: PUGILIST,
  }),
  ability({
    id: "meat-shield",
    name: "Meat Shield",
    part: "reaction",
    summary:
      "When someone you aren’t holding misses you, spend 1 Moxie and your Reaction to make them reroll the attack against one enemy you hold. Half cover is free.",
    moxie: 1,
    apply: "moxie",
    trigger: { kind: "reaction", event: "they-miss-you" },
    effects: [{ kind: "redirect-miss" }],
    bits: [
      {
        label: "Redirect",
        text: "When someone you aren’t holding misses you, choose one enemy you hold. Spend 1 Moxie and your Reaction to make the attacker reroll against that enemy.",
      },
      {
        label: "Half cover",
        text: "Holding one or two enemies gives you +2 AC and +2 to Dexterity saves against anyone you aren’t holding. Half cover costs no Moxie.",
      },
    ],
    group: "reaction",
    source: "Squared Circle · Groundwork",
  }),
  ability({
    id: "mage-slayer",
    name: "Mage Slayer",
    part: "reaction",
    summary:
      "Reaction: a creature within 5 feet casts a spell with a spell slot, so you make an Unarmed Strike. Separately, whenever you damage a concentrating creature, that Concentration save has Disadvantage.",
    moxie: 0,
    apply: "moxie",
    trigger: { kind: "reaction", event: "spell" },
    effects: [{ kind: "strike", count: 1 }, { kind: "concentration-disadvantage" }],
    bits: [
      {
        label: "Reaction strike",
        text: "When a creature within 5 feet casts a spell with a spell slot, you can make an Unarmed Strike as a Reaction.",
      },
      {
        label: "Concentration",
        text: "Whenever you damage a concentrating creature, that Concentration save has Disadvantage.",
      },
    ],
    dice: ["attack", "damage"],
    group: "reaction",
    source: "Mage Slayer · sheet",
  }),
  ability({
    id: "opportunity",
    name: "Opportunity attack",
    part: "reaction",
    summary:
      "Reaction when a creature you can see leaves your reach. One Unarmed Strike.",
    moxie: 0,
    apply: "moxie",
    trigger: { kind: "reaction", event: "leaves-reach" },
    effects: [{ kind: "strike", count: 1 }],
    bits: [
      {
        label: "Leaves reach",
        text: "Reaction when a creature you can see leaves your reach. One Unarmed Strike.",
      },
    ],
    dice: ["attack", "damage"],
    group: "reaction",
    source: "2024 combat · opportunity attack",
  }),
  ability({
    id: "swagger",
    name: "Swagger Streak",
    part: "free",
    summary:
      "When you fail a Strength, Dexterity, Constitution, or Charisma check, expend 1 Moxie and add 1d10. If the check still fails, you regain that Moxie and cannot use this again until a short or long rest. If it succeeds, the Moxie stays spent.",
    moxie: 1,
    apply: "swagger",
    trigger: { kind: "on-failed-check" },
    effects: [{ kind: "add-die", die: "d10", refundOnFail: true }],
    bits: [
      {
        label: "Add 1d10",
        text: "When you fail a Strength, Dexterity, Constitution, or Charisma check, spend 1 Moxie and add 1d10.",
      },
      {
        label: "Still failed",
        text: "If the check still fails, the Moxie comes back and Swagger cannot be used again until a short or long rest.",
      },
    ],
    auto: "swagger",
    ready: "swagger-ready",
    uses: { rest: "short", max: 1 },
    glossaryId: "swagger-streak",
    source: "Pugilist · sheet feature (verify on DDB)",
  }),
  ability({
    id: "guarded-mind",
    name: "Guarded Mind",
    part: "free",
    summary:
      "You failed an Intelligence, Wisdom, or Charisma save. Succeed instead. Once per short rest.",
    moxie: 0,
    apply: "guarded-mind",
    trigger: { kind: "on-failed-save" },
    effects: [{ kind: "succeed-instead" }],
    bits: [
      {
        label: "Turn a failure",
        text: "When you fail an Intelligence, Wisdom, or Charisma save, you succeed instead. Once per short rest.",
      },
    ],
    ready: "guarded-ready",
    uses: { rest: "short", max: 1 },
    source: "Pugilist · sheet feature",
  }),
  ability({
    id: "stop-and-drop",
    name: "Stop and Drop",
    part: "free",
    summary:
      "When you hit with an Unarmed Strike and you do not use a mastery property on that attack, you can both Grapple and Shove.",
    moxie: 0,
    apply: "moxie",
    trigger: { kind: "on-hit", oncePerTurn: false },
    effects: [{ kind: "grapple-and-shove" }],
    bits: [
      {
        label: "Grapple and Shove",
        text: "When you hit with an Unarmed Strike and you do not use a mastery property, you can both Grapple and Shove.",
      },
    ],
    source: "Squared Circle · sheet / Groundwork",
  }),
  ability({
    id: "inescapable",
    name: "Inescapable",
    part: "free",
    summary:
      "When a creature makes a save or ability check against your grapple or shove DC, expend 1 Moxie. That roll has Disadvantage.",
    moxie: 1,
    apply: "moxie",
    trigger: { kind: "on-escape-attempt" },
    effects: [{ kind: "escape-disadvantage" }],
    bits: [
      {
        label: "Escape roll",
        text: "When a creature makes a save or ability check to escape your grapple or shove, spend 1 Moxie. That roll has Disadvantage.",
      },
    ],
    source: "Squared Circle · Groundwork",
  }),
  ability({
    id: "compression-lock",
    name: "Compression Lock",
    part: "free",
    summary:
      "At the start of your turn, you can roll 1d10 and add your Strength modifier. Each enemy you hold takes that much bludgeoning damage. No action required.",
    moxie: 0,
    apply: "moxie",
    trigger: { kind: "start-of-turn", while: "grappling" },
    effects: [{ kind: "damage-grappled", formula: "fisticuffs-plus-str" }],
    bits: [
      {
        label: "Start of turn",
        text: "At the start of your turn, roll your Fisticuffs die once and add your Strength modifier. Each enemy you hold takes that much bludgeoning damage. No action required.",
      },
    ],
    dice: ["damage"],
    source: "Squared Circle · Groundwork",
  }),
  ability({
    id: "down-but-not-out",
    name: "Down But Not Out",
    part: "free",
    summary:
      "Once per long rest, when you use Bloodied But Unbowed while bloodied. For 1 minute, your Unarmed Strikes and Pugilist weapons add 3 + your Exhaustion level. The 3 is your Constitution modifier, as printed on the sheet.",
    moxie: 0,
    apply: "down-but-not-out",
    trigger: { kind: "after-unbowed", while: "bloodied" },
    effects: [
      { kind: "damage-bonus", formula: "con-plus-exhaustion", duration: "1-minute" },
    ],
    bits: [
      {
        label: "+3 and Exhaustion",
        text: "Once per long rest, after Bloodied But Unbowed while bloodied. For 1 minute, unarmed and Pugilist weapon damage adds 3 plus your Exhaustion level. The 3 is Constitution.",
      },
    ],
    ready: "down-ready",
    uses: { rest: "long", max: 1 },
    source: "Pugilist · sheet feature",
  }),
  ability({
    id: "dodge",
    name: "Dodge",
    part: "action",
    summary:
      "Until the start of your next turn, attacks against you have Disadvantage and you have Advantage on Dexterity saves. You lose this if you are Incapacitated or your Speed is 0.",
    moxie: 0,
    apply: "moxie",
    trigger: { kind: "choose" },
    effects: [{ kind: "dodge" }],
    bits: [
      {
        label: "Until your next turn",
        text: "Attacks against you have Disadvantage and you have Advantage on Dexterity saves. You lose this if you are Incapacitated or your Speed is 0.",
      },
    ],
    source: "2024 combat · Dodge",
  }),
  ability({
    id: "help",
    name: "Help",
    part: "action",
    summary:
      "Either distract a creature within 5 feet (the next attack against it has Advantage) or help an ally with an ability check.",
    moxie: 0,
    apply: "moxie",
    trigger: { kind: "choose" },
    effects: [{ kind: "help" }],
    bits: [
      {
        label: "Distract or assist",
        text: "Either distract a creature within 5 feet, so the next attack against it has Advantage, or help an ally with an ability check.",
      },
    ],
    source: "2024 combat · Help",
  }),
];

export type AbilityId = (typeof ABILITIES)[number]["id"];

const BY_ID = new Map<string, Ability>(ABILITIES.map((entry) => [entry.id, entry]));

export function abilityById(id: string): Ability | undefined {
  return BY_ID.get(id);
}

export function glossaryKey(entry: Pick<Ability, "id" | "glossaryId">): string {
  return entry.glossaryId ?? entry.id;
}

export function glossarySummary(entry: Pick<Ability, "summary" | "feature">): string {
  return entry.feature ?? entry.summary;
}

export function actionCue(id: string): ActionCue {
  return cueOf(abilityById(id)?.trigger);
}

export function cueOf(trigger: Trigger | undefined): ActionCue {
  if (!trigger) return "open";
  if (trigger.kind === "on-hit") return "on-hit";
  if (trigger.kind === "choose" || trigger.kind === "as-you-attack") return "open";
  return "prompted";
}

export function cueHeading(cue: ActionCue): string {
  if (cue === "on-hit") return "When you hit";
  if (cue === "prompted") return "When it comes up";
  return "Before you swing";
}

export function cueHint(cue: ActionCue): string {
  if (cue === "on-hit") return "These wait for a hit. They are not declared first.";
  if (cue === "prompted") return "Something at the table has to happen first.";
  return "Nothing has to hit first. Haymaker is called as you attack, before you know the result, and the Moxie stays spent on a miss.";
}

export function ruleBits(action: {
  id?: string;
  name: string;
  summary: string;
  bits?: readonly RuleBit[];
}): RuleBit[] {
  if (action.bits && action.bits.length > 0) return [...action.bits];
  const known = action.id ? abilityById(action.id) : undefined;
  if (known) return [...known.bits];
  if (!action.summary) return [];
  return [{ label: action.name, text: action.summary }];
}

function bitText(id: string, label: string): string {
  const text = abilityById(id)?.bits.find((bit) => bit.label === label)?.text;
  if (!text) throw new Error(`missing ${id} bit ${label}`);
  return text;
}

/** What the on-hit buttons mean, for the table and the DM. */
export const ON_HIT_RULES = {
  knocks: bitText("hard-knocks", "+1d12"),
  endanger: bitText("hard-knocks", "Endanger"),
  provoke: bitText("hard-knocks", "Provoke"),
  push: bitText("push", "Push 5 ft"),
  grapple:
    "Heavy Hitter lets you deal damage and try to grapple on each hit. You need a free hand per enemy. The target must be at most one size larger and fail a Strength or Dexterity save. You have Advantage against anyone you hold. Dragging a creature your size or smaller costs no extra movement.",
  shove:
    "Heavy Hitter: on a hit, deal damage and Shove. Stop and Drop lets you Grapple and Shove on the same hit if you do not use a mastery property.",
} as const;

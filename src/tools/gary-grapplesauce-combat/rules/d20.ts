import { type Ability, type Reason, type RollEffect } from "./conditions";
import { dieFaces, type NewRoll, type RollEdge } from "./rollLog";
import {
  grantsAdvantage,
  rollMode,
  takeBuffs,
  type ActiveBuff,
  type BonusDie,
  type RollKind,
} from "./buffs";

/** Fold a one-roll Adv/Dis switch into the condition math. They still cancel. */
export function withEdge(effect: RollEffect, edge: RollEdge): RollEffect {
  if (edge === "advantage") {
    return { ...effect, advantage: [...effect.advantage, { label: "This roll" }] };
  }
  if (edge === "disadvantage") {
    return {
      ...effect,
      disadvantage: [...effect.disadvantage, { label: "This roll" }],
    };
  }
  return effect;
}

export function rollDie(sides: number) {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return ((buf[0] ?? 0) % sides) + 1;
}

function withModifier(text: string, modifier: number) {
  if (modifier === 0) return text;
  return `${text} ${modifier > 0 ? "+" : "−"} ${Math.abs(modifier)}`;
}

export type ResolvedD20 = {
  entry: NewRoll;
  kept: number;
  dice: number[];
  mode: RollEffect["roll"];
  total: number;
  nextBuffs: ActiveBuff[];
  /** Faces from Guidance, Bless, and the like, for the readout. */
  bonusDice: BonusDie[];
  bonusNote: string;
};

/** Roll a d20, then any armed buffs that match this kind of roll. */
export function resolveD20(input: {
  label: string;
  bonus: number;
  effect: RollEffect;
  autoFail?: Reason[];
  attack?: boolean;
  kind: RollKind;
  ability?: Ability;
  buffs: ActiveBuff[];
  roll: (sides: number) => number;
}): ResolvedD20 {
  const autoFail = (input.autoFail?.length ?? 0) > 0;
  const attack = Boolean(input.attack);
  const extraAdvantage =
    !autoFail && grantsAdvantage(input.buffs, input.kind, input.ability);
  const mode = autoFail ? "normal" : rollMode(input.effect, extraAdvantage);
  const first = input.roll(20);
  const dice = mode === "normal" ? [first] : [first, input.roll(20)];
  const kept =
    mode === "advantage"
      ? Math.max(...dice)
      : mode === "disadvantage"
        ? Math.min(...dice)
        : first;
  const skipOnce = attack && (kept === 1 || kept === 20);
  const taken = autoFail
    ? { dice: [] as BonusDie[], next: input.buffs }
    : takeBuffs(input.buffs, input.kind, input.ability, input.roll, skipOnce);
  const extra = taken.dice.reduce((sum, die) => sum + die.face, 0);
  const suffix =
    mode === "advantage" ? " (adv)" : mode === "disadvantage" ? " (dis)" : "";
  const detail =
    dice.length === 1 ? `d20 (${kept})` : `d20 (${dice.join(", ")} → ${kept})`;
  const bonusNote = taken.dice.map((die) => `${die.label} ${die.face}`).join(", ");
  const expression = [
    withModifier("1d20", input.bonus),
    ...taken.dice.map((die) => `1d${die.sides}`),
  ]
    .join(" + ")
    .concat(suffix);
  const breakdown = [
    withModifier(detail, input.bonus),
    ...taken.dice.map((die) => `${die.label} d${die.sides} (${die.face})`),
  ].join(" + ");
  const miss = attack && !autoFail && kept === 1;
  return {
    kept,
    dice,
    mode,
    total: kept + input.bonus + extra,
    nextBuffs: taken.next,
    bonusDice: taken.dice,
    bonusNote,
    entry: {
      label: input.label,
      ...(attack && { attack: true as const }),
      expression,
      breakdown,
      total: kept + input.bonus + extra,
      faces: [
        ...dieFaces(20, dice, kept),
        ...taken.dice.map((die) => ({ sides: die.sides, value: die.face })),
      ],
      result: autoFail ? "Fail" : miss ? "Miss" : undefined,
      flag: autoFail
        ? "fail"
        : miss
          ? "miss"
          : attack && kept === 20
            ? "crit"
            : undefined,
    },
  };
}

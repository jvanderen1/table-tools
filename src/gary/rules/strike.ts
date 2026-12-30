import { rollDie } from "./d20";
import { withModifier } from "./format";
import { dieFaces, type NewRoll } from "./rollLog";
import type { GaryStats } from "./stats";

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
  rerolls: string[],
  maximum: boolean,
): NewRoll {
  const bonus = gary.fisticuffsBonus;
  const notation = `${dice.length}d${gary.fisticuffsDie}`;
  const detail = `${notation} (${dice.join(", ")})${
    rerolls.length > 0 ? `; reroll ${rerolls.join(", ")}` : ""
  }`;
  return {
    label: maximum
      ? "Haymaker · maximum damage"
      : crit
        ? "Unarmed damage · crit"
        : "Unarmed damage",
    expression: withModifier(notation, bonus),
    breakdown: withModifier(detail, bonus),
    total: dice.reduce((sum, n) => sum + n, 0) + bonus,
    faces: maximum ? undefined : dieFaces(gary.fisticuffsDie, dice),
    flag: crit ? "crit" : undefined,
  };
}

export function unarmedDamage(gary: GaryStats, critical: boolean, maximum = false) {
  const count = critical ? 2 : 1;
  const { dice, rerolls } = maximum
    ? { dice: Array<number>(count).fill(gary.fisticuffsDie), rerolls: [] }
    : rollUnarmedDice(count, gary.fisticuffsDie);
  return damageLogEntry(dice, critical, gary, rerolls, maximum);
}

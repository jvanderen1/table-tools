import { ACTIONS, type CustomAction } from "./actions";
import { ABILITIES, ABILITY_NAME } from "./conditions";
import { costLabels } from "./cost";
import { signed } from "./format";
import { type Inventory, type InventoryItem } from "./inventoryData";
import { effectsFor, isBloodied, meatShieldCover, type Sheet } from "./sheet";
import { moveAvailability, toSpendTarget } from "./spend";
import { diceText, type GaryStats } from "./stats";
import type { Page } from "../pages";

export type Favorite = {
  key: string;
  name: string;
  hint: string;
  detail: string;
  blocked?: string;
  page: Page;
  id: string;
  item?: InventoryItem;
};

/** The bar and drawer both resolve ids against the live sheet. Never save a bonus or cost. */
export function favoriteChoices(
  sheet: Sheet,
  gary: GaryStats,
  inventory: Inventory,
  moves: CustomAction[],
  ignoreCover: boolean,
): Favorite[] {
  const effects = effectsFor(sheet, gary);
  const context = {
    cantAct: !!effects.cantAct.length,
    bloodied: isBloodied(sheet.hp, gary),
  };
  const penalty = effects.d20Penalty;
  const dead = effects.dead ? "Dead" : undefined;
  const cover = ignoreCover ? 0 : meatShieldCover(sheet);

  return [
    ...gary.skills.map((s) => ({
      key: "roll:" + s.id,
      name: s.label,
      detail: s.ability.toUpperCase() + " skill check",
      hint: signed(s.bonus - penalty),
      blocked: dead,
      id: s.id,
      page: "roll/skills" as const,
    })),
    ...ABILITIES.flatMap((a) =>
      (["save", "check"] as const).map((kind) => ({
        key: kind + ":" + a.id,
        name: ABILITY_NAME[a.id] + " " + kind,
        detail: kind === "save" ? "Saving throw" : "Ability check",
        hint:
          kind === "save" && effects.saves[a.id].autoFail.length
            ? "Auto-fail"
            : signed(
                (kind === "save"
                  ? gary.saves[a.id] + (a.id === "dex" ? cover : 0)
                  : gary.checks[a.id]) - penalty,
              ),
        blocked: dead,
        id: kind + "-" + a.id,
        page: kind === "save" ? ("roll" as const) : ("roll/checks" as const),
      })),
    ),
    ...[...moves, ...ACTIONS].map((a): Favorite => {
      const { blocked, paid, pending } = moveAvailability(
        toSpendTarget(a),
        sheet,
        context,
      );
      const needsHold =
        (a.id === "compression-lock" || a.id === "meat-shield") && !sheet.grappleCount;
      const cost = costLabels(a).join(" · ");
      let hint = cost;
      if (a.id === "compression-lock") hint = diceText(gary.fisticuffsDie, gary.mods.str);
      if (a.id === "attack") hint = signed(gary.attack - penalty);
      if (paid) hint = "Resume";
      if (pending) hint = "Resolve";
      let reason = blocked && !paid && !pending ? blocked : undefined;
      if (reason && context.cantAct) reason = "Can’t act";
      if (a.id === "compression-lock" && sheet.turn.lockRoll) reason = "Rolled this turn";
      if (needsHold) reason = "Needs a grapple";
      return {
        key: "move:" + a.id,
        name: a.name,
        detail: hint === cost ? cost : hint + " · " + cost,
        hint,
        blocked: dead ?? reason,
        id: a.id,
        page: "play",
      };
    }),
    ...inventory.items.map((item) => ({
      key: "item:" + item.id,
      name: item.name,
      detail: (item.aka || "In bag") + " · ×" + item.qty,
      hint: "×" + item.qty,
      blocked: item.qty <= 0 ? "None left" : undefined,
      id: item.id,
      page: "gear" as const,
      item,
    })),
  ];
}

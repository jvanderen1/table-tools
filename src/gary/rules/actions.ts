/**
 * The move catalog. The records live in ability.ts.
 * This file keeps the names the rest of the sheet already imports,
 * plus whether a limited use is still on the sheet.
 */

import { type Ability } from "./ability";

export type {
  Ability as GameAction,
  AbilityId,
  ActionApply,
  ActionCue,
  ActionDice,
  ActionPart,
  Effect,
  ReadyWhen,
  RuleBit,
  Trigger,
  Uses,
} from "./ability";

export {
  ABILITIES as ACTIONS,
  ACTION_PARTS,
  ON_HIT_RULES,
  PART_LABEL,
  abilityById,
  actionCue,
  cueHeading,
  cueHint,
  cueOf,
  glossaryKey,
  glossarySummary,
  ruleBits,
} from "./ability";

export type CustomAction = {
  id: string;
  name: string;
  part: Ability["part"];
  summary: string;
  moxie: number;
};

export function isCustomAction(id: string) {
  return id.startsWith("custom-");
}

export function actionAvailable(
  action: Pick<Ability, "ready">,
  sheet: {
    digDeep: boolean;
    bloodiedUnbowed: boolean;
    swagger: boolean;
    guardedMind: boolean;
    downButNotOut: boolean;
    exhaustion: number;
  },
) {
  switch (action.ready) {
    case "dig-ready":
      return sheet.digDeep;
    case "dig-spent":
      return !sheet.digDeep && sheet.exhaustion < 5;
    case "unbowed-ready":
      return sheet.bloodiedUnbowed;
    case "swagger-ready":
      return sheet.swagger;
    case "guarded-ready":
      return sheet.guardedMind;
    case "down-ready":
      return sheet.downButNotOut;
    default:
      return true;
  }
}
